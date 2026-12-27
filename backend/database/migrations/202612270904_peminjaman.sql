-- ================= PEMINJAMAN =================

create type jenis_peminjaman_enum as enum ('internal', 'antar_opd', 'publik');
create type status_peminjaman_enum as enum (
    'draf', 'menunggu_verifikasi', 'perlu_revisi', 'menunggu_persetujuan',
    'disetujui', 'dipinjam', 'menunggu_penyelesaian', 'selesai',
    'ditolak', 'batal', 'kedaluwarsa'
);

create table peminjaman (
    id                  serial primary key,
    nomor               varchar(40) not null unique,
    peminjam_id         uuid not null references users(id),
    opd_pemilik_id      int not null references opd(id),
    jenis_peminjaman    jenis_peminjaman_enum not null,
    diajukan_admin_opd  boolean not null default false, -- true: verifikasi dilewati, langsung ke Kepala OPD
    nama_kegiatan       varchar(150) not null,
    tujuan              text,
    jumlah_peserta      int,
    waktu_mulai         timestamptz not null,
    waktu_selesai       timestamptz not null,
    status              status_peminjaman_enum not null default 'draf',
    perlu_kepala_opd    boolean not null default true, -- true jika ada aset bukan aset kecil, atau diajukan Admin OPD
    created_at          timestamptz not null default now(),
    check (waktu_selesai > waktu_mulai)
);

create index idx_peminjaman_peminjam_id on peminjaman(peminjam_id);
create index idx_peminjaman_opd_pemilik_id on peminjaman(opd_pemilik_id);
create index idx_peminjaman_status on peminjaman(status);

-- ================= DETAIL_PEMINJAMAN =================

create table detail_peminjaman (
    id              serial primary key,
    peminjaman_id   int not null references peminjaman(id) on delete cascade,
    aset_id         int not null references aset(id),
    unique (peminjaman_id, aset_id)
);

create index idx_detail_peminjaman_peminjaman_id on detail_peminjaman(peminjaman_id);
create index idx_detail_peminjaman_aset_id on detail_peminjaman(aset_id);

-- ================= DOKUMEN_PEMINJAMAN =================

create table dokumen_peminjaman (
    id              serial primary key,
    peminjaman_id   int not null references peminjaman(id) on delete cascade,
    syarat_id       int not null references syarat_dokumen(id),
    file_path       text not null,
    uploaded_at     timestamptz not null default now()
);

create index idx_dokumen_peminjaman_peminjaman_id on dokumen_peminjaman(peminjaman_id);
