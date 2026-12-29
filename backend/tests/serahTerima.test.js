import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

const PEGAWAI_KOMINFO = '00000000-0000-0000-0000-000000000020';
const ADMIN_KOMINFO = '00000000-0000-0000-0000-000000000021';
const JAM = 3600 * 1000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const tanggalWib = (hari) => new Date(Date.now() + 7 * JAM + hari * 24 * JAM).toISOString().slice(0, 10);

function user(id, token, roleId, role, opdId) {
  state.tokens[token] = id;
  state.users[id] = { id, role_id: roleId, opd_id: opdId, nama: token, email: `${token}@mail`, status: 'aktif',
    pejabat_struktural: false, roles: { nama: role } };
}

// Pengajuan Diskominfo meminjam aula (aset 1) dan mobil (aset 2) milik Dispora.
function pengajuan(extra = {}) {
  state.tables.peminjaman.push({
    id: 1, nomor: 'PJM-2027-00001', peminjam_id: PEGAWAI_KOMINFO, opd_pemilik_id: 1, status: 'disetujui',
    waktu_mulai: iso(2 * JAM), waktu_selesai: iso(6 * JAM), ...extra,
  });
}

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = ['serah_terima.proses'];
  user(PEGAWAI_KOMINFO, 'pegawai-kominfo', 4, 'pegawai', 2);
  user(ADMIN_KOMINFO, 'admin-kominfo', 3, 'admin_opd', 2);
  state.tables.peminjaman = [];
  state.tables.detail_peminjaman = [
    { id: 11, peminjaman_id: 1, aset_id: 1 },
    { id: 12, peminjaman_id: 1, aset_id: 2 },
  ];
  state.tables.aset = [
    { id: 1, nama: 'Aula Dispora', kode_aset: 'RNG-0001', jenis: 'ruangan', kondisi: 'baik', status: 'tersedia' },
    { id: 2, nama: 'Mobil Dispora', kode_aset: 'AST-0002', jenis: 'aset', kondisi: 'baik', status: 'tersedia' },
  ];
  state.tables.kendaraan_detail = [{ aset_id: 2, odometer_terakhir: 1000 }];
  state.tables.serah_terima = [];
  state.tables.pelanggaran = [];
  state.tables.notifikasi = [];
  state.tables.audit_log = [];
  state.tables.pengaturan_sanksi = [{ id: 1, tenggat_penyelesaian_hari: 20 }];
  state.tables.surat_izin = [{ id: 1, peminjaman_id: 1 }];

  // Versi tes dari simpan_serah_terima. Urutan, keunikan, dan perubahan status aslinya diuji di PostgreSQL;
  // di sini yang diuji adalah keputusan Express (data yang dikirim ke fungsi).
  state.rpc.simpan_serah_terima = (a) => {
    state.rpcTerakhir = a;
    const p = state.tables.peminjaman[0];
    if (state.tables.serah_terima.some((s) => s.detail_peminjaman_id === a.p_detail_id && s.jenis === a.p_jenis)) {
      return { data: null, error: { message: 'SUDAH_DICATAT' } };
    }
    if (a.p_jenis === 'checkin' && state.tables.detail_peminjaman.some((d) =>
      !state.tables.serah_terima.some((s) => s.detail_peminjaman_id === d.id && s.jenis === 'checkout'))) {
      return { data: null, error: { message: 'BELUM_SEMUA_CHECKOUT' } };
    }
    state.tables.serah_terima.push({ id: state.tables.serah_terima.length + 1, detail_peminjaman_id: a.p_detail_id,
      jenis: a.p_jenis, kondisi: a.p_kondisi, odometer: a.p_odometer, catatan: a.p_catatan });
    for (const x of a.p_pelanggaran) state.tables.pelanggaran.push({ ...x, peminjaman_id: 1, dibatalkan: false });
    if (a.p_jenis === 'checkout') p.status = 'dipinjam';
    else if (state.tables.detail_peminjaman.every((d) =>
      state.tables.serah_terima.some((s) => s.detail_peminjaman_id === d.id && s.jenis === 'checkin'))) {
      p.status = state.tables.pelanggaran.some((x) => x.status_penyelesaian === 'menunggu_penyelesaian') ? 'menunggu_penyelesaian' : 'selesai';
    }
    return { data: { serah_terima_id: state.tables.serah_terima.length, status_peminjaman: p.status }, error: null };
  };
});

const admin = (r) => r.set('Authorization', 'Bearer token-admin');
const foto = { filename: 'kondisi.jpg', contentType: 'image/jpeg' };

function kirim(jenis, detailId, fields, sebagai = admin, denganFoto = false) {
  let r = sebagai(request(app).post(`/api/serah-terima/1/aset/${detailId}/${jenis}`));
  for (const [k, v] of Object.entries(fields)) r = r.field(k, String(v));
  if (denganFoto) r = r.attach('foto', Buffer.from('jpg'), foto);
  return r;
}
async function checkoutSemua() {
  await kirim('checkout', 11, { kondisi: 'baik' });
  await kirim('checkout', 12, { kondisi: 'baik', odometer: 1000, level_bbm: 'penuh' });
}

describe('checkout (UC-27)', () => {
  it('Admin OPD pemilik menyerahkan aset: pengajuan menjadi dipinjam, aset dipinjam', async () => {
    pengajuan();
    const res = await kirim('checkout', 11, { kondisi: 'baik', catatan: 'Kunci diserahkan' });
    expect(res.status).toBe(201);
    expect(res.body.data.status_peminjaman).toBe('dipinjam');
    expect(state.rpcTerakhir).toMatchObject({ p_jenis: 'checkout', p_aset_status: 'dipinjam', p_kondisi: 'baik', p_petugas_id: ADMIN_DISPORA });
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'checkout', data_lama: { status: 'disetujui' } });
  });

  it('kendaraan wajib odometer dan level BBM', async () => {
    pengajuan();
    expect((await kirim('checkout', 12, { kondisi: 'baik' })).status).toBe(400);
    expect((await kirim('checkout', 12, { kondisi: 'baik', odometer: 1000, level_bbm: 'penuh' })).status).toBe(201);
  });

  it('aset rusak berat tidak boleh diserahkan', async () => {
    pengajuan();
    expect((await kirim('checkout', 11, { kondisi: 'rusak_berat' })).status).toBe(400);
  });

  it('terlalu awal (lebih dari 24 jam sebelum mulai) atau setelah selesai ditolak 409', async () => {
    pengajuan({ waktu_mulai: iso(30 * JAM), waktu_selesai: iso(32 * JAM) });
    expect((await kirim('checkout', 11, { kondisi: 'baik' })).status).toBe(409);
    state.tables.peminjaman = [];
    pengajuan({ waktu_mulai: iso(-5 * JAM), waktu_selesai: iso(-1 * JAM) });
    expect((await kirim('checkout', 11, { kondisi: 'baik' })).status).toBe(409);
  });

  it('tanpa surat izin, aset belum bisa diserahkan (409)', async () => {
    pengajuan();
    state.tables.surat_izin = [];
    const res = await kirim('checkout', 11, { kondisi: 'baik' });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Surat izin');
  });

  it('pengajuan yang belum disetujui ditolak 409', async () => {
    pengajuan({ status: 'menunggu_persetujuan' });
    expect((await kirim('checkout', 11, { kondisi: 'baik' })).status).toBe(409);
  });

  it('dua kali checkout aset yang sama ditolak 409', async () => {
    pengajuan();
    await kirim('checkout', 11, { kondisi: 'baik' });
    expect((await kirim('checkout', 11, { kondisi: 'baik' })).status).toBe(409);
  });

  it('Admin OPD lain tidak bisa (404), peminjam tidak boleh mencatat pinjamannya sendiri (403)', async () => {
    pengajuan();
    state.permissions[3] = ['serah_terima.proses'];
    expect((await kirim('checkout', 11, { kondisi: 'baik' }, (r) => r.set('Authorization', 'Bearer admin-kominfo'))).status).toBe(404);
    state.tables.peminjaman[0].peminjam_id = ADMIN_DISPORA;
    expect((await kirim('checkout', 11, { kondisi: 'baik' })).status).toBe(403);
  });

  it('aset dari pengajuan lain dijawab 404', async () => {
    pengajuan();
    state.tables.detail_peminjaman.push({ id: 99, peminjaman_id: 2, aset_id: 1 });
    expect((await kirim('checkout', 99, { kondisi: 'baik' })).status).toBe(404);
  });
});

describe('checkin (UC-28)', () => {
  it('semua kembali baik dan tepat waktu: selesai tanpa pelanggaran', async () => {
    pengajuan();
    await checkoutSemua();
    await kirim('checkin', 11, { kondisi: 'baik' });
    const res = await kirim('checkin', 12, { kondisi: 'baik', odometer: 1080, level_bbm: '3_4' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status_peminjaman: 'selesai', pelanggaran: [] });
    expect(state.tables.pelanggaran).toHaveLength(0);
    expect(state.rpcTerakhir).toMatchObject({ p_aset_status: 'tersedia', p_terlambat: false });
  });

  it('checkin sebelum semua aset di-checkout ditolak 409', async () => {
    pengajuan();
    await kirim('checkout', 11, { kondisi: 'baik' });
    expect((await kirim('checkin', 11, { kondisi: 'baik' })).status).toBe(409);
  });

  it('odometer lebih kecil dari saat diserahkan ditolak 400', async () => {
    pengajuan();
    await checkoutSemua();
    expect((await kirim('checkin', 12, { kondisi: 'baik', odometer: 900, level_bbm: 'penuh' })).body.message).toContain('1000 km');
  });

  it('terlambat: pelanggaran terlambat dengan lama jam dibulatkan ke atas', async () => {
    pengajuan();
    await checkoutSemua();
    state.tables.peminjaman[0].waktu_selesai = iso(-2.5 * JAM);
    const res = await kirim('checkin', 11, { kondisi: 'baik' });
    expect(res.body.data.pelanggaran).toEqual(['terlambat']);
    expect(state.tables.pelanggaran[0]).toMatchObject({ jenis: 'terlambat', lama_terlambat_jam: 3, user_id: PEGAWAI_KOMINFO, opd_peminjam_id: 2 });
  });

  it('rusak ringan: teguran tanpa kewajiban, aset tetap tersedia', async () => {
    pengajuan();
    await checkoutSemua();
    await kirim('checkin', 11, { kondisi: 'rusak_ringan', catatan: 'Kursi lecet' }, admin, true);
    expect(state.tables.pelanggaran[0]).toMatchObject({ jenis: 'rusak_ringan' });
    expect(state.tables.pelanggaran[0].status_penyelesaian).toBeUndefined();
    expect(state.rpcTerakhir).toMatchObject({ p_aset_status: 'tersedia', p_aset_kondisi: 'rusak_ringan' });
  });

  it('kondisi sama dengan saat diserahkan bukan pelanggaran', async () => {
    pengajuan();
    await kirim('checkout', 11, { kondisi: 'rusak_ringan' });
    await kirim('checkout', 12, { kondisi: 'baik', odometer: 1000, level_bbm: 'penuh' });
    await kirim('checkin', 11, { kondisi: 'rusak_ringan' }, admin, true);
    expect(state.tables.pelanggaran).toHaveLength(0);
  });

  it('rusak berat: wajib berita acara, foto, dan bentuk penyelesaian; tenggat 20 hari; aset masuk perbaikan', async () => {
    pengajuan();
    await checkoutSemua();
    expect((await kirim('checkin', 11, { kondisi: 'rusak_berat' }, admin, true)).status).toBe(400);
    expect((await kirim('checkin', 11, { kondisi: 'rusak_berat', nomor_berita_acara: 'BA/01', bentuk_penyelesaian: 'perbaikan' })).status).toBe(400); // tanpa foto
    const res = await kirim('checkin', 11, { kondisi: 'rusak_berat', nomor_berita_acara: 'BA/01', bentuk_penyelesaian: 'perbaikan', catatan: 'AC aula mati' }, admin, true);
    expect(res.status).toBe(201);
    expect(state.tables.pelanggaran[0]).toMatchObject({
      jenis: 'rusak_berat', nomor_berita_acara: 'BA/01', bentuk_penyelesaian: 'perbaikan',
      status_penyelesaian: 'menunggu_penyelesaian', tenggat: tanggalWib(20),
    });
    expect(state.rpcTerakhir).toMatchObject({ p_aset_status: 'perbaikan', p_aset_kondisi: 'rusak_berat' });
    expect(state.tables.notifikasi[0].pesan).toContain('tidak bisa membuat pengajuan baru');
    await kirim('checkin', 12, { kondisi: 'baik', odometer: 1100, level_bbm: 'penuh' });
    expect(state.tables.peminjaman[0].status).toBe('menunggu_penyelesaian');
  });

  it('hilang: hanya boleh penggantian dengan spesifikasi; aset dinonaktifkan', async () => {
    pengajuan();
    await checkoutSemua();
    const dasar = { kondisi: 'hilang', nomor_berita_acara: 'BA/02', odometer: 1000, level_bbm: 'penuh' };
    expect((await kirim('checkin', 12, { ...dasar, bentuk_penyelesaian: 'perbaikan' }, admin, true)).status).toBe(400);
    expect((await kirim('checkin', 12, { ...dasar, bentuk_penyelesaian: 'penggantian' }, admin, true)).status).toBe(400);
    const res = await kirim('checkin', 12, { ...dasar, bentuk_penyelesaian: 'penggantian', spesifikasi_pengganti: 'Mobil sejenis tahun 2020' }, admin, true);
    expect(res.status).toBe(201);
    expect(state.rpcTerakhir).toMatchObject({ p_aset_status: 'nonaktif', p_aset_kondisi: null });
  });
});

describe('GET /api/serah-terima/:peminjamanId', () => {
  it('menampilkan status per aset tanpa path foto', async () => {
    pengajuan();
    await kirim('checkout', 11, { kondisi: 'baik' }, admin, true);
    const res = await admin(request(app).get('/api/serah-terima/1'));
    expect(res.status).toBe(200);
    expect(res.body.data.aset).toHaveLength(2);
    expect(res.body.data.aset[0].checkout).toMatchObject({ jenis: 'checkout', kondisi: 'baik' });
    expect(res.body.data.aset[0].checkout.foto_path).toBeUndefined();
    expect(res.body.data.aset[1].checkout).toBeNull();
  });
});
