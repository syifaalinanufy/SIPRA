import crypto from 'node:crypto';

// Validasi format NIK (UC-02, metode "validasi_format") dan penyimpanannya yang aman.
// NIK tidak pernah disimpan polos: hanya HMAC-nya (untuk cek NIK ganda) dan versi terenkripsi.

// Kode provinsi (2 digit pertama NIK) yang berlaku
const KODE_PROVINSI = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21,
  31, 32, 33, 34, 35, 36,
  51, 52, 53,
  61, 62, 63, 64, 65,
  71, 72, 73, 74, 75, 76,
  81, 82,
  91, 92, 93, 94, 95, 96,
]);

const USIA_MINIMAL = 17; // usia wajib KTP

// Mengembalikan { tanggalLahir: 'YYYY-MM-DD', jenisKelamin: 'L' | 'P' } atau melempar Error berisi alasan.
export function periksaNik(nik, sekarang = new Date()) {
  if (!/^\d{16}$/.test(nik)) throw new Error('NIK harus 16 digit angka.');
  if (!KODE_PROVINSI.has(Number(nik.slice(0, 2)))) throw new Error('Kode wilayah pada NIK tidak dikenal.');
  if (nik.slice(2, 4) === '00' || nik.slice(4, 6) === '00') throw new Error('Kode wilayah pada NIK tidak valid.');

  let hari = Number(nik.slice(6, 8));
  const bulan = Number(nik.slice(8, 10));
  const tahun2 = Number(nik.slice(10, 12));
  const jenisKelamin = hari > 40 ? 'P' : 'L'; // perempuan: tanggal lahir + 40
  if (hari > 40) hari -= 40;

  const tahunIni = sekarang.getUTCFullYear();
  const tahun = 2000 + tahun2 > tahunIni ? 1900 + tahun2 : 2000 + tahun2;
  const tgl = new Date(Date.UTC(tahun, bulan - 1, hari));
  if (bulan < 1 || bulan > 12 || hari < 1 || tgl.getUTCDate() !== hari || tgl.getUTCMonth() !== bulan - 1) {
    throw new Error('Tanggal lahir pada NIK tidak valid.');
  }
  if (nik.slice(12) === '0000') throw new Error('Nomor urut pada NIK tidak valid.');

  const ulangTahun = new Date(Date.UTC(tahun + USIA_MINIMAL, bulan - 1, hari));
  if (ulangTahun > sekarang) throw new Error(`Pendaftar minimal berusia ${USIA_MINIMAL} tahun (sudah memiliki KTP).`);

  return { tanggalLahir: tgl.toISOString().slice(0, 10), jenisKelamin };
}

function kunci() {
  const hex = process.env.NIK_KUNCI || '';
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('NIK_KUNCI di backend/.env harus 64 karakter heksadesimal (32 byte).');
  }
  return Buffer.from(hex, 'hex');
}

// HMAC, bukan SHA-256 biasa: NIK hanya 16 digit, jadi hash tanpa kunci mudah ditebak ulang.
export const hashNik = (nik) => crypto.createHmac('sha256', kunci()).update(nik).digest('hex');

// AES-256-GCM; disimpan sebagai "iv.tag.isi" (base64)
export function enkripsiNik(nik) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', kunci(), iv);
  const isi = Buffer.concat([cipher.update(nik, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), isi].map((b) => b.toString('base64')).join('.');
}

export function dekripsiNik(teks) {
  const [iv, tag, isi] = teks.split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', kunci(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(isi), decipher.final()]).toString('utf8');
}
