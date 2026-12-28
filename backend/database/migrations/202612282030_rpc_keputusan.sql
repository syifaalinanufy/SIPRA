-- =====================================================================
-- Keputusan verifikasi dan persetujuan pengajuan (UC-23, UC-24).
--
-- Perubahan status pengajuan dan pencatatan ke tabel persetujuan harus terjadi bersama:
-- tidak boleh ada status "disetujui" tanpa catatan siapa yang menyetujui, atau sebaliknya.
--
-- Dua penjaga di level database (selain pengecekan di Express):
-- - status lama harus masih sama (dua peninjau yang memutuskan bersamaan: hanya satu yang berlaku)
-- - peninjau bukan peminjam (aturan bisnis #3: tidak boleh menyetujui pengajuan sendiri)
-- =====================================================================

create or replace function public.putuskan_pengajuan(
  p_peminjaman_id     int,
  p_status_lama       text,
  p_status_baru       text,
  p_user_id           uuid,
  p_delegasi_id       int,
  p_tahap             text,
  p_peran             text,
  p_keputusan         text,
  p_catatan           text,
  p_sekaligus_setujui boolean default false -- verifikasi aset kecil: dicatat juga sebagai persetujuan Admin OPD
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jumlah int;
begin
  if exists (select 1 from peminjaman where id = p_peminjaman_id and peminjam_id = p_user_id) then
    raise exception 'PENGAJUAN_SENDIRI';
  end if;

  update peminjaman
  set status = p_status_baru::status_peminjaman_enum
  where id = p_peminjaman_id
    and status = p_status_lama::status_peminjaman_enum;
  get diagnostics v_jumlah = row_count;
  if v_jumlah = 0 then
    raise exception 'STATUS_BERUBAH';
  end if;

  insert into persetujuan (peminjaman_id, user_id, delegasi_id, tahap, peran, keputusan, catatan)
  values (
    p_peminjaman_id, p_user_id, p_delegasi_id,
    p_tahap::tahap_persetujuan_enum, p_peran::peran_persetujuan_enum,
    p_keputusan::keputusan_persetujuan_enum, p_catatan
  );

  if p_sekaligus_setujui then
    insert into persetujuan (peminjaman_id, user_id, tahap, peran, keputusan, catatan)
    values (p_peminjaman_id, p_user_id, 'persetujuan', 'admin_opd', 'diterima', 'Aset kecil: cukup disetujui Admin OPD');
  end if;
end;
$$;

revoke execute on function public.putuskan_pengajuan(int, text, text, uuid, int, text, text, text, text, boolean) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.putuskan_pengajuan(int, text, text, uuid, int, text, text, text, text, boolean) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.putuskan_pengajuan(int, text, text, uuid, int, text, text, text, text, boolean) to service_role';
  end if;
end $$;
