import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Bagian Modul 2 dari UC-33: laporan peminjaman untuk Admin OPD, Kepala OPD, dan Super Admin.
// Rekap aset dan tingkat pemakaian aset ada di modul Laporan (Modul 1).
//
// Periode dihitung dari waktu_mulai peminjaman (kapan aset dipakai), dalam WIB.
// opdScope: null = semua OPD (Super Admin), angka = dibatasi ke OPD pemilik aset itu.

const DISETUJUI = ['disetujui', 'dipinjam', 'menunggu_penyelesaian', 'selesai'];

// Tanggal WIB (YYYY-MM-DD) -> batas waktu UTC
const awalHari = (tgl) => new Date(`${tgl}T00:00:00+07:00`).toISOString();
const akhirHari = (tgl) => new Date(`${tgl}T23:59:59.999+07:00`).toISOString();
const bulanWib = (iso) => new Date(new Date(iso).getTime() + 7 * 3600000).toISOString().slice(0, 7);

function hitung(arr, ambilKunci) {
  const peta = {};
  for (const item of arr) {
    const kunci = ambilKunci(item) ?? '(tidak diketahui)';
    peta[kunci] = (peta[kunci] || 0) + 1;
  }
  return peta;
}

const persen = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

export function periodeBawaan(sekarang = new Date()) {
  const tahun = new Date(sekarang.getTime() + 7 * 3600000).getUTCFullYear();
  return { dari: `${tahun}-01-01`, sampai: `${tahun}-12-31` };
}

export async function laporanPeminjaman(opdScope, { dari, sampai }) {
  // Draf belum diajukan, jadi tidak dihitung.
  let query = supabaseAdmin
    .from('peminjaman')
    .select('id, status, jenis_peminjaman, waktu_mulai, opd_pemilik_id, opd_pemilik:opd_pemilik_id (nama), peminjam:peminjam_id (opd:opd_id (nama))')
    .neq('status', 'draf')
    .gte('waktu_mulai', awalHari(dari))
    .lte('waktu_mulai', akhirHari(sampai));
  if (opdScope) query = query.eq('opd_pemilik_id', opdScope);
  const { data: daftar, error } = await query;
  if (error) throw new AppError('Gagal mengambil data peminjaman.', 500);

  const disetujui = daftar.filter((p) => DISETUJUI.includes(p.status)).length;
  const ditolak = daftar.filter((p) => p.status === 'ditolak').length;

  // Pelanggaran pada peminjaman di periode ini (yang dibatalkan tidak dihitung)
  let pelanggaran = [];
  if (daftar.length) {
    const { data, error: errPel } = await supabaseAdmin
      .from('pelanggaran')
      .select('id, jenis, peminjaman_id')
      .in('peminjaman_id', daftar.map((p) => p.id))
      .eq('dibatalkan', false);
    if (errPel) throw new AppError('Gagal mengambil data pelanggaran.', 500);
    pelanggaran = data;
  }

  const perOpdPeminjam = hitung(daftar, (p) => p.peminjam?.opd?.nama ?? 'Masyarakat');
  const peminjamTeratas = Object.entries(perOpdPeminjam)
    .map(([nama, jumlah]) => ({ nama, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah)
    .slice(0, 10);

  return {
    periode: { dari, sampai },
    total_pengajuan: daftar.length,
    per_status: hitung(daftar, (p) => p.status),
    per_jenis: hitung(daftar, (p) => p.jenis_peminjaman),
    per_bulan: hitung(daftar, (p) => bulanWib(p.waktu_mulai)),
    per_opd_pemilik: opdScope ? undefined : hitung(daftar, (p) => p.opd_pemilik?.nama),
    // Dari pengajuan yang sudah diputuskan: disetujui / (disetujui + ditolak)
    tingkat_persetujuan_persen: persen(disetujui, disetujui + ditolak),
    peminjam_teratas: peminjamTeratas,
    pelanggaran: {
      total: pelanggaran.length,
      per_jenis: hitung(pelanggaran, (x) => x.jenis),
      // Dari peminjaman yang asetnya sudah diserahkan: berapa persen yang punya pelanggaran
      persen_peminjaman_bermasalah: persen(
        new Set(pelanggaran.map((x) => x.peminjaman_id)).size,
        daftar.filter((p) => ['dipinjam', 'menunggu_penyelesaian', 'selesai'].includes(p.status)).length,
      ),
    },
  };
}
