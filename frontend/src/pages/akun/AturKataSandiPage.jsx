import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { Isian, Masukan, Pesan, Tombol, LayarMemuat } from '../../components/ui.jsx';
import TataLetakAkun from './TataLetakAkun.jsx';

// Tujuan tautan dari email undangan akun pegawai dan email lupa kata sandi.
// Supabase membaca token di alamat halaman (#access_token=...) dan membuat sesi sementara.
export default function AturKataSandiPage() {
  const navigasi = useNavigate();
  const [tahap, setTahap] = useState('memeriksa'); // memeriksa | siap | kedaluwarsa | selesai
  const [kataSandi, setKataSandi] = useState('');
  const [ulang, setUlang] = useState('');
  const [galat, setGalat] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;
    const galatDiAlamat = new URLSearchParams(window.location.hash.slice(1)).get('error_code');
    let selesai = false;
    const tandai = (ada) => { if (!selesai) { selesai = true; setTahap(ada ? 'siap' : 'kedaluwarsa'); } };
    const { data: langganan } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && ['SIGNED_IN', 'PASSWORD_RECOVERY', 'INITIAL_SESSION'].includes(event)) tandai(true);
    });
    // Beri waktu Supabase membaca token di alamat halaman
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      tandai(Boolean(data.session) && !galatDiAlamat);
    }, 600);
    return () => { clearTimeout(t); langganan.subscription.unsubscribe(); };
  }, []);

  async function simpan(e) {
    e.preventDefault();
    setGalat(null);
    if (kataSandi.length < 8) return setGalat('Kata sandi minimal 8 karakter.');
    if (kataSandi !== ulang) return setGalat('Kata sandi tidak sama.');
    setMenyimpan(true);
    const { error } = await supabase.auth.updateUser({ password: kataSandi });
    setMenyimpan(false);
    if (error) {
      setGalat(/different|same/i.test(error.message) ? 'Pakai kata sandi yang berbeda dari sebelumnya.' : 'Gagal menyimpan kata sandi. Minta tautan baru bila masalah berlanjut.');
      return undefined;
    }
    setTahap('selesai');
    setTimeout(() => navigasi('/beranda', { replace: true }), 1200);
    return undefined;
  }

  if (!supabase || tahap === 'memeriksa') return <LayarMemuat label="Memeriksa tautan…" />;

  if (tahap === 'kedaluwarsa') {
    return (
      <TataLetakAkun judul="Tautan tidak berlaku" bawah={<Link to="/masuk">Kembali ke halaman masuk</Link>}>
        <Pesan jenis="peringatan">
          Tautan ini sudah kedaluwarsa atau sudah pernah dipakai. Minta tautan baru lewat <Link to="/lupa-kata-sandi">lupa kata sandi</Link>,
          atau minta Admin OPD mengirim ulang undangan.
        </Pesan>
      </TataLetakAkun>
    );
  }

  return (
    <TataLetakAkun judul="Buat kata sandi" deskripsi="Kata sandi ini dipakai untuk masuk ke SIPRA.">
      {tahap === 'selesai' ? (
        <Pesan jenis="sukses">Kata sandi tersimpan. Mengarahkan ke beranda…</Pesan>
      ) : (
        <form onSubmit={simpan} noValidate className="space-y-4">
          {galat && <Pesan jenis="galat">{galat}</Pesan>}
          <Isian id="kata-sandi-baru" label="Kata sandi baru" bantuan="Minimal 8 karakter.">
            <Masukan id="kata-sandi-baru" type="password" autoComplete="new-password" value={kataSandi} onChange={(e) => setKataSandi(e.target.value)} />
          </Isian>
          <Isian id="ulangi-kata-sandi" label="Ulangi kata sandi">
            <Masukan id="ulangi-kata-sandi" type="password" autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} />
          </Isian>
          <Tombol type="submit" className="w-full" memuat={menyimpan}>Simpan kata sandi</Tombol>
        </form>
      )}
    </TataLetakAkun>
  );
}
