import { supabaseAdmin } from "../../config/supabase.js";
import { AppError } from "../../utils/response.js";

// ================= HELPER =================

async function getPelanggaranOrThrow(id) {
  const { data, error } = await supabaseAdmin
    .from("pelanggaran")
    .select(
      `
      *,
      detail_peminjaman:detail_peminjaman_id ( aset:aset_id ( id, opd_id, nama, kondisi, status ) ),
      peminjaman:peminjaman_id ( opd_pemilik_id )
    `,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new AppError("Gagal mengambil data pelanggaran.", 500);
  if (!data) throw new AppError("Data pelanggaran tidak ditemukan.", 404);
  return data;
}

// OPD yang bertanggung jawab verifikasi: OPD pemilik aset yang rusak/hilang (bukan OPD peminjam).
function opdPenanggungJawab(pelanggaran) {
  return (
    pelanggaran.detail_peminjaman?.aset?.opd_id ??
    pelanggaran.peminjaman?.opd_pemilik_id ??
    null
  );
}

function pastikanBisaVerifikasi(pelanggaran, user) {
  // Aturan bisnis #1: tidak boleh memutuskan perkara sendiri, mis. Admin OPD yang meminjam aset
  // OPD-nya sendiri lalu merusaknya. Berlaku juga untuk Super Admin.
  if (pelanggaran.user_id === user.id) {
    throw new AppError(
      "Kamu tidak bisa memverifikasi atau memperpanjang tanggung jawab barangmu sendiri.",
      403,
    );
  }
  if (user.role === "super_admin") return;
  const opdPenanggung = opdPenanggungJawab(pelanggaran);
  if (user.role === "admin_opd" && opdPenanggung === user.opdId) return;
  throw new AppError(
    "Kamu tidak berwenang memverifikasi tanggung jawab barang ini.",
    403,
  );
}

function pastikanPelapor(pelanggaran, user) {
  if (user.role === "super_admin") return;
  if (pelanggaran.user_id === user.id) return;
  throw new AppError(
    "Hanya peminjam yang bersangkutan yang bisa melapor penyelesaian ini.",
    403,
  );
}

async function getPengaturanSanksi() {
  const { data, error } = await supabaseAdmin
    .from("pengaturan_sanksi")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error || !data)
    throw new AppError(
      "Pengaturan sanksi belum tersedia. Hubungi Super Admin.",
      500,
    );
  return data;
}

function tenggatBerlaku(pelanggaran) {
  // Tenggat yang dipakai: tanggal perpanjangan kalau sudah pernah diperpanjang, kalau belum pakai tenggat awal.
  return pelanggaran.perpanjangan_hingga ?? pelanggaran.tenggat;
}

// Tenggat berlaku sampai akhir hari itu (23.59.59 WIB), sama seperti proses sanksi harian di database.
// pada: saat yang dibandingkan. Untuk verifikasi dipakai waktu peminjam melapor, bukan waktu admin
// memverifikasi, karena keterlambatan verifikasi bukan salah peminjam.
function sudahLewatTenggat(pelanggaran, pada = new Date()) {
  const batas = tenggatBerlaku(pelanggaran);
  if (!batas) return false; // tidak ada tenggat = tidak berlaku aturan ini (mis. jenis "terlambat" biasa)
  const akhirHari = new Date(
    `${String(batas).slice(0, 10)}T23:59:59.999+07:00`,
  );
  return new Date(pada) > akhirHari;
}

// ================= LIST LAPORAN UNTUK SATU PELANGGARAN =================

export async function listLaporanPenyelesaian(pelanggaranId, user) {
  const pelanggaran = await getPelanggaranOrThrow(pelanggaranId);

  // Boleh dilihat oleh: pelapor sendiri, OPD penanggung jawab, atau Super Admin.
  const opdPenanggung = opdPenanggungJawab(pelanggaran);
  const berhak =
    user.role === "super_admin" ||
    pelanggaran.user_id === user.id ||
    (user.role === "admin_opd" && opdPenanggung === user.opdId);
  if (!berhak)
    throw new AppError("Kamu tidak berwenang melihat data ini.", 403);

  const { data, error } = await supabaseAdmin
    .from("laporan_penyelesaian")
    .select("*")
    .eq("pelanggaran_id", pelanggaranId)
    .order("dilaporkan_at", { ascending: false });
  if (error)
    throw new AppError("Gagal mengambil daftar laporan penyelesaian.", 500);
  return data;
}

// ================= UC-25: PEMINJAM LAPOR PENYELESAIAN =================

const BUCKET_BUKTI = "bukti-penyelesaian";

export async function laporPenyelesaian(pelanggaranId, payload, file, user) {
  const pelanggaran = await getPelanggaranOrThrow(pelanggaranId);
  pastikanPelapor(pelanggaran, user);

  if (pelanggaran.dibatalkan) {
    throw new AppError(
      "Pelanggaran ini sudah dibatalkan, tidak perlu laporan penyelesaian.",
      409,
    );
  }
  if (pelanggaran.bentuk_penyelesaian === "tidak_ada") {
    throw new AppError(
      "Pelanggaran ini tidak memerlukan laporan penyelesaian.",
      400,
    );
  }
  // Hanya dari menunggu_penyelesaian: sudah_lapor = masih ada laporan yang menunggu verifikasi;
  // selesai, lewat_tenggat, dan dialihkan (mis. ke TGR) sudah tidak bisa dilaporkan lewat sistem.
  const PESAN_STATUS = {
    sudah_lapor: "Laporan sebelumnya masih menunggu verifikasi Admin OPD.",
    selesai: "Tanggung jawab barang ini sudah selesai diverifikasi.",
    lewat_tenggat:
      "Sudah melewati tenggat penyelesaian. Hubungi Admin OPD terkait.",
    dialihkan:
      "Penyelesaian sudah dialihkan ke proses lain (mis. TGR). Hubungi Admin OPD terkait.",
  };
  if (pelanggaran.status_penyelesaian !== "menunggu_penyelesaian") {
    throw new AppError(
      PESAN_STATUS[pelanggaran.status_penyelesaian] ??
        "Pelanggaran ini tidak bisa dilaporkan.",
      409,
    );
  }
  if (sudahLewatTenggat(pelanggaran)) {
    throw new AppError(
      "Sudah melewati tenggat penyelesaian. Hubungi Admin OPD terkait.",
      409,
    );
  }
  // Kolom bukti_path di database wajib diisi (migrasi tambah_constraint)
  if (!file) {
    throw new AppError(
      "Bukti penyelesaian (nota, foto, atau dokumen garansi) wajib diunggah.",
      400,
    );
  }

  // Klaim status dulu: dua laporan yang dikirim bersamaan tidak bisa sama-sama lolos.
  const { data: diklaim, error: errKlaim } = await supabaseAdmin
    .from("pelanggaran")
    .update({ status_penyelesaian: "sudah_lapor" })
    .eq("id", pelanggaranId)
    .eq("status_penyelesaian", "menunggu_penyelesaian")
    .select("id");
  if (errKlaim)
    throw new AppError("Gagal menyimpan laporan penyelesaian.", 500);
  if (!diklaim.length)
    throw new AppError(
      "Status pelanggaran baru saja berubah. Muat ulang lalu coba lagi.",
      409,
    );
  const kembalikanStatus = () =>
    supabaseAdmin
      .from("pelanggaran")
      .update({ status_penyelesaian: "menunggu_penyelesaian" })
      .eq("id", pelanggaranId);

  const namaAman =
    file.originalname
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^[.-]+/, "")
      .slice(-80) || "bukti";
  const path = `${pelanggaranId}/${Date.now()}-${namaAman}`;
  const { error: errUpload } = await supabaseAdmin.storage
    .from(BUCKET_BUKTI)
    .upload(path, file.buffer, { contentType: file.mimetype });
  if (errUpload) {
    await kembalikanStatus();
    throw new AppError(
      'Gagal mengunggah bukti. Pastikan bucket "bukti-penyelesaian" sudah dibuat di Supabase Storage.',
      500,
    );
  }

  const { data: laporan, error } = await supabaseAdmin
    .from("laporan_penyelesaian")
    .insert({
      pelanggaran_id: pelanggaranId,
      keterangan: payload.keterangan,
      bukti_path: path,
      status: "menunggu_verifikasi",
    })
    .select()
    .single();
  if (error) {
    await kembalikanStatus();
    await supabaseAdmin.storage.from(BUCKET_BUKTI).remove([path]);
    throw new AppError("Gagal menyimpan laporan penyelesaian.", 500);
  }

  return laporan;
}

// ================= UC-26: ADMIN OPD VERIFIKASI FISIK =================

export async function verifikasiPenyelesaian(
  pelanggaranId,
  laporanId,
  payload,
  user,
) {
  const pelanggaran = await getPelanggaranOrThrow(pelanggaranId);
  pastikanBisaVerifikasi(pelanggaran, user);

  const { data: laporan, error: errGet } = await supabaseAdmin
    .from("laporan_penyelesaian")
    .select("*")
    .eq("id", laporanId)
    .eq("pelanggaran_id", pelanggaranId) // cegah verifikasi laporan milik pelanggaran lain
    .maybeSingle();
  if (errGet) throw new AppError("Gagal mengambil laporan penyelesaian.", 500);
  if (!laporan)
    throw new AppError("Laporan penyelesaian tidak ditemukan.", 404);
  if (laporan.status !== "menunggu_verifikasi") {
    throw new AppError("Laporan ini sudah pernah diverifikasi.", 409);
  }

  // .eq('status', ...) mencegah dua admin memverifikasi laporan yang sama bersamaan.
  const { data: hasil, error } = await supabaseAdmin
    .from("laporan_penyelesaian")
    .update({
      status: payload.status,
      catatan_verifikasi: payload.catatan_verifikasi ?? null,
      diverifikasi_oleh: user.id,
      diverifikasi_at: new Date().toISOString(),
    })
    .eq("id", laporanId)
    .eq("status", "menunggu_verifikasi")
    .select();
  if (error) throw new AppError("Gagal menyimpan hasil verifikasi.", 500);
  if (!hasil.length)
    throw new AppError("Laporan ini sudah pernah diverifikasi.", 409);
  const laporanBaru = hasil[0];

  // Diterima: tepat waktu bila dilaporkan sebelum tenggat, walau diverifikasi sesudahnya.
  // Ditolak: peminjam boleh melapor ulang selama tenggat (dihitung hari ini) belum lewat.
  let statusBaru;
  if (payload.status === "diterima") {
    statusBaru = sudahLewatTenggat(pelanggaran, laporan.dilaporkan_at)
      ? "lewat_tenggat"
      : "selesai";
  } else {
    statusBaru = sudahLewatTenggat(pelanggaran)
      ? "lewat_tenggat"
      : "menunggu_penyelesaian";
  }
  await supabaseAdmin
    .from("pelanggaran")
    .update({ status_penyelesaian: statusBaru })
    .eq("id", pelanggaranId);

  // Kalau bentuk penyelesaiannya perbaikan, catat sesi pemeliharaan & kembalikan aset jadi tersedia.
  const asetId = pelanggaran.detail_peminjaman?.aset?.id;
  if (
    payload.status === "diterima" &&
    asetId &&
    pelanggaran.bentuk_penyelesaian === "perbaikan"
  ) {
    await supabaseAdmin.from("pemeliharaan").insert({
      aset_id: asetId,
      pelanggaran_id: pelanggaranId,
      deskripsi: `Perbaikan selesai (verifikasi laporan #${laporanId})`,
      pelaksana: "peminjam",
      status: "selesai",
    });
    await supabaseAdmin
      .from("aset")
      .update({ status: "tersedia", kondisi: "baik" })
      .eq("id", asetId);
  }

  return {
    data: { ...laporanBaru, status_penyelesaian: statusBaru },
    dataLama: {
      laporan: { status: laporan.status },
      status_penyelesaian: pelanggaran.status_penyelesaian,
    },
  };
}

// ================= UC-42: PERPANJANGAN TENGGAT (MAKS. 1X) =================

export async function perpanjangTenggat(pelanggaranId, payload, user) {
  const pelanggaran = await getPelanggaranOrThrow(pelanggaranId);
  pastikanBisaVerifikasi(pelanggaran, user); // yang berwenang verifikasi = yang berwenang kasih perpanjangan

  if (!pelanggaran.tenggat) {
    throw new AppError(
      "Pelanggaran ini tidak punya tenggat penyelesaian.",
      400,
    );
  }
  if (pelanggaran.perpanjangan_hingga) {
    throw new AppError(
      "Tenggat untuk pelanggaran ini sudah pernah diperpanjang (maksimal 1x).",
      409,
    );
  }
  if (pelanggaran.dibatalkan) {
    throw new AppError("Pelanggaran ini sudah dibatalkan.", 409);
  }
  // Perpanjangan hanya untuk kewajiban yang masih berjalan. Yang sudah lewat tenggat (blokir
  // sudah berjalan), selesai, atau dialihkan tidak bisa diperpanjang lagi.
  if (
    !["menunggu_penyelesaian", "sudah_lapor"].includes(
      pelanggaran.status_penyelesaian,
    )
  ) {
    throw new AppError(
      "Perpanjangan hanya untuk tanggung jawab barang yang masih berjalan dan belum lewat tenggat.",
      409,
    );
  }

  const pengaturan = await getPengaturanSanksi();
  if (payload.hari > pengaturan.maks_perpanjangan_hari) {
    throw new AppError(
      `Perpanjangan maksimal ${pengaturan.maks_perpanjangan_hari} hari.`,
      400,
    );
  }

  const tenggatBaru = new Date(pelanggaran.tenggat);
  tenggatBaru.setDate(tenggatBaru.getDate() + payload.hari);

  const { data, error } = await supabaseAdmin
    .from("pelanggaran")
    .update({
      perpanjangan_hingga: tenggatBaru.toISOString().slice(0, 10),
      alasan_perpanjangan: payload.alasan_perpanjangan,
    })
    .eq("id", pelanggaranId)
    .select()
    .single();
  if (error) throw new AppError("Gagal menyimpan perpanjangan tenggat.", 500);
  return {
    data,
    dataLama: {
      perpanjangan_hingga: pelanggaran.perpanjangan_hingga,
      alasan_perpanjangan: pelanggaran.alasan_perpanjangan,
    },
  };
}
