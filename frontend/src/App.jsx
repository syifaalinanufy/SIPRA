import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/konteks.js";
import Lindungi from "./auth/Lindungi.jsx";
import AppLayout from "./layout/AppLayout.jsx";
import PublicLayout from "./layout/PublicLayout.jsx";
import { SEMUA_MENU } from "./layout/menu.js";
import { LayarMemuat } from "./components/ui.jsx";
import MasukPage from "./pages/MasukPage.jsx";
import BerandaPage from "./pages/BerandaPage.jsx";
import SegeraHadirPage from "./pages/SegeraHadirPage.jsx";
import TidakDitemukanPage from "./pages/TidakDitemukanPage.jsx";
import DaftarPage from "./pages/akun/DaftarPage.jsx";
import LupaKataSandiPage from "./pages/akun/LupaKataSandiPage.jsx";
import AturKataSandiPage from "./pages/akun/AturKataSandiPage.jsx";
import KelolaAkunPage from "./pages/akun/KelolaAkunPage.jsx";

// Komponen halaman per alamat menu. Alamat yang belum ada di sini tampil "sedang dibuat".
// Contoh saat layar katalog selesai:  import KatalogPage from './pages/katalog/KatalogPage.jsx';
//                                      '/katalog': KatalogPage,
const HALAMAN = {
  "/beranda": BerandaPage,
  "/akun": KelolaAkunPage,
};

// Katalog boleh dibuka tamu. Bila sudah login, tampil di dalam layout aplikasi (dengan sidebar).
function LayoutSesuaiLogin() {
  const { status } = useAuth();
  if (status === "memuat") return <LayarMemuat />;
  return status === "masuk" ? <AppLayout /> : <PublicLayout />;
}

function HalamanMenu({ item }) {
  const Halaman = HALAMAN[item.ke];
  return Halaman ? (
    <Halaman />
  ) : (
    <SegeraHadirPage judul={item.label} modul={item.modul} />
  );
}

function Awal() {
  const { status } = useAuth();
  if (status === "memuat") return <LayarMemuat />;
  return <Navigate to={status === "masuk" ? "/beranda" : "/katalog"} replace />;
}

const PUBLIK = ["/katalog"];

export default function App() {
  const menuTerlindungi = SEMUA_MENU.filter((m) => !PUBLIK.includes(m.ke));
  const katalog = SEMUA_MENU.find((m) => m.ke === "/katalog");

  return (
    <Routes>
      <Route path="/" element={<Awal />} />
      <Route path="/masuk" element={<MasukPage />} />
      <Route path="/daftar" element={<DaftarPage />} />
      <Route path="/lupa-kata-sandi" element={<LupaKataSandiPage />} />
      <Route path="/atur-kata-sandi" element={<AturKataSandiPage />} />

      {/* Halaman publik: katalog dan verifikasi keaslian surat izin (dari QR code) */}
      <Route element={<LayoutSesuaiLogin />}>
        <Route path="/katalog/*" element={<HalamanMenu item={katalog} />} />
      </Route>
      <Route element={<PublicLayout />}>
        <Route
          path="/verifikasi-surat/:kode"
          element={<SegeraHadirPage judul="Verifikasi surat izin" modul={2} />}
        />
      </Route>

      {/* Halaman yang butuh login, izinnya diambil dari layout/menu.js */}
      <Route
        element={
          <Lindungi>
            <AppLayout />
          </Lindungi>
        }
      >
        {menuTerlindungi.map((m) => (
          <Route
            key={m.ke}
            path={`${m.ke}/*`}
            element={
              <Lindungi izin={m.izin} syarat={m.syarat}>
                <HalamanMenu item={m} />
              </Lindungi>
            }
          />
        ))}
      </Route>

      <Route path="*" element={<TidakDitemukanPage />} />
    </Routes>
  );
}
