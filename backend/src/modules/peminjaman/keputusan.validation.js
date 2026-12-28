import { z } from 'zod';

export const keputusanSchema = z
  .object({
    keputusan: z.enum(['diterima', 'revisi', 'ditolak'], { message: 'keputusan harus diterima, revisi, atau ditolak.' }),
    catatan: z.string().trim().max(1000).optional().nullable(),
  })
  // Peminjam perlu tahu apa yang harus diperbaiki atau kenapa ditolak.
  .refine((d) => d.keputusan === 'diterima' || (d.catatan && d.catatan.length >= 5), {
    message: 'Catatan wajib diisi (minimal 5 karakter) saat meminta revisi atau menolak.',
    path: ['catatan'],
  });

export const listMasukQuerySchema = z.object({
  tahap: z.enum(['verifikasi', 'persetujuan']).optional(),
  status: z
    .enum(['menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan', 'disetujui', 'dipinjam',
      'menunggu_penyelesaian', 'selesai', 'ditolak', 'batal', 'kedaluwarsa'])
    .optional(),
});
