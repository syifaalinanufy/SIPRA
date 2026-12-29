import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import { keputusanSchema, listMasukQuerySchema } from './keputusan.validation.js';
import { idSchema } from './pengajuan.validation.js';
import * as keputusanService from './keputusan.service.js';
import { tautanSurat } from './suratIzin.service.js';

function parse(schema, input) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(' '), 400);
  return parsed.data;
}

function idDari(req) {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('Pengajuan tidak ditemukan.', 404);
  return parsed.data;
}

export const list = asyncHandler(async (req, res) => {
  const data = await keputusanService.listMasuk(req.user, parse(listMasukQuerySchema, req.query));
  return success(res, data);
});

export const detail = asyncHandler(async (req, res) => {
  const data = await keputusanService.detailMasuk(req.user, idDari(req));
  return success(res, data);
});

export const verifikasi = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const { passphrase: _abaikan, ...keputusan } = parse(keputusanSchema, req.body ?? {});
  const { dataLama, dataBaru } = await keputusanService.verifikasi(req.user, id, keputusan);
  await recordAudit({ userId: req.user.id, aksi: 'verifikasi_pengajuan', entitas: 'peminjaman', entitasId: id, dataLama, dataBaru });
  return success(res, { id, ...dataBaru });
});

export const surat = asyncHandler(async (req, res) => {
  const id = idDari(req);
  await keputusanService.detailMasuk(req.user, id); // memastikan peninjau berhak melihat pengajuan ini
  return success(res, await tautanSurat(id));
});

export const setujui = asyncHandler(async (req, res) => {
  const id = idDari(req);
  // Passphrase dipisahkan dan hanya diteruskan ke layanan TTE; tidak masuk audit_log.
  const { passphrase, ...keputusan } = parse(keputusanSchema, req.body ?? {});
  const { dataLama, dataBaru } = await keputusanService.setujui(req.user, id, keputusan, passphrase);
  await recordAudit({ userId: req.user.id, aksi: 'persetujuan_pengajuan', entitas: 'peminjaman', entitasId: id, dataLama, dataBaru });
  return success(res, { id, ...dataBaru });
});
