import { success, asyncHandler, AppError } from '../../utils/response.js';
import { recordAudit } from '../../utils/auditLog.js';
import {
  buatPengajuanSchema, ubahPengajuanSchema, listPengajuanQuerySchema, uploadDokumenSchema, batalSchema, idSchema,
} from './pengajuan.validation.js';
import * as pengajuanService from './pengajuan.service.js';
import { tautanSurat } from './suratIzin.service.js';

function parse(schema, input) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AppError(parsed.error.issues.map((i) => i.message).join(' '), 400);
  return parsed.data;
}

function idDari(req, nama = 'id') {
  const parsed = idSchema.safeParse(req.params[nama]);
  if (!parsed.success) throw new AppError('Data tidak ditemukan.', 404);
  return parsed.data;
}

export const create = asyncHandler(async (req, res) => {
  const data = await pengajuanService.buatPengajuan(req.user, parse(buatPengajuanSchema, req.body));
  await recordAudit({ userId: req.user.id, aksi: 'buat_pengajuan', entitas: 'peminjaman', entitasId: data.id, dataBaru: data });
  return success(res, data, 201);
});

export const ubah = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const hasil = await pengajuanService.ubahPengajuan(req.user, id, parse(ubahPengajuanSchema, req.body));
  await recordAudit({
    userId: req.user.id, aksi: 'ubah_pengajuan', entitas: 'peminjaman', entitasId: id,
    dataLama: hasil.dataLama, dataBaru: hasil.data,
  });
  return success(res, { ...hasil.data, dokumen_dihapus: hasil.dokumenDihapus });
});

export const list = asyncHandler(async (req, res) => {
  const data = await pengajuanService.listPengajuanSaya(req.user, parse(listPengajuanQuerySchema, req.query));
  return success(res, data);
});

export const detail = asyncHandler(async (req, res) => {
  const data = await pengajuanService.getPengajuan(req.user, idDari(req));
  return success(res, data);
});

export const unggahDokumen = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('File dokumen wajib diunggah (field "file").', 400);
  const { syarat_id: syaratId } = parse(uploadDokumenSchema, req.body);
  const id = idDari(req);
  const data = await pengajuanService.unggahDokumen(req.user, id, syaratId, req.file);
  await recordAudit({ userId: req.user.id, aksi: 'unggah_dokumen', entitas: 'peminjaman', entitasId: id, dataBaru: data });
  return success(res, data, 201);
});

export const hapusDokumen = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const dataLama = await pengajuanService.hapusDokumen(req.user, id, idDari(req, 'dokumenId'));
  await recordAudit({ userId: req.user.id, aksi: 'hapus_dokumen', entitas: 'peminjaman', entitasId: id, dataLama });
  return success(res, { message: 'Dokumen berhasil dihapus.' });
});

export const kirim = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const { dataLama, data } = await pengajuanService.kirimPengajuan(req.user, id);
  await recordAudit({
    userId: req.user.id, aksi: 'kirim_pengajuan', entitas: 'peminjaman', entitasId: id,
    dataLama, dataBaru: { status: data.status },
  });
  return success(res, data);
});

export const batal = asyncHandler(async (req, res) => {
  const id = idDari(req);
  const { alasan } = parse(batalSchema, req.body ?? {});
  const { dataLama, dataBaru } = await pengajuanService.batalkanPengajuan(req.user, id, alasan);
  await recordAudit({ userId: req.user.id, aksi: 'batal_pengajuan', entitas: 'peminjaman', entitasId: id, dataLama, dataBaru });
  return success(res, { id, status: 'batal' });
});

// Surat izin milik peminjam (tautan unduh 5 menit).
export const surat = asyncHandler(async (req, res) => {
  const id = idDari(req);
  await pengajuanService.getPengajuan(req.user, id); // 404 bila bukan miliknya
  return success(res, await tautanSurat(id));
});
