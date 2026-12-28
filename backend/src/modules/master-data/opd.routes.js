import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as opdController from './opd.controller.js';

const router = Router();

// Semua pengguna yang login boleh melihat daftar OPD (dipakai di dropdown, dsb).
router.get('/', authenticate, opdController.getAll);
router.get('/:id', authenticate, opdController.getOne);

// Hanya Super Admin yang boleh mengelola data OPD (lihat seed 01_rbac.sql: izin "opd.kelola").
router.post('/', authenticate, authorize('opd.kelola'), opdController.create);
router.patch('/:id', authenticate, authorize('opd.kelola'), opdController.update);
router.delete('/:id', authenticate, authorize('opd.kelola'), opdController.remove);

export default router;
