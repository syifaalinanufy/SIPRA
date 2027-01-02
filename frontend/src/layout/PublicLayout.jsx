import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/konteks.js';
import Logo from './Logo.jsx';

// Untuk halaman yang bisa dibuka tanpa login: katalog aset dan verifikasi surat izin.
export default function PublicLayout() {
  const { status } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="border-b border-garis bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="no-underline"><Logo /></Link>
          <nav aria-label="Menu publik" className="ml-auto flex items-center gap-1">
            <NavLink to="/katalog" className="rounded-[10px] px-3 py-2 text-sm font-semibold no-underline hover:bg-navy-50">Katalog</NavLink>
            {status === 'masuk' ? (
              <Link to="/beranda" className="inline-flex min-h-11 items-center rounded-[10px] bg-navy-600 px-4 text-sm font-semibold text-white no-underline hover:bg-navy-700 hover:text-white">
                Ke beranda
              </Link>
            ) : (
              <Link to="/masuk" className="inline-flex min-h-11 items-center rounded-[10px] bg-navy-600 px-4 text-sm font-semibold text-white no-underline hover:bg-navy-700 hover:text-white">
                Masuk
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="konten" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
