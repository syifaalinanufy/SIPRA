import { supabaseAdmin } from '../config/supabase.js';
import { fail, asyncHandler } from '../utils/response.js';

// Middleware: authorize('aset.tambah') menolak request bila role pengguna
// tidak punya permission tersebut di tabel ROLE_PERMISSIONS.
// Harus dipakai SETELAH middleware authenticate (butuh req.user.roleId).
export function authorize(permissionName) {
  return asyncHandler(async (req, res, next) => {
    if (!req.user) {
      return fail(res, 'Middleware authenticate harus dijalankan sebelum authorize.', 500);
    }

    const { data, error } = await supabaseAdmin
      .from('role_permissions')
      .select('permission_id, permissions!inner(nama)')
      .eq('role_id', req.user.roleId)
      .eq('permissions.nama', permissionName)
      .maybeSingle();

    if (error) {
      return fail(res, 'Gagal memeriksa hak akses.', 500);
    }

    if (!data) {
      return fail(res, `Akun kamu (${req.user.role}) tidak punya izin "${permissionName}".`, 403);
    }

    next();
  });
}
