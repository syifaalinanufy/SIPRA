import { Link } from 'react-router-dom';
import { useAuth } from '../auth/konteks.js';
import { LABEL_PERAN } from '../lib/format.js';
import { menuUntuk } from '../layout/menu.js';
import { Kartu, KepalaHalaman } from '../components/ui.jsx';
import Ikon from '../components/Ikon.jsx';
import RingkasanAngka from './beranda/RingkasanAngka.jsx';

// Beranda: angka ringkasan (untuk peran yang boleh melihat laporan) dan pintasan menu.
export default function BerandaPage() {
  const auth = useAuth();
  const { profil } = auth;
  const pintasan = menuUntuk(auth).flatMap((k) => k.item).filter((m) => m.ke !== '/beranda');

  return (
    <>
      <KepalaHalaman
        judul={`Selamat datang, ${profil.nama.split(' ')[0]}`}
        deskripsi={`Kamu masuk sebagai ${LABEL_PERAN[profil.role] ?? profil.role}${profil.opd ? ` di ${profil.opd.nama}` : ''}.`}
      />
      {auth.punyaIzin(['laporan.lihat_opd', 'laporan.lihat_semua']) && (
        <RingkasanAngka semuaOpd={profil.role === 'super_admin'} />
      )}
      {pintasan.length > 0 && (
        <p className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-redup">Menu</p>
      )}
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        {pintasan.map((m) => (
          <li key={m.ke}>
            <Link to={m.ke} className="block h-full no-underline">
              <Kartu className="flex h-full flex-col items-start gap-2 p-3 transition-colors hover:border-navy-600 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-navy-50 text-navy-600">
                  <Ikon nama={m.ikon} />
                </span>
                <span className="text-sm font-semibold leading-snug text-teks sm:text-[15px]">{m.label}</span>
              </Kartu>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
