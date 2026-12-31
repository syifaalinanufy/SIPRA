import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

// Modul Laporan (Modul 1): rekap aset dan tingkat pemakaian.
const admin = (r) => r.set('Authorization', 'Bearer token-admin');

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = ['laporan.lihat_opd'];
  state.permissions[5] = ['laporan.lihat_opd'];
  state.tables.aset = [
    { id: 1, kode_aset: 'AST-1', nama: 'Aula', opd_id: 1 },
    { id: 2, kode_aset: 'AST-2', nama: 'Proyektor', opd_id: 1 },
    { id: 3, kode_aset: 'AST-3', nama: 'Mobil Kominfo', opd_id: 2 },
  ];
  const d = (id, asetId, status) => ({ id, aset_id: asetId, peminjaman: { status } });
  state.tables.detail_peminjaman = [
    d(1, 1, 'selesai'), d(2, 1, 'dipinjam'), d(3, 1, 'menunggu_penyelesaian'),
    d(4, 1, 'batal'), d(5, 1, 'ditolak'), d(6, 1, 'draf'), d(7, 1, 'kedaluwarsa'), d(8, 1, 'menunggu_verifikasi'),
    d(9, 2, 'selesai'), d(10, 2, 'disetujui'),
    d(11, 3, 'selesai'),
  ];
});

describe('GET /api/laporan/tingkat-pemakaian', () => {
  it('hanya menghitung peminjaman yang asetnya benar-benar dipakai', async () => {
    const res = await admin(request(app).get('/api/laporan/tingkat-pemakaian'));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { aset_id: 1, kode_aset: 'AST-1', nama: 'Aula', jumlah_dipinjam: 3 },
      { aset_id: 2, kode_aset: 'AST-2', nama: 'Proyektor', jumlah_dipinjam: 1 },
    ]);
  });

  it('Super Admin melihat semua OPD', async () => {
    const res = await request(app).get('/api/laporan/tingkat-pemakaian').set('Authorization', 'Bearer token-super');
    expect(res.body.data.map((a) => a.aset_id)).toEqual([1, 2, 3]);
  });

  it('tanpa izin laporan ditolak', async () => {
    state.permissions[3] = [];
    expect((await admin(request(app).get('/api/laporan/tingkat-pemakaian'))).status).toBe(403);
  });
});
