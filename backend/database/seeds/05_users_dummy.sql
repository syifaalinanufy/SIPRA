-- CATATAN: di lingkungan Supabase asli, id user ini HARUS sama dengan id akun di auth.users
-- (dibuat lewat Supabase Auth saat registrasi/dibuat Super Admin). Untuk seed lokal/testing,
-- kita pakai UUID tetap supaya gampang dirujuk di seed lain atau saat uji coba manual.

insert into users (id, role_id, opd_id, nama, nip, jabatan, email, no_hp, pejabat_struktural, nik_ttd, status) values
    ('00000000-0000-0000-0000-000000000001',
        (select id from roles where nama = 'super_admin'), null,
        'Admin Super Pekanbaru', null, 'Administrator Sistem', 'superadmin@pekanbaru.go.id', '081200000001',
        false, null, 'aktif'),
    ('00000000-0000-0000-0000-000000000002',
        (select id from roles where nama = 'admin_opd'), (select id from opd where kode = 'DISPORA'),
        'Budi Santoso', '198501012010011001', 'Pengurus Barang', 'admin.dispora@pekanbaru.go.id', '081200000002',
        false, null, 'aktif'),
    ('00000000-0000-0000-0000-000000000003',
        (select id from roles where nama = 'kepala_opd'), (select id from opd where kode = 'DISPORA'),
        'Hj. Siti Aminah', '197003051998032001', 'Kepala Dinas Pemuda dan Olahraga', 'kadis.dispora@pekanbaru.go.id', '081200000003',
        true, '1471030503700001', 'aktif'),
    ('00000000-0000-0000-0000-000000000004',
        (select id from roles where nama = 'pegawai'), (select id from opd where kode = 'DISPORA'),
        'Andi Pratama', '199202022015011002', 'Staf Umum', 'andi.dispora@pekanbaru.go.id', '081200000004',
        false, null, 'aktif'),
    ('00000000-0000-0000-0000-000000000005',
        (select id from roles where nama = 'masyarakat'), null,
        'Dewi Lestari', null, null, 'dewi.warga@gmail.com', '081200000005',
        false, null, 'aktif');
