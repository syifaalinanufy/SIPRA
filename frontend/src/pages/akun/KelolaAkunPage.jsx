import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/konteks.js';
import { api } from '../../lib/api.js';
import { LABEL_PERAN } from '../../lib/format.js';
import { Dialog, Kartu, KepalaHalaman, Kosong, Lencana, Masukan, Pemutar, Pesan, Pilihan, Tombol } from '../../components/ui.jsx';
import FormAkun from './FormAkun.jsx';

const PER_HALAMAN = 20;

export default function KelolaAkunPage() {
  const { profil } = useAuth();
  const superAdmin = profil.role === 'super_admin';
  const [filter, setFilter] = useState({ q: '', peran: '', opd_id: '', status: '' });
  const [cari, setCari] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [hasil, setHasil] = useState(null);
  const [galat, setGalat] = useState(null);
  const [daftarOpd, setDaftarOpd] = useState([]);
  const [dialog, setDialog] = useState(null); // { akun } untuk ubah, { akun: null } untuk tambah
  const [kabar, setKabar] = useState(null);
  const [sibuk, setSibuk] = useState(null); // id akun yang sedang diproses

  const muat = useCallback(async () => {
    setGalat(null);
    try {
      const params = Object.fromEntries(Object.entries({ ...filter, halaman, per_halaman: PER_HALAMAN }).filter(([, v]) => v !== ''));
      setHasil(await api.get('/akun-pegawai', params));
    } catch (err) {
      setGalat(err.message);
    }
  }, [filter, halaman]);

  useEffect(() => {
    // Mengambil data dari server saat filter atau halaman berubah
    // oxlint-disable-next-line react/set-state-in-effect
    muat();
  }, [muat]);

  useEffect(() => {
    if (superAdmin) api.get('/opd').then(setDaftarOpd).catch(() => setDaftarOpd([]));
  }, [superAdmin]);

  // Pencarian diterapkan 400 ms setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => {
      setHalaman(1);
      setFilter((f) => (f.q === cari.trim() ? f : { ...f, q: cari.trim() }));
    }, 400);
    return () => clearTimeout(t);
  }, [cari]);

  const ubahFilter = (k) => (e) => { setHalaman(1); setFilter((f) => ({ ...f, [k]: e.target.value })); };

  async function ubahStatus(a) {
    const nonaktifkan = a.status === 'aktif';
    if (nonaktifkan && !window.confirm(`Nonaktifkan akun ${a.nama}? Akun ini tidak akan bisa masuk sampai diaktifkan lagi.`)) return;
    setSibuk(a.id);
    setKabar(null);
    try {
      await api.patch(`/akun-pegawai/${a.id}`, { status: nonaktifkan ? 'nonaktif' : 'aktif' });
      setKabar({ jenis: 'sukses', teks: `Akun ${a.nama} ${nonaktifkan ? 'dinonaktifkan' : 'diaktifkan'}.` });
      await muat();
    } catch (err) {
      setKabar({ jenis: 'galat', teks: err.message });
    } finally {
      setSibuk(null);
    }
  }

  async function kirimTautan(a) {
    setSibuk(a.id);
    setKabar(null);
    try {
      const { pesan } = await api.post(`/akun-pegawai/${a.id}/kirim-tautan`);
      setKabar({ jenis: 'sukses', teks: pesan });
    } catch (err) {
      setKabar({ jenis: 'galat', teks: err.message });
    } finally {
      setSibuk(null);
    }
  }

  function selesaiSimpan(akun, baru) {
    setDialog(null);
    setKabar({ jenis: 'sukses', teks: baru ? `Akun ${akun.nama} dibuat. Undangan dikirim ke ${akun.email}.` : `Perubahan akun ${akun.nama} disimpan.` });
    muat();
  }

  const jumlahHalaman = hasil ? Math.max(1, Math.ceil(hasil.total / PER_HALAMAN)) : 1;

  return (
    <>
      <KepalaHalaman
        judul="Akun pengguna"
        deskripsi={superAdmin ? 'Akun pegawai, Admin OPD, dan Kepala OPD di semua OPD.' : `Akun pegawai ${profil.opd?.nama ?? 'OPD kamu'}.`}
        aksi={<Tombol onClick={() => setDialog({ akun: null })}>Tambah akun</Tombol>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Masukan aria-label="Cari nama, email, atau NIP" placeholder="Cari nama, email, atau NIP" value={cari} onChange={(e) => setCari(e.target.value)} />
        {superAdmin && (
          <Pilihan aria-label="Saring peran" value={filter.peran} onChange={ubahFilter('peran')}>
            <option value="">Semua peran</option>
            {['pegawai', 'admin_opd', 'kepala_opd'].map((p) => <option key={p} value={p}>{LABEL_PERAN[p]}</option>)}
          </Pilihan>
        )}
        {superAdmin && (
          <Pilihan aria-label="Saring OPD" value={filter.opd_id} onChange={ubahFilter('opd_id')}>
            <option value="">Semua OPD</option>
            {daftarOpd.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
          </Pilihan>
        )}
        <Pilihan aria-label="Saring status" value={filter.status} onChange={ubahFilter('status')}>
          <option value="">Semua status</option>
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
        </Pilihan>
      </div>

      {kabar && <Pesan jenis={kabar.jenis} className="mb-4">{kabar.teks}</Pesan>}
      {galat && <Pesan jenis="galat" className="mb-4">{galat}</Pesan>}
      {!hasil && !galat && <div className="py-10 text-center text-navy-600"><Pemutar label="Memuat akun…" /></div>}
      {hasil?.items.length === 0 && (
        <Kosong judul={filter.q || filter.peran || filter.opd_id || filter.status ? 'Tidak ada akun yang cocok' : 'Belum ada akun'}>
          {filter.q || filter.peran || filter.opd_id || filter.status ? 'Ubah kata kunci atau saringan.' : 'Tambahkan akun pegawai pertama.'}
        </Kosong>
      )}

      {hasil?.items.length > 0 && (
        <Kartu className="overflow-hidden">
          <ul className="divide-y divide-[#edf0f5]">
            {hasil.items.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{a.nama}</span>
                    <Lencana warna={a.peran === 'kepala_opd' ? 'ungu' : a.peran === 'admin_opd' ? 'biru' : 'abu'}>{LABEL_PERAN[a.peran]}</Lencana>
                    {a.status !== 'aktif' && <Lencana warna="merah">Nonaktif</Lencana>}
                    {a.pejabat_struktural && a.peran !== 'kepala_opd' && <Lencana warna="emas">Pejabat struktural</Lencana>}
                  </p>
                  <p className="mt-0.5 truncate text-[13.5px] text-redup">
                    {[a.email, a.jabatan, superAdmin ? a.opd?.nama : null].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {a.id !== profil.id && (
                  <div className="flex flex-wrap gap-2">
                    <Tombol varian="kedua" className="min-h-10 px-3" onClick={() => setDialog({ akun: a })}>Ubah</Tombol>
                    {a.status === 'aktif' && (
                      <Tombol varian="hantu" className="min-h-10 px-3" disabled={sibuk === a.id} onClick={() => kirimTautan(a)}>Kirim tautan kata sandi</Tombol>
                    )}
                    <Tombol varian={a.status === 'aktif' ? 'bahaya' : 'kedua'} className="min-h-10 px-3" memuat={sibuk === a.id} onClick={() => ubahStatus(a)}>
                      {a.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                    </Tombol>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Kartu>
      )}

      {hasil && hasil.total > PER_HALAMAN && (
        <nav aria-label="Halaman" className="mt-4 flex items-center justify-between gap-3 text-sm">
          <Tombol varian="kedua" disabled={halaman <= 1} onClick={() => setHalaman((h) => h - 1)}>Sebelumnya</Tombol>
          <span className="text-redup">Halaman {halaman} dari {jumlahHalaman} · {hasil.total} akun</span>
          <Tombol varian="kedua" disabled={halaman >= jumlahHalaman} onClick={() => setHalaman((h) => h + 1)}>Berikutnya</Tombol>
        </nav>
      )}

      {dialog && (
        <Dialog judul={dialog.akun ? `Ubah akun ${dialog.akun.nama}` : 'Tambah akun pegawai'} onTutup={() => setDialog(null)}>
          <FormAkun akun={dialog.akun} superAdmin={superAdmin} daftarOpd={daftarOpd} onSelesai={selesaiSimpan} onBatal={() => setDialog(null)} />
        </Dialog>
      )}
    </>
  );
}
