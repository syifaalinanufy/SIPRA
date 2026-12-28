import { z } from 'zod';

export const jenisOpdEnum = z.enum(['dinas', 'badan', 'kantor', 'sekretariat']);

export const createOpdSchema = z.object({
  kode: z.string().min(2).max(20),
  nama: z.string().min(3).max(150),
  jenis_opd: jenisOpdEnum,
  alamat: z.string().max(255).optional().nullable(),
  telepon: z.string().max(30).optional().nullable(),
});

export const updateOpdSchema = createOpdSchema.partial();
