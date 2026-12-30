import { Router } from 'express';
import * as controller from './ulasanDelegasi.controller.js';

// Publik: ringkasan ulasan aset untuk katalog (tanpa nama peminjam).
// Membuat ulasan ada di POST /api/pengajuan/:id/ulasan.
const router = Router();
router.get('/aset/:asetId', controller.ulasanAset);
export default router;
