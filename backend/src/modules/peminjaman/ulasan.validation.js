import { z } from 'zod';

export const ulasanSchema = z.object({
  rating: z.number({ message: 'rating wajib diisi angka 1 sampai 5.' }).int().min(1, 'rating minimal 1.').max(5, 'rating maksimal 5.'),
  komentar: z.string().trim().max(1000).optional().nullable(),
});
