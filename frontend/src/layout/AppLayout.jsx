import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/konteks.js';
import { LABEL_PERAN, formatTanggal } from '../lib/format.js';
import { menuUntuk } from './menu.js';
import Ikon from '../components/Ikon.jsx';
import LoncengNotifikasi from '../components/LoncengNotifikasi.jsx';
import Logo from './Logo.jsx';

function Sidebar({ auth, onPilih }) {
  return (
    <nav aria-label="Menu utama" className="flex h-full flex-col gap-1 bg-navy-600 px-3.5 py-5 text-white">
      <div className="mb-5 px-2"><Logo terang /></div>
      {menuUntuk(auth).map((kelompok, i) => (
        <div key={kelompok.judul ?? i} className="mb-3">
          {kelompok.judul && (
            <p className="mb-1 px-3 text-[11.5px] font-semibold uppercase tracking-wide text-[#9fb2cf]">{kelompok.judul}</p>
          )}
          <ul className="space-y-0.5">
            {kelompok.item.map((m) => (
              <li key={m.ke}>
                <NavLink
                  to={m.ke}
                  onClick={onPilih}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-[14.5px] no-underline ${
                      isActive ? 'bg-white font-semibold text-navy-600 hover:text-navy-600' : 'font-medium text-[#dce5f2] hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Ikon nama={m.ikon} />
                  {m.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function AppLayout() {
  const auth = useAuth();
  const { profil, delegasiAktif } = auth;
  const [laciBuka, setLaciBuka] = useState(false);

  return (
    <div className="min-h-screen lg:flex">
      <a href="#konten" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Lewati ke konten
      </a>

      {/* Sidebar tetap di layar lebar */}
      <aside className="hidden w-[264px] shrink-0 bg-navy-600 lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto"><Sidebar auth={auth} /></div>
      </aside>

      {/* Laci menu di layar kecil */}
      {laciBuka && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/40" onClick={() => setLaciBuka(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] overflow-y-auto">
            <Sidebar auth={auth} onPilih={() => setLaciBuka(false)} />
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-garis bg-white">
          <div className="flex min-h-16 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-navy-50 lg:hidden"
              aria-label="Buka menu"
              onClick={() => setLaciBuka(true)}
            >
              <Ikon nama="menu" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{profil.opd?.nama ?? (profil.role === 'super_admin' ? 'Semua OPD' : 'Layanan masyarakat')}</p>
              <p className="truncate text-[13px] text-redup">{LABEL_PERAN[profil.role] ?? profil.role}</p>
            </div>
            <LoncengNotifikasi />
            <div className="hidden text-right sm:block">
              <p className="max-w-[200px] truncate text-sm font-semibold">{profil.nama}</p>
              <p className="max-w-[200px] truncate text-[12.5px] text-redup">{profil.email}</p>
            </div>
            <button
              type="button"
              onClick={auth.keluar}
              className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold text-teks hover:bg-navy-50"
            >
              <Ikon nama="keluar" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
          {delegasiAktif && (
            <p className="border-t border-[#f5d98b] bg-peringatan-50 px-4 py-2 text-[13.5px] text-peringatan-700 sm:px-6">
              Kamu sedang menjalankan tugas sebagai <strong>{delegasiAktif.jenis === 'plt' ? 'Plt.' : 'Plh.'} Kepala OPD</strong> sampai{' '}
              {formatTanggal(delegasiAktif.selesai)} (dasar: {delegasiAktif.dasar_surat}).
            </p>
          )}
        </header>
        <main id="konten" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
