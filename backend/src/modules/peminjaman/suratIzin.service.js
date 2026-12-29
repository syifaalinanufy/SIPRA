import { createHash, randomBytes } from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';
import { tandatanganiPdf, TteError } from '../../services/tte.mock.js';
import { buatPdfSuratIzin } from './suratIzin.pdf.js';

// Surat izin peminjaman: dibuat saat pengajuan disetujui.
// - Kepala OPD / pejabat delegasi: ditandatangani elektronik (mock BSrE, metode 'tte') dengan passphrase.
// - Admin OPD untuk aset kecil: tanpa TTE, keabsahan lewat QR (metode 'qr').
// Keaslian dicek publik lewat kode verifikasi dan hash SHA-256 file PDF.

export const BUCKET_SURAT = 'surat-izin';
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function urlVerifikasi(kode) {
  const dasar = (process.env.PUBLIC_APP_URL || (process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0]).trim().replace(/\/$/, '');
  return `${dasar}/verifikasi-surat/${kode}`;
}

// Baris jabatan di blok tanda tangan sesuai tata naskah dinas.
function jabatanBaris(keterangan, jabatanPenandatangan, jabatanPemberi) {
  if (keterangan === 'an') return [`a.n. ${jabatanPemberi}`, jabatanPenandatangan];
  if (keterangan === 'plh') return [`Plh. ${jabatanPemberi}`];
  if (keterangan === 'plt') return [`Plt. ${jabatanPemberi}`];
  return [jabatanPenandatangan];
}

async function dataSurat(pengajuan) {
  const [opd, peminjam, detail] = await Promise.all([
    supabaseAdmin.from('opd').select('id, kode, nama').eq('id', pengajuan.opd_pemilik_id).maybeSingle(),
    supabaseAdmin.from('users').select('id, nama, opd_id, roles(nama)').eq('id', pengajuan.peminjam_id).maybeSingle(),
    supabaseAdmin.from('detail_peminjaman').select('aset_id').eq('peminjaman_id', pengajuan.id),
  ]);
  const { data: aset } = await supabaseAdmin.from('aset').select('id, nama, kode_aset').in('id', (detail.data ?? []).map((d) => d.aset_id));
  let instansi = 'Masyarakat umum';
  if (peminjam.data?.opd_id) {
    const { data: opdPeminjam } = await supabaseAdmin.from('opd').select('nama').eq('id', peminjam.data.opd_id).maybeSingle();
    instansi = opdPeminjam?.nama ?? 'OPD';
  }
  return { opdPemilik: opd.data ?? { kode: 'OPD', nama: 'OPD' }, peminjam: { nama: peminjam.data?.nama ?? '-', instansi }, aset: aset ?? [] };
}

// Membuat, menandatangani, menyimpan file, dan mencatat surat izin.
// Dipanggil SEBELUM status pengajuan diubah menjadi disetujui: baris surat_izin (unik per pengajuan)
// sekaligus mencegah dua persetujuan bersamaan. Bila keputusan gagal disimpan, panggil batalkanSurat().
export async function terbitkanSurat({ pengajuan, penandatangan, metode, keterangan = 'langsung', delegasi = null, passphrase = null }) {
  const { data: lama } = await supabaseAdmin.from('surat_izin').select('id').eq('peminjaman_id', pengajuan.id).maybeSingle();
  if (lama) throw new AppError('Surat izin untuk pengajuan ini sudah terbit.', 409);

  // Jabatan pemberi delegasi (untuk "Plh. Kepala Dinas ...")
  let jabatanPemberi = penandatangan.jabatan;
  if (delegasi?.pemberi_id) {
    const { data: pemberi } = await supabaseAdmin.from('users').select('jabatan').eq('id', delegasi.pemberi_id).maybeSingle();
    jabatanPemberi = pemberi?.jabatan ?? 'Kepala OPD';
  }

  const isi = await dataSurat(pengajuan);
  const { data: nomor, error: errNomor } = await supabaseAdmin.rpc('nomor_surat_berikutnya', { p_kode_opd: isi.opdPemilik.kode });
  if (errNomor || !nomor) throw new AppError('Gagal membuat nomor surat.', 500);

  const kodeVerifikasi = randomBytes(10).toString('hex'); // 20 karakter, sulit ditebak
  const ditandatanganiAt = new Date().toISOString();
  const pdf = await buatPdfSuratIzin({
    ...isi,
    nomorSurat: nomor,
    pengajuan,
    penandatangan: { nama: penandatangan.nama, nip: penandatangan.nip ?? null },
    jabatanBaris: jabatanBaris(keterangan, penandatangan.jabatan ?? 'Kepala OPD', jabatanPemberi ?? 'Kepala OPD'),
    metode,
    kodeVerifikasi,
    urlVerifikasi: urlVerifikasi(kodeVerifikasi),
    ditandatanganiAt,
  });

  let berkas = pdf;
  if (metode === 'tte') {
    try {
      ({ dokumen: berkas } = await tandatanganiPdf({ nik: penandatangan.nik_ttd, passphrase, dokumen: pdf }));
    } catch (err) {
      if (err instanceof TteError) throw new AppError(err.message, 400);
      throw new AppError('Layanan tanda tangan elektronik tidak bisa dihubungi. Coba lagi.', 502);
    }
  }

  const path = `${pengajuan.id}/${nomor.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
  const { error: errUpload } = await supabaseAdmin.storage.from(BUCKET_SURAT).upload(path, berkas, { contentType: 'application/pdf', upsert: false });
  if (errUpload) throw new AppError(`Gagal menyimpan surat. Pastikan bucket "${BUCKET_SURAT}" sudah dibuat (privat).`, 500);

  const { data: surat, error } = await supabaseAdmin
    .from('surat_izin')
    .insert({
      peminjaman_id: pengajuan.id, penandatangan_id: penandatangan.id, nomor_surat: nomor, file_path: path,
      metode_ttd: metode, keterangan_jabatan: keterangan, hash_dokumen: sha256(berkas),
      kode_verifikasi: kodeVerifikasi, ditandatangani_at: ditandatanganiAt,
    })
    .select('id, nomor_surat, metode_ttd, keterangan_jabatan, kode_verifikasi, ditandatangani_at')
    .single();
  if (error) {
    await supabaseAdmin.storage.from(BUCKET_SURAT).remove([path]);
    // Unik per pengajuan: berarti peninjau lain baru saja menerbitkan surat.
    throw new AppError('Pengajuan ini baru saja diputuskan orang lain. Muat ulang lalu coba lagi.', 409);
  }
  return { ...surat, file_path: path };
}

export async function batalkanSurat(surat) {
  await supabaseAdmin.from('surat_izin').delete().eq('id', surat.id);
  await supabaseAdmin.storage.from(BUCKET_SURAT).remove([surat.file_path]);
}

// Tautan unduh sementara (5 menit) untuk surat sebuah pengajuan.
export async function tautanSurat(peminjamanId) {
  const { data: surat } = await supabaseAdmin
    .from('surat_izin').select('id, nomor_surat, file_path, metode_ttd, keterangan_jabatan, kode_verifikasi, ditandatangani_at')
    .eq('peminjaman_id', peminjamanId).maybeSingle();
  if (!surat) throw new AppError('Surat izin belum terbit.', 404);
  const { data } = await supabaseAdmin.storage.from(BUCKET_SURAT).createSignedUrl(surat.file_path, 300);
  const { file_path: _p, ...info } = surat;
  return { ...info, url: data?.signedUrl ?? null, url_verifikasi: urlVerifikasi(surat.kode_verifikasi) };
}

// ================= VERIFIKASI PUBLIK (tanpa login, dari QR) =================

async function cariSurat(kode) {
  if (!/^[a-f0-9]{20}$/.test(kode)) throw new AppError('Surat tidak ditemukan.', 404);
  const { data: surat } = await supabaseAdmin.from('surat_izin').select('*').eq('kode_verifikasi', kode).maybeSingle();
  if (!surat) throw new AppError('Surat tidak ditemukan.', 404);
  return surat;
}

export async function infoVerifikasi(kode) {
  const surat = await cariSurat(kode);
  const [{ data: p }, { data: ttd }] = await Promise.all([
    supabaseAdmin.from('peminjaman').select('id, nomor, nama_kegiatan, waktu_mulai, waktu_selesai, status, peminjam_id, opd_pemilik_id').eq('id', surat.peminjaman_id).maybeSingle(),
    supabaseAdmin.from('users').select('nama, jabatan').eq('id', surat.penandatangan_id).maybeSingle(),
  ]);
  const isi = p ? await dataSurat(p) : null;
  return {
    asli: true,
    nomor_surat: surat.nomor_surat,
    ditandatangani_at: surat.ditandatangani_at,
    metode_ttd: surat.metode_ttd,
    keterangan_jabatan: surat.keterangan_jabatan,
    penandatangan: ttd ? { nama: ttd.nama, jabatan: ttd.jabatan } : null,
    opd_pemilik: isi?.opdPemilik?.nama ?? null,
    peminjam: isi?.peminjam?.nama ?? null, // nama saja, tanpa kontak
    kegiatan: p?.nama_kegiatan ?? null,
    waktu_mulai: p?.waktu_mulai ?? null,
    waktu_selesai: p?.waktu_selesai ?? null,
    aset: (isi?.aset ?? []).map((a) => a.nama),
    // Surat yang pengajuannya dibatalkan tidak berlaku lagi walaupun filenya asli.
    berlaku: Boolean(p) && !['batal', 'kedaluwarsa', 'ditolak'].includes(p.status),
    hash_dokumen: surat.hash_dokumen,
  };
}

// Mencocokkan file PDF yang dipegang seseorang dengan hash yang tersimpan.
export async function cocokkanFile(kode, file) {
  const surat = await cariSurat(kode);
  const cocok = sha256(file.buffer) === surat.hash_dokumen;
  return {
    nomor_surat: surat.nomor_surat,
    cocok,
    pesan: cocok
      ? 'File sama persis dengan surat yang diterbitkan SIPRA.'
      : 'File BERBEDA dari surat yang diterbitkan SIPRA. Kemungkinan sudah diubah.',
  };
}
