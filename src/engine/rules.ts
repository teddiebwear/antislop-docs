import { DiagnosticCategory, DiagnosticSeverity } from '../types/thesis';

export interface PatternRule {
  id: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  title: string;
  message: string;
  pattern: RegExp;
  suggestion?: string;
}

export const AI_SLOP_RULES: PatternRule[] = [
  {
    id: 'slop-id-era-digital',
    category: 'slop',
    severity: 'warning',
    title: 'Klise Pembuka AI (ID)',
    message:
      'Frasa pembuka "di era digital/modern..." terlalu generik dan menjadi penanda kuat tulisan hasil AI. Langsung masuk ke fenomena atau data spesifik.',
    pattern: /\bdi era (digital|modern|globalisasi|informasi) yang (terus|semakin) berkembang\b/gi,
    suggestion: 'Pada sistem operasional saat ini',
  },
  {
    id: 'slop-id-penting-dicatat',
    category: 'slop',
    severity: 'warning',
    title: 'Filler AI ("Sangat penting untuk dicatat")',
    message:
      'Terjemahan literal dari "It is important to note that". Hapus frasa ini dan langsung tulis inti argumennya.',
    pattern: /\b(sangat penting|penting|perlu) untuk (dicatat|diperhatikan|diketahui) bahwa\b/gi,
    suggestion: 'Perlu diperhatikan,',
  },
  {
    id: 'slop-id-keseluruhan-disimpulkan',
    category: 'slop',
    severity: 'warning',
    title: 'Penutup Klise AI (ID)',
    message:
      'Frasa "secara keseluruhan, dapat disimpulkan bahwa" sering muncul di paragraf penutup LLM. Langsung nyatakan temuan utama dengan angka atau bukti.',
    pattern: /\bsecara keseluruhan,?\s*(dapat|bisa) disimpulkan bahwa\b/gi,
    suggestion: 'Berdasarkan hasil pengujian,',
  },
  {
    id: 'slop-id-tidak-hanya-tetapi-juga',
    category: 'slop',
    severity: 'info',
    title: 'Pola Retoris AI ("tidak hanya... tetapi juga")',
    message:
      'Konstruksi "tidak hanya X, tetapi juga Y" sangat sering dipakai secara berlebihan oleh AI. Pertimbangkan kalimat aktif yang lebih langsung.',
    pattern: /\btidak hanya\b[^.!?]{3,80}\btetapi juga\b/gi,
  },
  {
    id: 'slop-id-peran-krusial',
    category: 'slop',
    severity: 'warning',
    title: 'Hiperbola AI ("peran krusial/vital")',
    message:
      'Hindari kata sifat hiperbolis seperti "semakin krusial" atau "memainkan peran krusial". Jelaskan dampak terukurnya secara objektif.',
    pattern: /\b(semakin krusial|memainkan peran (penting|krusial|vital|sentral)|menjadi sangat krusial)\b/gi,
    suggestion: 'berpengaruh langsung',
  },
  {
    id: 'slop-id-lanskap',
    category: 'slop',
    severity: 'warning',
    title: 'Metafora AI ("lanskap / menyelami lebih dalam")',
    message:
      'Metafora seperti "lanskap yang terus berubah" atau "menyelami lebih dalam" tidak lazim dalam karya ilmiah Indonesia.',
    pattern: /\b(lanskap yang terus berubah|menyelami lebih dalam|membuka jalan bagi|menggarisbawahi pentingnya|sinergi yang harmonis|transformasi yang mendalam)\b/gi,
  },
  {
    id: 'slop-en-cliche',
    category: 'slop',
    severity: 'warning',
    title: 'AI-Slop Cliché (EN)',
    message:
      'Frasa bahasa Inggris ini sangat khas output LLM (delve, tapestry, rapidly evolving, worth noting). Ganti dengan bahasa akademik yang konkret.',
    pattern:
      /\b(in today'?s rapidly evolving|it is (worth|important) noting that|delve into|rich tapestry|pivotal role|testament to|foster innovation|leverage the power of|multifaceted nature)\b/gi,
  },
  {
    id: 'slop-rule-of-three',
    category: 'slop',
    severity: 'info',
    title: 'Pola Struktur AI (Rule of Three)',
    message:
      'Pola tiga kata sifat/keterangan berurutan ("X, Y, dan Z") sangat sering muncul dalam teks generatif AI. Pastikan setiap kata benar-benar memiliki makna terukur.',
    pattern: /\b[a-zA-Z]{4,16},\s+[a-zA-Z]{4,16},\s+dan\s+[a-zA-Z]{4,16}\b/gi,
  },
];

export const INDONESIAN_STOPWORDS = new Set([
  'yang', 'untuk', 'dengan', 'dalam', 'pada', 'dari', 'atau', 'oleh', 'akan',
  'dapat', 'tidak', 'adalah', 'sebagai', 'bahwa', 'telah', 'lebih', 'juga',
  'secara', 'terhadap', 'karena', 'sehingga', 'antara', 'melalui', 'namun',
  'tetapi', 'serta', 'hanya', 'sangat', 'masih', 'belum', 'harus', 'sudah',
  'bisa', 'saat', 'ketika', 'setiap', 'semua', 'berbagai', 'beberapa', 'tersebut',
  'penelitian', 'skripsi', 'bab', 'subbab', 'hasil', 'data',
]);

export const ACADEMIC_SYNONYMS: Record<string, string[]> = {
  sistem: ['mekanisme', 'kerangka kerja', 'perangkat', 'arsitektur'],
  metode: ['pendekatan', 'teknik', 'skema', 'prosedur'],
  penggunaan: ['pemanfaatan', 'konsumsi', 'penerapan'],
  menunjukkan: ['mengindikasikan', 'memperlihatkan', 'mengungkapkan'],
  meningkatkan: ['mengoptimalkan', 'memperkuat', 'mendorong kenaikan'],
  menggunakan: ['memanfaatkan', 'menerapkan', 'mengadopsi'],
  penting: ['krusial', 'esensial', 'signifikan', 'fundamental'],
  masalah: ['permasalahan', 'kendala', 'tantangan', 'hambatan'],
  analisis: ['kajian', 'evaluasi', 'telaah', 'pengujian'],
  proses: ['tahapan', 'mekanisme', 'alur kerja', 'prosedur'],
};

export const EYD_LINTER_RULES: PatternRule[] = [
  {
    id: 'eyd-analisa',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "analisis", bukan "analisa".',
    pattern: /\banalisa\b/gi,
    suggestion: 'analisis',
  },
  {
    id: 'eyd-standarisasi',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "standardisasi", bukan "standarisasi".',
    pattern: /\bstandarisasi\b/gi,
    suggestion: 'standardisasi',
  },
  {
    id: 'eyd-praktek',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "praktik", bukan "praktek".',
    pattern: /\bpraktek\b/gi,
    suggestion: 'praktik',
  },
  {
    id: 'eyd-resiko',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "risiko", bukan "resiko".',
    pattern: /\bresiko\b/gi,
    suggestion: 'risiko',
  },
  {
    id: 'eyd-aktifitas',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "aktivitas", bukan "aktifitas".',
    pattern: /\baktifitas\b/gi,
    suggestion: 'aktivitas',
  },
  {
    id: 'eyd-efektifitas',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "efektivitas", bukan "efektifitas".',
    pattern: /\befektifitas\b/gi,
    suggestion: 'efektivitas',
  },
  {
    id: 'eyd-sistim',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "sistem", bukan "sistim".',
    pattern: /\bsistim\b/gi,
    suggestion: 'sistem',
  },
  {
    id: 'eyd-tehnik',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "teknik", bukan "tehnik".',
    pattern: /\btehnik\b/gi,
    suggestion: 'teknik',
  },
  {
    id: 'eyd-obyek',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "objek", bukan "obyek".',
    pattern: /\bobyek\b/gi,
    suggestion: 'objek',
  },
  {
    id: 'eyd-subyek',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "subjek", bukan "subyek".',
    pattern: /\bsubyek\b/gi,
    suggestion: 'subjek',
  },
  {
    id: 'eyd-hipotesa',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "hipotesis", bukan "hipotesa".',
    pattern: /\bhipotesa\b/gi,
    suggestion: 'hipotesis',
  },
  {
    id: 'eyd-merubah',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Kata dasar "ubah" + awalan me- menjadi "mengubah", bukan "merubah".',
    pattern: /\bmerubah\b/gi,
    suggestion: 'mengubah',
  },
  {
    id: 'eyd-sekedar',
    category: 'linter',
    severity: 'warning',
    title: 'Kata Tidak Baku (KBBI)',
    message: 'Bentuk baku menurut KBBI adalah "sekadar", bukan "sekedar".',
    pattern: /\bsekedar\b/gi,
    suggestion: 'sekadar',
  },
  {
    id: 'eyd-di-pasif',
    category: 'linter',
    severity: 'error',
    title: 'Penulisan Imbuhan "di-" Pasif',
    message:
      'Awalan "di-" pada kata kerja pasif harus ditulis serangkai (tanpa spasi), bukan dipisah seperti kata depan.',
    pattern:
      /\bdi\s+(bahas|lakukan|gunakan|temukan|jelaskan|peroleh|uji|analisis|kumpulkan|rancang|implementasikan|evaluasi|bandingkan|tunjukkan|sebutkan|nyatakan)\b/gi,
  },
  {
    id: 'eyd-dimana',
    category: 'linter',
    severity: 'info',
    title: 'Penggunaan "dimana" sebagai konjungsi',
    message:
      'Dalam bahasa Indonesia akademik (EYD V), "dimana/di mana" tidak tepat dipakai sebagai kata penghubung (terjemahan "where"). Gunakan "yang", "tempat", atau pecah kalimat.',
    pattern: /\b(dimana|di mana)\b/gi,
    suggestion: 'yang',
  },
];
