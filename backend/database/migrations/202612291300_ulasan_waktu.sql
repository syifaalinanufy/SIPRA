-- Waktu ulasan dibuat, untuk menampilkan ulasan terbaru di halaman aset.
alter table ulasan add column if not exists created_at timestamptz not null default now();
