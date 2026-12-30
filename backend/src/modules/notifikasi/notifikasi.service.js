import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Notifikasi di dalam aplikasi untuk akun yang sedang login (ikon lonceng di frontend).
// Notifikasi dibuat oleh modul lain (keputusan pengajuan, serah terima, sanksi, delegasi, dll.).

export async function list(user, { belum_dibaca: belumDibaca, limit, sebelum }) {
  let query = supabaseAdmin
    .from('notifikasi')
    .select('id, judul, pesan, dibaca, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (belumDibaca === 'true') query = query.eq('dibaca', false);
  if (sebelum) query = query.lt('created_at', sebelum); // halaman berikutnya
  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil notifikasi.', 500);
  return { items: data, berikutnya: data.length === limit ? data.at(-1).created_at : null };
}

export async function jumlahBelumDibaca(user) {
  const { count, error } = await supabaseAdmin
    .from('notifikasi')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('dibaca', false);
  if (error) throw new AppError('Gagal menghitung notifikasi.', 500);
  return { belum_dibaca: count ?? 0 };
}

export async function tandaiDibaca(user, id) {
  const { data, error } = await supabaseAdmin
    .from('notifikasi')
    .update({ dibaca: true })
    .eq('id', id)
    .eq('user_id', user.id) // hanya notifikasi milik sendiri
    .select('id, dibaca');
  if (error) throw new AppError('Gagal memperbarui notifikasi.', 500);
  if (!data.length) throw new AppError('Notifikasi tidak ditemukan.', 404);
  return data[0];
}

export async function tandaiSemuaDibaca(user) {
  const { data, error } = await supabaseAdmin
    .from('notifikasi')
    .update({ dibaca: true })
    .eq('user_id', user.id)
    .eq('dibaca', false)
    .select('id');
  if (error) throw new AppError('Gagal memperbarui notifikasi.', 500);
  return { ditandai: data.length };
}
