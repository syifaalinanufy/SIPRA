import { beforeEach, describe, expect, it, vi } from 'vitest';

let sesi = null;
vi.mock('../lib/supabase.js', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: sesi } }) } },
  konfigurasiLengkap: true,
}));
const { api, http, aturPenanganSesiHabis, ApiError } = await import('../lib/api.js');

// Ganti jaringan axios dengan jawaban buatan
let jawab;
let terakhir;
http.defaults.adapter = async (config) => {
  terakhir = config;
  const { status, data } = jawab(config);
  const res = { status, data, headers: {}, config, statusText: '' };
  if (status >= 400) {
    const err = new Error('gagal');
    err.response = res;
    err.config = config;
    throw err;
  }
  return res;
};

beforeEach(() => {
  sesi = null;
  aturPenanganSesiHabis(null);
});

describe('api()', () => {
  it('mengirim token Supabase dan mengembalikan isi data', async () => {
    sesi = { access_token: 'tok-123' };
    jawab = () => ({ status: 200, data: { status: 'success', data: { id: 7 } } });
    expect(await api.get('/me')).toEqual({ id: 7 });
    expect(terakhir.headers.Authorization).toBe('Bearer tok-123');
    expect(terakhir.url).toBe('/me');
  });

  it('tanpa sesi tidak mengirim header Authorization', async () => {
    jawab = () => ({ status: 200, data: { status: 'success', data: [] } });
    await api.get('/aset/katalog');
    expect(terakhir.headers.Authorization).toBeUndefined();
  });

  it('pesan gagal dari backend diteruskan apa adanya', async () => {
    jawab = () => ({ status: 409, data: { status: 'fail', message: 'Jadwal aset sudah dipesan orang lain.' } });
    const err = await api.post('/pengajuan/1/kirim').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, message: 'Jadwal aset sudah dipesan orang lain.' });
  });

  it('401 dengan token = sesi habis; 401 tanpa token tidak memicu apa-apa', async () => {
    const habis = vi.fn();
    aturPenanganSesiHabis(habis);
    jawab = () => ({ status: 401, data: { status: 'fail', message: 'Token tidak valid.' } });
    await api.get('/me').catch(() => {});
    expect(habis).not.toHaveBeenCalled();
    sesi = { access_token: 'kedaluwarsa' };
    await api.get('/me').catch(() => {});
    expect(habis).toHaveBeenCalledOnce();
  });

  it('server mati: pesan koneksi yang bisa dimengerti', async () => {
    http.defaults.adapter = async () => { throw new Error('Network Error'); };
    const err = await api.get('/me').catch((e) => e);
    expect(err.status).toBe(0);
    expect(err.message).toContain('Tidak bisa terhubung');
  });

  it('upload mengubah objek menjadi FormData', async () => {
    http.defaults.adapter = async (config) => { terakhir = config; return { status: 201, data: { status: 'success', data: { ok: true } }, headers: {}, config }; };
    const file = new File(['%PDF'], 'ktp.pdf', { type: 'application/pdf' });
    await api.upload('/pengajuan/5/dokumen', { syarat_id: 3, file, kosong: null });
    expect(terakhir.data).toBeInstanceOf(FormData);
    expect(terakhir.data.get('syarat_id')).toBe('3');
    expect(terakhir.data.get('file').name).toBe('ktp.pdf');
    expect(terakhir.data.has('kosong')).toBe(false);
  });
});
