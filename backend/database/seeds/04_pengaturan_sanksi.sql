-- Baris pengaturan tunggal, sesuai nilai default dari dokumen use case.
insert into pengaturan_sanksi (
    periode_bulan, ambang_blokir, durasi_blokir_pertama_hari, durasi_blokir_lanjutan_hari,
    tenggat_penyelesaian_hari, maks_perpanjangan_hari, durasi_blokir_lewat_tenggat_hari
) values (6, 2, 30, 90, 20, 10, 90);
