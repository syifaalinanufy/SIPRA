import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as kategoriController from './kategori.controller.js';

const router = Router();

router.get('/', authenticate, kategoriController.getAll);
router.get('/syarat-dokumen', authenticate, kategoriController.getSyaratDokumen);
router.get('/:id', authenticate, kategoriController.getOne);

router.post('/', authenticate, authorize('kategori.kelola'), kategoriController.create);
router.patch('/:id', authenticate, authorize('kategori.kelola'), kategoriController.update);
router.delete('/:id', authenticate, authorize('kategori.kelola'), kategoriController.remove);

router.post('/syarat-dokumen', authenticate, authorize('kategori.kelola'), kategoriController.createSyaratDokumenCtrl);
router.delete('/syarat-dokumen/:id', authenticate, authorize('kategori.kelola'), kategoriController.removeSyaratDokumen);

export default router;
