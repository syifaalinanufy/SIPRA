import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

// Logika blokir (trigger akumulasi, proses harian, pembatalan) ada di fungsi database dan diuji
// langsung di PostgreSQL. Di sini yang diuji: siapa boleh apa, dan data yang dikirim/ditampilkan.
const WARGA = '00000000-0000-0000-0000-000000000030';
const ADMIN_KOMINFO = '00000000-0000-0000-0000-000000000031';
const besok = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
const kemarin = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

function user(id, token, roleId, role, opdId) {
  state.tokens[token] = id;
  state.users[id] = { id, role_id: roleId, opd_id: opdId, nama: token, email: `${token}@mail`, status: 'aktif',
    pejabat_struktural: false, roles: { nama: role } };
}

const pmDispora = { id: 1, nomor: 'PJM-2027-00001', nama_kegiatan: 'Seminar', opd_pemilik_id: 1 };
const pmKominfo = { id: 2, nomor: 'PJM-2027-00002', nama_kegiatan: 'Rapat', opd_pemilik_id: 2 };

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = ['pelanggaran.catat', 'pelanggaran.batalkan'];
  state.permissions[4] = ['pengajuan.buat'];
  state.permissions[5] = ['sanksi.kelola_pengaturan', 'pelanggaran.catat', 'pelanggaran.batalkan'];
  user(WARGA, 'warga', 4, 'masyarakat', null);
  user(ADMIN_KOMINFO, 'admin-kominfo', 3, 'admin_opd', 2);
  state.tables.audit_log = [];
  state.tables.pelanggaran = [
    { id: 1, peminjaman_id: 1, user_id: WARGA, jenis: 'terlambat', status_penyelesaian: 'tidak_perlu', dibatalkan: false,
      created_at: '2027-01-02T00:00:00Z', peminjaman: pmDispora },
    { id: 2, peminjaman_id: 1, user_id: WARGA, jenis: 'rusak_berat', status_penyelesaian: 'menunggu_penyelesaian',
      tenggat: '2027-01-22', dibatalkan: false, created_at: '2027-01-02T00:00:00Z', peminjaman: pmDispora },
    { id: 3, peminjaman_id: 2, user_id: WARGA, jenis: 'rusak_ringan', status_penyelesaian: 'tidak_perlu', dibatalkan: false,
      created_at: '2027-01-03T00:00:00Z', peminjaman: pmKominfo },
    { id: 4, peminjaman_id: 2, user_id: WARGA, jenis: 'terlambat', status_penyelesaian: 'tidak_perlu', dibatalkan: true,
      created_at: '2027-01-03T00:00:00Z', peminjaman: pmKominfo },
  ];
  state.tables.blokir_akun = [
    { id: 1, user_id: WARGA, sebab: 'akumulasi_pelanggaran', mulai: kemarin, selesai: besok, durasi_hari: 30, status: 'aktif' },
    { id: 2, user_id: WARGA, sebab: 'akumulasi_pelanggaran', mulai: '2026-01-01T00:00:00Z', selesai: '2026-02-01T00:00:00Z', durasi_hari: 30, status: 'aktif' },
  ];
  state.rpc.batalkan_pelanggaran = (a) => {
    state.rpcTerakhir = a;
    state.tables.pelanggaran.find((p) => p.id === a.p_pelanggaran_id).dibatalkan = true;
    return { data: { pelanggaran_id: a.p_pelanggaran_id, blokir_dibatalkan: 1 }, error: null };
  };
  state.rpc.proses_sanksi_harian = () => ({
    data: { lewat_tenggat: 1, blokir_lewat_tenggat: 1, blokir_selesai: 0, pengajuan_kedaluwarsa: 2 }, error: null,
  });
});

const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const admin = sebagai('token-admin');
const warga = sebagai('warga');

describe('GET /api/pelanggaran/saya', () => {
  it('peminjam melihat pelanggarannya, blokir yang masih berjalan, dan apakah boleh mengajukan', async () => {
    const res = await warga(request(app).get('/api/pelanggaran/saya'));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ boleh_mengajukan: false, diblokir_sampai: besok, kewajiban_terbuka: 1 });
    expect(res.body.data.blokir_aktif.map((b) => b.id)).toEqual([1]); // blokir yang sudah habis tidak ikut
    expect(res.body.data.pelanggaran.map((p) => p.id).sort()).toEqual([1, 2, 3]); // yang dibatalkan tidak ikut
  });

  it('tanpa pelanggaran dan blokir: boleh mengajukan', async () => {
    state.tables.pelanggaran = [];
    state.tables.blokir_akun = [];
    const res = await warga(request(app).get('/api/pelanggaran/saya'));
    expect(res.body.data).toMatchObject({ boleh_mengajukan: true, diblokir_sampai: null, kewajiban_terbuka: 0 });
  });
});

describe('GET /api/pelanggaran (Admin OPD)', () => {
  it('hanya pelanggaran pada pengajuan aset OPD-nya, tanpa yang dibatalkan', async () => {
    const res = await admin(request(app).get('/api/pelanggaran'));
    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.id).sort()).toEqual([1, 2]);
  });

  it('bisa difilter dan menampilkan yang dibatalkan bila diminta', async () => {
    const kominfo = sebagai('admin-kominfo');
    expect((await kominfo(request(app).get('/api/pelanggaran?termasuk_dibatalkan=true'))).body.data.map((p) => p.id).sort()).toEqual([3, 4]);
    expect((await admin(request(app).get('/api/pelanggaran?status_penyelesaian=menunggu_penyelesaian'))).body.data.map((p) => p.id)).toEqual([2]);
  });

  it('peminjam biasa tidak punya akses (403)', async () => {
    expect((await warga(request(app).get('/api/pelanggaran'))).status).toBe(403);
  });
});

describe('POST /api/pelanggaran/:id/batal (UC-39)', () => {
  it('Admin OPD pemilik membatalkan dengan alasan, tercatat di audit_log', async () => {
    const res = await admin(request(app).post('/api/pelanggaran/2/batal')).send({ alasan: 'Kerusakan sudah ada sebelum dipinjam' });
    expect(res.status).toBe(200);
    expect(state.rpcTerakhir).toEqual({ p_pelanggaran_id: 2, p_user_id: ADMIN_DISPORA, p_alasan: 'Kerusakan sudah ada sebelum dipinjam' });
    expect(state.tables.audit_log.at(-1)).toMatchObject({
      aksi: 'batal_pelanggaran',
      data_lama: { dibatalkan: false, jenis: 'rusak_berat' },
      data_baru: { dibatalkan: true, blokir_dibatalkan: 1 },
    });
  });

  it('alasan wajib minimal 10 karakter', async () => {
    expect((await admin(request(app).post('/api/pelanggaran/2/batal')).send({ alasan: 'salah' })).status).toBe(400);
  });

  it('Admin OPD lain tidak bisa (404), yang sudah dibatalkan dijawab 409', async () => {
    expect((await sebagai('admin-kominfo')(request(app).post('/api/pelanggaran/2/batal')).send({ alasan: 'Alasan cukup panjang' })).status).toBe(404);
    expect((await sebagai('admin-kominfo')(request(app).post('/api/pelanggaran/4/batal')).send({ alasan: 'Alasan cukup panjang' })).status).toBe(409);
  });

  it('tidak boleh membatalkan pelanggaran milik sendiri', async () => {
    state.tables.pelanggaran[0].user_id = ADMIN_DISPORA;
    expect((await admin(request(app).post('/api/pelanggaran/1/batal')).send({ alasan: 'Alasan cukup panjang' })).status).toBe(403);
  });

  it('peminjam tidak punya izin membatalkan (403)', async () => {
    expect((await warga(request(app).post('/api/pelanggaran/1/batal')).send({ alasan: 'Alasan cukup panjang' })).status).toBe(403);
  });
});

describe('POST /api/pelanggaran/proses-harian', () => {
  it('Super Admin bisa menjalankan manual, hasilnya dicatat', async () => {
    const res = await sebagai('token-super')(request(app).post('/api/pelanggaran/proses-harian'));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ pengajuan_kedaluwarsa: 2 });
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'proses_sanksi_manual' });
  });

  it('Admin OPD tidak bisa (403)', async () => {
    expect((await admin(request(app).post('/api/pelanggaran/proses-harian'))).status).toBe(403);
  });
});
