-- Mengaktifkan Row Level Security di semua tabel tanpa membuat policy apa pun.
-- Service role key (dipakai backend Express) otomatis melewati RLS, jadi backend tetap bisa
-- baca/tulis seperti biasa. Tanpa policy, akses langsung dari frontend (anon/authenticated key)
-- akan selalu ditolak -- sesuai aturan arsitektur: "semua baca-tulis data lewat Express".
--
-- Jika suatu saat butuh policy publik (mis. baca katalog aset publik langsung dari frontend
-- tanpa lewat Express), tambahkan di migration baru dan jelaskan alasannya -- jangan ubah file ini.

do $$
declare
    t record;
begin
    for t in
        select tablename from pg_tables
        where schemaname = 'public'
    loop
        execute format('alter table public.%I enable row level security;', t.tablename);
    end loop;
end $$;
