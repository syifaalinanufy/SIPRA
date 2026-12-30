-- =====================================================================
-- Ubah isi pengajuan yang masih draf atau perlu revisi (PATCH /api/pengajuan/:id).
-- Header dan daftar aset diganti dalam SATU transaksi, dengan baris pengajuan dikunci
-- supaya tidak bertabrakan dengan pengiriman atau pembatalan pada saat yang sama.
-- Validasi bisnis (hak akses, jam operasional, bentrok awal) dilakukan di Express;
-- pengecekan bentrok yang mengikat tetap terjadi saat dikirim (kirim_pengajuan).
-- =====================================================================

create or replace function public.ubah_pengajuan(
  p_peminjaman_id      int,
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
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p peminjaman%rowtype;
begin
  if coalesce(array_length(p_aset_ids, 1), 0) = 0 then
    raise exception 'ASET_KOSONG';
  end if;

  select * into v_p from peminjaman where id = p_peminjaman_id for update;
  if not found or v_p.peminjam_id <> p_peminjam_id then
    raise exception 'PENGAJUAN_TIDAK_ADA';
  end if;
  if v_p.status not in ('draf', 'perlu_revisi') then
    raise exception 'STATUS_TIDAK_BISA_DIUBAH';
  end if;

  update peminjaman set
    opd_pemilik_id     = p_opd_pemilik_id,
    jenis_peminjaman   = p_jenis_peminjaman::jenis_peminjaman_enum,
    diajukan_admin_opd = p_diajukan_admin_opd,
    perlu_kepala_opd   = p_perlu_kepala_opd,
    nama_kegiatan      = p_nama_kegiatan,
    tujuan             = p_tujuan,
    jumlah_peserta     = p_jumlah_peserta,
    waktu_mulai        = p_waktu_mulai,
    waktu_selesai      = p_waktu_selesai
  where id = p_peminjaman_id;

  delete from detail_peminjaman
  where peminjaman_id = p_peminjaman_id and aset_id <> all (p_aset_ids);

  insert into detail_peminjaman (peminjaman_id, aset_id)
  select p_peminjaman_id, a.aset_id
  from (select distinct unnest(p_aset_ids) as aset_id) a
  where not exists (
    select 1 from detail_peminjaman d where d.peminjaman_id = p_peminjaman_id and d.aset_id = a.aset_id
  );
end;
$$;

-- Hanya backend (service_role) yang boleh memanggil.
revoke execute on function public.ubah_pengajuan(int, uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.ubah_pengajuan(int, uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.ubah_pengajuan(int, uuid, int, text, boolean, boolean, text, text, int, timestamptz, timestamptz, int[]) to service_role';
  end if;
end $$;
