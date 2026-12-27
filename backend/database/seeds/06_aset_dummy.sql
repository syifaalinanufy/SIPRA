-- Aset ruangan: Aula, tingkat akses publik, aset kecil = true
insert into aset (opd_id, kategori_id, kode_aset, kode_inventaris, nama, jenis, deskripsi, lokasi,
                   kondisi, status, tingkat_akses, semua_opd, cukup_admin, durasi_maks_jam)
values (
    (select id from opd where kode = 'DISPORA'),
    (select id from kategori where nama = 'Aula' and parent_id is not null),
    'RNG-0001', null, 'Aula Serbaguna Dispora', 'ruangan',
    'Aula utama untuk kegiatan seremonial dan pelatihan', 'Gedung Dispora Lt. 1',
    'baik', 'tersedia', 'publik', true, true, 8
);

insert into ruangan_detail (aset_id, gedung, lantai, kapasitas_orang, luas_m2, fasilitas)
select id, 'Gedung Dispora', '1', 200, 350.5, 'AC, proyektor, sound system, panggung'
from aset where kode_aset = 'RNG-0001';

-- Aset kendaraan: mobil operasional, tingkat akses antar OPD (semua OPD)
insert into aset (opd_id, kategori_id, kode_aset, kode_inventaris, nama, jenis, deskripsi, lokasi,
                   kondisi, status, tingkat_akses, semua_opd, cukup_admin, durasi_maks_jam)
values (
    (select id from opd where kode = 'DISPORA'),
    (select id from kategori where nama = 'Mobil penumpang' and parent_id is not null),
    'AST-0001', 'BMD-3.02.01.001', 'Toyota Avanza Operasional', 'aset',
    'Mobil operasional untuk kegiatan dinas', 'Pool Kendaraan Dispora',
    'baik', 'tersedia', 'antar_opd', true, false, 24
);

insert into kendaraan_detail (aset_id, nomor_polisi, merek, model, tahun, kapasitas_penumpang,
                               bahan_bakar, wajib_sopir_dinas, odometer_terakhir)
select id, 'BM 1234 RAF', 'Toyota', 'Avanza', 2021, 7, 'bensin', true, 45200
from aset where kode_aset = 'AST-0001';

-- Aset elektronik: laptop, tingkat akses internal OPD saja
insert into aset (opd_id, kategori_id, kode_aset, kode_inventaris, nama, jenis, deskripsi, lokasi,
                   kondisi, status, tingkat_akses, semua_opd, cukup_admin, durasi_maks_jam)
values (
    (select id from opd where kode = 'DISPORA'),
    (select id from kategori where nama = 'Laptop' and parent_id is not null),
    'AST-0002', 'BMD-3.07.02.015', 'Laptop Dell Latitude', 'aset',
    'Laptop untuk keperluan presentasi dan kerja lapangan', 'Ruang IT Dispora',
    'baik', 'tersedia', 'internal', true, true, 24
);

-- Aset dengan whitelist OPD tertentu: proyektor, antar OPD tapi dibatasi
insert into aset (opd_id, kategori_id, kode_aset, kode_inventaris, nama, jenis, deskripsi, lokasi,
                   kondisi, status, tingkat_akses, semua_opd, cukup_admin, durasi_maks_jam)
values (
    (select id from opd where kode = 'DISPORA'),
    (select id from kategori where nama = 'Proyektor' and parent_id is not null),
    'AST-0003', 'BMD-3.07.02.020', 'Proyektor Epson', 'aset',
    'Proyektor portable untuk kegiatan antar OPD terbatas', 'Ruang IT Dispora',
    'baik', 'tersedia', 'antar_opd', false, true, 8
);

insert into akses_opd (aset_id, opd_id)
select (select id from aset where kode_aset = 'AST-0003'), id
from opd where kode in ('DISKOMINFO', 'SETDAKO');

-- Aset tidak dapat dipinjam: kendaraan dinas pejabat
insert into aset (opd_id, kategori_id, kode_aset, kode_inventaris, nama, jenis, deskripsi, lokasi,
                   kondisi, status, tingkat_akses, semua_opd, cukup_admin, durasi_maks_jam)
values (
    (select id from opd where kode = 'DISPORA'),
    (select id from kategori where nama = 'Mobil penumpang' and parent_id is not null),
    'AST-0004', 'BMD-3.02.01.002', 'Toyota Camry Kepala Dinas', 'aset',
    'Kendaraan dinas jabatan, tidak untuk dipinjamkan', 'Pool Kendaraan Dispora',
    'baik', 'tersedia', 'tidak_dipinjam', true, false, null
);

insert into kendaraan_detail (aset_id, nomor_polisi, merek, model, tahun, kapasitas_penumpang,
                               bahan_bakar, wajib_sopir_dinas, odometer_terakhir)
select id, 'BM 1 A', 'Toyota', 'Camry', 2022, 5, 'bensin', true, 12500
from aset where kode_aset = 'AST-0004';
