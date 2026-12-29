import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Aturan bisnis #8 dan #9. Blokir otomatis dibuat di database:
// - trigger sanksi_akumulasi saat pelanggaran baru tercatat
// - fungsi proses_sanksi_harian (cron) untuk lewat tenggat, blokir selesai, dan pengajuan kedaluwarsa
// Modul ini menyediakan daftar pelanggaran, pembatalan salah catat (UC-39), dan pemicu proses harian.

const PENYELESAIAN_TERBUKA = ['menunggu_penyelesaian', 'sudah_lapor', 'lewat_tenggat'];

const KOLOM = `
  id, peminjaman_id, detail_peminjaman_id, user_id, jenis, keterangan, lama_terlambat_jam,
  nomor_berita_acara, bentuk_penyelesaian, spesifikasi_pengganti, tenggat, perpanjangan_hingga,
  status_penyelesaian, dibatalkan, alasan_batal, created_at,
  peminjaman:peminjaman_id ( id, nomor, nama_kegiatan, opd_pemilik_id )
`;

const PESAN_RPC = {
  PELANGGARAN_TIDAK_ADA: ['Pelanggaran tidak ditemukan.', 404],
  SUDAH_DIBATALKAN: ['Pelanggaran ini sudah dibatalkan.', 409],
};

// ================= PEMINJAM: PELANGGARAN DAN BLOKIR SAYA =================

export async function listSaya(user) {
  const sekarang = new Date().toISOString();
  const [pelanggaran, blokir] = await Promise.all([
    supabaseAdmin.from('pelanggaran').select(KOLOM).eq('user_id', user.id).eq('dibatalkan', false)
      .order('created_at', { ascending: false }),
    supabaseAdmin.from('blokir_akun').select('id, sebab, mulai, selesai, durasi_hari')
      .eq('user_id', user.id).eq('status', 'aktif').gt('selesai', sekarang).order('selesai'),
  ]);
  if (pelanggaran.error || blokir.error) throw new AppError('Gagal mengambil data pelanggaran.', 500);

  const kewajibanTerbuka = pelanggaran.data.filter((p) => PENYELESAIAN_TERBUKA.includes(p.status_penyelesaian));
  return {
    boleh_mengajukan: blokir.data.length === 0 && kewajibanTerbuka.length === 0,
    diblokir_sampai: blokir.data.at(-1)?.selesai ?? null,
    blokir_aktif: blokir.data,
    kewajiban_terbuka: kewajibanTerbuka.length,
    pelanggaran: pelanggaran.data,
  };
}

// ================= ADMIN OPD: PELANGGARAN PADA ASET OPD-NYA =================

export async function listOpd(user, filter) {
  if (user.role !== 'super_admin' && !(user.role === 'admin_opd' && user.opdId)) {
    throw new AppError('Daftar pelanggaran hanya untuk Admin OPD.', 403);
  }
  let query = supabaseAdmin
    .from('pelanggaran')
    .select(KOLOM.replace('peminjaman:peminjaman_id (', 'peminjaman:peminjaman_id!inner ('))
    .order('created_at', { ascending: false });
  if (user.role !== 'super_admin') query = query.eq('peminjaman.opd_pemilik_id', user.opdId);
  if (filter.jenis) query = query.eq('jenis', filter.jenis);
  if (filter.status_penyelesaian) query = query.eq('status_penyelesaian', filter.status_penyelesaian);
  if (filter.termasuk_dibatalkan !== 'true') query = query.eq('dibatalkan', false);

  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil daftar pelanggaran.', 500);
  return data;
}

// ================= UC-39: BATALKAN PELANGGARAN SALAH CATAT =================

export async function batalkan(user, id, alasan) {
  const { data: p, error } = await supabaseAdmin
    .from('pelanggaran')
    .select('id, user_id, jenis, dibatalkan, status_penyelesaian, peminjaman:peminjaman_id ( opd_pemilik_id )')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new AppError('Gagal mengambil pelanggaran.', 500);

  // Admin OPD pemilik aset (tempat pelanggaran dicatat) atau Super Admin.
  const adminPemilik = user.role === 'admin_opd' && Boolean(user.opdId) && p?.peminjaman?.opd_pemilik_id === user.opdId;
  if (!p || !(adminPemilik || user.role === 'super_admin')) throw new AppError(...PESAN_RPC.PELANGGARAN_TIDAK_ADA);
  if (p.user_id === user.id) throw new AppError('Kamu tidak boleh membatalkan pelanggaranmu sendiri.', 403);
  if (p.dibatalkan) throw new AppError(...PESAN_RPC.SUDAH_DIBATALKAN);

  const { data, error: errRpc } = await supabaseAdmin.rpc('batalkan_pelanggaran', {
    p_pelanggaran_id: id, p_user_id: user.id, p_alasan: alasan,
  });
  if (errRpc) {
    const kode = Object.keys(PESAN_RPC).find((k) => errRpc.message?.includes(k));
    if (kode) throw new AppError(...PESAN_RPC[kode]);
    throw new AppError('Gagal membatalkan pelanggaran.', 500);
  }
  return {
    data,
    dataLama: { dibatalkan: false, jenis: p.jenis, status_penyelesaian: p.status_penyelesaian },
    dataBaru: { dibatalkan: true, alasan_batal: alasan, blokir_dibatalkan: data?.blokir_dibatalkan ?? 0 },
  };
}

// ================= PROSES HARIAN (cron atau manual oleh Super Admin) =================

export async function jalankanProsesHarian() {
  const { data, error } = await supabaseAdmin.rpc('proses_sanksi_harian', { p_batas_revisi_hari: 3 });
  if (error) throw new AppError(`Gagal menjalankan proses sanksi harian: ${error.message}`, 500);
  return data;
}
