import { z } from 'zod';

export const jenisKategoriEnum = z.enum(['aset', 'ruangan']);
export const tipeDetailEnum = z.enum(['umum', 'ruangan', 'kendaraan']);

export const createKategoriSchema = z.object({
  parent_id: z.number().int().positive().optional().nullable(),
  nama: z.string().min(2).max(100),
  jenis: jenisKategoriEnum,
  tipe_detail: tipeDetailEnum,
  aktif: z.boolean().optional().default(true),
});

export const updateKategoriSchema = createKategoriSchema.partial();

export const createSyaratDokumenSchema = z.object({
  kategori_id: z.number().int().positive().optional().nullable(),
  aset_id: z.number().int().positive().optional().nullable(),
  nama_dokumen: z.string().min(2).max(100),
  berlaku_untuk: z.enum(['internal', 'antar_opd', 'publik']),
  wajib: z.boolean().optional().default(true),
});
