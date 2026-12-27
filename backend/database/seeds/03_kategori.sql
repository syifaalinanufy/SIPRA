-- ================= KATEGORI UTAMA =================

insert into kategori (nama, jenis, tipe_detail, aktif) values
    ('Kendaraan', 'aset', 'kendaraan', true),
    ('Peralatan elektronik', 'aset', 'umum', true),
    ('Peralatan acara', 'aset', 'umum', true),
    ('Peralatan olahraga', 'aset', 'umum', true),
    ('Ruangan', 'ruangan', 'ruangan', true);

-- ================= SUBKATEGORI: KENDARAAN =================

insert into kategori (parent_id, nama, jenis, tipe_detail, aktif)
select id, sub, 'aset', 'kendaraan', true
from kategori, unnest(array[
    'Mobil penumpang', 'Minibus', 'Bus', 'Mobil bak/pikap', 'Sepeda motor', 'Ambulans'
]) as sub
where kategori.nama = 'Kendaraan' and kategori.parent_id is null;

-- ================= SUBKATEGORI: PERALATAN ELEKTRONIK =================

insert into kategori (parent_id, nama, jenis, tipe_detail, aktif)
select id, sub, 'aset', 'umum', true
from kategori, unnest(array[
    'Proyektor', 'Layar proyektor', 'Sound system', 'Mikrofon', 'Laptop', 'Kamera'
]) as sub
where kategori.nama = 'Peralatan elektronik' and kategori.parent_id is null;

-- ================= SUBKATEGORI: PERALATAN ACARA =================

insert into kategori (parent_id, nama, jenis, tipe_detail, aktif)
select id, sub, 'aset', 'umum', true
from kategori, unnest(array[
    'Tenda', 'Panggung', 'Kursi', 'Meja', 'Genset'
]) as sub
where kategori.nama = 'Peralatan acara' and kategori.parent_id is null;

-- ================= SUBKATEGORI: PERALATAN OLAHRAGA =================

insert into kategori (parent_id, nama, jenis, tipe_detail, aktif)
select id, sub, 'aset', 'umum', true
from kategori, unnest(array[
    'Bola dan perlengkapan', 'Matras', 'Papan skor'
]) as sub
where kategori.nama = 'Peralatan olahraga' and kategori.parent_id is null;

-- ================= SUBKATEGORI: RUANGAN =================

insert into kategori (parent_id, nama, jenis, tipe_detail, aktif)
select id, sub, 'ruangan', 'ruangan', true
from kategori, unnest(array[
    'Aula', 'Ruang rapat', 'Ruang kelas/pelatihan', 'Gedung olahraga', 'Lapangan terbuka'
]) as sub
where kategori.nama = 'Ruangan' and kategori.parent_id is null;

-- ================= SYARAT DOKUMEN DEFAULT =================
-- Berlaku untuk semua kategori aset (non-ruangan): surat permohonan + KTP wajib,
-- susunan acara opsional, untuk ketiga tingkat akses yang mensyaratkan dokumen.

insert into syarat_dokumen (kategori_id, nama_dokumen, berlaku_untuk, wajib)
select k.id, doc.nama, doc.berlaku::berlaku_untuk_enum, doc.wajib
from kategori k
cross join (values
    ('Surat permohonan kegiatan', 'internal', true),
    ('Surat permohonan kegiatan', 'antar_opd', true),
    ('Surat permohonan kegiatan', 'publik', true),
    ('KTP', 'internal', true),
    ('KTP', 'antar_opd', true),
    ('KTP', 'publik', true),
    ('Susunan acara', 'internal', false),
    ('Susunan acara', 'antar_opd', false),
    ('Susunan acara', 'publik', false)
) as doc(nama, berlaku, wajib)
where k.parent_id is not null and k.jenis = 'aset';

-- Ruangan: cukup surat permohonan kegiatan (wajib), sesuai keputusan desain
insert into syarat_dokumen (kategori_id, nama_dokumen, berlaku_untuk, wajib)
select k.id, 'Surat permohonan kegiatan', b::berlaku_untuk_enum, true
from kategori k
cross join unnest(array['internal', 'antar_opd', 'publik']) as b
where k.parent_id is not null and k.jenis = 'ruangan';

-- Kendaraan: tambahan syarat SIM sesuai golongan (bila tanpa sopir dinas)
insert into syarat_dokumen (kategori_id, nama_dokumen, berlaku_untuk, wajib)
select k.id, 'SIM sesuai golongan (bila tanpa sopir dinas)', b::berlaku_untuk_enum, false
from kategori k
cross join unnest(array['internal', 'antar_opd', 'publik']) as b
where k.parent_id is not null
  and k.parent_id in (select id from kategori where nama = 'Kendaraan' and parent_id is null);
