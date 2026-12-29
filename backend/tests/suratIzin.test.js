import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createHash } from 'node:crypto';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { state, resetState, seedUmum, ADMIN_DISPORA } = await import('./helpers/fakeSupabase.js');
const { default: app } = await import('../src/app.js');
const { buatPdfSuratIzin } = await import('../src/modules/peminjaman/suratIzin.pdf.js');

const KEPALA = '00000000-0000-0000-0000-000000000040';
const SEKRETARIS = '00000000-0000-0000-0000-000000000041';
const WARGA = '00000000-0000-0000-0000-000000000042';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const hari = (n) => new Date(Date.now() + n * 24 * 3600 * 1000).toISOString().slice(0, 10);

function user(id, token, roleId, role, opdId, extra = {}) {
  state.tokens[token] = id;
  state.users[id] = { id, role_id: roleId, opd_id: opdId, nama: token, email: `${token}@mail`, status: 'aktif',
    pejabat_struktural: false, roles: { nama: role }, nip: null, jabatan: null, nik_ttd: null, ...extra };
}

function pengajuan(extra = {}) {
  state.tables.peminjaman.push({
    id: 1, nomor: 'PJM-2027-00001', peminjam_id: WARGA, opd_pemilik_id: 1, jenis_peminjaman: 'publik',
    diajukan_admin_opd: false, perlu_kepala_opd: true, nama_kegiatan: 'Seminar kepemudaan', jumlah_peserta: 80,
    status: 'menunggu_persetujuan', waktu_mulai: '2027-03-01T02:00:00Z', waktu_selesai: '2027-03-01T09:00:00Z', ...extra,
  });
}

beforeEach(() => {
  resetState();
  seedUmum();
  state.permissions[3] = ['pengajuan.verifikasi'];
  state.permissions[6] = ['pengajuan.setujui'];
  state.users[ADMIN_DISPORA] = { ...state.users[ADMIN_DISPORA], nip: '1985', jabatan: 'Pengurus Barang' };
  user(KEPALA, 'kepala', 6, 'kepala_opd', 1, { pejabat_struktural: true, nip: '1970', jabatan: 'Kepala Dinas Pemuda dan Olahraga', nik_ttd: '1471000000000001' });
  user(SEKRETARIS, 'sekretaris', 4, 'pegawai', 1, { pejabat_struktural: true, nip: '1975', jabatan: 'Sekretaris Dinas', nik_ttd: '1471000000000002' });
  user(WARGA, 'warga', 4, 'masyarakat', null, { nama: 'Dewi Lestari' });
  for (const t of ['peminjaman', 'persetujuan', 'notifikasi', 'audit_log', 'surat_izin', 'delegasi']) state.tables[t] = [];
  state.tables.detail_peminjaman = [{ id: 1, peminjaman_id: 1, aset_id: 1 }];
  state.tables.aset = [{ id: 1, nama: 'Aula Dispora', kode_aset: 'RNG-0001' }];
  let urut = 0;
  state.rpc.nomor_surat_berikutnya = (a) => { urut += 1; return { data: `SIPRA/${a.p_kode_opd}/${String(urut).padStart(5, '0')}/III/2027`, error: null }; };
  state.rpc.putuskan_pengajuan = (a) => {
    const p = state.tables.peminjaman.find((x) => x.id === a.p_peminjaman_id);
    if (p.status !== a.p_status_lama) return { data: null, error: { message: 'STATUS_BERUBAH' } };
    p.status = a.p_status_baru;
    return { data: null, error: null };
  };
});

const sebagai = (token) => (r) => r.set('Authorization', `Bearer ${token}`);
const setuju = (token, body) => sebagai(token)(request(app).post('/api/pengajuan-masuk/1/persetujuan')).send(body);
const pdfTersimpan = () => state.storage.find((x) => x.aksi === 'upload' && x.bucket === 'surat-izin');

describe('pembuatan PDF', () => {
  it('menghasilkan file PDF', async () => {
    const pdf = await buatPdfSuratIzin({
      opdPemilik: { nama: 'Dinas Pemuda dan Olahraga' }, peminjam: { nama: 'Dewi', instansi: 'Masyarakat umum' },
      aset: [{ nama: 'Aula', kode_aset: 'RNG-0001' }], nomorSurat: 'SIPRA/DISPORA/00001/III/2027',
      pengajuan: { nomor: 'PJM-1', jenis_peminjaman: 'publik', nama_kegiatan: 'Seminar', waktu_mulai: '2027-03-01T02:00:00Z', waktu_selesai: '2027-03-01T09:00:00Z' },
      penandatangan: { nama: 'Hj. Siti', nip: '1970' }, jabatanBaris: ['Kepala Dinas'], metode: 'tte',
      kodeVerifikasi: 'abc', urlVerifikasi: 'http://localhost:5173/verifikasi-surat/abc', ditandatanganiAt: new Date().toISOString(),
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(2000);
  });
});

describe('persetujuan Kepala OPD menerbitkan surat ber-TTE', () => {
  it('surat tersimpan dengan nomor, hash file, dan kode verifikasi; passphrase tidak tercatat', async () => {
    pengajuan();
    const res = await setuju('kepala', { keputusan: 'diterima', passphrase: 'rahasia-ttd-123' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'disetujui', nomor_surat: 'SIPRA/DISPORA/00001/III/2027' });

    const surat = state.tables.surat_izin[0];
    expect(surat).toMatchObject({ peminjaman_id: 1, penandatangan_id: KEPALA, metode_ttd: 'tte', keterangan_jabatan: 'langsung' });
    expect(surat.kode_verifikasi).toMatch(/^[a-f0-9]{20}$/);
    expect(surat.hash_dokumen).toBe(sha(pdfTersimpan().data));
    expect(JSON.stringify(state.tables.audit_log)).not.toContain('rahasia-ttd-123');
  });

  it('tanpa passphrase atau passphrase salah: ditolak 400, status tidak berubah, tidak ada surat', async () => {
    pengajuan();
    expect((await setuju('kepala', { keputusan: 'diterima' })).status).toBe(400);
    const salah = await setuju('kepala', { keputusan: 'diterima', passphrase: '123' });
    expect(salah.status).toBe(400);
    expect(salah.body.message).toContain('Passphrase');
    expect(state.tables.peminjaman[0].status).toBe('menunggu_persetujuan');
    expect(state.tables.surat_izin).toHaveLength(0);
  });

  it('penandatangan tanpa sertifikat TTE ditolak 400', async () => {
    pengajuan();
    state.users[KEPALA].nik_ttd = null;
    const res = await setuju('kepala', { keputusan: 'diterima', passphrase: 'rahasia-ttd-123' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('sertifikat');
  });

  it('menolak tidak butuh passphrase dan tidak menerbitkan surat', async () => {
    pengajuan();
    expect((await setuju('kepala', { keputusan: 'ditolak', catatan: 'Aula sedang direnovasi.' })).status).toBe(200);
    expect(state.tables.surat_izin).toHaveLength(0);
  });

  it('bila keputusan gagal disimpan, surat dan filenya dibatalkan lagi', async () => {
    pengajuan();
    state.rpc.putuskan_pengajuan = () => ({ data: null, error: { message: 'STATUS_BERUBAH' } });
    expect((await setuju('kepala', { keputusan: 'diterima', passphrase: 'rahasia-ttd-123' })).status).toBe(409);
    expect(state.tables.surat_izin).toHaveLength(0);
    expect(state.storage.some((x) => x.aksi === 'remove' && x.bucket === 'surat-izin')).toBe(true);
  });

  it('pejabat delegasi Plh. tercatat dengan keterangan jabatan plh', async () => {
    pengajuan();
    state.tables.delegasi.push({ id: 5, opd_id: 1, pemberi_id: KEPALA, penerima_id: SEKRETARIS, jenis: 'plh',
      mulai: hari(-1), selesai: hari(3), aktif: true });
    expect((await setuju('sekretaris', { keputusan: 'diterima', passphrase: 'rahasia-ttd-123' })).status).toBe(200);
    expect(state.tables.surat_izin[0]).toMatchObject({ penandatangan_id: SEKRETARIS, keterangan_jabatan: 'plh', metode_ttd: 'tte' });
  });
});

describe('aset kecil: Admin OPD menerbitkan surat ber-QR', () => {
  it('verifikasi diterima langsung disetujui dengan surat metode qr', async () => {
    pengajuan({ status: 'menunggu_verifikasi', perlu_kepala_opd: false });
    const res = await sebagai('token-admin')(request(app).post('/api/pengajuan-masuk/1/verifikasi')).send({ keputusan: 'diterima' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('disetujui');
    expect(state.tables.surat_izin[0]).toMatchObject({ metode_ttd: 'qr', penandatangan_id: ADMIN_DISPORA });
  });
});

describe('unduh dan verifikasi surat', () => {
  async function terbit() {
    pengajuan();
    await setuju('kepala', { keputusan: 'diterima', passphrase: 'rahasia-ttd-123' });
    return state.tables.surat_izin[0];
  }

  it('peminjam dan peninjau mendapat tautan unduh sementara; orang lain 404', async () => {
    await terbit();
    const milik = await sebagai('warga')(request(app).get('/api/pengajuan/1/surat'));
    expect(milik.status).toBe(200);
    expect(milik.body.data.url).toContain('surat-izin/1/');
    expect(milik.body.data.url_verifikasi).toMatch(/\/verifikasi-surat\/[a-f0-9]{20}$/);
    expect(milik.body.data.file_path).toBeUndefined();
    expect((await sebagai('kepala')(request(app).get('/api/pengajuan-masuk/1/surat'))).status).toBe(200);
    expect((await sebagai('sekretaris')(request(app).get('/api/pengajuan/1/surat'))).status).toBe(404);
  });

  it('sebelum terbit dijawab 404', async () => {
    pengajuan();
    expect((await sebagai('warga')(request(app).get('/api/pengajuan/1/surat'))).status).toBe(404);
  });

  it('halaman verifikasi publik (tanpa login) menampilkan isi surat tanpa kontak peminjam', async () => {
    const surat = await terbit();
    const res = await request(app).get(`/api/verifikasi-surat/${surat.kode_verifikasi}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      asli: true, berlaku: true, nomor_surat: surat.nomor_surat, peminjam: 'Dewi Lestari',
      kegiatan: 'Seminar kepemudaan', aset: ['Aula Dispora'], metode_ttd: 'tte',
      penandatangan: { nama: 'kepala', jabatan: 'Kepala Dinas Pemuda dan Olahraga' },
    });
    expect(JSON.stringify(res.body.data)).not.toContain('@mail');
  });

  it('surat dari pengajuan yang dibatalkan tidak berlaku lagi', async () => {
    const surat = await terbit();
    state.tables.peminjaman[0].status = 'batal';
    expect((await request(app).get(`/api/verifikasi-surat/${surat.kode_verifikasi}`)).body.data.berlaku).toBe(false);
  });

  it('kode yang salah dijawab 404', async () => {
    expect((await request(app).get('/api/verifikasi-surat/bukan-kode')).status).toBe(404);
    expect((await request(app).get(`/api/verifikasi-surat/${'0'.repeat(20)}`)).status).toBe(404);
  });

  it('mencocokkan file: file asli cocok, file yang diubah tidak', async () => {
    const surat = await terbit();
    const asli = pdfTersimpan().data;
    const cek = (buf) => request(app).post(`/api/verifikasi-surat/${surat.kode_verifikasi}`)
      .attach('file', buf, { filename: 'surat.pdf', contentType: 'application/pdf' });
    expect((await cek(asli)).body.data.cocok).toBe(true);
    const diubah = Buffer.concat([asli, Buffer.from('%% diubah')]);
    expect((await cek(diubah)).body.data.cocok).toBe(false);
  });
});
