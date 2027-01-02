// Komponen dasar yang dipakai semua layar, mengikuti gaya prototype SIPRA.
// Tambahkan komponen baru di sini bila dipakai di lebih dari satu layar.

const gabung = (...kelas) => kelas.filter(Boolean).join(' ');

const GAYA_TOMBOL = {
  utama: 'border-transparent bg-navy-600 text-white hover:bg-navy-700',
  kedua: 'border-garis-kuat bg-white text-teks hover:bg-navy-50',
  bahaya: 'border-[#f1b8b2] bg-white text-bahaya-600 hover:bg-bahaya-50',
  emas: 'border-transparent bg-emas-500 text-teks hover:bg-emas-600',
  hantu: 'border-transparent bg-transparent text-navy-600 hover:bg-navy-50',
};

export function Tombol({ varian = 'utama', memuat = false, className, children, disabled, type = 'button', ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || memuat}
      aria-busy={memuat || undefined}
      className={gabung(
        'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-[18px] text-sm font-semibold transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-45',
        GAYA_TOMBOL[varian],
        className,
      )}
      {...props}
    >
      {memuat && <Pemutar ukuran="sm" />}
      {children}
    </button>
  );
}

export function Kartu({ className, children, ...props }) {
  return (
    <div className={gabung('rounded-[14px] border border-garis bg-white', className)} {...props}>
      {children}
    </div>
  );
}

const WARNA_LENCANA = {
  hijau: 'bg-sukses-50 text-sukses-700',
  emas: 'bg-emas-100 text-[#6b5000]',
  biru: 'bg-navy-100 text-[#1e40af]',
  merah: 'bg-bahaya-50 text-bahaya-700',
  abu: 'bg-[#edf0f5] text-[#3e4757]',
  ungu: 'bg-[#f1ebff] text-[#5b21b6]',
};

export function Lencana({ warna = 'abu', children }) {
  return (
    <span className={gabung('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold', WARNA_LENCANA[warna])}>
      {children}
    </span>
  );
}

const GAYA_PESAN = {
  sukses: 'bg-sukses-50 text-sukses-700 border-[#b9dcc7]',
  peringatan: 'bg-peringatan-50 text-peringatan-700 border-[#f5d98b]',
  galat: 'bg-bahaya-50 text-bahaya-700 border-[#f1b8b2]',
  info: 'bg-navy-100 text-[#1e3a8a] border-[#bcd0fb]',
};

// Kotak pesan di dalam halaman. role="alert" untuk galat supaya dibacakan pembaca layar.
export function Pesan({ jenis = 'info', judul, children, className }) {
  return (
    <div role={jenis === 'galat' ? 'alert' : 'status'} className={gabung('rounded-xl border px-4 py-3.5', GAYA_PESAN[jenis], className)}>
      {judul && <p className="font-semibold">{judul}</p>}
      {children && <div className={judul ? 'mt-0.5' : ''}>{children}</div>}
    </div>
  );
}

export function Pemutar({ ukuran = 'md', label }) {
  const besar = ukuran === 'sm' ? 'h-4 w-4 border-2' : 'h-8 w-8 border-[3px]';
  return (
    <span role={label ? 'status' : undefined} className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={gabung('inline-block animate-spin rounded-full border-current border-r-transparent', besar)} />
      {label && <span className="text-redup">{label}</span>}
    </span>
  );
}

export function LayarMemuat({ label = 'Memuat…' }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-navy-600">
      <Pemutar label={label} />
    </div>
  );
}

export function KepalaHalaman({ judul, deskripsi, aksi }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold">{judul}</h1>
        {deskripsi && <p className="mt-1 max-w-2xl text-redup">{deskripsi}</p>}
      </div>
      {aksi && <div className="flex flex-wrap gap-2">{aksi}</div>}
    </div>
  );
}

export function Kosong({ judul, children, aksi }) {
  return (
    <Kartu className="px-6 py-12 text-center">
      <p className="font-semibold">{judul}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-redup">{children}</p>}
      {aksi && <div className="mt-4">{aksi}</div>}
    </Kartu>
  );
}

// Label + input + pesan bantuan/galat, dengan id yang terhubung untuk aksesibilitas.
export function Isian({ id, label, bantuan, galat, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-[#2a3446]">{label}</label>
      {children}
      {galat ? (
        <p id={`${id}-galat`} className="mt-1 text-[13px] text-bahaya-700">{galat}</p>
      ) : bantuan ? (
        <p id={`${id}-bantuan`} className="mt-1 text-[13px] text-redup">{bantuan}</p>
      ) : null}
    </div>
  );
}

export function Masukan({ className, galat, ...props }) {
  return (
    <input
      aria-invalid={galat ? true : undefined}
      className={gabung(
        'min-h-11 w-full rounded-[10px] border bg-white px-3 py-2.5 text-[15px] text-teks',
        'focus:border-navy-600 focus:outline-2 focus:outline-offset-1 focus:outline-navy-600',
        galat ? 'border-bahaya-600' : 'border-garis-kuat',
        className,
      )}
      {...props}
    />
  );
}

export function Pilihan({ className, galat, children, ...props }) {
  return (
    <select
      aria-invalid={galat ? true : undefined}
      className={gabung(
        'min-h-11 w-full rounded-[10px] border bg-white px-3 py-2.5 text-[15px] text-teks',
        'focus:border-navy-600 focus:outline-2 focus:outline-offset-1 focus:outline-navy-600',
        galat ? 'border-bahaya-600' : 'border-garis-kuat',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function KotakCentang({ id, label, keterangan, ...props }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input id={id} type="checkbox" className="mt-1 h-[18px] w-[18px] shrink-0 accent-navy-600" {...props} />
      <span>
        <span className="block text-[14.5px] font-semibold">{label}</span>
        {keterangan && <span className="block text-[13px] text-redup">{keterangan}</span>}
      </span>
    </label>
  );
}

// Jendela dialog sederhana. Escape atau klik latar untuk menutup.
export function Dialog({ judul, onTutup, children, lebar = 'max-w-lg' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="presentation">
      <button type="button" aria-label="Tutup" tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={onTutup} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-dialog"
        onKeyDown={(e) => e.key === 'Escape' && onTutup()}
        className={gabung('relative max-h-[92vh] w-full overflow-y-auto rounded-t-[16px] bg-white p-5 shadow-xl sm:rounded-[16px] sm:p-6', lebar)}
      >
        <h2 id="judul-dialog" className="pr-10 text-lg font-bold">{judul}</h2>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup"
          className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-redup hover:bg-navy-50"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
