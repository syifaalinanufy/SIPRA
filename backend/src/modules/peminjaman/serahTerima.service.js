import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// UC-27 (checkout: aset diserahkan ke peminjam) dan UC-28 (checkin: aset dikembalikan).
// Dicatat oleh Admin OPD pemilik aset. Saat checkin, sistem membuat pelanggaran otomatis:
// - terlambat: sekali per pengajuan
// - kondisi lebih buruk dari saat diserahkan: rusak_ringan (teguran) atau rusak_berat/hilang
//   (kewajiban perbaikan/penggantian fisik dengan tenggat, aturan #9)
// Sanksi blokir dari akumulasi pelanggaran (aturan #8) dihitung di tahap berikutnya.

const BUCKET_SERAH_TERIMA = 'serah-terima';
const URUTAN_KONDISI = ['baik', 'rusak_ringan', 'rusak_berat', 'hilang'];
const BOLEH_CHECKOUT_SEBELUM_JAM = 24; // aset boleh diambil paling cepat H-1 dari waktu mulai

const PESAN_RPC = {
  STATUS_TIDAK_SESUAI: ['Status pengajuan tidak sesuai untuk serah terima ini.', 409],
  BELUM_SEMUA_CHECKOUT: ['Semua aset dalam pengajuan ini harus diserahkan (checkout) dulu sebelum ada yang dikembalikan.', 409],
  SUDAH_DICATAT: ['Serah terima untuk aset ini sudah dicatat.', 409],
  DETAIL_TIDAK_ADA: ['Aset tidak ditemukan di pengajuan ini.', 404],
};

function tanggalWib(tambahHari = 0) {
  return new Date(Date.now() + 7 * 3600 * 1000 + tambahHari * 24 * 3600 * 1000).toISOString().slice(0, 10);
}

// ================= HELPER =================

// Pengajuan yang boleh diurus petugas: hanya Admin OPD pemilik aset (Super Admin boleh melihat).
async function ambilPengajuan(user, peminjamanId, { untukAksi }) {
  const { data: p, error } = await supabaseAdmin.from('peminjaman').select('*').eq('id', peminjamanId).maybeSingle();
  if (error) throw new AppError('Gagal mengambil pengajuan.', 500);
  const adminPemilik = user.role === 'admin_opd' && Boolean(user.opdId) && p?.opd_pemilik_id === user.opdId;
  if (!p || !(adminPemilik || (!untukAksi && user.role === 'super_admin'))) {
    throw new AppError('Pengajuan tidak ditemukan.', 404);
  }
  if (untukAksi && p.peminjam_id === user.id) {
    throw new AppError('Kamu tidak boleh mencatat serah terima untuk peminjamanmu sendiri. Minta petugas lain.', 403);
  }
  return p;
}

async function ambilDetail(peminjamanId, detailId) {
  const { data: d, error } = await supabaseAdmin
    .from('detail_peminjaman').select('id, peminjaman_id, aset_id').eq('id', detailId).eq('peminjaman_id', peminjamanId).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data aset pengajuan.', 500);
  if (!d) throw new AppError(...PESAN_RPC.DETAIL_TIDAK_ADA);

  const [{ data: aset }, { data: kendaraan }] = await Promise.all([
    supabaseAdmin.from('aset').select('id, nama, kondisi, status').eq('id', d.aset_id).maybeSingle(),
    supabaseAdmin.from('kendaraan_detail').select('aset_id, odometer_terakhir').eq('aset_id', d.aset_id).maybeSingle(),
  ]);
  return { ...d, aset, kendaraan };
}

async function riwayatSerahTerima(detailIds) {
  if (!detailIds.length) return [];
  const { data, error } = await supabaseAdmin
    .from('serah_terima')
    .select('id, detail_peminjaman_id, jenis, kondisi, catatan, terlambat, lama_terlambat_jam, odometer, level_bbm, waktu, foto_path')
    .in('detail_peminjaman_id', detailIds);
  if (error) throw new AppError('Gagal mengambil riwayat serah terima.', 500);
  return data;
}

async function unggahFoto(peminjamanId, detailId, jenis, file) {
  if (!file) return null;
  const namaAman = file.originalname.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^[.-]+/, '').slice(-60) || 'foto';
  const path = `${peminjamanId}/${detailId}-${jenis}-${Date.now()}-${namaAman}`;
  const { error } = await supabaseAdmin.storage.from(BUCKET_SERAH_TERIMA).upload(path, file.buffer, { contentType: file.mimetype });
  if (error) throw new AppError(`Gagal mengunggah foto. Pastikan bucket "${BUCKET_SERAH_TERIMA}" sudah dibuat (privat).`, 500);
  return path;
}

async function simpan(args, fotoPath) {
  const { data, error } = await supabaseAdmin.rpc('simpan_serah_terima', args);
  if (!error) return data;
  if (fotoPath) await supabaseAdmin.storage.from(BUCKET_SERAH_TERIMA).remove([fotoPath]);
  const kode = Object.keys(PESAN_RPC).find((k) => error.message?.includes(k));
  if (kode) throw new AppError(...PESAN_RPC[kode]);
  throw new AppError('Gagal menyimpan serah terima.', 500);
}

function cekDataKendaraan(detail, input, odometerCheckout = null) {
  if (!detail.kendaraan) return;
  if (input.odometer === undefined || !input.level_bbm) {
    throw new AppError('Untuk kendaraan, odometer dan level BBM wajib diisi.', 400);
  }
  if (odometerCheckout !== null && input.odometer < odometerCheckout) {
    throw new AppError(`Odometer tidak boleh lebih kecil dari saat diserahkan (${odometerCheckout} km).`, 400);
  }
}

// ================= STATUS SERAH TERIMA SATU PENGAJUAN =================

export async function getStatus(user, peminjamanId) {
  const p = await ambilPengajuan(user, peminjamanId, { untukAksi: false });
  const { data: detail, error } = await supabaseAdmin.from('detail_peminjaman').select('id, aset_id').eq('peminjaman_id', p.id);
  if (error) throw new AppError('Gagal mengambil aset pengajuan.', 500);

  const [riwayat, asetRes, pelanggaranRes] = await Promise.all([
    riwayatSerahTerima(detail.map((d) => d.id)),
    supabaseAdmin.from('aset').select('id, nama, kode_aset, jenis').in('id', detail.map((d) => d.aset_id)),
    supabaseAdmin.from('pelanggaran').select('id, jenis, detail_peminjaman_id, status_penyelesaian, tenggat, nomor_berita_acara')
      .eq('peminjaman_id', p.id).eq('dibatalkan', false),
  ]);
  return {
    id: p.id, nomor: p.nomor, status: p.status, waktu_mulai: p.waktu_mulai, waktu_selesai: p.waktu_selesai,
    aset: detail.map((d) => {
      const strip = ({ foto_path: _f, detail_peminjaman_id: _d, ...r }) => r;
      const out = riwayat.find((r) => r.detail_peminjaman_id === d.id && r.jenis === 'checkout');
      const masuk = riwayat.find((r) => r.detail_peminjaman_id === d.id && r.jenis === 'checkin');
      return {
        detail_peminjaman_id: d.id,
        aset: asetRes.data?.find((a) => a.id === d.aset_id) ?? { id: d.aset_id },
        checkout: out ? strip(out) : null,
        checkin: masuk ? strip(masuk) : null,
      };
    }),
    pelanggaran: pelanggaranRes.data ?? [],
  };
}

// ================= UC-27: CHECKOUT =================

export async function checkout(user, peminjamanId, detailId, input, file) {
  const p = await ambilPengajuan(user, peminjamanId, { untukAksi: true });
  if (!['disetujui', 'dipinjam'].includes(p.status)) throw new AppError(...PESAN_RPC.STATUS_TIDAK_SESUAI);

  const sekarang = Date.now();
  const palingCepat = new Date(p.waktu_mulai).getTime() - BOLEH_CHECKOUT_SEBELUM_JAM * 3600 * 1000;
  if (sekarang < palingCepat) {
    throw new AppError(`Aset baru bisa diserahkan paling cepat ${BOLEH_CHECKOUT_SEBELUM_JAM} jam sebelum waktu mulai.`, 409);
  }
  if (sekarang > new Date(p.waktu_selesai).getTime()) {
    throw new AppError('Waktu peminjaman sudah berakhir, aset tidak bisa diserahkan lagi.', 409);
  }

  // Aset hanya diserahkan bila surat izin sudah terbit (ditunjukkan peminjam saat pengambilan).
  const { data: surat } = await supabaseAdmin.from('surat_izin').select('id').eq('peminjaman_id', p.id).maybeSingle();
  if (!surat) throw new AppError('Surat izin untuk pengajuan ini belum terbit, aset belum bisa diserahkan.', 409);

  const detail = await ambilDetail(p.id, detailId);
  cekDataKendaraan(detail, input);

  const fotoPath = await unggahFoto(p.id, detail.id, 'checkout', file);
  const hasil = await simpan({
    p_detail_id: detail.id, p_petugas_id: user.id, p_jenis: 'checkout', p_kondisi: input.kondisi,
    p_foto_path: fotoPath, p_catatan: input.catatan ?? null, p_terlambat: false, p_lama_terlambat_jam: null,
    p_odometer: input.odometer ?? null, p_level_bbm: input.level_bbm ?? null,
    p_aset_status: 'dipinjam', p_aset_kondisi: input.kondisi, p_pelanggaran: [],
  }, fotoPath);

  return { ...hasil, dataLama: { status: p.status } };
}

// ================= UC-28: CHECKIN =================

export async function checkin(user, peminjamanId, detailId, input, file) {
  const p = await ambilPengajuan(user, peminjamanId, { untukAksi: true });
  if (p.status !== 'dipinjam') throw new AppError(...PESAN_RPC.STATUS_TIDAK_SESUAI);
  if (input.kondisi !== 'baik' && !file) {
    throw new AppError('Foto kondisi aset wajib diunggah bila aset tidak dalam kondisi baik.', 400);
  }

  const detail = await ambilDetail(p.id, detailId);
  const riwayat = await riwayatSerahTerima([detail.id]);
  const out = riwayat.find((r) => r.jenis === 'checkout');
  if (!out) throw new AppError('Aset ini belum diserahkan (checkout) ke peminjam.', 409);
  cekDataKendaraan(detail, input, out.odometer ?? null);

  const [{ data: peminjam }, { data: pengaturan }] = await Promise.all([
    supabaseAdmin.from('users').select('id, opd_id').eq('id', p.peminjam_id).maybeSingle(),
    supabaseAdmin.from('pengaturan_sanksi').select('tenggat_penyelesaian_hari').limit(1).maybeSingle(),
  ]);
  if (!pengaturan) throw new AppError('Pengaturan sanksi belum tersedia. Hubungi Super Admin.', 500);

  const dasar = { user_id: p.peminjam_id, opd_peminjam_id: peminjam?.opd_id ?? null };
  const pelanggaran = [];

  const lewatMs = Date.now() - new Date(p.waktu_selesai).getTime();
  const terlambat = lewatMs > 0;
  const lamaJam = terlambat ? Math.ceil(lewatMs / 3600000) : null;
  if (terlambat) {
    pelanggaran.push({ ...dasar, jenis: 'terlambat', lama_terlambat_jam: lamaJam, keterangan: `Terlambat ${lamaJam} jam dari jadwal.` });
  }

  // Pelanggaran kondisi hanya bila lebih buruk dari saat diserahkan.
  const lebihBuruk = URUTAN_KONDISI.indexOf(input.kondisi) > URUTAN_KONDISI.indexOf(out.kondisi);
  if (lebihBuruk && input.kondisi === 'rusak_ringan') {
    pelanggaran.push({ ...dasar, jenis: 'rusak_ringan', keterangan: input.catatan ?? null });
  }
  if (lebihBuruk && ['rusak_berat', 'hilang'].includes(input.kondisi)) {
    pelanggaran.push({
      ...dasar,
      jenis: input.kondisi,
      keterangan: input.catatan ?? null,
      nomor_berita_acara: input.nomor_berita_acara,
      bentuk_penyelesaian: input.bentuk_penyelesaian,
      spesifikasi_pengganti: input.spesifikasi_pengganti ?? null,
      tenggat: tanggalWib(pengaturan.tenggat_penyelesaian_hari),
      status_penyelesaian: 'menunggu_penyelesaian',
    });
  }

  const statusAset = { baik: 'tersedia', rusak_ringan: 'tersedia', rusak_berat: 'perbaikan', hilang: 'nonaktif' }[input.kondisi];
  const fotoPath = await unggahFoto(p.id, detail.id, 'checkin', file);
  const hasil = await simpan({
    p_detail_id: detail.id, p_petugas_id: user.id, p_jenis: 'checkin', p_kondisi: input.kondisi,
    p_foto_path: fotoPath, p_catatan: input.catatan ?? null, p_terlambat: terlambat, p_lama_terlambat_jam: lamaJam,
    p_odometer: input.odometer ?? null, p_level_bbm: input.level_bbm ?? null,
    p_aset_status: statusAset, p_aset_kondisi: input.kondisi === 'hilang' ? null : input.kondisi,
    p_pelanggaran: pelanggaran,
  }, fotoPath);

  if (pelanggaran.length) {
    const kewajiban = pelanggaran.find((x) => x.status_penyelesaian === 'menunggu_penyelesaian');
    const { error } = await supabaseAdmin.from('notifikasi').insert({
      user_id: p.peminjam_id,
      judul: `Catatan pengembalian ${p.nomor}`,
      pesan: kewajiban
        ? `${detail.aset?.nama ?? 'Aset'} tercatat ${input.kondisi.replace('_', ' ')}. Kamu wajib melakukan ${kewajiban.bentuk_penyelesaian} paling lambat ${kewajiban.tenggat}. Selama belum selesai, kamu tidak bisa membuat pengajuan baru.`
        : `Tercatat pelanggaran: ${pelanggaran.map((x) => x.jenis.replace('_', ' ')).join(', ')}.`,
    });
    if (error) console.error('Gagal membuat notifikasi:', error.message, { peminjamanId: p.id });
  }

  return { ...hasil, pelanggaran: pelanggaran.map((x) => x.jenis), dataLama: { status: p.status } };
}
