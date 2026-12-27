-- ================= OPD =================

create type jenis_opd_enum as enum ('dinas', 'badan', 'kantor', 'sekretariat');

create table opd (
    id          serial primary key,
    kode        varchar(20) not null unique,
    nama        varchar(150) not null, -- mis. Dinas Pemuda dan Olahraga
    jenis_opd   jenis_opd_enum not null,
    alamat      text,
    telepon     varchar(30)
);

-- ================= USERS =================
-- id sama dengan id akun Supabase Auth (auth.users.id)

create type status_user_enum as enum ('belum_verifikasi', 'aktif', 'nonaktif');

create table users (
    id                  uuid primary key default gen_random_uuid(), -- harus disamakan dengan auth.users.id saat insert
    role_id             int not null references roles(id),
    opd_id              int references opd(id), -- null untuk masyarakat
    nama                varchar(150) not null,
    nip                 varchar(30), -- khusus pegawai
    jabatan             varchar(100),
    email               varchar(150) not null unique,
    no_hp               varchar(20),
    pejabat_struktural  boolean not null default false, -- boleh menerima delegasi
    nik_ttd             varchar(20), -- NIK pemilik sertifikat TTE, khusus pejabat
    status              status_user_enum not null default 'belum_verifikasi',
    created_at          timestamptz not null default now()
);

create index idx_users_opd_id on users(opd_id);
create index idx_users_role_id on users(role_id);

-- ================= VERIFIKASI_IDENTITAS =================

create type jenis_kelamin_enum as enum ('L', 'P');
create type metode_verifikasi_enum as enum ('validasi_format', 'dukcapil');
create type status_verifikasi_enum as enum ('valid', 'tidak_valid');

create table verifikasi_identitas (
    id              serial primary key,
    user_id         uuid not null unique references users(id) on delete cascade,
    nik_hash        varchar(64) not null unique, -- SHA-256, cek NIK ganda
    nik_terenkripsi text not null,
    tanggal_lahir   date not null,
    jenis_kelamin   jenis_kelamin_enum not null,
    metode          metode_verifikasi_enum not null default 'validasi_format',
    status          status_verifikasi_enum not null default 'tidak_valid',
    diverifikasi_at timestamptz
);
