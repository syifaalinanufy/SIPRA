import { useState } from 'react';
import { api } from '../../lib/api.js';
import { Isian, Masukan, Pilihan, KotakCentang, Pesan, Tombol } from '../../components/ui.jsx';
import { LABEL_PERAN } from '../../lib/format.js';

// Tambah akun baru (akun = null) atau ubah akun yang ada.
// Super Admin: semua peran internal dan OPD. Admin OPD: pegawai di OPD-nya saja.
export default function FormAkun({ akun, superAdmin, daftarOpd, onSelesai, onBatal }) {
  const baru = !akun;
  const [isian, setIsian] = useState({
    nama: akun?.nama ?? '',
    email: akun?.email ?? '',
    nip: akun?.nip ?? '',
    jabatan: akun?.jabatan ?? '',
    no_hp: akun?.no_hp ?? '',
    peran: akun?.peran ?? 'pegawai',
    opd_id: akun?.opd?.id ? String(akun.opd.id) : '',
    pejabat_struktural: akun?.pejabat_struktural ?? false,
    nik_ttd: '',
  });
  const [galat, setGalat] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const ubah = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setIsian((s) => ({ ...s, [k]: ['nip', 'nik_ttd'].includes(k) ? v.replace(/\D/g, '') : v }));
  };
  const pejabat = isian.peran === 'kepala_opd' || isian.pejabat_struktural;

  async function simpan(e) {
    e.preventDefault();
    setGalat(null);
    const body = {
      nama: isian.nama.trim(),
      nip: isian.nip.trim() || null,
      jabatan: isian.jabatan.trim() || null,
      no_hp: isian.no_hp.trim() || null,
      pejabat_struktural: pejabat,
    };
    if (baru) {
      body.email = isian.email.trim();
      body.peran = superAdmin ? isian.peran : 'pegawai';
    }
    if (superAdmin) {
      if (!isian.opd_id) return setGalat('Pilih OPD.');
      body.opd_id = Number(isian.opd_id);
      if (!baru && isian.peran !== akun.peran) body.peran = isian.peran;
      if (isian.nik_ttd) body.nik_ttd = isian.nik_ttd; // dikosongkan = tidak diubah
    }
    if (!baru && !superAdmin) delete body.opd_id;
    setMenyimpan(true);
    try {
      const hasil = baru ? await api.post('/akun-pegawai', body) : await api.patch(`/akun-pegawai/${akun.id}`, body);
      onSelesai(hasil, baru);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setMenyimpan(false);
    }
    return undefined;
  }

  return (
    <form onSubmit={simpan} noValidate className="space-y-4">
      {galat && <Pesan jenis="galat">{galat}</Pesan>}
      {baru && (
        <Pesan jenis="info">Pegawai akan menerima email undangan untuk membuat kata sandinya sendiri.</Pesan>
      )}
      <Isian id="f-nama" label="Nama lengkap">
        <Masukan id="f-nama" value={isian.nama} onChange={ubah('nama')} autoComplete="off" />
      </Isian>
      <Isian id="f-email" label="Email" bantuan={baru ? 'Sebaiknya email dinas.' : 'Email tidak bisa diubah.'}>
        <Masukan id="f-email" type="email" value={isian.email} onChange={ubah('email')} disabled={!baru} autoComplete="off" />
      </Isian>
      <div className="grid gap-4 sm:grid-cols-2">
        <Isian id="f-nip" label="NIP (opsional)">
          <Masukan id="f-nip" inputMode="numeric" maxLength={18} value={isian.nip} onChange={ubah('nip')} />
        </Isian>
        <Isian id="f-hp" label="Nomor HP (opsional)">
          <Masukan id="f-hp" type="tel" inputMode="tel" value={isian.no_hp} onChange={ubah('no_hp')} />
        </Isian>
      </div>
      <Isian id="f-jabatan" label="Jabatan (opsional)">
        <Masukan id="f-jabatan" value={isian.jabatan} onChange={ubah('jabatan')} />
      </Isian>

      {superAdmin && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Isian id="f-peran" label="Peran">
            <Pilihan id="f-peran" value={isian.peran} onChange={ubah('peran')}>
              {['pegawai', 'admin_opd', 'kepala_opd'].map((p) => <option key={p} value={p}>{LABEL_PERAN[p]}</option>)}
            </Pilihan>
          </Isian>
          <Isian id="f-opd" label="OPD">
            <Pilihan id="f-opd" value={isian.opd_id} onChange={ubah('opd_id')}>
              <option value="">Pilih OPD</option>
              {daftarOpd.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
            </Pilihan>
          </Isian>
        </div>
      )}

      {isian.peran !== 'kepala_opd' && (
        <KotakCentang
          id="f-pejabat"
          checked={isian.pejabat_struktural}
          onChange={ubah('pejabat_struktural')}
          label="Pejabat struktural"
          keterangan="Boleh menerima delegasi persetujuan (Plh./Plt.) dari Kepala OPD."
        />
      )}

      {superAdmin && pejabat && (
        <Isian
          id="f-nik-ttd"
          label="NIK pemilik sertifikat TTE (opsional)"
          bantuan={akun?.nik_ttd_terisi ? 'Sudah terisi. Kosongkan bila tidak ingin mengubah.' : 'Dipakai untuk menandatangani surat izin secara elektronik.'}
        >
          <Masukan id="f-nik-ttd" inputMode="numeric" maxLength={16} autoComplete="off" value={isian.nik_ttd} onChange={ubah('nik_ttd')} />
        </Isian>
      )}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Tombol varian="kedua" onClick={onBatal}>Batal</Tombol>
        <Tombol type="submit" memuat={menyimpan}>{baru ? 'Tambah dan kirim undangan' : 'Simpan perubahan'}</Tombol>
      </div>
    </form>
  );
}
