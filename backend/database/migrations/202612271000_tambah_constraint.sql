-- =====================================================================
-- Tambahan constraint untuk migrasi SIPRA (dijalankan setelah 202612270910_enable_rls.sql)
-- Menjaga aturan bisnis di level database, supaya data salah tidak bisa masuk
-- walaupun ada bug di backend.
-- =====================================================================

-- NIP pegawai tidak boleh ganda (null tetap boleh, untuk masyarakat)
alter table users add constraint uq_users_nip unique (nip);

-- syarat dokumen harus terikat ke kategori atau ke aset
alter table syarat_dokumen add constraint ck_syarat_kategori_atau_aset
  check (kategori_id is not null or aset_id is not null);

-- delegasi: wajib dasar surat perintah, dan tidak boleh ke diri sendiri
alter table delegasi alter column dasar_surat set not null;
alter table delegasi add constraint ck_delegasi_bukan_diri_sendiri check (pemberi_id <> penerima_id);

-- satu aset dalam satu peminjaman hanya punya satu checkout dan satu checkin
alter table serah_terima add constraint uq_serah_terima_jenis unique (detail_peminjaman_id, jenis);

-- rusak berat/hilang wajib punya nomor berita acara; pembatalan wajib beralasan
alter table pelanggaran add constraint ck_pelanggaran_ba
  check (jenis not in ('rusak_berat','hilang') or nomor_berita_acara is not null);
alter table pelanggaran add constraint ck_pelanggaran_alasan_batal
  check (not dibatalkan or alasan_batal is not null);

-- laporan penyelesaian wajib ada bukti (nota/foto)
alter table laporan_penyelesaian alter column bukti_path set not null;

-- satu pelanggaran hanya menghasilkan satu catatan pemeliharaan
alter table pemeliharaan add constraint uq_pemeliharaan_pelanggaran unique (pelanggaran_id);

-- masa blokir harus masuk akal
alter table blokir_akun add constraint ck_blokir_rentang check (selesai > mulai);
alter table blokir_akun add constraint ck_blokir_durasi check (durasi_hari > 0);

-- surat izin adalah arsip resmi: jangan ikut terhapus bila peminjaman dihapus
alter table surat_izin drop constraint surat_izin_peminjaman_id_fkey;
alter table surat_izin add constraint surat_izin_peminjaman_id_fkey
  foreign key (peminjaman_id) references peminjaman(id);

-- indeks untuk cron job pengecekan tenggat tanggung jawab barang
create index idx_pelanggaran_tenggat on pelanggaran(status_penyelesaian, tenggat);

-- ---------------------------------------------------------------------
-- OPSIONAL, jalankan setelah akun dummy dibuat di Supabase Auth:
-- mengikat users.id ke auth.users supaya tidak ada user tanpa akun login.
-- (Jika dijalankan sebelum akun Auth ada, seed 05_users_dummy.sql akan gagal.)
-- alter table users alter column id drop default;
-- alter table users add constraint fk_users_auth
--   foreign key (id) references auth.users(id) on delete cascade;
-- ---------------------------------------------------------------------
