-- ================= KATEGORI =================

create type jenis_kategori_enum as enum ('aset', 'ruangan');
create type tipe_detail_enum as enum ('umum', 'ruangan', 'kendaraan');

create table kategori (
    id          serial primary key,
    parent_id   int references kategori(id), -- null untuk kategori utama
    nama        varchar(100) not null, -- mis. Kendaraan > Mobil
    jenis       jenis_kategori_enum not null,
    tipe_detail tipe_detail_enum not null,
    aktif       boolean not null default true,
    unique (parent_id, nama)
);

create index idx_kategori_parent_id on kategori(parent_id);

-- ================= SYARAT_DOKUMEN =================
-- syarat default per kategori (aset_id null) atau khusus satu aset (diisi belakangan di migration aset)

create type berlaku_untuk_enum as enum ('internal', 'antar_opd', 'publik');

create table syarat_dokumen (
    id              serial primary key,
    kategori_id     int references kategori(id) on delete cascade, -- syarat default per kategori
    aset_id         int, -- null jika berlaku per kategori; FK ditambahkan di migration aset
    nama_dokumen    varchar(100) not null, -- mis. surat permohonan, KTP, susunan acara
    berlaku_untuk   berlaku_untuk_enum not null,
    wajib           boolean not null default true -- false = opsional, mis. susunan acara
);

create index idx_syarat_dokumen_kategori_id on syarat_dokumen(kategori_id);
