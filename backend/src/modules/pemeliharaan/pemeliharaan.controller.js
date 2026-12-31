import { success, asyncHandler, AppError } from "../../utils/response.js";
import { recordAudit } from "../../utils/auditLog.js";
import {
  createPemeliharaanSchema,
  updateStatusPemeliharaanSchema,
  laporPenyelesaianSchema,
  verifikasiPenyelesaianSchema,
  perpanjanganSchema,
} from "./pemeliharaan.validation.js";
import * as pemeliharaanService from "./pemeliharaan.service.js";
import * as tanggungJawabService from "./tanggungJawab.service.js";

// ================= PEMELIHARAAN RUTIN =================

export const create = asyncHandler(async (req, res) => {
  const parsed = createPemeliharaanSchema.safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.map((i) => i.message).join(", "),
      400,
    );

  const data = await pemeliharaanService.createPemeliharaan(
    parsed.data,
    req.user,
  );
  await recordAudit({
    userId: req.user.id,
    aksi: "tambah",
    entitas: "pemeliharaan",
    entitasId: data.id,
    dataBaru: data,
  });
  return success(res, data, 201);
});

export const getByAset = asyncHandler(async (req, res) => {
  const asetId = Number(req.query.asetId);
  if (!req.query.asetId || Number.isNaN(asetId)) {
    throw new AppError('Query "asetId" wajib diisi dengan angka.', 400);
  }

  const data = await pemeliharaanService.listPemeliharaanByAset(
    asetId,
    req.user,
  );
  return success(res, data);
});

export const updateStatus = asyncHandler(async (req, res) => {
  const parsed = updateStatusPemeliharaanSchema.safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.map((i) => i.message).join(", "),
      400,
    );

  const data = await pemeliharaanService.updateStatusPemeliharaan(
    req.params.id,
    parsed.data.status,
    req.user,
  );
  await recordAudit({
    userId: req.user.id,
    aksi: "ubah_status",
    entitas: "pemeliharaan",
    entitasId: data.id,
    dataBaru: data,
  });
  return success(res, data);
});

// ================= TANGGUNG JAWAB BARANG =================

export const getPenyelesaian = asyncHandler(async (req, res) => {
  const data = await tanggungJawabService.listLaporanPenyelesaian(
    req.params.pelanggaranId,
    req.user,
  );
  return success(res, data);
});

export const lapor = asyncHandler(async (req, res) => {
  const parsed = laporPenyelesaianSchema.safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.map((i) => i.message).join(", "),
      400,
    );

  const data = await tanggungJawabService.laporPenyelesaian(
    req.params.pelanggaranId,
    parsed.data,
    req.file,
    req.user,
  );
  await recordAudit({
    userId: req.user.id,
    aksi: "lapor_penyelesaian",
    entitas: "laporan_penyelesaian",
    entitasId: data.id,
    dataBaru: data,
  });
  return success(res, data, 201);
});

export const verifikasi = asyncHandler(async (req, res) => {
  const parsed = verifikasiPenyelesaianSchema.safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.map((i) => i.message).join(", "),
      400,
    );

  const { data, dataLama } = await tanggungJawabService.verifikasiPenyelesaian(
    req.params.pelanggaranId,
    req.params.laporanId,
    parsed.data,
    req.user,
  );
  await recordAudit({
    userId: req.user.id,
    aksi: "verifikasi_penyelesaian",
    entitas: "laporan_penyelesaian",
    entitasId: data.id,
    dataLama,
    dataBaru: data,
  });
  return success(res, data);
});

export const perpanjang = asyncHandler(async (req, res) => {
  const parsed = perpanjanganSchema.safeParse(req.body);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.map((i) => i.message).join(", "),
      400,
    );

  const { data, dataLama } = await tanggungJawabService.perpanjangTenggat(
    req.params.pelanggaranId,
    parsed.data,
    req.user,
  );
  await recordAudit({
    userId: req.user.id,
    aksi: "perpanjang_tenggat",
    entitas: "pelanggaran",
    entitasId: data.id,
    dataLama,
    dataBaru: data,
  });
  return success(res, data);
});
