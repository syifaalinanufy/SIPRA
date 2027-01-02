import express from "express";
import cors from "cors";
import helmet from "helmet";
import akunRoutes from "./modules/akun/akun.routes.js";
import opdRoutes from "./modules/master-data/opd.routes.js";
import kategoriRoutes from "./modules/master-data/kategori.routes.js";
import asetRoutes from "./modules/aset/aset.routes.js";
import pemeliharaanRoutes from "./modules/pemeliharaan/pemeliharaan.routes.js";
import pengajuanRoutes from "./modules/peminjaman/pengajuan.routes.js";
import pengajuanMasukRoutes from "./modules/peminjaman/keputusan.routes.js";
import serahTerimaRoutes from "./modules/peminjaman/serahTerima.routes.js";
import pelanggaranRoutes from "./modules/peminjaman/pelanggaran.routes.js";
import verifikasiSuratRoutes from "./modules/peminjaman/suratVerifikasi.routes.js";
import laporanRoutes from "./modules/laporan/laporan.routes.js";
import laporanPeminjamanRoutes from "./modules/peminjaman/laporanPeminjaman.routes.js";
import notifikasiRoutes from "./modules/notifikasi/notifikasi.routes.js";
import pendaftaranRoutes from "./modules/akun/pendaftaran.routes.js";
import akunPegawaiRoutes from "./modules/akun/akunPegawai.routes.js";
import delegasiRoutes from "./modules/peminjaman/delegasi.routes.js";
import ulasanRoutes from "./modules/peminjaman/ulasan.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());
// Hanya frontend SIPRA yang boleh memanggil API dari browser.
// Bisa lebih dari satu alamat, dipisah koma, mis. http://localhost:5173,https://sipra.example.go.id
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/api/health", (req, res) =>
  res.json({ status: "success", data: { message: "SIPRA API hidup" } }),
);

// Akun yang sedang login
app.use("/api/me", akunRoutes);

// Modul 1: Master data (OPD, Kategori, Jam Operasional)
app.use("/api/opd", opdRoutes);
app.use("/api/kategori", kategoriRoutes);
app.use("/api/aset", asetRoutes);
app.use("/api", pemeliharaanRoutes);
app.use("/api/laporan", laporanRoutes);
app.use("/api/laporan", laporanPeminjamanRoutes);
app.use("/api/notifikasi", notifikasiRoutes);
app.use("/api/daftar", pendaftaranRoutes);
app.use("/api/akun-pegawai", akunPegawaiRoutes);

// Modul 2: Peminjaman
app.use("/api/pengajuan", pengajuanRoutes);
app.use("/api/pengajuan-masuk", pengajuanMasukRoutes);
app.use("/api/serah-terima", serahTerimaRoutes);
app.use("/api/pelanggaran", pelanggaranRoutes);
app.use("/api/verifikasi-surat", verifikasiSuratRoutes);
app.use("/api/delegasi", delegasiRoutes);
app.use("/api/ulasan", ulasanRoutes); // publik, tanpa login
// Tambahkan modul lain di sini seiring progres, contoh:
// app.use('/api/kategori', kategoriRoutes);
// app.use('/api/aset', asetRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
