import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const jawaban = {
  '/laporan/rekap-aset': { total_aset: 148, per_status: { tersedia: 121, dipinjam: 17, perbaikan: 6 }, per_opd: { Dispora: 46, Diskominfo: 38 } },
  '/laporan/peminjaman': {
    periode: { dari: '2026-01-01' }, total_pengajuan: 312, tingkat_persetujuan_persen: 90.6,
    per_status: { menunggu_verifikasi: 9, menunggu_persetujuan: 5, perlu_revisi: 3 },
    per_opd_pemilik: { Diskominfo: 77, Dispora: 141 }, pelanggaran: { total: 14 },
  },
};
vi.mock('../lib/api.js', () => ({ api: { get: vi.fn(async (url) => jawaban[url]) } }));
const { default: RingkasanAngka } = await import('../pages/beranda/RingkasanAngka.jsx');

const kartu = (label) => screen.getByText(label).parentElement;

describe('ringkasan angka di beranda', () => {
  it('menampilkan jumlah aset dan peminjaman', async () => {
    render(<RingkasanAngka semuaOpd={false} />);
    expect(await screen.findByText('148')).toBeInTheDocument();
    expect(kartu('Sedang dipinjam')).toHaveTextContent('17');
    expect(kartu('Menunggu keputusan')).toHaveTextContent('14'); // 9 + 5, revisi tidak dihitung
    expect(kartu('Tingkat persetujuan')).toHaveTextContent('90,6%');
    expect(screen.getByText('Peminjaman tahun 2026')).toBeInTheDocument();
    expect(screen.queryByText('Per OPD')).not.toBeInTheDocument();
  });

  it('Super Admin juga melihat tabel per OPD, urut pengajuan terbanyak', async () => {
    render(<RingkasanAngka semuaOpd />);
    await screen.findByText('Per OPD');
    const baris = screen.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(baris).toEqual(['Dispora46141', 'Diskominfo3877']);
  });
});
