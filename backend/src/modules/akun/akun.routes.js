import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as akunController from './akun.controller.js';

const router = Router();

// GET /api/me: profil pengguna yang sedang login (semua peran boleh).
router.get('/', authenticate, akunController.me);

export default router;
