-- Super Admin tidak meminjam aset (use case UC-19 dan UC-25: peminjam hanya masyarakat,
-- pegawai, dan Admin OPD). Sebelumnya seed memberi Super Admin semua izin, termasuk izin meminjam.
-- Petugas Super Admin yang perlu meminjam memakai akun pegawai-nya sendiri.
delete from role_permissions
where role_id = (select id from roles where nama = 'super_admin')
  and permission_id in (
    select id from permissions
    where nama in ('pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'penyelesaian.lapor')
  );
