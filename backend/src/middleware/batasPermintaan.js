import { fail } from '../utils/response.js';

// Pembatas jumlah permintaan sederhana per alamat IP, untuk endpoint publik yang mengirim email
// (pendaftaran, kirim ulang konfirmasi). Disimpan di memori: cukup untuk satu server.
const semuaCatatan = new Set();

// Untuk tes: kosongkan semua hitungan
export function resetSemuaBatas() {
  semuaCatatan.forEach((c) => c.clear());
}

export function batasPermintaan({ maks, jendelaMs, pesan }) {
  const catatan = new Map(); // ip -> [waktu, ...]
  semuaCatatan.add(catatan);
  return (req, res, next) => {
    const sekarang = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'tidak-diketahui';
    const daftar = (catatan.get(ip) || []).filter((t) => sekarang - t < jendelaMs);
    if (daftar.length >= maks) {
      res.set('Retry-After', String(Math.ceil((jendelaMs - (sekarang - daftar[0])) / 1000)));
      return fail(res, pesan, 429);
    }
    daftar.push(sekarang);
    catatan.set(ip, daftar);
    if (catatan.size > 10000) catatan.clear(); // jaga memori
    return next();
  };
}
