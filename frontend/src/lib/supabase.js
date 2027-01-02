import { createClient } from '@supabase/supabase-js';

// Frontend hanya memakai Supabase untuk login (AGENTS.md). Semua data lewat API Express.
// Kunci yang dipakai di sini adalah anon key; service role key tidak boleh ada di frontend.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const konfigurasiLengkap = Boolean(url && anonKey);

export const supabase = konfigurasiLengkap
  ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;
