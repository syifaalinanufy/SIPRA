-- ================= ASET =================

create type kondisi_aset_enum as enum ('baik', 'rusak_ringan', 'rusak_berat');
create type status_aset_enum as enum ('tersedia', 'dipinjam', 'perbaikan', 'nonaktif');
create type tingkat_akses_enum as enum ('tidak_dipinjam', 'internal', 'antar_opd', 'publik');

create table aset (
    id                  serial primary key,
    opd_id              int not null references opd(id),
    kategori_id         int not null references kategori(id),
    kode_aset           varchar(20) not null unique, -- dibuat sistem: AST-0001 / RNG-0001
    kode_inventaris     varchar(50), -- kode BMD, boleh kosong untuk ruangan
    nama                varchar(150) not null,
    jenis               jenis_kategori_enum not null, -- aset|ruangan
    deskripsi           text,
    lokasi              varchar(150),
    kondisi             kondisi_aset_enum not null default 'baik',
    status              status_aset_enum not null default 'tersedia',
    tingkat_akses       tingkat_akses_enum not null default 'tidak_dipinjam',
    semua_opd           boolean not null default true, -- false = pakai AKSES_OPD (whitelist)
    cukup_admin         boolean not null default false, -- aset kecil, ditetapkan Kepala OPD
    durasi_maks_jam     int,
    created_at          timestamptz not null default now()
);

create index idx_aset_opd_id on aset(opd_id);
create index idx_aset_kategori_id on aset(kategori_id);
create index idx_aset_tingkat_akses on aset(tingkat_akses);
create index idx_aset_status on aset(status);

-- sekarang syarat_dokumen.aset_id bisa diberi FK karena tabel aset sudah ada
alter table syarat_dokumen
    add constraint fk_syarat_dokumen_aset foreign key (aset_id) references aset(id) on delete cascade;

create index idx_syarat_dokumen_aset_id on syarat_dokumen(aset_id);

-- ================= RUANGAN_DETAIL =================

create table ruangan_detail (
    aset_id         int primary key references aset(id) on delete cascade, -- khusus jenis ruangan
    gedung          varchar(100),
    lantai          varchar(20),
    kapasitas_orang int,
    luas_m2         numeric(8,2),
    fasilitas       text -- AC, proyektor, sound, dll.
);

-- ================= KENDARAAN_DETAIL =================

create type bahan_bakar_enum as enum ('bensin', 'solar', 'listrik');

create table kendaraan_detail (
    aset_id             int primary key references aset(id) on delete cascade, -- khusus kategori kendaraan
    nomor_polisi        varchar(20) not null unique,
    merek               varchar(50),
    model               varchar(50),
    tahun               int,
    kapasitas_penumpang int,
    bahan_bakar         bahan_bakar_enum,
    wajib_sopir_dinas   boolean not null default false,
    odometer_terakhir   int
);

-- ================= ASET_FOTO =================

create table aset_foto (
    id      serial primary key,
    aset_id int not null references aset(id) on delete cascade,
    path    text not null
);

create index idx_aset_foto_aset_id on aset_foto(aset_id);

-- ================= AKSES_OPD (whitelist antar OPD) =================

create table akses_opd (
    aset_id int not null references aset(id) on delete cascade,
    opd_id  int not null references opd(id) on delete cascade,
    primary key (aset_id, opd_id)
);

-- ================= BLOKIR_JADWAL =================

create table blokir_jadwal (
    id          serial primary key,
    aset_id     int not null references aset(id) on delete cascade,
    dibuat_oleh uuid not null references users(id),
    mulai       timestamptz not null,
    selesai     timestamptz not null,
    alasan      varchar(255),
    check (selesai > mulai)
);

create index idx_blokir_jadwal_aset_id on blokir_jadwal(aset_id);
create index idx_blokir_jadwal_rentang on blokir_jadwal(aset_id, mulai, selesai);
