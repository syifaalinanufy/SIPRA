import { fail } from '../utils/response.js';

// Aturan bisnis #2 di AGENTS.md: Admin OPD dan Kepala OPD hanya boleh melihat/mengubah
// data milik opd_id mereka sendiri. Super Admin tidak dibatasi.
//
// Dipakai dua cara:
// 1) Sebagai middleware di route list (GET banyak baris): menyuntik req.opdScope
//    yang WAJIB dipakai controller untuk memfilter query ke Supabase.
//    Contoh: let query = supabaseAdmin.from('aset').select('*');
//            if (req.opdScope) query = query.eq('opd_id', req.opdScope);
//
// 2) Sebagai fungsi assertOwnsOpd(req, opdIdResource) di controller (GET/PATCH satu baris):
//    menolak dengan 403 kalau resource bukan milik OPD pengguna.

export function scopeOpd(req, res, next) {
  const rolesTanpaBatasOpd = ['super_admin'];
  req.opdScope = rolesTanpaBatasOpd.includes(req.user.role) ? null : req.user.opdId;
  next();
}

export function assertOwnsOpd(req, res, opdIdResource) {
  const rolesTanpaBatasOpd = ['super_admin'];
  if (rolesTanpaBatasOpd.includes(req.user.role)) return true;

  if (req.user.opdId !== opdIdResource) {
    fail(res, 'Data ini bukan milik OPD kamu.', 403);
    return false;
  }
  return true;
}
