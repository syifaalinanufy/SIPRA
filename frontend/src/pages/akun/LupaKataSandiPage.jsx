import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { Isian, Masukan, Pesan, Tombol } from '../../components/ui.jsx';
import TataLetakAkun from './TataLetakAkun.jsx';

export default function LupaKataSandiPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null); // null | 'mengirim' | 'terkirim' | pesan galat

  async function kirim(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setStatus('Format email tidak valid.');
      return;
    }
    setStatus('mengirim');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/atur-kata-sandi`,
    });
    // Jawaban sama untuk email terdaftar maupun tidak; hanya batas kiriman yang diberitahukan.
    if (error && /rate limit/i.test(error.message)) setStatus('Terlalu banyak permintaan. Coba lagi beberapa saat lagi.');
    else setStatus('terkirim');
  }

  return (
    <TataLetakAkun
      judul="Lupa kata sandi"
      deskripsi="Masukkan email akunmu. Kami kirim tautan untuk membuat kata sandi baru."
      bawah={<Link to="/masuk">Kembali ke halaman masuk</Link>}
    >
      {status === 'terkirim' ? (
        <Pesan jenis="sukses">Bila email itu terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Periksa juga folder spam.</Pesan>
      ) : (
        <form onSubmit={kirim} noValidate className="space-y-4">
          {status && status !== 'mengirim' && <Pesan jenis="galat">{status}</Pesan>}
          <Isian id="email" label="Email">
            <Masukan id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Isian>
          <Tombol type="submit" className="w-full" memuat={status === 'mengirim'} disabled={!supabase}>Kirim tautan</Tombol>
        </form>
      )}
    </TataLetakAkun>
  );
}
