import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { lengkapiPengajuan } from './pengajuan.service.js';
import { terbitkanSurat, batalkanSurat } from './suratIzin.service.js';

// UC-23: verifikasi oleh Admin OPD pemilik aset.
// UC-24: persetujuan oleh Kepala OPD pemilik aset atau pejabat delegasi (a.n./Plh./Plt.),
//        atau oleh Admin OPD bila semua aset adalah aset kecil.

const PESAN_RPC = {
  PENGAJUAN_SENDIRI: ['Kamu tidak boleh memutuskan pengajuan milikmu sendiri.', 403],
  STATUS_BERUBAH: ['Status pengajuan baru saja berubah (mungkin sudah diputuskan orang lain). Muat ulang lalu coba lagi.', 409],
};

const STATUS_SETELAH = {
  verifikasi: { revisi: 'perlu_revisi', ditolak: 'ditolak' }, // diterima: lihat verifikasi()
  persetujuan: { diterima: 'disetujui', revisi: 'perlu_revisi', ditolak: 'ditolak' },
};

// ================= HELPER: siapa peninjau pengajuan ini =================

function tanggalWib() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

// Delegasi aktif hari ini untuk user. opdId opsional untuk menyaring satu OPD.
// Aturan #10: delegasi hanya untuk pejabat struktural, bukan Admin OPD.
export async function delegasiAktif(user, opdId = null) {
  if (!user.pejabatStruktural || user.role === 'admin_opd') return [];
  const { data, error } = await supabaseAdmin
    .from('delegasi')
    .select('id, opd_id, jenis, mulai, selesai, pemberi_id')
    .eq('penerima_id', user.id)
    .eq('aktif', true);
  if (error) throw new AppError('Gagal memeriksa delegasi.', 500);
  const hariIni = tanggalWib();
  return data.filter((d) => d.mulai <= hariIni && hariIni <= d.selesai && (opdId === null || d.opd_id === opdId));
}

async function punyaIzin(user, nama) {
  const { data, error } = await supabaseAdmin
    .from('role_permissions')
    .select('permission_id, permissions!inner(nama)')
    .eq('role_id', user.roleId)
    .eq('permissions.nama', nama)
    .maybeSingle();
  if (error) throw new AppError('Gagal memeriksa hak akses.', 500);
  return Boolean(data);
}

const isAdminPemilik = (user, p) => user.role === 'admin_opd' && Boolean(user.opdId) && user.opdId === p.opd_pemilik_id;
const isKepalaPemilik = (user, p) => user.role === 'kepala_opd' && Boolean(user.opdId) && user.opdId === p.opd_pemilik_id;

// Pengajuan yang boleh dilihat peninjau. Selain itu dijawab 404.
async function ambilUntukPeninjau(user, id) {
  const { data: p, error } = await supabaseAdmin.from('peminjaman').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil pengajuan.', 500);
  if (!p || p.status === 'draf') throw new AppError('Pengajuan tidak ditemukan.', 404);

  const boleh = user.role === 'super_admin' || isAdminPemilik(user, p) || isKepalaPemilik(user, p)
    || (await delegasiAktif(user, p.opd_pemilik_id)).length > 0;
  if (!boleh) throw new AppError('Pengajuan tidak ditemukan.', 404);
  return p;
}

async function ambilPenandatangan(user) {
  const { data, error } = await supabaseAdmin.from('users').select('id, nama, nip, jabatan, nik_ttd').eq('id', user.id).maybeSingle();
  if (error || !data) throw new AppError('Gagal mengambil data penandatangan.', 500);
  return data;
}

// Surat terbit dulu (barisnya unik per pengajuan, jadi juga mencegah dua persetujuan bersamaan),
// lalu keputusan disimpan. Bila keputusan gagal, surat dibatalkan lagi.
async function putuskanDenganSurat(args, opsiSurat) {
  const surat = await terbitkanSurat(opsiSurat);
  try {
    await putuskan(args);
  } catch (err) {
    await batalkanSurat(surat);
    throw err;
  }
  return surat;
}

async function putuskan(args) {
  const { error } = await supabaseAdmin.rpc('putuskan_pengajuan', args);
  if (!error) return;
  const kode = Object.keys(PESAN_RPC).find((k) => error.message?.includes(k));
  if (kode) throw new AppError(...PESAN_RPC[kode]);
  throw new AppError('Gagal menyimpan keputusan.', 500);
}

// Notifikasi tidak boleh menggagalkan keputusan yang sudah tersimpan.
async function beriTahuPeminjam(p, judul, pesan) {
  const { error } = await supabaseAdmin.from('notifikasi').insert({ user_id: p.peminjam_id, judul, pesan });
  if (error) console.error('Gagal membuat notifikasi:', error.message, { peminjamanId: p.id });
}

const NOTIF = {
  perlu_revisi: (p, c) => [`Pengajuan ${p.nomor} perlu revisi`, `Perbaiki pengajuan "${p.nama_kegiatan}" lalu kirim ulang. Catatan: ${c}`],
  ditolak: (p, c) => [`Pengajuan ${p.nomor} ditolak`, `Pengajuan "${p.nama_kegiatan}" ditolak. Alasan: ${c}`],
  menunggu_persetujuan: (p) => [`Pengajuan ${p.nomor} lolos verifikasi`, `Pengajuan "${p.nama_kegiatan}" diteruskan ke Kepala OPD untuk persetujuan.`],
  disetujui: (p) => [`Pengajuan ${p.nomor} disetujui`, `Pengajuan "${p.nama_kegiatan}" disetujui. Surat izin akan tersedia di halaman pengajuan.`],
};

// ================= DAFTAR DAN DETAIL =================

export async function listMasuk(user, { tahap, status }) {
  const tahapDipakai = tahap ?? (user.role === 'admin_opd' ? 'verifikasi' : 'persetujuan');

  let opdIds;
  if (user.role === 'super_admin') {
    opdIds = null; // semua OPD, hanya melihat
  } else if (tahapDipakai === 'verifikasi') {
    if (user.role !== 'admin_opd' || !user.opdId) throw new AppError('Daftar verifikasi hanya untuk Admin OPD.', 403);
    opdIds = [user.opdId];
  } else {
    opdIds = [
      ...(user.role === 'kepala_opd' && user.opdId ? [user.opdId] : []),
      ...(await delegasiAktif(user)).map((d) => d.opd_id),
    ];
    if (!opdIds.length) throw new AppError('Daftar persetujuan hanya untuk Kepala OPD atau pejabat yang menerima delegasi.', 403);
  }

  const statusDipakai = status ?? (tahapDipakai === 'verifikasi' ? 'menunggu_verifikasi' : 'menunggu_persetujuan');
  let query = supabaseAdmin
    .from('peminjaman')
    .select('id, nomor, nama_kegiatan, jenis_peminjaman, status, waktu_mulai, waktu_selesai, opd_pemilik_id, perlu_kepala_opd, diajukan_admin_opd, peminjam_id, created_at')
    .eq('status', statusDipakai)
    .order('waktu_mulai');
  if (opdIds) query = query.in('opd_pemilik_id', [...new Set(opdIds)]);

  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil pengajuan masuk.', 500);
  return { tahap: tahapDipakai, status: statusDipakai, items: data };
}

export async function detailMasuk(user, id) {
  const p = await ambilUntukPeninjau(user, id);
  const { data: peminjam } = await supabaseAdmin
    .from('users')
    .select('id, nama, email, no_hp, jabatan, opd_id, roles(nama)')
    .eq('id', p.peminjam_id)
    .maybeSingle();
  return {
    ...(await lengkapiPengajuan(p, { denganTautan: true })),
    peminjam: peminjam
      ? { nama: peminjam.nama, email: peminjam.email, no_hp: peminjam.no_hp, jabatan: peminjam.jabatan,
          opd_id: peminjam.opd_id, peran: peminjam.roles?.nama ?? null }
      : null,
  };
}

// ================= UC-23: VERIFIKASI =================

export async function verifikasi(user, id, { keputusan, catatan }) {
  const p = await ambilUntukPeninjau(user, id);
  if (!isAdminPemilik(user, p)) throw new AppError('Hanya Admin OPD pemilik aset yang bisa memverifikasi.', 403);
  if (p.peminjam_id === user.id) throw new AppError(...PESAN_RPC.PENGAJUAN_SENDIRI);
  if (p.status !== 'menunggu_verifikasi') throw new AppError('Pengajuan ini tidak sedang menunggu verifikasi.', 409);

  // Diterima: semua aset kecil -> langsung disetujui Admin OPD; selain itu -> ke Kepala OPD.
  const cukupAdmin = keputusan === 'diterima' && !p.perlu_kepala_opd;
  const statusBaru = keputusan === 'diterima'
    ? (cukupAdmin ? 'disetujui' : 'menunggu_persetujuan')
    : STATUS_SETELAH.verifikasi[keputusan];

  const args = {
    p_peminjaman_id: p.id, p_status_lama: p.status, p_status_baru: statusBaru, p_user_id: user.id,
    p_delegasi_id: null, p_tahap: 'verifikasi', p_peran: 'admin_opd', p_keputusan: keputusan,
    p_catatan: catatan ?? null, p_sekaligus_setujui: cukupAdmin,
  };
  // Aset kecil: Admin OPD sekaligus menerbitkan surat izin bertanda QR (tanpa TTE).
  const surat = cukupAdmin
    ? await putuskanDenganSurat(args, { pengajuan: p, penandatangan: await ambilPenandatangan(user), metode: 'qr' })
    : (await putuskan(args), null);
  await beriTahuPeminjam(p, ...NOTIF[statusBaru](p, catatan));
  return {
    dataLama: { status: p.status },
    dataBaru: { status: statusBaru, keputusan, catatan: catatan ?? null, nomor_surat: surat?.nomor_surat ?? null },
  };
}

// ================= UC-24: PERSETUJUAN =================

// passphrase: hanya untuk keputusan "diterima" (tanda tangan elektronik). Tidak disimpan maupun di-log.
export async function setujui(user, id, { keputusan, catatan }, passphrase = null) {
  const p = await ambilUntukPeninjau(user, id);
  if (p.peminjam_id === user.id) throw new AppError(...PESAN_RPC.PENGAJUAN_SENDIRI);
  if (p.status !== 'menunggu_persetujuan') throw new AppError('Pengajuan ini tidak sedang menunggu persetujuan.', 409);

  // Kepala OPD pemilik (dengan izin pengajuan.setujui), atau pejabat dengan delegasi aktif untuk OPD itu.
  let peran = null;
  let delegasi = null;
  if (isKepalaPemilik(user, p) && (await punyaIzin(user, 'pengajuan.setujui'))) {
    peran = 'kepala_opd';
  } else {
    [delegasi] = await delegasiAktif(user, p.opd_pemilik_id);
    if (delegasi) peran = 'delegasi';
  }
  const delegasiId = delegasi?.id ?? null;
  if (!peran) throw new AppError('Hanya Kepala OPD pemilik aset atau pejabat yang menerima delegasi yang bisa menyetujui.', 403);

  const statusBaru = STATUS_SETELAH.persetujuan[keputusan];
  const args = {
    p_peminjaman_id: p.id, p_status_lama: p.status, p_status_baru: statusBaru, p_user_id: user.id,
    p_delegasi_id: delegasiId, p_tahap: 'persetujuan', p_peran: peran, p_keputusan: keputusan,
    p_catatan: catatan ?? null, p_sekaligus_setujui: false,
  };

  let surat = null;
  if (keputusan === 'diterima') {
    if (!passphrase) throw new AppError('Passphrase tanda tangan elektronik wajib diisi untuk menyetujui.', 400);
    surat = await putuskanDenganSurat(args, {
      pengajuan: p, penandatangan: await ambilPenandatangan(user), metode: 'tte',
      keterangan: delegasi ? delegasi.jenis : 'langsung', delegasi, passphrase,
    });
  } else {
    await putuskan(args);
  }
  await beriTahuPeminjam(p, ...NOTIF[statusBaru](p, catatan));
  return {
    dataLama: { status: p.status },
    dataBaru: {
      status: statusBaru, keputusan, catatan: catatan ?? null, peran, delegasi_id: delegasiId,
      nomor_surat: surat?.nomor_surat ?? null,
    },
  };
}
