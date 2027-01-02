// Ikon garis sederhana (24x24, stroke). Tanpa pustaka tambahan.
const JALUR = {
  beranda: 'M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  katalog: 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z',
  pengajuan: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  peringatan: 'M12 3 2 21h20zM12 10v5M12 18h.01',
  masuk: 'M4 4h16v12H4zM4 16l4 4h8l4-4M9 9h6',
  serah: 'M3 12h13M12 7l5 5-5 5M20 4v16',
  delegasi: 'M8 7a3 3 0 1 0 0 .01M16 7a3 3 0 1 0 0 .01M3 20c0-3 2.5-5 5-5s5 2 5 5M13 17c.8-1.3 2-2 3-2 2.5 0 5 2 5 5',
  aset: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  perkakas: 'M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 0-2-2z',
  laporan: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  pengaturan: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.5 4 8 3 11l2 1v0l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3z',
  pengguna: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  lonceng: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  keluar: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  tutup: 'M6 6l12 12M18 6 6 18',
};

export default function Ikon({ nama, className = 'h-5 w-5' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={JALUR[nama] ?? JALUR.katalog} />
    </svg>
  );
}
