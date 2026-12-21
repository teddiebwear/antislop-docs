# AntiSlop Docs — Pemeriksa, Perbaikan Otomatis & Editor Semua Dokumen

Aplikasi **local-first** untuk **memeriksa, memperbaiki otomatis secara non-destruktif, dan menyunting semua jenis dokumen** — mulai dari **Skripsi, Makalah, Laporan, Proposal, Berita Acara, Notulen Rapat, Surat Resmi, Lamaran Kerja, CV, SOP, hingga Kontrak/MoU** — tanpa merusak tata letak fisik file `.docx` asli sebelum perubahan diterapkan.

## Fitur Utama

### 1. Pratinjau Fisik Asli & Patch Non-Destruktif (`.docx`)
- Membuka file `.docx` langsung dalam **Mode Pratinjau Fisik Asli** (logo, rata tengah, tabel tanpa border, margin, dan halaman tampil utuh).
- Perbaikan diantrekan terlebih dahulu lalu ditambal langsung ke `word/document.xml` asli hanya saat Anda mengklik **Terapkan & Unduh DOCX Asli**.

### 2. Menu Bar & Editor Dokumen Lengkap
- **Menu Bar**: `File` (*Dokumen Baru, Baru dari Template, + Add File, Impor, Simpan Snapshot, Ekspor, Cetak PDF*), `Edit` (*Undo/Redo, Cari & Ganti, Salin Teks Bersih, Fix All*), `Tampilan` (*Panel Kiri/Kanan, Zen Mode, Zoom*), `Sisipkan` (*Tabel Inline 3×3, Garis Pemisah, Kutipan, Media, Sitasi*), `Format`, dan `Alat & Add-on`.
- **Editor WYSIWYG (TipTap)**: Gaya paragraf (`H1–H3`), jenis & ukuran font *live*, `Bold/Italic/Underline/Coret/Stabilo/Superscript/Subscript`, perataan 4 arah, **Tabel Inline**, **Drag-and-Drop** file, **Find & Replace** (`Ctrl+F` / `Ctrl+H`), **Salin Teks Bersih**, dan **Status Bar** (*jumlah kata, karakter, estimasi baca, zoom 85%–130%*).

### 2. Sistem Auto-Detect Format Isi Dokumen
- Mendeteksi otomatis jenis dokumen secara *real-time* (saat mengetik, menempel teks, atau membuka file `.docx`/`.txt`/`.md`) untuk **12 format dokumen**:
  - *Akademik:* **Skripsi / Tesis**, **Makalah / Artikel Jurnal**
  - *Administrasi & Hukum:* **Berita Acara**, **Notulen / Risalah Rapat**, **Surat Resmi / Dinas**, **Surat Perjanjian / Kontrak / MoU**
  - *Bisnis & Kerja:* **Proposal Bisnis/Kegiatan**, **Laporan Kerja/Magang**, **Surat Lamaran Kerja**, **CV / Resume**, **SOP / Panduan Teknis**
  - *Umum:* **Dokumen Umum / Bebas**
- Menampilkan persentase keyakinan, sinyal yang cocok, tombol 1-klik **Terapkan Mode**, serta **cek kelengkapan struktur** sesuai jenis dokumen.

### 3. Pemeriksa Universal & Perbaikan Otomatis (1-Klik Fix All)
- **Tombol Perbaiki Semua Otomatis (Fix All)**: Memperbaiki massal kesalahan dalam satu transaksi (bisa di-`Ctrl+Z` sekali klik).
- **Aturan Pemeriksaan**:
  - **Anti AI-Slop (ID & EN)**, *burstiness*, *word echo*, dan *lexical diversity*.
  - **EYD V / KBBI** (30+ kata tidak baku, imbuhan `di-` pasif, kata ganda).
  - **Pleonasme / Bertele-tele** (`agar supaya`, `demi untuk`, `adalah merupakan`, `sejak dari`).
  - **Spasi & Tanda Baca** (spasi ganda, spasi sebelum koma/titik/titik dua).
  - **Nada Formal** (kata santai seperti `gak/nggak`, `banget`, `bikin`, `kayak`, `udah`, `gimana`) khusus dokumen resmi.
  - **Radar Klaim Tanpa Sitasi** (aktif otomatis pada Skripsi/Makalah) + tombol **Abaikan (Ignore)** per temuan.

### 4. Pusat Add-on Modular, Batch Audit & Custom Style Guide
- **Galeri Template Semua Dokumen**: 12 template siap pakai (buat sebagai dokumen baru atau terapkan ke dokumen aktif).
- **Konsistensi Istilah, Singkatan & Format Angka EYD V**: Mendeteksi singkatan tanpa kepanjangan pada kemunculan pertama, variasi ejaan campuran (`email` vs `e-mail`, `online` vs `on-line`), serta format Rupiah/persen (`Rp50.000`, `95%`).
- **Custom Style Guide & Rule Pack Instansi**: Paket aturan istilah khusus kampus/perusahaan (impor & ekspor `.json`) lengkap dengan preset format huruf dan margin.
- **Batch Audit Multi-Dokumen & Laporan Audit (`.html`)**: Periksa banyak file (`.docx`, `.pdf`, `.txt`, `.md`) sekaligus dengan rekap `.csv`, serta unduh Laporan Audit Kualitas mandiri siap cetak.
- **Checklist Catatan Revisi & Integrasi Sitasi Lengkap**: Pencatat revisi dosen/atasan per bagian, verifikasi DOI Crossref, **Google Scholar MCP**, **Mendeley MCP**, **Zotero Desktop (port 23119)**, serta impor/ekspor `.bib`, `.ris`, dan `.csljson`.

### 5. Penyimpanan Local-First & Impor/Ekspor Multi-Format
- **IndexedDB + Multi-Proyek** + **Backup & Restore JSON** + **Mode Gelap (Material 3 Dark Mode)**.
- **Impor**: `.docx`, `.pdf` (100% lokal via `unpdf`), `.txt`, `.md`, `.json`.
- **Ekspor**: `.docx` (A4, sampul/daftar isi/daftar pustaka opsional, tabel inline & rasio gambar terjaga), **Laporan Audit (`.html`)**, **Cetak PDF** (sinkron dengan pengaturan Format), **Markdown (`.md`)**, dan **Teks Polos (`.txt`)**.

---

## Perintah Pengembangan

```bash
# Jalankan dev server (Vite)
npm run dev

# Typecheck & build production
npm run build

# Jalankan unit test (Node.js native test runner)
npm test

# Compile Google Scholar & Mendeley MCP servers (TypeScript -> dist-mcp/)
npm run build:mcp

# Jalankan MCP server (stdio) atau local HTTP bridge
npm run mcp:scholar
npm run mcp:mendeley
npm run mcp:bridge

# Autentikasi OAuth Mendeley via CLI
npm run mendeley:auth -- login

# Build desktop Windows .exe (Neutralino.js)
npm run build:exe

# Build desktop installer (Tauri v2)
npm run build:tauri
```
