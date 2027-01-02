import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './konteks.js';
import { LayarMemuat } from '../components/ui.jsx';
import TidakBerizinPage from '../pages/TidakBerizinPage.jsx';

// Pembungkus halaman yang butuh login.
//   <Lindungi>                         -> cukup login
//   <Lindungi izin="pengajuan.buat">    -> butuh izin itu
//   <Lindungi izin={['a', 'b']}>        -> butuh salah satunya
//   <Lindungi syarat={(auth) => ...}>   -> aturan lain (mis. penerima delegasi)
//   izin + syarat sekaligus            -> cukup salah satu terpenuhi
// Ini hanya untuk tampilan; keputusan akses yang sebenarnya tetap di backend.
export default function Lindungi({ izin, syarat, children }) {
  const auth = useAuth();
  const lokasi = useLocation();

  if (auth.status === 'memuat') return <LayarMemuat />;
  if (auth.status === 'tamu') {
    const kembali = encodeURIComponent(lokasi.pathname + lokasi.search);
    return <Navigate to={`/masuk?kembali=${kembali}`} replace />;
  }
  // Lolos bila tidak ada aturan, atau memenuhi izin ATAU syarat (mis. Plh tanpa izin pengajuan.setujui)
  const adaAturan = Boolean(izin || syarat);
  const lolos = !adaAturan || (izin && auth.punyaIzin(izin)) || (syarat && syarat(auth));
  if (!lolos) return <TidakBerizinPage />;
  return children;
}
