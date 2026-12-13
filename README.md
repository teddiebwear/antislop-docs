# AntiSlop Docs — Editor Skripsi Akademik Local-First

Editor skripsi akademik berbahasa Indonesia yang dirancang **local-first** (IndexedDB), membantu mahasiswa menulis naskah yang terstruktur, bebas *AI-Slop*, rapi secara EYD/KBBI, serta siap ekspor ke `.docx` (A4) maupun PDF.

## Fitur Utama
- **Penyimpanan Local-First (IndexedDB) + Multi-Proyek**: Mendukung banyak proyek skripsi, migrasi otomatis dari `localStorage`, gambar base64 tanpa batas 5 MB `localStorage`, serta **Backup & Restore JSON**.
- **Mesin Audit Real-Time (Web Worker)**:
  - Deteksi *AI-Slop* (Indonesia & Inggris), pola pembuka berulang, *em-dash* berlebihan, dan *rule-of-three*.
  - Linter **EYD V / KBBI** (30+ aturan kata tidak baku, imbuhan `di-` pasif, kata ganda).
  - Radar **Klaim Tanpa Sitasi**, **Word Echo**, **Burstiness**, **Lexical Diversity**, **Ringkasan Seluruh Naskah**, dan tombol **Abaikan (Ignore)** untuk *false positive*.
- **Editor Akademik (TipTap)**:
  - Format teks, `Superscript`/`Subscript`, perataan paragraf, **Find & Replace** (`Ctrl+F` / `Ctrl+H`), serta **Autocomplete** otomatis saat mengetik `[@` (sitasi) atau `[[ref:` (gambar/tabel).
  - Manajemen bab lengkap: tambah, edit judul/subjudul/target kata/jenis bab, urutkan naik-turun, dan hapus dengan konfirmasi.
- **Sitasi & Anti-Halusinasi**:
  - Auto-fill & verifikasi DOI via **Crossref**, import **BibTeX** tunggal/batch (`.bib`), edit referensi, peringatan **Sitasi Yatim** & **Referensi Belum Dikutip**.
  - Format **APA 7th** (urut abjad) dan **IEEE** (urut kemunculan pertama di naskah).
- **Ekspor `.docx` & Cetak PDF Sinkron**:
  - Halaman Sampul, Bagian Awal (Romawi), Bab Utama (Arab), Daftar Isi otomatis (Word TOC Field), Daftar Gambar, Daftar Tabel, Daftar Pustaka.
  - Penempatan gambar/tabel inline via `[[embed:id]]` dengan rasio aspek gambar terjaga.
  - Cetak PDF otomatis mengikuti pengaturan margin, font, ukuran, dan spasi dari tab **Format**.

## Perintah Pengembangan

```bash
# Jalankan dev server (Vite)
npm run dev

# Typecheck & build production
npm run build

# Jalankan unit test (Node.js native test runner)
npm test

# Build desktop via Tauri v2
npm run build:tauri

# Build desktop via Neutralino.js
npm run build:exe
```

> **Catatan Desktop Wrapper:** Project ini menyediakan konfigurasi untuk **Tauri v2** (`src-tauri/`) dan **Neutralino.js** (`neutralino.config.json`). Untuk rilis produksi jangka panjang, disarankan memilih salah satu wrapper saja agar ukuran repo dan proses build lebih ringkas.
