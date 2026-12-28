-- Peminjam (masyarakat dan pegawai) cukup memakai katalog (GET /api/aset/katalog),
-- yang tidak butuh izin apa pun. Izin aset.lihat dipakai untuk endpoint pengelolaan aset
-- (daftar, detail lengkap, blokir jadwal), jadi hanya untuk pengelola: Admin OPD dan Super Admin.
delete from role_permissions
where role_id in (select id from roles where nama in ('masyarakat', 'pegawai'))
  and permission_id = (select id from permissions where nama = 'aset.lihat');
