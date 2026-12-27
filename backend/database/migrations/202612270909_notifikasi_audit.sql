-- ================= NOTIFIKASI =================

create type kanal_notifikasi_enum as enum ('aplikasi', 'email', 'whatsapp');

create table notifikasi (
    id          serial primary key,
    user_id     uuid not null references users(id) on delete cascade,
    judul       varchar(150) not null,
    pesan       text not null,
    kanal       kanal_notifikasi_enum not null default 'aplikasi',
    dibaca      boolean not null default false,
    created_at  timestamptz not null default now()
);

create index idx_notifikasi_user_id on notifikasi(user_id);
create index idx_notifikasi_dibaca on notifikasi(user_id, dibaca);

-- ================= AUDIT_LOG =================

create table audit_log (
    id          serial primary key,
    user_id     uuid references users(id),
    aksi        varchar(60) not null,
    entitas     varchar(60) not null,
    entitas_id  int,
    data_lama   jsonb,
    data_baru   jsonb,
    waktu       timestamptz not null default now()
);

create index idx_audit_log_entitas on audit_log(entitas, entitas_id);
create index idx_audit_log_user_id on audit_log(user_id);
