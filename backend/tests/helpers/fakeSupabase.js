// Supabase palsu untuk tes: tidak memanggil jaringan.
// Setiap tes mengatur `state` (token yang valid, isi tabel users, izin per peran, dll).
export const state = {
  tokens: {},          // token -> auth user id
  users: {},           // id -> baris tabel users (dengan roles: { nama })
  permissions: {},     // role_id -> ['izin.a', 'izin.b']
  opd: {},             // id -> baris tabel opd
  tables: {},          // nama tabel lain -> array baris
};

export function resetState() {
  state.tokens = {};
  state.users = {};
  state.permissions = {};
  state.opd = {};
  state.tables = {};
}

class Query {
  constructor(table) {
    this.table = table;
    this.filters = [];
    this.limitN = null;
  }
  select() { return this; }
  order() { return this; }
  eq(column, value) { this.filters.push([column, value]); return this; }
  limit(n) { this.limitN = n; return this; }

  rows() {
    const get = (col) => this.filters.find(([c]) => c === col)?.[1];
    if (this.table === 'users') {
      const u = state.users[get('id')];
      return u ? [u] : [];
    }
    if (this.table === 'opd') {
      const o = state.opd[get('id')];
      return o ? [o] : [];
    }
    if (this.table === 'role_permissions') {
      const names = state.permissions[get('role_id')] || [];
      const wanted = get('permissions.nama');
      return names
        .filter((n) => wanted === undefined || n === wanted)
        .map((n) => ({ permission_id: n, permissions: { nama: n } }));
    }
    let rows = state.tables[this.table] || [];
    for (const [c, v] of this.filters) rows = rows.filter((r) => String(r[c]) === String(v));
    return this.limitN ? rows.slice(0, this.limitN) : rows;
  }

  single() { const r = this.rows(); return Promise.resolve(r.length === 1 ? { data: r[0], error: null } : { data: null, error: { message: 'not found' } }); }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] ?? null, error: null }); }
  then(resolve, reject) { return Promise.resolve({ data: this.rows(), error: null }).then(resolve, reject); }
}

export const supabaseAdmin = {
  from: (table) => new Query(table),
  auth: {
    getUser: async (token) => {
      const id = state.tokens[token];
      return id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: { message: 'invalid' } };
    },
  },
};

// Data contoh yang dipakai beberapa tes
export const ADMIN_DISPORA = '00000000-0000-0000-0000-000000000002';
export const SUPER_ADMIN = '00000000-0000-0000-0000-000000000001';

export function seedUmum() {
  state.opd[1] = { id: 1, kode: 'DISPORA', nama: 'Dinas Pemuda dan Olahraga', jenis_opd: 'dinas' };
  state.tokens['token-admin'] = ADMIN_DISPORA;
  state.tokens['token-super'] = SUPER_ADMIN;
  state.users[ADMIN_DISPORA] = {
    id: ADMIN_DISPORA, role_id: 3, opd_id: 1, nama: 'Budi Santoso', email: 'admin.dispora@pekanbaru.go.id',
    status: 'aktif', pejabat_struktural: false, roles: { nama: 'admin_opd' },
  };
  state.users[SUPER_ADMIN] = {
    id: SUPER_ADMIN, role_id: 5, opd_id: null, nama: 'Admin Super', email: 'superadmin@pekanbaru.go.id',
    status: 'aktif', pejabat_struktural: false, roles: { nama: 'super_admin' },
  };
  state.permissions[3] = ['aset.lihat', 'pengajuan.verifikasi'];
  state.permissions[5] = ['opd.kelola', 'kategori.kelola'];
}
