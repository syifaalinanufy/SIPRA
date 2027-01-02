import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/konteks.js';
import Lindungi from '../auth/Lindungi.jsx';
import { menuUntuk } from '../layout/menu.js';
import { tujuanAman } from '../lib/navigasi.js';

function authPalsu({ status = 'masuk', role = 'masyarakat', izin = [], delegasiAktif = null } = {}) {
  const set = new Set(izin);
  return {
    status, delegasiAktif, pesan: null,
    profil: status === 'masuk' ? { id: 'u1', nama: 'Andi Saputra', email: 'a@mail', role, opd: null, permissions: izin } : null,
    punyaIzin: (n) => (Array.isArray(n) ? n.some((x) => set.has(x)) : set.has(n)),
    masuk: async () => {}, keluar: async () => {}, muatUlangProfil: async () => {},
  };
}
const labelMenu = (auth) => menuUntuk(auth).flatMap((k) => k.item.map((i) => i.label));

describe('menu per peran', () => {
  it('masyarakat: beranda, katalog, pengajuan, pelanggaran; tidak ada menu OPD', () => {
    const m = labelMenu(authPalsu({ izin: ['pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal', 'penyelesaian.lapor'] }));
    expect(m).toEqual(['Beranda', 'Katalog aset', 'Pengajuan saya', 'Pelanggaran dan sanksi']);
  });

  it('Kepala OPD melihat pengajuan masuk dan delegasi, bukan serah terima', () => {
    const m = labelMenu(authPalsu({ role: 'kepala_opd', izin: ['aset.lihat', 'aset.tetapkan_kecil', 'pengajuan.setujui', 'delegasi.kelola', 'laporan.lihat_opd'] }));
    expect(m).toEqual(expect.arrayContaining(['Pengajuan masuk', 'Delegasi wewenang', 'Aset dan ruangan', 'Laporan']));
    expect(m).not.toContain('Serah terima');
    expect(m).not.toContain('Pengajuan saya');
  });

  it('pegawai yang sedang Plh. mendapat menu pengajuan masuk', () => {
    const izin = ['pengajuan.buat'];
    expect(labelMenu(authPalsu({ role: 'pegawai', izin }))).not.toContain('Pengajuan masuk');
    expect(labelMenu(authPalsu({ role: 'pegawai', izin, delegasiAktif: { jenis: 'plh' } }))).toContain('Pengajuan masuk');
  });

  it('Super Admin tanpa izin meminjam dan memutuskan: tidak ada menu peminjaman, pengajuan masuk tetap ada', () => {
    const m = labelMenu(authPalsu({ role: 'super_admin', izin: ['laporan.lihat_semua', 'opd.kelola', 'audit_log.lihat'] }));
    expect(m).not.toContain('Pengajuan saya');
    expect(m).toContain('Pengajuan masuk');
    expect(m).toContain('Audit log');
  });
});

function tampilkan(auth, elemen, alamat = '/rahasia') {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[alamat]}>
        <Routes>
          <Route path="/rahasia" element={elemen} />
          <Route path="/masuk" element={<p>halaman masuk</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('<Lindungi>', () => {
  it('tamu dialihkan ke halaman masuk', () => {
    tampilkan(authPalsu({ status: 'tamu' }), <Lindungi><p>isi</p></Lindungi>);
    expect(screen.getByText('halaman masuk')).toBeInTheDocument();
  });

  it('tanpa izin: pesan tidak berizin, isi tidak tampil', () => {
    tampilkan(authPalsu(), <Lindungi izin="serah_terima.proses"><p>isi</p></Lindungi>);
    expect(screen.getByText(/tidak punya akses/)).toBeInTheDocument();
    expect(screen.queryByText('isi')).not.toBeInTheDocument();
  });

  it('izin ATAU syarat terpenuhi: isi tampil', () => {
    const auth = authPalsu({ delegasiAktif: { jenis: 'plh' } });
    tampilkan(auth, <Lindungi izin="pengajuan.setujui" syarat={(a) => Boolean(a.delegasiAktif)}><p>isi</p></Lindungi>);
    expect(screen.getByText('isi')).toBeInTheDocument();
  });
});

describe('tujuan setelah masuk', () => {
  it('hanya alamat di dalam aplikasi', () => {
    expect(tujuanAman('/pengajuan/5')).toBe('/pengajuan/5');
    expect(tujuanAman('https://jahat.example')).toBe('/beranda');
    expect(tujuanAman('//jahat.example')).toBe('/beranda');
    expect(tujuanAman('/\\jahat.example')).toBe('/beranda');
    expect(tujuanAman(null)).toBe('/beranda');
  });
});
