import { Link } from 'react-router-dom';
import { Kartu } from '../../components/ui.jsx';
import Logo from '../../layout/Logo.jsx';

// Bingkai halaman masuk, daftar, lupa dan atur kata sandi
export default function TataLetakAkun({ judul, deskripsi, children, bawah }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Link to="/" className="no-underline"><Logo /></Link></div>
        <Kartu className="p-6 sm:p-8">
          <h1 className="text-xl font-bold">{judul}</h1>
          {deskripsi && <p className="mt-1 text-redup">{deskripsi}</p>}
          <div className="mt-5">{children}</div>
        </Kartu>
        {bawah && <div className="mt-4 text-center text-[13.5px] text-redup">{bawah}</div>}
      </div>
    </div>
  );
}
