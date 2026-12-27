-- ================= DELEGASI =================

create type jenis_delegasi_enum as enum ('an', 'plh', 'plt');

create table delegasi (
    id              serial primary key,
    opd_id          int not null references opd(id),
    pemberi_id      uuid not null references users(id), -- Kepala OPD
    penerima_id     uuid not null references users(id), -- pejabat struktural
    dibuat_oleh     uuid not null references users(id),
    jenis           jenis_delegasi_enum not null,
    mulai           date not null,
    selesai         date not null,
    dasar_surat     varchar(100), -- nomor surat perintah
    file_surat_path text,
    aktif           boolean not null default true,
    check (selesai >= mulai)
);

create index idx_delegasi_opd_id on delegasi(opd_id);
create index idx_delegasi_penerima_id on delegasi(penerima_id);

-- ================= PERSETUJUAN =================

create type tahap_persetujuan_enum as enum ('verifikasi', 'persetujuan');
create type peran_persetujuan_enum as enum ('admin_opd', 'kepala_opd', 'delegasi');
create type keputusan_persetujuan_enum as enum ('diterima', 'revisi', 'ditolak');

create table persetujuan (
    id              serial primary key,
    peminjaman_id   int not null references peminjaman(id) on delete cascade,
    user_id         uuid not null references users(id),
    delegasi_id     int references delegasi(id), -- null jika bukan delegasi
    tahap           tahap_persetujuan_enum not null,
    peran           peran_persetujuan_enum not null,
    keputusan       keputusan_persetujuan_enum not null,
    catatan         text,
    waktu           timestamptz not null default now()
);

create index idx_persetujuan_peminjaman_id on persetujuan(peminjaman_id);

-- ================= SURAT_IZIN =================

create type metode_ttd_enum as enum ('qr', 'tte');
create type keterangan_jabatan_enum as enum ('langsung', 'an', 'plh', 'plt');

create table surat_izin (
    id                  serial primary key,
    peminjaman_id       int not null unique references peminjaman(id) on delete cascade,
    penandatangan_id    uuid not null references users(id),
    nomor_surat         varchar(60) not null unique,
    file_path           text not null,
    metode_ttd          metode_ttd_enum not null,
    keterangan_jabatan  keterangan_jabatan_enum not null default 'langsung',
    hash_dokumen        varchar(64) not null, -- SHA-256
    kode_verifikasi     varchar(40) not null unique,
    ditandatangani_at   timestamptz not null default now()
);
