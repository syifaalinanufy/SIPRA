// Uji coba satu alur peminjaman lengkap ke Supabase ASLI lewat API Express yang sedang jalan.
//
//   Pegawai Dispora (Andi) meminjam mobil operasional Dispora
//   -> verifikasi Admin OPD -> persetujuan Kepala OPD dengan TTE (mock) -> surat izin
//   -> checkout -> checkin -> ulasan -> cek status pelanggaran.
//
// Persiapan (sekali):
//   1. Migrasi dan bucket sudah dibuat di Supabase (lihat dokumentasi API).
//   2. Akun Supabase Auth untuk admin.dispora, kadis.dispora, dan andi.dispora sudah dibuat,
//      dan id di tabel users sudah disamakan dengan UID akun Auth-nya.
//   3. Server jalan di terminal lain: npm run dev
//
// Menjalankan (PowerShell, dari folder backend):
//   $env:UJI_PASSWORD = "<password akun dummy>"      # password yang kamu buat di Supabase Auth
//   npm run uji:alur
//
// Password hanya dibaca dari variabel lingkungan dan tidak ditampilkan atau disimpan.
// Data hasil uji (pengajuan "Uji alur ...") tetap ada di database sebagai data uji.

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const API = process.env.UJI_API_URL || `http://localhost:${process.env.PORT || 4000}/api`;
const AKUN = {
  peminjam: process.env.UJI_EMAIL_PEMINJAM || 'andi.dispora@pekanbaru.go.id',
  admin: process.env.UJI_EMAIL_ADMIN || 'admin.dispora@pekanbaru.go.id',
  kepala: process.env.UJI_EMAIL_KEPALA || 'kadis.dispora@pekanbaru.go.id',
};
const PASSPHRASE = process.env.UJI_PASSPHRASE || 'passphrase-uji-tte'; // mock TTE: minimal 8 karakter

const hijau = (s) => `\x1b[32m${s}\x1b[0m`;
const merah = (s) => `\x1b[31m${s}\x1b[0m`;
let langkah = 0;

function berhenti(pesan, detail) {
  console.log(merah(`\n✗ Berhenti di langkah ${langkah}: ${pesan}`));
  if (detail) console.log(detail);
  console.log('\nKirim pesan di atas ke chat supaya bisa dicek bersama.');
  process.exit(1);
}

async function panggil(token, metode, path, body, { form } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let isi;
  if (form) isi = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    isi = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API}${path}`, { method: metode, headers, body: isi });
  } catch (err) {
    berhenti(`server tidak bisa dihubungi di ${API}. Sudah menjalankan "npm run dev"?`, err.message);
  }
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function wajib(judul, janji, statusDiharapkan = [200, 201]) {
  langkah += 1;
  const { status, json } = await janji;
  if (!statusDiharapkan.includes(status)) {
    berhenti(`${judul} (HTTP ${status})`, json.message || JSON.stringify(json));
  }
  console.log(hijau(`✓ ${langkah}. ${judul}`));
  return json.data;
}

async function masuk(email) {
  langkah += 1;
  const url = process.env.SUPABASE_URL;
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !kunci) berhenti('SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum ada di backend/.env');
  if (!process.env.UJI_PASSWORD) berhenti('variabel UJI_PASSWORD belum diisi. Contoh: $env:UJI_PASSWORD = "..."');
  const klien = createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await klien.auth.signInWithPassword({ email, password: process.env.UJI_PASSWORD });
  if (error) berhenti(`login ${email} gagal`, `${error.message}. Pastikan akun ini ada di Authentication > Users dan passwordnya sama.`);
  console.log(hijau(`✓ ${langkah}. Login ${email}`));
  return data.session.access_token;
}

const pdfUji = () => new Blob(['%PDF-1.4\n% dokumen uji SIPRA\n'], { type: 'application/pdf' });

// Mulai 2 jam lagi (dibulatkan ke 5 menit), selesai 3 jam kemudian: checkout boleh mulai sekarang (H-24 jam).
const mulai = new Date(Math.ceil((Date.now() + 2 * 3600e3) / 300e3) * 300e3);
const selesai = new Date(mulai.getTime() + 3 * 3600e3);

console.log(`Uji alur SIPRA ke ${API}\n`);

// ---- Login dan cek profil
const token = { peminjam: await masuk(AKUN.peminjam), admin: await masuk(AKUN.admin), kepala: await masuk(AKUN.kepala) };
for (const [peran, diharapkan] of [['peminjam', 'pegawai'], ['admin', 'admin_opd'], ['kepala', 'kepala_opd']]) {
  const me = await wajib(`Profil ${peran} terbaca (GET /me)`, panggil(token[peran], 'GET', '/me'));
  if (me.role !== diharapkan) berhenti(`peran ${AKUN[peran]} adalah "${me.role}", seharusnya "${diharapkan}"`);
}

// ---- Cari mobil operasional Dispora di katalog
const katalog = await wajib('Katalog aset terbaca (GET /aset/katalog)', panggil(token.peminjam, 'GET', '/aset/katalog'));
const daftar = Array.isArray(katalog) ? katalog : katalog.items ?? [];
const mobil = daftar.find((a) => a.kode_aset === 'AST-0001');
if (!mobil) berhenti('aset AST-0001 (Toyota Avanza Operasional) tidak ada di katalog Andi. Sudah menjalankan seed 06_aset_dummy?');

// ---- Peminjam: buat, unggah dokumen wajib, kirim
const draf = await wajib('Pengajuan dibuat (POST /pengajuan)', panggil(token.peminjam, 'POST', '/pengajuan', {
  aset_ids: [mobil.id],
  nama_kegiatan: `Uji alur ${new Date().toISOString().slice(0, 16)}`,
  tujuan: 'Uji coba alur peminjaman SIPRA',
  jumlah_peserta: 3,
  waktu_mulai: mulai.toISOString(),
  waktu_selesai: selesai.toISOString(),
}));
console.log(`   nomor ${draf.nomor}, jenis ${draf.jenis_peminjaman}, perlu Kepala OPD: ${draf.perlu_kepala_opd}`);

for (const s of draf.syarat_dokumen.filter((x) => x.wajib)) {
  const form = new FormData();
  form.append('syarat_id', String(s.id));
  form.append('file', pdfUji(), `uji-${s.id}.pdf`);
  await wajib(`Dokumen "${s.nama_dokumen}" diunggah`, panggil(token.peminjam, 'POST', `/pengajuan/${draf.id}/dokumen`, undefined, { form }));
}
const terkirim = await wajib('Pengajuan dikirim (POST /pengajuan/:id/kirim)', panggil(token.peminjam, 'POST', `/pengajuan/${draf.id}/kirim`));
console.log(`   status: ${terkirim.status}`);

// ---- Admin OPD: lihat dan verifikasi
const masukAdmin = await wajib('Admin OPD melihat pengajuan masuk', panggil(token.admin, 'GET', '/pengajuan-masuk'));
if (!masukAdmin.items.some((p) => p.id === draf.id)) berhenti('pengajuan tidak muncul di daftar verifikasi Admin OPD');
await wajib('Admin OPD membuka detail (dokumen + tautan unduh)', panggil(token.admin, 'GET', `/pengajuan-masuk/${draf.id}`));
const verif = await wajib('Admin OPD menerima verifikasi', panggil(token.admin, 'POST', `/pengajuan-masuk/${draf.id}/verifikasi`, { keputusan: 'diterima' }));
console.log(`   status: ${verif.status}`);

// ---- Kepala OPD: setujui dengan TTE (mock)
const setuju = await wajib('Kepala OPD menyetujui dengan passphrase TTE', panggil(token.kepala, 'POST', `/pengajuan-masuk/${draf.id}/persetujuan`, { keputusan: 'diterima', passphrase: PASSPHRASE }));
console.log(`   status: ${setuju.status}, surat: ${setuju.nomor_surat}`);

// ---- Surat izin
const surat = await wajib('Peminjam mendapat tautan surat izin', panggil(token.peminjam, 'GET', `/pengajuan/${draf.id}/surat`));
const kode = surat.url_verifikasi.split('/').at(-1);
const cek = await wajib('Verifikasi surat publik (tanpa login)', panggil(null, 'GET', `/verifikasi-surat/${kode}`));
if (!cek.berlaku) berhenti('surat terbaca tetapi berlaku: false');
console.log(`   unduh (5 menit): ${surat.url}`);

// ---- Serah terima
const st = await wajib('Admin OPD membuka status serah terima', panggil(token.admin, 'GET', `/serah-terima/${draf.id}`));
const detailId = st.aset[0].detail_peminjaman_id;
const odometer = 45200;
const formOut = new FormData();
formOut.append('kondisi', 'baik');
formOut.append('odometer', String(odometer));
formOut.append('level_bbm', 'penuh');
formOut.append('catatan', 'Uji: kunci dan STNK diserahkan');
const out = await wajib('Checkout mobil', panggil(token.admin, 'POST', `/serah-terima/${draf.id}/aset/${detailId}/checkout`, undefined, { form: formOut }));
console.log(`   status: ${out.status_peminjaman}`);

const formIn = new FormData();
formIn.append('kondisi', 'baik');
formIn.append('odometer', String(odometer + 42));
formIn.append('level_bbm', '3_4');
const masukKembali = await wajib('Checkin mobil', panggil(token.admin, 'POST', `/serah-terima/${draf.id}/aset/${detailId}/checkin`, undefined, { form: formIn }));
console.log(`   status: ${masukKembali.status_peminjaman}, pelanggaran: ${masukKembali.pelanggaran.length ? masukKembali.pelanggaran.join(', ') : 'tidak ada'}`);

// ---- Ulasan dan status sanksi
await wajib('Peminjam memberi ulasan', panggil(token.peminjam, 'POST', `/pengajuan/${draf.id}/ulasan`, { rating: 5, komentar: 'Uji coba alur' }));
const sanksi = await wajib('Status pelanggaran peminjam terbaca', panggil(token.peminjam, 'GET', '/pelanggaran/saya'));
console.log(`   boleh mengajukan lagi: ${sanksi.boleh_mengajukan}`);

console.log(hijau(`\nSemua ${langkah} langkah berhasil. Alur peminjaman jalan di Supabase asli.`));
