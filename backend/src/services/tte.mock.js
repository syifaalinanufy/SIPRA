// Simulasi layanan Tanda Tangan Elektronik (TTE) BSrE.
//
// Di produksi, fungsi ini diganti panggilan ke API BSrE (sign PDF dengan NIK dan passphrase
// pemilik sertifikat). Antarmukanya sengaja dibuat sama supaya penggantiannya cukup di file ini.
//
// ATURAN KEAMANAN (AGENTS.md): passphrase hanya diteruskan ke layanan TTE.
// Jangan disimpan, jangan dimasukkan ke audit_log, dan jangan di-log.

export class TteError extends Error {
  constructor(kode, pesan) {
    super(pesan);
    this.kode = kode;
  }
}

export async function tandatanganiPdf({ nik, passphrase, dokumen }) {
  if (!nik) throw new TteError('SERTIFIKAT_TIDAK_ADA', 'Akun ini belum punya sertifikat tanda tangan elektronik (NIK TTE kosong).');
  // Simulasi: passphrase minimal 8 karakter dianggap benar. BSrE asli memeriksa ke sertifikat.
  if (typeof passphrase !== 'string' || passphrase.length < 8) {
    throw new TteError('PASSPHRASE_SALAH', 'Passphrase tanda tangan elektronik salah.');
  }
  return { dokumen, penerbit: 'SIMULASI-BSrE', waktu: new Date().toISOString() };
}
