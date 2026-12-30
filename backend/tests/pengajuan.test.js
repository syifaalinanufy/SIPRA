import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');

// Pemeran: Admin Dispora (OPD 1, dari seedUmum), pegawai Diskominfo (OPD 2), warga.
const PEGAWAI_KOMINFO = '00000000-0000-0000-0000-000000000004';
const WARGA = '00000000-0000-0000-0000-000000000005';
const IZIN_PEMINJAM = ['pengajuan.buat', 'pengajuan.ubah', 'pengajuan.batal'];

const kategoriUmum = { id: 10, parent_id: 1 };
const buatAset = (id, nama, extra = {}) => ({
  id, nama, kode_aset: `AST-${id}`, jenis: 'aset', opd_id: 1, kategori_id: 10, kategori: kategoriUmum,
  status: 'tersedia', tingkat_akses: 'publik', semua_opd: true, cukup_admin: false, durasi_maks_jam: null,
  jam_operasional_mulai: null, jam_operasional_selesai: null, hari_operasional: null, ruangan_detail: null,
  opd: { id: 1, kode: 'DISPORA', nama: 'Dispora' }, aset_foto: [], kendaraan_detail: null, akses_opd: [],
  ...extra,
});

// Senin pekan depan pukul 09.00-11.00 WIB (02.00-04.00 UTC)
function seninDepan(jamWib) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7) + 7);
  d.setUTCHours(jamWib - 7, 0, 0, 0);
  return d.toISOString();
}
const MULAI = seninDepan(9);
const SELESAI = seninDepan(11);

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = [...IZIN_PEMINJAM];
  state.permissions[4] = [...IZIN_PEMINJAM];
  state.tokens['token-pegawai'] = PEGAWAI_KOMINFO;
  state.tokens['token-warga'] = WARGA;
  state.users[PEGAWAI_KOMINFO] = {
    id: PEGAWAI_KOMINFO, role_id: 4, opd_id: 2, nama: 'Pegawai Kominfo', email: 'p@kominfo', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'pegawai' },
  };
  state.users[WARGA] = {
    id: WARGA, role_id: 4, opd_id: null, nama: 'Warga', email: 'w@mail', status: 'aktif',
    pejabat_struktural: false, roles: { nama: 'masyarakat' },
  };
  state.tables.aset = [
    buatAset(1, 'Aula Dispora', { jenis: 'ruangan', ruangan_detail: { kapasitas_orang: 100 },
      jam_operasional_mulai: '08:00:00', jam_operasional_selesai: '16:00:00',
      hari_operasional: ['senin', 'selasa', 'rabu', 'kamis', 'jumat'] }),
    buatAset(2, 'Proyektor Dispora', { tingkat_akses: 'antar_opd', cukup_admin: true }),
    buatAset(3, 'Kursi lipat Dispora', { tingkat_akses: 'antar_opd', cukup_admin: true }),
    buatAset(4, 'Server Dispora', { tingkat_akses: 'internal' }),
    buatAset(5, 'Mobil Kominfo', { opd_id: 2, tingkat_akses: 'internal' }),
    buatAset(6, 'Bus Dispora', { durasi_maks_jam: 1 }),
    buatAset(7, 'Genset Dispora', { status: 'perbaikan' }),
  ];
  state.tables.akses_opd = [];
  state.tables.blokir_akun = [];
  state.tables.pelanggaran = [];
  state.tables.blokir_jadwal = [];
  state.tables.peminjaman = [];
  state.tables.detail_peminjaman = [];
  state.tables.dokumen_peminjaman = [];
  state.tables.audit_log = [];
  state.tables.syarat_dokumen = [
    { id: 1, nama_dokumen: 'Fotokopi KTP', berlaku_untuk: 'publik', wajib: true, aset_id: null, kategori_id: 1 },
    { id: 2, nama_dokumen: 'Susunan acara', berlaku_untuk: 'publik', wajib: false, aset_id: null, kategori_id: 1 },
    { id: 3, nama_dokumen: 'Surat permohonan OPD', berlaku_untuk: 'antar_opd', wajib: true, aset_id: null, kategori_id: 1 },
    { id: 4, nama_dokumen: 'Nota dinas', berlaku_untuk: 'internal', wajib: true, aset_id: null, kategori_id: 1 },
  ];

  // Fungsi database versi tes: buat_pengajuan menyimpan header dan detail.
  // Logika kunci dan bentrok kirim_pengajuan diuji langsung di PostgreSQL (lihat catatan PR).
  state.rpc.buat_pengajuan = (a) => {
    const id = state.tables.peminjaman.length + 1;
    const row = {
      id, nomor: `PJM-2027-${String(id).padStart(5, '0')}`, peminjam_id: a.p_peminjam_id,
      opd_pemilik_id: a.p_opd_pemilik_id, jenis_peminjaman: a.p_jenis_peminjaman,
      diajukan_admin_opd: a.p_diajukan_admin_opd, perlu_kepala_opd: a.p_perlu_kepala_opd,
      nama_kegiatan: a.p_nama_kegiatan, tujuan: a.p_tujuan, jumlah_peserta: a.p_jumlah_peserta,
      waktu_mulai: a.p_waktu_mulai, waktu_selesai: a.p_waktu_selesai, status: 'draf', created_at: new Date().toISOString(),
    };
    state.tables.peminjaman.push(row);
    for (const asetId of a.p_aset_ids) {
      state.tables.detail_peminjaman.push({ id: state.tables.detail_peminjaman.length + 1, peminjaman_id: id, aset_id: asetId, peminjaman: row });
    }
    return { data: id, error: null };
  };
  state.rpc.kirim_pengajuan = (a) => {
    state.tables.peminjaman.find((p) => p.id === a.p_peminjaman_id).status = a.p_status_baru;
    return { data: null, error: null };
  };
});

const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const warga = sebagai('token-warga');
const pegawai = sebagai('token-pegawai');
const admin = sebagai('token-admin');
const ajukan = (as, body) => as(request(app).post('/api/pengajuan')).send({
  nama_kegiatan: 'Rapat koordinasi', waktu_mulai: MULAI, waktu_selesai: SELESAI, ...body,
});

describe('POST /api/pengajuan: siapa yang boleh mengajukan', () => {
  it('akun yang sedang diblokir ditolak 403', async () => {
    state.tables.blokir_akun.push({ id: 1, user_id: WARGA, status: 'aktif', selesai: '2099-01-01T00:00:00Z' });
    const res = await ajukan(warga, { aset_ids: [1] });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('diblokir');
  });

  it('blokir yang sudah berakhir tidak menghalangi', async () => {
    state.tables.blokir_akun.push({ id: 1, user_id: WARGA, status: 'aktif', selesai: '2020-01-01T00:00:00Z' });
    expect((await ajukan(warga, { aset_ids: [1] })).status).toBe(201);
  });

  it('masih punya kewajiban tanggung jawab barang ditolak 403 (aturan #9)', async () => {
    state.tables.pelanggaran.push({ id: 1, user_id: WARGA, dibatalkan: false, status_penyelesaian: 'menunggu_penyelesaian' });
    const res = await ajukan(warga, { aset_ids: [1] });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('kewajiban');
  });

  it('pelanggaran yang dibatalkan tidak menghalangi', async () => {
    state.tables.pelanggaran.push({ id: 1, user_id: WARGA, dibatalkan: true, status_penyelesaian: 'menunggu_penyelesaian' });
    expect((await ajukan(warga, { aset_ids: [1] })).status).toBe(201);
  });
});

describe('POST /api/pengajuan: aturan aset', () => {
  it('aset dari dua OPD dalam satu pengajuan ditolak 400', async () => {
    const res = await ajukan(admin, { aset_ids: [2, 5] });
    expect(res.status).toBe(400);
  });

  it('aset yang tidak boleh dipinjam ditolak 403', async () => {
    expect((await ajukan(warga, { aset_ids: [2] })).status).toBe(403); // antar_opd, warga bukan OPD
    expect((await ajukan(pegawai, { aset_ids: [4] })).status).toBe(403); // internal milik OPD lain
  });

  it('aset yang tidak ada dijawab 404', async () => {
    expect((await ajukan(warga, { aset_ids: [99] })).status).toBe(404);
  });

  it('aset dalam perbaikan, durasi berlebih, dan peserta melebihi kapasitas ditolak 400', async () => {
    expect((await ajukan(warga, { aset_ids: [7] })).status).toBe(400);
    expect((await ajukan(warga, { aset_ids: [6] })).body.message).toContain('maksimal dipinjam 1 jam');
    expect((await ajukan(warga, { aset_ids: [1], jumlah_peserta: 150 })).body.message).toContain('100 orang');
  });

  it('jam dan hari operasional dicek dalam WIB', async () => {
    expect((await ajukan(warga, { aset_ids: [1], waktu_mulai: seninDepan(7), waktu_selesai: seninDepan(9) })).body.message)
      .toContain('baru buka pukul 08:00');
    expect((await ajukan(warga, { aset_ids: [1], waktu_mulai: seninDepan(15), waktu_selesai: seninDepan(17) })).body.message)
      .toContain('tutup pukul 16:00');
    const minggu = (j) => new Date(new Date(seninDepan(j)).getTime() - 24 * 3600 * 1000).toISOString();
    expect((await ajukan(warga, { aset_ids: [1], waktu_mulai: minggu(9), waktu_selesai: minggu(11) })).body.message)
      .toContain('hari minggu');
  });

  it('jadwal yang sudah dipesan ditolak 409', async () => {
    state.tables.detail_peminjaman.push({
      id: 50, aset_id: 1, peminjaman_id: 50,
      peminjaman: { id: 50, nomor: 'PJM-X', status: 'disetujui', waktu_mulai: MULAI, waktu_selesai: SELESAI },
    });
    expect((await ajukan(warga, { aset_ids: [1] })).status).toBe(409);
  });

  it('waktu yang sudah lewat ditolak 400', async () => {
    const res = await ajukan(warga, { aset_ids: [1], waktu_mulai: '2020-01-01T02:00:00Z', waktu_selesai: '2020-01-01T04:00:00Z' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/pengajuan: jenis dan alur persetujuan ditentukan sistem', () => {
  it('warga meminjam aset publik: jenis publik, status draf, perlu Kepala OPD', async () => {
    const res = await ajukan(warga, { aset_ids: [1] });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ jenis_peminjaman: 'publik', status: 'draf', perlu_kepala_opd: true, diajukan_admin_opd: false });
    expect(res.body.data.syarat_dokumen.map((s) => s.nama_dokumen)).toEqual(['Fotokopi KTP', 'Susunan acara']);
  });

  it('OPD lain meminjam hanya aset kecil: cukup disetujui Admin OPD', async () => {
    const res = await ajukan(pegawai, { aset_ids: [2, 3] });
    expect(res.body.data).toMatchObject({ jenis_peminjaman: 'antar_opd', perlu_kepala_opd: false });
  });

  it('campuran aset kecil dan bukan: tetap ke Kepala OPD', async () => {
    state.tables.aset[0].tingkat_akses = 'antar_opd';
    const res = await ajukan(pegawai, { aset_ids: [1, 2] });
    expect(res.body.data.perlu_kepala_opd).toBe(true);
  });

  it('Admin OPD meminjam aset OPD sendiri: lewati verifikasi dan selalu ke Kepala OPD, termasuk aset kecil (aturan #3)', async () => {
    const res = await ajukan(admin, { aset_ids: [2] });
    expect(res.body.data).toMatchObject({ jenis_peminjaman: 'internal', diajukan_admin_opd: true, perlu_kepala_opd: true });
  });
});

describe('dokumen dan kirim', () => {
  async function draf(as = warga, asetIds = [1]) {
    return (await ajukan(as, { aset_ids: asetIds })).body.data.id;
  }
  const unggah = (as, id, syaratId, nama = 'ktp.pdf', tipe = 'application/pdf') =>
    as(request(app).post(`/api/pengajuan/${id}/dokumen`)).field('syarat_id', String(syaratId))
      .attach('file', Buffer.from('%PDF'), { filename: nama, contentType: tipe });

  it('kirim tanpa dokumen wajib ditolak 400, dokumen opsional tidak menghalangi (aturan #6)', async () => {
    const id = await draf();
    const res = await warga(request(app).post(`/api/pengajuan/${id}/kirim`));
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Fotokopi KTP');
    expect(res.body.message).not.toContain('Susunan acara');
  });

  it('unggah dokumen wajib lalu kirim: status menunggu verifikasi dan tercatat di audit_log', async () => {
    const id = await draf();
    expect((await unggah(warga, id, 1)).status).toBe(201);
    expect(state.storage.at(-1)).toMatchObject({ bucket: 'dokumen-peminjaman' });
    const res = await warga(request(app).post(`/api/pengajuan/${id}/kirim`));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('menunggu_verifikasi');
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'kirim_pengajuan', data_lama: { status: 'draf' } });
  });

  it('pengajuan Admin OPD untuk aset sendiri langsung menunggu persetujuan', async () => {
    const id = await draf(admin, [2]);
    await unggah(admin, id, 4);
    const res = await admin(request(app).post(`/api/pengajuan/${id}/kirim`));
    expect(res.body.data.status).toBe('menunggu_persetujuan');
  });

  it('bentrok yang terdeteksi fungsi database saat kirim dijawab 409', async () => {
    const id = await draf();
    await unggah(warga, id, 1);
    state.rpc.kirim_pengajuan = () => ({ data: null, error: { message: 'JADWAL_BENTROK' } });
    const res = await warga(request(app).post(`/api/pengajuan/${id}/kirim`));
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('sudah dipesan');
  });

  it('syarat yang tidak berlaku dan file selain PDF/gambar ditolak 400', async () => {
    const id = await draf();
    expect((await unggah(warga, id, 3)).status).toBe(400); // syarat antar_opd
    expect((await unggah(warga, id, 1, 'x.exe', 'application/octet-stream')).status).toBe(400);
  });

  it('pengajuan milik orang lain tidak bisa dibuka, diunggahi, dikirim, atau dibatalkan (404)', async () => {
    const id = await draf();
    expect((await pegawai(request(app).get(`/api/pengajuan/${id}`))).status).toBe(404);
    expect((await unggah(pegawai, id, 1)).status).toBe(404);
    expect((await pegawai(request(app).post(`/api/pengajuan/${id}/kirim`))).status).toBe(404);
    expect((await pegawai(request(app).post(`/api/pengajuan/${id}/batal`))).status).toBe(404);
  });

  it('dokumen tidak bisa diunggah lagi setelah dikirim', async () => {
    const id = await draf();
    await unggah(warga, id, 1);
    await warga(request(app).post(`/api/pengajuan/${id}/kirim`));
    expect((await unggah(warga, id, 2)).status).toBe(409);
  });
});

describe('batal dan daftar', () => {
  it('membatalkan pengajuan sendiri tercatat beserta alasannya', async () => {
    const id = (await ajukan(warga, { aset_ids: [1] })).body.data.id;
    const res = await warga(request(app).post(`/api/pengajuan/${id}/batal`)).send({ alasan: 'Acara diundur' });
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0].status).toBe('batal');
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'batal_pengajuan', data_baru: { alasan: 'Acara diundur' } });
  });

  it('pengajuan yang sedang dipinjam tidak bisa dibatalkan (409)', async () => {
    const id = (await ajukan(warga, { aset_ids: [1] })).body.data.id;
    state.tables.peminjaman[0].status = 'dipinjam';
    expect((await warga(request(app).post(`/api/pengajuan/${id}/batal`))).status).toBe(409);
  });

  it('daftar hanya berisi pengajuan sendiri dan bisa difilter status', async () => {
    await ajukan(warga, { aset_ids: [1] });
    await ajukan(pegawai, { aset_ids: [2] });
    const res = await warga(request(app).get('/api/pengajuan'));
    expect(res.body.data).toHaveLength(1);
    expect((await warga(request(app).get('/api/pengajuan?status=disetujui'))).body.data).toHaveLength(0);
  });

  it('tanpa izin pengajuan.buat ditolak 403', async () => {
    state.permissions[4] = [];
    expect((await ajukan(warga, { aset_ids: [1] })).status).toBe(403);
  });
});


describe('PATCH /api/pengajuan/:id: ubah isi draf atau revisi', () => {
  beforeEach(() => {
    state.rpc.ubah_pengajuan = (a) => {
      const p = state.tables.peminjaman.find((x) => x.id === a.p_peminjaman_id);
      Object.assign(p, {
        opd_pemilik_id: a.p_opd_pemilik_id, jenis_peminjaman: a.p_jenis_peminjaman,
        diajukan_admin_opd: a.p_diajukan_admin_opd, perlu_kepala_opd: a.p_perlu_kepala_opd,
        nama_kegiatan: a.p_nama_kegiatan, tujuan: a.p_tujuan, jumlah_peserta: a.p_jumlah_peserta,
        waktu_mulai: a.p_waktu_mulai, waktu_selesai: a.p_waktu_selesai,
      });
      state.tables.detail_peminjaman = state.tables.detail_peminjaman.filter((d) => d.peminjaman_id !== p.id);
      for (const asetId of a.p_aset_ids) {
        state.tables.detail_peminjaman.push({ id: state.tables.detail_peminjaman.length + 100, peminjaman_id: p.id, aset_id: asetId, peminjaman: p });
      }
      return { data: null, error: null };
    };
  });
  const draf = async (as = warga, asetIds = [1]) => (await ajukan(as, { aset_ids: asetIds })).body.data.id;
  const ubah = (as, id, body) => as(request(app).patch(`/api/pengajuan/${id}`)).send(body);

  it('mengubah sebagian kolom; kolom lain tetap, tercatat di audit_log', async () => {
    const id = await draf();
    const res = await ubah(warga, id, { nama_kegiatan: 'Seminar pemuda', jumlah_peserta: 80 });
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0]).toMatchObject({ nama_kegiatan: 'Seminar pemuda', jumlah_peserta: 80, waktu_mulai: MULAI });
    expect(state.tables.audit_log.at(-1)).toMatchObject({ aksi: 'ubah_pengajuan', entitas_id: id });
  });

  it('aturan saat membuat tetap berlaku untuk hasil gabungan', async () => {
    const id = await draf();
    expect((await ubah(warga, id, { waktu_selesai: seninDepan(8) })).status).toBe(400); // sebelum waktu mulai
    expect((await ubah(warga, id, { jumlah_peserta: 500 })).body.message).toContain('100 orang');
    expect((await ubah(warga, id, { aset_ids: [7] })).status).toBe(400); // sedang perbaikan
    expect((await ubah(warga, id, { aset_ids: [5] })).status).toBe(403); // internal OPD lain
    expect(state.tables.peminjaman[0].nama_kegiatan).toBe('Rapat koordinasi');
  });

  it('ganti aset: jenis peminjaman dihitung ulang dan dokumen untuk syarat lama dihapus', async () => {
    const id = await draf(pegawai, [1]); // aula publik
    state.tables.dokumen_peminjaman.push({ id: 9, peminjaman_id: id, syarat_id: 1, file_path: `${id}/ktp.pdf` });
    const res = await ubah(pegawai, id, { aset_ids: [2, 3] }); // proyektor + kursi antar OPD, cukup admin
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0]).toMatchObject({ jenis_peminjaman: 'antar_opd', perlu_kepala_opd: false });
    expect(res.body.data.dokumen_dihapus).toBe(1);
    expect(state.tables.dokumen_peminjaman).toHaveLength(0);
    expect(state.storage).toContainEqual(expect.objectContaining({ aksi: 'remove', path: `${id}/ktp.pdf` }));
  });

  it('saat perlu revisi, jadwalnya sendiri tidak dianggap bentrok', async () => {
    const id = await draf();
    state.tables.peminjaman[0].status = 'perlu_revisi';
    const res = await ubah(warga, id, { waktu_selesai: seninDepan(12) });
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0].waktu_selesai).toBe(seninDepan(12));
  });

  it('jadwal yang dipegang pengajuan orang lain tetap ditolak 409', async () => {
    const id = await draf();
    state.tables.peminjaman.push({ id: 50, nomor: 'PJM-2027-00050', status: 'disetujui', waktu_mulai: seninDepan(13), waktu_selesai: seninDepan(15) });
    state.tables.detail_peminjaman.push({ id: 50, peminjaman_id: 50, aset_id: 1, peminjaman: state.tables.peminjaman.at(-1) });
    expect((await ubah(warga, id, { waktu_selesai: seninDepan(14) })).status).toBe(409);
  });

  it('status lain ditolak 409, milik orang lain 404, body kosong atau kolom asing 400', async () => {
    const id = await draf();
    expect((await ubah(warga, id, {})).status).toBe(400);
    expect((await ubah(warga, id, { status: 'disetujui' })).status).toBe(400);
    expect((await ubah(pegawai, id, { nama_kegiatan: 'Bukan punyaku' })).status).toBe(404);
    state.tables.peminjaman[0].status = 'menunggu_verifikasi';
    expect((await ubah(warga, id, { nama_kegiatan: 'Terlambat' })).status).toBe(409);
  });
});
