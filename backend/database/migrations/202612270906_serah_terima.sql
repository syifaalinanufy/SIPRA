-- ================= SERAH_TERIMA =================

create type jenis_serah_terima_enum as enum ('checkout', 'checkin');
create type kondisi_serah_terima_enum as enum ('baik', 'rusak_ringan', 'rusak_berat', 'hilang');
create type level_bbm_enum as enum ('penuh', '3_4', '1_2', '1_4', 'kosong');

create table serah_terima (
    id                  serial primary key,
    detail_peminjaman_id int not null references detail_peminjaman(id) on delete cascade,
    petugas_id          uuid not null references users(id),
    jenis               jenis_serah_terima_enum not null,
    kondisi             kondisi_serah_terima_enum not null default 'baik',
    foto_path           text,
    catatan             text,
    terlambat           boolean not null default false,
    lama_terlambat_jam  int,
    odometer            int, -- khusus kendaraan
    level_bbm           level_bbm_enum, -- khusus kendaraan
    waktu               timestamptz not null default now()
);

create index idx_serah_terima_detail_peminjaman_id on serah_terima(detail_peminjaman_id);

-- ================= ULASAN =================

create table ulasan (
    id              serial primary key,
    peminjaman_id   int not null unique references peminjaman(id) on delete cascade,
    rating          int not null check (rating between 1 and 5),
    komentar        text
);
