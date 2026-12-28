import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

beforeEach(() => {
  resetState();
  seedUmum();
  state.tables.kategori = [
    { id: 1, parent_id: null, nama: 'Kendaraan', jenis: 'aset', tipe_detail: 'kendaraan', aktif: true },
    { id: 2, parent_id: 1, nama: 'Bus', jenis: 'aset', tipe_detail: 'kendaraan', aktif: true },
    { id: 3, parent_id: null, nama: 'Ruangan', jenis: 'ruangan', tipe_detail: 'ruangan', aktif: true },
  ];
  state.tables.aset = [{ id: 10, kategori_id: 3 }];
});

const sebagaiSuper = (r) => r.set('Authorization', 'Bearer token-super');

describe('kategori', () => {
  it('GET mengembalikan bentuk pohon', async () => {
    const res = await sebagaiSuper(request(app).get('/api/kategori'));
    expect(res.status).toBe(200);
    const kendaraan = res.body.data.find((k) => k.nama === 'Kendaraan');
    expect(kendaraan.children.map((c) => c.nama)).toEqual(['Bus']);
  });

  it('tidak bisa menghapus kategori yang masih punya subkategori (409)', async () => {
    const res = await sebagaiSuper(request(app).delete('/api/kategori/1'));
    expect(res.status).toBe(409);
  });

  it('tidak bisa menghapus kategori yang masih dipakai aset (409)', async () => {
    const res = await sebagaiSuper(request(app).delete('/api/kategori/3'));
    expect(res.status).toBe(409);
  });

  it('kategori yang tidak ada mengembalikan 404', async () => {
    const res = await sebagaiSuper(request(app).get('/api/kategori/99'));
    expect(res.status).toBe(404);
  });
});
