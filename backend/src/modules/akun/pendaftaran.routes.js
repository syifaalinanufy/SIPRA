import { Router } from 'express';
import { z } from 'zod';
import { success, asyncHandler, AppError } from '../../utils/response.js';
import { batasPermintaan } from '../../middleware/batasPermintaan.js';
import * as service from './pendaftaran.service.js';

const daftarSchema = z.object({
  nama: z.string().trim().min(3, 'Nama minimal 3 karakter.').max(150),
  email: z.string().trim().email('Format email tidak valid.').max(150),
  no_hp: z.string().trim().regex(/^(\+62|62|0)8\d{7,11}$/, 'Nomor HP harus nomor Indonesia, mis. 081234567890.'),
  nik: z.string().trim().regex(/^\d{16}$/, 'NIK harus 16 digit angka.'),
  kata_sandi: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(72),
}).strict();

const emailSchema = z.object({ email: z.string().trim().email('Format email tidak valid.') });

const parse = (schema, body) => {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new AppError(r.error.issues.map((i) => i.message).join(' '), 400);
  return r.data;
};

const batas = batasPermintaan({
  maks: 5,
  jendelaMs: 15 * 60 * 1000,
  pesan: 'Terlalu banyak percobaan dari perangkat ini. Coba lagi 15 menit lagi.',
});

const router = Router();

// POST /api/daftar: registrasi akun masyarakat (publik)
router.post('/', batas, asyncHandler(async (req, res) => success(res, await service.daftar(parse(daftarSchema, req.body)), 201)));

// POST /api/daftar/kirim-ulang: kirim ulang email konfirmasi (publik)
router.post('/kirim-ulang', batas, asyncHandler(async (req, res) => {
  const { email } = parse(emailSchema, req.body);
  return success(res, await service.kirimUlangKonfirmasi(email));
}));

export default router;
