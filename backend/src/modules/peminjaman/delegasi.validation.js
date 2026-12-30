import { z } from 'zod';

const tanggal = (nama) => z.iso.date({ message: `${nama} harus format tanggal YYYY-MM-DD.` });
const opsional = (schema) => z.preprocess((v) => (v === '' || v === undefined || v === null ? undefined : v), schema.optional());

// Field bisa datang dari form-data (bila menyertakan file surat perintah).
export const buatDelegasiSchema = z
  .object({
    // z.guid (bukan z.uuid): id dummy di seed seperti 00000000-...-0001 bukan UUID versi resmi
    penerima_id: z.guid({ message: 'penerima_id harus id pengguna (UUID).' }),
    jenis: z.enum(['an', 'plh', 'plt'], { message: 'jenis harus an, plh, atau plt.' }),
    mulai: tanggal('mulai'),
    selesai: tanggal('selesai'),
    dasar_surat: z.string().trim().min(3, 'Nomor surat perintah wajib diisi.').max(100),
    // Super Admin: OPD dan Kepala OPD pemberi wewenang wajib disebutkan
    opd_id: opsional(z.coerce.number().int().positive()),
    pemberi_id: opsional(z.guid()),
  })
  .refine((d) => d.selesai >= d.mulai, { message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.', path: ['selesai'] });

export const listDelegasiQuerySchema = z.object({
  opd_id: z.coerce.number().int().positive().optional(),
  aktif: z.enum(['true', 'false']).optional(),
});
