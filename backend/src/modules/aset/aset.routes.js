import { Router } from 'express';
import multer from 'multer';
import { authenticate, optionalAuth } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { scopeOpd } from '../../middleware/scopeOpd.js';
import { AppError } from '../../utils/response.js';
import * as asetController from './aset.controller.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10 MB

// Foto hanya boleh gambar.
const uploadFoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return cb(null, true);
    return cb(new AppError('Foto harus berformat JPG, PNG, atau WEBP.', 400));
  },
});

// ================= KATALOG (publik, titik sambung API ke Modul 2) =================
// Taruh SEBELUM '/:id' supaya tidak ketabrak path matching Express.
router.get('/katalog', optionalAuth, asetController.getKatalog);

// ================= CRUD ASET (manajemen internal OPD) =================

router.get('/', authenticate, authorize('aset.lihat'), scopeOpd, asetController.getAll);
router.get('/:id', authenticate, authorize('aset.lihat'), asetController.getOne);

router.post('/', authenticate, authorize('aset.tambah'), asetController.create);
router.patch('/:id', authenticate, authorize('aset.ubah'), asetController.update);
router.delete('/:id', authenticate, authorize('aset.hapus'), asetController.remove);

// Titik sambung API untuk Modul 2 (lihat AGENTS.md bagian "titik sambung antar modul")
router.patch('/:id/status', authenticate, authorize('aset.ubah'), asetController.updateStatus);

// ================= AKSES & ATURAN ASET =================

router.patch('/:id/akses-opd', authenticate, authorize('aset.atur_akses'), asetController.updateAksesOpd);
router.patch('/:id/aset-kecil', authenticate, authorize('aset.tetapkan_kecil'), asetController.updateAsetKecil);

// ================= KETERSEDIAAN =================

router.get('/:id/ketersediaan', authenticate, asetController.getKetersediaan); // juga dipanggil Modul 2
router.get('/:id/blokir-jadwal', authenticate, authorize('aset.lihat'), asetController.getBlokirJadwal);
router.post('/:id/blokir-jadwal', authenticate, authorize('aset.blokir_jadwal'), asetController.createBlokirJadwal);
router.delete('/:id/blokir-jadwal/:blokirId', authenticate, authorize('aset.blokir_jadwal'), asetController.removeBlokirJadwal);

// ================= FOTO =================

router.post('/:id/foto', authenticate, authorize('aset.ubah'), uploadFoto.single('foto'), asetController.addFoto);
router.delete('/:id/foto/:fotoId', authenticate, authorize('aset.ubah'), asetController.removeFoto);

// ================= IMPOR EXCEL (UC-16) =================

router.post('/impor-excel', authenticate, authorize('aset.impor_excel'), upload.single('file'), asetController.imporExcel);

export default router;
