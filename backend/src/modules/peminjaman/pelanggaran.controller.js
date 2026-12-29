import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { batalSchema, listPelanggaranQuerySchema } from './pelanggaran.validation.js';
import { idSchema } from './pengajuan.validation.js';
import * as pelanggaranService from './pelanggaran.service.js';

function parse(schema, input) {
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(' '), 400);
  return parsed.data;
}

export const saya = asyncHandler(async (req, res) => success(res, await pelanggaranService.listSaya(req.user)));

export const list = asyncHandler(async (req, res) => {
  const data = await pelanggaranService.listOpd(req.user, parse(listPelanggaranQuerySchema, req.query));
  return success(res, data);
});

export const batal = asyncHandler(async (req, res) => {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) throw new AppError('Pelanggaran tidak ditemukan.', 404);
  const { alasan } = parse(batalSchema, req.body);
  const { data, dataLama, dataBaru } = await pelanggaranService.batalkan(req.user, parsedId.data, alasan);
  // Aturan #8: pembatalan wajib tercatat di audit_log
  await recordAudit({ userId: req.user.id, aksi: 'batal_pelanggaran', entitas: 'pelanggaran', entitasId: parsedId.data, dataLama, dataBaru });
  return success(res, data);
});

export const prosesHarian = asyncHandler(async (req, res) => {
  const data = await pelanggaranService.jalankanProsesHarian();
  await recordAudit({ userId: req.user.id, aksi: 'proses_sanksi_manual', entitas: 'sanksi', entitasId: null, dataBaru: data });
  return success(res, data);
});
