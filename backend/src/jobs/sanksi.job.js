import cron from 'node-cron';
import { jalankanProsesHarian } from '../modules/peminjaman/pelanggaran.service.js';

// Setiap hari pukul 00.05 WIB: kewajiban lewat tenggat diberi blokir, blokir yang habis
// diakhiri, dan pengajuan yang tidak sempat diproses atau direvisi menjadi kedaluwarsa.
// Matikan dengan SANKSI_CRON=off di .env (mis. saat menjalankan beberapa instance server).
export function mulaiJadwalSanksi() {
  if (process.env.SANKSI_CRON === 'off') {
    console.log('[sanksi] cron dimatikan (SANKSI_CRON=off)');
    return null;
  }
  return cron.schedule(
    '5 0 * * *',
    async () => {
      try {
        const hasil = await jalankanProsesHarian();
        console.log('[sanksi] proses harian selesai', hasil);
      } catch (err) {
        console.error('[sanksi] proses harian gagal:', err.message);
      }
    },
    { timezone: 'Asia/Jakarta' },
  );
}
