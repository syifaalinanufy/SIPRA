-- Super Admin tidak memverifikasi (UC-23, tugas Admin OPD) atau menyetujui (UC-24, tugas Kepala OPD
-- atau pejabat delegasi) pengajuan. Keputusan dan surat izin selalu dari OPD pemilik aset.
-- Super Admin tetap bisa melihat pengajuan semua OPD untuk pemantauan (GET /api/pengajuan-masuk).
delete from role_permissions
where role_id = (select id from roles where nama = 'super_admin')
  and permission_id in (
    select id from permissions where nama in ('pengajuan.verifikasi', 'pengajuan.setujui')
  );
