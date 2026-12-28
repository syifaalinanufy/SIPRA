import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { getAsetById } from './aset.service.js';

// UC-15: Admin OPD memblokir jadwal aset (mis. untuk pemeliharaan terjadwal).
export async function createBlokirJadwal(asetId, payload, userId) {
  await getAsetById(asetId);

  const { data, error } = await supabaseAdmin
    .from('blokir_jadwal')
    .insert({
      aset_id: asetId,
      dibuat_oleh: userId,
      mulai: payload.mulai,
      selesai: payload.selesai,
      alasan: payload.alasan ?? null,
    })
    .select()
    .single();
  if (error) throw new AppError('Gagal membuat blokir jadwal.', 500);
  return data;
}

export async function listBlokirJadwal(asetId) {
  const { data, error } = await supabaseAdmin
    .from('blokir_jadwal')
    .select('*')
    .eq('aset_id', asetId)
    .order('mulai');
  if (error) throw new AppError('Gagal mengambil blokir jadwal.', 500);
  return data;
}

export async function hapusBlokirJadwal(id) {
  const { error } = await supabaseAdmin.from('blokir_jadwal').delete().eq('id', id);
  if (error) throw new AppError('Gagal menghapus blokir jadwal.', 500);
}

// UC-18: cek ketersediaan aset di rentang waktu tertentu.
// Dipakai Modul 1 (kalender) MAUPUN dipanggil Modul 2 saat validasi pengajuan (titik sambung API).
// "Bentrok" berarti ada BLOKIR_JADWAL yang tumpang tindih, ATAU ada PEMINJAMAN aktif yang tumpang tindih.
export async function cekKetersediaan(asetId, mulai, selesai) {
  await getAsetById(asetId);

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
    bentrok_blokir_jadwal: blokir,
    bentrok_peminjaman: bentrokPeminjaman.map((p) => ({
      nomor: p.nomor,
      waktu_mulai: p.waktu_mulai,
      waktu_selesai: p.waktu_selesai,
      status: p.status,
    })),
  };
}

// UC-18: data buat kalender ketersediaan satu bulan (dipakai frontend bikin tampilan kalender)
export async function kalenderKetersediaan(asetId, bulan, tahun) {
  const mulaiBulan = new Date(Date.UTC(tahun, bulan - 1, 1));
  const selesaiBulan = new Date(Date.UTC(tahun, bulan, 1));

  const hasil = await cekKetersediaan(asetId, mulaiBulan.toISOString(), selesaiBulan.toISOString());
  return hasil;
}
