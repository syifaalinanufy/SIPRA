import { supabaseAdmin } from '../config/supabase.js';
import { fail, asyncHandler } from '../utils/response.js';

// Memverifikasi token Supabase Auth dari header Authorization: Bearer <token>,
// lalu mencocokkannya ke tabel USERS (id harus sama dengan id akun Supabase Auth).
// Setelah lolos, req.user berisi: { id, role, role_id, opd_id, nama, status, ... }
export const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return fail(res, 'Token tidak ditemukan. Sertakan header Authorization: Bearer <token>.', 401);
  }

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authData?.user) {
    return fail(res, 'Token tidak valid atau kedaluwarsa.', 401);
  }

  const { data: userRow, error: userError } = await supabaseAdmin
    .from('users')
    .select('id, role_id, opd_id, nama, email, status, pejabat_struktural, roles(nama)')
    .eq('id', authData.user.id)
    .single();

  if (userError || !userRow) {
    return fail(res, 'Akun tidak terdaftar di tabel USERS. Hubungi Super Admin.', 403);
  }

  if (userRow.status !== 'aktif') {
    return fail(res, 'Akun belum aktif atau sudah dinonaktifkan.', 403);
  }

  req.user = {
    id: userRow.id,
    roleId: userRow.role_id,
    role: userRow.roles?.nama, // mis. 'admin_opd'
    opdId: userRow.opd_id,
    nama: userRow.nama,
    email: userRow.email,
    pejabatStruktural: userRow.pejabat_struktural,
  };

  next();
});

// Untuk endpoint yang boleh diakses tanpa login (mis. katalog publik UC-17), tapi
// tetap personalisasi hasil kalau pengguna KEBETULAN login.
export const optionalAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    req.user = null;
    return next();
  }

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authData?.user) {
    req.user = null;
    return next();
  }

  const { data: userRow } = await supabaseAdmin
    .from('users')
    .select('id, role_id, opd_id, nama, email, status, pejabat_struktural, roles(nama)')
    .eq('id', authData.user.id)
    .maybeSingle();

  req.user = userRow && userRow.status === 'aktif'
    ? {
        id: userRow.id,
        roleId: userRow.role_id,
        role: userRow.roles?.nama,
        opdId: userRow.opd_id,
        nama: userRow.nama,
        email: userRow.email,
        pejabatStruktural: userRow.pejabat_struktural,
      }
    : null;

  next();
});