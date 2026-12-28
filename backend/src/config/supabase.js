import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error(
    'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di backend/.env. ' +
    'Jangan pernah commit nilai asli file .env ke repo.'
  );
}

// PENTING: service role key HANYA dipakai di sini (backend), tidak pernah di frontend.
// Service role otomatis melewati RLS, jadi semua batasan akses (RBAC, batas per OPD)
// harus dicek manual di middleware/service, bukan diserahkan ke RLS.
export const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
