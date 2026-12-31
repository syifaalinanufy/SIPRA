import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';

import('./helpers/fakeSupabase.js'); // pastikan modul ter-resolve sebelum vi.mock dibaca Vitest
import { vi } from 'vitest';
vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));

const { state, resetState, seedUmum, ADMIN_DISPORA, SUPER_ADMIN } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

// seedUmum: token-admin = Admin OPD 1 (Dispora), token-super = Super Admin.
const ADMIN_KOMINFO = '00000000-0000-0000-0000-000000000003';
const PEMINJAM = '00000000-0000-0000-0000-000000000005'; // masyarakat, user_id di pelanggaran
const PEMINJAM_LAIN = '00000000-0000-0000-0000-000000000006';

const IZIN_ADMIN = ['aset.lihat', 'aset.catat_pemeliharaan', 'penyelesaian.verifikasi', 'penyelesaian.perpanjang'];
const IZIN_PEMINJAM = ['penyelesaian.lapor'];

function buatAset(id, opdId, extra = {}) {
  return { id, opd_id: opdId, status: 'perbaikan', kondisi: 'rusak_ringan', ...extra };
}

function buatPelanggaran(id, extra = {}) {
  return {
    id,
    peminjaman_id: 1,
    detail_peminjaman_id: 1,
    user_id: PEMINJAM,
    jenis: 'rusak_ringan',
    bentuk_penyelesaian: 'perbaikan',
    status_penyelesaian: 'menunggu_penyelesaian',
    tenggat: '2099-01-01', // jauh di masa depan secara default, supaya tidak "lewat tenggat" kecuali di-override
    perpanjangan_hingga: null,
    // Field embed, ditaruh literal karena fake harness tidak menghitung join sungguhan.
    detail_peminjaman: { aset: { id: 10, opd_id: 1, nama: 'Proyektor', kondisi: 'rusak_ringan', status: 'perbaikan' } },
    peminjaman: { opd_pemilik_id: 1 },
    ...extra,
  };
}

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = IZIN_ADMIN; // admin_opd
  state.permissions[4] = IZIN_PEMINJAM; // masyarakat
  state.permissions[5] = IZIN_ADMIN; // super_admin

  state.tokens['token-kominfo'] = ADMIN_KOMINFO;
  state.tokens['token-peminjam'] = PEMINJAM;
  state.tokens['token-peminjam-lain'] = PEMINJAM_LAIN;
  state.users[ADMIN_KOMINFO] = {
    id: ADMIN_KOMINFO, role_id: 3, opd_id: 2, nama: 'Admin Kominfo', email: 'a@kominfo', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'admin_opd' },
  };
  state.users[PEMINJAM] = {
    id: PEMINJAM, role_id: 4, opd_id: null, nama: 'Peminjam', email: 'p@mail', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'masyarakat' },
  };
  state.users[PEMINJAM_LAIN] = {
    id: PEMINJAM_LAIN, role_id: 4, opd_id: null, nama: 'Peminjam Lain', email: 'p2@mail', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'masyarakat' },
  };

  state.tables.aset = [buatAset(10, 1)];
  state.tables.pelanggaran = [buatPelanggaran(1)];
  state.tables.laporan_penyelesaian = [];
  state.tables.pemeliharaan = [];
  state.tables.pengaturan_sanksi = [{ id: 1, maks_perpanjangan_hari: 10 }];
});

// ================= PEMELIHARAAN RUTIN =================

describe('POST /api/pemeliharaan', () => {
  it('Admin OPD bisa mencatat pemeliharaan untuk aset miliknya', async () => {
    const res = await request(app)
      .post('/api/pemeliharaan')
      .set('Authorization', 'Bearer token-admin')
      .send({ aset_id: 10, deskripsi: 'Servis rutin AC' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('dijadwalkan');
    expect(res.body.data.pelaksana).toBe('opd');
  });

  it('Admin OPD lain DITOLAK mencatat pemeliharaan untuk aset bukan miliknya', async () => {
    const res = await request(app)
      .post('/api/pemeliharaan')
      .set('Authorization', 'Bearer token-kominfo')
      .send({ aset_id: 10, deskripsi: 'Coba-coba' });

    expect(res.status).toBe(403);
  });
});

describe('PATCH /api/pemeliharaan/:id/status', () => {
  it('menandai selesai mengembalikan aset jadi tersedia & kondisi baik', async () => {
    state.tables.pemeliharaan = [{ id: 1, aset_id: 10, pelanggaran_id: null, status: 'proses', deskripsi: 'x' }];

    const res = await request(app)
      .patch('/api/pemeliharaan/1/status')
      .set('Authorization', 'Bearer token-admin')
      .send({ status: 'selesai' });

    expect(res.status).toBe(200);
    const aset = state.tables.aset.find((a) => a.id === 10);
    expect(aset.status).toBe('tersedia');
    expect(aset.kondisi).toBe('baik');
  });
});

// ================= TANGGUNG JAWAB BARANG =================

describe('POST /api/pelanggaran/:id/penyelesaian (lapor)', () => {
  it('peminjam yang bersangkutan bisa lapor penyelesaian (dengan bukti)', async () => {
    const res = await request(app)
      .post('/api/pelanggaran/1/penyelesaian')
      .set('Authorization', 'Bearer token-peminjam')
      .field('keterangan', 'Sudah diperbaiki di bengkel resmi')
      .attach('bukti', Buffer.from('%PDF'), { filename: 'nota servis (asli).pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('menunggu_verifikasi');
    expect(res.body.data.bukti_path).toMatch(/^1\/\d+-nota-servis-asli-.pdf$/);
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('sudah_lapor');
  });

  it('peminjam LAIN ditolak melapor penyelesaian pelanggaran yang bukan miliknya', async () => {
    const res = await request(app)
      .post('/api/pelanggaran/1/penyelesaian')
      .set('Authorization', 'Bearer token-peminjam-lain')
      .send({ keterangan: 'Coba klaim punya orang lain' });

    expect(res.status).toBe(403);
  });

  it('ditolak kalau sudah lewat tenggat', async () => {
    state.tables.pelanggaran[0].tenggat = '2000-01-01'; // sudah lewat jauh

    const res = await request(app)
      .post('/api/pelanggaran/1/penyelesaian')
      .set('Authorization', 'Bearer token-peminjam')
      .send({ keterangan: 'Terlambat lapor' });

    expect(res.status).toBe(409);
  });

  it('ditolak kalau sudah selesai diverifikasi sebelumnya', async () => {
    state.tables.pelanggaran[0].status_penyelesaian = 'selesai';

    const res = await request(app)
      .post('/api/pelanggaran/1/penyelesaian')
      .set('Authorization', 'Bearer token-peminjam')
      .send({ keterangan: 'Lapor lagi' });

    expect(res.status).toBe(409);
  });
});

describe('PATCH /api/pelanggaran/:id/penyelesaian/:laporanId (verifikasi)', () => {
  beforeEach(() => {
    state.tables.laporan_penyelesaian = [
      { id: 1, pelanggaran_id: 1, keterangan: 'sudah diperbaiki', status: 'menunggu_verifikasi', bukti_path: null },
    ];
  });

  it('Admin OPD penanggung jawab bisa menerima laporan, aset kembali tersedia', async () => {
    const res = await request(app)
      .patch('/api/pelanggaran/1/penyelesaian/1')
      .set('Authorization', 'Bearer token-admin')
      .send({ status: 'diterima' });

    expect(res.status).toBe(200);
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('selesai');
    const aset = state.tables.aset.find((a) => a.id === 10);
    expect(aset.status).toBe('tersedia');
    expect(state.tables.pemeliharaan.length).toBe(1); // sesi pemeliharaan tercatat otomatis
  });

  it('Admin OPD LAIN (bukan pemilik aset) ditolak memverifikasi', async () => {
    const res = await request(app)
      .patch('/api/pelanggaran/1/penyelesaian/1')
      .set('Authorization', 'Bearer token-kominfo')
      .send({ status: 'diterima' });

    expect(res.status).toBe(403);
  });

  it('penolakan mengembalikan status ke menunggu_penyelesaian supaya bisa lapor ulang', async () => {
    const res = await request(app)
      .patch('/api/pelanggaran/1/penyelesaian/1')
      .set('Authorization', 'Bearer token-admin')
      .send({ status: 'ditolak', catatan_verifikasi: 'Bukti kurang jelas' });

    expect(res.status).toBe(200);
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('menunggu_penyelesaian');
  });

  it('tidak bisa verifikasi laporan yang sama dua kali', async () => {
    state.tables.laporan_penyelesaian[0].status = 'diterima'; // sudah diverifikasi sebelumnya

    const res = await request(app)
      .patch('/api/pelanggaran/1/penyelesaian/1')
      .set('Authorization', 'Bearer token-admin')
      .send({ status: 'diterima' });

    expect(res.status).toBe(409);
  });
});

describe('PATCH /api/pelanggaran/:id/perpanjangan', () => {
  it('Admin OPD bisa memberi perpanjangan dalam batas hari maksimal', async () => {
    const res = await request(app)
      .patch('/api/pelanggaran/1/perpanjangan')
      .set('Authorization', 'Bearer token-admin')
      .send({ hari: 5, alasan_perpanjangan: 'Menunggu sparepart' });

    expect(res.status).toBe(200);
    expect(res.body.data.perpanjangan_hingga).toBeTruthy();
  });

  it('ditolak kalau melebihi batas maksimal hari perpanjangan', async () => {
    const res = await request(app)
      .patch('/api/pelanggaran/1/perpanjangan')
      .set('Authorization', 'Bearer token-admin')
      .send({ hari: 999, alasan_perpanjangan: 'Kelamaan' });

    expect(res.status).toBe(400);
  });

  it('ditolak kalau sudah pernah diperpanjang sebelumnya (maksimal 1x)', async () => {
    state.tables.pelanggaran[0].perpanjangan_hingga = '2099-02-01';

    const res = await request(app)
      .patch('/api/pelanggaran/1/perpanjangan')
      .set('Authorization', 'Bearer token-admin')
      .send({ hari: 5, alasan_perpanjangan: 'Coba lagi' });

    expect(res.status).toBe(409);
  });
});

// ================= PERBAIKAN: tenggat, bukti, status, verifikasi sendiri =================

const kirimLaporan = (token = 'token-peminjam') => request(app)
  .post('/api/pelanggaran/1/penyelesaian')
  .set('Authorization', `Bearer ${token}`)
  .field('keterangan', 'Sudah diperbaiki')
  .attach('bukti', Buffer.from('%PDF'), { filename: 'nota.pdf', contentType: 'application/pdf' });
const tanggalWib = (hariLagi) => new Date(Date.now() + 7 * 3600000 + hariLagi * 86400000).toISOString().slice(0, 10);

describe('Lapor penyelesaian: aturan tambahan', () => {
  it('tanpa bukti ditolak 400, bukan error 500 dari database', async () => {
    const res = await request(app)
      .post('/api/pelanggaran/1/penyelesaian')
      .set('Authorization', 'Bearer token-peminjam')
      .send({ keterangan: 'Tanpa bukti' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Bukti');
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('menunggu_penyelesaian');
  });

  it('tenggat berlaku sampai akhir hari WIB: hari ini masih boleh melapor', async () => {
    state.tables.pelanggaran[0].tenggat = tanggalWib(0);
    expect((await kirimLaporan()).status).toBe(201);
  });

  it('tidak bisa melapor lagi selama laporan sebelumnya menunggu verifikasi', async () => {
    expect((await kirimLaporan()).status).toBe(201);
    const res = await kirimLaporan();
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('menunggu verifikasi');
    expect(state.tables.laporan_penyelesaian).toHaveLength(1);
  });

  it('pelanggaran yang dialihkan, lewat tenggat, atau dibatalkan tidak bisa dilaporkan', async () => {
    state.tables.pelanggaran[0].status_penyelesaian = 'dialihkan';
    expect((await kirimLaporan()).status).toBe(409);
    state.tables.pelanggaran[0].status_penyelesaian = 'lewat_tenggat';
    expect((await kirimLaporan()).status).toBe(409);
    Object.assign(state.tables.pelanggaran[0], { status_penyelesaian: 'menunggu_penyelesaian', dibatalkan: true });
    expect((await kirimLaporan()).status).toBe(409);
  });
});

describe('Verifikasi penyelesaian: aturan tambahan', () => {
  beforeEach(() => {
    state.tables.pelanggaran[0].status_penyelesaian = 'sudah_lapor';
    state.tables.laporan_penyelesaian = [
      { id: 1, pelanggaran_id: 1, status: 'menunggu_verifikasi', bukti_path: '1/nota.pdf', dilaporkan_at: new Date().toISOString() },
    ];
    state.tables.audit_log = [];
  });
  const verifikasi = (status, token = 'token-admin') => request(app)
    .patch('/api/pelanggaran/1/penyelesaian/1')
    .set('Authorization', `Bearer ${token}`)
    .send({ status });

  it('dilaporkan sebelum tenggat tapi diverifikasi sesudahnya tetap dianggap tepat waktu', async () => {
    Object.assign(state.tables.pelanggaran[0], { tenggat: '2026-01-10' });
    state.tables.laporan_penyelesaian[0].dilaporkan_at = '2026-01-10T16:00:00Z'; // 23.00 WIB hari tenggat
    expect((await verifikasi('diterima')).status).toBe(200);
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('selesai');
  });

  it('dilaporkan sesudah tenggat (lewat tengah malam WIB) menjadi lewat_tenggat', async () => {
    Object.assign(state.tables.pelanggaran[0], { tenggat: '2026-01-10' });
    state.tables.laporan_penyelesaian[0].dilaporkan_at = '2026-01-10T17:30:00Z'; // 00.30 WIB keesokan hari
    await verifikasi('diterima');
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBe('lewat_tenggat');
  });

  it('Admin OPD tidak bisa memverifikasi pelanggarannya sendiri, Super Admin juga tidak', async () => {
    state.tables.pelanggaran[0].user_id = ADMIN_DISPORA;
    expect((await verifikasi('diterima')).status).toBe(403);
    state.tables.pelanggaran[0].user_id = SUPER_ADMIN;
    expect((await verifikasi('diterima', 'token-super')).status).toBe(403);
    expect(state.tables.laporan_penyelesaian[0].status).toBe('menunggu_verifikasi');
  });

  it('audit_log menyimpan status lama dan baru', async () => {
    await verifikasi('ditolak');
    expect(state.tables.audit_log.at(-1)).toMatchObject({
      aksi: 'verifikasi_penyelesaian',
      data_lama: { laporan: { status: 'menunggu_verifikasi' }, status_penyelesaian: 'sudah_lapor' },
      data_baru: expect.objectContaining({ status: 'ditolak', status_penyelesaian: 'menunggu_penyelesaian' }),
    });
  });
});

describe('Perpanjangan: aturan tambahan', () => {
  const perpanjang = () => request(app)
    .patch('/api/pelanggaran/1/perpanjangan')
    .set('Authorization', 'Bearer token-admin')
    .send({ hari: 5, alasan_perpanjangan: 'Menunggu sparepart' });

  it('tidak untuk yang sudah lewat tenggat, dialihkan, selesai, atau dibatalkan', async () => {
    for (const status of ['lewat_tenggat', 'dialihkan', 'selesai']) {
      state.tables.pelanggaran[0].status_penyelesaian = status;
      expect((await perpanjang()).status).toBe(409);
    }
    Object.assign(state.tables.pelanggaran[0], { status_penyelesaian: 'menunggu_penyelesaian', dibatalkan: true });
    expect((await perpanjang()).status).toBe(409);
  });

  it('boleh saat laporan menunggu verifikasi; tenggat baru = tenggat awal + hari', async () => {
    Object.assign(state.tables.pelanggaran[0], { status_penyelesaian: 'sudah_lapor', tenggat: '2099-01-01' });
    const res = await perpanjang();
    expect(res.status).toBe(200);
    expect(res.body.data.perpanjangan_hingga).toBe('2099-01-06');
  });
});
