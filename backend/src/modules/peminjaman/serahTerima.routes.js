import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { AppError } from '../../utils/response.js';
import * as serahTerimaController from './serahTerima.controller.js';

const router = Router();

// Foto kondisi aset saat diserahkan/dikembalikan (field "foto"), maksimal 5 MB.
const uploadFoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return cb(null, true);
    return cb(new AppError('Foto harus berformat JPG, PNG, atau WEBP.', 400));
  },
});

// Daftar pengajuan yang siap diserahkan/sedang dipinjam: GET /api/pengajuan-masuk?status=disetujui|dipinjam
router.get('/:peminjamanId', authenticate, authorize('serah_terima.proses'), serahTerimaController.status);
router.post('/:peminjamanId/aset/:detailId/checkout', authenticate, authorize('serah_terima.proses'),
  uploadFoto.single('foto'), serahTerimaController.checkout);
router.post('/:peminjamanId/aset/:detailId/checkin', authenticate, authorize('serah_terima.proses'),
  uploadFoto.single('foto'), serahTerimaController.checkin);

export default router;
