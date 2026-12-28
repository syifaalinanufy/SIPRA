import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import {
  createAsetSchema, updateAsetSchema, listAsetQuerySchema,
  aksesOpdSchema, asetKecilSchema, blokirJadwalSchema,
} from './aset.validation.js';
import * as asetService from './aset.service.js';
import * as aksesService from './akses.service.js';
import * as ketersediaanService from './ketersediaan.service.js';
import * as imporService from './impor.service.js';

// ================= CRUD ASET =================

export const getAll = asyncHandler(async (req, res) => {
  const parsed = listAsetQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await asetService.listAsetAdmin({
    opdScope: req.opdScope,
    kategoriId: parsed.data.kategori_id,
    status: parsed.data.status,
    q: parsed.data.q,
  });
  return success(res, data);
});

// Katalog: dipakai halaman publik/peminjam, dan oleh Modul 2 (titik sambung API).
// authenticate TIDAK wajib di sini -- pakai middleware optionalAuth (lihat routes.js).
export const getKatalog = asyncHandler(async (req, res) => {
  const data = await asetService.listKatalog(req.user); // req.user bisa null (pengunjung belum login)
  return success(res, data);
});

export const getOne = asyncHandler(async (req, res) => {
  const data = await asetService.getAsetById(req.params.id);
  return success(res, data);
});

export const create = asyncHandler(async (req, res) => {
  const parsed = createAsetSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await asetService.createAset(parsed.data, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'tambah', entitas: 'aset', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
});

export const update = asyncHandler(async (req, res) => {
  const parsed = updateAsetSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const dataLama = await asetService.getAsetById(req.params.id);
  const dataBaru = await asetService.updateAset(req.params.id, parsed.data, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'ubah', entitas: 'aset', entitasId: dataBaru.id, dataLama, dataBaru });
  return success(res, dataBaru);
});

export const remove = asyncHandler(async (req, res) => {
  const dataLama = await asetService.getAsetById(req.params.id);
  await asetService.deleteAset(req.params.id, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'hapus', entitas: 'aset', entitasId: Number(req.params.id), dataLama });
  return success(res, { message: 'Aset berhasil dihapus.' });
});

// Titik sambung API untuk Modul 2: ubah status aset (tersedia/dipinjam/perbaikan/nonaktif)
export const updateStatus = asyncHandler(async (req, res) => {
  const parsed = updateAsetSchema.pick({ status: true }).safeParse(req.body);
  if (!parsed.success || !parsed.data.status) throw new AppError('Field "status" wajib diisi dan valid.', 400);

  const dataBaru = await asetService.updateAset(req.params.id, { status: parsed.data.status }, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'ubah_status', entitas: 'aset', entitasId: dataBaru.id, dataBaru });
  return success(res, dataBaru);
});

// ================= AKSES & ATURAN =================

export const updateAksesOpd = asyncHandler(async (req, res) => {
  const parsed = aksesOpdSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await aksesService.setAksesOpd(req.params.id, parsed.data);
  await recordAudit({ userId: req.user.id, aksi: 'atur_akses', entitas: 'aset', entitasId: data.id, dataBaru: parsed.data });
  return success(res, data);
});

export const updateAsetKecil = asyncHandler(async (req, res) => {
  const parsed = asetKecilSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await aksesService.setAsetKecil(req.params.id, parsed.data, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'tetapkan_kecil', entitas: 'aset', entitasId: data.id, dataBaru: parsed.data });
  return success(res, data);
});

// ================= KETERSEDIAAN =================

export const getBlokirJadwal = asyncHandler(async (req, res) => {
  const data = await ketersediaanService.listBlokirJadwal(req.params.id);
  return success(res, data);
});

export const createBlokirJadwal = asyncHandler(async (req, res) => {
  const parsed = blokirJadwalSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await ketersediaanService.createBlokirJadwal(req.params.id, parsed.data, req.user.id);
  await recordAudit({ userId: req.user.id, aksi: 'blokir_jadwal', entitas: 'aset', entitasId: Number(req.params.id), dataBaru: data });
  return success(res, data, 201);
});

export const removeBlokirJadwal = asyncHandler(async (req, res) => {
  await ketersediaanService.hapusBlokirJadwal(req.params.blokirId);
  return success(res, { message: 'Blokir jadwal berhasil dihapus.' });
});

// Titik sambung API untuk Modul 2: cek ketersediaan sebelum pengajuan disetujui
export const getKetersediaan = asyncHandler(async (req, res) => {
  const { mulai, selesai } = req.query;
  if (!mulai || !selesai) throw new AppError('Query "mulai" dan "selesai" wajib diisi (format ISO datetime).', 400);

  const data = await ketersediaanService.cekKetersediaan(req.params.id, mulai, selesai);
  return success(res, data);
});

// ================= FOTO =================

export const addFoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('File foto wajib diunggah (field "foto").', 400);

  const data = await asetService.tambahFotoAset(req.params.id, req.file);
  return success(res, data, 201);
});

export const removeFoto = asyncHandler(async (req, res) => {
  await asetService.hapusFotoAset(req.params.fotoId);
  return success(res, { message: 'Foto berhasil dihapus.' });
});

// ================= IMPOR EXCEL =================

export const imporExcel = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('File Excel wajib diunggah (field "file").', 400);

  const hasil = await imporService.imporAsetDariExcel(req.file.buffer, req.user);
  await recordAudit({ userId: req.user.id, aksi: 'impor_excel', entitas: 'aset', dataBaru: hasil });
  return success(res, hasil, hasil.gagal.length > 0 ? 207 : 201);
});
