import axios from 'axios';
import { supabase } from './supabase.js';

// Satu pintu untuk memanggil backend:
// - token login Supabase otomatis dikirim sebagai "Authorization: Bearer ..."
// - jawaban { status: 'success', data } langsung dikembalikan sebagai data-nya
// - jawaban gagal dijadikan ApiError berisi pesan dari backend (sudah berbahasa Indonesia)
// - 401 (sesi habis) memanggil penanganSesiHabis, yang dipasang oleh AuthProvider

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const dasar = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

export const http = axios.create({ baseURL: `${dasar}/api`, timeout: 30000 });

let penanganSesiHabis = null;
export function aturPenanganSesiHabis(fn) {
  penanganSesiHabis = fn;
}

http.interceptors.request.use(async (config) => {
  const { data } = (await supabase?.auth.getSession()) ?? { data: {} };
  const token = data?.session?.access_token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    config.denganToken = true;
  }
  return config;
});

export function keApiError(err) {
  if (err instanceof ApiError) return err;
  if (err.response) {
    const { status, data } = err.response;
    const pesan = data?.message || (status >= 500 ? 'Terjadi kesalahan pada server.' : 'Permintaan tidak dapat diproses.');
    return new ApiError(pesan, status);
  }
  if (err.code === 'ECONNABORTED') return new ApiError('Server terlalu lama menjawab. Coba lagi.', 0);
  return new ApiError('Tidak bisa terhubung ke server. Periksa koneksi internet atau pastikan backend berjalan.', 0);
}

async function kirim(config) {
  try {
    const res = await http.request(config);
    if (config.responseType === 'blob') return res.data;
    return res.data?.data;
  } catch (err) {
    const apiErr = keApiError(err);
    // 401 hanya berarti "sesi habis" bila permintaan tadi membawa token.
    if (apiErr.status === 401 && err.config?.denganToken) penanganSesiHabis?.();
    throw apiErr;
  }
}

// Pemakaian: await api.get('/pengajuan', { status: 'draf' })
//            await api.post('/pengajuan', { ... })
//            await api.upload('/pengajuan/5/dokumen', { syarat_id: 3, file })
export const api = {
  get: (url, params) => kirim({ method: 'get', url, params }),
  post: (url, body) => kirim({ method: 'post', url, data: body }),
  patch: (url, body) => kirim({ method: 'patch', url, data: body }),
  delete: (url) => kirim({ method: 'delete', url }),
  // Kirim form multipart. Nilai File/Blob jadi berkas, sisanya jadi field teks.
  upload: (url, fields, { method = 'post' } = {}) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined || v === null) continue;
      form.append(k, v instanceof Blob ? v : String(v));
    }
    return kirim({ method, url, data: form });
  },
  // Unduh berkas (mis. PDF) sebagai Blob
  unduh: (url, params) => kirim({ method: 'get', url, params, responseType: 'blob' }),
};
