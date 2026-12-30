import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { AppError } from '../../utils/response.js';
import * as controller from './ulasanDelegasi.controller.js';

const router = Router();

// Surat perintah (opsional, field "file"): PDF maksimal 5 MB.
const uploadSurat = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (file.mimetype === 'application/pdf' ? cb(null, true) : cb(new AppError('Surat perintah harus PDF.', 400))),
});

router.get('/saya', authenticate, controller.delegasiSaya);
router.get('/', authenticate, authorize('delegasi.kelola'), controller.listDelegasi);
router.post('/', authenticate, authorize('delegasi.kelola'), uploadSurat.single('file'), controller.buatDelegasi);
router.post('/:id/akhiri', authenticate, authorize('delegasi.kelola'), controller.akhiriDelegasi);

export default router;
