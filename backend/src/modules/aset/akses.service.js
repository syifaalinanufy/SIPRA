import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { getAsetById } from './aset.service.js';

// UC-13: atur apakah aset ini terbuka untuk semua OPD, atau hanya OPD tertentu (whitelist).
export async function setAksesOpd(asetId, { semua_opd, opd_ids }) {
  await getAsetById(asetId);

  const { error: errUpdate } = await supabaseAdmin.from('aset').update({ semua_opd }).eq('id', asetId);
  if (errUpdate) throw new AppError('Gagal memperbarui pengaturan akses.', 500);

  // Selalu reset whitelist lama, lalu isi ulang sesuai yang baru (lebih aman daripada diff manual)
  await supabaseAdmin.from('akses_opd').delete().eq('aset_id', asetId);

  if (!semua_opd && opd_ids.length > 0) {
    const rows = opd_ids.map((opdId) => ({ aset_id: asetId, opd_id: opdId }));
    const { error } = await supabaseAdmin.from('akses_opd').insert(rows);
    if (error) throw new AppError('Gagal menyimpan daftar OPD yang diizinkan.', 500);
  }

  return getAsetById(asetId);
}

// UC-36: Kepala OPD menetapkan suatu aset sebagai "aset kecil" (cukup disetujui Admin OPD,
// tidak perlu naik ke Kepala OPD). Hanya berlaku untuk aset milik OPD Kepala OPD tersebut.
export async function setAsetKecil(asetId, { cukup_admin }, user) {
  const aset = await getAsetById(asetId);

  if (user.role === 'kepala_opd' && aset.opd_id !== user.opdId) {
    throw new AppError('Kamu hanya bisa menetapkan aset kecil untuk OPD kamu sendiri.', 403);
  }

  const { data, error } = await supabaseAdmin
    .from('aset')
    .update({ cukup_admin })
    .eq('id', asetId)
    .select()
    .single();
  if (error) throw new AppError('Gagal memperbarui status aset kecil.', 500);
  return data;
}
