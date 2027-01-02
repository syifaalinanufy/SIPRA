// Alamat frontend untuk tautan di email (konfirmasi pendaftaran, undangan, atur kata sandi).
// Alamat ini juga harus terdaftar di Supabase: Authentication -> URL Configuration -> Redirect URLs.
export function alamatAplikasi() {
  return (process.env.PUBLIC_APP_URL || (process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0])
    .trim()
    .replace(/\/$/, '');
}
