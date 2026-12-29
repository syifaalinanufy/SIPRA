import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

// Membuat PDF surat izin peminjaman (A4). Mengembalikan Buffer.
// Semua waktu ditampilkan dalam WIB.

const tanggal = (iso) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
const waktu = (iso) => new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(iso)).replace('.', ':');

const JENIS = { internal: 'Internal OPD', antar_opd: 'Antar OPD', publik: 'Masyarakat umum' };

export async function buatPdfSuratIzin(s) {
  const qr = await QRCode.toBuffer(s.urlVerifikasi, { margin: 1, width: 240 });
  const doc = new PDFDocument({ size: 'A4', margins: { top: 56, bottom: 56, left: 64, right: 64 }, info: { Title: `Surat izin ${s.nomorSurat}`, Author: 'SIPRA' } });
  const potongan = [];
  doc.on('data', (b) => potongan.push(b));
  const selesai = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(potongan))));

  const lebar = doc.page.width - 128;

  // Kop
  doc.font('Helvetica-Bold').fontSize(13).text('PEMERINTAH KOTA PEKANBARU', { align: 'center' });
  doc.fontSize(14).text(s.opdPemilik.nama.toUpperCase(), { align: 'center' });
  doc.moveDown(0.3);
  doc.moveTo(64, doc.y).lineTo(64 + lebar, doc.y).lineWidth(1.5).stroke();
  doc.moveDown(1);

  doc.fontSize(12).text('SURAT IZIN PEMINJAMAN ASET', { align: 'center', underline: true });
  doc.font('Helvetica').fontSize(10).text(`Nomor: ${s.nomorSurat}`, { align: 'center' });
  doc.moveDown(1.2);

  doc.fontSize(10.5).text(
    `Berdasarkan pengajuan peminjaman nomor ${s.pengajuan.nomor}, dengan ini ${s.opdPemilik.nama} memberikan izin kepada:`,
    { align: 'justify' },
  );
  doc.moveDown(0.6);

  const baris = (label, isi) => {
    const y = doc.y;
    doc.font('Helvetica').text(label, 80, y, { width: 120 });
    doc.text(':', 200, y);
    doc.text(isi, 212, y, { width: lebar - 148 });
    doc.moveDown(0.25);
  };
  baris('Nama', s.peminjam.nama);
  baris('Instansi', s.peminjam.instansi);
  baris('Jenis peminjaman', JENIS[s.pengajuan.jenis_peminjaman] ?? s.pengajuan.jenis_peminjaman);
  baris('Kegiatan', s.pengajuan.nama_kegiatan);
  baris('Mulai', `${waktu(s.pengajuan.waktu_mulai)} WIB`);
  baris('Selesai', `${waktu(s.pengajuan.waktu_selesai)} WIB`);
  if (s.pengajuan.jumlah_peserta) baris('Jumlah peserta', `${s.pengajuan.jumlah_peserta} orang`);
  doc.x = 64;
  doc.moveDown(0.6);

  doc.text('untuk menggunakan aset berikut:');
  doc.moveDown(0.4);
  s.aset.forEach((a, i) => {
    doc.text(`${i + 1}.  ${a.nama} (${a.kode_aset})`, 80, doc.y, { width: lebar - 16 });
  });
  doc.x = 64;
  doc.moveDown(0.8);

  doc.text('Dengan ketentuan:');
  doc.moveDown(0.3);
  [
    'Surat ini ditunjukkan kepada petugas saat pengambilan dan pengembalian aset.',
    'Aset digunakan hanya untuk kegiatan di atas dan dikembalikan tepat waktu.',
    'Kerusakan berat atau kehilangan wajib diselesaikan dengan perbaikan atau penggantian fisik sesuai berita acara.',
    'Keterlambatan dan kerusakan dicatat sebagai pelanggaran dan dapat berakibat pemblokiran akun.',
  ].forEach((t, i) => doc.text(`${i + 1}.  ${t}`, 80, doc.y, { width: lebar - 16, align: 'justify' }));
  doc.x = 64;
  doc.moveDown(1.5);

  // Blok tanda tangan (kanan)
  const kiriTtd = 64 + lebar - 220;
  const yTtd = doc.y;
  doc.text(`Pekanbaru, ${tanggal(s.ditandatanganiAt)}`, kiriTtd, yTtd, { width: 220 });
  s.jabatanBaris.forEach((t) => doc.text(t, kiriTtd, doc.y, { width: 220 }));
  doc.image(qr, kiriTtd, doc.y + 6, { width: 82 });
  doc.y += 94;
  doc.font('Helvetica-Bold').text(s.penandatangan.nama, kiriTtd, doc.y, { width: 220, underline: true });
  doc.font('Helvetica');
  if (s.penandatangan.nip) doc.text(`NIP ${s.penandatangan.nip}`, kiriTtd, doc.y, { width: 220 });

  // Kaki
  doc.fontSize(8).fillColor('#444444');
  const kaki = [
    s.metode === 'tte'
      ? 'Dokumen ini ditandatangani secara elektronik (SIMULASI BSrE, bukan sertifikat resmi).'
      : 'Disetujui Admin OPD untuk aset yang ditetapkan cukup persetujuan Admin OPD.',
    `Periksa keaslian: pindai QR atau buka ${s.urlVerifikasi} (kode ${s.kodeVerifikasi}).`,
    'PROTOTIPE SIPRA - DATA UJI.',
  ];
  doc.text(kaki.join('\n'), 64, doc.page.height - 56 - 36, { width: lebar, align: 'left' });

  doc.end();
  return selesai;
}
