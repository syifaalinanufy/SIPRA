import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { periksaNik, hashNik, enkripsiNik } from '../../utils/nik.js';
import { alamatAplikasi } from '../../utils/alamatAplikasi.js';

// UC-01 Registrasi akun masyarakat + UC-02 Verifikasi akun.
// 1. NIK diperiksa formatnya (bukan ke Dukcapil) dan dicek belum pernah dipakai.
// 2. Akun dibuat di Supabase Auth; Supabase mengirim email konfirmasi (berperan sebagai OTP).
// 3. Baris users dibuat dengan status belum_verifikasi.
// 4. Saat pertama kali login setelah email dikonfirmasi, middleware authenticate mengaktifkan akun.

async function idPeran(nama) {
  const { data, error } = await supabaseAdmin.from('roles').select('id').eq('nama', nama).maybeSingle();
  if (error || !data) throw new AppError('Data peran belum disiapkan di database.', 500);
  return data.id;
}

function bacaNik(nik) {
  try {
    return periksaNik(nik);
  } catch (err) {
    throw new AppError(err.message, 400);
  }
}

export async function daftar({ nama, email, no_hp: noHp, nik, kata_sandi: kataSandi }) {
  const emailBersih = email.trim().toLowerCase();
  const { tanggalLahir, jenisKelamin } = bacaNik(nik);
  const nikHash = hashNik(nik);

  // Cek email dan NIK ganda lebih dulu, supaya tidak ada akun Auth yatim
  const [{ data: emailAda }, { data: nikAda }] = await Promise.all([
    supabaseAdmin.from('users').select('id').eq('email', emailBersih).maybeSingle(),
    supabaseAdmin.from('verifikasi_identitas').select('id').eq('nik_hash', nikHash).maybeSingle(),
  ]);
  if (emailAda) throw new AppError('Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa kata sandi".', 409);
  if (nikAda) throw new AppError('NIK ini sudah dipakai oleh akun lain. Satu NIK hanya untuk satu akun.', 409);

  const roleId = await idPeran('masyarakat');

  const { data: hasil, error: errAuth } = await supabaseAdmin.auth.signUp({
    email: emailBersih,
    password: kataSandi,
    options: { emailRedirectTo: `${alamatAplikasi()}/masuk?terkonfirmasi=1`, data: { nama } },
  });
  if (errAuth) {
    if (/already|registered|exists/i.test(errAuth.message)) {
      throw new AppError('Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa kata sandi".', 409);
    }
    if (/password/i.test(errAuth.message)) throw new AppError('Kata sandi terlalu lemah. Pakai minimal 8 karakter.', 400);
    if (/rate limit/i.test(errAuth.message)) {
      throw new AppError('Terlalu banyak email pendaftaran dikirim. Coba lagi beberapa saat lagi.', 429);
    }
    throw new AppError('Gagal membuat akun. Coba lagi beberapa saat lagi.', 502);
  }
  // Supabase menjawab tanpa error tetapi tanpa identitas bila email sudah ada di Auth
  const authUser = hasil?.user;
  if (!authUser || (Array.isArray(authUser.identities) && authUser.identities.length === 0)) {
    throw new AppError('Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa kata sandi".', 409);
  }

  const hapusAkunAuth = () => supabaseAdmin.auth.admin.deleteUser(authUser.id);

  const { error: errUser } = await supabaseAdmin.from('users').insert({
    id: authUser.id,
    role_id: roleId,
    opd_id: null,
    nama,
    email: emailBersih,
    no_hp: noHp,
    status: 'belum_verifikasi',
  });
  if (errUser) {
    await hapusAkunAuth();
    throw new AppError('Gagal menyimpan data akun.', 500);
  }

  const { error: errNik } = await supabaseAdmin.from('verifikasi_identitas').insert({
    user_id: authUser.id,
    nik_hash: nikHash,
    nik_terenkripsi: enkripsiNik(nik),
    tanggal_lahir: tanggalLahir,
    jenis_kelamin: jenisKelamin,
    metode: 'validasi_format',
    status: 'valid',
    diverifikasi_at: new Date().toISOString(),
  });
  if (errNik) {
    await supabaseAdmin.from('users').delete().eq('id', authUser.id);
    await hapusAkunAuth();
    // Dua pendaftaran dengan NIK sama pada saat bersamaan: nik_hash unik di database
    throw new AppError('NIK ini sudah dipakai oleh akun lain. Satu NIK hanya untuk satu akun.', 409);
  }

  return { id: authUser.id, email: emailBersih, status: 'belum_verifikasi' };
}

// Kirim ulang email konfirmasi. Jawaban selalu sama, supaya tidak bisa dipakai menebak email terdaftar.
export async function kirimUlangKonfirmasi(email) {
  await supabaseAdmin.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: `${alamatAplikasi()}/masuk?terkonfirmasi=1` },
  });
  return { pesan: 'Bila email tersebut terdaftar dan belum dikonfirmasi, tautan konfirmasi baru sudah dikirim.' };
}
