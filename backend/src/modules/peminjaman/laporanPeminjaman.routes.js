import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { scopeOpd } from '../../middleware/scopeOpd.js';
import { success, asyncHandler, AppError } from '../../utils/response.js';
import { laporanPeminjaman, periodeBawaan } from './laporanPeminjaman.service.js';

const tanggal = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus format YYYY-MM-DD.');
const querySchema = z
  .object({ dari: tanggal.optional(), sampai: tanggal.optional(), opd_id: z.coerce.number().int().positive().optional() })
  .transform((q) => ({ ...periodeBawaan(), ...Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)) }))
  .refine((q) => q.dari <= q.sampai, { message: 'Tanggal "dari" harus sebelum "sampai".' })
  .refine((q) => (new Date(q.sampai) - new Date(q.dari)) / 86400000 <= 366, { message: 'Periode laporan maksimal 1 tahun.' });

const router = Router();

// GET /api/laporan/peminjaman?dari=2026-01-01&sampai=2026-12-31[&opd_id=3 khusus Super Admin]
router.get('/peminjaman', authenticate, authorize('laporan.lihat_opd'), scopeOpd, asyncHandler(async (req, res) => {
  const q = querySchema.safeParse(req.query);
  if (!q.success) throw new AppError(q.error.issues.map((i) => i.message).join(' '), 400);
  // Admin/Kepala OPD selalu dibatasi ke OPD sendiri; opd_id dari query hanya berlaku untuk Super Admin.
  const scope = req.opdScope ?? q.data.opd_id ?? null;
  return success(res, await laporanPeminjaman(scope, q.data));
}));

export default router;
