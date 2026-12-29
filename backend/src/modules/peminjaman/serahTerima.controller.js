import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { checkoutSchema, checkinSchema } from './serahTerima.validation.js';
import { idSchema } from './pengajuan.validation.js';
import * as serahTerimaService from './serahTerima.service.js';

function parse(schema, input) {
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(' '), 400);
  return parsed.data;
}

function idDari(req, nama) {
  const parsed = idSchema.safeParse(req.params[nama]);
  if (!parsed.success) throw new AppError('Data tidak ditemukan.', 404);
  return parsed.data;
}

export const status = asyncHandler(async (req, res) => {
  const data = await serahTerimaService.getStatus(req.user, idDari(req, 'peminjamanId'));
  return success(res, data);
});

export const checkout = asyncHandler(async (req, res) => {
  const peminjamanId = idDari(req, 'peminjamanId');
  const input = parse(checkoutSchema, req.body);
  const { dataLama, ...data } = await serahTerimaService.checkout(req.user, peminjamanId, idDari(req, 'detailId'), input, req.file);
  await recordAudit({
    userId: req.user.id, aksi: 'checkout', entitas: 'peminjaman', entitasId: peminjamanId,
    dataLama, dataBaru: { ...input, detail_peminjaman_id: Number(req.params.detailId), status: data.status_peminjaman },
  });
  return success(res, data, 201);
});

export const checkin = asyncHandler(async (req, res) => {
  const peminjamanId = idDari(req, 'peminjamanId');
  const input = parse(checkinSchema, req.body);
  const { dataLama, ...data } = await serahTerimaService.checkin(req.user, peminjamanId, idDari(req, 'detailId'), input, req.file);
  await recordAudit({
    userId: req.user.id, aksi: 'checkin', entitas: 'peminjaman', entitasId: peminjamanId,
    dataLama, dataBaru: { ...input, detail_peminjaman_id: Number(req.params.detailId), status: data.status_peminjaman, pelanggaran: data.pelanggaran },
  });
  return success(res, data, 201);
});
