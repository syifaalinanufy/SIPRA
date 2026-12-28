import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

beforeEach(() => {
  resetState();
  seedUmum();
});

describe('authenticate', () => {
  it('menolak request tanpa token dengan 401', async () => {
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body.status).toBe('fail');
  });

  it('menolak token yang tidak valid dengan 401', async () => {
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer token-palsu');
    expect(res.status).toBe(401);
  });

  it('menolak akun yang tidak aktif dengan 403', async () => {
    state.users[ADMIN_DISPORA].status = 'nonaktif';
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer token-admin');
    expect(res.status).toBe(403);
  });

  it('menolak akun Auth yang tidak punya baris di tabel users dengan 403', async () => {
    state.tokens['token-yatim'] = 'id-tanpa-baris';
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer token-yatim');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/me', () => {
  it('mengembalikan profil, OPD, dan izin pengguna', async () => {
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer token-admin');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toMatchObject({
      id: ADMIN_DISPORA,
      role: 'admin_opd',
      opd: { kode: 'DISPORA' },
      permissions: ['aset.lihat', 'pengajuan.verifikasi'],
    });
  });

  it('opd bernilai null untuk akun tanpa OPD (Super Admin)', async () => {
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer token-super');
    expect(res.status).toBe(200);
    expect(res.body.data.opd).toBeNull();
  });
});

describe('authorize (RBAC)', () => {
  it('menolak dengan 403 bila peran tidak punya izin', async () => {
    const res = await request(app)
      .post('/api/opd')
      .set('Authorization', 'Bearer token-admin')
      .send({ kode: 'BARU', nama: 'OPD Baru', jenis_opd: 'dinas' });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('opd.kelola');
  });

  it('meloloskan peran yang punya izin sampai ke validasi', async () => {
    const res = await request(app)
      .post('/api/kategori')
      .set('Authorization', 'Bearer token-super')
      .send({ nama: 'X' }); // sengaja tidak lengkap
    expect(res.status).toBe(400);
  });
});

describe('CORS', () => {
  it('mengizinkan alamat frontend', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('tidak memberi izin ke alamat lain', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://situs-lain.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
