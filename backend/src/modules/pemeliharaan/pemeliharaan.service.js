import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { getAsetMilikUser } from '../aset/aset.service.js';

// UC-14: Admin OPD mencatat sesi pemeliharaan rutin untuk suatu aset (bukan karena pelanggaran).
export async function createPemeliharaan(payload, user) {
  await getAsetMilikUser(payload.aset_id, user); // menolak 403/404 kalau bukan aset OPD sendiri

  const { data, error } = await supabaseAdmin
    .from('pemeliharaan')
    .insert({
      aset_id: payload.aset_id,
      tanggal: payload.tanggal ?? new Date().toISOString().slice(0, 10),
      deskripsi: payload.deskripsi,
      pelaksana: 'opd',
      status: 'dijadwalkan',
    })
    .select()
    .single();
  if (error) throw new AppError('Gagal mencatat pemeliharaan.', 500);
  return data;
}

export async function listPemeliharaanByAset(asetId, user) {
  await getAsetMilikUser(asetId, user);

  const { data, error } = await supabaseAdmin
    .from('pemeliharaan')
    .select('*')
    .eq('aset_id', asetId)
    .order('tanggal', { ascending: false });
  if (error) throw new AppError('Gagal mengambil riwayat pemeliharaan.', 500);
  return data;
}

async function getPemeliharaanAtauThrow(id) {
  const { data, error } = await supabaseAdmin.from('pemeliharaan').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data pemeliharaan.', 500);
  if (!data) throw new AppError('Data pemeliharaan tidak ditemukan.', 404);
  return data;
}

export async function updateStatusPemeliharaan(id, status, user) {
  const pemeliharaan = await getPemeliharaanAtauThrow(id);
  await getAsetMilikUser(pemeliharaan.aset_id, user); // pastikan aset ini milik OPD user

  const { data, error } = await supabaseAdmin
    .from('pemeliharaan')
    .update({ status })
    .eq('id', id)
    .select()
    .single();
  if (error) throw new AppError('Gagal memperbarui status pemeliharaan.', 500);

  // Kalau pemeliharaan rutin (bukan dari pelanggaran) sudah selesai dan aset lagi "perbaikan",
  // kembalikan aset jadi tersedia & kondisinya baik.
  if (status === 'selesai' && !pemeliharaan.pelanggaran_id) {
    await supabaseAdmin
      .from('aset')
      .update({ status: 'tersedia', kondisi: 'baik' })
      .eq('id', pemeliharaan.aset_id)
      .eq('status', 'perbaikan');
  }

  return data;
}
