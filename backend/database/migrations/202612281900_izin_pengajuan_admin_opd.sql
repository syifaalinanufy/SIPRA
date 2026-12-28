-- Admin OPD boleh mengajukan peminjaman (pengajuan.buat), tapi di seed belum bisa
-- mengubah atau membatalkan pengajuannya sendiri. Disamakan dengan peminjam lain.
insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r, permissions p
where r.nama = 'admin_opd' and p.nama in ('pengajuan.ubah', 'pengajuan.batal')
on conflict do nothing;
