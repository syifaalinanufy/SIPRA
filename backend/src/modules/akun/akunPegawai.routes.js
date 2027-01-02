import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import * as service from './akunPegawai.service.js';

const kosongJadiNull = (skema) => z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), skema);
const teks = (maks) => kosongJadiNull(z.string().trim().max(maks).nullable());

const dasar = {
  nama: z.string().trim().min(3, 'Nama minimal 3 karakter.').max(150),
  nip: kosongJadiNull(z.string().trim().regex(/^\d{18}$/, 'NIP harus 18 digit angka.').nullable()),
  jabatan: teks(100),
  no_hp: kosongJadiNull(z.string().trim().regex(/^(\+62|62|0)8\d{7,11}$/, 'Nomor HP harus nomor Indonesia, mis. 081234567890.').nullable()),
  pejabat_struktural: z.boolean(),
  nik_ttd: kosongJadiNull(z.string().trim().regex(/^\d{16}$/, 'NIK penandatangan harus 16 digit angka.').nullable()),
};

const tambahSchema = z.object({
  ...dasar,
  email: z.string().trim().email('Format email tidak valid.').max(150),
  peran: z.enum(service.PERAN_INTERNAL, { message: 'Peran harus pegawai, admin_opd, atau kepala_opd.' }),
  opd_id: z.number().int().positive().optional(),
  pejabat_struktural: dasar.pejabat_struktural.default(false),
}).partial({ nip: true, jabatan: true, no_hp: true, nik_ttd: true }).strict();

const ubahSchema = z.object({
  ...dasar,
  peran: z.enum(service.PERAN_INTERNAL),
  opd_id: z.number().int().positive(),
  status: z.enum(['aktif', 'nonaktif']),
}).partial().strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Tidak ada perubahan yang dikirim.' });

const listSchema = z.object({
  q: z.string().max(100).optional(),
  opd_id: z.coerce.number().int().positive().optional(),
  peran: z.enum(service.PERAN_INTERNAL).optional(),
  status: z.enum(['aktif', 'nonaktif', 'belum_verifikasi']).optional(),
  halaman: z.coerce.number().int().min(1).default(1),
  per_halaman: z.coerce.number().int().min(1).max(100).default(20),
});

const idSchema = z.guid({ message: 'Akun tidak ditemukan.' });

const parse = (schema, nilai) => {
  const r = schema.safeParse(nilai ?? {});
  if (!r.success) throw new AppError(r.error.issues.map((i) => i.message).join(' '), 400);
  return r.data;
};
const idDari = (req) => {
  const r = idSchema.safeParse(req.params.id);
  if (!r.success) throw new AppError('Akun tidak ditemukan.', 404);
  return r.data;
};

const router = Router();
router.use(authenticate, authorize('akun.kelola_internal'));

router.get('/', asyncHandler(async (req, res) => success(res, await service.list(req.user, parse(listSchema, req.query)))));

router.get('/:id', asyncHandler(async (req, res) => success(res, await service.detail(req.user, idDari(req)))));

router.post('/', asyncHandler(async (req, res) => {
  const data = await service.tambah(req.user, parse(tambahSchema, req.body));
  await recordAudit({ userId: req.user.id, aksi: 'tambah_akun', entitas: 'users', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const id = idDari(req);
  const { data, dataLama } = await service.ubah(req.user, id, parse(ubahSchema, req.body));
  await recordAudit({ userId: req.user.id, aksi: 'ubah_akun', entitas: 'users', entitasId: id, dataLama, dataBaru: data });
  return success(res, data);
}));

router.post('/:id/kirim-tautan', asyncHandler(async (req, res) => {
  const id = idDari(req);
  const hasil = await service.kirimTautanKataSandi(req.user, id);
  await recordAudit({ userId: req.user.id, aksi: 'kirim_tautan_kata_sandi', entitas: 'users', entitasId: id });
  return success(res, hasil);
}));

export default router;
