import { z } from 'zod';

export const batalSchema = z.object({
  alasan: z.string().trim().min(10, 'Alasan pembatalan wajib diisi (minimal 10 karakter).').max(500),
});

export const listPelanggaranQuerySchema = z.object({
  jenis: z.enum(['terlambat', 'rusak_ringan', 'rusak_berat', 'hilang']).optional(),
  status_penyelesaian: z
    .enum(['tidak_perlu', 'menunggu_penyelesaian', 'sudah_lapor', 'selesai', 'lewat_tenggat', 'dialihkan'])
    .optional(),
  termasuk_dibatalkan: z.enum(['true', 'false']).optional(),
});
