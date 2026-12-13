import type {
  AddonId,
  Chapter,
  DocumentDetectionResult,
  DocumentType,
  ThesisMetadata,
} from '../types/thesis';

export interface DocumentTypeInfo {
  type: DocumentType;
  label: string;
  shortLabel: string;
  category: 'Akademik' | 'Administrasi & Hukum' | 'Bisnis & Kerja' | 'Umum';
  description: string;
  defaultExport: {
    includeCover: boolean;
    includeToc: boolean;
    includeBibliography: boolean;
    documentLabel: string;
  };
  defaultAddons: AddonId[];
  checkClaimsByDefault: boolean;
  checkFormalTone: boolean;
}

export const DOCUMENT_TYPE_REGISTRY: Record<DocumentType, DocumentTypeInfo> = {
  skripsi: {
    type: 'skripsi',
    label: 'Skripsi / Tesis / Karya Ilmiah',
    shortLabel: 'Skripsi',
    category: 'Akademik',
    description: 'Struktur 5 Bab akademik, sitasi APA/IEEE, anti-slop, dan matriks Bab I–V.',
    defaultExport: {
      includeCover: true,
      includeToc: true,
      includeBibliography: true,
      documentLabel: 'SKRIPSI',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'citations', 'media', 'alignment', 'snapshots', 'pomodoro'],
    checkClaimsByDefault: true,
    checkFormalTone: true,
  },
  makalah: {
    type: 'makalah',
    label: 'Makalah / Artikel Jurnal / Esai',
    shortLabel: 'Makalah',
    category: 'Akademik',
    description: 'Artikel ilmiah atau tugas makalah dengan sitasi, abstrak, dan pembahasan.',
    defaultExport: {
      includeCover: true,
      includeToc: false,
      includeBibliography: true,
      documentLabel: 'MAKALAH',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'citations', 'media', 'snapshots'],
    checkClaimsByDefault: true,
    checkFormalTone: true,
  },
  berita_acara: {
    type: 'berita_acara',
    label: 'Berita Acara (Serah Terima / Rapat / Kejadian)',
    shortLabel: 'Berita Acara',
    category: 'Administrasi & Hukum',
    description: 'Dokumen resmi pencatatan peristiwa, serah terima, atau pemeriksaan.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: 'BERITA ACARA',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  notulen: {
    type: 'notulen',
    label: 'Notulen / Risalah Rapat',
    shortLabel: 'Notulen',
    category: 'Administrasi & Hukum',
    description: 'Ringkasan agenda, peserta, keputusan rapat, dan daftar tindak lanjut.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: 'NOTULEN RAPAT',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  surat_resmi: {
    type: 'surat_resmi',
    label: 'Surat Resmi / Dinas / Undangan',
    shortLabel: 'Surat Resmi',
    category: 'Administrasi & Hukum',
    description: 'Surat resmi instansi/perusahaan lengkap dengan Nomor, Lampiran, dan Hal.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: '',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  surat_lamaran: {
    type: 'surat_lamaran',
    label: 'Surat Lamaran Kerja / Cover Letter',
    shortLabel: 'Lamaran Kerja',
    category: 'Bisnis & Kerja',
    description: 'Surat lamaran profesional bebas klise AI untuk rekrutmen dan HRD.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: '',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  proposal: {
    type: 'proposal',
    label: 'Proposal Bisnis / Proyek / Kegiatan',
    shortLabel: 'Proposal',
    category: 'Bisnis & Kerja',
    description: 'Proposal kegiatan atau bisnis dengan latar belakang, ruang lingkup, jadwal, dan RAB.',
    defaultExport: {
      includeCover: true,
      includeToc: true,
      includeBibliography: false,
      documentLabel: 'PROPOSAL',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'media', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  laporan: {
    type: 'laporan',
    label: 'Laporan Kerja / Magang / Evaluasi',
    shortLabel: 'Laporan',
    category: 'Bisnis & Kerja',
    description: 'Laporan berkala, magang, proyek, atau evaluasi kinerja organisasi.',
    defaultExport: {
      includeCover: true,
      includeToc: true,
      includeBibliography: false,
      documentLabel: 'LAPORAN',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'media', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  cv: {
    type: 'cv',
    label: 'CV / Resume Profesional',
    shortLabel: 'CV / Resume',
    category: 'Bisnis & Kerja',
    description: 'Daftar riwayat hidup ringkas, terukur, dan ramah ATS.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: '',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  sop: {
    type: 'sop',
    label: 'SOP / Panduan Teknis / Manual',
    shortLabel: 'SOP / Teknis',
    category: 'Bisnis & Kerja',
    description: 'Prosedur operasional standar dengan tujuan, ruang lingkup, PIC, dan langkah kerja.',
    defaultExport: {
      includeCover: false,
      includeToc: true,
      includeBibliography: false,
      documentLabel: 'STANDARD OPERATING PROCEDURE',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'media', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  kontrak: {
    type: 'kontrak',
    label: 'Surat Perjanjian / Kontrak / MoU',
    shortLabel: 'Perjanjian / MoU',
    category: 'Administrasi & Hukum',
    description: 'Perjanjian kerja sama, kontrak kerja, atau nota kesepahaman dengan pasal.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: 'SURAT PERJANJIAN',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: true,
  },
  umum: {
    type: 'umum',
    label: 'Dokumen Umum / Bebas',
    shortLabel: 'Umum',
    category: 'Umum',
    description: 'Pemeriksaan EYD, kejelasan kalimat, dan anti AI-slop untuk segala jenis tulisan.',
    defaultExport: {
      includeCover: false,
      includeToc: false,
      includeBibliography: false,
      documentLabel: '',
    },
    defaultAddons: ['templates', 'autofix', 'autodetect', 'media', 'snapshots'],
    checkClaimsByDefault: false,
    checkFormalTone: false,
  },
};

interface DetectionRule {
  type: DocumentType;
  signals: Array<{ label: string; pattern: RegExp; weight: number }>;
  expectedSections: Array<{ label: string; pattern: RegExp }>;
}

const DETECTION_RULES: DetectionRule[] = [
  {
    type: 'skripsi',
    signals: [
      { label: 'Struktur BAB I / Pendahuluan', pattern: /\bbab\s*(i|1)\b/i, weight: 22 },
      { label: 'Struktur BAB II / Tinjauan Pustaka', pattern: /\b(bab\s*(ii|2)|tinjauan pustaka|landasan teori)\b/i, weight: 20 },
      { label: 'Struktur BAB III / Metodologi', pattern: /\b(bab\s*(iii|3)|metodologi penelitian)\b/i, weight: 20 },
      { label: 'Rumusan Masalah & Tujuan Penelitian', pattern: /\brumusan masalah\b/i, weight: 16 },
      { label: 'Kata kunci Skripsi / Tesis / NIM', pattern: /\b(skripsi|tesis|disertasi|pembimbing|nim\.?)\b/i, weight: 18 },
      { label: 'Sitasi akademik [@Key]', pattern: /\[@[A-Za-z0-9_-]+/, weight: 12 },
    ],
    expectedSections: [
      { label: 'Abstrak', pattern: /\babstrak\b/i },
      { label: 'Rumusan Masalah (Bab I)', pattern: /\brumusan masalah\b/i },
      { label: 'Tinjauan Pustaka (Bab II)', pattern: /\b(tinjauan pustaka|landasan teori|bab\s*(ii|2))\b/i },
      { label: 'Metodologi (Bab III)', pattern: /\b(metodologi|metode penelitian|bab\s*(iii|3))\b/i },
      { label: 'Kesimpulan (Bab V)', pattern: /\b(kesimpulan|simpulan)\b/i },
    ],
  },
  {
    type: 'berita_acara',
    signals: [
      { label: 'Judul "Berita Acara"', pattern: /\bberita acara\b/i, weight: 38 },
      { label: 'Frasa pembuka "Pada hari ini"', pattern: /\bpada hari ini\b/i, weight: 24 },
      { label: 'Identitas Pihak Pertama / Kedua', pattern: /\bpihak (pertama|kedua|kesatu)\b/i, weight: 20 },
      { label: 'Frasa "Demikian berita acara ini"', pattern: /\bdemikian berita acara\b/i, weight: 22 },
      { label: 'Blok Saksi / Mengetahui / Serah Terima', pattern: /\b(serah terima|yang bertanda tangan|saksi-saksi|mengetahui)\b/i, weight: 14 },
    ],
    expectedSections: [
      { label: 'Judul & Nomor Berita Acara', pattern: /\bberita acara\b/i },
      { label: 'Hari, Tanggal, & Lokasi', pattern: /\b(pada hari ini|tanggal|bertempat di)\b/i },
      { label: 'Pihak yang Terlibat', pattern: /\b(pihak pertama|nama|jabatan|peserta)\b/i },
      { label: 'Uraian Kejadian / Serah Terima', pattern: /\b(telah melaksanakan|telah menyerahkan|uraian|rincian)\b/i },
      { label: 'Kalimat Penutup & Tanda Tangan', pattern: /\b(demikian|tanda tangan|mengetahui|pihak kedua)\b/i },
    ],
  },
  {
    type: 'notulen',
    signals: [
      { label: 'Judul "Notulen / Risalah Rapat"', pattern: /\b(notulen|notulensi|risalah rapat)\b/i, weight: 40 },
      { label: 'Agenda Rapat', pattern: /\bagenda rapat\b/i, weight: 20 },
      { label: 'Daftar Peserta / Pemimpin Rapat / Notulis', pattern: /\b(pemimpin rapat|notulis|peserta hadir|daftar hadir)\b/i, weight: 22 },
      { label: 'Keputusan / Tindak Lanjut (Action Item)', pattern: /\b(tindak lanjut|action item|keputusan rapat|pic|tenggat)\b/i, weight: 18 },
    ],
    expectedSections: [
      { label: 'Waktu & Tempat Rapat', pattern: /\b(hari\/tanggal|tanggal|waktu|tempat|lokasi)\b/i },
      { label: 'Pemimpin Rapat & Peserta', pattern: /\b(pemimpin rapat|peserta|hadir|notulis)\b/i },
      { label: 'Agenda Pembahasan', pattern: /\bagenda\b/i },
      { label: 'Keputusan & Tindak Lanjut (PIC)', pattern: /\b(keputusan|tindak lanjut|action item|pic)\b/i },
    ],
  },
  {
    type: 'kontrak',
    signals: [
      { label: 'Judul "Surat Perjanjian / Kontrak / MoU"', pattern: /\b(surat perjanjian|perjanjian kerja|nota kesepahaman|memorandum of understanding|\bmou\b)\b/i, weight: 36 },
      { label: 'Struktur Pasal (Pasal 1, Pasal 2)', pattern: /\bpasal\s+[1-9]\b/i, weight: 28 },
      { label: 'Pihak Pertama & Pihak Kedua', pattern: /\bpihak pertama\b[\s\S]{0,400}\bpihak kedua\b/i, weight: 22 },
      { label: 'Klausul Hukum (Hak & Kewajiban / Force Majeure / Materai)', pattern: /\b(hak dan kewajiban|force majeure|keadaan kahar|materai|penyelesaian perselisihan)\b/i, weight: 20 },
    ],
    expectedSections: [
      { label: 'Identitas Para Pihak', pattern: /\b(pihak pertama|pihak kedua)\b/i },
      { label: 'Pasal Ruang Lingkup / Objek', pattern: /\bpasal\s*1\b/i },
      { label: 'Hak & Kewajiban / Jangka Waktu', pattern: /\b(hak dan kewajiban|jangka waktu|pembayaran)\b/i },
      { label: 'Penyelesaian Perselisihan / Penutup', pattern: /\b(perselisihan|penutup|materai|tanda tangan)\b/i },
    ],
  },
  {
    type: 'surat_lamaran',
    signals: [
      { label: 'Perihal Lamaran Pekerjaan', pattern: /\b(lamaran kerja|lamaran pekerjaan|cover letter|melamar posisi)\b/i, weight: 38 },
      { label: 'Tujuan HRD / Rekrutmen', pattern: /\b(hrd|human resources|bagian personalia|rekrutmen|hiring manager)\b/i, weight: 22 },
      { label: 'Lampiran CV / Portofolio', pattern: /\b(curriculum vitae|\bcv\b|portofolio|ijazah|transkrip)\b/i, weight: 18 },
      { label: 'Salam Penutup Lamaran', pattern: /\b(besar harapan saya|kesempatan wawancara|atas perhatian bapak\/ibu)\b/i, weight: 20 },
    ],
    expectedSections: [
      { label: 'Tujuan Surat (Yth. HRD/Perusahaan)', pattern: /\b(yth\.|kepada yth)\b/i },
      { label: 'Posisi yang Dilamar', pattern: /\b(posisi|jabatan|lowongan|melamar)\b/i },
      { label: 'Ringkasan Kualifikasi / Pengalaman', pattern: /\b(pengalaman|keahlian|lulusan|pendidikan)\b/i },
      { label: 'Daftar Lampiran & Salam Penutup', pattern: /\b(hormat saya|lampiran|cv)\b/i },
    ],
  },
  {
    type: 'surat_resmi',
    signals: [
      { label: 'Header Nomor / Lampiran / Hal', pattern: /\b(nomor\s*:|lampiran\s*:|perihal\s*:|hal\s*:)\b/i, weight: 30 },
      { label: 'Alamat Tujuan "Yth."', pattern: /\b(yth\.|kepada yth)\b/i, weight: 20 },
      { label: 'Salam Pembuka "Dengan hormat"', pattern: /\bdengan hormat\b/i, weight: 18 },
      { label: 'Penutup "Hormat kami / Tembusan"', pattern: /\b(hormat kami|atas perhatian dan kerja sama|tembusan\s*:)\b/i, weight: 20 },
    ],
    expectedSections: [
      { label: 'Nomor, Lampiran, & Hal', pattern: /\b(nomor|hal|perihal)\b/i },
      { label: 'Penerima (Yth.)', pattern: /\byth\.?\b/i },
      { label: 'Salam Pembuka & Isi', pattern: /\b(dengan hormat|assalamu|sehubungan dengan)\b/i },
      { label: 'Salam Penutup & Penandatangan', pattern: /\b(hormat kami|mengetahui|ketua|direktur|kepala)\b/i },
    ],
  },
  {
    type: 'proposal',
    signals: [
      { label: 'Judul "Proposal"', pattern: /\bproposal\b/i, weight: 34 },
      { label: 'Ringkasan Eksekutif / Latar Belakang', pattern: /\b(ringkasan eksekutif|latar belakang)\b/i, weight: 14 },
      { label: 'Rencana Anggaran Biaya (RAB)', pattern: /\b(anggaran biaya|rencana anggaran|\brab\b|estimasi biaya)\b/i, weight: 26 },
      { label: 'Jadwal Pelaksanaan / Ruang Lingkup / Sponsorship', pattern: /\b(jadwal pelaksanaan|timeline|ruang lingkup|sponsorship|susunan panitia)\b/i, weight: 18 },
    ],
    expectedSections: [
      { label: 'Latar Belakang & Tujuan', pattern: /\b(latar belakang|tujuan)\b/i },
      { label: 'Ruang Lingkup / Deskripsi Kegiatan', pattern: /\b(ruang lingkup|deskripsi|sasaran|manfaat)\b/i },
      { label: 'Jadwal Pelaksanaan (Timeline)', pattern: /\b(jadwal|timeline|waktu pelaksanaan)\b/i },
      { label: 'Rencana Anggaran (RAB)', pattern: /\b(anggaran|rab|biaya)\b/i },
    ],
  },
  {
    type: 'laporan',
    signals: [
      { label: 'Judul "Laporan"', pattern: /\blaporan\b/i, weight: 32 },
      { label: 'Periode / Capaian / Realisasi', pattern: /\b(capaian|realisasi|periode laporan|hasil kegiatan|progres)\b/i, weight: 22 },
      { label: 'Kendala & Solusi / Evaluasi', pattern: /\b(kendala|hambatan|evaluasi|tindak lanjut|rekomendasi)\b/i, weight: 20 },
      { label: 'Laporan Magang / Kerja / Proyek', pattern: /\b(laporan kerja|laporan magang|laporan kegiatan|laporan keuangan|laporan proyek)\b/i, weight: 24 },
    ],
    expectedSections: [
      { label: 'Ringkasan / Pendahuluan', pattern: /\b(ringkasan|pendahuluan|latar belakang)\b/i },
      { label: 'Pelaksanaan & Capaian', pattern: /\b(pelaksanaan|capaian|hasil|realisasi)\b/i },
      { label: 'Kendala & Evaluasi', pattern: /\b(kendala|hambatan|evaluasi)\b/i },
      { label: 'Kesimpulan & Rekomendasi', pattern: /\b(kesimpulan|rekomendasi|saran)\b/i },
    ],
  },
  {
    type: 'cv',
    signals: [
      { label: 'Judul "Curriculum Vitae / Resume"', pattern: /\b(curriculum vitae|daftar riwayat hidup|\bresume\b)\b/i, weight: 40 },
      { label: 'Bagian Pengalaman Kerja', pattern: /\b(pengalaman kerja|work experience|riwayat pekerjaan)\b/i, weight: 24 },
      { label: 'Bagian Pendidikan & Keahlian', pattern: /\b(pendidikan|education)\b[\s\S]{0,600}\b(keahlian|skills|kompetensi)\b/i, weight: 22 },
      { label: 'Ringkasan Profil / Sertifikasi / Portofolio', pattern: /\b(ringkasan profil|sertifikasi|portofolio|linkedin)\b/i, weight: 16 },
    ],
    expectedSections: [
      { label: 'Kontak & Ringkasan Profil', pattern: /\b(profil|ringkasan|email|@)\b/i },
      { label: 'Pengalaman Kerja / Organisasi', pattern: /\b(pengalaman|experience)\b/i },
      { label: 'Pendidikan', pattern: /\b(pendidikan|education)\b/i },
      { label: 'Keahlian (Skills)', pattern: /\b(keahlian|skills|kompetensi)\b/i },
    ],
  },
  {
    type: 'sop',
    signals: [
      { label: 'Judul "SOP / Standard Operating Procedure"', pattern: /\b(standard operating procedure|prosedur operasional standar|\bsop\b)\b/i, weight: 40 },
      { label: 'Tujuan & Ruang Lingkup', pattern: /\b(tujuan)\b[\s\S]{0,400}\b(ruang lingkup)\b/i, weight: 20 },
      { label: 'Prosedur / Langkah Kerja', pattern: /\b(prosedur kerja|langkah-langkah|alur kerja|instruksi kerja)\b/i, weight: 22 },
      { label: 'Penanggung Jawab (PIC) & Dokumen Terkait', pattern: /\b(penanggung jawab|\bpic\b|dokumen terkait|nomor dokumen|revisi)\b/i, weight: 18 },
    ],
    expectedSections: [
      { label: 'Identitas / Nomor Dokumen SOP', pattern: /\b(nomor dokumen|kode sop|sop|revisi)\b/i },
      { label: 'Tujuan & Ruang Lingkup', pattern: /\b(tujuan|ruang lingkup)\b/i },
      { label: 'Penanggung Jawab (PIC)', pattern: /\b(penanggung jawab|pic|pelaksana)\b/i },
      { label: 'Prosedur Langkah-demi-Langkah', pattern: /\b(prosedur|langkah|tahapan)\b/i },
    ],
  },
  {
    type: 'makalah',
    signals: [
      { label: 'Kata kunci "Makalah / Artikel / Esai"', pattern: /\b(makalah|artikel ilmiah|esai)\b/i, weight: 28 },
      { label: 'Struktur Pendahuluan & Pembahasan', pattern: /\bpendahuluan\b[\s\S]{0,1200}\bpembahasan\b/i, weight: 24 },
      { label: 'Kata Pengantar / Daftar Pustaka', pattern: /\b(kata pengantar|daftar pustaka|referensi)\b/i, weight: 16 },
      { label: 'Sitasi akademik', pattern: /\[@[A-Za-z0-9_-]+/, weight: 12 },
    ],
    expectedSections: [
      { label: 'Pendahuluan', pattern: /\bpendahuluan\b/i },
      { label: 'Pembahasan / Analisis', pattern: /\b(pembahasan|analisis|kajian)\b/i },
      { label: 'Kesimpulan', pattern: /\b(kesimpulan|simpulan|penutup)\b/i },
    ],
  },
];

function stripHtmlForDetection(html: string): string {
  return html
    .replace(/<\/(p|h1|h2|h3|li|div|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Automatically detects the document format/type from its title, section headers, and body text,
 * and reports missing expected structural elements for that document type.
 */
export function detectDocumentFormat(
  chapters: Chapter[],
  documentTitle = ''
): DocumentDetectionResult {
  const combinedText = [
    documentTitle,
    ...chapters.map((c) => `${c.title} ${c.subtitle ?? ''}\n${stripHtmlForDetection(c.content)}`),
  ].join('\n');

  const scored: Array<{
    type: DocumentType;
    score: number;
    matchedSignals: string[];
    missingExpectedSections: string[];
  }> = [];

  for (const rule of DETECTION_RULES) {
    let score = 0;
    const matchedSignals: string[] = [];

    for (const sig of rule.signals) {
      if (sig.pattern.test(combinedText)) {
        score += sig.weight;
        matchedSignals.push(sig.label);
      }
    }

    const missingExpectedSections = rule.expectedSections
      .filter((sec) => !sec.pattern.test(combinedText))
      .map((sec) => sec.label);

    scored.push({
      type: rule.type,
      score,
      matchedSignals,
      missingExpectedSections,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];

  if (!top || top.score < 22) {
    return {
      detectedType: 'umum',
      label: DOCUMENT_TYPE_REGISTRY.umum.label,
      confidence: 55,
      matchedSignals: ['Tidak ada pola struktur khusus yang dominan — mode Dokumen Umum'],
      missingExpectedSections: [],
    };
  }

  const confidence = Math.min(99, Math.max(45, Math.round(top.score)));
  const info = DOCUMENT_TYPE_REGISTRY[top.type];

  return {
    detectedType: top.type,
    label: info.label,
    confidence,
    matchedSignals: top.matchedSignals,
    missingExpectedSections: top.missingExpectedSections,
    secondBest:
      second && second.score >= 22
        ? {
            type: second.type,
            label: DOCUMENT_TYPE_REGISTRY[second.type].shortLabel,
            confidence: Math.min(95, Math.round(second.score)),
          }
        : undefined,
  };
}

/**
 * Returns recommended metadata patch when switching or auto-applying a detected document type.
 */
export function getMetadataPatchForDocumentType(
  type: DocumentType
): Partial<ThesisMetadata> {
  const info = DOCUMENT_TYPE_REGISTRY[type];
  return {
    documentType: type,
    documentLabel: info.defaultExport.documentLabel,
    includeCover: info.defaultExport.includeCover,
    includeToc: info.defaultExport.includeToc,
    includeBibliography: info.defaultExport.includeBibliography,
  };
}
