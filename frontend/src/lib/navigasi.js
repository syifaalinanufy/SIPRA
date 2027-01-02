// Hanya alamat di dalam aplikasi yang boleh jadi tujuan setelah masuk (cegah open redirect).
export function tujuanAman(kembali) {
  if (!kembali || !kembali.startsWith('/') || kembali.startsWith('//') || kembali.startsWith('/\\')) return '/beranda';
  if (kembali.startsWith('/masuk')) return '/beranda';
  return kembali;
}
