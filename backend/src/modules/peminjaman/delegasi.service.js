import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// UC-35: Kepala OPD (atau Super Admin) memberikan delegasi wewenang persetujuan a.n./Plh./Plt.
// Aturan #10: hanya kepada pejabat struktural di OPD yang sama, bukan Admin OPD.
// Satu OPD hanya boleh punya satu delegasi aktif pada rentang tanggal yang sama.

const BUCKET_DELEGASI = 'surat-delegasi';
const tanggalWib = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

async function ambilUser(id) {
  const { data } = await supabaseAdmin.from('users').select('id, nama, jabatan, opd_id, status, pejabat_struktural, roles(nama)').eq('id', id).maybeSingle();
  return data;
}

function bolehKelola(user, opdId) {
  return user.role === 'super_admin' || (user.role === 'kepala_opd' && Boolean(user.opdId) && user.opdId === opdId);
}

export async function buatDelegasi(user, input, file) {
  // Siapa pemberi wewenang dan untuk OPD mana
  let opdId;
  let pemberi;
  if (user.role === 'kepala_opd') {
    opdId = user.opdId;
    pemberi = await ambilUser(user.id);
  } else if (user.role === 'super_admin') {
    if (!input.opd_id || !input.pemberi_id) throw new AppError('Super Admin wajib mengisi opd_id dan pemberi_id (Kepala OPD).', 400);
    opdId = input.opd_id;
    pemberi = await ambilUser(input.pemberi_id);
    if (!pemberi || pemberi.roles?.nama !== 'kepala_opd' || pemberi.opd_id !== opdId) {
      throw new AppError('pemberi_id harus Kepala OPD dari OPD tersebut.', 400);
    }
  } else {
    throw new AppError('Delegasi hanya bisa dibuat oleh Kepala OPD atau Super Admin.', 403);
  }

  const penerima = await ambilUser(input.penerima_id);
  if (!penerima || penerima.opd_id !== opdId) throw new AppError('Penerima harus pegawai di OPD yang sama.', 400);
  if (penerima.id === pemberi.id) throw new AppError('Delegasi tidak bisa diberikan kepada diri sendiri.', 400);
  if (penerima.roles?.nama === 'admin_opd') throw new AppError('Delegasi tidak boleh diberikan kepada Admin OPD.', 400);
  if (!penerima.pejabat_struktural) throw new AppError('Delegasi hanya untuk pejabat struktural.', 400);
  if (penerima.status !== 'aktif') throw new AppError('Akun penerima tidak aktif.', 400);
  if (input.selesai < tanggalWib()) throw new AppError('Tanggal selesai sudah lewat.', 400);

  // Tidak boleh ada dua delegasi aktif yang tanggalnya bertumpuk di OPD yang sama.
  const { data: aktif, error: errAktif } = await supabaseAdmin
    .from('delegasi').select('id, mulai, selesai').eq('opd_id', opdId).eq('aktif', true);
  if (errAktif) throw new AppError('Gagal memeriksa delegasi yang ada.', 500);
  const tumpang = aktif.find((d) => d.mulai <= input.selesai && input.mulai <= d.selesai);
  if (tumpang) {
    throw new AppError(`Sudah ada delegasi aktif pada ${tumpang.mulai} s.d. ${tumpang.selesai}. Akhiri dulu delegasi tersebut.`, 409);
  }

  let fileSuratPath = null;
  if (file) {
    fileSuratPath = `${opdId}/${Date.now()}-${input.dasar_surat.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
    const { error } = await supabaseAdmin.storage.from(BUCKET_DELEGASI).upload(fileSuratPath, file.buffer, { contentType: 'application/pdf' });
    if (error) throw new AppError(`Gagal mengunggah surat perintah. Pastikan bucket "${BUCKET_DELEGASI}" sudah dibuat (privat).`, 500);
  }

  const { data, error } = await supabaseAdmin
    .from('delegasi')
    .insert({
      opd_id: opdId, pemberi_id: pemberi.id, penerima_id: penerima.id, dibuat_oleh: user.id, jenis: input.jenis,
      mulai: input.mulai, selesai: input.selesai, dasar_surat: input.dasar_surat, file_surat_path: fileSuratPath, aktif: true,
    })
    .select('id, opd_id, pemberi_id, penerima_id, jenis, mulai, selesai, dasar_surat, aktif')
    .single();
  if (error) {
    if (fileSuratPath) await supabaseAdmin.storage.from(BUCKET_DELEGASI).remove([fileSuratPath]);
    throw new AppError('Gagal menyimpan delegasi.', 500);
  }

  const label = { an: 'a.n.', plh: 'Plh.', plt: 'Plt.' }[input.jenis];
  await supabaseAdmin.from('notifikasi').insert({
    user_id: penerima.id,
    judul: `Kamu menerima delegasi ${label}`,
    pesan: `${pemberi.nama} memberikan wewenang ${label} ${pemberi.jabatan ?? 'Kepala OPD'} untuk menyetujui pengajuan peminjaman pada ${input.mulai} s.d. ${input.selesai} (dasar: ${input.dasar_surat}).`,
  });
  return data;
}

export async function listDelegasi(user, { opd_id: opdFilter, aktif }) {
  let opdId = opdFilter ?? null;
  if (user.role !== 'super_admin') {
    if (user.role !== 'kepala_opd' || !user.opdId) throw new AppError('Daftar delegasi hanya untuk Kepala OPD.', 403);
    opdId = user.opdId;
  }
  let query = supabaseAdmin.from('delegasi')
    .select('id, opd_id, pemberi_id, penerima_id, dibuat_oleh, jenis, mulai, selesai, dasar_surat, aktif')
    .order('mulai', { ascending: false });
  if (opdId) query = query.eq('opd_id', opdId);
  if (aktif) query = query.eq('aktif', aktif === 'true');
  const { data, error } = await query;
  if (error) throw new AppError('Gagal mengambil daftar delegasi.', 500);
  const hariIni = tanggalWib();
  return data.map((d) => ({ ...d, berlaku_hari_ini: d.aktif && d.mulai <= hariIni && hariIni <= d.selesai }));
}

// Delegasi yang diterima user (untuk pejabat delegasi).
export async function delegasiSaya(user) {
  const { data, error } = await supabaseAdmin.from('delegasi')
    .select('id, opd_id, pemberi_id, jenis, mulai, selesai, dasar_surat, aktif').eq('penerima_id', user.id).order('mulai', { ascending: false });
  if (error) throw new AppError('Gagal mengambil delegasi.', 500);
  const hariIni = tanggalWib();
  return data.map((d) => ({ ...d, berlaku_hari_ini: d.aktif && d.mulai <= hariIni && hariIni <= d.selesai }));
}

// Mengakhiri delegasi lebih awal (mis. Kepala OPD sudah kembali bertugas).
export async function akhiriDelegasi(user, id) {
  const { data: d, error } = await supabaseAdmin.from('delegasi').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil delegasi.', 500);
  if (!d || !bolehKelola(user, d.opd_id)) throw new AppError('Delegasi tidak ditemukan.', 404);
  if (!d.aktif) throw new AppError('Delegasi ini sudah tidak aktif.', 409);

  const { data, error: errUpdate } = await supabaseAdmin
    .from('delegasi').update({ aktif: false }).eq('id', id).eq('aktif', true).select('id, aktif').single();
  if (errUpdate || !data) throw new AppError('Gagal mengakhiri delegasi.', 500);

  await supabaseAdmin.from('notifikasi').insert({
    user_id: d.penerima_id, judul: 'Delegasi diakhiri', pesan: `Delegasi wewenang persetujuan (${d.dasar_surat}) sudah diakhiri.`,
  });
  return { dataLama: { aktif: true }, dataBaru: { aktif: false } };
}
