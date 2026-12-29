import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { scopeOpd } from '../../middleware/scopeOpd.js';
import * as controller from './laporan.controller.js';

const router = Router();

router.get('/rekap-aset', authenticate, authorize('laporan.lihat_opd'), scopeOpd, controller.getRekapAset);
router.get('/tingkat-pemakaian', authenticate, authorize('laporan.lihat_opd'), scopeOpd, controller.getTingkatPemakaian);

export default router;
