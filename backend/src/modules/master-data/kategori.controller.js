import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { createKategoriSchema, updateKategoriSchema, createSyaratDokumenSchema } from './kategori.validation.js';
import * as kategoriService from './kategori.service.js';

export const getAll = asyncHandler(async (req, res) => {
  const data = await kategoriService.listKategoriTree();
  return success(res, data);
});

export const getOne = asyncHandler(async (req, res) => {
  const data = await kategoriService.getKategoriById(req.params.id);
  return success(res, data);
});

export const create = asyncHandler(async (req, res) => {
  const parsed = createKategoriSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await kategoriService.createKategori(parsed.data);
  await recordAudit({ userId: req.user.id, aksi: 'tambah', entitas: 'kategori', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
});

export const update = asyncHandler(async (req, res) => {
  const parsed = updateKategoriSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const dataLama = await kategoriService.getKategoriById(req.params.id);
  const dataBaru = await kategoriService.updateKategori(req.params.id, parsed.data);
  await recordAudit({ userId: req.user.id, aksi: 'ubah', entitas: 'kategori', entitasId: dataBaru.id, dataLama, dataBaru });
  return success(res, dataBaru);
});

export const remove = asyncHandler(async (req, res) => {
  const dataLama = await kategoriService.getKategoriById(req.params.id);
  await kategoriService.deleteKategori(req.params.id);
  await recordAudit({ userId: req.user.id, aksi: 'hapus', entitas: 'kategori', entitasId: Number(req.params.id), dataLama });
  return success(res, { message: 'Kategori berhasil dihapus.' });
});

// ================= SYARAT DOKUMEN =================

export const getSyaratDokumen = asyncHandler(async (req, res) => {
  const { kategoriId, asetId } = req.query;
  const data = await kategoriService.listSyaratDokumen({ kategoriId, asetId });
  return success(res, data);
});

export const createSyaratDokumenCtrl = asyncHandler(async (req, res) => {
  const parsed = createSyaratDokumenSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);

  const data = await kategoriService.createSyaratDokumen(parsed.data);
  await recordAudit({ userId: req.user.id, aksi: 'tambah', entitas: 'syarat_dokumen', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
});

export const removeSyaratDokumen = asyncHandler(async (req, res) => {
  await kategoriService.deleteSyaratDokumen(req.params.id);
  await recordAudit({ userId: req.user.id, aksi: 'hapus', entitas: 'syarat_dokumen', entitasId: Number(req.params.id) });
  return success(res, { message: 'Syarat dokumen berhasil dihapus.' });
});
