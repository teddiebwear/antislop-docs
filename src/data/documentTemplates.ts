import type { AddonId, Chapter, DocumentType, ReferenceItem, ThesisDocument } from '../types/thesis';
import { DEFAULT_THESIS } from './defaultThesis';
import { DOCUMENT_TYPE_REGISTRY } from '../engine/detector';

export interface AddonCatalogItem {
  id: AddonId;
  name: string;
  description: string;
  category: 'Pemeriksa' | 'Template' | 'Akademik' | 'Produktivitas';
  badge?: string;
}

export const ADDON_CATALOG: AddonCatalogItem[] = [
  {
    id: 'templates',
    name: 'Galeri Template Semua Dokumen',
    description: '12+ template siap pakai: Skripsi, Makalah, Berita Acara, Notulen, Surat Resmi, Lamaran, Proposal, Laporan, CV, SOP, dan Kontrak.',
    category: 'Template',
    badge: '12 Template',
  },
  {
    id: 'autodetect',
    name: 'Auto-Detect Format Dokumen',
    description: 'Mendeteksi otomatis jenis dokumen (Laporan, Skripsi, Berita Acara, Surat, SOP, Kontrak, dll.) beserta cek kelengkapan strukturnya.',
    category: 'Pemeriksa',
    badge: 'Otomatis',
  },
  {
    id: 'autofix',
    name: 'Perbaikan Otomatis (1-Klik Fix All)',
    description: 'Memperbaiki massal kesalahan EYD/KBBI, kata ganda, spasi tanda baca, pleonasme, dan frasa AI-slop dalam satu klik.',
    category: 'Pemeriksa',
    badge: 'Inti',
  },
  {
    id: 'citations',
    name: 'Manajer Sitasi & Verifikasi DOI',
    description: 'Auto-fill Crossref DOI, import batch BibTeX, format APA/IEEE, dan deteksi sitasi yatim / halusinasi AI.',
    category: 'Akademik',
  },
  {
    id: 'media',
    name: 'Gambar, Tabel & Rujukan Silang',
    description: 'Penomoran otomatis Gambar/Tabel per bagian dan penyisipan blok inline ke DOCX/PDF.',
    category: 'Akademik',
  },
  {
    id: 'alignment',
    name: 'Matriks Konsistensi Bab I ↔ V',
    description: 'Memverifikasi keselarasan poin Rumusan Masalah, Tujuan, dan Kesimpulan.',
    category: 'Akademik',
  },
  {
    id: 'snapshots',
    name: 'Snapshot Versi & Diff Revisi',
    description: 'Simpan titik revisi dokumen dan bandingkan perubahan kata demi kata sebelum & sesudah perbaikan.',
    category: 'Produktivitas',
  },
  {
    id: 'pomodoro',
    name: 'Timer Fokus Pomodoro & Target Harian',
    description: 'Pelacak target kata harian dan timer fokus 25 menit di bilah atas.',
    category: 'Produktivitas',
  },
];

export interface DocumentTemplate {
  id: string;
  documentType: DocumentType;
  name: string;
  tagline: string;
  category: 'Akademik' | 'Administrasi & Hukum' | 'Bisnis & Kerja' | 'Umum';
  buildDocument: (projectId?: string) => ThesisDocument;
}

function makeDoc(
  type: DocumentType,
  title: string,
  chapters: Chapter[],
  references: ReferenceItem[] = [],
  projectId?: string
): ThesisDocument {
  const info = DOCUMENT_TYPE_REGISTRY[type];
  return {
    id: projectId ?? `doc-${type}-${Date.now().toString(36)}`,
    updatedAt: new Date().toISOString(),
    metadata: {
      ...DEFAULT_THESIS.metadata,
      documentType: type,
      documentLabel: info.defaultExport.documentLabel,
      autoDetectFormat: true,
      includeCover: info.defaultExport.includeCover,
      includeToc: info.defaultExport.includeToc,
      includeBibliography: info.defaultExport.includeBibliography,
      enabledAddons: [...info.defaultAddons],
      title,
      marginsCm:
        type === 'skripsi'
          ? { top: 4, left: 4, bottom: 3, right: 3 }
          : { top: 2.5, left: 2.5, bottom: 2.5, right: 2.5 },
      lineSpacing: type === 'skripsi' ? 1.5 : 1.15,
    },
    chapters,
    references,
    figures: [],
    ignoredDiagnostics: [],
  };
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'tpl-skripsi',
    documentType: 'skripsi',
    name: 'Skripsi / Tugas Akhir (5 Bab)',
    tagline: 'Template lengkap Abstrak + Bab I–V, format A4 4-4-3-3, sitasi APA/IEEE.',
    category: 'Akademik',
    buildDocument: (projectId) => ({
      ...(JSON.parse(JSON.stringify(DEFAULT_THESIS)) as ThesisDocument),
      id: projectId ?? `doc-skripsi-${Date.now().toString(36)}`,
      updatedAt: new Date().toISOString(),
    }),
  },
  {
    id: 'tpl-makalah',
    documentType: 'makalah',
    name: 'Makalah / Artikel Jurnal',
    tagline: 'Abstrak, Pendahuluan, Pembahasan, Kesimpulan, dan Daftar Pustaka.',
    category: 'Akademik',
    buildDocument: (projectId) =>
      makeDoc(
        'makalah',
        'IMPLEMENTASI SISTEM DETEKSI DINI KUALITAS DOKUMEN BERBASIS ATURAN LOKAL',
        [
          {
            id: 'sec-abstrak',
            title: 'ABSTRAK',
            kind: 'frontmatter',
            targetWords: 200,
            content:
              '<p>Makalah ini membahas pendekatan lokal untuk memeriksa kualitas ejaan, struktur argumen, serta konsistensi sitasi pada dokumen akademik maupun profesional tanpa ketergantungan layanan cloud.</p><p><strong>Kata kunci:</strong> pemeriksaan dokumen, EYD V, kualitas tulisan.</p>',
          },
          {
            id: 'sec-pendahuluan',
            title: '1. PENDAHULUAN',
            kind: 'chapter',
            targetWords: 400,
            content:
              '<p>Kualitas tata bahasa dan struktur dokumen menentukan kejelasan komunikasi informasi. Pada praktiknya, banyak naskah masih memuat kesalahan baku, kalimat bertele-tele, dan rujukan yang belum terverifikasi.</p>',
          },
          {
            id: 'sec-pembahasan',
            title: '2. PEMBAHASAN',
            kind: 'chapter',
            targetWords: 700,
            content:
              '<p>Analisis dilakukan dengan memisahkan aturan ejaan (KBBI), kejelasan kalimat, serta kelengkapan struktur sesuai jenis dokumen. Pendekatan ini mempercepat proses penyuntingan sebelum publikasi.</p>',
          },
          {
            id: 'sec-kesimpulan',
            title: '3. KESIMPULAN',
            kind: 'chapter',
            targetWords: 200,
            content:
              '<p>Pemeriksaan terstruktur berbasis profil dokumen membantu penulis memperbaiki kesalahan secara sistematis dan terukur.</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-berita-acara',
    documentType: 'berita_acara',
    name: 'Berita Acara Serah Terima / Kegiatan',
    tagline: 'Format resmi dengan pembukaan hari/tanggal, Pihak I & II, rincian, dan tanda tangan.',
    category: 'Administrasi & Hukum',
    buildDocument: (projectId) =>
      makeDoc(
        'berita_acara',
        'BERITA ACARA SERAH TERIMA PERANGKAT KERJA',
        [
          {
            id: 'sec-ba-utama',
            title: 'BERITA ACARA SERAH TERIMA',
            subtitle: 'Nomor: 012/BAST/XII/2026',
            kind: 'chapter',
            targetWords: 300,
            content:
              '<p>Pada hari ini, Senin tanggal 14 Desember 2026, bertempat di Kantor Operasional Pusat, kami yang bertanda tangan di bawah ini:</p><ol><li><strong>Nama:</strong> Andi Wijaya — <strong>Jabatan:</strong> Kepala Divisi Sarana (selanjutnya disebut <strong>PIHAK PERTAMA</strong>).</li><li><strong>Nama:</strong> Rina Kartika — <strong>Jabatan:</strong> Staf Operasional (selanjutnya disebut <strong>PIHAK KEDUA</strong>).</li></ol><h2>Rincian Serah Terima</h2><p>PIHAK PERTAMA telah menyerahkan kepada PIHAK KEDUA, dan PIHAK KEDUA telah menerima dengan kondisi baik dan lengkap berupa 1 (satu) unit laptop kerja beserta pengisi daya dan tas resmi inventaris.</p><h2>Penutup</h2><p>Demikian berita acara ini dibuat dengan sebenar-benarnya dalam rangkap dua untuk dipergunakan sebagaimana mestinya.</p><p><strong>PIHAK PERTAMA</strong> (Andi Wijaya) &nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp; <strong>PIHAK KEDUA</strong> (Rina Kartika) &nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp; <strong>Mengetahui</strong> (Saksi)</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-notulen',
    documentType: 'notulen',
    name: 'Notulen / Risalah Rapat',
    tagline: 'Agenda, daftar peserta, ringkasan pembahasan, keputusan, dan Action Item (PIC).',
    category: 'Administrasi & Hukum',
    buildDocument: (projectId) =>
      makeDoc(
        'notulen',
        'NOTULEN RAPAT EVALUASI PROYEK TRIWULAN IV',
        [
          {
            id: 'sec-notulen',
            title: 'NOTULEN RAPAT',
            subtitle: 'Evaluasi Proyek Triwulan IV',
            kind: 'chapter',
            targetWords: 300,
            content:
              '<p><strong>Hari/Tanggal:</strong> Senin, 14 Desember 2026<br><strong>Waktu:</strong> 09.00 – 10.30 WIB<br><strong>Tempat:</strong> Ruang Rapat Utama<br><strong>Pemimpin Rapat:</strong> Direktur Operasional<br><strong>Notulis:</strong> Nadia Putri<br><strong>Peserta Hadir:</strong> Tim Produk, Tim Teknis, Tim Keuangan (8 orang)</p><h2>1. Agenda Rapat</h2><ol><li>Evaluasi capaian target bulan berjalan.</li><li>Identifikasi kendala teknis dan jadwal rilis.</li><li>Penetapan tindak lanjut (action item).</li></ol><h2>2. Ringkasan Pembahasan & Keputusan Rapat</h2><p>Seluruh fitur inti telah mencapai 90% penyelesaian. Pengujian akhir dijadwalkan selesai pada 20 Desember 2026 sebelum distribusi ke pengguna.</p><h2>3. Daftar Tindak Lanjut (Action Item)</h2><ul><li><strong>PIC: Tim Teknis</strong> — Menyelesaikan perbaikan bug ekspor dokumen (Tenggat: 17 Desember 2026).</li><li><strong>PIC: Tim Produk</strong> — Menyusun panduan pengguna singkat (Tenggat: 19 Desember 2026).</li></ul>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-surat-resmi',
    documentType: 'surat_resmi',
    name: 'Surat Resmi / Dinas / Undangan',
    tagline: 'Nomor, Lampiran, Hal, alamat Yth., isi formal EYD V, dan salam penutup.',
    category: 'Administrasi & Hukum',
    buildDocument: (projectId) =>
      makeDoc(
        'surat_resmi',
        'SURAT UNDANGAN RAPAT KOORDINASI',
        [
          {
            id: 'sec-surat',
            title: 'SURAT RESMI',
            kind: 'chapter',
            targetWords: 220,
            content:
              '<p><strong>Nomor:</strong> 045/UND/XII/2026<br><strong>Lampiran:</strong> 1 (satu) berkas<br><strong>Hal:</strong> Undangan Rapat Koordinasi Akhir Tahun</p><p>Yth. Bapak/Ibu Kepala Bagian<br>di Tempat</p><p>Dengan hormat,</p><p>Sehubungan dengan persiapan penyusunan rencana kerja tahun 2027, kami mengundang Bapak/Ibu untuk menghadiri rapat koordinasi yang akan dilaksanakan pada hari Rabu, 16 Desember 2026 pukul 10.00 WIB bertempat di Ruang Rapat Lantai 3.</p><p>Mengingat pentingnya agenda tersebut, kami mengharapkan kehadiran Bapak/Ibu tepat pada waktunya. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.</p><p>Hormat kami,<br><strong>Kepala Bagian Umum</strong></p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-surat-lamaran',
    documentType: 'surat_lamaran',
    name: 'Surat Lamaran Kerja / Cover Letter',
    tagline: 'Ringkas, langsung ke pencapaian terukur, bebas klise generatif AI.',
    category: 'Bisnis & Kerja',
    buildDocument: (projectId) =>
      makeDoc(
        'surat_lamaran',
        'SURAT LAMARAN PEKERJAAN — SOFTWARE ENGINEER',
        [
          {
            id: 'sec-lamaran',
            title: 'SURAT LAMARAN PEKERJAAN',
            kind: 'chapter',
            targetWords: 250,
            content:
              '<p>Jakarta, 14 Desember 2026</p><p><strong>Hal:</strong> Lamaran Pekerjaan Posisi Software Engineer<br>Yth. Tim HRD / Hiring Manager<br>PT Teknologi Nusantara</p><p>Dengan hormat,</p><p>Berdasarkan informasi lowongan kerja yang saya peroleh melalui situs resmi perusahaan, saya bermaksud melamar posisi Software Engineer. Saya merupakan lulusan Teknik Informatika dengan pengalaman 3 tahun membangun aplikasi web berbasis TypeScript dan React.</p><p>Pada posisi sebelumnya, saya merancang ulang alur penyimpanan lokal aplikasi yang berhasil menurunkan waktu muat sebesar 42% serta mengurangi tiket gangguan pengguna secara konsisten. Sebagai bahan pertimbangan, bersama surat ini saya lampirkan Curriculum Vitae (CV) dan tautan portofolio proyek.</p><p>Besar harapan saya untuk memperoleh kesempatan wawancara agar dapat menjelaskan kontribusi yang relevan bagi tim Anda. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.</p><p>Hormat saya,<br><strong>Budi Pratama</strong></p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-proposal',
    documentType: 'proposal',
    name: 'Proposal Bisnis / Proyek / Kegiatan',
    tagline: 'Ringkasan Eksekutif, Latar Belakang, Ruang Lingkup, Jadwal, dan RAB.',
    category: 'Bisnis & Kerja',
    buildDocument: (projectId) =>
      makeDoc(
        'proposal',
        'PROPOSAL PENGEMBANGAN SISTEM ARSIP DIGITAL TERPADU',
        [
          {
            id: 'sec-prop-1',
            title: '1. RINGKASAN EKSEKUTIF & LATAR BELAKANG',
            kind: 'chapter',
            targetWords: 350,
            content:
              '<p>Pengelolaan dokumen fisik di berbagai unit kerja menyebabkan pencarian arsip memakan waktu rata-rata 15 menit per berkas. Proposal ini menawarkan pembangunan sistem arsip digital terpadu guna mempercepat temu kembali dokumen dan menekan biaya cetak.</p>',
          },
          {
            id: 'sec-prop-2',
            title: '2. RUANG LINGKUP & JADWAL PELAKSANAAN',
            kind: 'chapter',
            targetWords: 350,
            content:
              '<h2>Ruang Lingkup</h2><ul><li>Digitalisasi dan indeksasi 5.000 dokumen aktif.</li><li>Pelatihan operator untuk 4 unit kerja.</li></ul><h2>Jadwal Pelaksanaan (Timeline)</h2><p>Pelaksanaan proyek berlangsung selama 8 minggu, meliputi analisis kebutuhan (Minggu 1–2), implementasi (Minggu 3–6), serta uji coba dan serah terima (Minggu 7–8).</p>',
          },
          {
            id: 'sec-prop-3',
            title: '3. RENCANA ANGGARAN BIAYA (RAB)',
            kind: 'chapter',
            targetWords: 200,
            content:
              '<p>Estimasi total anggaran biaya proyek sebesar Rp45.000.000 yang mencakup perangkat pemindai, pengembangan perangkat lunak, serta pelatihan operasional.</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-laporan',
    documentType: 'laporan',
    name: 'Laporan Kerja / Magang / Evaluasi',
    tagline: 'Pendahuluan, Capaian & Realisasi, Kendala & Solusi, serta Rekomendasi.',
    category: 'Bisnis & Kerja',
    buildDocument: (projectId) =>
      makeDoc(
        'laporan',
        'LAPORAN KEGIATAN DAN EVALUASI KINERJA BULANAN',
        [
          {
            id: 'sec-lap-1',
            title: '1. PENDAHULUAN',
            kind: 'chapter',
            targetWords: 250,
            content:
              '<p>Laporan ini menyajikan ringkasan pelaksanaan kegiatan, capaian target, kendala operasional, serta rekomendasi perbaikan untuk periode November–Desember 2026.</p>',
          },
          {
            id: 'sec-lap-2',
            title: '2. PELAKSANAAN & CAPAIAN',
            kind: 'chapter',
            targetWords: 400,
            content:
              '<p>Realisasi program kerja mencapai 92% dari target bulanan. Sebanyak 18 dari 20 dokumen prosedur berhasil diaudit dan diperbaiki sesuai standar tata naskah dinas.</p>',
          },
          {
            id: 'sec-lap-3',
            title: '3. KENDALA, EVALUASI & REKOMENDASI',
            kind: 'chapter',
            targetWords: 300,
            content:
              '<h2>Kendala</h2><p>Keterlambatan pengumpulan draf dari dua unit kerja menghambat jadwal penyuntingan bersama.</p><h2>Kesimpulan & Rekomendasi</h2><p>Disarankan menetapkan batas akhir pengiriman draf minimal 3 hari kerja sebelum jadwal rapat evaluasi.</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-cv',
    documentType: 'cv',
    name: 'CV / Resume Profesional (ATS)',
    tagline: 'Ringkasan profil, pengalaman kerja berorientasi angka, pendidikan, dan keahlian.',
    category: 'Bisnis & Kerja',
    buildDocument: (projectId) =>
      makeDoc(
        'cv',
        'CURRICULUM VITAE — BUDI PRATAMA',
        [
          {
            id: 'sec-cv',
            title: 'BUDI PRATAMA',
            subtitle: 'Software Engineer · budi@email.com · Jakarta',
            kind: 'chapter',
            targetWords: 300,
            content:
              '<h2>Ringkasan Profil</h2><p>Pengembang perangkat lunak dengan pengalaman 3 tahun pada sistem web dan desktop lokal menggunakan TypeScript, React, dan Node.js.</p><h2>Pengalaman Kerja</h2><p><strong>Frontend Engineer — PT Solusi Digital (2023–Sekarang)</strong></p><ul><li>Membangun editor dokumen berbasis browser yang digunakan oleh 1.200 pengguna aktif.</li><li>Mengurangi ukuran bundle aplikasi sebesar 35% melalui pemisahan modul dan optimasi aset.</li></ul><h2>Pendidikan</h2><p><strong>S1 Teknik Informatika</strong> — Universitas Negeri Nusantara (2019–2023), IPK 3.82/4.00.</p><h2>Keahlian (Skills)</h2><p>TypeScript, React, Tailwind CSS, Node.js, Git, Pengujian Unit, Dokumentasi Teknis.</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-sop',
    documentType: 'sop',
    name: 'SOP / Prosedur Operasional Standar',
    tagline: 'Identitas dokumen, Tujuan, Ruang Lingkup, PIC, dan Prosedur langkah kerja.',
    category: 'Bisnis & Kerja',
    buildDocument: (projectId) =>
      makeDoc(
        'sop',
        'SOP PEMERIKSAAN DAN PENGESAHAN DOKUMEN RESMI',
        [
          {
            id: 'sec-sop',
            title: 'STANDARD OPERATING PROCEDURE (SOP)',
            subtitle: 'Nomor Dokumen: SOP-ADM-004 · Revisi: 01',
            kind: 'chapter',
            targetWords: 350,
            content:
              '<h2>1. Tujuan</h2><p>Menjamin seluruh dokumen resmi yang diterbitkan organisasi telah melalui pemeriksaan ejaan, konsistensi format, dan persetujuan berjenjang.</p><h2>2. Ruang Lingkup</h2><p>Berlaku untuk seluruh unit kerja yang menerbitkan surat resmi, berita acara, laporan, dan proposal eksternal.</p><h2>3. Penanggung Jawab (PIC)</h2><ul><li><strong>Penyusun Draf:</strong> Staf unit terkait.</li><li><strong>Pemeriksa Bahasa & Format:</strong> Sekretaris / Admin Mutu.</li><li><strong>Pengesah:</strong> Kepala Unit / Direktur.</li></ul><h2>4. Prosedur Kerja</h2><ol><li>Penyusun menyiapkan draf menggunakan template standar yang tersedia.</li><li>Admin Mutu menjalankan pemeriksaan EYD, kejelasan kalimat, dan kelengkapan struktur.</li><li>Setelah status pemeriksaan bersih, dokumen diajukan untuk penandatanganan dan penomoran arsip.</li></ol>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-kontrak',
    documentType: 'kontrak',
    name: 'Surat Perjanjian / Kontrak / MoU',
    tagline: 'Identitas Para Pihak, Pasal 1–4, Hak & Kewajiban, serta penutup bermaterai.',
    category: 'Administrasi & Hukum',
    buildDocument: (projectId) =>
      makeDoc(
        'kontrak',
        'SURAT PERJANJIAN KERJA SAMA JASA PENGEMBANGAN',
        [
          {
            id: 'sec-kontrak',
            title: 'SURAT PERJANJIAN KERJA SAMA',
            subtitle: 'Nomor: 008/PKS/XII/2026',
            kind: 'chapter',
            targetWords: 400,
            content:
              '<p>Pada hari ini, Senin tanggal 14 Desember 2026, kami yang bertanda tangan di bawah ini:</p><ol><li><strong>PT Maju Bersama</strong>, berkedudukan di Jakarta, selanjutnya disebut <strong>PIHAK PERTAMA</strong>.</li><li><strong>CV Karya Mandiri</strong>, berkedudukan di Bandung, selanjutnya disebut <strong>PIHAK KEDUA</strong>.</li></ol><h2>Pasal 1 — Ruang Lingkup Pekerjaan</h2><p>PIHAK PERTAMA menunjuk PIHAK KEDUA untuk melaksanakan pengembangan dan pengujian sistem dokumentasi internal sesuai spesifikasi teknis terlampir.</p><h2>Pasal 2 — Jangka Waktu dan Pembayaran</h2><p>Pekerjaan dilaksanakan selama 60 (enam puluh) hari kalender dengan nilai kontrak yang dibayarkan dalam dua termin berdasarkan berita acara serah terima.</p><h2>Pasal 3 — Hak dan Kewajiban</h2><p>Para pihak wajib menjaga kerahasiaan data dan melaksanakan kewajiban sesuai jadwal yang disepakati.</p><h2>Pasal 4 — Penyelesaian Perselisihan & Penutup</h2><p>Segala perselisihan diselesaikan secara musyawarah untuk mufakat. Perjanjian ini dibuat rangkap dua bermaterai cukup dan berlaku sejak ditandatangani.</p>',
          },
        ],
        [],
        projectId
      ),
  },
  {
    id: 'tpl-umum',
    documentType: 'umum',
    name: 'Dokumen Kosong / Pemeriksa Bebas',
    tagline: 'Mulai dari kertas kosong atau tempel / impor dokumen apa saja untuk diperiksa.',
    category: 'Umum',
    buildDocument: (projectId) =>
      makeDoc(
        'umum',
        'DOKUMEN BARU',
        [
          {
            id: 'sec-umum',
            title: 'BAGIAN 1',
            kind: 'chapter',
            targetWords: 500,
            content:
              '<p>Tempelkan teks atau impor file .docx / .txt / .md untuk langsung diperiksa ejaan, gaya bahasa, AI-slop, dan deteksi otomatis format dokumennya.</p>',
          },
        ],
        [],
        projectId
      ),
  },
];
