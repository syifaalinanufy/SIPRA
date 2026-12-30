import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { success, asyncHandler, AppError } from '../../utils/response.js';
import * as service from './notifikasi.service.js';

const listSchema = z.object({
  belum_dibaca: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  sebelum: z.iso.datetime({ offset: true }).optional(),
});
const idSchema = z.coerce.number().int().positive();

const router = Router();

// Semua untuk akun yang login, siapa pun perannya.
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const q = listSchema.safeParse(req.query);
  if (!q.success) throw new AppError(q.error.issues.map((i) => i.message).join(' '), 400);
  return success(res, await service.list(req.user, q.data));
}));

router.get('/jumlah', authenticate, asyncHandler(async (req, res) => success(res, await service.jumlahBelumDibaca(req.user))));

router.post('/baca-semua', authenticate, asyncHandler(async (req, res) => success(res, await service.tandaiSemuaDibaca(req.user))));

router.patch('/:id/baca', authenticate, asyncHandler(async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) throw new AppError('Notifikasi tidak ditemukan.', 404);
  return success(res, await service.tandaiDibaca(req.user, id.data));
}));

export default router;
