import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/konteks.js";
import { konfigurasiLengkap } from "../lib/supabase.js";
import { Isian, Masukan, Pesan, Tombol } from "../components/ui.jsx";
import TataLetakAkun from "./akun/TataLetakAkun.jsx";
import { tujuanAman } from "../lib/navigasi.js";

export default function MasukPage() {
  const { status, masuk, pesan } = useAuth();
  const [params] = useSearchParams();
  const navigasi = useNavigate();
  const [email, setEmail] = useState("");
  const [kataSandi, setKataSandi] = useState("");
  const [galat, setGalat] = useState(null);
  const [mengirim, setMengirim] = useState(false);
  const tujuan = tujuanAman(params.get("kembali"));

  useEffect(() => {
    if (status === "masuk") navigasi(tujuan, { replace: true });
  }, [status, tujuan, navigasi]);

  async function kirim(e) {
    e.preventDefault();
    setGalat(null);
    if (!email.trim() || !kataSandi) {
      setGalat("Isi email dan kata sandi.");
      return;
    }
    setMengirim(true);
    try {
      await masuk(email, kataSandi); // selesai setelah profil termuat; useEffect di atas berpindah halaman
    } catch (err) {
      setGalat(err.message);
      setMengirim(false);
    }
  }

  const terkonfirmasi = params.get("terkonfirmasi") === "1";

  return (
    <TataLetakAkun
      judul="Masuk ke SIPRA"
      deskripsi="Pakai akun yang terdaftar untuk mengajukan atau mengelola peminjaman."
      bawah={
        <>
          Belum punya akun? <Link to="/daftar">Daftar sebagai masyarakat</Link>
          <span className="mt-1 block">
            Hanya ingin melihat aset? <Link to="/katalog">Buka katalog</Link>{" "}
            tanpa masuk.
          </span>
        </>
      }
    >
      <div className="space-y-3">
        {!konfigurasiLengkap && (
          <Pesan jenis="galat" judul="Frontend belum dikonfigurasi">
            Isi <code>VITE_SUPABASE_URL</code> dan{" "}
            <code>VITE_SUPABASE_ANON_KEY</code> di <code>frontend/.env</code>,
            lalu jalankan ulang <code>npm run dev</code>.
          </Pesan>
        )}
        {terkonfirmasi && !pesan && !galat && (
          <Pesan jenis="sukses">Email sudah dikonfirmasi. Silakan masuk.</Pesan>
        )}
        {pesan && !galat && <Pesan jenis="peringatan">{pesan}</Pesan>}
        {galat && <Pesan jenis="galat">{galat}</Pesan>}
      </div>

      <form onSubmit={kirim} noValidate className="mt-5 space-y-4">
        <Isian id="email" label="Email">
          <Masukan
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Isian>
        <div>
          <Isian id="kata-sandi" label="Kata sandi">
            <Masukan
              id="kata-sandi"
              type="password"
              autoComplete="current-password"
              value={kataSandi}
              onChange={(e) => setKataSandi(e.target.value)}
            />
          </Isian>
          <p className="mt-1.5 text-right text-[13.5px]">
            <Link to="/lupa-kata-sandi">Lupa kata sandi?</Link>
          </p>
        </div>
        <Tombol type="submit" className="w-full" memuat={mengirim}>
          Masuk
        </Tombol>
      </form>
    </TataLetakAkun>
  );
}
