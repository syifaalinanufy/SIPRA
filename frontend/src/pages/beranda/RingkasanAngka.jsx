import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { Kartu, Pemutar, Pesan } from '../../components/ui.jsx';

// Angka pemantauan di beranda untuk peran yang boleh melihat laporan.
// Super Admin: semua OPD. Admin OPD dan Kepala OPD: otomatis OPD sendiri (dibatasi backend).
// Sumber: GET /api/laporan/rekap-aset (Modul 1) dan GET /api/laporan/peminjaman (Modul 2, tahun berjalan).

const angka = (n) => (n ?? 0).toLocaleString('id-ID');

function KartuAngka({ label, nilai, keterangan, aksen }) {
  return (
    <Kartu className="p-4">
      <p className="text-[13px] font-semibold text-redup">{label}</p>
      <p className={`mt-1 font-display text-3xl font-bold ${aksen ?? 'text-teks'}`}>{nilai}</p>
      {keterangan && <p className="mt-0.5 text-[12.5px] text-redup">{keterangan}</p>}
    </Kartu>
  );
}

export default function RingkasanAngka({ semuaOpd }) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);

  useEffect(() => {
    let aktif = true;
    Promise.all([api.get('/laporan/rekap-aset'), api.get('/laporan/peminjaman')])
      .then(([aset, pinjam]) => aktif && setData({ aset, pinjam }))
      .catch((err) => aktif && setGalat(err.message));
    return () => { aktif = false; };
  }, []);

  if (galat) return <Pesan jenis="galat" judul="Ringkasan belum bisa dimuat" className="mb-6">{galat}</Pesan>;
  if (!data) return <div className="mb-6 py-6 text-navy-600"><Pemutar label="Memuat ringkasan…" /></div>;

  const { aset, pinjam } = data;
  const st = pinjam.per_status ?? {};
  const menunggu = (st.menunggu_verifikasi ?? 0) + (st.menunggu_persetujuan ?? 0);
  const tahun = pinjam.periode?.dari?.slice(0, 4);

  // Gabungkan jumlah aset dan pengajuan per OPD (khusus Super Admin)
  const perOpd = semuaOpd
    ? [...new Set([...Object.keys(aset.per_opd ?? {}), ...Object.keys(pinjam.per_opd_pemilik ?? {})])]
        .map((nama) => ({ nama, aset: aset.per_opd?.[nama] ?? 0, pengajuan: pinjam.per_opd_pemilik?.[nama] ?? 0 }))
        .sort((a, b) => b.pengajuan - a.pengajuan || b.aset - a.aset)
    : [];

  return (
    <section aria-labelledby="judul-ringkasan" className="mb-8">
      <h2 id="judul-ringkasan" className="sr-only">Ringkasan</h2>

      <p className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-redup">Aset dan ruangan saat ini</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuAngka label="Total aset" nilai={angka(aset.total_aset)} />
        <KartuAngka label="Sedang dipinjam" nilai={angka(aset.per_status?.dipinjam)} aksen="text-navy-600" />
        <KartuAngka label="Dalam perbaikan" nilai={angka(aset.per_status?.perbaikan)} aksen={aset.per_status?.perbaikan ? 'text-peringatan-700' : undefined} />
        <KartuAngka label="Tersedia" nilai={angka(aset.per_status?.tersedia)} aksen="text-sukses-700" />
      </div>

      <p className="mb-2 mt-6 text-[13px] font-semibold uppercase tracking-wide text-redup">Peminjaman tahun {tahun}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuAngka label="Pengajuan" nilai={angka(pinjam.total_pengajuan)} keterangan="di luar draf" />
        <KartuAngka label="Menunggu keputusan" nilai={angka(menunggu)} aksen={menunggu ? 'text-navy-600' : undefined} keterangan="verifikasi atau persetujuan" />
        <KartuAngka
          label="Tingkat persetujuan"
          nilai={pinjam.tingkat_persetujuan_persen === null ? '-' : `${pinjam.tingkat_persetujuan_persen.toLocaleString('id-ID')}%`}
          keterangan="dari pengajuan yang sudah diputuskan"
        />
        <KartuAngka label="Pelanggaran" nilai={angka(pinjam.pelanggaran?.total)} aksen={pinjam.pelanggaran?.total ? 'text-bahaya-700' : undefined} />
      </div>

      {perOpd.length > 0 && (
        <Kartu className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-4 pt-4 text-left font-semibold">Per OPD</caption>
            <thead>
              <tr className="text-left text-[12.5px] text-redup">
                <th scope="col" className="border-b border-garis px-4 py-2.5 font-semibold">OPD</th>
                <th scope="col" className="border-b border-garis px-4 py-2.5 text-right font-semibold">Aset</th>
                <th scope="col" className="border-b border-garis px-4 py-2.5 text-right font-semibold">Pengajuan {tahun}</th>
              </tr>
            </thead>
            <tbody>
              {perOpd.map((o) => (
                <tr key={o.nama} className="border-b border-[#edf0f5] last:border-0">
                  <td className="px-4 py-2.5">{o.nama}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{angka(o.aset)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{angka(o.pengajuan)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Kartu>
      )}
    </section>
  );
}
