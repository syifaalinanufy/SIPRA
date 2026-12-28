import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// ================= GENERATE KODE ASET =================
// Format: AST-0001 (aset biasa) atau RNG-0001 (ruangan), berurut global (bukan per OPD).

async function generateKodeAset(jenis) {
  const prefix = jenis === 'ruangan' ? 'RNG' : 'AST';

  const { data, error } = await supabaseAdmin
    .from('aset')
    .select('kode_aset')
    .like('kode_aset', `${prefix}-%`)
    .order('kode_aset', { ascending: false })
    .limit(1);

  if (error) throw new AppError('Gagal membuat kode aset.', 500);

  let nextNumber = 1;
  if (data.length > 0) {
    const lastNumber = parseInt(data[0].kode_aset.split('-')[1], 10);
    if (!Number.isNaN(lastNumber)) nextNumber = lastNumber + 1;
  }
  return `${prefix}-${String(nextNumber).padStart(4, '0')}`;
}

// ================= HELPER: AMBIL KATEGORI (perlu tau jenis & tipe_detail) =================

async function getKategoriOrThrow(kategoriId) {
  const { data, error } = await supabaseAdmin.from('kategori').select('*').eq('id', kategoriId).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data kategori.', 500);
  if (!data) throw new AppError('Kategori tidak ditemukan.', 404);
  if (!data.aktif) throw new AppError('Kategori ini sudah tidak aktif.', 400);
  return data;
}

// ================= GET DETAIL LENGKAP (dipakai di banyak tempat) =================

export async function getAsetById(id) {
  const { data, error } = await supabaseAdmin
    .from('aset')
    .select(`
      *,
      kategori:kategori_id (id, nama, jenis, tipe_detail, parent_id),
      opd:opd_id (id, kode, nama),
      ruangan_detail (*),
      kendaraan_detail (*),
      aset_foto (id, path),
      akses_opd (opd_id)
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new AppError('Gagal mengambil data aset.', 500);
  if (!data) throw new AppError('Aset tidak ditemukan.', 404);
  return data;
}

// ================= HELPER: KEPEMILIKAN (aturan bisnis #2) =================
// Data aset untuk pengelolaan hanya boleh diakses OPD pemiliknya. Super Admin tidak dibatasi.
// Dipanggil di SERVICE (bukan hanya route), sesuai AGENTS.md.

export function isPengelolaAset(aset, user) {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  return Boolean(user.opdId) && aset.opd_id === user.opdId;
}

export function pastikanMilikOpd(aset, user) {
  if (!isPengelolaAset(aset, user)) throw new AppError('Aset ini bukan milik OPD kamu.', 403);
}

// Ambil aset sekaligus memastikan user boleh mengelolanya.
export async function getAsetMilikUser(id, user) {
  const aset = await getAsetById(id);
  pastikanMilikOpd(aset, user);
  return aset;
}

// ================= CREATE =================

export async function createAset(payload, user) {
  const kategori = await getKategoriOrThrow(payload.kategori_id);

  // admin_opd hanya bisa menambah aset untuk OPD sendiri; super_admin boleh pilih opd_id manapun.
  let opdId = payload.opd_id;
  if (user.role === 'admin_opd') {
    opdId = user.opdId;
  } else if (!opdId) {
    throw new AppError('opd_id wajib diisi.', 400);
  }

  if (kategori.tipe_detail === 'ruangan' && !payload.ruangan_detail) {
    throw new AppError('Kategori ini butuh detail ruangan (gedung, lantai, kapasitas, dst).', 400);
  }
  if (kategori.tipe_detail === 'kendaraan' && !payload.kendaraan_detail) {
    throw new AppError('Kategori ini butuh detail kendaraan (nomor polisi, dst).', 400);
  }

  const kodeAset = await generateKodeAset(kategori.jenis);

  const asetRow = {
    opd_id: opdId,
    kategori_id: payload.kategori_id,
    kode_aset: kodeAset,
    kode_inventaris: payload.kode_inventaris ?? null,
    nama: payload.nama,
    jenis: kategori.jenis,
    deskripsi: payload.deskripsi ?? null,
    lokasi: payload.lokasi ?? null,
    kondisi: payload.kondisi ?? 'baik',
    tingkat_akses: payload.tingkat_akses ?? 'tidak_dipinjam',
    semua_opd: payload.semua_opd ?? true,
    durasi_maks_jam: payload.durasi_maks_jam ?? null,
    jam_operasional_mulai: payload.jam_operasional_mulai ?? null,
    jam_operasional_selesai: payload.jam_operasional_selesai ?? null,
    hari_operasional: payload.hari_operasional ?? null,
  };

  const { data: aset, error } = await supabaseAdmin.from('aset').insert(asetRow).select().single();
  if (error) throw new AppError('Gagal membuat aset.', 500);

  if (kategori.tipe_detail === 'ruangan') {
    const { error: errDetail } = await supabaseAdmin
      .from('ruangan_detail')
      .insert({ aset_id: aset.id, ...payload.ruangan_detail });
    if (errDetail) {
      await supabaseAdmin.from('aset').delete().eq('id', aset.id); // rollback manual
      throw new AppError('Gagal menyimpan detail ruangan.', 500);
    }
  }

  if (kategori.tipe_detail === 'kendaraan') {
    const { error: errDetail } = await supabaseAdmin
      .from('kendaraan_detail')
      .insert({ aset_id: aset.id, ...payload.kendaraan_detail });
    if (errDetail) {
      await supabaseAdmin.from('aset').delete().eq('id', aset.id); // rollback manual
      if (errDetail.code === '23505') throw new AppError('Nomor polisi sudah dipakai aset lain.', 409);
      throw new AppError('Gagal menyimpan detail kendaraan.', 500);
    }
  }

  return getAsetById(aset.id);
}

// ================= UPDATE =================

export async function updateAset(id, payload, user) {
  const existing = await getAsetMilikUser(id, user);

  // Memindahkan aset ke OPD lain hanya boleh oleh Super Admin.
  if (payload.opd_id !== undefined && payload.opd_id !== existing.opd_id && user.role !== 'super_admin') {
    throw new AppError('Hanya Super Admin yang bisa memindahkan aset ke OPD lain.', 403);
  }

  const { ruangan_detail, kendaraan_detail, ...asetFields } = payload;

  if (Object.keys(asetFields).length > 0) {
    const { error } = await supabaseAdmin.from('aset').update(asetFields).eq('id', id);
    if (error) throw new AppError('Gagal memperbarui aset.', 500);
  }

  if (ruangan_detail && existing.kategori.tipe_detail === 'ruangan') {
    const { error } = await supabaseAdmin.from('ruangan_detail').update(ruangan_detail).eq('aset_id', id);
    if (error) throw new AppError('Gagal memperbarui detail ruangan.', 500);
  }

  if (kendaraan_detail && existing.kategori.tipe_detail === 'kendaraan') {
    const { error } = await supabaseAdmin.from('kendaraan_detail').update(kendaraan_detail).eq('aset_id', id);
    if (error) {
      if (error.code === '23505') throw new AppError('Nomor polisi sudah dipakai aset lain.', 409);
      throw new AppError('Gagal memperbarui detail kendaraan.', 500);
    }
  }

  return getAsetById(id);
}

// ================= DELETE =================

export async function deleteAset(id, user) {
  await getAsetMilikUser(id, user);

  const { data: dipakai } = await supabaseAdmin
    .from('detail_peminjaman')
    .select('id')
    .eq('aset_id', id)
    .limit(1);
  if (dipakai && dipakai.length > 0) {
    throw new AppError('Aset tidak bisa dihapus karena punya riwayat peminjaman. Nonaktifkan saja statusnya.', 409);
  }

  const { error } = await supabaseAdmin.from('aset').delete().eq('id', id);
  if (error) throw new AppError('Gagal menghapus aset.', 500);
}

// ================= LIST UNTUK ADMIN/SUPER ADMIN (manajemen internal) =================

export async function listAsetAdmin({ opdScope, kategoriId, status, q }) {
  let query = supabaseAdmin
    .from('aset')
    .select('*, kategori:kategori_id (nama, jenis), opd:opd_id (nama)')
    .order('kode_aset');

  if (opdScope) query = query.eq('opd_id', opdScope);
  if (kategoriId) query = query.eq('kategori_id', kategoriId);
  if (status) query = query.eq('status', status);
  if (q) query = query.ilike('nama', `%${q}%`);

  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil daftar aset.', 500);
  return data;
}

// ================= KATALOG (dipakai Modul 2 & publik, berbasis peran) =================
// Urutan tingkat_akses dari paling tertutup ke paling terbuka.
const URUTAN_AKSES = { tidak_dipinjam: 0, internal: 1, antar_opd: 2, publik: 3 };

export async function listKatalog(user) {
  const { data: semuaAset, error } = await supabaseAdmin
    .from('aset')
    .select('*, kategori:kategori_id (nama, jenis), opd:opd_id (nama), akses_opd (opd_id)')
    .neq('status', 'nonaktif')
    .order('nama');

  if (error) throw new AppError('Gagal mengambil katalog.', 500);

  const role = user?.role ?? 'masyarakat'; // belum login dianggap masyarakat (katalog publik)
  const opdId = user?.opdId ?? null;

  return semuaAset
    .filter((aset) => bisaDilihat(aset, role, opdId))
    .map((aset) => bentukKatalog(aset, user));
}

// Kolom yang hanya untuk pengelola. Daftar OPD whitelist (akses_opd) tidak pernah dikirim di katalog.
const KOLOM_INTERNAL = ['kode_inventaris', 'semua_opd', 'cukup_admin', 'created_at'];

function bentukKatalog(aset, user) {
  const { akses_opd: _whitelist, ...sisa } = aset;
  if (isPengelolaAset(aset, user)) return sisa;
  for (const kolom of KOLOM_INTERNAL) delete sisa[kolom];
  return sisa;
}

function bisaDilihat(aset, role, opdId) {
  // Pengelola OPD pemilik & Super Admin selalu bisa lihat (termasuk yang "tidak_dipinjam", untuk keperluan internal)
  if (role === 'super_admin') return true;
  if ((role === 'admin_opd' || role === 'kepala_opd') && aset.opd_id === opdId) return true;

  // Selain itu, aset "tidak_dipinjam" tidak boleh tampil sama sekali
  if (aset.tingkat_akses === 'tidak_dipinjam') return false;

  if (role === 'pegawai' && aset.opd_id === opdId) {
    // Pegawai OPD sendiri: minimal tingkat akses internal
    return URUTAN_AKSES[aset.tingkat_akses] >= URUTAN_AKSES.internal;
  }

  if (role === 'masyarakat') {
    return aset.tingkat_akses === 'publik';
  }

  // Pegawai/admin/kepala OPD LAIN (bukan pemilik): perlu tingkat akses antar_opd/publik
  if (URUTAN_AKSES[aset.tingkat_akses] < URUTAN_AKSES.antar_opd) return false;
  if (aset.semua_opd) return true;
  return (aset.akses_opd || []).some((a) => a.opd_id === opdId);
}

// ================= FOTO ASET =================

const BUCKET_FOTO = 'aset-foto';

export async function tambahFotoAset(asetId, file, user) {
  await getAsetMilikUser(asetId, user);

  // Nama file dari pengguna dibersihkan: hanya huruf, angka, titik, minus, garis bawah.
  const namaAman = file.originalname.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^[.-]+/, '').slice(-80) || 'foto';
  const path = `${asetId}/${Date.now()}-${namaAman}`;
  const { error: errUpload } = await supabaseAdmin.storage
    .from(BUCKET_FOTO)
    .upload(path, file.buffer, { contentType: file.mimetype });
  if (errUpload) throw new AppError('Gagal mengunggah foto. Pastikan bucket "aset-foto" sudah dibuat di Supabase Storage.', 500);

  const { data, error } = await supabaseAdmin
    .from('aset_foto')
    .insert({ aset_id: asetId, path })
    .select()
    .single();
  if (error) throw new AppError('Gagal menyimpan data foto.', 500);
  return data;
}

export async function hapusFotoAset(asetId, fotoId, user) {
  await getAsetMilikUser(asetId, user);

  // Foto harus milik aset yang ada di URL, supaya tidak bisa menghapus foto aset OPD lain
  // lewat /api/aset/<aset-sendiri>/foto/<id-foto-aset-lain>.
  const { data: foto, error: errGet } = await supabaseAdmin
    .from('aset_foto')
    .select('*')
    .eq('id', fotoId)
    .eq('aset_id', asetId)
    .maybeSingle();
  if (errGet) throw new AppError('Gagal mengambil data foto.', 500);
  if (!foto) throw new AppError('Foto tidak ditemukan.', 404);

  await supabaseAdmin.storage.from(BUCKET_FOTO).remove([foto.path]);
  const { error } = await supabaseAdmin.from('aset_foto').delete().eq('id', fotoId);
  if (error) throw new AppError('Gagal menghapus foto.', 500);
  return foto;
}
