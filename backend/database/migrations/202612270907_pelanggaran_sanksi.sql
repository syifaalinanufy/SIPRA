-- ================= PELANGGARAN =================

create type jenis_pelanggaran_enum as enum ('terlambat', 'rusak_ringan', 'rusak_berat', 'hilang');
create type bentuk_penyelesaian_enum as enum ('tidak_ada', 'perbaikan', 'penggantian');
create type status_penyelesaian_enum as enum (
    'tidak_perlu', 'menunggu_penyelesaian', 'sudah_lapor', 'selesai', 'lewat_tenggat', 'dialihkan'
);

create table pelanggaran (
    id                      serial primary key,
    peminjaman_id           int not null references peminjaman(id),
    detail_peminjaman_id    int references detail_peminjaman(id), -- aset yang rusak/hilang
    user_id                 uuid not null references users(id), -- peminjam yang melanggar
    opd_peminjam_id         int references opd(id), -- null untuk masyarakat
    dicatat_oleh            uuid not null references users(id),
    jenis                   jenis_pelanggaran_enum not null,
    keterangan              text,
    lama_terlambat_jam      int,
    nomor_berita_acara      varchar(60), -- khusus rusak berat/hilang
    bentuk_penyelesaian     bentuk_penyelesaian_enum not null default 'tidak_ada',
    spesifikasi_pengganti   text, -- khusus penggantian
    tenggat                 date, -- tanggal BA + 20 hari
    perpanjangan_hingga     date, -- maks. 1x perpanjangan
    alasan_perpanjangan     text,
    status_penyelesaian     status_penyelesaian_enum not null default 'tidak_perlu',
    dasar_pengalihan        varchar(100), -- nomor surat tindak lanjut, mis. TGR
    dibatalkan              boolean not null default false,
    dibatalkan_oleh         uuid references users(id),
    alasan_batal            text,
    created_at              timestamptz not null default now()
);

create index idx_pelanggaran_peminjaman_id on pelanggaran(peminjaman_id);
create index idx_pelanggaran_user_id on pelanggaran(user_id);
create index idx_pelanggaran_opd_peminjam_id on pelanggaran(opd_peminjam_id);
create index idx_pelanggaran_status_penyelesaian on pelanggaran(status_penyelesaian);

-- ================= LAPORAN_PENYELESAIAN =================

create type status_laporan_enum as enum ('menunggu_verifikasi', 'diterima', 'ditolak');

create table laporan_penyelesaian (
    id                  serial primary key,
    pelanggaran_id      int not null references pelanggaran(id) on delete cascade,
    keterangan          text, -- tempat servis atau merek/tipe/nomor seri pengganti
    bukti_path          text, -- nota, foto sebelum/sesudah, garansi
    status              status_laporan_enum not null default 'menunggu_verifikasi',
    diverifikasi_oleh   uuid references users(id),
    catatan_verifikasi  text,
    dilaporkan_at       timestamptz not null default now(),
    diverifikasi_at     timestamptz
);

create index idx_laporan_penyelesaian_pelanggaran_id on laporan_penyelesaian(pelanggaran_id);

-- ================= BLOKIR_AKUN =================

create type sebab_blokir_enum as enum ('akumulasi_pelanggaran', 'lewat_tenggat');
create type status_blokir_enum as enum ('aktif', 'selesai', 'dibatalkan');

create table blokir_akun (
    id              serial primary key,
    user_id         uuid not null references users(id),
    pelanggaran_id  int references pelanggaran(id), -- pemicu blokir
    sebab           sebab_blokir_enum not null,
    mulai           timestamptz not null default now(),
    selesai         timestamptz not null,
    durasi_hari     int not null,
    status          status_blokir_enum not null default 'aktif',
    created_at      timestamptz not null default now()
);

create index idx_blokir_akun_user_id on blokir_akun(user_id);
create index idx_blokir_akun_status on blokir_akun(status);

-- ================= PENGATURAN_SANKSI =================
-- tabel pengaturan tunggal (baris tunggal, diubah Super Admin). Nilai jangan di-hardcode di kode.

create table pengaturan_sanksi (
    id                                  serial primary key,
    periode_bulan                       int not null default 6,
    ambang_blokir                       int not null default 2,
    durasi_blokir_pertama_hari          int not null default 30,
    durasi_blokir_lanjutan_hari         int not null default 90,
    tenggat_penyelesaian_hari           int not null default 20,
    maks_perpanjangan_hari              int not null default 10,
    durasi_blokir_lewat_tenggat_hari    int not null default 90,
    diubah_oleh                         uuid references users(id),
    updated_at                          timestamptz not null default now()
);
