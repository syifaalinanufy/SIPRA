import { Link } from 'react-router-dom';
import { Kosong } from '../components/ui.jsx';

export default function TidakBerizinPage() {
  return (
    <Kosong judul="Kamu tidak punya akses ke halaman ini" aksi={<Link to="/beranda">Kembali ke beranda</Link>}>
      Halaman ini hanya untuk peran tertentu. Bila menurutmu ini keliru, hubungi Admin OPD atau Super Admin.
    </Kosong>
  );
}
