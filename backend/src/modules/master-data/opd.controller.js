import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { createOpdSchema, updateOpdSchema } from './opd.validation.js';
import * as opdService from './opd.service.js';

export const getAll = asyncHandler(async (req, res) => {
  const data = await opdService.listOpd();
  return success(res, data);
});

export const getOne = asyncHandler(async (req, res) => {
  const data = await opdService.getOpdById(req.params.id);
  return success(res, data);
});

export const create = asyncHandler(async (req, res) => {
  const parsed = createOpdSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);
  }

  const data = await opdService.createOpd(parsed.data);
  await recordAudit({
    userId: req.user.id,
    aksi: 'tambah',
    entitas: 'opd',
    entitasId: data.id,
    dataBaru: data,
  });
  return success(res, data, 201);
});

export const update = asyncHandler(async (req, res) => {
  const parsed = updateOpdSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((i) => i.message).join(', '), 400);
  }

  const dataLama = await opdService.getOpdById(req.params.id);
  const dataBaru = await opdService.updateOpd(req.params.id, parsed.data);
  await recordAudit({
    userId: req.user.id,
    aksi: 'ubah',
    entitas: 'opd',
    entitasId: dataBaru.id,
    dataLama,
    dataBaru,
  });
  return success(res, dataBaru);
});

export const remove = asyncHandler(async (req, res) => {
  const dataLama = await opdService.getOpdById(req.params.id);
  await opdService.deleteOpd(req.params.id);
  await recordAudit({
    userId: req.user.id,
    aksi: 'hapus',
    entitas: 'opd',
    entitasId: Number(req.params.id),
    dataLama,
  });
  return success(res, { message: 'OPD berhasil dihapus.' });
});
