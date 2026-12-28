-- Kepala OPD perlu melihat aset OPD-nya (UC-36: menetapkan aset kecil), tanpa izin mengubah.
-- Batas data per OPD tetap dijaga di service (getAsetMilikUser / scopeOpd).
insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r, permissions p
where r.nama = 'kepala_opd' and p.nama = 'aset.lihat'
on conflict do nothing;
