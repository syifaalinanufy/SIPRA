import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

// seedUmum: token-admin = Admin OPD 1 (Dispora), token-super = Super Admin.
// Di sini ditambah Admin OPD 2 (Diskominfo) dan satu akun masyarakat.
const ADMIN_KOMINFO = '00000000-0000-0000-0000-000000000003';
const WARGA = '00000000-0000-0000-0000-000000000005';
const IZIN_ADMIN = ['aset.lihat', 'aset.tambah', 'aset.ubah', 'aset.hapus', 'aset.atur_akses', 'aset.blokir_jadwal'];

const kategori = { id: 1, nama: 'Proyektor', jenis: 'aset', tipe_detail: 'umum', parent_id: null };
const buatAset = (id, opdId, extra = {}) => ({
  id, opd_id: opdId, kategori_id: 1, kode_aset: `AST-000${id}`, kode_inventaris: `INV-${id}`,
  nama: `Aset ${id}`, jenis: 'aset', status: 'tersedia', kondisi: 'baik', tingkat_akses: 'publik',
  semua_opd: false, cukup_admin: false, kategori, opd: { id: opdId, kode: `OPD${opdId}`, nama: `OPD ${opdId}` },
  ruangan_detail: null, kendaraan_detail: null, aset_foto: [], akses_opd: [{ opd_id: 1 }], ...extra,
});

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = IZIN_ADMIN;
  state.permissions[5] = [...IZIN_ADMIN, 'opd.kelola', 'kategori.kelola'];
  state.permissions[4] = ['aset.lihat', 'pengajuan.buat'];
  state.tokens['token-kominfo'] = ADMIN_KOMINFO;
  state.tokens['token-warga'] = WARGA;
  state.users[ADMIN_KOMINFO] = {
    id: ADMIN_KOMINFO, role_id: 3, opd_id: 2, nama: 'Admin Kominfo', email: 'a@kominfo', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'admin_opd' },
  };
  state.users[WARGA] = {
    id: WARGA, role_id: 4, opd_id: null, nama: 'Warga', email: 'w@mail', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'masyarakat' },
  };
  state.tables.aset = [buatAset(1, 1), buatAset(2, 2)];
  state.tables.blokir_jadwal = [
    { id: 1, aset_id: 1, mulai: '2027-01-10T00:00:00Z', selesai: '2027-01-11T00:00:00Z', alasan: 'Servis AC' },
    { id: 2, aset_id: 2, mulai: '2027-01-10T00:00:00Z', selesai: '2027-01-11T00:00:00Z', alasan: 'Rapat' },
  ];
  state.tables.aset_foto = [{ id: 1, aset_id: 1, path: '1/a.jpg' }, { id: 2, aset_id: 2, path: '2/b.jpg' }];
  state.tables.akses_opd = [];
  state.tables.detail_peminjaman = [];
  state.tables.audit_log = [];
});

const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const dispora = sebagai('token-admin');
const warga = sebagai('token-warga');

describe('batas data per OPD (aturan bisnis #2)', () => {
  it('akun masyarakat tidak bisa membuka daftar aset pengelolaan', async () => {
    const res = await warga(request(app).get('/api/aset'));
    expect(res.status).toBe(403);
  });

  it('daftar aset Admin OPD hanya berisi aset OPD-nya', async () => {
    const res = await dispora(request(app).get('/api/aset'));
    expect(res.status).toBe(200);
    expect(res.body.data.map((a) => a.id)).toEqual([1]);
  });

  it('detail aset OPD lain ditolak 403', async () => {
    expect((await dispora(request(app).get('/api/aset/2'))).status).toBe(403);
    expect((await dispora(request(app).get('/api/aset/1'))).status).toBe(200);
    expect((await warga(request(app).get('/api/aset/1'))).status).toBe(403);
  });

  it('Super Admin bisa membuka aset OPD mana pun', async () => {
    expect((await sebagai('token-super')(request(app).get('/api/aset/2'))).status).toBe(200);
  });
});

describe('PATCH /api/aset/:id/status', () => {
  it('masyarakat tidak bisa mengubah status aset', async () => {
    const res = await warga(request(app).patch('/api/aset/1/status').send({ status: 'nonaktif' }));
    expect(res.status).toBe(403);
    expect(state.tables.aset[0].status).toBe('tersedia');
  });

  it('Admin OPD lain tidak bisa mengubah status aset', async () => {
    const res = await sebagai('token-kominfo')(request(app).patch('/api/aset/1/status').send({ status: 'nonaktif' }));
    expect(res.status).toBe(403);
  });

  it('Admin OPD pemilik bisa, dan tercatat di audit_log', async () => {
    const res = await dispora(request(app).patch('/api/aset/1/status').send({ status: 'perbaikan' }));
    expect(res.status).toBe(200);
    expect(state.tables.aset[0].status).toBe('perbaikan');
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'ubah_status', data_lama: { status: 'tersedia' } });
  });

  it('Admin OPD tidak bisa memindahkan aset ke OPD lain', async () => {
    const res = await dispora(request(app).patch('/api/aset/1').send({ opd_id: 2 }));
    expect(res.status).toBe(403);
    expect(state.tables.aset[0].opd_id).toBe(1);
  });
});

describe('akses OPD dan blokir jadwal milik OPD lain', () => {
  it('tidak bisa mengubah whitelist aset OPD lain', async () => {
    const res = await dispora(request(app).patch('/api/aset/2/akses-opd').send({ semua_opd: true }));
    expect(res.status).toBe(403);
  });

  it('tidak bisa membuat blokir jadwal di aset OPD lain', async () => {
    const res = await dispora(request(app).post('/api/aset/2/blokir-jadwal')
      .send({ mulai: '2027-02-01T00:00:00Z', selesai: '2027-02-02T00:00:00Z' }));
    expect(res.status).toBe(403);
    expect(state.tables.blokir_jadwal).toHaveLength(2);
  });

  it('tidak bisa menghapus blokir aset lain lewat URL aset sendiri', async () => {
    const res = await dispora(request(app).delete('/api/aset/1/blokir-jadwal/2'));
    expect(res.status).toBe(404);
    expect(state.tables.blokir_jadwal).toHaveLength(2);
  });

  it('menghapus blokir sendiri berhasil dan tercatat di audit_log', async () => {
    const res = await dispora(request(app).delete('/api/aset/1/blokir-jadwal/1'));
    expect(res.status).toBe(200);
    expect(state.tables.blokir_jadwal.map((b) => b.id)).toEqual([2]);
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'hapus_blokir_jadwal', data_lama: { alasan: 'Servis AC' } });
  });

  it('daftar blokir jadwal aset OPD lain ditolak', async () => {
    expect((await dispora(request(app).get('/api/aset/2/blokir-jadwal'))).status).toBe(403);
  });
});

describe('foto aset', () => {
  it('tidak bisa menghapus foto aset lain lewat URL aset sendiri', async () => {
    const res = await dispora(request(app).delete('/api/aset/1/foto/2'));
    expect(res.status).toBe(404);
    expect(state.storage).toHaveLength(0);
  });

  it('tidak bisa mengunggah foto ke aset OPD lain', async () => {
    const res = await dispora(request(app).post('/api/aset/2/foto')
      .attach('foto', Buffer.from('x'), { filename: 'a.jpg', contentType: 'image/jpeg' }));
    expect(res.status).toBe(403);
  });

  it('file selain gambar ditolak 400', async () => {
    const res = await dispora(request(app).post('/api/aset/1/foto')
      .attach('foto', Buffer.from('x'), { filename: 'a.pdf', contentType: 'application/pdf' }));
    expect(res.status).toBe(400);
  });

  it('nama file dibersihkan sebelum disimpan', async () => {
    const res = await dispora(request(app).post('/api/aset/1/foto')
      .attach('foto', Buffer.from('x'), { filename: '../../rahasia foto.png', contentType: 'image/png' }));
    expect(res.status).toBe(201);
    const path = state.storage.at(-1).path;
    expect(path).toMatch(/^1\/\d+-rahasia-foto\.png$/);
  });
});

describe('katalog dan ketersediaan tidak membocorkan data internal', () => {
  it('katalog publik tidak berisi whitelist, kode inventaris, atau semua_opd', async () => {
    const res = await request(app).get('/api/aset/katalog');
    expect(res.status).toBe(200);
    for (const a of res.body.data) {
      expect(a.akses_opd).toBeUndefined();
      expect(a.kode_inventaris).toBeUndefined();
      expect(a.semua_opd).toBeUndefined();
    }
  });

  it('pengelola tetap melihat kolom internal di katalog', async () => {
    const res = await dispora(request(app).get('/api/aset/katalog'));
    const milikSendiri = res.body.data.find((a) => a.id === 1);
    expect(milikSendiri.kode_inventaris).toBe('INV-1');
    expect(milikSendiri.akses_opd).toBeUndefined();
  });

  it('cek ketersediaan oleh non-pengelola tidak menampilkan nomor pengajuan dan alasan blokir', async () => {
    state.tables.detail_peminjaman.push({
      aset_id: 2,
      peminjaman: { id: 9, nomor: 'PJM-2027-0009', status: 'disetujui', waktu_mulai: '2027-01-10T02:00:00Z', waktu_selesai: '2027-01-10T04:00:00Z' },
    });
    const res = await dispora(request(app).get('/api/aset/2/ketersediaan?mulai=2027-01-10T01:00:00Z&selesai=2027-01-10T05:00:00Z'));
    expect(res.status).toBe(200);
    expect(res.body.data.tersedia).toBe(false);
    expect(res.body.data.bentrok_peminjaman[0]).toEqual({ waktu_mulai: '2027-01-10T02:00:00Z', waktu_selesai: '2027-01-10T04:00:00Z' });
    expect(res.body.data.bentrok_blokir_jadwal[0].alasan).toBeUndefined();
  });

  it('format waktu yang salah ditolak 400', async () => {
    const res = await dispora(request(app).get('/api/aset/1/ketersediaan?mulai=besok&selesai=lusa'));
    expect(res.status).toBe(400);
  });
});
