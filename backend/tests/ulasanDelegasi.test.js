import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA, SUPER_ADMIN } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

const KEPALA = '00000000-0000-0000-0000-000000000050';
const SEKRETARIS = '00000000-0000-0000-0000-000000000051';
const STAF = '00000000-0000-0000-0000-000000000052';
const KABID_KOMINFO = '00000000-0000-0000-0000-000000000053';
const KEPALA_KOMINFO = '00000000-0000-0000-0000-000000000054';
const WARGA = '00000000-0000-0000-0000-000000000055';
const tgl = (n) => new Date(Date.now() + 7 * 3600 * 1000 + n * 24 * 3600 * 1000).toISOString().slice(0, 10);

function user(id, token, roleId, role, opdId, extra = {}) {
  state.tokens[token] = id;
  state.users[id] = { id, role_id: roleId, opd_id: opdId, nama: token, jabatan: null, email: `${token}@mail`, status: 'aktif',
    pejabat_struktural: false, roles: { nama: role }, ...extra };
}

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[6] = ['delegasi.kelola', 'pengajuan.setujui'];
  state.permissions[5] = ['delegasi.kelola'];
  user(KEPALA, 'kepala', 6, 'kepala_opd', 1, { pejabat_struktural: true, jabatan: 'Kepala Dinas Pemuda dan Olahraga', nama: 'Hj. Siti Aminah' });
  user(SEKRETARIS, 'sekretaris', 4, 'pegawai', 1, { pejabat_struktural: true, jabatan: 'Sekretaris Dinas' });
  user(STAF, 'staf', 4, 'pegawai', 1);
  user(KABID_KOMINFO, 'kabid-kominfo', 4, 'pegawai', 2, { pejabat_struktural: true });
  user(KEPALA_KOMINFO, 'kepala-kominfo', 6, 'kepala_opd', 2, { pejabat_struktural: true });
  user(WARGA, 'warga', 4, 'masyarakat', null);
  state.users[ADMIN_DISPORA].pejabat_struktural = true; // tetap tidak boleh: Admin OPD
  for (const t of ['delegasi', 'notifikasi', 'audit_log', 'ulasan', 'peminjaman', 'detail_peminjaman']) state.tables[t] = [];
});

const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const kepala = sebagai('kepala');
const delegasiBaru = (body, as = kepala) => as(request(app).post('/api/delegasi')).send({
  penerima_id: SEKRETARIS, jenis: 'plh', mulai: tgl(0), selesai: tgl(3), dasar_surat: '800/SP/2027/01', ...body,
});

describe('UC-35: Kepala OPD membuat delegasi', () => {
  it('berhasil: pemberi = Kepala OPD, penerima diberi tahu, tercatat di audit_log', async () => {
    const res = await delegasiBaru({});
    expect(res.status).toBe(201);
    expect(state.tables.delegasi[0]).toMatchObject({ opd_id: 1, pemberi_id: KEPALA, penerima_id: SEKRETARIS, dibuat_oleh: KEPALA, jenis: 'plh', aktif: true });
    expect(state.tables.notifikasi[0]).toMatchObject({ user_id: SEKRETARIS, judul: 'Kamu menerima delegasi Plh.' });
    expect(state.tables.notifikasi[0].pesan).toContain('Plh. Kepala Dinas Pemuda dan Olahraga');
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'buat_delegasi' });
  });

  it('penerima harus pejabat struktural di OPD yang sama, bukan Admin OPD, bukan diri sendiri (aturan #10)', async () => {
    expect((await delegasiBaru({ penerima_id: STAF })).body.message).toContain('pejabat struktural');
    expect((await delegasiBaru({ penerima_id: ADMIN_DISPORA })).body.message).toContain('Admin OPD');
    expect((await delegasiBaru({ penerima_id: KABID_KOMINFO })).body.message).toContain('OPD yang sama');
    expect((await delegasiBaru({ penerima_id: KEPALA })).body.message).toContain('diri sendiri');
    expect(state.tables.delegasi).toHaveLength(0);
  });

  it('tanggal: selesai tidak sebelum mulai, tidak sudah lewat; dasar surat wajib', async () => {
    expect((await delegasiBaru({ mulai: tgl(3), selesai: tgl(1) })).status).toBe(400);
    expect((await delegasiBaru({ mulai: tgl(-5), selesai: tgl(-2) })).status).toBe(400);
    expect((await delegasiBaru({ dasar_surat: '' })).status).toBe(400);
  });

  it('tidak boleh dua delegasi aktif bertumpuk di OPD yang sama (409)', async () => {
    await delegasiBaru({});
    expect((await delegasiBaru({ mulai: tgl(2), selesai: tgl(5) })).status).toBe(409);
    expect((await delegasiBaru({ mulai: tgl(4), selesai: tgl(6) })).status).toBe(201);
  });

  it('Super Admin wajib menyebut OPD dan Kepala OPD pemberi', async () => {
    const sa = sebagai('token-super');
    expect((await delegasiBaru({}, sa)).status).toBe(400);
    expect((await delegasiBaru({ opd_id: 1, pemberi_id: KEPALA_KOMINFO }, sa)).status).toBe(400);
    const res = await delegasiBaru({ opd_id: 1, pemberi_id: KEPALA }, sa);
    expect(res.status).toBe(201);
    expect(state.tables.delegasi[0]).toMatchObject({ pemberi_id: KEPALA, dibuat_oleh: SUPER_ADMIN });
  });

  it('pegawai dan Admin OPD tidak punya izin (403)', async () => {
    expect((await delegasiBaru({}, sebagai('sekretaris'))).status).toBe(403);
    expect((await delegasiBaru({}, sebagai('token-admin'))).status).toBe(403);
  });
});

describe('daftar dan mengakhiri delegasi', () => {
  it('Kepala OPD melihat delegasi OPD-nya saja, dengan penanda berlaku hari ini', async () => {
    await delegasiBaru({});
    state.tables.delegasi.push({ id: 99, opd_id: 2, pemberi_id: KEPALA_KOMINFO, penerima_id: KABID_KOMINFO, jenis: 'an', mulai: tgl(0), selesai: tgl(1), aktif: true });
    const res = await kepala(request(app).get('/api/delegasi'));
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].berlaku_hari_ini).toBe(true);
  });

  it('penerima melihat delegasi yang dia terima', async () => {
    await delegasiBaru({});
    const res = await sebagai('sekretaris')(request(app).get('/api/delegasi/saya'));
    expect(res.body.data).toHaveLength(1);
  });

  it('mengakhiri delegasi lebih awal; Kepala OPD lain tidak bisa (404); dua kali (409)', async () => {
    await delegasiBaru({});
    expect((await sebagai('kepala-kominfo')(request(app).post('/api/delegasi/1/akhiri'))).status).toBe(404);
    expect((await kepala(request(app).post('/api/delegasi/1/akhiri'))).status).toBe(200);
    expect(state.tables.delegasi[0].aktif).toBe(false);
    expect(state.tables.notifikasi.at(-1)).toMatchObject({ user_id: SEKRETARIS, judul: 'Delegasi diakhiri' });
    expect((await kepala(request(app).post('/api/delegasi/1/akhiri'))).status).toBe(409);
  });
});

describe('ulasan', () => {
  function pinjam(status = 'selesai', peminjam = WARGA, id = 1) {
    state.tables.peminjaman.push({ id, peminjam_id: peminjam, status });
    state.tables.detail_peminjaman.push({ id, peminjaman_id: id, aset_id: 7 });
  }
  const ulas = (id, body, as = sebagai('warga')) => as(request(app).post(`/api/pengajuan/${id}/ulasan`)).send(body);

  it('peminjam memberi ulasan setelah selesai, hanya sekali', async () => {
    pinjam();
    expect((await ulas(1, { rating: 5, komentar: 'Aula bersih dan nyaman' })).status).toBe(201);
    expect((await ulas(1, { rating: 4 })).status).toBe(409);
  });

  it('belum selesai (409), milik orang lain (404), rating di luar 1-5 (400)', async () => {
    pinjam('dipinjam');
    expect((await ulas(1, { rating: 5 })).status).toBe(409);
    expect((await ulas(1, { rating: 5 }, sebagai('staf'))).status).toBe(404);
    state.tables.peminjaman[0].status = 'selesai';
    expect((await ulas(1, { rating: 6 })).status).toBe(400);
    expect((await ulas(1, { rating: 0 })).status).toBe(400);
  });

  it('ringkasan ulasan aset publik tanpa nama peminjam', async () => {
    state.tables.aset = [{ id: 7, tingkat_akses: 'publik', status: 'tersedia' }, { id: 8, tingkat_akses: 'tidak_dipinjam', status: 'tersedia' }];
    pinjam('selesai', WARGA, 1);
    pinjam('selesai', STAF, 2);
    await ulas(1, { rating: 5, komentar: 'Bagus' });
    await ulas(2, { rating: 4 }, sebagai('staf'));
    const res = await request(app).get('/api/ulasan/aset/7');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ jumlah: 2, rata_rata: 4.5, sebaran: { 4: 1, 5: 1 } });
    expect(JSON.stringify(res.body.data)).not.toContain('warga');
    expect((await request(app).get('/api/ulasan/aset/8')).status).toBe(404);
  });
});
