import { Kosong, KepalaHalaman } from '../components/ui.jsx';

const PEMILIK = { 0: 'bersama', 1: 'Modul 1 (Inventaris)', 2: 'Modul 2 (Peminjaman)' };

// Penanda layar yang belum dibuat. Ganti dengan komponen halaman sungguhan di App.jsx.
export default function SegeraHadirPage({ judul, modul }) {
  return (
    <>
      <KepalaHalaman judul={judul} />
      <Kosong judul="Layar ini sedang dibuat">
        Bagian {PEMILIK[modul] ?? 'aplikasi'}. Endpoint backend-nya sudah tersedia; tampilannya menyusul.
      </Kosong>
    </>
  );
}
