import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA, SUPER_ADMIN } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

const WARGA = '00000000-0000-0000-0000-000000000060';
const ADMIN_KOMINFO = '00000000-0000-0000-0000-000000000061';
const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const warga = sebagai('warga');
const admin = sebagai('token-admin');
const jam = (n) => new Date(Date.UTC(2026, 11, 1, n)).toISOString();

beforeEach(() => {
  resetState();
  seedUmum();
  state.opd[2] = { id: 2, kode: 'KOMINFO', nama: 'Diskominfo' };
  state.tokens.warga = WARGA;
  state.users[WARGA] = { id: WARGA, role_id: 4, opd_id: null, nama: 'Warga', email: 'w@mail', status: 'aktif', pejabat_struktural: false, roles: { nama: 'masyarakat' } };
  state.tokens['admin-kominfo'] = ADMIN_KOMINFO;
  state.users[ADMIN_KOMINFO] = { ...state.users[ADMIN_DISPORA], id: ADMIN_KOMINFO, opd_id: 2 };
  state.permissions[3] = ['laporan.lihat_opd'];
  state.permissions[4] = [];
  state.permissions[5] = ['laporan.lihat_opd'];
  state.tables.notifikasi = [
    { id: 1, user_id: WARGA, judul: 'Lama', pesan: 'a', dibaca: true, created_at: jam(1) },
    { id: 2, user_id: WARGA, judul: 'Tengah', pesan: 'b', dibaca: false, created_at: jam(2) },
    { id: 3, user_id: WARGA, judul: 'Baru', pesan: 'c', dibaca: false, created_at: jam(3) },
    { id: 4, user_id: ADMIN_DISPORA, judul: 'Milik admin', pesan: 'd', dibaca: false, created_at: jam(4) },
  ];
});

describe('Notifikasi', () => {
  it('hanya milik sendiri, terbaru dulu, bisa difilter belum dibaca', async () => {
    const res = await warga(request(app).get('/api/notifikasi'));
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((n) => n.judul)).toEqual(['Baru', 'Tengah', 'Lama']);
    expect(res.body.data.berikutnya).toBeNull();
    const belum = await warga(request(app).get('/api/notifikasi?belum_dibaca=true'));
    expect(belum.body.data.items).toHaveLength(2);
  });

  it('halaman berikutnya memakai cursor "sebelum"', async () => {
    const hal1 = await warga(request(app).get('/api/notifikasi?limit=2'));
    expect(hal1.body.data.items.map((n) => n.id)).toEqual([3, 2]);
    const hal2 = await warga(request(app).get(`/api/notifikasi?limit=2&sebelum=${hal1.body.data.berikutnya}`));
    expect(hal2.body.data.items.map((n) => n.id)).toEqual([1]);
  });

  it('jumlah belum dibaca untuk ikon lonceng', async () => {
    const res = await warga(request(app).get('/api/notifikasi/jumlah'));
    expect(res.body.data).toEqual({ belum_dibaca: 2 });
  });

  it('tandai satu dibaca; notifikasi orang lain 404', async () => {
    expect((await warga(request(app).patch('/api/notifikasi/2/baca'))).status).toBe(200);
    expect(state.tables.notifikasi[1].dibaca).toBe(true);
    expect((await warga(request(app).patch('/api/notifikasi/4/baca'))).status).toBe(404);
    expect(state.tables.notifikasi[3].dibaca).toBe(false);
    expect((await warga(request(app).patch('/api/notifikasi/abc/baca'))).status).toBe(404);
  });

  it('tandai semua dibaca hanya menyentuh milik sendiri', async () => {
    const res = await warga(request(app).post('/api/notifikasi/baca-semua'));
    expect(res.body.data).toEqual({ ditandai: 2 });
    expect(state.tables.notifikasi[3].dibaca).toBe(false);
  });

  it('wajib login; query tidak valid 400', async () => {
    expect((await request(app).get('/api/notifikasi')).status).toBe(401);
    expect((await warga(request(app).get('/api/notifikasi?limit=500'))).status).toBe(400);
  });
});

describe('Laporan peminjaman', () => {
  const p = (id, status, opd, waktu, peminjamOpd = null, jenis = 'publik') => ({
    id, status, jenis_peminjaman: jenis, waktu_mulai: waktu, opd_pemilik_id: opd,
    opd_pemilik: { nama: opd === 1 ? 'Dinas Pemuda dan Olahraga' : 'Diskominfo' },
    peminjam: { opd: peminjamOpd ? { nama: peminjamOpd } : null },
  });
  beforeEach(() => {
    state.tables.peminjaman = [
      p(1, 'selesai', 1, '2026-03-10T02:00:00Z', 'Diskominfo', 'antar_opd'),
      p(2, 'selesai', 1, '2026-03-12T02:00:00Z'),
      p(3, 'ditolak', 1, '2026-04-01T02:00:00Z'),
      p(4, 'menunggu_verifikasi', 1, '2026-04-02T02:00:00Z'),
      p(5, 'draf', 1, '2026-04-03T02:00:00Z'), // draf tidak dihitung
      p(6, 'selesai', 2, '2026-04-04T02:00:00Z'), // OPD lain
      p(7, 'selesai', 1, '2025-12-31T17:30:00Z'), // 1 Jan 2026 pukul 00.30 WIB: masuk
      p(8, 'selesai', 1, '2025-12-31T16:59:00Z'), // 31 Des 2025 pukul 23.59 WIB: di luar periode
    ];
    state.tables.pelanggaran = [
      { id: 1, peminjaman_id: 1, jenis: 'terlambat', dibatalkan: false },
      { id: 2, peminjaman_id: 1, jenis: 'rusak_ringan', dibatalkan: false },
      { id: 3, peminjaman_id: 2, jenis: 'terlambat', dibatalkan: true },
    ];
  });

  it('Admin OPD: hanya OPD sendiri, draf dan di luar periode tidak dihitung', async () => {
    const res = await admin(request(app).get('/api/laporan/peminjaman?dari=2026-01-01&sampai=2026-12-31'));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.total_pengajuan).toBe(5);
    expect(d.per_status).toEqual({ selesai: 3, ditolak: 1, menunggu_verifikasi: 1 });
    expect(d.per_bulan).toEqual({ '2026-01': 1, '2026-03': 2, '2026-04': 2 });
    expect(d.tingkat_persetujuan_persen).toBe(75);
    expect(d.per_opd_pemilik).toBeUndefined();
    expect(d.peminjam_teratas[0]).toEqual({ nama: 'Masyarakat', jumlah: 4 });
    expect(d.pelanggaran).toEqual({ total: 2, per_jenis: { terlambat: 1, rusak_ringan: 1 }, persen_peminjaman_bermasalah: 33.3 });
  });

  it('opd_id dari query diabaikan untuk Admin OPD; Super Admin boleh memilih OPD atau semua', async () => {
    const res = await admin(request(app).get('/api/laporan/peminjaman?dari=2026-01-01&sampai=2026-12-31&opd_id=2'));
    expect(res.body.data.total_pengajuan).toBe(5);
    const sa = sebagai('token-super');
    expect((await sa(request(app).get('/api/laporan/peminjaman?dari=2026-01-01&sampai=2026-12-31&opd_id=2'))).body.data.total_pengajuan).toBe(1);
    const semua = await sa(request(app).get('/api/laporan/peminjaman?dari=2026-01-01&sampai=2026-12-31'));
    expect(semua.body.data.total_pengajuan).toBe(6);
    expect(semua.body.data.per_opd_pemilik).toEqual({ 'Dinas Pemuda dan Olahraga': 5, Diskominfo: 1 });
  });

  it('periode tidak valid 400; tanpa izin 403', async () => {
    expect((await admin(request(app).get('/api/laporan/peminjaman?dari=2026-12-01&sampai=2026-01-01'))).status).toBe(400);
    expect((await admin(request(app).get('/api/laporan/peminjaman?dari=2024-01-01&sampai=2026-12-31'))).status).toBe(400);
    expect((await admin(request(app).get('/api/laporan/peminjaman?dari=01-01-2026'))).status).toBe(400);
    expect((await warga(request(app).get('/api/laporan/peminjaman'))).status).toBe(403);
  });

  it('tanpa periode: tahun berjalan; tanpa data: angka nol, bukan error', async () => {
    state.tables.peminjaman = [];
    const res = await admin(request(app).get('/api/laporan/peminjaman'));
    expect(res.status).toBe(200);
    expect(res.body.data.periode.dari).toMatch(/^\d{4}-01-01$/);
    expect(res.body.data).toMatchObject({ total_pengajuan: 0, tingkat_persetujuan_persen: null });
  });
});
