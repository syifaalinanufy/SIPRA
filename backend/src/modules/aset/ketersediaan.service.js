import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { getAsetById, getAsetMilikUser, isPengelolaAset } from './aset.service.js';

// UC-15: Admin OPD memblokir jadwal aset (mis. untuk pemeliharaan terjadwal).
export async function createBlokirJadwal(asetId, payload, user) {
  await getAsetMilikUser(asetId, user);

  const { data, error } = await supabaseAdmin
    .from('blokir_jadwal')
    .insert({
      aset_id: asetId,
      dibuat_oleh: user.id,
      mulai: payload.mulai,
      selesai: payload.selesai,
      alasan: payload.alasan ?? null,
    })
    .select()
    .single();
  if (error) throw new AppError('Gagal membuat blokir jadwal.', 500);
  return data;
}

export async function listBlokirJadwal(asetId, user) {
  await getAsetMilikUser(asetId, user);
  const { data, error } = await supabaseAdmin
    .from('blokir_jadwal')
    .select('*')
    .eq('aset_id', asetId)
    .order('mulai');
  if (error) throw new AppError('Gagal mengambil blokir jadwal.', 500);
  return data;
}

// Mengembalikan baris yang dihapus, untuk dicatat di audit_log.
export async function hapusBlokirJadwal(asetId, blokirId, user) {
  await getAsetMilikUser(asetId, user);

  // Blokir harus milik aset yang ada di URL.
  const { data: blokir, error: errGet } = await supabaseAdmin
    .from('blokir_jadwal')
    .select('*')
    .eq('id', blokirId)
    .eq('aset_id', asetId)
    .maybeSingle();
  if (errGet) throw new AppError('Gagal mengambil blokir jadwal.', 500);
  if (!blokir) throw new AppError('Blokir jadwal tidak ditemukan.', 404);

  const { error } = await supabaseAdmin.from('blokir_jadwal').delete().eq('id', blokirId);
  if (error) throw new AppError('Gagal menghapus blokir jadwal.', 500);
  return blokir;
}

// UC-18: cek ketersediaan aset di rentang waktu tertentu.
// Dipakai Modul 1 (kalender) MAUPUN dipanggil Modul 2 saat validasi pengajuan (titik sambung API).
// "Bentrok" berarti ada BLOKIR_JADWAL yang tumpang tindih, ATAU ada PEMINJAMAN aktif yang tumpang tindih.
// user opsional: dipanggil dari route (ada user) maupun dari service Modul 2.
// Selain pengelola aset, nomor pengajuan, status, dan alasan blokir tidak ditampilkan.
export async function cekKetersediaan(asetId, mulai, selesai, user = null) {
  const aset = await getAsetById(asetId);
  const pengelola = !user || isPengelolaAset(aset, user); // tanpa user = panggilan internal server

  const { data: blokir, error: errBlokir } = await supabaseAdmin
    .from('blokir_jadwal')
    .select('id, mulai, selesai, alasan')
    .eq('aset_id', asetId)
    .lt('mulai', selesai)
    .gt('selesai', mulai);
  if (errBlokir) throw new AppError('Gagal mengecek blokir jadwal.', 500);

  // Peminjaman yang masih dianggap "mengunci" jadwal: belum selesai/batal/ditolak/kedaluwarsa
  const STATUS_AKTIF = [
    'menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan',
    'disetujui', 'dipinjam', 'menunggu_penyelesaian',
  ];

  const { data: detailAset, error: errDetail } = await supabaseAdmin
    .from('detail_peminjaman')
    .select('peminjaman:peminjaman_id (id, nomor, waktu_mulai, waktu_selesai, status)')
    .eq('aset_id', asetId);
  if (errDetail) throw new AppError('Gagal mengecek jadwal peminjaman.', 500);

  const bentrokPeminjaman = (detailAset || [])
    .map((d) => d.peminjaman)
    .filter((p) => p && STATUS_AKTIF.includes(p.status))
    .filter((p) => new Date(p.waktu_mulai) < new Date(selesai) && new Date(p.waktu_selesai) > new Date(mulai));

  const tersedia = blokir.length === 0 && bentrokPeminjaman.length === 0;

  return {
    tersedia,
    bentrok_blokir_jadwal: blokir.map((b) =>
      pengelola ? b : { mulai: b.mulai, selesai: b.selesai },
    ),
    bentrok_peminjaman: bentrokPeminjaman.map((p) =>
      pengelola
        ? { nomor: p.nomor, waktu_mulai: p.waktu_mulai, waktu_selesai: p.waktu_selesai, status: p.status }
        : { waktu_mulai: p.waktu_mulai, waktu_selesai: p.waktu_selesai },
    ),
  };
}

// UC-18: data buat kalender ketersediaan satu bulan (dipakai frontend bikin tampilan kalender)
export async function kalenderKetersediaan(asetId, bulan, tahun, user = null) {
  const mulaiBulan = new Date(Date.UTC(tahun, bulan - 1, 1));
  const selesaiBulan = new Date(Date.UTC(tahun, bulan, 1));

  const hasil = await cekKetersediaan(asetId, mulaiBulan.toISOString(), selesaiBulan.toISOString(), user);
  return hasil;
}
