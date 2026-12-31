import { supabaseAdmin } from "../../config/supabase.js";
import { AppError } from "../../utils/response.js";

// Bagian dari UC-33: rekap aset per OPD, kondisi, dan tingkat pemakaian.
// opdScope: null = lihat semua OPD (Super Admin), angka = dibatasi ke OPD itu (Admin/Kepala OPD).

export async function rekapAset(opdScope) {
  let query = supabaseAdmin
    .from("aset")
    .select(
      "id, status, kondisi, opd_id, kategori:kategori_id (nama), opd:opd_id (nama)",
    );
  if (opdScope) query = query.eq("opd_id", opdScope);

  const { data, error } = await query;
  if (error) throw new AppError("Gagal mengambil rekap aset.", 500);

  const hitung = (arr, ambilKunci) => {
    const peta = {};
    for (const item of arr) {
      const kunci = ambilKunci(item) ?? "(tidak diketahui)";
      peta[kunci] = (peta[kunci] || 0) + 1;
    }
    return peta;
  };

  return {
    total_aset: data.length,
    per_kategori: hitung(data, (a) => a.kategori?.nama),
    per_kondisi: hitung(data, (a) => a.kondisi),
    per_status: hitung(data, (a) => a.status),
    per_opd: hitung(data, (a) => a.opd?.nama),
  };
}

export async function tingkatPemakaian(opdScope) {
  let queryAset = supabaseAdmin
    .from("aset")
    .select("id, kode_aset, nama, opd_id");
  if (opdScope) queryAset = queryAset.eq("opd_id", opdScope);

  const { data: daftarAset, error: errAset } = await queryAset;
  if (errAset) throw new AppError("Gagal mengambil daftar aset.", 500);
  if (daftarAset.length === 0) return [];

  const idAset = daftarAset.map((a) => a.id);
  const { data: detail, error: errDetail } = await supabaseAdmin
    .from("detail_peminjaman")
    .select("aset_id, peminjaman:peminjaman_id (status)")
    .in("aset_id", idAset);
  if (errDetail) throw new AppError("Gagal mengambil riwayat peminjaman.", 500);

  // Hanya peminjaman yang asetnya benar-benar dipakai (sudah diserahkan ke peminjam).
  // Draf, ditolak, batal, kedaluwarsa, dan yang masih menunggu keputusan tidak dihitung.
  const STATUS_TERPAKAI = ["dipinjam", "menunggu_penyelesaian", "selesai"];
  const jumlahPinjam = {};
  for (const d of detail) {
    if (!STATUS_TERPAKAI.includes(d.peminjaman?.status)) continue;
    jumlahPinjam[d.aset_id] = (jumlahPinjam[d.aset_id] || 0) + 1;
  }

  return daftarAset
    .map((a) => ({
      aset_id: a.id,
      kode_aset: a.kode_aset,
      nama: a.nama,
      jumlah_dipinjam: jumlahPinjam[a.id] || 0,
    }))
    .sort((a, b) => b.jumlah_dipinjam - a.jumlah_dipinjam);
}
