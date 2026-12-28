import { fail } from "../utils/response.js";

// Middleware error terakhir di rantai Express (4 parameter = ditandai Express sebagai error handler).
// Menangkap error dari asyncHandler, AppError, atau error tak terduga lainnya.
export function errorHandler(err, req, res, next) {
  // Error dari multer (mis. file terlalu besar) adalah kesalahan input, bukan server.
  if (err.name === "MulterError") {
    const pesan =
      err.code === "LIMIT_FILE_SIZE"
        ? "Ukuran file terlalu besar."
        : "File yang diunggah tidak valid.";
    return fail(res, pesan, 400);
  }

  const statusCode = err.statusCode || 500;

  if (statusCode >= 500) {
    // Error tak terduga: log lengkap di server, jangan bocorkan detail ke klien.
    console.error("[ERROR]", req.method, req.originalUrl, err);
    return fail(res, "Terjadi kesalahan pada server.", 500);
  }

  return fail(res, err.message || "Permintaan tidak valid.", statusCode);
}

export function notFoundHandler(req, res) {
  return fail(
    res,
    `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    404,
  );
}
