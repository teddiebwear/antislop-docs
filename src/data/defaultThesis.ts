import type { ThesisDocument, ThesisMetadata } from '../types/thesis';

export interface CampusPreset {
  id: string;
  name: string;
  description: string;
  patch: Partial<ThesisMetadata>;
}

export const CAMPUS_PRESETS: CampusPreset[] = [
  {
    id: 'standar-umum',
    name: 'Standar Nasional (4-4-3-3, APA)',
    description: 'Times New Roman 12pt, spasi 1.5, margin 4-4-3-3 cm, sitasi APA 7th',
    patch: {
      campusPreset: 'standar-umum',
      citationStyle: 'APA',
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 1.5,
      marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    },
  },
  {
    id: 'itb-its-teknik',
    name: 'ITB / ITS / Teknik (IEEE)',
    description: 'Times New Roman 12pt, spasi 1.5, margin 4-3-3-3 cm, sitasi IEEE',
    patch: {
      campusPreset: 'itb-its-teknik',
      citationStyle: 'IEEE',
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 1.5,
      marginsCm: { top: 4, left: 3, bottom: 3, right: 3 },
    },
  },
  {
    id: 'ui-ugm-apa',
    name: 'UI / UGM (APA, Spasi 1.5)',
    description: 'Times New Roman 12pt, spasi 1.5, margin 4-4-3-3 cm, sitasi APA 7th',
    patch: {
      campusPreset: 'ui-ugm-apa',
      citationStyle: 'APA',
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 1.5,
      marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    },
  },
  {
    id: 'um-unesa',
    name: 'UM / UNESA (4-4-3-3, Spasi 2.0)',
    description: 'Times New Roman 12pt, spasi ganda 2.0, margin 4-4-3-3 cm, sitasi APA',
    patch: {
      campusPreset: 'um-unesa',
      citationStyle: 'APA',
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 2.0,
      marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    },
  },
];

export const DEFAULT_THESIS: ThesisDocument = {
  id: 'skripsi-default-01',
  updatedAt: new Date().toISOString(),
  metadata: {
    title: 'ANALISIS PENGARUH KOMPRESI KONTEKS TERHADAP AKURASI DETEKSI ANOMALI PADA SISTEM PEMANTAUAN KAMPUS',
    author: 'Budi Pratama',
    nim: '21051204001',
    programStudy: 'Teknik Informatika',
    faculty: 'Fakultas Teknik',
    university: 'Universitas Negeri Nusantara',
    year: '2026',
    advisor1: 'Dr. Hendra Kusuma, M.Kom.',
    advisor2: 'Siti Rahmawati, S.T., M.T.',
    citationStyle: 'APA',
    campusPreset: 'standar-umum',
    marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
  },
  figures: [
    {
      id: 'fig-arsitektur',
      kind: 'figure',
      chapterId: 'ch-bab3',
      caption: 'Arsitektur Modul Kompresi Konteks Adaptif pada Server Pemantauan',
    },
    {
      id: 'tab-hasil',
      kind: 'table',
      chapterId: 'ch-bab4',
      caption: 'Perbandingan F1-Score dan Penggunaan RAM pada Tiga Rasio Kompresi',
      tableHeaders: ['Rasio Kompresi', 'F1-Score (%)', 'Latensi (ms)', 'Puncak RAM (MB)'],
      tableRows: [
        ['Baseline (1:1)', '95,1', '42,4', '512'],
        ['Adaptif (2:1)', '94,2', '28,6', '302'],
        ['Agresif (6:1)', '86,8', '19,1', '184'],
      ],
    },
  ],
  references: [
    {
      id: 'ref-1',
      key: 'Santoso2023',
      authors: 'Santoso, B., & Wijaya, R.',
      year: '2023',
      title: 'Optimasi Deteksi Anomali Jaringan Kampus Berbasis Pembelajaran Mesin Ringan',
      source: 'Jurnal Teknologi Informasi dan Ilmu Komputer (JTIIK)',
      volume: '10(4)',
      pages: '745–754',
      doi: '10.25126/jtiik.20231046721',
      type: 'journal',
      verificationStatus: 'unverified',
    },
    {
      id: 'ref-2',
      key: 'Pratiwi2024',
      authors: 'Pratiwi, D. A.',
      year: '2024',
      title: 'Metodologi Penelitian Komputasi Terapan untuk Mahasiswa Tingkat Akhir',
      source: 'Penerbit Informatika Nusantara',
      type: 'book',
      verificationStatus: 'unverified',
    },
    {
      id: 'ref-3',
      key: 'Chen2022',
      authors: 'Chen, L., & Park, S.',
      year: '2022',
      title: 'Lightweight Context Compression for Edge Telemetry Monitoring',
      source: 'Proceedings of the IEEE International Conference on Edge Computing',
      pages: '112–119',
      doi: '10.1109/EDGE.2022.00024',
      type: 'conference',
      verificationStatus: 'unverified',
    },
  ],
  chapters: [
    {
      id: 'ch-abstrak',
      title: 'ABSTRAK',
      subtitle: 'Ringkasan Penelitian',
      kind: 'frontmatter',
      targetWords: 250,
      content: `<p>Sistem pemantauan infrastruktur kampus menghasilkan log operasional bervolume tinggi setiap detiknya. Penelitian ini menguji pengaruh metode kompresi konteks adaptif terhadap akurasi deteksi anomali pada perangkat berdaya rendah. Eksperimen dilakukan menggunakan dataset log jaringan selama 30 hari dengan membandingkan tiga skema agregasi fitur. Hasil pengujian menunjukkan bahwa kompresi konteks berbasis jendela adaptif mempertahankan F1-score sebesar 94,2% sambil menurunkan penggunaan memori sebesar 41%.</p><p><strong>Kata kunci:</strong> deteksi anomali, kompresi konteks, pemantauan jaringan, sistem ringan.</p>`,
    },
    {
      id: 'ch-bab1',
      title: 'BAB I',
      subtitle: 'PENDAHULUAN',
      kind: 'chapter',
      targetWords: 1200,
      content: `<h2>1.1 Latar Belakang</h2><p>Di era digital yang terus berkembang, kebutuhan akan sistem pemantauan jaringan kampus yang andal semakin krusial. Sangat penting untuk dicatat bahwa banyak penelitian menunjukkan lonjakan trafik akademik meningkatkan risiko gangguan layanan hingga 48% pada jam sibuk. Selain itu, banyak sistem konvensional masih memerlukan sumber daya komputasi yang besar sehingga tidak efisien saat dijalankan di perangkat lokal.</p><p>Menurut penelitian terdahulu [@Santoso2023], pendekatan pembelajaran mesin ringan mampu memangkas latensi deteksi hingga 35%. Namun, analisa lebih lanjut terhadap keterbatasan memori pada perangkat edge masih belum banyak di bahas. Di sisi lain, studi [@Wibowo2025] menyebutkan perlunya standarisasi format log sebelum proses klasifikasi dilakukan.</p><p>Selain itu, penelitian ini bertujuan untuk merancang mekanisme kompresi konteks yang tidak hanya hemat memori, tetapi juga mempertahankan sensitivitas deteksi anomali secara cepat, efisien, dan andal dalam skenario beban kerja nyata.</p><h2>1.2 Rumusan Masalah</h2><ol><li>Bagaimana merancang skema kompresi konteks yang efisien untuk log pemantauan jaringan kampus?</li><li>Seberapa besar pengaruh kompresi konteks terhadap presisi, recall, dan penggunaan memori pada model deteksi anomali?</li></ol><h2>1.3 Tujuan Penelitian</h2><ol><li>Merancang purwarupa modul kompresi konteks adaptif untuk log pemantauan jaringan kampus.</li><li>Mengevaluasi pengaruh kompresi konteks terhadap akurasi F1-score dan penggunaan memori secara empiris.</li></ol>`,
    },
    {
      id: 'ch-bab2',
      title: 'BAB II',
      subtitle: 'TINJAUAN PUSTAKA',
      kind: 'chapter',
      targetWords: 2000,
      content: `<h2>2.1 Sistem Pemantauan dan Deteksi Anomali</h2><p>Deteksi anomali bertujuan mengidentifikasi pola data yang menyimpang secara signifikan dari perilaku normal sistem [@Santoso2023]. Pada lingkungan akademik, pola trafik bersifat periodik mengikuti jadwal perkuliahan dan masa ujian.</p><h2>2.2 Kompresi Konteks pada Perangkat Edge</h2><p>Kompresi konteks mereduksi dimensi fitur historis tanpa menghilangkan sinyal kritis yang menandakan kegagalan layanan [@Chen2022]. Teknik ini memungkinkan proses inferensi berjalan secara lokal dengan konsumsi daya minimal.</p>`,
    },
    {
      id: 'ch-bab3',
      title: 'BAB III',
      subtitle: 'METODOLOGI PENELITIAN',
      kind: 'chapter',
      targetWords: 1500,
      content: `<h2>3.1 Desain Eksperimen</h2><p>Penelitian ini menggunakan pendekatan eksperimental kuantitatif sebagaimana dijelaskan dalam [@Pratiwi2024]. Alur kerja arsitektur sistem pemrosesan log ditunjukkan pada [[ref:fig-arsitektur]]. Dataset dikumpulkan dari server pemantauan selama periode satu bulan penuh dan dibagi menjadi data latih (70%), validasi (15%), serta uji (15%).</p><h2>3.2 Metrik Evaluasi</h2><p>Evaluasi dilakukan dengan mengukur F1-score, latensi pemrosesan rata-rata (ms), dan puncak konsumsi RAM (MB) pada setiap skenario kompresi.</p>`,
    },
    {
      id: 'ch-bab4',
      title: 'BAB IV',
      subtitle: 'HASIL DAN PEMBAHASAN',
      kind: 'chapter',
      targetWords: 2500,
      content: `<h2>4.1 Hasil Pengujian Akurasi</h2><p>Hasil eksperimen menunjukkan bahwa rasio kompresi 2:1 tidak menurunkan F1-score secara signifikan dibandingkan baseline tanpa kompresi seperti dirangkum pada [[ref:tab-hasil]]. Penurunan akurasi baru terlihat jelas ketika rasio kompresi melampaui 6:1.</p><h2>4.2 Pembahasan Efisiensi Memori</h2><p>Penghematan memori terbesar terjadi pada fase penyimpanan buffer historis. Temuan ini sejalan dengan hasil [@Chen2022] mengenai efektivitas ringkasan jendela waktu adaptif.</p>`,
    },
    {
      id: 'ch-bab5',
      title: 'BAB V',
      subtitle: 'PENUTUP',
      kind: 'chapter',
      targetWords: 600,
      content: `<h2>5.1 Kesimpulan</h2><ol><li>Skema kompresi konteks adaptif berbasis jendela waktu berhasil dirancang dan diintegrasikan pada modul pemantauan jaringan kampus.</li><li>Penerapan kompresi konteks adaptif menurunkan konsumsi memori sebesar 41% sambil mempertahankan F1-score pada angka 94,2%.</li></ol><h2>5.2 Saran</h2><p>Penelitian selanjutnya dapat mengeksplorasi kompresi adaptif secara dinamis menggunakan umpan balik langsung dari tingkat anomali terkini.</p>`,
    },
  ],
};
