-- =====================================================================
-- Sanksi otomatis (aturan bisnis #8 dan #9). Semua angka dibaca dari pengaturan_sanksi.
--
-- 1. Trigger sanksi_akumulasi: setiap pelanggaran baru, hitung jumlah PENGAJUAN yang punya
--    pelanggaran (tidak dibatalkan) dalam periode_bulan terakhir:
--      ke-1 = teguran (tanpa blokir), ke-2 = blokir durasi_blokir_pertama_hari (30),
--      ke-3 dan seterusnya = blokir durasi_blokir_lanjutan_hari (90).
--    Satu pengajuan dengan beberapa pelanggaran (mis. terlambat dan rusak) dihitung SATU kali.
--    Blokir baru disambung setelah blokir yang sedang berjalan.
-- 2. proses_sanksi_harian(): dijalankan cron setiap hari.
--    - kewajiban barang yang melewati tenggat -> lewat_tenggat + blokir 90 hari (disambung, bukan pelanggaran baru)
--    - blokir yang waktunya habis -> selesai (tidak ada buka blokir manual)
--    - pengajuan yang tidak sempat diputuskan/direvisi sebelum waktu mulai, atau revisi yang
--      tidak dikirim ulang dalam p_batas_revisi_hari -> kedaluwarsa (jadwal dilepas)
-- 3. batalkan_pelanggaran(): pembatalan pelanggaran salah catat beserta blokirnya.
-- =====================================================================

-- Mulai blokir baru: setelah blokir aktif terakhir milik user, atau sekarang.
create or replace function public.mulai_blokir_berikutnya(p_user_id uuid)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select greatest(now(), coalesce(max(selesai), now()))
  from blokir_akun
  where user_id = p_user_id and status = 'aktif' and selesai > now();
$$;

-- ================= 1. AKUMULASI PELANGGARAN =================

create or replace function public.trg_sanksi_akumulasi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  c        pengaturan_sanksi%rowtype;
  v_jumlah int;
  v_durasi int;
  v_mulai  timestamptz;
begin
  if new.dibatalkan then
    return new;
  end if;

  select * into c from pengaturan_sanksi order by id limit 1;
  if not found then
    return new;
  end if;

  -- Satu pengajuan hanya memicu satu blokir akumulasi.
  if exists (
    select 1 from blokir_akun b
    join pelanggaran p on p.id = b.pelanggaran_id
    where b.sebab = 'akumulasi_pelanggaran' and b.status <> 'dibatalkan'
      and p.peminjaman_id = new.peminjaman_id
  ) then
    return new;
  end if;

  select count(distinct peminjaman_id) into v_jumlah
  from pelanggaran
  where user_id = new.user_id
    and not dibatalkan
    and created_at >= now() - make_interval(months => c.periode_bulan);

  if v_jumlah < c.ambang_blokir then
    return new; -- teguran: cukup tercatat
  end if;

  v_durasi := case when v_jumlah = c.ambang_blokir then c.durasi_blokir_pertama_hari else c.durasi_blokir_lanjutan_hari end;
  v_mulai := mulai_blokir_berikutnya(new.user_id);

  insert into blokir_akun (user_id, pelanggaran_id, sebab, mulai, selesai, durasi_hari)
  values (new.user_id, new.id, 'akumulasi_pelanggaran', v_mulai, v_mulai + make_interval(days => v_durasi), v_durasi);

  insert into notifikasi (user_id, judul, pesan)
  values (new.user_id, 'Akun diblokir sementara', format(
    'Kamu punya pelanggaran di %s peminjaman dalam %s bulan terakhir, jadi akunmu diblokir %s hari sampai %s WIB. Selama diblokir kamu tidak bisa mengajukan peminjaman.',
    v_jumlah, c.periode_bulan, v_durasi,
    to_char((v_mulai + make_interval(days => v_durasi)) at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI')));

  return new;
end;
$$;

drop trigger if exists sanksi_akumulasi on pelanggaran;
create trigger sanksi_akumulasi
after insert on pelanggaran
for each row execute function public.trg_sanksi_akumulasi();

-- ================= 2. PROSES HARIAN =================

create or replace function public.proses_sanksi_harian(p_batas_revisi_hari int default 3)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c                pengaturan_sanksi%rowtype;
  r                record;
  v_hari_ini       date := (now() at time zone 'Asia/Jakarta')::date;
  v_mulai          timestamptz;
  v_lewat_tenggat  int := 0;
  v_blokir_baru    int := 0;
  v_blokir_selesai int := 0;
  v_kedaluwarsa    int := 0;
begin
  select * into c from pengaturan_sanksi order by id limit 1;
  if not found then
    raise exception 'PENGATURAN_SANKSI_KOSONG';
  end if;

  -- a. Kewajiban yang melewati tenggat (tenggat berlaku sampai akhir hari, WIB).
  --    Yang sudah melapor (sudah_lapor) tidak diubah: keterlambatan verifikasi bukan salah peminjam.
  update pelanggaran
  set status_penyelesaian = 'lewat_tenggat'
  where status_penyelesaian = 'menunggu_penyelesaian'
    and not dibatalkan
    and coalesce(perpanjangan_hingga, tenggat) < v_hari_ini;
  get diagnostics v_lewat_tenggat = row_count;

  -- b. Blokir untuk setiap kewajiban lewat tenggat yang belum diberi blokir
  --    (termasuk yang diubah ke lewat_tenggat oleh modul lain).
  for r in
    select p.id, p.user_id
    from pelanggaran p
    where p.status_penyelesaian = 'lewat_tenggat'
      and not p.dibatalkan
      and not exists (
        select 1 from blokir_akun b
        where b.pelanggaran_id = p.id and b.sebab = 'lewat_tenggat' and b.status <> 'dibatalkan'
      )
    order by p.id
  loop
    v_mulai := mulai_blokir_berikutnya(r.user_id);
    insert into blokir_akun (user_id, pelanggaran_id, sebab, mulai, selesai, durasi_hari)
    values (r.user_id, r.id, 'lewat_tenggat', v_mulai,
            v_mulai + make_interval(days => c.durasi_blokir_lewat_tenggat_hari), c.durasi_blokir_lewat_tenggat_hari);
    insert into notifikasi (user_id, judul, pesan)
    values (r.user_id, 'Tenggat tanggung jawab barang terlewat', format(
      'Batas waktu perbaikan/penggantian barang sudah lewat. Akunmu diblokir tambahan %s hari sampai %s WIB. Admin OPD akan menindaklanjuti di luar sistem.',
      c.durasi_blokir_lewat_tenggat_hari,
      to_char((v_mulai + make_interval(days => c.durasi_blokir_lewat_tenggat_hari)) at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI')));
    v_blokir_baru := v_blokir_baru + 1;
  end loop;

  -- c. Blokir berakhir otomatis.
  update blokir_akun set status = 'selesai' where status = 'aktif' and selesai <= now();
  get diagnostics v_blokir_selesai = row_count;

  -- d. Pengajuan kedaluwarsa (jadwal dilepas).
  with kedaluwarsa as (
    update peminjaman pm
    set status = 'kedaluwarsa'
    where (
        pm.status in ('draf', 'menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan')
        and pm.waktu_mulai <= now()
      ) or (
        pm.status = 'perlu_revisi'
        and (select max(ps.waktu) from persetujuan ps where ps.peminjaman_id = pm.id and ps.keputusan = 'revisi')
            < now() - make_interval(days => p_batas_revisi_hari)
      )
    returning pm.id, pm.peminjam_id, pm.nomor, pm.nama_kegiatan
  )
  insert into notifikasi (user_id, judul, pesan)
  select peminjam_id, format('Pengajuan %s kedaluwarsa', nomor),
         format('Pengajuan "%s" kedaluwarsa karena tidak selesai diproses atau direvisi tepat waktu. Jadwal aset sudah dilepas.', nama_kegiatan)
  from kedaluwarsa;
  get diagnostics v_kedaluwarsa = row_count;

  return jsonb_build_object(
    'lewat_tenggat', v_lewat_tenggat,
    'blokir_lewat_tenggat', v_blokir_baru,
    'blokir_selesai', v_blokir_selesai,
    'pengajuan_kedaluwarsa', v_kedaluwarsa
  );
end;
$$;

-- ================= 3. PEMBATALAN PELANGGARAN =================

create or replace function public.batalkan_pelanggaran(p_pelanggaran_id int, p_user_id uuid, p_alasan text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p            pelanggaran%rowtype;
  v_pengganti    int;
  v_blokir_batal int := 0;
  v_akumulasi_batal int := 0;
begin
  select * into v_p from pelanggaran where id = p_pelanggaran_id for update;
  if not found then
    raise exception 'PELANGGARAN_TIDAK_ADA';
  end if;
  if v_p.dibatalkan then
    raise exception 'SUDAH_DIBATALKAN';
  end if;

  update pelanggaran
  set dibatalkan = true, dibatalkan_oleh = p_user_id, alasan_batal = p_alasan
  where id = p_pelanggaran_id;

  -- Blokir karena lewat tenggat milik pelanggaran ini ikut batal.
  update blokir_akun set status = 'dibatalkan'
  where pelanggaran_id = p_pelanggaran_id and sebab = 'lewat_tenggat' and status = 'aktif';
  get diagnostics v_blokir_batal = row_count;

  -- Blokir akumulasi yang dipicu pelanggaran ini: bila pengajuan yang sama masih punya pelanggaran lain
  -- yang sah, pengajuan itu tetap terhitung, jadi blokir dipindah ke pelanggaran tersebut. Bila tidak, batal.
  select id into v_pengganti from pelanggaran
  where peminjaman_id = v_p.peminjaman_id and id <> v_p.id and not dibatalkan
  order by id limit 1;

  if v_pengganti is not null then
    update blokir_akun set pelanggaran_id = v_pengganti
    where pelanggaran_id = p_pelanggaran_id and sebab = 'akumulasi_pelanggaran' and status = 'aktif';
  else
    update blokir_akun set status = 'dibatalkan'
    where pelanggaran_id = p_pelanggaran_id and sebab = 'akumulasi_pelanggaran' and status = 'aktif';
    get diagnostics v_akumulasi_batal = row_count;
    v_blokir_batal := v_blokir_batal + v_akumulasi_batal;
  end if;

  -- Pengajuan yang tertahan karena kewajiban ini menjadi selesai bila tidak ada kewajiban lain.
  update peminjaman set status = 'selesai'
  where id = v_p.peminjaman_id
    and status = 'menunggu_penyelesaian'
    and not exists (
      select 1 from pelanggaran
      where peminjaman_id = v_p.peminjaman_id and not dibatalkan
        and status_penyelesaian in ('menunggu_penyelesaian', 'sudah_lapor', 'lewat_tenggat')
    );

  insert into notifikasi (user_id, judul, pesan)
  values (v_p.user_id, 'Pelanggaran dibatalkan', format('Pelanggaran %s dibatalkan karena salah catat. Alasan: %s', v_p.jenis, p_alasan));

  return jsonb_build_object('pelanggaran_id', v_p.id, 'blokir_dibatalkan', v_blokir_batal);
end;
$$;

-- Hanya backend (service_role) yang boleh memanggil.
revoke execute on function public.proses_sanksi_harian(int) from public;
revoke execute on function public.batalkan_pelanggaran(int, uuid, text) from public;
revoke execute on function public.mulai_blokir_berikutnya(uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.proses_sanksi_harian(int) from anon, authenticated';
    execute 'revoke execute on function public.batalkan_pelanggaran(int, uuid, text) from anon, authenticated';
    execute 'revoke execute on function public.mulai_blokir_berikutnya(uuid) from anon, authenticated';
    execute 'revoke execute on function public.trg_sanksi_akumulasi() from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.proses_sanksi_harian(int) to service_role';
    execute 'grant execute on function public.batalkan_pelanggaran(int, uuid, text) to service_role';
  end if;
end $$;
