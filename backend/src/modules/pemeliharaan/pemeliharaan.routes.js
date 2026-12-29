import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { AppError } from '../../utils/response.js';
import * as controller from './pemeliharaan.controller.js';

const router = Router();

// Bukti penyelesaian: nota, foto sebelum/sesudah, atau dokumen garansi.
const uploadBukti = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype)) return cb(null, true);
    return cb(new AppError('Bukti harus berformat JPG, PNG, WEBP, atau PDF.', 400));
  },
});

// ================= PEMELIHARAAN RUTIN (UC-14) =================

router.get('/pemeliharaan', authenticate, authorize('aset.lihat'), controller.getByAset);
router.post('/pemeliharaan', authenticate, authorize('aset.catat_pemeliharaan'), controller.create);
router.patch('/pemeliharaan/:id/status', authenticate, authorize('aset.catat_pemeliharaan'), controller.updateStatus);

// ================= TANGGUNG JAWAB BARANG (UC-25, 26, 42) =================
// Dipasang di bawah '/pelanggaran/:pelanggaranId/...' karena ranahnya nempel ke data pelanggaran
// (tabel PELANGGARAN sendiri dikelola Modul 2, di sini kita cuma baca & update kolom penyelesaiannya).

router.get(
  '/pelanggaran/:pelanggaranId/penyelesaian',
  authenticate,
  controller.getPenyelesaian,
);

router.post(
  '/pelanggaran/:pelanggaranId/penyelesaian',
  authenticate,
  authorize('penyelesaian.lapor'),
  uploadBukti.single('bukti'),
  controller.lapor,
);

router.patch(
  '/pelanggaran/:pelanggaranId/penyelesaian/:laporanId',
  authenticate,
  authorize('penyelesaian.verifikasi'),
  controller.verifikasi,
);

router.patch(
  '/pelanggaran/:pelanggaranId/perpanjangan',
  authenticate,
  authorize('penyelesaian.perpanjang'),
  controller.perpanjang,
);

export default router;
