// Semua waktu ditampilkan dalam WIB, apa pun zona waktu perangkat pengguna.
const ZONA = 'Asia/Jakarta';

export function formatTanggal(nilai, opsi = {}) {
  if (!nilai) return '-';
  return new Intl.DateTimeFormat('id-ID', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric', ...opsi })
    .format(new Date(nilai));
}

export function formatWaktu(nilai) {
  if (!nilai) return '-';
  const d = new Date(nilai);
  const tgl = new Intl.DateTimeFormat('id-ID', { timeZone: ZONA, day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  const jam = new Intl.DateTimeFormat('id-ID', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${tgl}, ${jam.replace('.', ':')} WIB`;
}

// "5 menit lalu", "kemarin", dst. untuk notifikasi
export function waktuRelatif(nilai, sekarang = new Date()) {
  const detik = Math.round((new Date(nilai) - sekarang) / 1000);
  const rtf = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });
  const satuan = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [nama, besar] of satuan) {
    if (Math.abs(detik) >= besar) return rtf.format(Math.round(detik / besar), nama);
  }
  return 'baru saja';
}

export const LABEL_PERAN = {
  masyarakat: 'Masyarakat',
  pegawai: 'Pegawai OPD',
  admin_opd: 'Admin OPD',
  kepala_opd: 'Kepala OPD',
  super_admin: 'Super Admin',
};

// Status pengajuan: label dan warna badge, dipakai di semua layar Modul 2
export const STATUS_PENGAJUAN = {
  draf: { label: 'Draf', warna: 'abu' },
  menunggu_verifikasi: { label: 'Menunggu verifikasi', warna: 'biru' },
  perlu_revisi: { label: 'Perlu revisi', warna: 'emas' },
  menunggu_persetujuan: { label: 'Menunggu persetujuan', warna: 'biru' },
  disetujui: { label: 'Disetujui', warna: 'hijau' },
  dipinjam: { label: 'Sedang dipinjam', warna: 'ungu' },
  menunggu_penyelesaian: { label: 'Menunggu penyelesaian', warna: 'emas' },
  selesai: { label: 'Selesai', warna: 'hijau' },
  ditolak: { label: 'Ditolak', warna: 'merah' },
  batal: { label: 'Dibatalkan', warna: 'abu' },
  kedaluwarsa: { label: 'Kedaluwarsa', warna: 'abu' },
};
