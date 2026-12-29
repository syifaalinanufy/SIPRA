import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as keputusanController from './keputusan.controller.js';

const router = Router();

// Pengajuan masuk untuk peninjau: Admin OPD (verifikasi), Kepala OPD atau pejabat delegasi (persetujuan).
// Siapa boleh melihat dan memutuskan dicek di service (OPD pemilik, delegasi aktif, bukan pengajuan sendiri).
// Persetujuan tidak memakai authorize() karena pejabat delegasi bisa berperan pegawai.
router.get('/', authenticate, keputusanController.list);
router.get('/:id', authenticate, keputusanController.detail);
router.get('/:id/surat', authenticate, keputusanController.surat);
router.post('/:id/verifikasi', authenticate, authorize('pengajuan.verifikasi'), keputusanController.verifikasi);
router.post('/:id/persetujuan', authenticate, keputusanController.setujui);

export default router;
