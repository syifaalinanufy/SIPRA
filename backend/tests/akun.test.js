import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

process.env.NIK_KUNCI = 'a'.repeat(64);
process.env.PUBLIC_APP_URL = 'https://sipra.test';
vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA, SUPER_ADMIN } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');
const { periksaNik, hashNik, enkripsiNik, dekripsiNik } = await import('../src/utils/nik.js');
const { resetSemuaBatas } = await import('../src/middleware/batasPermintaan.js');

// NIK contoh (bukan NIK asli): Riau (14), Pekanbaru (71), laki-laki lahir 12-05-1998 / perempuan +40
const NIK_L = '1471021205980001';
const NIK_P = '1471025205980002';
const sekarang = new Date('2027-01-01T00:00:00Z');

const formDaftar = (ubah = {}) => ({
  nama: 'Andi Saputra', email: 'andi@mail.test', no_hp: '081234567890', nik: NIK_L, kata_sandi: 'rahasia123', ...ubah,
});
const daftar = (body) => request(app).post('/api/daftar').send(body);

beforeEach(() => {
  resetSemuaBatas();
  resetState();
  seedUmum();
  state.opd[2] = { id: 2, kode: 'KOMINFO', nama: 'Diskominfo' };
  state.tables.roles = [
    { id: 1, nama: 'masyarakat' }, { id: 2, nama: 'pegawai' }, { id: 3, nama: 'admin_opd' },
    { id: 4, nama: 'kepala_opd' }, { id: 5, nama: 'super_admin' },
  ];
  state.tables.verifikasi_identitas = [];
  state.tables.audit_log = [];
  state.permissions[3] = ['akun.kelola_internal'];
  state.permissions[5] = ['akun.kelola_internal'];
});

describe('validasi NIK', () => {
  it('membaca tanggal lahir dan jenis kelamin', () => {
    expect(periksaNik(NIK_L, sekarang)).toEqual({ tanggalLahir: '1998-05-12', jenisKelamin: 'L' });
    expect(periksaNik(NIK_P, sekarang)).toEqual({ tanggalLahir: '1998-05-12', jenisKelamin: 'P' });
  });

  it('menolak NIK yang formatnya tidak mungkin', () => {
    expect(() => periksaNik('147102120598000', sekarang)).toThrow('16 digit');
    expect(() => periksaNik('9971021205980001', sekarang)).toThrow('wilayah');
    expect(() => periksaNik('1471023102980001', sekarang)).toThrow('Tanggal lahir'); // 31 Februari
    expect(() => periksaNik('1471021213980001', sekarang)).toThrow('Tanggal lahir'); // bulan 13
    expect(() => periksaNik('1471021205980000', sekarang)).toThrow('urut');
    expect(() => periksaNik('1471020101150001', sekarang)).toThrow('17 tahun'); // lahir 2015
  });

  it('hash tetap sama untuk NIK yang sama, enkripsi bisa dibuka lagi dan tidak memuat NIK polos', () => {
    expect(hashNik(NIK_L)).toBe(hashNik(NIK_L));
    expect(hashNik(NIK_L)).not.toBe(hashNik(NIK_P));
    const sandi = enkripsiNik(NIK_L);
    expect(sandi).not.toContain(NIK_L);
    expect(dekripsiNik(sandi)).toBe(NIK_L);
  });
});

describe('POST /api/daftar', () => {
  it('membuat akun Auth, baris users belum_verifikasi, dan verifikasi identitas', async () => {
    const res = await daftar(formDaftar({ email: ' Andi@Mail.Test ' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: 'andi@mail.test', status: 'belum_verifikasi' });
    const signUp = state.auth.log.find((l) => l.aksi === 'signUp');
    expect(signUp.options.emailRedirectTo).toBe('https://sipra.test/masuk?terkonfirmasi=1');
    const u = state.users[res.body.data.id];
    expect(u).toMatchObject({ role_id: 1, opd_id: null, status: 'belum_verifikasi', no_hp: '081234567890' });
    const v = state.tables.verifikasi_identitas[0];
    expect(v).toMatchObject({ user_id: u.id, tanggal_lahir: '1998-05-12', jenis_kelamin: 'L', status: 'valid', metode: 'validasi_format' });
    expect(v.nik_hash).toBe(hashNik(NIK_L));
    expect(JSON.stringify(v)).not.toContain(NIK_L); // NIK tidak tersimpan polos
  });

  it('email atau NIK yang sudah dipakai ditolak 409, tanpa membuat akun Auth', async () => {
    expect((await daftar(formDaftar())).status).toBe(201);
    const emailSama = await daftar(formDaftar({ nik: NIK_P }));
    expect(emailSama.status).toBe(409);
    expect(emailSama.body.message).toContain('Email');
    const nikSama = await daftar(formDaftar({ email: 'lain@mail.test' }));
    expect(nikSama.status).toBe(409);
    expect(nikSama.body.message).toContain('NIK');
    expect(state.auth.log.filter((l) => l.aksi === 'signUp')).toHaveLength(1);
  });

  it('email yang sudah ada di Supabase Auth (tanpa baris users) juga ditolak 409', async () => {
    state.auth.terdaftar.add('andi@mail.test');
    const res = await daftar(formDaftar());
    expect(res.status).toBe(409);
    expect(Object.keys(state.users)).toHaveLength(2); // hanya admin dan super admin dari seed
  });

  it('isian tidak valid ditolak 400 dengan pesan yang jelas', async () => {
    resetSemuaBatas();
    expect((await daftar(formDaftar({ nik: '1471023205980001' }))).body.message).toContain('Tanggal lahir');
    expect((await daftar(formDaftar({ no_hp: '12345' }))).body.message).toContain('Nomor HP');
    expect((await daftar(formDaftar({ kata_sandi: 'pendek' }))).body.message).toContain('8 karakter');
    expect((await daftar({ ...formDaftar(), peran: 'super_admin' })).status).toBe(400); // kolom asing
    expect(state.auth.log).toHaveLength(0);
  });

  it('dibatasi 5 percobaan per 15 menit per perangkat', async () => {
    for (let i = 0; i < 5; i++) await daftar({});
    const res = await daftar({});
    expect(res.status).toBe(429);
  });

  it('kirim ulang konfirmasi selalu menjawab sama', async () => {
    const res = await request(app).post('/api/daftar/kirim-ulang').send({ email: 'siapa@mail.test' });
    expect(res.status).toBe(200);
    expect(state.auth.log[0]).toMatchObject({ aksi: 'resend', type: 'signup', email: 'siapa@mail.test' });
  });
});

describe('aktivasi akun masyarakat setelah konfirmasi email', () => {
  const WARGA = '00000000-0000-0000-0000-000000000099';
  beforeEach(() => {
    state.tokens.warga = WARGA;
    state.users[WARGA] = { id: WARGA, role_id: 1, opd_id: null, nama: 'Warga', email: 'w@mail.test', status: 'belum_verifikasi', pejabat_struktural: false, roles: { nama: 'masyarakat' } };
  });

  it('email belum dikonfirmasi: tetap belum_verifikasi dan ditolak 403', async () => {
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer warga');
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('belum diverifikasi');
  });

  it('email sudah dikonfirmasi: akun aktif otomatis saat login', async () => {
    state.auth.meta[WARGA] = { email_confirmed_at: '2027-01-01T01:00:00Z' };
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer warga');
    expect(res.status).toBe(200);
    expect(state.users[WARGA].status).toBe('aktif');
  });

  it('akun nonaktif tidak ikut diaktifkan', async () => {
    state.users[WARGA].status = 'nonaktif';
    state.auth.meta[WARGA] = { email_confirmed_at: '2027-01-01T01:00:00Z' };
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer warga');
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('dinonaktifkan');
  });
});

describe('kelola akun pegawai (UC-07)', () => {
  const admin = (r) => r.set('Authorization', 'Bearer token-admin');
  const sa = (r) => r.set('Authorization', 'Bearer token-super');
  const PEGAWAI_DISPORA = '00000000-0000-0000-0000-000000000031';
  const PEGAWAI_KOMINFO = '00000000-0000-0000-0000-000000000032';
  const KEPALA_DISPORA = '00000000-0000-0000-0000-000000000033';

  beforeEach(() => {
    const u = (id, roleId, opdId, nama, extra = {}) => {
      state.users[id] = { id, role_id: roleId, opd_id: opdId, nama, email: `${nama.toLowerCase().replace(/ /g, '.')}@pekanbaru.go.id`, status: 'aktif', pejabat_struktural: false, roles: { nama: { 2: 'pegawai', 4: 'kepala_opd' }[roleId] }, opd: state.opd[opdId], ...extra };
    };
    u(PEGAWAI_DISPORA, 2, 1, 'Citra Dewi', { nip: '199001012015032001' });
    u(PEGAWAI_KOMINFO, 2, 2, 'Dedi Kurnia');
    u(KEPALA_DISPORA, 4, 1, 'Eko Prasetyo', { pejabat_struktural: true, nik_ttd: '1471011010750001' });
  });

  it('Super Admin melihat akun internal semua OPD; tanpa NIK penandatangan', async () => {
    const res = await sa(request(app).get('/api/akun-pegawai'));
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((a) => a.nama)).toEqual(['Budi Santoso', 'Citra Dewi', 'Dedi Kurnia', 'Eko Prasetyo']);
    const kepala = res.body.data.items.find((a) => a.peran === 'kepala_opd');
    expect(kepala.nik_ttd_terisi).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('1471011010750001');
  });

  it('Admin OPD hanya melihat pegawai OPD-nya sendiri; bisa cari nama/NIP', async () => {
    const res = await admin(request(app).get('/api/akun-pegawai'));
    expect(res.body.data.items.map((a) => a.nama)).toEqual(['Citra Dewi']);
    const cari = await sa(request(app).get('/api/akun-pegawai?q=19900101'));
    expect(cari.body.data.items.map((a) => a.nama)).toEqual(['Citra Dewi']);
    expect((await admin(request(app).get(`/api/akun-pegawai/${PEGAWAI_KOMINFO}`))).status).toBe(404);
    expect((await admin(request(app).get(`/api/akun-pegawai/${KEPALA_DISPORA}`))).status).toBe(404);
  });

  it('Admin OPD menambah pegawai: selalu di OPD sendiri, lewat undangan email', async () => {
    const res = await admin(request(app).post('/api/akun-pegawai')).send({
      nama: 'Fitri Handayani', email: 'fitri@pekanbaru.go.id', peran: 'pegawai', opd_id: 2, nip: '', jabatan: 'Staf',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ peran: 'pegawai', status: 'aktif', nip: null, opd: { id: 1 } });
    const undangan = state.auth.log.find((l) => l.aksi === 'invite');
    expect(undangan).toMatchObject({ email: 'fitri@pekanbaru.go.id', options: { redirectTo: 'https://sipra.test/atur-kata-sandi' } });
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'tambah_akun', user_id: ADMIN_DISPORA });
  });

  it('Admin OPD tidak bisa membuat Admin/Kepala OPD atau mengisi NIK penandatangan', async () => {
    expect((await admin(request(app).post('/api/akun-pegawai')).send({ nama: 'Gita', email: 'g@pekanbaru.go.id', peran: 'kepala_opd' })).status).toBe(403);
    expect((await admin(request(app).post('/api/akun-pegawai')).send({ nama: 'Gita', email: 'g@pekanbaru.go.id', peran: 'pegawai', pejabat_struktural: true, nik_ttd: '1471011010750002' })).status).toBe(403);
    expect(state.auth.log).toHaveLength(0);
  });

  it('Super Admin menambah Kepala OPD: wajib pilih OPD, otomatis pejabat struktural', async () => {
    expect((await sa(request(app).post('/api/akun-pegawai')).send({ nama: 'Hadi', email: 'h@pekanbaru.go.id', peran: 'kepala_opd' })).status).toBe(400);
    const res = await sa(request(app).post('/api/akun-pegawai')).send({ nama: 'Hadi Wijaya', email: 'h@pekanbaru.go.id', peran: 'kepala_opd', opd_id: 2, nik_ttd: '1471011010750003' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ peran: 'kepala_opd', pejabat_struktural: true, nik_ttd_terisi: true, opd: { id: 2 } });
  });

  it('email yang sudah dipakai ditolak 409', async () => {
    const res = await sa(request(app).post('/api/akun-pegawai')).send({ nama: 'Citra Lain', email: 'citra.dewi@pekanbaru.go.id', peran: 'pegawai', opd_id: 1 });
    expect(res.status).toBe(409);
  });

  it('Admin OPD mengubah dan menonaktifkan pegawainya; tercatat di audit log', async () => {
    const res = await admin(request(app).patch(`/api/akun-pegawai/${PEGAWAI_DISPORA}`)).send({ jabatan: 'Analis', status: 'nonaktif' });
    expect(res.status).toBe(200);
    expect(state.users[PEGAWAI_DISPORA]).toMatchObject({ jabatan: 'Analis', status: 'nonaktif' });
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'ubah_akun', data_lama: expect.objectContaining({ status: 'aktif' }) });
  });

  it('Admin OPD tidak bisa mengubah peran/OPD, atau peran dan status dirinya sendiri', async () => {
    expect((await admin(request(app).patch(`/api/akun-pegawai/${PEGAWAI_DISPORA}`)).send({ peran: 'admin_opd' })).status).toBe(403);
    expect((await admin(request(app).patch(`/api/akun-pegawai/${PEGAWAI_DISPORA}`)).send({ opd_id: 2 })).status).toBe(403);
    expect((await admin(request(app).patch(`/api/akun-pegawai/${ADMIN_DISPORA}`)).send({ status: 'nonaktif' })).status).toBe(403);
    expect((await admin(request(app).patch(`/api/akun-pegawai/${PEGAWAI_KOMINFO}`)).send({ jabatan: 'x' })).status).toBe(404);
  });

  it('Super Admin memindahkan pegawai jadi Kepala OPD: pejabat struktural ikut menyala', async () => {
    const res = await sa(request(app).patch(`/api/akun-pegawai/${PEGAWAI_KOMINFO}`)).send({ peran: 'kepala_opd' });
    expect(res.status).toBe(200);
    expect(state.users[PEGAWAI_KOMINFO]).toMatchObject({ role_id: 4, pejabat_struktural: true });
  });

  it('NIK penandatangan hanya untuk pejabat', async () => {
    const res = await sa(request(app).patch(`/api/akun-pegawai/${PEGAWAI_KOMINFO}`)).send({ nik_ttd: '1471011010750004' });
    expect(res.status).toBe(400);
  });

  it('kirim tautan atur kata sandi ke pegawai', async () => {
    const res = await admin(request(app).post(`/api/akun-pegawai/${PEGAWAI_DISPORA}/kirim-tautan`));
    expect(res.status).toBe(200);
    expect(state.auth.log.at(-1)).toMatchObject({ aksi: 'reset', email: 'citra.dewi@pekanbaru.go.id' });
  });

  it('peran lain tidak bisa mengakses', async () => {
    state.tokens.kepala = KEPALA_DISPORA;
    state.permissions[4] = ['pengajuan.setujui'];
    expect((await request(app).get('/api/akun-pegawai').set('Authorization', 'Bearer kepala')).status).toBe(403);
  });
});
