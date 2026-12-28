import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

export async function listOpd() {
  const { data, error } = await supabaseAdmin.from('opd').select('*').order('nama');
  if (error) throw new AppError('Gagal mengambil data OPD.', 500);
  return data;
}

export async function getOpdById(id) {
  const { data, error } = await supabaseAdmin.from('opd').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data OPD.', 500);
  if (!data) throw new AppError('OPD tidak ditemukan.', 404);
  return data;
}

export async function createOpd(payload) {
  const { data: existing } = await supabaseAdmin
    .from('opd')
    .select('id')
    .eq('kode', payload.kode)
    .maybeSingle();
  if (existing) throw new AppError(`Kode OPD "${payload.kode}" sudah dipakai.`, 409);

  const { data, error } = await supabaseAdmin.from('opd').insert(payload).select().single();
  if (error) throw new AppError('Gagal membuat OPD.', 500);
  return data;
}

export async function updateOpd(id, payload) {
  await getOpdById(id); // memastikan ada, melempar 404 jika tidak

  const { data, error } = await supabaseAdmin
    .from('opd')
    .update(payload)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new AppError('Gagal memperbarui OPD.', 500);
  return data;
}

export async function deleteOpd(id) {
  await getOpdById(id);

  const { data: aset } = await supabaseAdmin.from('aset').select('id').eq('opd_id', id).limit(1);
  if (aset && aset.length > 0) {
    throw new AppError('OPD tidak bisa dihapus karena masih punya data aset.', 409);
  }

  const { error } = await supabaseAdmin.from('opd').delete().eq('id', id);
  if (error) throw new AppError('Gagal menghapus OPD.', 500);
}
