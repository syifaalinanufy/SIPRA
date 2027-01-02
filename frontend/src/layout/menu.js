// Daftar menu sidebar. Satu sumber untuk sidebar DAN routing (App.jsx), supaya izin
// tampil-menu dan izin buka-halaman selalu sama.
//
// izin : nama izin dari tabel permissions (cukup salah satu bila berupa array)
// syarat: aturan tambahan selain izin (mis. penerima delegasi Plh/Plt)
// modul: 1 = Inventaris (Marsha), 2 = Peminjaman (Alin), 0 = bersama
//
// Tambah layar baru: isi `halaman` di App.jsx dengan komponennya. Selama belum ada,
// halaman "segera hadir" yang tampil.

export const KELOMPOK_MENU = [
  {
    judul: null,
    item: [
      { ke: '/beranda', label: 'Beranda', ikon: 'beranda', modul: 0 },
      { ke: '/katalog', label: 'Katalog aset', ikon: 'katalog', modul: 0 },
    ],
  },
  {
    judul: 'Peminjaman saya',
    item: [
      { ke: '/pengajuan', label: 'Pengajuan saya', ikon: 'pengajuan', izin: 'pengajuan.buat', modul: 2 },
      { ke: '/pelanggaran-saya', label: 'Pelanggaran dan sanksi', ikon: 'peringatan', izin: ['pengajuan.buat', 'penyelesaian.lapor'], modul: 2 },
    ],
  },
  {
    judul: 'Layanan OPD',
    item: [
      {
        ke: '/pengajuan-masuk', label: 'Pengajuan masuk', ikon: 'masuk', modul: 2,
        izin: ['pengajuan.verifikasi', 'pengajuan.setujui'],
        // Pejabat Plh/Plt hari ini, dan Super Admin yang hanya memantau (tanpa tombol keputusan)
        syarat: (auth) => Boolean(auth.delegasiAktif) || auth.profil?.role === 'super_admin',
      },
      { ke: '/serah-terima', label: 'Serah terima', ikon: 'serah', izin: 'serah_terima.proses', modul: 2 },
      { ke: '/pelanggaran', label: 'Pelanggaran', ikon: 'peringatan', izin: 'pelanggaran.catat', modul: 2 },
      { ke: '/delegasi', label: 'Delegasi wewenang', ikon: 'delegasi', izin: 'delegasi.kelola', modul: 2 },
    ],
  },
  {
    judul: 'Inventaris',
    item: [
      { ke: '/aset', label: 'Aset dan ruangan', ikon: 'aset', izin: 'aset.lihat', modul: 1 },
      { ke: '/pemeliharaan', label: 'Pemeliharaan', ikon: 'perkakas', izin: 'aset.catat_pemeliharaan', modul: 1 },
      { ke: '/tanggung-jawab', label: 'Tanggung jawab barang', ikon: 'perkakas', izin: 'penyelesaian.verifikasi', modul: 1 },
      { ke: '/laporan', label: 'Laporan', ikon: 'laporan', izin: ['laporan.lihat_opd', 'laporan.lihat_semua'], modul: 0 },
    ],
  },
  {
    judul: 'Administrasi',
    item: [
      { ke: '/master-data', label: 'Master data', ikon: 'pengaturan', izin: ['opd.kelola', 'kategori.kelola'], modul: 1 },
      { ke: '/akun', label: 'Akun pengguna', ikon: 'pengguna', izin: 'akun.kelola_internal', modul: 0 },
      { ke: '/audit-log', label: 'Audit log', ikon: 'laporan', izin: 'audit_log.lihat', modul: 0 },
    ],
  },
];

export const SEMUA_MENU = KELOMPOK_MENU.flatMap((k) => k.item);

export function bolehBuka(item, auth) {
  if (!item.izin && !item.syarat) return true;
  return Boolean((item.izin && auth.punyaIzin(item.izin)) || (item.syarat && item.syarat(auth)));
}

// Menu yang tampil untuk pengguna ini; kelompok kosong disembunyikan.
export function menuUntuk(auth) {
  return KELOMPOK_MENU
    .map((k) => ({ ...k, item: k.item.filter((i) => bolehBuka(i, auth)) }))
    .filter((k) => k.item.length > 0);
}
