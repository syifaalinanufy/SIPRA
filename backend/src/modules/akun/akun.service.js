import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Data profil untuk pengguna yang sedang login: info akun, OPD, dan daftar izin.
// Daftar izin dipakai frontend untuk menampilkan menu yang sesuai peran.
// Frontend tetap tidak boleh jadi satu-satunya penjaga: setiap endpoint tetap memakai authorize().
export async function getProfil(user) {
  const [opdResult, izinResult] = await Promise.all([
    user.opdId
      ? supabaseAdmin.from('opd').select('id, kode, nama, jenis_opd').eq('id', user.opdId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabaseAdmin.from('role_permissions').select('permissions(nama)').eq('role_id', user.roleId),
  ]);

  if (opdResult.error || izinResult.error) {
    throw new AppError('Gagal mengambil data profil.', 500);
  }

  return {
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
    pejabatStruktural: user.pejabatStruktural,
    opd: opdResult.data,
    permissions: izinResult.data.map((row) => row.permissions?.nama).filter(Boolean).sort(),
  };
}
