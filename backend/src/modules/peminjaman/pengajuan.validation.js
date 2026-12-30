import { z } from 'zod';

const waktu = (nama) =>
  z.iso.datetime({ offset: true, message: `${nama} harus format ISO, mis. 2027-01-10T08:00:00+07:00` });

export const buatPengajuanSchema = z
  .object({
    aset_ids: z.array(z.number().int().positive()).min(1, 'Pilih minimal satu aset.').max(20, 'Maksimal 20 aset per pengajuan.'),
    nama_kegiatan: z.string().trim().min(3, 'Nama kegiatan minimal 3 karakter.').max(150),
    tujuan: z.string().trim().max(1000).optional().nullable(),
    jumlah_peserta: z.number().int().positive().max(100000).optional().nullable(),
    waktu_mulai: waktu('waktu_mulai'),
    waktu_selesai: waktu('waktu_selesai'),
  })
  .refine((d) => new Date(d.waktu_selesai) > new Date(d.waktu_mulai), {
    message: 'Waktu selesai harus setelah waktu mulai.',
    path: ['waktu_selesai'],
  })
  .refine((d) => new Date(d.waktu_mulai) > new Date(), {
    message: 'Waktu mulai harus di masa depan.',
    path: ['waktu_mulai'],
  });

// Ubah isi draf/revisi: semua kolom opsional, minimal satu dikirim.
// Aturan antar-kolom (urutan waktu, masa depan) diperiksa setelah digabung dengan data lama.
export const ubahPengajuanSchema = z
  .object({
    aset_ids: z.array(z.number().int().positive()).min(1, 'Pilih minimal satu aset.').max(20, 'Maksimal 20 aset per pengajuan.'),
    nama_kegiatan: z.string().trim().min(3, 'Nama kegiatan minimal 3 karakter.').max(150),
    tujuan: z.string().trim().max(1000).nullable(),
    jumlah_peserta: z.number().int().positive().max(100000).nullable(),
    waktu_mulai: waktu('waktu_mulai'),
    waktu_selesai: waktu('waktu_selesai'),
  })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Tidak ada perubahan yang dikirim.' });

export const listPengajuanQuerySchema = z.object({
  status: z
    .enum(['draf', 'menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan', 'disetujui', 'dipinjam',
      'menunggu_penyelesaian', 'selesai', 'ditolak', 'batal', 'kedaluwarsa'])
    .optional(),
});

export const uploadDokumenSchema = z.object({
  syarat_id: z.coerce.number().int().positive({ message: 'syarat_id wajib diisi.' }),
});

export const batalSchema = z.object({
  alasan: z.string().trim().max(255).optional().nullable(),
});

export const idSchema = z.coerce.number().int().positive();
