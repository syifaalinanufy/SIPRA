import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Ulasan peminjam setelah peminjaman selesai. Satu ulasan per pengajuan (berlaku untuk semua asetnya).

export async function buatUlasan(user, peminjamanId, { rating, komentar }) {
  const { data: p, error } = await supabaseAdmin.from('peminjaman').select('id, peminjam_id, status').eq('id', peminjamanId).maybeSingle();
  if (error) throw new AppError('Gagal mengambil pengajuan.', 500);
  if (!p || p.peminjam_id !== user.id) throw new AppError('Pengajuan tidak ditemukan.', 404);
  if (p.status !== 'selesai') throw new AppError('Ulasan bisa diberikan setelah peminjaman selesai.', 409);

  const { data: ada } = await supabaseAdmin.from('ulasan').select('id').eq('peminjaman_id', p.id).maybeSingle();
  if (ada) throw new AppError('Kamu sudah memberi ulasan untuk peminjaman ini.', 409);

  const { data, error: errInsert } = await supabaseAdmin
    .from('ulasan')
    .insert({ peminjaman_id: p.id, rating, komentar: komentar || null })
    .select('id, peminjaman_id, rating, komentar, created_at')
    .single();
  // Unik per pengajuan: dua kiriman bersamaan, yang kedua gagal di sini.
  if (errInsert) throw new AppError('Kamu sudah memberi ulasan untuk peminjaman ini.', 409);
  return data;
}

// Publik: ringkasan ulasan sebuah aset untuk halaman katalog. Nama peminjam tidak ditampilkan.
export async function ulasanAset(asetId) {
  const { data: aset } = await supabaseAdmin.from('aset').select('id, tingkat_akses, status').eq('id', asetId).maybeSingle();
  if (!aset || aset.tingkat_akses === 'tidak_dipinjam' || aset.status === 'nonaktif') {
    throw new AppError('Aset tidak ditemukan.', 404);
  }

  const { data: detail, error } = await supabaseAdmin.from('detail_peminjaman').select('peminjaman_id').eq('aset_id', asetId);
  if (error) throw new AppError('Gagal mengambil ulasan.', 500);
  const ids = [...new Set(detail.map((d) => d.peminjaman_id))];
  if (!ids.length) return { aset_id: asetId, jumlah: 0, rata_rata: null, sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, terbaru: [] };

  const { data: ulasan, error: errUlasan } = await supabaseAdmin
    .from('ulasan').select('rating, komentar, created_at').in('peminjaman_id', ids).order('created_at', { ascending: false });
  if (errUlasan) throw new AppError('Gagal mengambil ulasan.', 500);

  const sebaran = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const u of ulasan) sebaran[u.rating] += 1;
  const rata = ulasan.length ? Math.round((ulasan.reduce((n, u) => n + u.rating, 0) / ulasan.length) * 10) / 10 : null;
  return {
    aset_id: asetId,
    jumlah: ulasan.length,
    rata_rata: rata,
    sebaran,
    terbaru: ulasan
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 10)
      .map(({ rating, komentar, created_at }) => ({ rating, komentar, created_at })),
  };
}
