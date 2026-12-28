import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/config/supabase.js', () => import('./helpers/fakeSupabase.js'));
const { scopeOpd, assertOwnsOpd } = await import('../src/middleware/scopeOpd.js');

function fakeRes() {
  return { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}

describe('scopeOpd (aturan bisnis #2: batas data per OPD)', () => {
  it('Admin OPD dibatasi ke opd_id miliknya', () => {
    const req = { user: { role: 'admin_opd', opdId: 7 } };
    scopeOpd(req, fakeRes(), () => {});
    expect(req.opdScope).toBe(7);
  });

  it('Super Admin tidak dibatasi', () => {
    const req = { user: { role: 'super_admin', opdId: null } };
    scopeOpd(req, fakeRes(), () => {});
    expect(req.opdScope).toBeNull();
  });

  it('akun tanpa OPD (masyarakat) ditolak, bukan dibiarkan tanpa filter', () => {
    const req = { user: { role: 'masyarakat', opdId: null } };
    const res = fakeRes();
    let lanjut = false;
    scopeOpd(req, res, () => { lanjut = true; });
    expect(lanjut).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('assertOwnsOpd menolak data OPD lain dengan 403', () => {
    const res = fakeRes();
    expect(assertOwnsOpd({ user: { role: 'kepala_opd', opdId: 1 } }, res, 2)).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('assertOwnsOpd meloloskan data OPD sendiri', () => {
    expect(assertOwnsOpd({ user: { role: 'admin_opd', opdId: 1 } }, fakeRes(), 1)).toBe(true);
  });
});
