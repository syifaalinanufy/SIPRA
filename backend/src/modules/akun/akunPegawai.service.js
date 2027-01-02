import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { alamatAplikasi } from '../../utils/alamatAplikasi.js';

// UC-07 Kelola akun pengguna internal.
// - Super Admin: akun pegawai, Admin OPD, dan Kepala OPD di semua OPD.
// - Admin OPD: hanya akun pegawai di OPD-nya sendiri.
// Akun baru dibuat dengan undangan email: pegawai mengatur kata sandinya sendiri,
// jadi tidak ada kata sandi yang dibuat atau dilihat admin.

export const PERAN_INTERNAL = ['pegawai', 'admin_opd', 'kepala_opd'];

const KOLOM = 'id, nama, email, nip, jabatan, no_hp, status, pejabat_struktural, nik_ttd, opd_id, created_at, roles!inner(nama), opd:opd_id (id, kode, nama)';

// nik_ttd (NIK pemegang sertifikat TTE) tidak pernah dikirim ke frontend; cukup tanda terisi/tidak.
function bentuk(u) {
  return {
    id: u.id,
    nama: u.nama,
    email: u.email,
    nip: u.nip ?? null,
    jabatan: u.jabatan ?? null,
    no_hp: u.no_hp ?? null,
    peran: u.roles?.nama,
    status: u.status,
    pejabat_struktural: Boolean(u.pejabat_struktural),
    nik_ttd_terisi: Boolean(u.nik_ttd),
    opd: u.opd ?? (u.opd_id ? { id: u.opd_id } : null),
    created_at: u.created_at ?? null,
  };
}

function pastikanPengelola(user) {
  if (!['super_admin', 'admin_opd'].includes(user.role)) {
    throw new AppError('Hanya Super Admin dan Admin OPD yang bisa mengelola akun pegawai.', 403);
  }
  if (user.role === 'admin_opd' && !user.opdId) throw new AppError('Akun Admin OPD ini belum terhubung ke OPD.', 403);
}

async function ambilAkun(user, id) {
  const { data: u, error } = await supabaseAdmin.from('users').select(KOLOM).eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data akun.', 500);
  // Akun di luar wewenang dijawab 404, supaya keberadaannya tidak terungkap
  const dalamWewenang = u && PERAN_INTERNAL.includes(u.roles?.nama)
    && (user.role === 'super_admin' || (u.opd_id === user.opdId && u.roles?.nama === 'pegawai') || u.id === user.id);
  if (!dalamWewenang) throw new AppError('Akun tidak ditemukan.', 404);
  return u;
}

async function idPeran(nama) {
  const { data, error } = await supabaseAdmin.from('roles').select('id').eq('nama', nama).maybeSingle();
  if (error || !data) throw new AppError('Data peran belum disiapkan di database.', 500);
  return data.id;
}

async function pastikanOpdAda(opdId) {
  const { data, error } = await supabaseAdmin.from('opd').select('id').eq('id', opdId).maybeSingle();
  if (error) throw new AppError('Gagal memeriksa OPD.', 500);
  if (!data) throw new AppError('OPD tidak ditemukan.', 400);
}

// ================= DAFTAR DAN DETAIL =================

export async function list(user, { q, opd_id: opdId, peran, status, halaman, per_halaman: perHalaman }) {
  pastikanPengelola(user);
  let query = supabaseAdmin.from('users').select(KOLOM).in('roles.nama', user.role === 'super_admin' ? PERAN_INTERNAL : ['pegawai']);
  if (user.role === 'admin_opd') query = query.eq('opd_id', user.opdId);
  else if (opdId) query = query.eq('opd_id', opdId);
  if (peran) query = query.eq('roles.nama', peran);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil daftar akun.', 500);

  // Pencarian dan halaman dilakukan di sini: jumlah akun pegawai per pemda tergolong kecil,
  // dan cara ini tidak menyusun filter database dari teks pengguna.
  const kata = q?.trim().toLowerCase();
  const cocok = kata
    ? data.filter((u) => [u.nama, u.email, u.nip].some((v) => v?.toLowerCase().includes(kata)))
    : data;
  cocok.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  const awal = (halaman - 1) * perHalaman;
  return {
    items: cocok.slice(awal, awal + perHalaman).map(bentuk),
    total: cocok.length,
    halaman,
    per_halaman: perHalaman,
  };
}

export async function detail(user, id) {
  pastikanPengelola(user);
  return bentuk(await ambilAkun(user, id));
}

// ================= TAMBAH =================

export async function tambah(user, input) {
  pastikanPengelola(user);
  const emailBersih = input.email.trim().toLowerCase();

  let peran = input.peran;
  let opdId = input.opd_id;
  if (user.role === 'admin_opd') {
    if (peran !== 'pegawai') throw new AppError('Admin OPD hanya bisa menambah akun pegawai. Akun Admin OPD dan Kepala OPD dibuat oleh Super Admin.', 403);
    opdId = user.opdId; // selalu OPD sendiri
  } else {
    if (!opdId) throw new AppError('Pilih OPD untuk akun ini.', 400);
    await pastikanOpdAda(opdId);
  }
  if (input.nik_ttd && user.role !== 'super_admin') throw new AppError('NIK penandatangan TTE hanya bisa diisi Super Admin.', 403);
  const pejabat = peran === 'kepala_opd' ? true : Boolean(input.pejabat_struktural);
  if (input.nik_ttd && !pejabat) throw new AppError('NIK penandatangan TTE hanya untuk Kepala OPD atau pejabat struktural.', 400);

  const { data: ada } = await supabaseAdmin.from('users').select('id').eq('email', emailBersih).maybeSingle();
  if (ada) throw new AppError('Email ini sudah dipakai akun lain.', 409);

  const roleId = await idPeran(peran);

  const { data: undangan, error: errUndang } = await supabaseAdmin.auth.admin.inviteUserByEmail(emailBersih, {
    redirectTo: `${alamatAplikasi()}/atur-kata-sandi`,
    data: { nama: input.nama },
  });
  if (errUndang || !undangan?.user) {
    if (/already|registered|exists/i.test(errUndang?.message ?? '')) {
      throw new AppError('Email ini sudah terdaftar di Supabase Auth tetapi belum punya data akun. Hubungi Super Admin untuk membereskannya.', 409);
    }
    if (/rate limit/i.test(errUndang?.message ?? '')) {
      throw new AppError('Terlalu banyak email undangan dikirim. Coba lagi beberapa saat lagi.', 429);
    }
    throw new AppError('Gagal mengirim email undangan.', 502);
  }

  const baris = {
    id: undangan.user.id,
    role_id: roleId,
    opd_id: opdId,
    nama: input.nama,
    email: emailBersih,
    nip: input.nip ?? null,
    jabatan: input.jabatan ?? null,
    no_hp: input.no_hp ?? null,
    pejabat_struktural: pejabat,
    nik_ttd: input.nik_ttd ?? null,
    status: 'aktif', // baru bisa login setelah mengatur kata sandi lewat undangan
  };
  const { error } = await supabaseAdmin.from('users').insert(baris);
  if (error) {
    await supabaseAdmin.auth.admin.deleteUser(undangan.user.id);
    throw new AppError('Gagal menyimpan data akun.', 500);
  }
  return bentuk(await ambilAkun({ role: 'super_admin' }, baris.id));
}

// ================= UBAH =================

export async function ubah(user, id, perubahan) {
  pastikanPengelola(user);
  const lama = await ambilAkun(user, id);
  const diriSendiri = lama.id === user.id;

  if (diriSendiri && ('status' in perubahan || 'peran' in perubahan || 'opd_id' in perubahan)) {
    throw new AppError('Peran, OPD, dan status akunmu sendiri tidak bisa kamu ubah.', 403);
  }
  if (user.role !== 'super_admin' && ['peran', 'opd_id', 'nik_ttd'].some((k) => k in perubahan)) {
    throw new AppError('Peran, OPD, dan NIK penandatangan hanya bisa diubah Super Admin.', 403);
  }

  const data = {};
  for (const k of ['nama', 'nip', 'jabatan', 'no_hp', 'status', 'pejabat_struktural', 'nik_ttd', 'opd_id']) {
    if (k in perubahan) data[k] = perubahan[k];
  }
  const peranBaru = perubahan.peran ?? lama.roles?.nama;
  if (perubahan.peran && perubahan.peran !== lama.roles?.nama) data.role_id = await idPeran(perubahan.peran);
  if (data.opd_id) await pastikanOpdAda(data.opd_id);
  if (peranBaru === 'kepala_opd') data.pejabat_struktural = true;

  const pejabatAkhir = data.pejabat_struktural ?? lama.pejabat_struktural;
  const nikAkhir = 'nik_ttd' in data ? data.nik_ttd : lama.nik_ttd;
  if (nikAkhir && !pejabatAkhir) throw new AppError('NIK penandatangan TTE hanya untuk Kepala OPD atau pejabat struktural.', 400);

  const { error } = await supabaseAdmin.from('users').update(data).eq('id', id);
  if (error) throw new AppError('Gagal menyimpan perubahan akun.', 500);

  return { dataLama: bentuk(lama), data: bentuk(await ambilAkun({ role: 'super_admin' }, id)) };
}

// ================= KIRIM TAUTAN ATUR KATA SANDI =================

// Untuk pegawai yang belum sempat menerima undangan atau lupa kata sandi.
export async function kirimTautanKataSandi(user, id) {
  pastikanPengelola(user);
  const u = await ambilAkun(user, id);
  if (u.status !== 'aktif') throw new AppError('Akun ini nonaktif. Aktifkan dulu sebelum mengirim tautan.', 409);
  const { error } = await supabaseAdmin.auth.resetPasswordForEmail(u.email, { redirectTo: `${alamatAplikasi()}/atur-kata-sandi` });
  if (error) {
    if (/rate limit/i.test(error.message)) throw new AppError('Terlalu banyak email dikirim. Coba lagi beberapa saat lagi.', 429);
    throw new AppError('Gagal mengirim email.', 502);
  }
  return { pesan: `Tautan untuk mengatur kata sandi sudah dikirim ke ${u.email}.` };
}
