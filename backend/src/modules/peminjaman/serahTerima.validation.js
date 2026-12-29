import { z } from 'zod';

// Field datang dari form-data (multipart), jadi angka masih berupa teks.
const opsional = (schema) => z.preprocess((v) => (v === '' || v === undefined || v === null ? undefined : v), schema.optional());

const umum = {
  catatan: opsional(z.string().trim().max(1000)),
  odometer: opsional(z.coerce.number().int().min(0).max(9_999_999)),
  level_bbm: opsional(z.enum(['penuh', '3_4', '1_2', '1_4', 'kosong'])),
};

// Aset rusak berat tidak boleh diserahkan ke peminjam.
export const checkoutSchema = z.object({
  kondisi: z.enum(['baik', 'rusak_ringan'], { message: 'Kondisi saat diserahkan harus baik atau rusak_ringan.' }),
  ...umum,
});

export const checkinSchema = z
  .object({
    kondisi: z.enum(['baik', 'rusak_ringan', 'rusak_berat', 'hilang'], { message: 'kondisi harus baik, rusak_ringan, rusak_berat, atau hilang.' }),
    ...umum,
    nomor_berita_acara: opsional(z.string().trim().min(3).max(60)),
    bentuk_penyelesaian: opsional(z.enum(['perbaikan', 'penggantian'])),
    spesifikasi_pengganti: opsional(z.string().trim().min(3).max(500)),
  })
  // Aturan #9: rusak berat/hilang wajib berita acara dan bentuk penyelesaian fisik
  .refine((d) => !['rusak_berat', 'hilang'].includes(d.kondisi) || d.nomor_berita_acara, {
    message: 'Nomor berita acara wajib diisi untuk aset rusak berat atau hilang.',
    path: ['nomor_berita_acara'],
  })
  .refine((d) => !['rusak_berat', 'hilang'].includes(d.kondisi) || d.bentuk_penyelesaian, {
    message: 'Bentuk penyelesaian (perbaikan atau penggantian) wajib dipilih untuk aset rusak berat atau hilang.',
    path: ['bentuk_penyelesaian'],
  })
  .refine((d) => d.kondisi !== 'hilang' || d.bentuk_penyelesaian === 'penggantian', {
    message: 'Aset yang hilang hanya bisa diselesaikan dengan penggantian.',
    path: ['bentuk_penyelesaian'],
  })
  .refine((d) => d.bentuk_penyelesaian !== 'penggantian' || d.spesifikasi_pengganti, {
    message: 'Spesifikasi barang pengganti wajib diisi.',
    path: ['spesifikasi_pengganti'],
  });
