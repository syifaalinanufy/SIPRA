import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { cekKetersediaan } from '../aset/ketersediaan.service.js';
import { jenisPeminjamanUntuk } from './aksesAset.js';
import { buatPengajuanSchema } from './pengajuan.validation.js';

// UC-19 s.d. UC-22: buat pengajuan, unggah dokumen, kirim, batalkan, dan lihat pengajuan sendiri.
// Verifikasi dan persetujuan (UC-23, UC-24) menyusul di modul yang sama.

export const BUCKET_DOKUMEN = 'dokumen-peminjaman';
const STATUS_BISA_DIUBAH = ['draf', 'perlu_revisi'];
const STATUS_BISA_DIBATALKAN = ['draf', 'menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan', 'disetujui'];
// Kewajiban tanggung jawab barang yang masih terbuka (aturan bisnis #9)
const PENYELESAIAN_TERBUKA = ['menunggu_penyelesaian', 'sudah_lapor', 'lewat_tenggat'];

const PESAN_RPC = {
  JADWAL_BENTROK: ['Jadwal aset sudah dipesan orang lain pada waktu tersebut.', 409],
  JADWAL_DIBLOKIR: ['Jadwal aset diblokir OPD pemilik pada waktu tersebut.', 409],
  ASET_TIDAK_TERSEDIA: ['Salah satu aset sedang tidak bisa dipinjam (perbaikan atau nonaktif).', 409],
  STATUS_TIDAK_BISA_DIKIRIM: ['Pengajuan ini sudah dikirim atau tidak bisa dikirim lagi.', 409],
  WAKTU_LEWAT: ['Waktu mulai peminjaman sudah lewat. Buat pengajuan baru.', 409],
  PENGAJUAN_TIDAK_ADA: ['Pengajuan tidak ditemukan.', 404],
  ASET_KOSONG: ['Pilih minimal satu aset.', 400],
  STATUS_TIDAK_BISA_DIUBAH: ['Isi pengajuan hanya bisa diubah saat masih draf atau perlu revisi.', 409],
};

function errorDariRpc(error, pesanUmum) {
  const kode = Object.keys(PESAN_RPC).find((k) => error?.message?.includes(k));
  if (kode) return new AppError(...PESAN_RPC[kode]);
  return new AppError(pesanUmum, 500);
}

// ================= SYARAT: boleh mengajukan? =================

// Akun yang sedang diblokir, atau masih punya kewajiban perbaikan/penggantian barang,
// tidak boleh membuat atau mengirim pengajuan baru.
export async function pastikanBolehMengajukan(user) {
  const sekarang = new Date().toISOString();
  const [blokir, kewajiban] = await Promise.all([
    supabaseAdmin.from('blokir_akun').select('id, selesai').eq('user_id', user.id).eq('status', 'aktif').gt('selesai', sekarang),
    supabaseAdmin.from('pelanggaran').select('id, status_penyelesaian')
      .eq('user_id', user.id).eq('dibatalkan', false).in('status_penyelesaian', PENYELESAIAN_TERBUKA),
  ]);
  if (blokir.error || kewajiban.error) throw new AppError('Gagal memeriksa status akun.', 500);

  if (blokir.data.length > 0) {
    const sampai = blokir.data.map((b) => b.selesai).sort().at(-1);
    throw new AppError(`Akun kamu sedang diblokir sampai ${sampai}, jadi belum bisa mengajukan peminjaman.`, 403);
  }
  if (kewajiban.data.length > 0) {
    throw new AppError('Kamu masih punya kewajiban perbaikan atau penggantian barang yang belum selesai. Selesaikan dulu sebelum mengajukan lagi.', 403);
  }
}

// ================= HELPER: aturan per aset =================

const HARI = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];

// Waktu di Pekanbaru (WIB, UTC+7, tanpa daylight saving).
function waktuWib(iso) {
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  return { hari: HARI[d.getUTCDay()], jam: d.toISOString().slice(11, 16) };
}

// Jam operasional aset (UC-10). Kolom kosong = tidak dibatasi.
// Dicek pada hari dan jam mulai serta hari dan jam selesai.
function cekJamOperasional(aset, mulai, selesai) {
  const awal = waktuWib(mulai);
  const akhir = waktuWib(selesai);
  if (aset.hari_operasional?.length) {
    for (const t of [awal, akhir]) {
      if (!aset.hari_operasional.includes(t.hari)) {
        return `${aset.nama} tidak beroperasi pada hari ${t.hari}.`;
      }
    }
  }
  const buka = aset.jam_operasional_mulai?.slice(0, 5);
  const tutup = aset.jam_operasional_selesai?.slice(0, 5);
  if (buka && awal.jam < buka) return `${aset.nama} baru buka pukul ${buka} WIB.`;
  if (tutup && akhir.jam > tutup) return `${aset.nama} tutup pukul ${tutup} WIB.`;
  return null;
}

async function whitelistUntuk(user) {
  if (!user?.opdId) return new Set();
  const { data, error } = await supabaseAdmin.from('akses_opd').select('aset_id').eq('opd_id', user.opdId);
  if (error) throw new AppError('Gagal memeriksa akses OPD.', 500);
  return new Set(data.map((r) => r.aset_id));
}

const KOLOM_ASET = `
  id, nama, kode_aset, jenis, opd_id, kategori_id, status, tingkat_akses, semua_opd, cukup_admin,
  durasi_maks_jam, jam_operasional_mulai, jam_operasional_selesai, hari_operasional,
  kategori:kategori_id ( id, parent_id ),
  ruangan_detail ( kapasitas_orang )
`;

async function ambilAset(asetIds) {
  const { data, error } = await supabaseAdmin.from('aset').select(KOLOM_ASET).in('id', asetIds);
  if (error) throw new AppError('Gagal mengambil data aset.', 500);
  const hilang = asetIds.filter((id) => !data.some((a) => a.id === id));
  if (hilang.length) throw new AppError(`Aset tidak ditemukan: ${hilang.join(', ')}.`, 404);
  return asetIds.map((id) => data.find((a) => a.id === id));
}

// Syarat dokumen yang berlaku untuk daftar aset dan jenis peminjaman tertentu.
// Per aset: syarat khusus aset bila ada; bila tidak, syarat kategorinya; bila tidak ada juga,
// syarat kategori induk. Hasil digabung dan id yang sama hanya muncul sekali.
export async function syaratBerlaku(asetList, jenisPeminjaman) {
  const { data, error } = await supabaseAdmin
    .from('syarat_dokumen')
    .select('id, nama_dokumen, wajib, aset_id, kategori_id')
    .eq('berlaku_untuk', jenisPeminjaman);
  if (error) throw new AppError('Gagal mengambil syarat dokumen.', 500);

  const hasil = new Map();
  for (const aset of asetList) {
    let syarat = data.filter((s) => s.aset_id === aset.id);
    if (!syarat.length) syarat = data.filter((s) => !s.aset_id && s.kategori_id === aset.kategori_id);
    if (!syarat.length && aset.kategori?.parent_id) {
      syarat = data.filter((s) => !s.aset_id && s.kategori_id === aset.kategori.parent_id);
    }
    for (const s of syarat) hasil.set(s.id, { id: s.id, nama_dokumen: s.nama_dokumen, wajib: s.wajib });
  }
  return [...hasil.values()];
}

// ================= BUAT PENGAJUAN (draf) =================

// Memeriksa rencana peminjaman (aset, waktu, peserta) dan menghitung data turunannya.
// Dipakai saat membuat draf dan saat mengubahnya. kecualiNomor: pengajuan yang sedang diubah,
// supaya jadwalnya sendiri tidak dianggap bentrok.
async function periksaRencana(user, payload, { kecualiNomor = null } = {}) {
  const asetIds = [...new Set(payload.aset_ids)];
  const [asetList, whitelist] = await Promise.all([ambilAset(asetIds), whitelistUntuk(user)]);

  // Satu pengajuan hanya untuk aset dari satu OPD pemilik (aturan bisnis #5)
  const opdPemilik = new Set(asetList.map((a) => a.opd_id));
  if (opdPemilik.size > 1) {
    throw new AppError('Satu pengajuan hanya boleh berisi aset dari satu OPD. Buat pengajuan terpisah untuk OPD lain.', 400);
  }
  const opdPemilikId = asetList[0].opd_id;

  // Jenis peminjaman ditentukan sistem dari tingkat akses aset (aturan bisnis #4), bukan dari input
  const jenisList = asetList.map((a) => jenisPeminjamanUntuk(user, a, whitelist));
  const tidakBoleh = asetList.filter((_, i) => !jenisList[i]);
  if (tidakBoleh.length) {
    throw new AppError(`Kamu tidak bisa meminjam: ${tidakBoleh.map((a) => a.nama).join(', ')}.`, 403);
  }
  const jenisPeminjaman = jenisList[0]; // satu OPD pemilik -> jenisnya sama untuk semua aset

  const masalah = [];
  const jam = (new Date(payload.waktu_selesai) - new Date(payload.waktu_mulai)) / 3600000;
  for (const aset of asetList) {
    if (['perbaikan', 'nonaktif'].includes(aset.status)) masalah.push(`${aset.nama} sedang tidak bisa dipinjam.`);
    if (aset.durasi_maks_jam && jam > aset.durasi_maks_jam) {
      masalah.push(`${aset.nama} maksimal dipinjam ${aset.durasi_maks_jam} jam.`);
    }
    const kapasitas = Array.isArray(aset.ruangan_detail) ? aset.ruangan_detail[0]?.kapasitas_orang : aset.ruangan_detail?.kapasitas_orang;
    if (kapasitas && payload.jumlah_peserta && payload.jumlah_peserta > kapasitas) {
      masalah.push(`${aset.nama} hanya muat ${kapasitas} orang.`);
    }
    const jamOperasional = cekJamOperasional(aset, payload.waktu_mulai, payload.waktu_selesai);
    if (jamOperasional) masalah.push(jamOperasional);
  }
  if (masalah.length) throw new AppError(masalah.join(' '), 400);

  // Cek awal bentrok jadwal supaya pengguna langsung tahu. Pengecekan yang mengikat
  // (dengan kunci baris) terjadi lagi saat pengajuan dikirim, di fungsi database kirim_pengajuan.
  const cek = await Promise.all(asetList.map((a) => cekKetersediaan(a.id, payload.waktu_mulai, payload.waktu_selesai)));
  const bentrok = asetList.filter((_, i) => {
    const c = cek[i];
    const lain = c.bentrok_peminjaman.filter((b) => b.nomor !== kecualiNomor);
    return c.bentrok_blokir_jadwal.length > 0 || lain.length > 0;
  });
  if (bentrok.length) {
    throw new AppError(`Jadwal tidak tersedia untuk: ${bentrok.map((a) => a.nama).join(', ')}.`, 409);
  }

  // Aturan bisnis #3: Admin OPD yang meminjam aset OPD-nya sendiri melewati verifikasi
  // dan selalu ke Kepala OPD, termasuk aset kecil.
  const diajukanAdminOpd = user.role === 'admin_opd' && user.opdId === opdPemilikId;
  // Cukup Admin OPD hanya bila SEMUA aset adalah aset kecil
  const perluKepalaOpd = diajukanAdminOpd || asetList.some((a) => !a.cukup_admin);

  return { asetIds, asetList, opdPemilikId, jenisPeminjaman, diajukanAdminOpd, perluKepalaOpd };
}

export async function buatPengajuan(user, payload) {
  await pastikanBolehMengajukan(user);
  const r = await periksaRencana(user, payload);

  const { data: id, error } = await supabaseAdmin.rpc('buat_pengajuan', {
    p_peminjam_id: user.id,
    p_opd_pemilik_id: r.opdPemilikId,
    p_jenis_peminjaman: r.jenisPeminjaman,
    p_diajukan_admin_opd: r.diajukanAdminOpd,
    p_perlu_kepala_opd: r.perluKepalaOpd,
    p_nama_kegiatan: payload.nama_kegiatan,
    p_tujuan: payload.tujuan ?? null,
    p_jumlah_peserta: payload.jumlah_peserta ?? null,
    p_waktu_mulai: payload.waktu_mulai,
    p_waktu_selesai: payload.waktu_selesai,
    p_aset_ids: r.asetIds,
  });
  if (error) throw errorDariRpc(error, 'Gagal menyimpan pengajuan.');

  return getPengajuan(user, id);
}

// ================= UBAH DRAF / REVISI =================

// Peminjam memperbaiki isi pengajuan yang masih draf atau dikembalikan untuk revisi.
// Kolom yang tidak dikirim tetap seperti semula; hasil gabungannya diperiksa ulang
// dengan aturan yang sama seperti saat membuat pengajuan.
export async function ubahPengajuan(user, id, perubahan) {
  const lama = await ambilPengajuanMilik(user, id);
  if (!STATUS_BISA_DIUBAH.includes(lama.status)) {
    throw new AppError('Isi pengajuan hanya bisa diubah saat masih draf atau perlu revisi.', 409);
  }
  const { data: detail, error: errDetail } = await supabaseAdmin
    .from('detail_peminjaman').select('aset_id').eq('peminjaman_id', id);
  if (errDetail) throw new AppError('Gagal mengambil aset pengajuan.', 500);

  const gabungan = {
    aset_ids: detail.map((d) => d.aset_id),
    nama_kegiatan: lama.nama_kegiatan,
    tujuan: lama.tujuan,
    jumlah_peserta: lama.jumlah_peserta,
    waktu_mulai: lama.waktu_mulai,
    waktu_selesai: lama.waktu_selesai,
    ...perubahan,
  };
  const cek = buatPengajuanSchema.safeParse(gabungan);
  if (!cek.success) throw new AppError(cek.error.issues.map((i) => i.message).join(' '), 400);
  const payload = cek.data;

  await pastikanBolehMengajukan(user);
  const r = await periksaRencana(user, payload, { kecualiNomor: lama.nomor });

  const { error } = await supabaseAdmin.rpc('ubah_pengajuan', {
    p_peminjaman_id: id,
    p_peminjam_id: user.id,
    p_opd_pemilik_id: r.opdPemilikId,
    p_jenis_peminjaman: r.jenisPeminjaman,
    p_diajukan_admin_opd: r.diajukanAdminOpd,
    p_perlu_kepala_opd: r.perluKepalaOpd,
    p_nama_kegiatan: payload.nama_kegiatan,
    p_tujuan: payload.tujuan ?? null,
    p_jumlah_peserta: payload.jumlah_peserta ?? null,
    p_waktu_mulai: payload.waktu_mulai,
    p_waktu_selesai: payload.waktu_selesai,
    p_aset_ids: r.asetIds,
  });
  if (error) throw errorDariRpc(error, 'Gagal menyimpan perubahan pengajuan.');

  // Dokumen untuk syarat yang tidak berlaku lagi (aset atau jenis peminjaman berubah) dihapus,
  // supaya peninjau tidak melihat berkas yang tidak relevan.
  const berlaku = new Set((await syaratBerlaku(r.asetList, r.jenisPeminjaman)).map((s) => s.id));
  const { data: dokumen } = await supabaseAdmin
    .from('dokumen_peminjaman').select('id, syarat_id, file_path').eq('peminjaman_id', id);
  const usang = (dokumen || []).filter((d) => !berlaku.has(d.syarat_id));
  if (usang.length) {
    await supabaseAdmin.storage.from(BUCKET_DOKUMEN).remove(usang.map((d) => d.file_path));
    await supabaseAdmin.from('dokumen_peminjaman').delete().in('id', usang.map((d) => d.id));
  }

  return { dataLama: { ...lama, aset_ids: gabungan.aset_ids }, data: await getPengajuan(user, id), dokumenDihapus: usang.length };
}

// ================= BACA =================

// Pengajuan milik user sendiri. Milik orang lain dijawab 404 (keberadaannya tidak dibocorkan).
async function ambilPengajuanMilik(user, id) {
  const { data, error } = await supabaseAdmin.from('peminjaman').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil pengajuan.', 500);
  if (!data || data.peminjam_id !== user.id) throw new AppError('Pengajuan tidak ditemukan.', 404);
  return data;
}

// Rincian pengajuan: aset, syarat beserta dokumennya, dan riwayat keputusan.
// denganTautan: tambahkan tautan unduh sementara (5 menit) untuk dokumen, dipakai peninjau.
export async function lengkapiPengajuan(pengajuan, { denganTautan = false } = {}) {
  const [detail, dokumen, riwayat] = await Promise.all([
    supabaseAdmin.from('detail_peminjaman').select('aset_id').eq('peminjaman_id', pengajuan.id),
    supabaseAdmin.from('dokumen_peminjaman').select('id, syarat_id, file_path, uploaded_at').eq('peminjaman_id', pengajuan.id),
    supabaseAdmin.from('persetujuan').select('tahap, peran, keputusan, catatan, waktu')
      .eq('peminjaman_id', pengajuan.id).order('waktu'),
  ]);
  if (detail.error || dokumen.error || riwayat.error) throw new AppError('Gagal mengambil rincian pengajuan.', 500);

  const tautan = new Map();
  if (denganTautan && dokumen.data.length) {
    await Promise.all(dokumen.data.map(async (d) => {
      const { data } = await supabaseAdmin.storage.from(BUCKET_DOKUMEN).createSignedUrl(d.file_path, 300);
      tautan.set(d.id, data?.signedUrl ?? null);
    }));
  }

  const asetList = await ambilAset(detail.data.map((d) => d.aset_id));
  const syarat = await syaratBerlaku(asetList, pengajuan.jenis_peminjaman);
  return {
    ...pengajuan,
    aset: asetList.map((a) => ({ id: a.id, nama: a.nama, kode_aset: a.kode_aset, jenis: a.jenis, cukup_admin: a.cukup_admin })),
    syarat_dokumen: syarat.map((s) => ({
      ...s,
      dokumen: dokumen.data
        .filter((d) => d.syarat_id === s.id)
        .map(({ id, uploaded_at }) => ({ id, uploaded_at, ...(denganTautan ? { url: tautan.get(id) } : {}) })),
    })),
    // Riwayat tanpa identitas peninjau; catatan revisi dibutuhkan peminjam untuk memperbaiki.
    riwayat: riwayat.data.map(({ tahap, peran, keputusan, catatan, waktu }) => ({ tahap, peran, keputusan, catatan, waktu })),
  };
}

export async function getPengajuan(user, id) {
  return lengkapiPengajuan(await ambilPengajuanMilik(user, id));
}

export async function listPengajuanSaya(user, { status }) {
  let query = supabaseAdmin
    .from('peminjaman')
    .select('id, nomor, nama_kegiatan, jenis_peminjaman, status, waktu_mulai, waktu_selesai, opd_pemilik_id, created_at')
    .eq('peminjam_id', user.id)
    .order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil daftar pengajuan.', 500);
  return data;
}

// ================= DOKUMEN =================

export async function unggahDokumen(user, id, syaratId, file) {
  const pengajuan = await ambilPengajuanMilik(user, id);
  if (!STATUS_BISA_DIUBAH.includes(pengajuan.status)) {
    throw new AppError('Dokumen hanya bisa diunggah saat pengajuan masih draf atau perlu revisi.', 409);
  }

  const { data: detail } = await supabaseAdmin.from('detail_peminjaman').select('aset_id').eq('peminjaman_id', id);
  const syarat = await syaratBerlaku(await ambilAset(detail.map((d) => d.aset_id)), pengajuan.jenis_peminjaman);
  if (!syarat.some((s) => s.id === syaratId)) {
    throw new AppError('Syarat dokumen ini tidak berlaku untuk pengajuan kamu.', 400);
  }

  const namaAman = file.originalname.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^[.-]+/, '').slice(-80) || 'dokumen';
  const path = `${id}/${syaratId}-${Date.now()}-${namaAman}`;
  const { error: errUpload } = await supabaseAdmin.storage
    .from(BUCKET_DOKUMEN)
    .upload(path, file.buffer, { contentType: file.mimetype });
  if (errUpload) throw new AppError(`Gagal mengunggah dokumen. Pastikan bucket "${BUCKET_DOKUMEN}" sudah dibuat (privat).`, 500);

  const { data, error } = await supabaseAdmin
    .from('dokumen_peminjaman')
    .insert({ peminjaman_id: id, syarat_id: syaratId, file_path: path })
    .select('id, syarat_id, uploaded_at')
    .single();
  if (error) {
    await supabaseAdmin.storage.from(BUCKET_DOKUMEN).remove([path]);
    throw new AppError('Gagal menyimpan data dokumen.', 500);
  }
  return data;
}

export async function hapusDokumen(user, id, dokumenId) {
  const pengajuan = await ambilPengajuanMilik(user, id);
  if (!STATUS_BISA_DIUBAH.includes(pengajuan.status)) {
    throw new AppError('Dokumen hanya bisa dihapus saat pengajuan masih draf atau perlu revisi.', 409);
  }
  const { data: dok, error } = await supabaseAdmin
    .from('dokumen_peminjaman').select('*').eq('id', dokumenId).eq('peminjaman_id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil dokumen.', 500);
  if (!dok) throw new AppError('Dokumen tidak ditemukan.', 404);

  await supabaseAdmin.storage.from(BUCKET_DOKUMEN).remove([dok.file_path]);
  const { error: errHapus } = await supabaseAdmin.from('dokumen_peminjaman').delete().eq('id', dokumenId);
  if (errHapus) throw new AppError('Gagal menghapus dokumen.', 500);
  return dok;
}

// ================= KIRIM =================

export async function kirimPengajuan(user, id) {
  const pengajuan = await lengkapiPengajuan(await ambilPengajuanMilik(user, id));
  if (!STATUS_BISA_DIUBAH.includes(pengajuan.status)) {
    throw new AppError('Pengajuan ini sudah dikirim atau tidak bisa dikirim lagi.', 409);
  }
  await pastikanBolehMengajukan(user);

  // Aturan bisnis #6: hanya syarat wajib yang menghalangi pengiriman
  const kurang = pengajuan.syarat_dokumen.filter((s) => s.wajib && s.dokumen.length === 0);
  if (kurang.length) {
    throw new AppError(`Dokumen wajib belum diunggah: ${kurang.map((s) => s.nama_dokumen).join(', ')}.`, 400);
  }

  const statusBaru = pengajuan.diajukan_admin_opd ? 'menunggu_persetujuan' : 'menunggu_verifikasi';
  const { error } = await supabaseAdmin.rpc('kirim_pengajuan', { p_peminjaman_id: id, p_status_baru: statusBaru });
  if (error) throw errorDariRpc(error, 'Gagal mengirim pengajuan.');

  return { dataLama: { status: pengajuan.status }, data: await getPengajuan(user, id) };
}

// ================= BATAL =================

export async function batalkanPengajuan(user, id, alasan) {
  const pengajuan = await ambilPengajuanMilik(user, id);
  if (!STATUS_BISA_DIBATALKAN.includes(pengajuan.status)) {
    throw new AppError('Pengajuan dengan status ini tidak bisa dibatalkan.', 409);
  }

  // .eq('status', ...) mencegah membatalkan pengajuan yang statusnya baru saja berubah
  const { data, error } = await supabaseAdmin
    .from('peminjaman')
    .update({ status: 'batal' })
    .eq('id', id)
    .eq('status', pengajuan.status)
    .select('id');
  if (error) throw new AppError('Gagal membatalkan pengajuan.', 500);
  if (!data.length) throw new AppError('Status pengajuan baru saja berubah. Muat ulang lalu coba lagi.', 409);

  return { dataLama: { status: pengajuan.status }, dataBaru: { status: 'batal', alasan: alasan ?? null } };
}
