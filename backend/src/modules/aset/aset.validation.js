import { z } from 'zod';

export const kondisiEnum = z.enum(['baik', 'rusak_ringan', 'rusak_berat']);
export const statusEnum = z.enum(['tersedia', 'dipinjam', 'perbaikan', 'nonaktif']);
export const tingkatAksesEnum = z.enum(['tidak_dipinjam', 'internal', 'antar_opd', 'publik']);
export const hariEnum = z.enum(['senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu', 'minggu']);

export const ruanganDetailSchema = z.object({
  gedung: z.string().max(100).optional().nullable(),
  lantai: z.string().max(20).optional().nullable(),
  kapasitas_orang: z.number().int().positive().optional().nullable(),
  luas_m2: z.number().positive().optional().nullable(),
  fasilitas: z.string().optional().nullable(),
});

export const kendaraanDetailSchema = z.object({
  nomor_polisi: z.string().min(3).max(20),
  merek: z.string().max(50).optional().nullable(),
  model: z.string().max(50).optional().nullable(),
  tahun: z.number().int().min(1980).max(2100).optional().nullable(),
  kapasitas_penumpang: z.number().int().positive().optional().nullable(),
  bahan_bakar: z.enum(['bensin', 'solar', 'listrik']).optional().nullable(),
  wajib_sopir_dinas: z.boolean().optional().default(false),
  odometer_terakhir: z.number().int().nonnegative().optional().nullable(),
});

export const createAsetSchema = z.object({
  opd_id: z.number().int().positive().optional(), // opsional untuk admin_opd (ambil dari akun sendiri)
  kategori_id: z.number().int().positive(),
  kode_inventaris: z.string().max(50).optional().nullable(),
  nama: z.string().min(3).max(150),
  deskripsi: z.string().optional().nullable(),
  lokasi: z.string().max(150).optional().nullable(),
  kondisi: kondisiEnum.optional().default('baik'),
  tingkat_akses: tingkatAksesEnum.optional().default('tidak_dipinjam'),
  semua_opd: z.boolean().optional().default(true),
  durasi_maks_jam: z.number().int().positive().optional().nullable(),
  jam_operasional_mulai: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().nullable(),
  jam_operasional_selesai: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().nullable(),
  hari_operasional: z.array(hariEnum).optional().nullable(),
  // Terisi sesuai tipe_detail kategori yang dipilih; divalidasi ulang di service.
  ruangan_detail: ruanganDetailSchema.optional(),
  kendaraan_detail: kendaraanDetailSchema.optional(),
});

export const updateAsetSchema = createAsetSchema
  .omit({ kategori_id: true, ruangan_detail: true, kendaraan_detail: true })
  .partial()
  .extend({
    status: statusEnum.optional(),
  });

export const listAsetQuerySchema = z.object({
  kategori_id: z.coerce.number().int().positive().optional(),
  status: statusEnum.optional(),
  q: z.string().optional(), // cari berdasarkan nama
});

export const aksesOpdSchema = z.object({
  semua_opd: z.boolean(),
  opd_ids: z.array(z.number().int().positive()).optional().default([]), // dipakai jika semua_opd=false
});

export const asetKecilSchema = z.object({
  cukup_admin: z.boolean(),
});

export const blokirJadwalSchema = z
  .object({
    mulai: z.coerce.date(),
    selesai: z.coerce.date(),
    alasan: z.string().max(255).optional().nullable(),
  })
  .refine((d) => d.selesai > d.mulai, { message: 'Waktu selesai harus setelah waktu mulai.', path: ['selesai'] });

export const ketersediaanQuerySchema = z
  .object({
    mulai: z.iso.datetime({ offset: true, message: 'mulai harus format ISO, mis. 2027-01-10T08:00:00+07:00' }),
    selesai: z.iso.datetime({ offset: true, message: 'selesai harus format ISO, mis. 2027-01-10T12:00:00+07:00' }),
  })
  .refine((d) => new Date(d.selesai) > new Date(d.mulai), { message: 'Waktu selesai harus setelah waktu mulai.', path: ['selesai'] });
