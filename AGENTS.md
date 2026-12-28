# AGENTS.md — SIPRA

Petunjuk untuk AI coding agent yang bekerja di repositori ini. Untuk manusia, baca README.md.

## Tentang proyek

SIPRA (Sistem Informasi Peminjaman Aset dan Ruangan) mengelola aset tetap dan ruangan milik OPD
Pemerintah Kota Pekanbaru, serta peminjamannya oleh pegawai OPD, OPD lain, dan masyarakat.
Semua peminjaman gratis. Data saat ini **dummy**; jangan pernah memakai NIK, NIP, atau data warga asli.

Dokumen acuan (sumber kebenaran untuk aturan bisnis) ada di `docs/`:

- `docs/use-case.md` — use case, matriks hak akses, keputusan desain
- `docs/erd.mmd` — ERD (29 tabel)
- `docs/flowchart/`, `docs/activity/` — alur proses

Jika kode dan dokumen bertentangan, ikuti dokumen dan sebutkan perbedaannya di PR.

## Stack dan struktur

```
backend/
  src/        Node.js + Express.js (REST API, semua aturan bisnis)
  database/   migrations/*.sql dan seeds/*.sql untuk Supabase PostgreSQL
frontend/     React (Vite) + Tailwind CSS
docs/         dokumen acuan
```

- Database: Supabase PostgreSQL. File: Supabase Storage (bucket privat). Login: Supabase Auth.
- Backend: `backend/src/config`, `src/middleware` (autentikasi, `authorize()`), `src/modules/<modul>/` (route, controller, service), `src/jobs` (node-cron).
- Migrasi: jalankan berurutan dari `backend/database/migrations/`, lalu seed dari `backend/database/seeds/`.
- Frontend hanya memakai Supabase untuk login. Semua baca-tulis data lewat API Express.

## Perintah

```
# backend
cd backend && npm install
npm run dev        # server pengembangan (nodemon)
npm test           # jalankan sebelum commit
npm run lint

# frontend
cd frontend && npm install
npm run dev
npm run build
```

Salin `backend/.env.example` ke `backend/.env` dan isi nilainya. Jangan pernah commit `.env`.

## Aturan bisnis yang tidak boleh dilanggar

1. **Satu akun satu peran**: `masyarakat`, `pegawai`, `admin_opd`, `kepala_opd`, `super_admin`.
   Akun internal (pegawai, admin_opd, kepala_opd) hanya untuk kegiatan dinas.
2. **Batas data per OPD**: Admin OPD dan Kepala OPD hanya boleh melihat dan mengubah data milik `opd_id` mereka.
   Cek ini di service, bukan hanya di route.
3. **Tidak boleh menyetujui pengajuan sendiri**: bila `peminjam_id` sama dengan pengguna yang memverifikasi
   atau menyetujui, tolak dengan 403. Pengajuan Admin OPD untuk aset OPD-nya sendiri melewati verifikasi
   (`diajukan_admin_opd = true`) dan selalu ke Kepala OPD, termasuk aset kecil (`cukup_admin`).
4. **Tingkat akses aset**: `tidak_dipinjam` < `internal` < `antar_opd` < `publik` (bertingkat).
   Antar OPD dengan `semua_opd = false` memakai tabel `AKSES_OPD`.
5. **Jadwal tidak boleh bentrok**: cek `DETAIL_PEMINJAMAN` aktif dan `BLOKIR_JADWAL` di dalam transaksi
   sebelum menyimpan; satu pengajuan hanya berisi aset dari satu OPD pemilik.
6. **Dokumen**: syarat dengan `wajib = false` (mis. susunan acara) tidak boleh memblokir pengiriman.
7. **Tidak ada pembayaran**: jangan menambahkan tarif, retribusi, denda, atau ganti rugi uang.
8. **Sanksi** (nilai dari `PENGATURAN_SANKSI`, jangan di-hardcode): dalam 6 bulan, pelanggaran ke-1 teguran,
   ke-2 blokir 30 hari, ke-3+ blokir 90 hari. Blokir berakhir otomatis; tidak ada buka blokir manual.
   Pembatalan pelanggaran salah catat wajib alasan dan tercatat di `AUDIT_LOG`.
9. **Tanggung jawab barang** (rusak berat/hilang): perbaikan atau penggantian fisik oleh peminjam, tenggat 20 hari,
   perpanjangan maksimal 1 kali (10 hari). Status: `menunggu_penyelesaian` → `sudah_lapor` → `selesai`,
   atau `lewat_tenggat` (tambah blokir 90 hari ke blokir berjalan, bukan pelanggaran baru) / `dialihkan`.
   Selama kewajiban terbuka, peminjam tidak bisa membuat pengajuan baru.
10. **Delegasi** a.n./Plh./Plt. hanya ke pejabat struktural, bukan Admin OPD.
11. Setiap perubahan data penting dicatat di `AUDIT_LOG`.

## Keamanan

- `SUPABASE_SERVICE_ROLE_KEY` hanya di backend. Jangan pernah dipakai, ditulis, atau di-log di frontend.
- RLS aktif di semua tabel tanpa policy publik. Jangan menambah policy yang membuka tabel ke `anon`.
- NIK: simpan `nik_hash` (SHA-256) dan `nik_terenkripsi`; jangan pernah menyimpan atau me-log NIK polos.
- Passphrase TTE hanya diteruskan ke layanan TTE; jangan disimpan atau di-log.
- File di Storage diakses lewat signed URL berjangka pendek dari backend.
- Validasi semua input dengan zod di backend.

## Konvensi kode

- JavaScript (ES modules), async/await, tanpa callback bertingkat.
- Nama tabel dan kolom mengikuti ERD (bahasa Indonesia, snake_case). Kode: camelCase untuk variabel, PascalCase untuk komponen React.
- Respons API: `{ status: 'success', data }` atau `{ status: 'fail', message }` dengan kode HTTP yang tepat (400, 401, 403, 404, 409).
- Perubahan skema selalu lewat file migrasi baru di `backend/database/migrations/` (format `YYYYMMDDHHMM_deskripsi.sql`); jangan mengubah migrasi lama.
- Teks antarmuka dalam bahasa Indonesia, kalimat biasa (bukan Title Case).

## Pengujian

- Tambah atau perbarui tes untuk setiap aturan bisnis yang kamu sentuh, terutama nomor 2, 3, 5, 8, dan 9 di atas.
- Pakai data dummy dari `backend/database/seeds/`.

## Git dan PR

- Branch: `main` (stabil), `dev` (integrasi), `feat/<nama>`, `fix/<nama>`.
- Commit kecil dan jelas, mis. `feat(pengajuan): cek bentrok jadwal`.
- Sebelum PR: `npm run lint` dan `npm test` di folder yang berubah harus lulus.
- Jelaskan di deskripsi PR use case (UC-xx) yang dikerjakan.
