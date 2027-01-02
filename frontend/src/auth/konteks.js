import { createContext, useContext } from 'react';

// Dipisah dari AuthContext.jsx supaya file komponen hanya mengekspor komponen (fast refresh).
export const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>.');
  return ctx;
}
