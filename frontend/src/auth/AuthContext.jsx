import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './konteks.js';
import { supabase } from '../lib/supabase.js';
import { api, aturPenanganSesiHabis } from '../lib/api.js';

// Status login: 'memuat' (cek sesi), 'tamu' (belum login), 'masuk' (profil sudah dimuat).
// Profil berasal dari GET /api/me: { id, nama, email, role, pejabatStruktural, opd, permissions }.

const PESAN_LOGIN = {
  'Invalid login credentials': 'Email atau kata sandi salah.',
  'Email not confirmed': 'Email belum dikonfirmasi. Buka tautan konfirmasi yang dikirim ke email kamu.',
};

export function AuthProvider({ children }) {
  const [status, setStatus] = useState(supabase ? 'memuat' : 'tamu');
  const [profil, setProfil] = useState(null);
  const profilRef = useRef(null);
  useEffect(() => {
    profilRef.current = profil;
  }, [profil]);
  const [delegasiAktif, setDelegasiAktif] = useState(null);
  const [pesan, setPesan] = useState(null); // pesan untuk halaman masuk, mis. "sesi berakhir"
  const permintaanKe = useRef(0);
  const sedangMasuk = useRef(false);

  // Mengembalikan null bila berhasil, atau pesan galat bila akun ditolak backend.
  const muatProfil = useCallback(async () => {
    const ke = ++permintaanKe.current;
    try {
      const me = await api.get('/me');
      let delegasi = null;
      if (me.pejabatStruktural) {
        const daftar = await api.get('/delegasi/saya').catch(() => []);
        delegasi = daftar.find((d) => d.berlaku_hari_ini) ?? null;
      }
      if (ke !== permintaanKe.current) return null; // ada pemuatan yang lebih baru
      setProfil(me);
      setDelegasiAktif(delegasi);
      setStatus('masuk');
      return null;
    } catch (err) {
      if (ke !== permintaanKe.current) return null;
      setProfil(null);
      setStatus('tamu');
      // 401/403/404: akun ditolak (belum diverifikasi, nonaktif, atau belum terdaftar di tabel users) -> keluar.
      // Server mati atau galat 500: sesi dibiarkan, supaya cukup muat ulang halaman setelah server pulih.
      if ([401, 403, 404].includes(err.status)) await supabase?.auth.signOut();
      return err.message || 'Akun tidak dapat digunakan.';
    }
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setStatus('tamu');
      const galat = await muatProfil();
      if (galat) setPesan(galat);
    });
    const { data: langganan } = supabase.auth.onAuthStateChange((event, session) => {
      // Login dari form ditangani masuk(); di sini untuk login dari tab lain
      // (juga dari tautan email: konfirmasi pendaftaran, undangan, atur ulang kata sandi)
      if (['SIGNED_IN', 'PASSWORD_RECOVERY'].includes(event) && session && !sedangMasuk.current && !profilRef.current) {
        muatProfil().then((galat) => galat && setPesan(galat));
      }
      if (event === 'SIGNED_OUT') {
        permintaanKe.current++;
        setProfil(null);
        setDelegasiAktif(null);
        setStatus('tamu');
      }
    });
    return () => langganan.subscription.unsubscribe();
  }, [muatProfil]);

  // Sesi kedaluwarsa saat memakai aplikasi (backend menjawab 401)
  useEffect(() => {
    aturPenanganSesiHabis(() => {
      setPesan('Sesi kamu sudah berakhir. Silakan masuk lagi.');
      supabase?.auth.signOut();
    });
    return () => aturPenanganSesiHabis(null);
  }, []);

  // Selesai setelah profil dari /api/me termuat; melempar Error berisi pesan bila gagal.
  const masuk = useCallback(async (email, kataSandi) => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di frontend/.env.');
    setPesan(null);
    sedangMasuk.current = true;
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: kataSandi });
      if (error) throw new Error(PESAN_LOGIN[error.message] ?? 'Gagal masuk. Coba lagi beberapa saat lagi.');
      const galat = await muatProfil();
      if (galat) throw new Error(galat);
    } finally {
      sedangMasuk.current = false;
    }
  }, [muatProfil]);

  const keluar = useCallback(async () => {
    setPesan(null);
    await supabase?.auth.signOut();
  }, []);

  const nilai = useMemo(() => {
    const izin = new Set(profil?.permissions ?? []);
    return {
      status,
      profil,
      delegasiAktif,
      pesan,
      masuk,
      keluar,
      muatUlangProfil: muatProfil,
      // punyaIzin('a') atau punyaIzin(['a', 'b']) = punya salah satunya
      punyaIzin: (nama) => (Array.isArray(nama) ? nama.some((n) => izin.has(n)) : izin.has(nama)),
    };
  }, [status, profil, delegasiAktif, pesan, masuk, keluar, muatProfil]);

  return <AuthContext.Provider value={nilai}>{children}</AuthContext.Provider>;
}
