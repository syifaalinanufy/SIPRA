-- Extensions dasar
create extension if not exists "pgcrypto"; -- untuk gen_random_uuid()

-- ================= RBAC: ROLES, PERMISSIONS, ROLE_PERMISSIONS =================

create table roles (
    id          serial primary key,
    nama        varchar(30) not null unique, -- masyarakat|pegawai|admin_opd|kepala_opd|super_admin
    label       varchar(50) not null
);

create table permissions (
    id          serial primary key,
    nama        varchar(60) not null unique, -- mis. aset.tambah, pengajuan.verifikasi
    modul       varchar(40) not null
);

create table role_permissions (
    role_id         int not null references roles(id) on delete cascade,
    permission_id   int not null references permissions(id) on delete cascade,
    primary key (role_id, permission_id)
);
