import { supabaseAdmin } from '../config/supabase.js';

// Mencatat perubahan data penting ke AUDIT_LOG (aturan #11 AGENTS.md).
// Dipanggil setelah operasi create/update/delete berhasil, jangan memblokir
// respons ke pengguna jika pencatatan gagal (cukup di-log ke console).
export async function recordAudit({ userId, aksi, entitas, entitasId, dataLama = null, dataBaru = null }) {
  const { error } = await supabaseAdmin.from('audit_log').insert({
    user_id: userId,
    aksi,
    entitas,
    entitas_id: entitasId,
    data_lama: dataLama,
    data_baru: dataBaru,
  });

  if (error) {
    console.error('Gagal mencatat audit_log:', error.message, { aksi, entitas, entitasId });
  }
}
