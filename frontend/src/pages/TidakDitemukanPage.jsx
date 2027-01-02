import { Link } from 'react-router-dom';
import { Kosong } from '../components/ui.jsx';

export default function TidakDitemukanPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Kosong judul="Halaman tidak ditemukan" aksi={<Link to="/">Ke halaman utama</Link>}>
        Alamat yang kamu buka tidak ada atau sudah dipindah.
      </Kosong>
    </div>
  );
}
