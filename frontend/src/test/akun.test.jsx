import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/konteks.js';

const panggilan = [];
let jawabanGet = {};
vi.mock('../lib/api.js', () => ({
  api: {
    get: vi.fn(async (url, params) => { panggilan.push(['get', url, params]); return jawabanGet[url]; }),
    post: vi.fn(async (url, body) => { panggilan.push(['post', url, body]); return { email: body.email, id: 'x', nama: body.nama }; }),
    patch: vi.fn(async (url, body) => { panggilan.push(['patch', url, body]); return {}; }),
  },
}));
vi.mock('../lib/supabase.js', () => ({ supabase: null, konfigurasiLengkap: false }));
const { default: DaftarPage } = await import('../pages/akun/DaftarPage.jsx');
const { default: KelolaAkunPage } = await import('../pages/akun/KelolaAkunPage.jsx');

beforeEach(() => { panggilan.length = 0; });

describe('halaman daftar', () => {
  const isi = async (u, label, nilai) => u.type(screen.getByLabelText(label), nilai);

  it('memeriksa isian sebelum mengirim', async () => {
    const u = userEvent.setup();
    render(<MemoryRouter><DaftarPage /></MemoryRouter>);
    await isi(u, 'NIK', '12ab34');
    expect(screen.getByLabelText('NIK')).toHaveValue('1234'); // hanya angka
    await u.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(screen.getByText('NIK harus 16 digit.')).toBeInTheDocument();
    expect(screen.getByText('Isi nama lengkap sesuai KTP.')).toBeInTheDocument();
    expect(panggilan).toHaveLength(0);
  });

  it('berhasil: mengirim ke /daftar lalu meminta cek email', async () => {
    const u = userEvent.setup();
    render(<MemoryRouter><DaftarPage /></MemoryRouter>);
    await isi(u, 'Nama lengkap (sesuai KTP)', 'Andi Saputra');
    await isi(u, 'NIK', '1471021205980001');
    await isi(u, 'Email', 'andi@mail.test');
    await isi(u, 'Nomor HP', '081234567890');
    await isi(u, 'Kata sandi', 'rahasia123');
    await isi(u, 'Ulangi kata sandi', 'rahasia123');
    await u.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Centang pernyataan');
    await u.click(screen.getByLabelText(/Data yang saya isi benar/));
    await u.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(await screen.findByText('Cek email kamu')).toBeInTheDocument();
    const [, url, body] = panggilan[0];
    expect(url).toBe('/daftar');
    expect(body).toEqual({ nama: 'Andi Saputra', email: 'andi@mail.test', no_hp: '081234567890', nik: '1471021205980001', kata_sandi: 'rahasia123' });
  });
});

describe('halaman kelola akun', () => {
  const profilAdmin = { id: 'admin', nama: 'Budi', role: 'admin_opd', opd: { id: 1, nama: 'Dispora' }, permissions: ['akun.kelola_internal'] };
  const tampilkan = (profil) => render(
    <AuthContext.Provider value={{ profil, punyaIzin: () => true }}>
      <MemoryRouter><KelolaAkunPage /></MemoryRouter>
    </AuthContext.Provider>,
  );

  beforeEach(() => {
    jawabanGet = {
      '/akun-pegawai': { total: 2, halaman: 1, per_halaman: 20, items: [
        { id: 'admin', nama: 'Budi', email: 'budi@x', peran: 'admin_opd', status: 'aktif', opd: { id: 1 } },
        { id: 'p1', nama: 'Citra Dewi', email: 'citra@x', peran: 'pegawai', status: 'nonaktif', jabatan: 'Staf', opd: { id: 1 } },
      ] },
      '/opd': [{ id: 1, nama: 'Dispora' }],
    };
  });

  it('Admin OPD: tanpa saringan peran/OPD, akun sendiri tanpa tombol, akun nonaktif bisa diaktifkan', async () => {
    const u = userEvent.setup();
    tampilkan(profilAdmin);
    const baris = (await screen.findByText('Citra Dewi')).closest('li');
    expect(screen.queryByLabelText('Saring peran')).not.toBeInTheDocument();
    expect(within(screen.getByText('Budi', { selector: 'span' }).closest('li')).queryByRole('button')).toBeNull();
    await u.click(within(baris).getByRole('button', { name: 'Aktifkan' }));
    expect(panggilan.find((p) => p[0] === 'patch')).toEqual(['patch', '/akun-pegawai/p1', { status: 'aktif' }]);
  });

  it('form tambah milik Admin OPD hanya membuat pegawai', async () => {
    const u = userEvent.setup();
    tampilkan(profilAdmin);
    await screen.findByText('Citra Dewi');
    await u.click(screen.getByRole('button', { name: 'Tambah akun' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Peran')).not.toBeInTheDocument();
    await u.type(within(dialog).getByLabelText('Nama lengkap'), 'Fitri Handayani');
    await u.type(within(dialog).getByLabelText('Email'), 'fitri@pekanbaru.go.id');
    await u.click(within(dialog).getByRole('button', { name: 'Tambah dan kirim undangan' }));
    const kirim = panggilan.find((p) => p[0] === 'post');
    expect(kirim[1]).toBe('/akun-pegawai');
    expect(kirim[2]).toMatchObject({ nama: 'Fitri Handayani', email: 'fitri@pekanbaru.go.id', peran: 'pegawai' });
    expect(kirim[2]).not.toHaveProperty('opd_id');
  });
});
