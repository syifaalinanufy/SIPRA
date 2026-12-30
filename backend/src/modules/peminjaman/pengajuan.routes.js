import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { AppError } from '../../utils/response.js';
import * as pengajuanController from './pengajuan.controller.js';
import { buatUlasan } from './ulasanDelegasi.controller.js';

const router = Router();

// Dokumen syarat: PDF atau gambar, maksimal 5 MB.
const uploadDokumen = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) return cb(null, true);
    return cb(new AppError('Dokumen harus berformat PDF, JPG, atau PNG.', 400));
  },
});

// Semua endpoint di sini untuk pengajuan milik pengguna yang login.
router.get('/', authenticate, pengajuanController.list);
router.post('/', authenticate, authorize('pengajuan.buat'), pengajuanController.create);
router.get('/:id', authenticate, pengajuanController.detail);
router.patch('/:id', authenticate, authorize('pengajuan.ubah'), pengajuanController.ubah);
router.get('/:id/surat', authenticate, pengajuanController.surat);
router.post('/:id/dokumen', authenticate, authorize('pengajuan.ubah'), uploadDokumen.single('file'), pengajuanController.unggahDokumen);
router.delete('/:id/dokumen/:dokumenId', authenticate, authorize('pengajuan.ubah'), pengajuanController.hapusDokumen);
router.post('/:id/kirim', authenticate, authorize('pengajuan.buat'), pengajuanController.kirim);
router.post('/:id/batal', authenticate, authorize('pengajuan.batal'), pengajuanController.batal);
router.post('/:id/ulasan', authenticate, buatUlasan);

export default router;
