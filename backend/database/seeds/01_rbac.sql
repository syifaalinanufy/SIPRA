-- ================= ROLES =================

insert into roles (nama, label) values
    ('masyarakat', 'Masyarakat Umum'),
    ('pegawai', 'Pegawai OPD'),
    ('admin_opd', 'Admin OPD'),
    ('kepala_opd', 'Kepala OPD'),
    ('super_admin', 'Super Admin');

-- ================= PERMISSIONS =================
-- Daftar izin per modul. Tambah sesuai kebutuhan saat implementasi endpoint baru.

insert into permissions (nama, modul) values
    -- Modul 1: master data
    ('opd.kelola', 'master-data'),
    ('kategori.kelola', 'master-data'),
    ('jam_operasional.kelola', 'master-data'),
    -- Modul 1: aset dan ruangan
    ('aset.lihat', 'aset'),
    ('aset.tambah', 'aset'),
    ('aset.ubah', 'aset'),
    ('aset.hapus', 'aset'),
    ('aset.impor_excel', 'aset'),
    ('aset.atur_akses', 'aset'),
    ('aset.tetapkan_kecil', 'aset'),
    ('aset.blokir_jadwal', 'aset'),
    ('aset.catat_pemeliharaan', 'aset'),
    -- Modul 1: tanggung jawab barang
    ('penyelesaian.lapor', 'tanggung-jawab'),
    ('penyelesaian.verifikasi', 'tanggung-jawab'),
    ('penyelesaian.perpanjang', 'tanggung-jawab'),
    -- Modul 2: pengajuan dan persetujuan
    ('pengajuan.buat', 'pengajuan'),
    ('pengajuan.ubah', 'pengajuan'),
    ('pengajuan.batal', 'pengajuan'),
    ('pengajuan.verifikasi', 'pengajuan'),
    ('pengajuan.setujui', 'pengajuan'),
    ('delegasi.kelola', 'pengajuan'),
    -- Modul 2: serah terima dan sanksi
    ('serah_terima.proses', 'serah-terima'),
    ('pelanggaran.catat', 'sanksi'),
    ('pelanggaran.batalkan', 'sanksi'),
    ('sanksi.kelola_pengaturan', 'sanksi'),
    -- RBAC dan akun
    ('akun.kelola_internal', 'akun'),
    ('peran.kelola', 'akun'),
    -- Laporan
    ('laporan.lihat_opd', 'laporan'),
    ('laporan.lihat_semua', 'laporan'),
    ('audit_log.lihat', 'laporan');

-- ================= ROLE_PERMISSIONS =================

-- Super Admin: semua izin pengelolaan, KECUALI meminjam dan memutuskan pengajuan.
-- - Meminjam (UC-19, UC-25) hanya masyarakat, pegawai, dan Admin OPD. Petugas Super Admin yang
--   perlu meminjam memakai akun pegawai-nya sendiri (satu akun satu peran).
-- - Verifikasi (UC-23) oleh Admin OPD dan persetujuan (UC-24) oleh Kepala OPD atau pejabat
--   delegasi dari OPD pemilik aset. Super Admin hanya memantau pengajuan semua OPD.
insert into role_permissions (role_id, permission_id)
select (select id from roles where nama = 'super_admin'), id from permissions
where nama not in (
  'pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'penyelesaian.lapor',
  'pengajuan.verifikasi', 'pengajuan.setujui'
);

-- Admin OPD: kelola aset miliknya, verifikasi, setujui aset kecil, serah terima, pelanggaran, laporan OPD
insert into role_permissions (role_id, permission_id)
select (select id from roles where nama = 'admin_opd'), id from permissions
where nama in (
    'jam_operasional.kelola',
    'aset.lihat', 'aset.tambah', 'aset.ubah', 'aset.hapus', 'aset.impor_excel',
    'aset.atur_akses', 'aset.blokir_jadwal', 'aset.catat_pemeliharaan',
    'penyelesaian.verifikasi', 'penyelesaian.perpanjang',
    'pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'pengajuan.verifikasi', 'pengajuan.setujui',
    'serah_terima.proses', 'pelanggaran.catat', 'pelanggaran.batalkan',
    'akun.kelola_internal', 'laporan.lihat_opd'
);

-- Kepala OPD: setujui, delegasi, tetapkan aset kecil, lihat laporan OPD
insert into role_permissions (role_id, permission_id)
select (select id from roles where nama = 'kepala_opd'), id from permissions
where nama in (
    'aset.lihat', 'aset.tetapkan_kecil', 'pengajuan.setujui', 'delegasi.kelola', 'laporan.lihat_opd'
);

-- Pegawai OPD: ajukan, lapor penyelesaian (melihat aset cukup lewat katalog)
insert into role_permissions (role_id, permission_id)
select (select id from roles where nama = 'pegawai'), id from permissions
where nama in ('pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'penyelesaian.lapor');

-- Masyarakat: ajukan (setelah login), lapor penyelesaian (melihat aset publik lewat katalog)
insert into role_permissions (role_id, permission_id)
select (select id from roles where nama = 'masyarakat'), id from permissions
where nama in ('pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'penyelesaian.lapor');
