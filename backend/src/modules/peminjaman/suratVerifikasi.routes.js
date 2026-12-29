import { Router } from 'express';
import multer from 'multer';
import { success, asyncHandler, AppError } from '../../utils/response.js';
import { infoVerifikasi, cocokkanFile } from './suratIzin.service.js';

// Verifikasi keaslian surat izin, TANPA login (dibuka dari QR di surat).
// Hanya data yang tertulis di surat yang ditampilkan; kontak peminjam tidak.
const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (file.mimetype === 'application/pdf' ? cb(null, true) : cb(new AppError('File harus PDF.', 400))),
});

router.get('/:kode', asyncHandler(async (req, res) => success(res, await infoVerifikasi(req.params.kode))));

router.post('/:kode', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Unggah file PDF surat (field "file").', 400);
  return success(res, await cocokkanFile(req.params.kode, req.file));
}));

export default router;
