import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../src/config/supabase.js", () => import("./helpers/fakeSupabase.js"));
const { state, resetState, seedUmum, ADMIN_DISPORA } =
  await import("./helpers/fakeSupabase.js");
const { default: app } = await import("../src/app.js");

// OPD 1 = Dispora (pemilik aset), OPD 2 = Diskominfo.
const KEPALA_DISPORA = "00000000-0000-0000-0000-000000000010";
const SEKRETARIS_DISPORA = "00000000-0000-0000-0000-000000000011"; // pejabat struktural, penerima delegasi
const STAF_DISPORA = "00000000-0000-0000-0000-000000000012"; // bukan pejabat struktural
const ADMIN_KOMINFO = "00000000-0000-0000-0000-000000000013";
const KEPALA_KOMINFO = "00000000-0000-0000-0000-000000000014";
const WARGA = "00000000-0000-0000-0000-000000000015";

const hari = (n) =>
  new Date(Date.now() + n * 24 * 3600 * 1000).toISOString().slice(0, 10);

function user(id, token, roleId, role, opdId, extra = {}) {
  state.tokens[token] = id;
  state.users[id] = {
    id,
    role_id: roleId,
    opd_id: opdId,
    nama: token,
    email: `${token}@mail`,
    no_hp: "08",
    jabatan: null,
    status: "aktif",
    pejabat_struktural: false,
    roles: { nama: role },
    ...extra,
  };
}

let idSeq = 0;
function pengajuan(extra = {}) {
  idSeq += 1;
  const row = {
    id: idSeq,
    nomor: `PJM-2027-${String(idSeq).padStart(5, "0")}`,
    peminjam_id: WARGA,
    opd_pemilik_id: 1,
    jenis_peminjaman: "publik",
    diajukan_admin_opd: false,
    perlu_kepala_opd: true,
    nama_kegiatan: "Seminar",
    status: "menunggu_verifikasi",
    waktu_mulai: "2027-03-01T02:00:00Z",
    waktu_selesai: "2027-03-01T04:00:00Z",
    created_at: "2027-01-01T00:00:00Z",
    ...extra,
  };
  state.tables.peminjaman.push(row);
  state.tables.detail_peminjaman.push({
    id: idSeq,
    peminjaman_id: row.id,
    aset_id: 1,
  });
  return row;
}

beforeEach(() => {
  resetState();
  seedUmum();
  idSeq = 0;
  state.permissions[3] = [
    "pengajuan.verifikasi",
    "pengajuan.setujui",
    "pengajuan.buat",
  ];
  state.permissions[4] = [
    "pengajuan.buat",
    "pengajuan.ubah",
    "pengajuan.batal",
  ];
  state.permissions[6] = ["pengajuan.setujui", "delegasi.kelola"];
  user(KEPALA_DISPORA, "kepala", 6, "kepala_opd", 1, {
    pejabat_struktural: true,
    nip: "1970",
    jabatan: "Kepala Dinas Pemuda dan Olahraga",
    nik_ttd: "1471000000000001",
  });
  user(SEKRETARIS_DISPORA, "sekretaris", 4, "pegawai", 1, {
    pejabat_struktural: true,
    nip: "1975",
    jabatan: "Sekretaris Dinas",
    nik_ttd: "1471000000000002",
  });
  user(STAF_DISPORA, "staf", 4, "pegawai", 1);
  user(ADMIN_KOMINFO, "admin-kominfo", 3, "admin_opd", 2);
  user(KEPALA_KOMINFO, "kepala-kominfo", 6, "kepala_opd", 2, {
    pejabat_struktural: true,
  });
  user(WARGA, "warga", 4, "masyarakat", null);

  state.tables.peminjaman = [];
  state.tables.detail_peminjaman = [];
  state.tables.dokumen_peminjaman = [];
  state.tables.persetujuan = [];
  state.tables.notifikasi = [];
  state.tables.audit_log = [];
  state.tables.delegasi = [];
  state.tables.blokir_akun = [];
  state.tables.pelanggaran = [];
  state.tables.blokir_jadwal = [];
  state.tables.aset = [
    {
      id: 1,
      nama: "Aula Dispora",
      kode_aset: "RNG-0001",
      jenis: "ruangan",
      opd_id: 1,
      kategori_id: 5,
      kategori: { id: 5, parent_id: null },
      status: "tersedia",
      tingkat_akses: "publik",
      cukup_admin: false,
    },
  ];
  state.tables.surat_izin = [];
  state.tables.opd = [];
  state.rpc.nomor_surat_berikutnya = (a) => ({
    data: `SIPRA/${a.p_kode_opd}/0000${state.tables.surat_izin.length + 1}/I/2027`,
    error: null,
  });
  state.tables.syarat_dokumen = [
    {
      id: 1,
      nama_dokumen: "KTP",
      berlaku_untuk: "publik",
      wajib: true,
      aset_id: null,
      kategori_id: 5,
    },
  ];

  // Versi tes dari fungsi database putuskan_pengajuan (logika aslinya diuji di PostgreSQL).
  state.rpc.putuskan_pengajuan = (a) => {
    const p = state.tables.peminjaman.find((x) => x.id === a.p_peminjaman_id);
    if (p.peminjam_id === a.p_user_id)
      return { data: null, error: { message: "PENGAJUAN_SENDIRI" } };
    if (p.status !== a.p_status_lama)
      return { data: null, error: { message: "STATUS_BERUBAH" } };
    p.status = a.p_status_baru;
    const catat = (tahap, peran, keputusan, catatan, delegasi_id = null) =>
      state.tables.persetujuan.push({
        id: state.tables.persetujuan.length + 1,
        peminjaman_id: p.id,
        user_id: a.p_user_id,
        delegasi_id,
        tahap,
        peran,
        keputusan,
        catatan,
        waktu: new Date().toISOString(),
      });
    catat(a.p_tahap, a.p_peran, a.p_keputusan, a.p_catatan, a.p_delegasi_id);
    if (a.p_sekaligus_setujui)
      catat(
        "persetujuan",
        "admin_opd",
        "diterima",
        "Aset kecil: cukup disetujui Admin OPD",
      );
    return { data: null, error: null };
  };
  state.rpc.kirim_pengajuan = (a) => {
    state.tables.peminjaman.find((x) => x.id === a.p_peminjaman_id).status =
      a.p_status_baru;
    return { data: null, error: null };
  };
});

const sebagai = (token) => (r) => r.set("Authorization", `Bearer ${token}`);
const admin = sebagai("token-admin");
const kepala = sebagai("kepala");
const verif = (as, id, body) =>
  as(request(app).post(`/api/pengajuan-masuk/${id}/verifikasi`)).send(body);
const setuju = (as, id, body) =>
  as(request(app).post(`/api/pengajuan-masuk/${id}/persetujuan`)).send(body);

describe("GET /api/pengajuan-masuk", () => {
  it("Admin OPD melihat pengajuan yang menunggu verifikasi di OPD-nya saja", async () => {
    pengajuan();
    pengajuan({ opd_pemilik_id: 2 });
    pengajuan({ status: "draf" });
    const res = await admin(request(app).get("/api/pengajuan-masuk"));
    expect(res.status).toBe(200);
    expect(res.body.data.tahap).toBe("verifikasi");
    expect(res.body.data.items.map((p) => p.id)).toEqual([1]);
  });

  it("Kepala OPD melihat yang menunggu persetujuan; peminjam biasa ditolak 403", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    const res = await kepala(request(app).get("/api/pengajuan-masuk"));
    expect(res.body.data).toMatchObject({
      tahap: "persetujuan",
      status: "menunggu_persetujuan",
    });
    expect(res.body.data.items).toHaveLength(1);
    expect(
      (await sebagai("warga")(request(app).get("/api/pengajuan-masuk"))).status,
    ).toBe(403);
  });

  it("detail untuk peninjau berisi data peminjam dan tautan dokumen sementara", async () => {
    pengajuan();
    state.tables.dokumen_peminjaman.push({
      id: 7,
      peminjaman_id: 1,
      syarat_id: 1,
      file_path: "1/1-ktp.pdf",
      uploaded_at: "x",
    });
    const res = await admin(request(app).get("/api/pengajuan-masuk/1"));
    expect(res.status).toBe(200);
    expect(res.body.data.peminjam).toMatchObject({
      nama: "warga",
      peran: "masyarakat",
    });
    expect(res.body.data.syarat_dokumen[0].dokumen[0].url).toContain(
      "dokumen-peminjaman/1/1-ktp.pdf?exp=300",
    );
  });

  it("OPD lain, peminjam biasa, dan draf dijawab 404", async () => {
    pengajuan();
    pengajuan({ status: "draf" });
    expect(
      (
        await sebagai("admin-kominfo")(
          request(app).get("/api/pengajuan-masuk/1"),
        )
      ).status,
    ).toBe(404);
    expect(
      (await sebagai("staf")(request(app).get("/api/pengajuan-masuk/1")))
        .status,
    ).toBe(404);
    expect(
      (await admin(request(app).get("/api/pengajuan-masuk/2"))).status,
    ).toBe(404);
  });
});

describe("POST /:id/verifikasi (UC-23)", () => {
  it("diterima: diteruskan ke Kepala OPD, tercatat, peminjam diberi tahu", async () => {
    pengajuan();
    const res = await verif(admin, 1, { keputusan: "diterima" });
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0].status).toBe("menunggu_persetujuan");
    expect(state.tables.persetujuan).toMatchObject([
      {
        tahap: "verifikasi",
        peran: "admin_opd",
        keputusan: "diterima",
        user_id: ADMIN_DISPORA,
      },
    ]);
    expect(state.tables.notifikasi[0]).toMatchObject({
      user_id: WARGA,
      judul: "Pengajuan PJM-2027-00001 lolos verifikasi",
    });
    expect(state.tables.audit_log.at(-1)).toMatchObject({
      aksi: "verifikasi_pengajuan",
      data_lama: { status: "menunggu_verifikasi" },
    });
  });

  it("semua aset kecil: diterima Admin OPD langsung disetujui", async () => {
    pengajuan({ perlu_kepala_opd: false });
    await verif(admin, 1, { keputusan: "diterima" });
    expect(state.tables.peminjaman[0].status).toBe("disetujui");
    expect(state.tables.persetujuan.map((r) => r.tahap)).toEqual([
      "verifikasi",
      "persetujuan",
    ]);
  });

  it("revisi dan tolak wajib bercatatan", async () => {
    pengajuan();
    expect((await verif(admin, 1, { keputusan: "revisi" })).status).toBe(400);
    const res = await verif(admin, 1, {
      keputusan: "revisi",
      catatan: "KTP buram, unggah ulang.",
    });
    expect(res.status).toBe(200);
    expect(state.tables.peminjaman[0].status).toBe("perlu_revisi");
    expect(state.tables.notifikasi[0].pesan).toContain("KTP buram");
  });

  it("ditolak", async () => {
    pengajuan();
    await verif(admin, 1, {
      keputusan: "ditolak",
      catatan: "Kegiatan komersial tidak diizinkan.",
    });
    expect(state.tables.peminjaman[0].status).toBe("ditolak");
  });

  it("Admin OPD lain tidak bisa (404), Kepala OPD tidak punya izin verifikasi (403)", async () => {
    pengajuan();
    expect(
      (await verif(sebagai("admin-kominfo"), 1, { keputusan: "diterima" }))
        .status,
    ).toBe(404);
    expect((await verif(kepala, 1, { keputusan: "diterima" })).status).toBe(
      403,
    );
  });

  it("tidak boleh memverifikasi pengajuan sendiri (aturan #3)", async () => {
    pengajuan({ peminjam_id: ADMIN_DISPORA });
    const res = await verif(admin, 1, { keputusan: "diterima" });
    expect(res.status).toBe(403);
    expect(state.tables.persetujuan).toHaveLength(0);
  });

  it("status yang tidak menunggu verifikasi dijawab 409", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    expect((await verif(admin, 1, { keputusan: "diterima" })).status).toBe(409);
  });

  it("dua peninjau bersamaan: yang kalah mendapat 409", async () => {
    pengajuan();
    const asli = state.rpc.putuskan_pengajuan;
    state.rpc.putuskan_pengajuan = (a) => {
      state.tables.peminjaman[0].status = "ditolak";
      return asli(a);
    };
    expect((await verif(admin, 1, { keputusan: "diterima" })).status).toBe(409);
  });
});

describe("POST /:id/persetujuan (UC-24)", () => {
  it("Kepala OPD pemilik menyetujui", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    const res = await setuju(kepala, 1, {
      keputusan: "diterima",
      passphrase: "rahasia-ttd",
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: "disetujui",
      peran: "kepala_opd",
    });
    expect(state.tables.notifikasi[0].judul).toContain("disetujui");
  });

  it("Kepala OPD lain tidak bisa melihat maupun menyetujui (404)", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    expect(
      (await setuju(sebagai("kepala-kominfo"), 1, { keputusan: "diterima" }))
        .status,
    ).toBe(404);
  });

  it("Admin OPD tidak bisa menyetujui di tahap persetujuan Kepala OPD (403)", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    expect((await setuju(admin, 1, { keputusan: "diterima" })).status).toBe(
      403,
    );
  });

  it("pejabat dengan delegasi aktif bisa menyetujui, tercatat sebagai delegasi", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    state.tables.delegasi.push({
      id: 9,
      opd_id: 1,
      pemberi_id: KEPALA_DISPORA,
      penerima_id: SEKRETARIS_DISPORA,
      jenis: "plh",
      mulai: hari(-1),
      selesai: hari(2),
      aktif: true,
    });
    const res = await setuju(sebagai("sekretaris"), 1, {
      keputusan: "diterima",
      passphrase: "rahasia-ttd",
    });
    expect(res.status).toBe(200);
    expect(state.tables.persetujuan[0]).toMatchObject({
      peran: "delegasi",
      delegasi_id: 9,
    });
  });

  it("delegasi yang sudah berakhir, dinonaktifkan, atau untuk OPD lain tidak berlaku", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    const dasar = {
      opd_id: 1,
      pemberi_id: KEPALA_DISPORA,
      penerima_id: SEKRETARIS_DISPORA,
      jenis: "plh",
      aktif: true,
    };
    state.tables.delegasi.push({
      id: 1,
      ...dasar,
      mulai: hari(-5),
      selesai: hari(-1),
    });
    state.tables.delegasi.push({
      id: 2,
      ...dasar,
      mulai: hari(-1),
      selesai: hari(2),
      aktif: false,
    });
    state.tables.delegasi.push({
      id: 3,
      ...dasar,
      opd_id: 2,
      mulai: hari(-1),
      selesai: hari(2),
    });
    expect(
      (await setuju(sebagai("sekretaris"), 1, { keputusan: "diterima" }))
        .status,
    ).toBe(404);
  });

  it("delegasi kepada non-pejabat struktural tidak berlaku (aturan #10)", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    state.tables.delegasi.push({
      id: 1,
      opd_id: 1,
      pemberi_id: KEPALA_DISPORA,
      penerima_id: STAF_DISPORA,
      jenis: "an",
      mulai: hari(-1),
      selesai: hari(2),
      aktif: true,
    });
    expect(
      (await setuju(sebagai("staf"), 1, { keputusan: "diterima" })).status,
    ).toBe(404);
  });

  it("pejabat delegasi tidak boleh menyetujui pengajuannya sendiri", async () => {
    pengajuan({
      status: "menunggu_persetujuan",
      peminjam_id: SEKRETARIS_DISPORA,
    });
    state.tables.delegasi.push({
      id: 9,
      opd_id: 1,
      pemberi_id: KEPALA_DISPORA,
      penerima_id: SEKRETARIS_DISPORA,
      jenis: "plh",
      mulai: hari(-1),
      selesai: hari(2),
      aktif: true,
    });
    expect(
      (await setuju(sebagai("sekretaris"), 1, { keputusan: "diterima" }))
        .status,
    ).toBe(403);
  });

  it("ditolak wajib bercatatan", async () => {
    pengajuan({ status: "menunggu_persetujuan" });
    expect((await setuju(kepala, 1, { keputusan: "ditolak" })).status).toBe(
      400,
    );
    expect(
      (
        await setuju(kepala, 1, {
          keputusan: "ditolak",
          catatan: "Aula dipakai acara wali kota.",
        })
      ).status,
    ).toBe(200);
    expect(state.tables.peminjaman[0].status).toBe("ditolak");
  });
});

describe("alur revisi dari sisi peminjam", () => {
  it("peminjam melihat catatan revisi, lalu bisa memperbaiki dan mengirim ulang", async () => {
    pengajuan();
    state.tables.dokumen_peminjaman.push({
      id: 1,
      peminjaman_id: 1,
      syarat_id: 1,
      file_path: "1/a.pdf",
      uploaded_at: "x",
    });
    await verif(admin, 1, {
      keputusan: "revisi",
      catatan: "KTP buram, unggah ulang.",
    });

    const warga = sebagai("warga");
    const detail = await warga(request(app).get("/api/pengajuan/1"));
    expect(detail.body.data.riwayat).toMatchObject([
      {
        tahap: "verifikasi",
        keputusan: "revisi",
        catatan: "KTP buram, unggah ulang.",
      },
    ]);
    expect(detail.body.data.riwayat[0].user_id).toBeUndefined();
    expect(detail.body.data.syarat_dokumen[0].dokumen[0].url).toBeUndefined();

    state.tables.peminjaman[0].waktu_mulai = new Date(
      Date.now() + 7 * 24 * 3600 * 1000,
    ).toISOString();
    const kirim = await warga(request(app).post("/api/pengajuan/1/kirim"));
    expect(kirim.status).toBe(200);
    expect(state.tables.peminjaman[0].status).toBe("menunggu_verifikasi");
  });
});

describe("Super Admin hanya memantau", () => {
  it("bisa melihat daftar dan detail pengajuan semua OPD", async () => {
    const p = pengajuan({ status: "menunggu_verifikasi" });
    const sa = (r) => r.set("Authorization", "Bearer token-super");
    const list = await sa(
      request(app).get("/api/pengajuan-masuk?tahap=verifikasi"),
    );
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((x) => x.id)).toContain(p.id);
    expect(
      (await sa(request(app).get(`/api/pengajuan-masuk/${p.id}`))).status,
    ).toBe(200);
  });

  it("tidak bisa memverifikasi atau menyetujui, walau diberi izinnya", async () => {
    state.permissions[1] = ["pengajuan.verifikasi", "pengajuan.setujui"];
    const sa = (r) => r.set("Authorization", "Bearer token-super");
    const p1 = pengajuan({ status: "menunggu_verifikasi" });
    const ver = await sa(
      request(app).post(`/api/pengajuan-masuk/${p1.id}/verifikasi`),
    ).send({ keputusan: "diterima" });
    expect(ver.status).toBe(403);
    const p2 = pengajuan({ status: "menunggu_persetujuan" });
    const set = await sa(
      request(app).post(`/api/pengajuan-masuk/${p2.id}/persetujuan`),
    ).send({ keputusan: "diterima", passphrase: "rahasia-tte-123" });
    expect(set.status).toBe(403);
    expect(state.tables.peminjaman.find((x) => x.id === p1.id).status).toBe(
      "menunggu_verifikasi",
    );
    expect(state.tables.peminjaman.find((x) => x.id === p2.id).status).toBe(
      "menunggu_persetujuan",
    );
  });
});
