-- Daftar notifikasi selalu dibaca per pengguna, terbaru dulu (GET /api/notifikasi).
create index if not exists idx_notifikasi_user_waktu on notifikasi (user_id, created_at desc);
