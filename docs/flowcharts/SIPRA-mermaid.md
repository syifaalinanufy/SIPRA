# SIPRA - Kode Mermaid (flowchart dan ERD)

Cara memasukkan ke draw.io: menu **Arrange > Insert > Advanced > Mermaid...** (atau tombol **+ > Advanced > Mermaid**), tempel satu blok kode, lalu klik **Insert**. Masukkan satu diagram per halaman draw.io agar rapi.

## 1. Registrasi dan verifikasi akun masyarakat

```mermaid
flowchart TD
    A(["Mulai: pengunjung klik<br/>Masuk / Daftar"]) --> B["Masyarakat membuka halaman registrasi"]
    B --> C[/"Isi nama, email, no. HP, NIK,<br/>tanggal lahir, jenis kelamin, kata sandi"/]
    C --> D[/"Centang persetujuan<br/>pemrosesan data pribadi"/]
    D --> E{"Format NIK valid?<br/>16 digit, tanggal lahir dan<br/>jenis kelamin cocok"}
    E -->|Tidak| E1[/"Tampilkan pesan kesalahan"/] --> C
    E -->|Ya| F{"NIK atau email<br/>sudah terdaftar?"}
    F -->|Ya| F1[/"Tolak: akun sudah ada<br/>arahkan ke login/lupa sandi"/] --> Z
    F -->|Tidak| G["Simpan akun<br/>status: belum_verifikasi<br/>NIK disimpan terenkripsi + hash"]
    G --> H[/"Kirim kode OTP ke email/HP"/]
    H --> I{"OTP benar dan<br/>belum kedaluwarsa?"}
    I -->|Tidak| I1{"Kirim ulang OTP?"}
    I1 -->|Ya| H
    I1 -->|Tidak| Z
    I -->|Ya| J["Status akun: aktif"]
    J --> K["Masyarakat login dan bisa mengajukan<br/>peminjaman dari katalog publik"]
    K --> Z(["Selesai"])
```

## 2. Pengelolaan aset, kategori, dan pengaturan peminjaman

```mermaid
flowchart TD
    A(["Mulai"]) --> B{"Cara input data aset?"}
    B -->|Manual| C[/"Admin Dinas memilih kategori<br/>dan subkategori, mis. Kendaraan > Mobil"/]
    B -->|Impor Excel| C1[/"Admin Dinas mengunggah file Excel<br/>berisi kode kategori tiap baris"/]
    C1 --> C2{"Data valid?<br/>kategori ada, kode unik,<br/>kolom wajib terisi"}
    C2 -->|Tidak| C3[/"Tampilkan baris yang salah"/] --> C1
    C2 -->|Ya| D
    C --> C4[/"Isi data umum: nama, kode inventaris BMD<br/>(boleh kosong untuk ruangan), lokasi,<br/>kondisi, deskripsi, foto"/]
    C4 --> C5{"Tipe detail kategori?"}
    C5 -->|Ruangan| C6[/"Isi detail ruangan:<br/>gedung, lantai, kapasitas,<br/>luas, fasilitas"/]
    C5 -->|Kendaraan| C7[/"Isi detail kendaraan:<br/>nomor polisi, merek, tahun,<br/>kapasitas penumpang, wajib sopir dinas"/]
    C5 -->|Umum| D
    C6 --> D
    C7 --> D["Simpan aset<br/>sistem membuat kode_aset AST-xxxx / RNG-xxxx<br/>status: tersedia"]
    D --> D1["Syarat dokumen default kategori<br/>otomatis terpasang, mis. SIM untuk kendaraan"]
    D1 --> E[/"Admin Dinas mengatur tingkat akses"/]
    E --> F{"Tingkat akses?"}
    F -->|Tidak dapat dipinjam| G["Aset hanya tercatat di inventaris"] --> Z
    F -->|Internal dinas| H["Hanya pegawai dinas pemilik"]
    F -->|Antar dinas| I{"Semua dinas?"}
    I -->|Ya| I1["Semua pegawai Pemkot"]
    I -->|Tidak| I2[/"Pilih daftar dinas yang diizinkan"/]
    F -->|Publik| J[/"Semua aktor + isi tarif retribusi publik"/]
    H --> K
    I1 --> K
    I2 --> K
    J --> K[/"Tambah syarat dokumen khusus aset<br/>dan durasi maksimal peminjaman"/]
    K --> L["Kepala Dinas meninjau daftar aset dinasnya"]
    L --> M{"Termasuk aset kecil?"}
    M -->|Ya| M1["Tandai cukup_admin = true<br/>cukup disetujui Admin Dinas"]
    M -->|Tidak| M2["cukup_admin = false<br/>wajib persetujuan Kepala Dinas"]
    M1 --> N["Catat perubahan di audit trail"]
    M2 --> N
    N --> O[/"Aset tampil di katalog<br/>sesuai tingkat akses, bisa difilter per kategori"/]
    O --> Z(["Selesai"])
```

## 3. Katalog dan pengajuan peminjaman

```mermaid
flowchart TD
    A(["Mulai"]) --> B{"Sudah login?"}
    B -->|Belum| P1[/"Katalog publik, hanya lihat:<br/>aset tingkat Publik, detail, tarif,<br/>kalender ketersediaan<br/>tanpa tombol Ajukan"/]
    P1 --> P2{"Ingin meminjam?"}
    P2 -->|Tidak| Z
    P2 -->|Ya| P3["Klik Masuk / Daftar<br/>registrasi: lihat flowchart 1"]
    P3 --> C
    B -->|Sudah| C{"Jenis pengguna?"}
    C -->|Masyarakat| D1[/"Katalog: aset tingkat Publik<br/>dengan tombol Ajukan"/]
    C -->|Pegawai dinas pemilik| D2[/"Katalog: Internal + Antar dinas + Publik"/]
    C -->|Pegawai dinas lain| D3[/"Katalog: Antar dinas yang<br/>mengizinkan dinasnya + Publik"/]
    D1 --> E
    D2 --> E
    D3 --> E[/"Pilih satu atau beberapa aset/ruangan<br/>dari dinas pemilik yang sama"/]
    E --> F[/"Pilih tanggal dan jam<br/>di kalender ketersediaan"/]
    F --> G{"Semua aset tersedia?<br/>tidak bentrok peminjaman<br/>atau blokir jadwal"}
    G -->|Tidak| G1[/"Tandai aset yang bentrok<br/>dan sarankan slot kosong"/]
    G1 --> G2{"Pengguna memilih?"}
    G2 -->|Ganti waktu| F
    G2 -->|Hapus aset yang bentrok| E
    G -->|Ya| H[/"Klik Ajukan, lalu isi nama kegiatan,<br/>tujuan, jumlah peserta"/]
    H --> I[/"Unggah dokumen persyaratan"/]
    I --> J{"Dokumen wajib lengkap?"}
    J -->|Tidak| J1["Simpan sebagai draf"] --> I
    J -->|Ya| K[/"Tampilkan ringkasan<br/>+ estimasi retribusi (khusus publik)"/]
    K --> L["Kirim pengajuan<br/>status: menunggu_verifikasi"]
    L --> M[/"Notifikasi ke Admin Dinas pemilik"/]
    M --> Z(["Selesai"])
```

## 4. Verifikasi dan persetujuan

```mermaid
flowchart TD
    A(["Pengajuan masuk<br/>status: menunggu_verifikasi"]) --> B["Admin Dinas memeriksa dokumen<br/>dan kesesuaian jadwal"]
    B --> C{"Pengajuan valid?"}
    C -->|Tidak| C1["Status: perlu_revisi<br/>notifikasi ke peminjam"]
    C1 --> C2{"Direvisi dalam 2x24 jam?"}
    C2 -->|Ya| B
    C2 -->|Tidak| X1["Status: kedaluwarsa<br/>jadwal dilepas"] --> Z
    C -->|Ya| D{"Semua aset dalam<br/>pengajuan aset kecil?"}
    D -->|Ya| D1["Admin Dinas menyetujui"]
    D1 --> D2[/"Terbitkan surat izin PDF<br/>dengan QR verifikasi atas nama dinas"/]
    D2 --> P
    D -->|Tidak| E["Status: menunggu_persetujuan"]
    E --> F{"Ada delegasi aktif?<br/>Kepala Dinas berhalangan"}
    F -->|Tidak| G["Antrean Kepala Dinas"]
    F -->|Ya| G1["Antrean pejabat delegasi<br/>a.n. / Plh. / Plt."]
    G --> H
    G1 --> H{"Diputuskan sebelum<br/>batas waktu?"}
    H -->|Belum| H1[/"Kirim pengingat ke Kepala Dinas<br/>dan pejabat delegasi"/] --> H
    H -->|Ya| I{"Keputusan?"}
    I -->|Tolak| X2["Status: ditolak<br/>notifikasi + alasan"] --> Z
    I -->|Setujui| J[/"Penyetuju memasukkan passphrase<br/>sertifikatnya sendiri"/]
    J --> K["Buat surat izin PDF<br/>dan kirim ke layanan TTE"]
    K --> L{"Tanda tangan berhasil?"}
    L -->|Tidak, passphrase salah<br/>atau layanan gagal| L1[/"Status tidak berubah<br/>tampilkan pesan kesalahan"/] --> J
    L -->|Ya| M["Simpan PDF, hash SHA-256,<br/>kode verifikasi QR"]
    M --> N{"Penyetuju pejabat delegasi?"}
    N -->|Ya| N1["Surat mencantumkan<br/>a.n. / Plh. / Plt. Kepala Dinas"] --> P
    N -->|Tidak| P{"Peminjaman publik<br/>berbayar?"}
    P -->|Ya| Q["Status: menunggu_pembayaran<br/>lanjut ke alur pembayaran"] --> Z
    P -->|Tidak| R["Status: disetujui<br/>jadwal dikunci"]
    R --> S[/"Notifikasi + surat izin<br/>dapat diunduh peminjam"/]
    S --> Z(["Selesai"])
```

## 5. Pembayaran retribusi (transfer manual)

```mermaid
flowchart TD
    A(["Status: menunggu_pembayaran"]) --> B[/"Sistem menampilkan tagihan:<br/>jumlah, rekening kas daerah,<br/>batas waktu pembayaran"/]
    B --> C["Peminjam transfer manual"]
    C --> D[/"Peminjam mengunggah bukti transfer<br/>+ nama dan bank pengirim, tanggal transfer"/]
    D --> E[/"Notifikasi ke Admin Dinas"/]
    E --> F["Admin Dinas mencocokkan bukti<br/>dengan mutasi rekening"]
    F --> G{"Bukti sesuai?<br/>jumlah dan penerima benar"}
    G -->|Tidak| G1["Tolak bukti + catatan alasan<br/>notifikasi ke peminjam"]
    G1 --> H{"Masih sebelum<br/>batas waktu?"}
    H -->|Ya| D
    H -->|Tidak| X["Status: batal<br/>jadwal dilepas"] --> Z
    G -->|Ya| I["Pembayaran: diterima<br/>catat verifikator dan waktu"]
    I --> J["Status peminjaman: disetujui<br/>jadwal dikunci"]
    J --> K[/"Notifikasi + surat izin<br/>dapat diunduh peminjam"/]
    K --> Z(["Selesai"])
```

## 6. Serah terima dan pengembalian

```mermaid
flowchart TD
    A(["Status: disetujui"]) --> B[/"Pengingat ke peminjam H-1"/]
    B --> C[/"Hari H: peminjam datang<br/>menunjukkan QR surat izin"/]
    C --> D[/"Admin Dinas memindai QR"/]
    D --> E{"Surat valid dan<br/>jadwal sesuai hari ini?"}
    E -->|Tidak| E1["Tolak serah terima<br/>catat keterangan"] --> Z
    E -->|Ya| F[/"Catat kondisi awal tiap aset<br/>checklist + foto<br/>kendaraan: odometer dan level BBM"/]
    F --> G["Serahkan aset<br/>status peminjaman: dipinjam<br/>status aset: dipinjam"]
    G --> H{"Peminjam minta<br/>perpanjangan?"}
    H -->|Ya| H1{"Jadwal berikutnya kosong<br/>dan disetujui admin?"}
    H1 -->|Ya| H2["Perbarui waktu selesai"] --> I
    H1 -->|Tidak| I
    H -->|Tidak| I[/"Pengingat saat jatuh tempo"/]
    I --> J["Peminjam mengembalikan aset"]
    J --> K["Admin Dinas memeriksa kondisi<br/>dan membandingkan dengan kondisi awal<br/>kendaraan: odometer dan level BBM"]
    K --> T{"Terlambat?"}
    T -->|Ya| T1["Tandai terlambat + lama keterlambatan<br/>catat pelanggaran: terlambat"] --> L
    T -->|Tidak| L{"Kondisi aset?"}
    L -->|Baik| P
    L -->|Rusak ringan,<br/>tidak perlu perbaikan| R1["Catat kondisi rusak_ringan + foto<br/>perbarui kondisi aset<br/>catat pelanggaran: rusak_ringan"]
    R1 --> R2["Status aset: tersedia"] --> P
    L -->|Rusak berat atau hilang| S1["Buat berita acara<br/>tetapkan ganti rugi: uang atau barang<br/>catat pelanggaran: rusak_berat / hilang"]
    S1 --> S2["Status aset: perbaikan atau nonaktif<br/>catat pemeliharaan"]
    S2 --> S3["Status peminjaman:<br/>menunggu_penyelesaian"]
    S3 --> S4{"Ganti rugi diselesaikan?<br/>bukti diverifikasi admin"}
    S4 -->|Belum| S5[/"Pengingat ke peminjam"/] --> S4
    S4 -->|Ya| P
    P{"Ada pelanggaran<br/>dicatat?"}
    P -->|Ya| P1["Proses sanksi<br/>lihat flowchart 8"] --> Q
    P -->|Tidak| Q["Status peminjaman: selesai"]
    Q --> U[/"Peminjam memberi ulasan"/]
    U --> Z(["Selesai"])
```

## 7. Kelola delegasi persetujuan

```mermaid
flowchart TD
    A(["Mulai"]) --> B{"Siapa yang membuat?"}
    B -->|Kepala Dinas| C["Kepala Dinas membuka<br/>menu Delegasi Persetujuan"]
    B -->|Super Admin| C1["Super Admin membuat delegasi<br/>misalnya saat jabatan kosong (Plt.)"]
    C --> D
    C1 --> D[/"Pilih pejabat penerima,<br/>jenis a.n. / Plh. / Plt.,<br/>tanggal mulai dan selesai"/]
    D --> E[/"Isi nomor dan unggah<br/>surat perintah sebagai dasar"/]
    E --> F{"Penerima valid?<br/>pejabat struktural dinas yang sama,<br/>bukan Admin Dinas,<br/>punya sertifikat TTE aktif"}
    F -->|Tidak| F1[/"Tampilkan pesan kesalahan"/] --> D
    F -->|Ya| G{"Periode bertabrakan dengan<br/>delegasi aktif lain?"}
    G -->|Ya| G1[/"Minta akhiri delegasi lama<br/>atau ubah periode"/] --> D
    G -->|Tidak| H["Simpan delegasi<br/>catat di audit trail"]
    H --> I[/"Notifikasi ke pejabat penerima"/]
    I --> J["Selama periode aktif, pengajuan<br/>masuk ke antrean pejabat penerima"]
    J --> K{"Periode berakhir atau<br/>dicabut Kepala Dinas?"}
    K -->|Ya| L["Delegasi nonaktif<br/>antrean kembali ke Kepala Dinas"]
    L --> Z(["Selesai"])
```

## 8. Sanksi pelanggaran dan blokir akun

```mermaid
flowchart TD
    subgraph S1["A. Pelanggaran dan blokir"]
        A(["Pelanggaran dicatat<br/>terlambat / rusak_ringan /<br/>rusak_berat / hilang"]) --> B[/"Notifikasi ke peminjam"/]
        B --> C{"Peminjam pegawai dinas?"}
        C -->|Ya| C1[/"Notifikasi juga ke Kepala Dinas peminjam<br/>masuk rekap pelanggaran per dinas"/] --> D
        C -->|Tidak| D["Hitung pelanggaran 6 bulan terakhir<br/>yang tidak dibatalkan"]
        D --> E{"Jumlah pelanggaran?"}
        E -->|1| E1["Teguran<br/>tercatat di riwayat, tanpa blokir"] --> Z1
        E -->|2| E2["Blokir pengajuan baru 30 hari"]
        E -->|3 atau lebih| E3["Blokir pengajuan baru 90 hari"]
        E2 --> F
        E3 --> F{"Sedang ada blokir aktif?"}
        F -->|Ya| F1["Pakai tanggal berakhir<br/>yang paling akhir"] --> G
        F -->|Tidak| G["Simpan blokir: aktif<br/>notifikasi masa blokir"]
        G --> H["Selama blokir: tombol Ajukan nonaktif<br/>peminjaman yang sudah disetujui tetap berjalan<br/>masa blokir tampil di profil"]
        H --> I{"Pengecekan harian:<br/>masa blokir sudah habis?"}
        I -->|Belum| H
        I -->|Sudah| J["Blokir selesai otomatis<br/>notifikasi: akun bisa meminjam lagi"]
        J --> Z1(["Selesai"])
    end

    subgraph S2["B. Pembatalan pelanggaran salah catat"]
        K(["Admin Dinas pencatat<br/>atau Super Admin"]) --> L[/"Pilih pelanggaran<br/>isi alasan pembatalan wajib"/]
        L --> M["Pelanggaran ditandai dibatalkan<br/>tercatat di audit trail"]
        M --> N{"Pelanggaran ini memicu<br/>blokir yang masih aktif?"}
        N -->|Ya| N1["Blokir berstatus dibatalkan<br/>notifikasi ke peminjam"] --> Z2
        N -->|Tidak| Z2(["Selesai"])
    end

    subgraph S3["C. Pembatasan dinas secara manual"]
        O(["Admin Dinas atau Kepala Dinas<br/>pemilik aset"]) --> Q[/"Lihat rekap pelanggaran per dinas"/]
        Q --> R{"Satu dinas berulang kali<br/>bermasalah?"}
        R -->|Tidak| Z3(["Selesai"])
        R -->|Ya| R1["Keluarkan dinas itu dari daftar<br/>dinas yang diizinkan untuk aset tertentu<br/>alasan dicatat di audit trail"] --> Z3
    end
```

## 9. ERD

```mermaid
erDiagram
    DINAS {
        int id PK
        string kode UK
        string nama
        string alamat
        string telepon
    }
    USERS {
        int id PK
        int dinas_id FK "null untuk masyarakat"
        string nama
        string nip "khusus pegawai"
        string jabatan
        string email UK
        string no_hp
        string password_hash
        enum role "masyarakat|pegawai|admin_dinas|kepala_dinas|super_admin"
        boolean pejabat_struktural "boleh menerima delegasi"
        string nik_ttd "NIK pemilik sertifikat TTE, khusus pejabat"
        enum status "belum_verifikasi|aktif|nonaktif"
        datetime email_verified_at
        datetime created_at
    }
    VERIFIKASI_IDENTITAS {
        int id PK
        int user_id FK
        string nik_hash UK "SHA-256, cek NIK ganda"
        string nik_terenkripsi
        date tanggal_lahir
        enum jenis_kelamin "L|P"
        enum metode "validasi_format|dukcapil"
        enum status "valid|tidak_valid"
        datetime diverifikasi_at
    }
    KATEGORI {
        int id PK
        int parent_id FK "null untuk kategori utama"
        string kode UK "mis. KND-MBL"
        string nama "mis. Kendaraan > Mobil"
        enum jenis "aset|ruangan"
        enum tipe_detail "umum|ruangan|kendaraan"
        boolean aktif
    }
    ASET {
        int id PK
        int dinas_id FK
        int kategori_id FK
        string kode_aset UK "tampil ke pengguna: AST-0001 / RNG-0001"
        string kode_inventaris "kode BMD, boleh kosong untuk ruangan"
        string nama
        enum jenis "aset|ruangan"
        text deskripsi
        string lokasi
        enum kondisi "baik|rusak_ringan|rusak_berat"
        enum status "tersedia|dipinjam|perbaikan|nonaktif"
        enum tingkat_akses "tidak_dipinjam|internal|antar_dinas|publik"
        boolean semua_dinas "false = pakai AKSES_DINAS"
        boolean cukup_admin "aset kecil, ditetapkan Kepala Dinas"
        int durasi_maks_jam
        decimal tarif_publik
        enum satuan_tarif "jam|hari|kegiatan"
    }
    RUANGAN_DETAIL {
        int aset_id PK "FK ke ASET, khusus jenis ruangan"
        string gedung
        string lantai
        int kapasitas_orang
        decimal luas_m2
        text fasilitas "AC, proyektor, sound, dll."
    }
    KENDARAAN_DETAIL {
        int aset_id PK "FK ke ASET, khusus kategori kendaraan"
        string nomor_polisi UK
        string merek
        string model
        int tahun
        int kapasitas_penumpang
        enum bahan_bakar "bensin|solar|listrik"
        boolean wajib_sopir_dinas
        int odometer_terakhir
    }
    ASET_FOTO {
        int id PK
        int aset_id FK
        string path
    }
    AKSES_DINAS {
        int aset_id FK "PK gabungan"
        int dinas_id FK "PK gabungan"
    }
    SYARAT_DOKUMEN {
        int id PK
        int kategori_id FK "syarat default per kategori, mis. SIM untuk kendaraan"
        int aset_id FK "null jika berlaku per kategori"
        string nama_dokumen
        enum berlaku_untuk "internal|antar_dinas|publik"
        boolean wajib
    }
    BLOKIR_JADWAL {
        int id PK
        int aset_id FK
        int dibuat_oleh FK
        datetime mulai
        datetime selesai
        string alasan
    }
    PEMELIHARAAN {
        int id PK
        int aset_id FK
        date tanggal
        text deskripsi
        decimal biaya
        enum status "dijadwalkan|proses|selesai"
    }
    PEMINJAMAN {
        int id PK
        string nomor UK
        int peminjam_id FK
        int dinas_pemilik_id FK
        enum jenis_peminjaman "internal|antar_dinas|publik"
        string nama_kegiatan
        text tujuan
        int jumlah_peserta
        datetime waktu_mulai
        datetime waktu_selesai
        enum status "draf|menunggu_verifikasi|perlu_revisi|menunggu_persetujuan|menunggu_pembayaran|disetujui|dipinjam|menunggu_penyelesaian|selesai|ditolak|batal|kedaluwarsa"
        boolean perlu_kepala_dinas "true jika ada aset dengan cukup_admin false"
        decimal total_tarif "0 untuk internal dan antar dinas"
        datetime batas_bayar
        datetime created_at
    }
    DETAIL_PEMINJAMAN {
        int id PK
        int peminjaman_id FK
        int aset_id FK
        decimal subtotal
    }
    DOKUMEN_PEMINJAMAN {
        int id PK
        int peminjaman_id FK
        int syarat_id FK
        string file_path
        datetime uploaded_at
    }
    DELEGASI {
        int id PK
        int dinas_id FK
        int pemberi_id FK "Kepala Dinas"
        int penerima_id FK "pejabat struktural"
        int dibuat_oleh FK
        enum jenis "an|plh|plt"
        date mulai
        date selesai
        string dasar_surat "nomor surat perintah"
        string file_surat_path
        boolean aktif
    }
    PERSETUJUAN {
        int id PK
        int peminjaman_id FK
        int user_id FK
        int delegasi_id FK "null jika bukan delegasi"
        enum tahap "verifikasi|persetujuan"
        enum peran "admin_dinas|kepala_dinas|delegasi"
        enum keputusan "diterima|revisi|ditolak"
        text catatan
        datetime waktu
    }
    SURAT_IZIN {
        int id PK
        int peminjaman_id FK
        int penandatangan_id FK
        string nomor_surat UK
        string file_path
        enum metode_ttd "qr|tte"
        enum keterangan_jabatan "langsung|an|plh|plt"
        string hash_dokumen "SHA-256"
        string kode_verifikasi UK
        datetime ditandatangani_at
    }
    PEMBAYARAN {
        int id PK
        int peminjaman_id FK
        int diverifikasi_oleh FK
        enum jenis "retribusi|ganti_rugi|denda"
        decimal jumlah
        string nama_pengirim
        string bank_pengirim
        date tanggal_transfer
        string bukti_path
        enum status "menunggu_verifikasi|diterima|ditolak"
        text catatan_penolakan
        datetime diverifikasi_at
    }
    SERAH_TERIMA {
        int id PK
        int detail_peminjaman_id FK
        int petugas_id FK
        enum jenis "checkout|checkin"
        enum kondisi "baik|rusak_ringan|rusak_berat|hilang"
        string foto_path
        text catatan
        boolean terlambat
        int lama_terlambat_jam
        int odometer "khusus kendaraan"
        enum level_bbm "penuh|3_4|1_2|1_4|kosong, khusus kendaraan"
        datetime waktu
    }
    ULASAN {
        int id PK
        int peminjaman_id FK
        int rating
        text komentar
    }
    PELANGGARAN {
        int id PK
        int peminjaman_id FK
        int user_id FK "peminjam yang melanggar"
        int dinas_peminjam_id FK "null untuk masyarakat"
        int dicatat_oleh FK
        enum jenis "terlambat|rusak_ringan|rusak_berat|hilang"
        text keterangan
        int lama_terlambat_jam
        decimal nominal_ganti_rugi "0 jika tidak ada"
        boolean dibatalkan
        int dibatalkan_oleh FK
        text alasan_batal
        datetime created_at
    }
    BLOKIR_AKUN {
        int id PK
        int user_id FK
        int pelanggaran_id FK "pemicu blokir"
        datetime mulai
        datetime selesai
        int durasi_hari
        enum status "aktif|selesai|dibatalkan"
        datetime created_at
    }
    PENGATURAN_SANKSI {
        int id PK
        int periode_bulan "default 6"
        int ambang_blokir "default 2"
        int durasi_blokir_pertama_hari "default 30"
        int durasi_blokir_lanjutan_hari "default 90"
        boolean denda_uang_aktif "default false, hanya jika diatur Perda"
        int diubah_oleh FK
        datetime updated_at
    }
    NOTIFIKASI {
        int id PK
        int user_id FK
        string judul
        text pesan
        enum kanal "aplikasi|email|whatsapp"
        boolean dibaca
        datetime created_at
    }
    AUDIT_LOG {
        int id PK
        int user_id FK
        string aksi
        string entitas
        int entitas_id
        text data_lama
        text data_baru
        datetime waktu
    }

    DINAS ||--o{ USERS : "memiliki pegawai"
    DINAS ||--o{ ASET : "memiliki"
    DINAS ||--o{ AKSES_DINAS : "diberi akses"
    DINAS ||--o{ PEMINJAMAN : "menerima pengajuan"
    DINAS ||--o{ DELEGASI : "berlaku di"
    USERS ||--o| VERIFIKASI_IDENTITAS : "diverifikasi"
    KATEGORI ||--o{ ASET : "mengelompokkan"
    KATEGORI ||--o{ KATEGORI : "subkategori"
    KATEGORI ||--o{ SYARAT_DOKUMEN : "syarat default"
    ASET ||--o| RUANGAN_DETAIL : "detail ruangan"
    ASET ||--o| KENDARAAN_DETAIL : "detail kendaraan"
    ASET ||--o{ ASET_FOTO : "punya"
    ASET ||--o{ AKSES_DINAS : "dibuka untuk"
    ASET ||--o{ SYARAT_DOKUMEN : "mensyaratkan"
    ASET ||--o{ BLOKIR_JADWAL : "diblokir pada"
    ASET ||--o{ PEMELIHARAAN : "dirawat"
    ASET ||--o{ DETAIL_PEMINJAMAN : "dipinjam dalam"
    USERS ||--o{ PEMINJAMAN : "mengajukan"
    USERS ||--o{ DELEGASI : "memberi delegasi"
    USERS ||--o{ DELEGASI : "menerima delegasi"
    USERS ||--o{ PERSETUJUAN : "memutuskan"
    USERS ||--o{ SURAT_IZIN : "menandatangani"
    USERS ||--o{ PEMBAYARAN : "memverifikasi"
    USERS ||--o{ SERAH_TERIMA : "petugas"
    USERS ||--o{ BLOKIR_JADWAL : "membuat"
    USERS ||--o{ NOTIFIKASI : "menerima"
    USERS ||--o{ AUDIT_LOG : "melakukan"
    DELEGASI ||--o{ PERSETUJUAN : "dasar persetujuan"
    PEMINJAMAN ||--|{ DETAIL_PEMINJAMAN : "berisi"
    PEMINJAMAN ||--o{ DOKUMEN_PEMINJAMAN : "melampirkan"
    PEMINJAMAN ||--o{ PERSETUJUAN : "melalui"
    PEMINJAMAN ||--o| SURAT_IZIN : "menghasilkan"
    PEMINJAMAN ||--o{ PEMBAYARAN : "dibayar lewat"
    PEMINJAMAN ||--o| ULASAN : "dinilai"
    SYARAT_DOKUMEN ||--o{ DOKUMEN_PEMINJAMAN : "dipenuhi oleh"
    DETAIL_PEMINJAMAN ||--o{ SERAH_TERIMA : "dicatat saat"
    PEMINJAMAN ||--o{ PELANGGARAN : "mencatat"
    USERS ||--o{ PELANGGARAN : "melanggar"
    DINAS ||--o{ PELANGGARAN : "rekap dinas peminjam"
    PELANGGARAN ||--o| BLOKIR_AKUN : "memicu"
    USERS ||--o{ BLOKIR_AKUN : "diblokir"
    USERS ||--o{ PENGATURAN_SANKSI : "mengubah"
```
