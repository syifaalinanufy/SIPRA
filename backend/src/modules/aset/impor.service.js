import * as XLSX from 'xlsx';
import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { createAset } from './aset.service.js';

// UC-16: impor aset massal dari file Excel.
// Format kolom yang diharapkan (baris pertama = header, persis nama ini):
//   nama | kategori | kode_inventaris | lokasi | kondisi | tingkat_akses
//
// CATATAN KETERBATASAN: khusus kategori bertipe "umum" (elektronik, peralatan acara,
// peralatan olahraga, dst). Ruangan dan kendaraan perlu detail tambahan yang sulit
// diisi lewat spreadsheet sederhana, jadi tetap pakai form tambah aset biasa satu-satu.

const KOLOM_WAJIB = ['nama', 'kategori'];

export async function imporAsetDariExcel(fileBuffer, user) {
  const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: null });

  if (rows.length === 0) throw new AppError('File Excel kosong atau format tidak terbaca.', 400);

  const kolomAda = Object.keys(rows[0]);
  const kolomHilang = KOLOM_WAJIB.filter((k) => !kolomAda.includes(k));
  if (kolomHilang.length > 0) {
    throw new AppError(`Kolom wajib tidak ditemukan: ${kolomHilang.join(', ')}.`, 400);
  }

  // Ambil semua kategori sekali di awal, biar gak query berulang per baris.
  const { data: semuaKategori } = await supabaseAdmin.from('kategori').select('id, nama, tipe_detail');
  const kategoriByNama = new Map(semuaKategori.map((k) => [k.nama.toLowerCase().trim(), k]));

  const hasil = { total: rows.length, berhasil: 0, gagal: [] };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const nomorBaris = i + 2; // +2: baris 1 = header, index mulai 0

    try {
      if (!row.nama || !row.kategori) {
        throw new Error('Kolom "nama" dan "kategori" wajib diisi.');
      }

      const kategori = kategoriByNama.get(String(row.kategori).toLowerCase().trim());
      if (!kategori) throw new Error(`Kategori "${row.kategori}" tidak ditemukan.`);
      if (kategori.tipe_detail !== 'umum') {
        throw new Error(`Kategori "${row.kategori}" butuh detail tambahan, tidak bisa diimpor lewat Excel.`);
      }

      await createAset(
        {
          kategori_id: kategori.id,
          nama: String(row.nama),
          kode_inventaris: row.kode_inventaris ? String(row.kode_inventaris) : null,
          lokasi: row.lokasi ? String(row.lokasi) : null,
          kondisi: row.kondisi || 'baik',
          tingkat_akses: row.tingkat_akses || 'tidak_dipinjam',
        },
        user,
      );
      hasil.berhasil += 1;
    } catch (err) {
      hasil.gagal.push({ baris: nomorBaris, nama: row.nama ?? '(kosong)', alasan: err.message });
    }
  }

  return hasil;
}
