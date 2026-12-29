-- =====================================================================
-- Serah terima aset (UC-27 checkout, UC-28 checkin).
--
-- Satu kali serah terima mengubah beberapa tabel sekaligus: serah_terima, pelanggaran (bila ada),
-- aset (status dan kondisi), kendaraan_detail (odometer), dan status peminjaman.
-- Semuanya dalam satu transaksi supaya tidak ada data setengah jadi.
--
-- Keputusan bisnis (kondisi apa yang jadi pelanggaran, tenggat, status aset) dihitung di Express.
-- Fungsi ini menjaga urutan dan keunikan:
-- - checkout hanya untuk pengajuan disetujui/dipinjam, checkin hanya setelah SEMUA aset di-checkout
-- - satu aset hanya sekali checkout dan sekali checkin per pengajuan (constraint uq_serah_terima_jenis)
-- - pelanggaran "terlambat" hanya dicatat sekali per pengajuan
-- - setelah aset terakhir di-checkin: selesai, atau menunggu_penyelesaian bila ada kewajiban barang
-- =====================================================================

create or replace function public.simpan_serah_terima(
  p_detail_id          int,
  p_petugas_id         uuid,
  p_jenis              text,
  p_kondisi            text,
  p_foto_path          text,
  p_catatan            text,
  p_terlambat          boolean,
  p_lama_terlambat_jam int,
  p_odometer           int,
  p_level_bbm          text,
  p_aset_status        text,
  p_aset_kondisi       text,
  p_pelanggaran        jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pid      int;
  v_aset_id  int;
  v_status   text;
  v_st_id    int;
  v_total    int;
  v_checkout int;
  v_checkin  int;
begin
  select peminjaman_id, aset_id into v_pid, v_aset_id from detail_peminjaman where id = p_detail_id;
  if not found then
    raise exception 'DETAIL_TIDAK_ADA';
  end if;

  -- Kunci pengajuan: serah terima aset lain di pengajuan yang sama menunggu di sini.
  select status::text into v_status from peminjaman where id = v_pid for update;

  if p_jenis = 'checkout' and v_status not in ('disetujui', 'dipinjam') then
    raise exception 'STATUS_TIDAK_SESUAI';
  end if;
  if p_jenis = 'checkin' then
    if v_status <> 'dipinjam' then
      raise exception 'STATUS_TIDAK_SESUAI';
    end if;
    if exists (
      select 1 from detail_peminjaman d
      where d.peminjaman_id = v_pid
        and not exists (select 1 from serah_terima s where s.detail_peminjaman_id = d.id and s.jenis = 'checkout')
    ) then
      raise exception 'BELUM_SEMUA_CHECKOUT';
    end if;
  end if;

  begin
    insert into serah_terima (detail_peminjaman_id, petugas_id, jenis, kondisi, foto_path, catatan,
                              terlambat, lama_terlambat_jam, odometer, level_bbm)
    values (p_detail_id, p_petugas_id, p_jenis::jenis_serah_terima_enum, p_kondisi::kondisi_serah_terima_enum,
            p_foto_path, p_catatan, coalesce(p_terlambat, false), p_lama_terlambat_jam, p_odometer,
            p_level_bbm::level_bbm_enum)
    returning id into v_st_id;
  exception when unique_violation then
    raise exception 'SUDAH_DICATAT';
  end;

  insert into pelanggaran (peminjaman_id, detail_peminjaman_id, user_id, opd_peminjam_id, dicatat_oleh, jenis,
                           keterangan, lama_terlambat_jam, nomor_berita_acara, bentuk_penyelesaian,
                           spesifikasi_pengganti, tenggat, status_penyelesaian)
  select v_pid,
         case when x.jenis = 'terlambat' then null else p_detail_id end,
         x.user_id, x.opd_peminjam_id, p_petugas_id, x.jenis::jenis_pelanggaran_enum,
         x.keterangan, x.lama_terlambat_jam, x.nomor_berita_acara,
         coalesce(x.bentuk_penyelesaian, 'tidak_ada')::bentuk_penyelesaian_enum,
         x.spesifikasi_pengganti, x.tenggat,
         coalesce(x.status_penyelesaian, 'tidak_perlu')::status_penyelesaian_enum
  from jsonb_to_recordset(coalesce(p_pelanggaran, '[]'::jsonb)) as x(
    jenis text, user_id uuid, opd_peminjam_id int, keterangan text, lama_terlambat_jam int,
    nomor_berita_acara text, bentuk_penyelesaian text, spesifikasi_pengganti text, tenggat date,
    status_penyelesaian text
  )
  where not (
    x.jenis = 'terlambat'
    and exists (select 1 from pelanggaran p where p.peminjaman_id = v_pid and p.jenis = 'terlambat' and not p.dibatalkan)
  );

  update aset
  set status  = coalesce(p_aset_status::status_aset_enum, status),
      kondisi = coalesce(p_aset_kondisi::kondisi_aset_enum, kondisi)
  where id = v_aset_id;

  if p_odometer is not null then
    update kendaraan_detail set odometer_terakhir = p_odometer where aset_id = v_aset_id;
  end if;

  -- Status pengajuan setelah serah terima ini
  if p_jenis = 'checkout' and v_status = 'disetujui' then
    update peminjaman set status = 'dipinjam' where id = v_pid;
  elsif p_jenis = 'checkin' then
    select count(*),
           count(*) filter (where exists (select 1 from serah_terima s where s.detail_peminjaman_id = d.id and s.jenis = 'checkout')),
           count(*) filter (where exists (select 1 from serah_terima s where s.detail_peminjaman_id = d.id and s.jenis = 'checkin'))
    into v_total, v_checkout, v_checkin
    from detail_peminjaman d where d.peminjaman_id = v_pid;

    if v_checkin = v_total then
      update peminjaman
      set status = case
        when exists (
          select 1 from pelanggaran p
          where p.peminjaman_id = v_pid and not p.dibatalkan
            and p.status_penyelesaian in ('menunggu_penyelesaian', 'sudah_lapor', 'lewat_tenggat')
        ) then 'menunggu_penyelesaian'::status_peminjaman_enum
        else 'selesai'::status_peminjaman_enum
      end
      where id = v_pid;
    end if;
  end if;

  return jsonb_build_object(
    'serah_terima_id', v_st_id,
    'status_peminjaman', (select status from peminjaman where id = v_pid)
  );
end;
$$;

revoke execute on function public.simpan_serah_terima(int, uuid, text, text, text, text, boolean, int, int, text, text, text, jsonb) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.simpan_serah_terima(int, uuid, text, text, text, text, boolean, int, int, text, text, text, jsonb) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.simpan_serah_terima(int, uuid, text, text, text, text, boolean, int, int, text, text, text, jsonb) to service_role';
  end if;
end $$;
