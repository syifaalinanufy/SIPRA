// Supabase palsu untuk tes: tidak memanggil jaringan.
// Setiap tes mengatur `state` (token yang valid, isi tabel users, izin per peran, dll).
export const state = {
  storage: [], // catatan panggilan Storage: { aksi, bucket, path }
  rpc: {}, // nama fungsi database -> (args) => ({ data, error })
  tokens: {}, // token -> auth user id
  users: {}, // id -> baris tabel users (dengan roles: { nama })
  permissions: {}, // role_id -> ['izin.a', 'izin.b']
  opd: {}, // id -> baris tabel opd
  tables: {}, // nama tabel lain -> array baris
  auth: { meta: {}, log: [], terdaftar: new Set(), galat: {} }, // Supabase Auth palsu
};

const NAMA_PERAN = {
  1: "masyarakat",
  2: "pegawai",
  3: "admin_opd",
  4: "kepala_opd",
  5: "super_admin",
};

export function resetState() {
  state.tokens = {};
  state.users = {};
  state.permissions = {};
  state.opd = {};
  state.tables = {};
  state.storage = [];
  state.rpc = {};
  state.auth = { meta: {}, log: [], terdaftar: new Set(), galat: {} };
}

// 'peminjaman.status' -> row.peminjaman.status (filter pada tabel yang di-embed)
const ambil = (row, path) =>
  path.split(".").reduce((o, k) => (o == null ? o : o[k]), row);
const nilai = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)
    ? new Date(v).getTime()
    : v;
function cocok(op, a, b) {
  switch (op) {
    case "eq":
      return String(a) === String(b);
    case "neq":
      return String(a) !== String(b);
    case "in":
      return b.map(String).includes(String(a));
    case "lt":
      return nilai(a) < nilai(b);
    case "gt":
      return nilai(a) > nilai(b);
    case "gte":
      return nilai(a) >= nilai(b);
    case "lte":
      return nilai(a) <= nilai(b);
    case "ilike":
      return String(a)
        .toLowerCase()
        .includes(b.replace(/%/g, "").toLowerCase());
    default:
      return true;
  }
}

class Query {
  constructor(table) {
    this.table = table;
    this.filters = [];
    this.limitN = null;
    this.ops = [];
    this.mode = "select";
    this.payload = null;
  }
  insert(rows) {
    this.mode = "insert";
    this.payload = rows;
    return this;
  }
  update(values) {
    this.mode = "update";
    this.payload = values;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  like(column, pattern) {
    this.ops.push(["ilike", column, pattern]);
    return this;
  }

  // Menjalankan insert/update/delete pada state.tables, lalu mengembalikan baris yang terkena.
  jalankan() {
    // Seperti Supabase asli, hasil query adalah salinan, bukan objek yang sama dengan isi tabel.
    if (this.mode === "select") return structuredClone(this.rows());
    if (this.table === "users") return this.jalankanUsers();
    const tabel = (state.tables[this.table] ||= []);
    if (this.mode === "insert") {
      const baru = (
        Array.isArray(this.payload) ? this.payload : [this.payload]
      ).map((r) => ({
        id: Math.max(0, ...tabel.map((t) => Number(t.id) || 0)) + 1,
        ...r,
      }));
      tabel.push(...baru);
      return structuredClone(baru);
    }
    const kena = this.rows();
    if (this.mode === "update")
      kena.forEach((r) => Object.assign(r, this.payload));
    if (this.mode === "delete")
      state.tables[this.table] = tabel.filter((r) => !kena.includes(r));
    return structuredClone(kena);
  }
  // Tabel users disimpan di state.users (kunci = id), dengan roles: { nama } seperti hasil join.
  jalankanUsers() {
    if (this.mode === "insert") {
      const baru = (
        Array.isArray(this.payload) ? this.payload : [this.payload]
      ).map((r) => ({
        roles: { nama: NAMA_PERAN[r.role_id] },
        ...r,
      }));
      baru.forEach((r) => {
        state.users[r.id] = r;
      });
      return structuredClone(baru);
    }
    const kena = this.rows();
    if (this.mode === "update") {
      kena.forEach((r) => {
        Object.assign(r, this.payload);
        if (this.payload.role_id)
          r.roles = { nama: NAMA_PERAN[this.payload.role_id] };
      });
    }
    if (this.mode === "delete") kena.forEach((r) => delete state.users[r.id]);
    return structuredClone(kena);
  }

  select(_kolom, opsi = {}) {
    if (opsi.count) this.hitung = { head: !!opsi.head };
    return this;
  }
  // Urutan diterapkan supaya tes yang bergantung pada urutan (mis. notifikasi terbaru dulu) realistis.
  order(column, { ascending = true } = {}) {
    this.urutan = [column, ascending];
    return this;
  }
  gte(column, value) {
    this.ops.push(["gte", column, value]);
    return this;
  }
  lte(column, value) {
    this.ops.push(["lte", column, value]);
    return this;
  }
  eq(column, value) {
    this.filters.push([column, value]);
    this.ops.push(["eq", column, value]);
    return this;
  }
  neq(column, value) {
    this.ops.push(["neq", column, value]);
    return this;
  }
  in(column, values) {
    this.ops.push(["in", column, values]);
    return this;
  }
  lt(column, value) {
    this.ops.push(["lt", column, value]);
    return this;
  }
  gt(column, value) {
    this.ops.push(["gt", column, value]);
    return this;
  }
  ilike(column, pattern) {
    this.ops.push(["ilike", column, pattern]);
    return this;
  }
  limit(n) {
    this.limitN = n;
    return this;
  }

  rows() {
    const get = (col) => this.filters.find(([c]) => c === col)?.[1];
    if (this.table === "users") {
      let semua =
        get("id") !== undefined
          ? [state.users[get("id")]].filter(Boolean)
          : Object.values(state.users);
      for (const [op, col, val] of this.ops)
        semua = semua.filter((r) => cocok(op, ambil(r, col), val));
      return semua;
    }
    if (this.table === "opd") {
      const o = state.opd[get("id")];
      return o ? [o] : [];
    }
    if (this.table === "role_permissions") {
      const names = state.permissions[get("role_id")] || [];
      const wanted = get("permissions.nama");
      return names
        .filter((n) => wanted === undefined || n === wanted)
        .map((n) => ({ permission_id: n, permissions: { nama: n } }));
    }
    let rows = state.tables[this.table] || [];
    for (const [op, col, val] of this.ops)
      rows = rows.filter((r) => cocok(op, ambil(r, col), val));
    if (this.urutan) {
      const [col, naik] = this.urutan;
      rows = [...rows].sort((x, y) => {
        const a = nilai(ambil(x, col));
        const b = nilai(ambil(y, col));
        return (a < b ? -1 : a > b ? 1 : 0) * (naik ? 1 : -1);
      });
    }
    return this.limitN ? rows.slice(0, this.limitN) : rows;
  }

  single() {
    const r = this.jalankan();
    return Promise.resolve(
      r.length === 1
        ? { data: r[0], error: null }
        : { data: null, error: { message: "not found" } },
    );
  }
  maybeSingle() {
    return Promise.resolve({ data: this.jalankan()[0] ?? null, error: null });
  }
  then(resolve, reject) {
    if (this.hitung && this.mode === "select") {
      const n = this.rows().length;
      return Promise.resolve({
        data: this.hitung.head ? null : structuredClone(this.rows()),
        count: n,
        error: null,
      }).then(resolve, reject);
    }
    return Promise.resolve({ data: this.jalankan(), error: null }).then(
      resolve,
      reject,
    );
  }
}

export const supabaseAdmin = {
  from: (table) => new Query(table),
  rpc: async (nama, args) =>
    state.rpc[nama]
      ? state.rpc[nama](args)
      : { data: null, error: { message: `rpc ${nama} belum diatur di tes` } },
  storage: {
    from: (bucket) => ({
      upload: async (path, data) => {
        state.storage.push({ aksi: "upload", bucket, path, data });
        return { error: null };
      },
      createSignedUrl: async (path, detik) => ({
        data: {
          signedUrl: `https://signed.test/${bucket}/${path}?exp=${detik}`,
        },
        error: null,
      }),
      remove: async (paths) => {
        paths.forEach((path) =>
          state.storage.push({ aksi: "remove", bucket, path }),
        );
        return { error: null };
      },
    }),
  },
  auth: {
    getUser: async (token) => {
      const id = state.tokens[token];
      return id
        ? {
            data: { user: { id, ...(state.auth.meta[id] || {}) } },
            error: null,
          }
        : { data: { user: null }, error: { message: "invalid" } };
    },
    signUp: async ({ email, password, options }) => {
      state.auth.log.push({ aksi: "signUp", email, password, options });
      if (state.auth.galat.signUp)
        return { data: {}, error: { message: state.auth.galat.signUp } };
      if (state.auth.terdaftar.has(email))
        return { data: { user: { id: "palsu", identities: [] } }, error: null };
      state.auth.terdaftar.add(email);
      const id = `10000000-0000-0000-0000-${String(state.auth.log.length).padStart(12, "0")}`;
      return {
        data: { user: { id, email, identities: [{ id }] } },
        error: null,
      };
    },
    resend: async (args) => {
      state.auth.log.push({ aksi: "resend", ...args });
      return { data: {}, error: null };
    },
    resetPasswordForEmail: async (email, options) => {
      state.auth.log.push({ aksi: "reset", email, options });
      return { data: {}, error: null };
    },
    admin: {
      inviteUserByEmail: async (email, options) => {
        state.auth.log.push({ aksi: "invite", email, options });
        if (state.auth.terdaftar.has(email))
          return {
            data: {},
            error: {
              message:
                "A user with this email address has already been registered",
            },
          };
        state.auth.terdaftar.add(email);
        const id = `20000000-0000-0000-0000-${String(state.auth.log.length).padStart(12, "0")}`;
        return { data: { user: { id, email } }, error: null };
      },
      deleteUser: async (id) => {
        state.auth.log.push({ aksi: "deleteUser", id });
        return { data: {}, error: null };
      },
    },
  },
};

// Data contoh yang dipakai beberapa tes
export const ADMIN_DISPORA = "00000000-0000-0000-0000-000000000002";
export const SUPER_ADMIN = "00000000-0000-0000-0000-000000000001";

export function seedUmum() {
  state.opd[1] = {
    id: 1,
    kode: "DISPORA",
    nama: "Dinas Pemuda dan Olahraga",
    jenis_opd: "dinas",
  };
  state.tokens["token-admin"] = ADMIN_DISPORA;
  state.tokens["token-super"] = SUPER_ADMIN;
  state.users[ADMIN_DISPORA] = {
    id: ADMIN_DISPORA,
    role_id: 3,
    opd_id: 1,
    nama: "Budi Santoso",
    email: "admin.dispora@pekanbaru.go.id",
    status: "aktif",
    pejabat_struktural: false,
    roles: { nama: "admin_opd" },
  };
  state.users[SUPER_ADMIN] = {
    id: SUPER_ADMIN,
    role_id: 5,
    opd_id: null,
    nama: "Admin Super",
    email: "superadmin@pekanbaru.go.id",
    status: "aktif",
    pejabat_struktural: false,
    roles: { nama: "super_admin" },
  };
  state.permissions[3] = ["aset.lihat", "pengajuan.verifikasi"];
  state.permissions[5] = ["opd.kelola", "kategori.kelola"];
}
