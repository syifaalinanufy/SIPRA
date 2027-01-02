import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { Isian, Masukan, Pesan, Tombol, KotakCentang } from '../../components/ui.jsx';
import TataLetakAkun from './TataLetakAkun.jsx';

// UC-01 Registrasi akun masyarakat. Pegawai OPD tidak mendaftar sendiri: akunnya dibuat Admin OPD.
export default function DaftarPage() {
  const [isian, setIsian] = useState({ nama: '', email: '', no_hp: '', nik: '', kata_sandi: '', ulang: '' });
  const [setuju, setSetuju] = useState(false);
  const [galat, setGalat] = useState(null);
  const [galatIsian, setGalatIsian] = useState({});
  const [mengirim, setMengirim] = useState(false);
  const [terkirimKe, setTerkirimKe] = useState(null);
  const [kirimUlang, setKirimUlang] = useState(null);

  const ubah = (k) => (e) => setIsian((s) => ({ ...s, [k]: k === 'nik' ? e.target.value.replace(/\D/g, '').slice(0, 16) : e.target.value }));

  function periksa() {
    const g = {};
    if (isian.nama.trim().length < 3) g.nama = 'Isi nama lengkap sesuai KTP.';
    if (!/^\S+@\S+\.\S+$/.test(isian.email.trim())) g.email = 'Format email tidak valid.';
    if (!/^(\+62|62|0)8\d{7,11}$/.test(isian.no_hp.trim())) g.no_hp = 'Nomor HP Indonesia, mis. 081234567890.';
    if (isian.nik.length !== 16) g.nik = 'NIK harus 16 digit.';
    if (isian.kata_sandi.length < 8) g.kata_sandi = 'Minimal 8 karakter.';
    if (isian.ulang !== isian.kata_sandi) g.ulang = 'Kata sandi tidak sama.';
    return g;
  }

  async function kirim(e) {
    e.preventDefault();
    setGalat(null);
    const g = periksa();
    setGalatIsian(g);
    if (Object.keys(g).length) return;
    if (!setuju) {
      setGalat('Centang pernyataan bahwa data yang kamu isi benar.');
      return;
    }
    setMengirim(true);
    try {
      const { ulang: _ulang, ...body } = isian;
      const hasil = await api.post('/daftar', { ...body, nama: body.nama.trim(), email: body.email.trim(), no_hp: body.no_hp.trim() });
      setTerkirimKe(hasil.email);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setMengirim(false);
    }
  }

  async function ulangiEmail() {
    setKirimUlang('mengirim');
    try {
      await api.post('/daftar/kirim-ulang', { email: terkirimKe });
      setKirimUlang('terkirim');
    } catch (err) {
      setKirimUlang(err.message);
    }
  }

  if (terkirimKe) {
    return (
      <TataLetakAkun judul="Cek email kamu" bawah={<>Sudah konfirmasi? <Link to="/masuk">Masuk di sini</Link></>}>
        <Pesan jenis="sukses">
          Pendaftaran berhasil. Kami mengirim tautan konfirmasi ke <strong>{terkirimKe}</strong>. Buka tautan itu untuk mengaktifkan akun, lalu masuk.
        </Pesan>
        <p className="mt-4 text-[13.5px] text-redup">Tidak menerima email? Periksa folder spam, atau kirim ulang.</p>
        <Tombol varian="kedua" className="mt-3 w-full" onClick={ulangiEmail} memuat={kirimUlang === 'mengirim'} disabled={kirimUlang === 'terkirim'}>
          {kirimUlang === 'terkirim' ? 'Email konfirmasi dikirim ulang' : 'Kirim ulang email konfirmasi'}
        </Tombol>
        {kirimUlang && !['mengirim', 'terkirim'].includes(kirimUlang) && <Pesan jenis="galat" className="mt-3">{kirimUlang}</Pesan>}
      </TataLetakAkun>
    );
  }

  return (
    <TataLetakAkun
      judul="Daftar akun masyarakat"
      deskripsi="Untuk meminjam aset dan ruangan Pemerintah Kota Pekanbaru. Pegawai OPD tidak perlu mendaftar: akunnya dibuat oleh Admin OPD."
      bawah={<>Sudah punya akun? <Link to="/masuk">Masuk</Link></>}
    >
      {galat && <Pesan jenis="galat" className="mb-4">{galat}</Pesan>}
      <form onSubmit={kirim} noValidate className="space-y-4">
        <Isian id="nama" label="Nama lengkap (sesuai KTP)" galat={galatIsian.nama}>
          <Masukan id="nama" autoComplete="name" value={isian.nama} onChange={ubah('nama')} galat={galatIsian.nama} />
        </Isian>
        <Isian id="nik" label="NIK" bantuan="16 digit, sesuai KTP. Disimpan terenkripsi dan hanya untuk verifikasi." galat={galatIsian.nik}>
          <Masukan id="nik" inputMode="numeric" autoComplete="off" value={isian.nik} onChange={ubah('nik')} galat={galatIsian.nik} />
        </Isian>
        <Isian id="email" label="Email" galat={galatIsian.email}>
          <Masukan id="email" type="email" inputMode="email" autoComplete="email" value={isian.email} onChange={ubah('email')} galat={galatIsian.email} />
        </Isian>
        <Isian id="no_hp" label="Nomor HP" galat={galatIsian.no_hp}>
          <Masukan id="no_hp" type="tel" inputMode="tel" autoComplete="tel" placeholder="081234567890" value={isian.no_hp} onChange={ubah('no_hp')} galat={galatIsian.no_hp} />
        </Isian>
        <Isian id="kata_sandi" label="Kata sandi" bantuan="Minimal 8 karakter." galat={galatIsian.kata_sandi}>
          <Masukan id="kata_sandi" type="password" autoComplete="new-password" value={isian.kata_sandi} onChange={ubah('kata_sandi')} galat={galatIsian.kata_sandi} />
        </Isian>
        <Isian id="ulang" label="Ulangi kata sandi" galat={galatIsian.ulang}>
          <Masukan id="ulang" type="password" autoComplete="new-password" value={isian.ulang} onChange={ubah('ulang')} galat={galatIsian.ulang} />
        </Isian>
        <KotakCentang
          id="setuju"
          checked={setuju}
          onChange={(e) => setSetuju(e.target.checked)}
          label="Data yang saya isi benar"
          keterangan="Satu NIK hanya untuk satu akun. Akun dipakai atas nama sendiri."
        />
        <Tombol type="submit" className="w-full" memuat={mengirim}>Daftar</Tombol>
      </form>
    </TataLetakAkun>
  );
}
