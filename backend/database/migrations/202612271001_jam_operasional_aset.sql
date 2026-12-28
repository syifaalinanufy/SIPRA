-- UC-10 (Jam Operasional) ada di dokumen use case tapi belum ada field-nya di ERD 29 tabel awal.
-- Settingnya per aset/ruangan (bisa beda tiap aset), jadi ditambahkan sebagai kolom di ASET,
-- bukan tabel baru. Null di ketiga kolom = tidak dibatasi jam operasional (boleh dipinjam kapan saja).

create type hari_enum as enum ('senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu', 'minggu');

alter table aset
    add column jam_operasional_mulai time,
    add column jam_operasional_selesai time,
    add column hari_operasional hari_enum[]; -- mis. '{senin,selasa,rabu,kamis,jumat}'
