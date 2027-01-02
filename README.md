# SIPRA frontend

React 19 + Vite + Tailwind CSS 4. Login memakai Supabase Auth; semua data lewat API Express (`backend/`).

## Menjalankan

```
cd frontend
npm install
copy .env.example .env      # Windows (Linux/Mac: cp)
npm run dev                 # http://localhost:5173
npm test
npm run lint
```

Isi `.env`:

| Variabel                 | Isi                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL`           | Alamat backend tanpa `/api`, mis. `http://localhost:4000`. Samakan port dengan `PORT` di `backend/.env`. |
| `VITE_SUPABASE_URL`      | Project Settings → API → Project URL                                                                     |
| `VITE_SUPABASE_ANON_KEY` | Project Settings → API → `anon` `public`. **Jangan** pakai service role key.                             |

Backend harus mengizinkan alamat frontend lewat `FRONTEND_URL` (bawaan `http://localhost:5173`).

## Struktur

```
src/
  lib/api.js           panggil backend: api.get/post/patch/delete/upload/unduh
  lib/supabase.js      klien Supabase (hanya untuk login)
  lib/format.js        tanggal WIB, label peran, label status pengajuan
  auth/                AuthProvider, useAuth(), <Lindungi> (cek login/izin)
  layout/menu.js       daftar menu sidebar + izinnya (juga dipakai routing)
  layout/              AppLayout (sidebar, header, lonceng), PublicLayout
  components/ui.jsx    Tombol, Kartu, Lencana, Pesan, Isian, Masukan, Kosong, ...
  pages/               halaman
  App.jsx              routing
```

## Menambah halaman

1. Buat komponennya, mis. `src/pages/pengajuan/PengajuanSayaPage.jsx`.
2. Daftarkan di `HALAMAN` pada `src/App.jsx`: `'/pengajuan': PengajuanSayaPage`.
3. Alamat dan izinnya sudah ada di `src/layout/menu.js`. Halaman baru yang tidak ada di menu: tambahkan ke menu, atau buat `<Route>` sendiri yang dibungkus `<Lindungi izin="...">`.

Sub-halaman (mis. `/pengajuan/12`) memakai `<Routes>` di dalam komponen halaman, karena setiap menu sudah dipasang dengan `/*`.

Contoh memanggil API:

```jsx
import { api } from "../../lib/api.js";

const daftar = await api.get("/pengajuan", { status: "draf" });
await api.upload(`/pengajuan/${id}/dokumen`, { syarat_id: 3, file });
// Gagal → melempar ApiError { status, message }, message dari backend siap ditampilkan.
```

Pembagian: menu bertanda `modul: 1` dikerjakan Modul 1 (Inventaris), `modul: 2` oleh Modul 2 (Peminjaman), `modul: 0` bersama.
