import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { waktuRelatif } from '../lib/format.js';
import Ikon from './Ikon.jsx';
import { Pemutar } from './ui.jsx';

const SELANG_CEK_MS = 60_000; // cek jumlah belum dibaca tiap 1 menit

export default function LoncengNotifikasi() {
  const [jumlah, setJumlah] = useState(0);
  const [buka, setBuka] = useState(false);
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState(null);
  const wadah = useRef(null);

  const cekJumlah = useCallback(async () => {
    try {
      const { belum_dibaca: n } = await api.get('/notifikasi/jumlah');
      setJumlah(n);
    } catch {
      // diam saja: lonceng bukan bagian penting, akan dicoba lagi
    }
  }, []);

  useEffect(() => {
    // Sinkronisasi dengan server (sistem luar): wajar dipanggil dari effect
    // oxlint-disable-next-line react/set-state-in-effect
    cekJumlah();
    const t = setInterval(cekJumlah, SELANG_CEK_MS);
    window.addEventListener('focus', cekJumlah);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', cekJumlah);
    };
  }, [cekJumlah]);

  // Tutup bila klik di luar atau tekan Escape
  useEffect(() => {
    if (!buka) return undefined;
    const klik = (e) => { if (!wadah.current?.contains(e.target)) setBuka(false); };
    const tombol = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('mousedown', klik);
    document.addEventListener('keydown', tombol);
    return () => {
      document.removeEventListener('mousedown', klik);
      document.removeEventListener('keydown', tombol);
    };
  }, [buka]);

  async function bukaTutup() {
    const akanBuka = !buka;
    setBuka(akanBuka);
    if (!akanBuka) return;
    setGalat(null);
    try {
      const hasil = await api.get('/notifikasi', { limit: 8 });
      setDaftar(hasil.items);
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function tandai(n) {
    if (n.dibaca) return;
    setDaftar((d) => d.map((x) => (x.id === n.id ? { ...x, dibaca: true } : x)));
    setJumlah((j) => Math.max(0, j - 1));
    await api.patch(`/notifikasi/${n.id}/baca`).catch(cekJumlah);
  }

  async function tandaiSemua() {
    setDaftar((d) => d?.map((x) => ({ ...x, dibaca: true })));
    setJumlah(0);
    await api.post('/notifikasi/baca-semua').catch(cekJumlah);
  }

  return (
    <div className="relative" ref={wadah}>
      <button
        type="button"
        onClick={bukaTutup}
        aria-expanded={buka}
        aria-haspopup="true"
        aria-label={jumlah ? `Notifikasi, ${jumlah} belum dibaca` : 'Notifikasi'}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-teks hover:bg-navy-50"
      >
        <Ikon nama="lonceng" />
        {jumlah > 0 && (
          <span aria-hidden="true" className="absolute right-1.5 top-1.5 min-w-[18px] rounded-full bg-bahaya-600 px-1 text-center text-[11px] font-bold leading-[18px] text-white">
            {jumlah > 99 ? '99+' : jumlah}
          </span>
        )}
      </button>

      {buka && (
        <div className="fixed inset-x-3 top-[68px] z-30 overflow-hidden rounded-[14px] border border-garis bg-white shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[380px]">
          <div className="flex items-center justify-between border-b border-garis px-4 py-3">
            <p className="font-semibold">Notifikasi</p>
            {jumlah > 0 && (
              <button type="button" onClick={tandaiSemua} className="text-[13px] font-semibold text-navy-600 hover:underline">
                Tandai semua sudah dibaca
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {galat && <p className="px-4 py-6 text-center text-bahaya-700">{galat}</p>}
            {!galat && !daftar && <div className="px-4 py-6 text-center text-navy-600"><Pemutar label="Memuat…" /></div>}
            {!galat && daftar?.length === 0 && <p className="px-4 py-8 text-center text-redup">Belum ada notifikasi.</p>}
            {!galat && daftar?.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => tandai(n)}
                className={`block w-full border-b border-[#edf0f5] px-4 py-3 text-left last:border-0 hover:bg-[#f6f8fc] ${n.dibaca ? '' : 'bg-navy-50'}`}
              >
                <span className="flex items-start gap-2">
                  {!n.dibaca && <span aria-label="belum dibaca" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-navy-600" />}
                  <span className="min-w-0">
                    <span className="block font-semibold">{n.judul}</span>
                    <span className="mt-0.5 block text-[13.5px] text-redup">{n.pesan}</span>
                    <span className="mt-1 block text-[12px] text-redup">{waktuRelatif(n.created_at)}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
