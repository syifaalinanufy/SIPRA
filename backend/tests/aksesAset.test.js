import { describe, it, expect } from 'vitest';
import { jenisPeminjamanUntuk, bolehLihatDiKatalog } from '../src/modules/peminjaman/aksesAset.js';

const pegawaiDispora = { role: 'pegawai', opdId: 1 };
const adminKominfo = { role: 'admin_opd', opdId: 2 };
const masyarakat = { role: 'masyarakat', opdId: null };
const superAdmin = { role: 'super_admin', opdId: null };
const aset = (tingkat, extra = {}) => ({ id: 10, opd_id: 1, tingkat_akses: tingkat, semua_opd: true, ...extra });

describe('jenisPeminjamanUntuk (aturan bisnis #4: tingkat akses bertingkat)', () => {
  it('aset tidak_dipinjam tidak bisa dipinjam siapa pun', () => {
    for (const u of [undefined, masyarakat, pegawaiDispora, adminKominfo]) {
      expect(jenisPeminjamanUntuk(u, aset('tidak_dipinjam'))).toBeNull();
    }
  });

  it('pengunjung dan masyarakat hanya bisa aset publik', () => {
    expect(jenisPeminjamanUntuk(undefined, aset('publik'))).toBe('publik');
    expect(jenisPeminjamanUntuk(masyarakat, aset('publik'))).toBe('publik');
    expect(jenisPeminjamanUntuk(masyarakat, aset('antar_opd'))).toBeNull();
    expect(jenisPeminjamanUntuk(masyarakat, aset('internal'))).toBeNull();
  });

  it('pegawai OPD pemilik meminjam internal untuk semua tingkat yang bisa dipinjam', () => {
    for (const t of ['internal', 'antar_opd', 'publik']) {
      expect(jenisPeminjamanUntuk(pegawaiDispora, aset(t))).toBe('internal');
    }
  });

  it('OPD lain tidak bisa meminjam aset internal', () => {
    expect(jenisPeminjamanUntuk(adminKominfo, aset('internal'))).toBeNull();
  });

  it('antar_opd untuk semua OPD terbuka bagi OPD lain', () => {
    expect(jenisPeminjamanUntuk(adminKominfo, aset('antar_opd'))).toBe('antar_opd');
  });

  it('antar_opd dengan whitelist hanya terbuka bagi OPD yang terdaftar', () => {
    const terbatas = aset('antar_opd', { semua_opd: false });
    expect(jenisPeminjamanUntuk(adminKominfo, terbatas)).toBeNull();
    expect(jenisPeminjamanUntuk(adminKominfo, terbatas, new Set([10]))).toBe('antar_opd');
  });

  it('aset publik milik OPD lain dipinjam OPD sebagai antar_opd', () => {
    expect(jenisPeminjamanUntuk(adminKominfo, aset('publik', { semua_opd: false }))).toBe('antar_opd');
  });

  it('Super Admin tidak meminjam, tapi bisa melihat katalog', () => {
    expect(jenisPeminjamanUntuk(superAdmin, aset('publik'))).toBeNull();
    expect(bolehLihatDiKatalog(superAdmin, aset('internal'))).toBe(true);
    expect(bolehLihatDiKatalog(superAdmin, aset('tidak_dipinjam'))).toBe(false);
  });
});
