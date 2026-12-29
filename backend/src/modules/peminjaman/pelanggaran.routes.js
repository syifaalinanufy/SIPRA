import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as pelanggaranController from './pelanggaran.controller.js';

const router = Router();

// Dipasang di /api/pelanggaran. Rute penyelesaian tanggung jawab barang
// (/api/pelanggaran/:id/penyelesaian, /perpanjangan) ada di modul pemeliharaan.
router.get('/saya', authenticate, pelanggaranController.saya);
router.get('/', authenticate, authorize('pelanggaran.catat'), pelanggaranController.list);
router.post('/:id/batal', authenticate, authorize('pelanggaran.batalkan'), pelanggaranController.batal);

// Pemicu manual proses harian (biasanya dijalankan cron), untuk uji coba dan demo.
router.post('/proses-harian', authenticate, authorize('sanksi.kelola_pengaturan'), pelanggaranController.prosesHarian);

export default router;
