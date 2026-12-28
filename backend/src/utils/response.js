// Format respons standar sesuai AGENTS.md:
// sukses -> { status: 'success', data }
// gagal  -> { status: 'fail', message }

export function success(res, data, statusCode = 200) {
  return res.status(statusCode).json({ status: 'success', data });
}

export function fail(res, message, statusCode = 400) {
  return res.status(statusCode).json({ status: 'fail', message });
}

// Pembungkus async handler supaya tidak perlu try/catch di setiap controller.
// Error yang dilempar akan ditangkap middleware error di app.js.
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// Error terkontrol dengan status HTTP tertentu, dilempar dari service/controller.
export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}
