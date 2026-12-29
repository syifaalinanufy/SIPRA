import { z } from 'zod';

// ================= PEMELIHARAAN RUTIN (UC-14) =================

export const createPemeliharaanSchema = z.object({
  aset_id: z.number().int().positive(),
  tanggal: z.coerce.date().optional(),
  deskripsi: z.string().min(3).max(500),
});

export const updateStatusPemeliharaanSchema = z.object({
  status: z.enum(['dijadwalkan', 'proses', 'selesai']),
});

// ================= TANGGUNG JAWAB BARANG (UC-25, 26, 42) =================

export const laporPenyelesaianSchema = z.object({
  keterangan: z.string().min(3).max(1000),
});

export const verifikasiPenyelesaianSchema = z.object({
  status: z.enum(['diterima', 'ditolak']),
  catatan_verifikasi: z.string().max(500).optional().nullable(),
});

export const perpanjanganSchema = z.object({
  hari: z.number().int().positive().max(60),
  alasan_perpanjangan: z.string().min(3).max(500),
});
