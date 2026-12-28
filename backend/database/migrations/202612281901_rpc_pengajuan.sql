-- =====================================================================
-- Fungsi database untuk pengajuan peminjaman (Modul 2).
--
-- Kenapa lewat fungsi (RPC), bukan beberapa query dari Express?
-- 1. buat_pengajuan: header dan detail tersimpan dalam SATU transaksi
--    (tidak ada pengajuan tanpa aset bila salah satu insert gagal).
-- 2. kirim_pengajuan: cek bentrok jadwal dan ubah status terjadi dalam SATU transaksi,
--    dengan baris aset dikunci (FOR UPDATE). Dua orang yang mengirim pengajuan untuk
--    aset dan jam yang sama tidak bisa sama-sama lolos: yang kedua menunggu yang pertama
--    selesai, lalu melihat bentroknya (aturan bisnis #5).
--
-- Fungsi hanya boleh dipanggil backend (service_role). Validasi bisnis lain
-- (hak akses, blokir akun, dokumen wajib) dilakukan di Express sebelum memanggil fungsi ini.
-- =====================================================================

create sequence if not exists peminjaman_nomor_seq;

-- Membuat pengajuan berstatus draf beserta daftar asetnya. Mengembalikan id pengajuan.
create or replace function public.buat_pengajuan(
  p_peminjam_id        uuid,
  p_opd_pemilik_id     int,
  p_jenis_peminjaman   text,
  p_diajukan_admin_opd boolean,
  p_perlu_kepala_opd   boolean,
  p_nama_kegiatan      text,
  p_tujuan             text,
  p_jumlah_peserta     int,
  p_waktu_mulai        timestamptz,
  p_waktu_selesai      timestamptz,
  p_aset_ids           int[]
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id int;
begin
  if coalesce(array_length(p_aset_ids, 1), 0) = 0 then
    raise exception 'ASET_KOSONG';
  end if;

  insert into peminjaman (
    nomor, peminjam_id, opd_pemilik_id, jenis_peminjaman, diajukan_admin_opd, perlu_kepala_opd,
    nama_kegiatan, tujuan, jumlah_peserta, waktu_mulai, waktu_selesai, status
  ) values (
    'PJM-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY') || '-' || lpad(nextval('peminjaman_nomor_seq')::text, 5, '0'),
    p_peminjam_id, p_opd_pemilik_id, p_jenis_peminjaman::jenis_peminjaman_enum, p_diajukan_admin_opd, p_perlu_kepala_opd,
    p_nama_kegiatan, p_tujuan, p_jumlah_peserta, p_waktu_mulai, p_waktu_selesai, 'draf'
  ) returning id into v_id;

  insert into detail_peminjaman (peminjaman_id, aset_id)
  select v_id, aset_id from (select distinct unnest(p_aset_ids) as aset_id) a;

  return v_id;
end;
$$;

-- Mengirim pengajuan (dari draf atau perlu_revisi) setelah memastikan jadwal masih kosong.
-- p_status_baru: 'menunggu_verifikasi', atau 'menunggu_persetujuan' untuk pengajuan
-- Admin OPD atas aset OPD-nya sendiri (verifikasi dilewati).
create or replace function public.kirim_pengajuan(p_peminjaman_id int, p_status_baru text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p peminjaman%rowtype;
begin
  if p_status_baru not in ('menunggu_verifikasi', 'menunggu_persetujuan') then
    raise exception 'STATUS_TIDAK_VALID';
  end if;

  select * into v_p from peminjaman where id = p_peminjaman_id for update;
  if not found then
    raise exception 'PENGAJUAN_TIDAK_ADA';
  end if;
  if v_p.status not in ('draf', 'perlu_revisi') then
    raise exception 'STATUS_TIDAK_BISA_DIKIRIM';
  end if;
  if v_p.waktu_mulai <= now() then
    raise exception 'WAKTU_LEWAT';
  end if;

  -- Kunci baris aset (urut id supaya tidak deadlock). Pengiriman lain untuk aset yang sama menunggu di sini.
  perform 1 from aset
  where id in (select aset_id from detail_peminjaman where peminjaman_id = p_peminjaman_id)
  order by id
  for update;

  if exists (
    select 1 from aset a
    join detail_peminjaman d on d.aset_id = a.id and d.peminjaman_id = p_peminjaman_id
    where a.status in ('perbaikan', 'nonaktif') or a.tingkat_akses = 'tidak_dipinjam'
  ) then
    raise exception 'ASET_TIDAK_TERSEDIA';
  end if;

  if exists (
    select 1
    from detail_peminjaman d_saya
    join detail_peminjaman d_lain on d_lain.aset_id = d_saya.aset_id
    join peminjaman p on p.id = d_lain.peminjaman_id
    where d_saya.peminjaman_id = p_peminjaman_id
      and p.id <> p_peminjaman_id
      and p.status in ('menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan', 'disetujui', 'dipinjam')
      and p.waktu_mulai < v_p.waktu_selesai
      and p.waktu_selesai > v_p.waktu_mulai
  ) then
    raise exception 'JADWAL_BENTROK';
  end if;

  if exists (
    select 1
    from detail_peminjaman d
    join blokir_jadwal b on b.aset_id = d.aset_id
    where d.peminjaman_id = p_peminjaman_id
      and b.mulai < v_p.waktu_selesai
      and b.selesai > v_p.waktu_mulai
  ) then
    raise exception 'JADWAL_DIBLOKIR';
  end if;

  update peminjaman set status = p_status_baru::status_peminjaman_enum where id = p_peminjaman_id;
end;
$$;

-- Hanya backend (service_role) yang boleh memanggil. Tanpa ini, siapa pun yang memegang
-- kunci anon bisa memanggil fungsi lewat /rest/v1/rpc dan membuat pengajuan atas nama orang lain.
revoke execute on function public.buat_pengajuan(uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) from public;
revoke execute on function public.kirim_pengajuan(int, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.buat_pengajuan(uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) from anon, authenticated';
    execute 'revoke execute on function public.kirim_pengajuan(int, text) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.buat_pengajuan(uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) to service_role';
    execute 'grant execute on function public.kirim_pengajuan(int, text) to service_role';
    execute 'grant usage on sequence public.peminjaman_nomor_seq to service_role';
  end if;
end $$;
