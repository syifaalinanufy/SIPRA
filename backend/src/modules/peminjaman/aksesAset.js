// Aturan bisnis #4 (AGENTS.md): tingkat akses aset bertingkat
//   tidak_dipinjam < internal < antar_opd < publik
//
// jenisPeminjamanUntuk() menjawab: kalau user ini meminjam aset ini, jenis peminjamannya apa?
// Hasil null berarti user tidak boleh meminjam (dan tidak melihatnya di katalog).
//
//   user        : req.user (boleh undefined untuk pengunjung yang belum login)
//   aset        : { id, opd_id, tingkat_akses, semua_opd }
//   whitelistId : Set berisi id aset antar_opd yang membuka akses ke OPD user (tabel akses_opd)

const ROLE_INTERNAL = ['pegawai', 'admin_opd', 'kepala_opd'];

export function jenisPeminjamanUntuk(user, aset, whitelistId = new Set()) {
  const tingkat = aset.tingkat_akses;
  if (!tingkat || tingkat === 'tidak_dipinjam') return null;

  // Pengunjung dan masyarakat umum: hanya aset publik.
  if (!user || user.role === 'masyarakat') {
    return tingkat === 'publik' ? 'publik' : null;
  }

  // Akun internal OPD (selalu untuk kegiatan dinas).
  if (ROLE_INTERNAL.includes(user.role) && user.opdId) {
    if (aset.opd_id === user.opdId) return 'internal'; // internal, antar_opd, dan publik semuanya terbuka

    if (tingkat === 'antar_opd') {
      return aset.semua_opd || whitelistId.has(aset.id) ? 'antar_opd' : null;
    }
    if (tingkat === 'publik') return 'antar_opd'; // OPD lain meminjam aset publik sebagai OPD
    return null; // tingkat internal milik OPD lain
  }

  // Super Admin tidak meminjam.
  return null;
}

// Super Admin boleh melihat semua aset yang bisa dipinjam (untuk pemantauan), tapi tidak meminjam.
export function bolehLihatDiKatalog(user, aset, whitelistId) {
  if (user?.role === 'super_admin') return aset.tingkat_akses !== 'tidak_dipinjam';
  return jenisPeminjamanUntuk(user, aset, whitelistId) !== null;
}
