-- =====================================================================
-- Nomor surat izin peminjaman: SIPRA/<KODE OPD>/<urut 5 digit>/<bulan romawi>/<tahun>, WIB.
-- Urutan memakai sequence supaya tidak ada nomor ganda walaupun dua surat dibuat bersamaan.
-- =====================================================================

create sequence if not exists surat_izin_nomor_seq;

create or replace function public.nomor_surat_berikutnya(p_kode_opd text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sekarang timestamp := now() at time zone 'Asia/Jakarta';
  v_romawi   text[] := array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
begin
  return format('SIPRA/%s/%s/%s/%s',
    upper(coalesce(nullif(trim(p_kode_opd), ''), 'OPD')),
    lpad(nextval('surat_izin_nomor_seq')::text, 5, '0'),
    v_romawi[extract(month from v_sekarang)::int],
    extract(year from v_sekarang)::int);
end;
$$;

revoke execute on function public.nomor_surat_berikutnya(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.nomor_surat_berikutnya(text) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nomor_surat_berikutnya(text) to service_role';
    execute 'grant usage on sequence public.surat_izin_nomor_seq to service_role';
  end if;
end $$;
