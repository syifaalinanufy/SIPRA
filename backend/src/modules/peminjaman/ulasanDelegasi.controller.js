import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { idSchema } from './pengajuan.validation.js';
import { ulasanSchema } from './ulasan.validation.js';
import { buatDelegasiSchema, listDelegasiQuerySchema } from './delegasi.validation.js';
import * as ulasanService from './ulasan.service.js';
import * as delegasiService from './delegasi.service.js';

function parse(schema, input) {
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(' '), 400);
  return parsed.data;
}
function idDari(req, nama = 'id') {
  const parsed = idSchema.safeParse(req.params[nama]);
  if (!parsed.success) throw new AppError('Data tidak ditemukan.', 404);
  return parsed.data;
}

// ================= ULASAN =================

export const buatUlasan = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const data = await ulasanService.buatUlasan(req.user, id, parse(ulasanSchema, req.body));
  return success(res, data, 201);
});

export const ulasanAset = asyncHandler(async (req, res) => success(res, await ulasanService.ulasanAset(idDari(req, 'asetId'))));

// ================= DELEGASI =================

export const buatDelegasi = asyncHandler(async (req, res) => {
  const data = await delegasiService.buatDelegasi(req.user, parse(buatDelegasiSchema, req.body), req.file);
  await recordAudit({ userId: req.user.id, aksi: 'buat_delegasi', entitas: 'delegasi', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
});

export const listDelegasi = asyncHandler(async (req, res) => {
  return success(res, await delegasiService.listDelegasi(req.user, parse(listDelegasiQuerySchema, req.query)));
});

export const delegasiSaya = asyncHandler(async (req, res) => success(res, await delegasiService.delegasiSaya(req.user)));

export const akhiriDelegasi = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const { dataLama, dataBaru } = await delegasiService.akhiriDelegasi(req.user, id);
  await recordAudit({ userId: req.user.id, aksi: 'akhiri_delegasi', entitas: 'delegasi', entitasId: id, dataLama, dataBaru });
  return success(res, { id, aktif: false });
});
