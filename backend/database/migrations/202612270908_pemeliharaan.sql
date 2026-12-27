-- ================= PEMELIHARAAN =================

create type pelaksana_pemeliharaan_enum as enum ('opd', 'peminjam');
create type status_pemeliharaan_enum as enum ('dijadwalkan', 'proses', 'selesai');

create table pemeliharaan (
    id              serial primary key,
    aset_id         int not null references aset(id) on delete cascade,
    pelanggaran_id  int references pelanggaran(id), -- terisi jika perbaikan oleh peminjam
    tanggal         date not null default current_date,
    deskripsi       text,
    pelaksana       pelaksana_pemeliharaan_enum not null default 'opd',
    status          status_pemeliharaan_enum not null default 'dijadwalkan'
);

create index idx_pemeliharaan_aset_id on pemeliharaan(aset_id);
create index idx_pemeliharaan_pelanggaran_id on pemeliharaan(pelanggaran_id);
