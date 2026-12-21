import type { DocumentLanguage } from '../types/thesis';

/**
 * Lightweight, zero-dependency Language-Aware Indonesian + English Academic Spellchecker
 * using Damerau-Levenshtein edit distance (catches transpositions, omissions,
 * insertions, and substitutions) with conservative precision to avoid false positives.
 *
 * Strictly respects the detected document language ('id' | 'en' | 'mixed') so
 * English documents never receive Indonesian typo suggestions and vice versa.
 */

// Core high-frequency Indonesian academic words (targets for typo detection)
const CORE_ID_WORDS = [
  // Indonesian academic & formal writing core
  'adalah', 'akibat', 'aktivitas', 'akurasi', 'algoritma', 'analisis', 'antara',
  'aplikasi', 'arsitektur', 'artikel', 'aspek', 'bahwa', 'bagaimana', 'bagian',
  'banyak', 'beberapa', 'berbagai', 'berdasarkan', 'berhasil', 'berikut', 'berkembang',
  'berpengaruh', 'bersifat', 'bertujuan', 'bidang', 'catatan', 'contoh', 'daftar',
  'dalam', 'dampak', 'dapat', 'dasar', 'data', 'dengan', 'desain', 'deteksi',
  'diagram', 'dibandingkan', 'dibangun', 'dibutuhkan', 'didapatkan', 'digunakan',
  'dihasilkan', 'diimplementasikan', 'dijelaskan', 'dikembangkan', 'diketahui',
  'dikumpulkan', 'dilakukan', 'dimanfaatkan', 'diperoleh', 'dirancang', 'disajikan',
  'disimpulkan', 'ditemukan', 'ditunjukkan', 'diuji', 'dokumen', 'efektif',
  'efektivitas', 'efisiensi', 'eksperimen', 'evaluasi', 'faktor', 'fenomena',
  'fitur', 'fokus', 'format', 'fungsi', 'gambar', 'global', 'halaman', 'hanya',
  'harus', 'hasil', 'hipotesis', 'hubungan', 'identifikasi', 'ilmiah', 'implementasi',
  'indikator', 'indonesia', 'informasi', 'inovasi', 'instrumen', 'integrasi',
  'interaksi', 'internet', 'jaringan', 'jawaban', 'jenis', 'jumlah', 'jurnal',
  'kajian', 'kalimat', 'kapasitas', 'karakter', 'karakteristik', 'karena', 'karya',
  'kasus', 'kategori', 'keamanan', 'kebutuhan', 'kecepatan', 'kegiatan', 'kelompok',
  'kemampuan', 'kemudian', 'kendala', 'keputusan', 'kerangka', 'kesalahan',
  'kesimpulan', 'ketepatan', 'ketika', 'kinerja', 'klasifikasi', 'kombinasi',
  'kompleks', 'komponen', 'komunikasi', 'komputasi', 'komputer', 'kondisi', 'konsep',
  'konsistensi', 'konteks', 'kontribusi', 'kontrol', 'korelasi', 'kriteria',
  'kualitas', 'kualitatif', 'kuantitatif', 'kuesioner', 'kurang', 'langkah',
  'laporan', 'latar', 'latensi', 'layanan', 'lebih', 'lembaga', 'lingkungan',
  'literatur', 'lokasi', 'mahasiswa', 'makalah', 'maksimal', 'manajemen', 'manfaat',
  'manusia', 'masalah', 'masyarakat', 'materi', 'matriks', 'mekanisme', 'melakukan',
  'melalui', 'memahami', 'memanfaatkan', 'membandingkan', 'membangun', 'memberikan',
  'membuat', 'membutuhkan', 'memiliki', 'memilih', 'memungkinkan', 'memperbaiki',
  'memperoleh', 'mencakup', 'mencapai', 'mencari', 'mendapatkan', 'mendukung',
  'menemukan', 'menentukan', 'menerapkan', 'menganalisis', 'mengembangkan',
  'menggunakan', 'menghasilkan', 'mengukur', 'menilai', 'meningkatkan', 'menjadi',
  'menjelaskan', 'menunjukkan', 'menurut', 'menurunkan', 'menyajikan', 'menyebabkan',
  'menyelesaikan', 'menyimpulkan', 'merancang', 'merupakan', 'metode', 'metodologi',
  'metrik', 'minimal', 'model', 'modul', 'monitoring', 'namun', 'naskah', 'nilai',
  'objek', 'objektif', 'observasi', 'operasional', 'optimal', 'optimasi', 'organisasi',
  'otomatis', 'paragraf', 'parameter', 'pelaksanaan', 'pelatihan', 'pembahasan',
  'pembelajaran', 'pembangunan', 'pembuatan', 'pemeriksaan', 'pemrosesan', 'penelitian',
  'peneliti', 'penerapan', 'pengaruh', 'pengembangan', 'penggunaan', 'pengujian',
  'pengukuran', 'pengumpulan', 'peningkatan', 'penting', 'penulis', 'penulisan',
  'penurunan', 'perancangan', 'perangkat', 'perbandingan', 'perbedaan', 'perhitungan',
  'perilaku', 'periode', 'perkembangan', 'perlu', 'permasalahan', 'pernyataan',
  'persamaan', 'persentase', 'pertanyaan', 'perubahan', 'perusahaan', 'pola',
  'populasi', 'potensi', 'praktik', 'prediksi', 'prinsip', 'prioritas', 'probabilitas',
  'produk', 'produksi', 'produktivitas', 'program', 'proposal', 'prosedur', 'proses',
  'prototipe', 'proyek', 'publikasi', 'pustaka', 'rancangan', 'rata-rata', 'referensi',
  'regresi', 'rekomendasi', 'relevan', 'rencana', 'representasi', 'responden', 'risiko',
  'rujukan', 'rumusan', 'sampel', 'sangat', 'saran', 'sasaran', 'sebagai', 'sebagian',
  'sebelum', 'sebelumnya', 'secara', 'sederhana', 'sehingga', 'sejumlah', 'sekarang',
  'sekitar', 'selain', 'selama', 'selanjutnya', 'seluruh', 'semakin', 'sementara',
  'semua', 'sendiri', 'sensor', 'seperti', 'sering', 'serta', 'sesuai', 'setelah',
  'setiap', 'signifikan', 'siklus', 'simulasi', 'sistem', 'sistematis', 'sitasi',
  'situasi', 'skala', 'skema', 'skenario', 'skripsi', 'solusi', 'spesifik', 'standar',
  'standardisasi', 'statistik', 'strategi', 'struktur', 'studi', 'subjek', 'subjektif',
  'sudah', 'sumber', 'syarat', 'tabel', 'tahap', 'tahapan', 'tahun', 'tampilan',
  'tanpa', 'tantangan', 'target', 'teknik', 'teknologi', 'telah', 'temuan', 'tempat',
  'tentang', 'teoretis', 'teori', 'terakhir', 'terbukti', 'terdapat', 'terdiri',
  'terhadap', 'terjadi', 'terkait', 'termasuk', 'tersebut', 'tersedia', 'tertentu',
  'terutama', 'tesis', 'tetapi', 'tidak', 'tinggi', 'tingkat', 'tinjauan', 'topik',
  'total', 'transaksi', 'transformasi', 'tujuan', 'tulisan', 'umum', 'untuk', 'upaya',
  'utama', 'validasi', 'validitas', 'variabel', 'variasi', 'versi', 'waktu', 'wawancara',
  'wilayah',
];

// Common English academic words (targets for English typo detection)
const CORE_EN_WORDS = [
  'abstract', 'academic', 'accuracy', 'algorithm', 'analysis', 'application', 'approach',
  'architecture', 'article', 'available', 'background', 'baseline', 'because', 'behavior',
  'benchmark', 'between', 'citation', 'classification', 'comparison', 'complex', 'component',
  'computation', 'conclusion', 'condition', 'context', 'contribution', 'correlation',
  'database', 'dataset', 'decision', 'demonstrate', 'dependent', 'description', 'design',
  'detection', 'development', 'different', 'discussion', 'document', 'effective',
  'efficiency', 'empirical', 'environment', 'evaluation', 'evidence', 'example',
  'experiment', 'experimental', 'feature', 'figure', 'finding', 'framework', 'function',
  'future', 'general', 'however', 'hypothesis', 'identify', 'impact', 'implementation',
  'important', 'improve', 'improvement', 'include', 'increase', 'independent', 'inference',
  'information', 'input', 'integration', 'intelligence', 'interface', 'introduction',
  'journal', 'knowledge', 'language', 'latency', 'learning', 'literature', 'machine',
  'management', 'measurement', 'mechanism', 'memory', 'method', 'methodology', 'metric',
  'model', 'module', 'network', 'neural', 'objective', 'observation', 'optimization',
  'output', 'overall', 'parameter', 'pattern', 'performance', 'pipeline', 'platform',
  'possible', 'potential', 'practice', 'precision', 'prediction', 'previous', 'primary',
  'problem', 'procedure', 'process', 'processing', 'production', 'proposed', 'protocol',
  'provide', 'publication', 'quality', 'quantitative', 'question', 'receive', 'reference',
  'regression', 'related', 'relationship', 'reliability', 'replace', 'report', 'require',
  'research', 'resource', 'response', 'result', 'review', 'sample', 'scenario', 'science',
  'section', 'security', 'selection', 'semantic', 'separate', 'sequence', 'server',
  'service', 'several', 'significant', 'similar', 'similarity', 'simulation', 'software',
  'solution', 'source', 'specific', 'standard', 'statistical', 'strategy', 'structure',
  'study', 'summary', 'support', 'survey', 'system', 'table', 'target', 'technique',
  'technology', 'template', 'testing', 'theory', 'therefore', 'thesis', 'threshold',
  'through', 'training', 'transfer', 'transform', 'understanding', 'update', 'usage',
  'validation', 'value', 'variable', 'variance', 'verification', 'version', 'without',
];

// Explicit common high-confidence Indonesian typo dictionary
const EXPLICIT_TYPOS_ID: Record<string, string> = {
  penelitan: 'penelitian',
  penelitain: 'penelitian',
  penilitian: 'penelitian',
  menganlisis: 'menganalisis',
  menganalisa: 'menganalisis',
  dikembnagkan: 'dikembangkan',
  mengembnagkan: 'mengembangkan',
  mengunakan: 'menggunakan',
  pengunaan: 'penggunaan',
  pemeriksaaan: 'pemeriksaan',
  sebagia: 'sebagai',
  sebgaai: 'sebagai',
  berdasrkan: 'berdasarkan',
  berdasakan: 'berdasarkan',
  kesimpualn: 'kesimpulan',
  implementai: 'implementasi',
  impelementasi: 'implementasi',
  perancagan: 'perancangan',
  evaluai: 'evaluasi',
  komputsi: 'komputasi',
  algortima: 'algoritma',
  algoritam: 'algoritma',
  arsitekur: 'arsitektur',
  performansi: 'performa',
  signfikan: 'signifikan',
  singifikan: 'signifikan',
  dokumne: 'dokumen',
  dokumeen: 'dokumen',
  pembaahasan: 'pembahasan',
  metodolgi: 'metodologi',
  kuesionre: 'kuesioner',
  validai: 'validasi',
};

// Explicit common high-confidence English typo dictionary
const EXPLICIT_TYPOS_EN: Record<string, string> = {
  teh: 'the',
  recieve: 'receive',
  seperate: 'separate',
  occured: 'occurred',
  occurence: 'occurrence',
  definately: 'definitely',
  enviroment: 'environment',
  goverment: 'government',
  langauge: 'language',
  algorithim: 'algorithm',
  experiement: 'experiment',
  performace: 'performance',
  analisys: 'analysis',
  refernce: 'reference',
  citaiton: 'citation',
  accomodate: 'accommodate',
  acheive: 'achieve',
  arguement: 'argument',
  becuase: 'because',
  beleive: 'believe',
  calender: 'calendar',
  commitee: 'committee',
  comparision: 'comparison',
  concensus: 'consensus',
  developement: 'development',
  diffrent: 'different',
  dissapear: 'disappear',
  effeciency: 'efficiency',
  existance: 'existence',
  explaination: 'explanation',
  grammer: 'grammar',
  independant: 'independent',
  knowlege: 'knowledge',
  maintainance: 'maintenance',
  managment: 'management',
  methdology: 'methodology',
  neccessary: 'necessary',
  paramter: 'parameter',
  persistant: 'persistent',
  posible: 'possible',
  recommand: 'recommend',
  relavent: 'relevant',
  resutls: 'results',
  signficant: 'significant',
  similiar: 'similar',
  statisical: 'statistical',
  succesful: 'successful',
  tecnique: 'technique',
  thier: 'their',
  untill: 'until',
  varible: 'variable',
};

const CORE_ID_SET = new Set(CORE_ID_WORDS);
const CORE_EN_SET = new Set(CORE_EN_WORDS);
const CORE_ALL_SET = new Set([...CORE_ID_WORDS, ...CORE_EN_WORDS]);

function buildLenMap(words: string[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const w of words) {
    const list = map.get(w.length) ?? [];
    list.push(w);
    map.set(w.length, list);
  }
  return map;
}

const CORE_ID_BY_LEN = buildLenMap(CORE_ID_WORDS);
const CORE_EN_BY_LEN = buildLenMap(CORE_EN_WORDS);
const CORE_ALL_BY_LEN = buildLenMap([...CORE_ID_WORDS, ...CORE_EN_WORDS]);

// Common valid Indonesian/English words that are 1 edit away from core words (prevent false positives!)
const SAFE_NEIGHBORS = new Set([
  'adalah', 'adanya', 'agar', 'akan', 'akhir', 'aktif', 'alami', 'alasan', 'alat', 'alur',
  'ambil', 'angka', 'antar', 'arah', 'area', 'asal', 'asing', 'atas', 'atau', 'awal',
  'baca', 'badan', 'bagi', 'bahan', 'bahasa', 'baik', 'baku', 'balik', 'banding', 'bangun',
  'bantu', 'barat', 'baris', 'baru', 'batas', 'bawah', 'bebas', 'beban', 'beda', 'belajar',
  'belum', 'benar', 'bentuk', 'berat', 'berdiri', 'berita', 'besar', 'biasa', 'biaya', 'bisa',
  'blok', 'boleh', 'buah', 'buat', 'bukan', 'bukti', 'buku', 'bulan', 'butuh', 'cara',
  'cari', 'cepat', 'cetak', 'ciri', 'coba', 'cocok', 'cukup', 'cuma', 'daerah', 'dalam',
  'dana', 'dari', 'datang', 'daya', 'dekat', 'demi', 'depan', 'derajat', 'detail', 'dewan',
  'dialog', 'diam', 'dibuat', 'diberi', 'dicatat', 'dicari', 'dilihat', 'dimana', 'dinas',
  'dipakai', 'dirasa', 'diri', 'disini', 'ditulis', 'dosen', 'dunia', 'durasi', 'edisi',
  'efek', 'ekonomi', 'elemen', 'empat', 'energi', 'enam', 'entitas', 'era', 'erat', 'etika',
  'fakta', 'fase', 'file', 'fisik', 'form', 'forum', 'foto', 'frasa', 'gagal', 'gagasan',
  'ganda', 'ganti', 'garis', 'gaya', 'gejala', 'gerak', 'grafik', 'grup', 'guna', 'guru',
  'habis', 'hadir', 'hak', 'hal', 'hampir', 'harga', 'hari', 'harian', 'harta', 'hati',
  'hemat', 'hendak', 'henti', 'hidup', 'hilang', 'hingga', 'hitung', 'hukum', 'huruf',
  'ideal', 'ide', 'iklim', 'ikut', 'ilmu', 'imbuhan', 'indeks', 'induk', 'ingat', 'ingin',
  'inti', 'isi', 'istilah', 'izin', 'jadi', 'jadwal', 'jaga', 'jalan', 'jam', 'jangka',
  'jarak', 'jarang', 'jasmani', 'jauh', 'jawab', 'jelas', 'jendela', 'jika', 'jiwa', 'judul',
  'juga', 'juta', 'kabar', 'kadar', 'kaidah', 'kaki', 'kala', 'kalah', 'kali', 'kamar',
  'kami', 'kampus', 'kamu', 'kanan', 'kantor', 'kapan', 'karier', 'kartu', 'kata', 'kaum',
  'kawan', 'kawasan', 'kaya', 'kayu', 'kecil', 'kedua', 'kelas', 'keluar', 'kembali',
  'kena', 'kenal', 'kepada', 'kepala', 'kerap', 'keras', 'kerja', 'kertas', 'kesan', 'ketat',
  'ketiga', 'ketua', 'khas', 'khusus', 'kini', 'kiri', 'kirim', 'kisah', 'kita', 'klaim',
  'klien', 'kode', 'kolom', 'koma', 'komite', 'konflik', 'konkret', 'kontak', 'kontrak',
  'korban', 'kosong', 'kota', 'kotak', 'kredit', 'kritis', 'kuat', 'kunci', 'kuning',
  'kunjungan', 'kursi', 'kutip', 'kutipan', 'laba', 'label', 'lagi', 'lagu', 'lahan', 'lahir',
  'lain', 'lainnya', 'laju', 'laku', 'lalu', 'lama', 'laman', 'lambat', 'lampir', 'lampiran',
  'lancar', 'landasan', 'langit', 'langsung', 'lanjut', 'lantai', 'lapang', 'lapangan',
  'lapis', 'lapisan', 'larang', 'lari', 'las', 'latih', 'laut', 'lawan', 'layak', 'layar',
  'lazim', 'lebar', 'lelah', 'lemah', 'lembar', 'lengkap', 'lepas', 'letak', 'lewat', 'lihat',
  'lima', 'limbah', 'lingkup', 'lintas', 'lipat', 'lisan', 'listrik', 'logam', 'logika',
  'logis', 'lokal', 'lompat', 'lonjak', 'lorong', 'luas', 'luar', 'lubang', 'lugas', 'lulus',
  'lupa', 'lurus', 'macam', 'mahal', 'main', 'maju', 'maka', 'makan', 'makin', 'makna',
  'malah', 'malam', 'malas', 'mampu', 'mana', 'mandiri', 'maret', 'margin', 'mari', 'masa',
  'masak', 'masih', 'masing', 'masuk', 'mata', 'matang', 'mati', 'mau', 'maupun', 'media',
  'medis', 'meja', 'meliputi', 'meluas', 'memang', 'memuat', 'menang', 'menarik', 'mencatat',
  'mendaftar', 'mendalam', 'mendengar', 'mendorong', 'mengacu', 'mengajak', 'mengajar',
  'mengakui', 'mengalami', 'mengambil', 'mengamati', 'mengatur', 'mengenal', 'mengenai',
  'mengerjakan', 'mengetahui', 'mengikuti', 'mengisi', 'mengirim', 'mengubah', 'menguji',
  'mengumpulkan', 'mengurangi', 'menikmati', 'meninggal', 'meninjau', 'menjaga', 'menjawab',
  'menolak', 'menulis', 'menunggu', 'menutup', 'menyangkut', 'menyatakan', 'menyimpan',
  'merah', 'merasa', 'mereka', 'merujuk', 'mesin', 'meski', 'meskipun', 'meter', 'mewakili',
  'milik', 'mimpi', 'minat', 'minggu', 'minta', 'minum', 'mirip', 'misi', 'mitra', 'modal',
  'mode', 'modern', 'mohon', 'momen', 'muda', 'mudah', 'mungkin', 'mulai', 'muncul', 'murah',
  'murid', 'murni', 'musim', 'mutlak', 'mutu', 'nada', 'naik', 'nama', 'nanti', 'narasi',
  'nasib', 'nasihat', 'nasional', 'natural', 'negara', 'negeri', 'nenek', 'netral', 'niat',
  'nikah', 'nisbah', 'nol', 'nomor', 'norma', 'normal', 'nota', 'notulen', 'november',
  'nyaman', 'nyata', 'obat', 'obyek', 'oktober', 'olah', 'oleh', 'online', 'operasi', 'opini',
  'orang', 'orde', 'otak', 'otonomi', 'padat', 'padahal', 'pada', 'pagi', 'paham', 'pajak',
  'pakai', 'pakar', 'paket', 'paksa', 'paling', 'palsu', 'panas', 'pandang', 'panduan',
  'panel', 'pangkat', 'panjang', 'pantai', 'pantas', 'papan', 'papar', 'paparan', 'para',
  'parah', 'paras', 'parlemen', 'partai', 'pasang', 'pasar', 'pasca', 'pasien', 'pasif',
  'pasti', 'pasukan', 'patah', 'paten', 'patuh', 'patut', 'pecah', 'pedoman', 'peduli',
  'pegang', 'pegawai', 'pekan', 'pekerja', 'pelajar', 'pelaku', 'peluang', 'pemakai',
  'pembuat', 'pemilik', 'pemimpin', 'pemuda', 'pena', 'pendapat', 'pendek', 'pendekatan',
  'pendidikan', 'penduduk', 'pendukung', 'penerbit', 'penerima', 'pengajar', 'pengalaman',
  'pengamat', 'pengantar', 'pengaturan', 'pengawas', 'pengetahuan', 'pengguna', 'penghasil',
  'pengirim', 'pengolah', 'penilaian', 'penjaga', 'penjelasan', 'penjual', 'penuh',
  'penyajian', 'penyebab', 'penyedia', 'penyesuaian', 'penyusunan', 'peran', 'perang',
  'peraturan', 'percaya', 'percobaan', 'perhatian', 'perintah', 'peristiwa', 'perjalanan',
  'perjanjian', 'perkara', 'perkiraan', 'perlakuan', 'perlengkapan', 'perluasan', 'permintaan',
  'permukaan', 'pernah', 'pers', 'persiapan', 'persoalan', 'perspektif', 'pertama',
  'pertemuan', 'pertimbangan', 'pertumbuhan', 'perwujudan', 'pesan', 'pesat', 'peserta',
  'peta', 'petani', 'petugas', 'petunjuk', 'pihak', 'pikir', 'pikiran', 'pilih', 'pilihan',
  'pimpinan', 'pindah', 'pinggir', 'pintu', 'pisah', 'pita', 'pokok', 'polisi', 'politik',
  'pompa', 'pondok', 'populer', 'porsi', 'portal', 'posisi', 'positif', 'pos', 'prasyarat',
  'prestasi', 'pribadi', 'pria', 'primer', 'privat', 'profesi', 'profil', 'profesor',
  'progres', 'promosi', 'proporsi', 'prospek', 'provinsi', 'publik', 'pujian', 'pukul',
  'pula', 'pulang', 'pulau', 'pulih', 'puluh', 'puncak', 'punya', 'pusat', 'pusing', 'putar',
  'putih', 'putra', 'putri', 'putus', 'putusan', 'ragam', 'ragu', 'rahasia', 'raih', 'raja',
  'rajin', 'rakyat', 'ramah', 'ramai', 'rambu', 'rangkai', 'rangkaian', 'rangka', 'rangkuman',
  'ranah', 'rancang', 'rantai', 'rapat', 'rapi', 'rasa', 'rasio', 'rasional', 'rata', 'ratus',
  'rawan', 'rawat', 'raya', 'reaksi', 'real', 'realisasi', 'realitas', 'rekan', 'rekam',
  'rekaman', 'rekayasa', 'rekening', 'relasi', 'relatif', 'remaja', 'rendah', 'rentan',
  'rentang', 'reputasi', 'resmi', 'respon', 'respons', 'retoris', 'revisi', 'riwayat',
  'ribu', 'ringan', 'ringkas', 'ringkasan', 'rinci', 'rincian', 'rintangan', 'risalah',
  'riset', 'ritme', 'roda', 'rohani', 'rokok', 'romantis', 'ruang', 'ruangan', 'rubah',
  'rugi', 'rumah', 'rumit', 'rumus', 'rupa', 'rupiah', 'rusak', 'rutin', 'saat', 'sabar',
  'sabtu', 'sadar', 'sains', 'saja', 'saji', 'sakit', 'saksi', 'sakti', 'saku', 'salah',
  'salam', 'salin', 'salinan', 'saling', 'saluran', 'sama', 'sambil', 'sambung', 'sambut',
  'sampai', 'samping', 'sana', 'sandang', 'sandi', 'sanggup', 'sangka', 'sanksi', 'santai',
  'sapa', 'sarana', 'sarjana', 'saring', 'saringan', 'satu', 'satuan', 'saudara', 'sawah',
  'saya', 'sayang', 'sayap', 'sebab', 'sebalik', 'sebaliknya', 'sebar', 'sebaran', 'sebentar',
  'seberang', 'sebut', 'sebutan', 'sedang', 'sedangkan', 'sediakan', 'sedih', 'sedikit',
  'segala', 'segan', 'segar', 'segera', 'segi', 'segmen', 'sehat', 'seimbang', 'seiring',
  'sejak', 'sejalan', 'sejarah', 'sejati', 'sejuk', 'sekadar', 'sekali', 'sekaligus',
  'sekalipun', 'sekian', 'sekilas', 'sekolah', 'sekretaris', 'sektor', 'sekunder', 'selaku',
  'selalu', 'selamat', 'selang', 'selaras', 'selasa', 'selatan', 'seleksi', 'selesai',
  'selidik', 'selisih', 'seluk', 'semangat', 'semata', 'sembilan', 'sembuh', 'semoga',
  'sempat', 'sempit', 'sempurna', 'senang', 'senantiasa', 'sendi', 'sengaja', 'seni',
  'senior', 'senjata', 'sentral', 'sentuh', 'sepakat', 'sepanjang', 'separuh', 'sepatu',
  'sepeda', 'sepenuh', 'sepenuhnya', 'sepi', 'september', 'seragam', 'serah', 'serang',
  'serangan', 'serasi', 'serba', 'serentak', 'seri', 'serial', 'serikat', 'serius',
  'serupa', 'sesaat', 'sesama', 'sesat', 'sesi', 'sesuatu', 'setara', 'setia', 'setidaknya',
  'setuju', 'sewa', 'siang', 'siap', 'siapa', 'siaran', 'sibuk', 'sidang', 'sifat', 'sikap',
  'siksa', 'silakan', 'silang', 'simak', 'simbol', 'simpan', 'simpang', 'simpati', 'simple',
  'simpulan', 'sinar', 'sindir', 'sinergi', 'singgah', 'singkat', 'singkatan', 'sini',
  'sinkron', 'sinonim', 'sinyal', 'sisa', 'sisi', 'siswa', 'situs', 'sketsa', 'skor',
  'slogan', 'soal', 'sobat', 'sobek', 'sofware', 'sokong', 'solid', 'sopan', 'sopir',
  'sore', 'sorot', 'sorotan', 'sosial', 'sosok', 'spasi', 'spektrum', 'sponsor', 'spontan',
  'stabil', 'stabilitas', 'staf', 'stasiun', 'statis', 'status', 'stres', 'suami', 'suara',
  'suasana', 'suatu', 'subbab', 'subur', 'suci', 'sudut', 'suhu', 'suka', 'sukarela',
  'sukses', 'suku', 'sulit', 'sumbangan', 'sumpah', 'sumur', 'sungai', 'sungguh', 'sunting',
  'supaya', 'super', 'suplai', 'surat', 'survei', 'surut', 'susah', 'susul', 'susun',
  'susunan', 'susut', 'swasta', 'taat', 'tabah', 'tabrak', 'tabung', 'tabungan', 'tadi',
  'tagih', 'tagihan', 'tahan', 'tahu', 'tajam', 'tak', 'takar', 'takaran', 'takdir', 'takut',
  'tali', 'taman', 'tamat', 'tambah', 'tambahan', 'tambal', 'tambang', 'tampak', 'tampil',
  'tampung', 'tanah', 'tanam', 'tanaman', 'tanda', 'tanding', 'tangan', 'tangga', 'tanggal',
  'tanggap', 'tanggapan', 'tangguh', 'tanggung', 'tangis', 'tangkap', 'tanya', 'tapi',
  'taraf', 'tarif', 'tarik', 'taruh', 'tas', 'tata', 'tatap', 'tautan', 'tawar', 'tawaran',
  'tayang', 'tebal', 'tebang', 'tebar', 'tebing', 'tebus', 'teduh', 'tegak', 'tegang',
  'tegas', 'teguh', 'tekan', 'tekanan', 'tekad', 'teknis', 'teks', 'tekun', 'telaah',
  'teladan', 'telah', 'teliti', 'telur', 'tema', 'teman', 'tembak', 'tembus', 'tempo',
  'temu', 'tenaga', 'tenang', 'tenda', 'tengah', 'tenggara', 'tenggelam', 'tentara',
  'tentu', 'tepat', 'tepi', 'terang', 'terapkan', 'terampil', 'terbang', 'terbit', 'terima',
  'terjangkau', 'terjemah', 'terjemahan', 'terjun', 'terkenal', 'terlalu', 'terlampir',
  'terlebih', 'terlibat', 'terlihat', 'termasuk', 'termurah', 'ternak', 'ternyata', 'terobos',
  'terpadu', 'terpakai', 'terpaksa', 'terpasang', 'terpercaya', 'terpilih', 'terpisah',
  'terpuji', 'terpusat', 'tersaji', 'tersimpan', 'terstruktur', 'tertarik', 'tertera',
  'tertib', 'tertulis', 'tertutup', 'terukur', 'terus', 'terwujud', 'tes', 'tetap', 'tewas',
  'tiada', 'tiang', 'tiap', 'tiba', 'tiga', 'tiket', 'tikus', 'tim', 'timbang', 'timbul',
  'timpa', 'timur', 'tindak', 'tindakan', 'tinggal', 'tinggalkan', 'tinjau', 'tipis',
  'tirai', 'tiru', 'titik', 'titip', 'tiup', 'toko', 'tokoh', 'tolak', 'toleransi', 'tolong',
  'tombol', 'tonggak', 'tonton', 'topang', 'torpedo', 'tragedi', 'trampil', 'transfer',
  'transisi', 'transparan', 'transportasi', 'tren', 'triwulan', 'trotoar', 'tua', 'tuan',
  'tuang', 'tubuh', 'tuduh', 'tugas', 'tuhan', 'tujuh', 'tukang', 'tukar', 'tulang', 'tulen',
  'tulis', 'tulus', 'tumbuh', 'tumpah', 'tumpuk', 'tumpuan', 'tunai', 'tunas', 'tunda',
  'tunduk', 'tunggal', 'tunggu', 'tunjuk', 'tuntas', 'tuntut', 'tuntutan', 'turun', 'turunan',
  'turut', 'tusuk', 'tutup', 'tutur', 'uang', 'ubah', 'ucap', 'ucapan', 'udara', 'uji',
  'ujian', 'ujung', 'ukur', 'ukuran', 'ulang', 'ulasan', 'ulur', 'umat', 'umpan', 'umumnya',
  'umur', 'undang', 'undangan', 'unduh', 'undur', 'unggah', 'unggul', 'unggulan', 'ungkap',
  'ungkapan', 'ungu', 'unik', 'unit', 'universitas', 'unsur', 'untaian', 'untung', 'upacara',
  'upah', 'urai', 'uraian', 'urat', 'urban', 'urgen', 'urgensi', 'urus', 'urusan', 'urut',
  'urutan', 'usaha', 'usai', 'usia', 'usul', 'usulan', 'utang', 'utara', 'utuh', 'utus',
  'utusan', 'valid', 'varian', 'vektor', 'vendor', 'verbal', 'vertikal', 'video', 'viral',
  'virtual', 'virus', 'visi', 'visual', 'vital', 'vokal', 'volume', 'wabah', 'wacana',
  'wadah', 'wafat', 'wahana', 'wajah', 'wajar', 'wajib', 'wakil', 'walau', 'walaupun',
  'wali', 'wanita', 'warga', 'warna', 'warta', 'warung', 'waspada', 'watak', 'wawasan',
  'web', 'wewenang', 'wibawa', 'wisata', 'wujud', 'yakin', 'yakni', 'yang', 'yatim',
  'yayasan', 'zaman', 'zat', 'zona',
  // Common English words that could sit 1 edit from core words
  'about', 'above', 'access', 'across', 'action', 'active', 'actual', 'added', 'after',
  'again', 'agent', 'agree', 'allow', 'almost', 'alone', 'along', 'already', 'also',
  'always', 'among', 'amount', 'angle', 'annual', 'another', 'answer', 'apply', 'areas',
  'argue', 'arise', 'around', 'array', 'aside', 'asked', 'asset', 'assign', 'assist',
  'assume', 'attach', 'attack', 'attempt', 'author', 'avoid', 'aware', 'based', 'basic',
  'basis', 'batch', 'become', 'before', 'begin', 'behind', 'being', 'below', 'better',
  'beyond', 'binary', 'block', 'board', 'books', 'bound', 'branch', 'break', 'brief',
  'bring', 'broad', 'build', 'built', 'button', 'cache', 'called', 'cannot', 'carry',
  'cases', 'catch', 'cause', 'center', 'chain', 'change', 'charge', 'chart', 'check',
  'choice', 'choose', 'chosen', 'chunk', 'claim', 'class', 'clean', 'clear', 'click',
  'client', 'close', 'cloud', 'cluster', 'coding', 'column', 'comes', 'common', 'compare',
  'config', 'confirm', 'connect', 'control', 'copies', 'copied', 'corner', 'correct',
  'costs', 'could', 'count', 'course', 'cover', 'create', 'credit', 'crisis', 'cross',
  'current', 'custom', 'cycle', 'daily', 'damage', 'danger', 'dated', 'dates', 'debug',
  'decide', 'deeply', 'default', 'define', 'degree', 'delay', 'delete', 'deliver', 'demand',
  'dense', 'depth', 'derive', 'detail', 'device', 'dialog', 'differ', 'digest', 'direct',
  'dirty', 'display', 'divide', 'doctor', 'domain', 'double', 'draft', 'drawn', 'drive',
  'driver', 'drops', 'during', 'easier', 'easily', 'edited', 'editor', 'effect', 'effort',
  'either', 'element', 'enable', 'encode', 'ended', 'energy', 'engine', 'enough', 'ensure',
  'enter', 'entire', 'entity', 'entry', 'equal', 'error', 'escape', 'essay', 'event',
  'every', 'exact', 'exceed', 'except', 'excess', 'exist', 'expand', 'expect', 'expert',
  'export', 'expose', 'extend', 'extra', 'factor', 'failed', 'fails', 'fairly', 'false',
  'family', 'faster', 'fault', 'fewer', 'field', 'files', 'filled', 'filter', 'final',
  'finds', 'finish', 'first', 'fixed', 'fixes', 'flags', 'flows', 'focus', 'folder',
  'follow', 'force', 'forget', 'formal', 'format', 'formed', 'former', 'forms', 'found',
  'frame', 'fresh', 'front', 'fully', 'funds', 'gains', 'gather', 'given', 'gives',
  'glass', 'global', 'goals', 'going', 'grade', 'graph', 'great', 'green', 'ground',
  'group', 'grown', 'growth', 'guard', 'guess', 'guide', 'handle', 'happen', 'harder',
  'header', 'health', 'heavy', 'height', 'helps', 'hence', 'hidden', 'higher', 'highly',
  'holds', 'human', 'ideal', 'ideas', 'ignore', 'image', 'images', 'import', 'index',
  'inform', 'inner', 'inputs', 'insert', 'inside', 'insist', 'install', 'intent', 'invest',
  'invite', 'issue', 'issues', 'items', 'itself', 'joined', 'judge', 'keeps', 'kernel',
  'keyed', 'known', 'knows', 'label', 'labels', 'large', 'larger', 'lasts', 'later',
  'latest', 'launch', 'layer', 'layers', 'leads', 'learn', 'least', 'leave', 'legal',
  'length', 'lesson', 'letter', 'level', 'levels', 'light', 'likely', 'limit', 'limits',
  'linear', 'lined', 'lines', 'linked', 'links', 'listed', 'listen', 'lists', 'little',
  'lived', 'lives', 'loaded', 'loads', 'local', 'locate', 'locked', 'logic', 'longer',
  'looks', 'loose', 'losses', 'lower', 'mainly', 'major', 'maker', 'makes', 'making',
  'manage', 'manner', 'manual', 'mapped', 'margin', 'marked', 'market', 'marks', 'master',
  'match', 'matrix', 'matter', 'mature', 'maybe', 'means', 'meant', 'media', 'medium',
  'meets', 'member', 'mental', 'mention', 'merge', 'merged', 'merit', 'message', 'metal',
  'meter', 'middle', 'might', 'minor', 'minus', 'minute', 'mirror', 'missed', 'mixed',
  'mobile', 'modal', 'models', 'modern', 'modes', 'modify', 'moment', 'money', 'month',
  'moral', 'mostly', 'mother', 'motion', 'mount', 'moved', 'moves', 'moving', 'multi',
  'mutual', 'named', 'names', 'narrow', 'nation', 'native', 'nature', 'nearby', 'nearly',
  'needed', 'needs', 'nested', 'never', 'newer', 'newly', 'night', 'nodes', 'noise',
  'normal', 'north', 'noted', 'notes', 'notice', 'notion', 'novel', 'number', 'object',
  'obtain', 'occur', 'offers', 'office', 'offset', 'often', 'older', 'oldest', 'online',
  'opened', 'opens', 'option', 'order', 'orders', 'origin', 'other', 'others', 'ought',
  'outer', 'output', 'owned', 'owner', 'pages', 'paired', 'panel', 'panels', 'paper',
  'papers', 'parent', 'parsed', 'parser', 'parts', 'party', 'passed', 'passes', 'patch',
  'paths', 'pause', 'paying', 'peace', 'peaks', 'people', 'period', 'permit', 'person',
  'phase', 'phone', 'photo', 'phrase', 'picked', 'piece', 'place', 'placed', 'plain',
  'plane', 'planet', 'plans', 'plant', 'plate', 'played', 'player', 'please', 'plugin',
  'plural', 'point', 'points', 'policy', 'polish', 'pooled', 'poorly', 'portal', 'posed',
  'post', 'posts', 'power', 'prefer', 'prefix', 'press', 'pretty', 'price', 'pride',
  'prime', 'print', 'prior', 'prism', 'prize', 'probe', 'proof', 'proper', 'proud',
  'prove', 'proven', 'proxy', 'public', 'pulled', 'pulse', 'purely', 'pushed', 'pushes',
  'puzzle', 'query', 'quest', 'queue', 'quick', 'quiet', 'quite', 'quote', 'quotes',
  'radial', 'radio', 'raise', 'raised', 'random', 'range', 'ranges', 'ranked', 'rapid',
  'rarely', 'rated', 'rates', 'rather', 'rating', 'ratio', 'reach', 'react', 'reader',
  'reads', 'ready', 'really', 'realm', 'reason', 'recall', 'recent', 'record', 'reduce',
  'refer', 'refers', 'refine', 'reform', 'regard', 'regime', 'region', 'reject', 'relate',
  'relax', 'relay', 'relief', 'remain', 'remark', 'remedy', 'remind', 'remote', 'remove',
  'render', 'repair', 'repeat', 'reply', 'resist', 'resort', 'result', 'resume', 'retail',
  'retain', 'retire', 'return', 'reveal', 'revert', 'revise', 'reward', 'rhythm', 'richer',
  'right', 'rights', 'rigid', 'rings', 'risen', 'rises', 'rising', 'risks', 'river',
  'roads', 'robust', 'rocket', 'roles', 'rolled', 'rooms', 'rooted', 'roots', 'rough',
  'round', 'route', 'router', 'routes', 'ruled', 'rules', 'ruling', 'runner', 'rural',
  'safely', 'safer', 'safety', 'sake', 'salary', 'sales', 'saved', 'saves', 'saving',
  'saying', 'scale', 'scaled', 'scales', 'scene', 'schema', 'scheme', 'school', 'scope',
  'score', 'scored', 'scores', 'screen', 'script', 'scroll', 'search', 'season', 'second',
  'secret', 'sector', 'secure', 'seeing', 'seeks', 'seems', 'select', 'seller', 'sender',
  'sends', 'senior', 'sense', 'senses', 'sensor', 'series', 'serve', 'served', 'serves',
  'settle', 'seven', 'severe', 'shadow', 'shake', 'shall', 'shape', 'shaped', 'shapes',
  'share', 'shared', 'shares', 'sharp', 'sheet', 'sheets', 'shelf', 'shell', 'shift',
  'shine', 'ships', 'shock', 'shoot', 'short', 'should', 'shown', 'shows', 'shrink',
  'sided', 'sides', 'sight', 'signal', 'signed', 'signs', 'silent', 'silver', 'simple',
  'simply', 'since', 'single', 'sister', 'sited', 'sites', 'sized', 'sizes', 'sketch',
  'skill', 'skills', 'sleep', 'slice', 'slide', 'slight', 'slope', 'slots', 'slower',
  'slowly', 'small', 'smart', 'smile', 'smooth', 'social', 'socket', 'softer', 'solely',
  'solid', 'solve', 'solved', 'solver', 'sorted', 'sorts', 'sought', 'sound', 'sounds',
  'space', 'spaced', 'spaces', 'spans', 'spare', 'spark', 'speak', 'speed', 'speeds',
  'spell', 'spend', 'spent', 'sphere', 'split', 'spoke', 'spoken', 'sport', 'spots',
  'spread', 'spring', 'square', 'stable', 'stack', 'staff', 'stage', 'stages', 'stake',
  'stamp', 'stand', 'stands', 'starts', 'state', 'stated', 'states', 'static', 'status',
  'stayed', 'stays', 'steady', 'steel', 'steep', 'steps', 'stick', 'still', 'stock',
  'stone', 'stood', 'stops', 'store', 'stored', 'stores', 'storm', 'story', 'strain',
  'strand', 'stream', 'street', 'stress', 'strict', 'stride', 'strike', 'string', 'strip',
  'strive', 'stroke', 'strong', 'struck', 'stuck', 'studio', 'stuff', 'style', 'styled',
  'styles', 'submit', 'subtle', 'sudden', 'suffer', 'sugar', 'suite', 'suited', 'suits',
  'summer', 'summit', 'super', 'supply', 'surely', 'surge', 'switch', 'symbol', 'syntax',
  'tables', 'tackle', 'tactic', 'tagged', 'taken', 'takes', 'taking', 'talent', 'talked',
  'talks', 'taller', 'taught', 'taxes', 'teach', 'teams', 'tears', 'teeth', 'tells',
  'tempo', 'tends', 'terms', 'tested', 'tests', 'texts', 'thank', 'thanks', 'their',
  'theirs', 'theme', 'themes', 'there', 'these', 'thick', 'thing', 'things', 'think',
  'thinks', 'third', 'those', 'though', 'thread', 'threat', 'three', 'threw', 'throw',
  'thrown', 'thumb', 'tight', 'timed', 'timer', 'times', 'timing', 'title', 'titled',
  'titles', 'today', 'toggle', 'token', 'tokens', 'topic', 'topics', 'total', 'totals',
  'touch', 'tough', 'toward', 'tower', 'towns', 'trace', 'traced', 'track', 'tracks',
  'trade', 'trail', 'train', 'trait', 'traits', 'treat', 'trees', 'trend', 'trends',
  'trial', 'trials', 'tribe', 'trick', 'tried', 'tries', 'triple', 'troop', 'truck',
  'truly', 'trunk', 'trust', 'truth', 'trying', 'tubes', 'tuned', 'tunnel', 'tuple',
  'turns', 'twelve', 'twenty', 'twice', 'typed', 'types', 'typing', 'unable', 'under',
  'undone', 'unfair', 'union', 'unique', 'united', 'units', 'unity', 'unless', 'unlike',
  'unlock', 'unpack', 'until', 'unused', 'unwrap', 'upper', 'upset', 'urban', 'urged',
  'urgent', 'usable', 'useful', 'users', 'using', 'usual', 'valid', 'valley', 'valued',
  'values', 'vanish', 'varied', 'varies', 'vector', 'vendor', 'venue', 'verbal', 'verify',
  'versus', 'vessel', 'viable', 'video', 'viewed', 'viewer', 'views', 'vigor', 'vinyl',
  'virtue', 'virus', 'vision', 'visit', 'visual', 'vital', 'vivid', 'vocal', 'voice',
  'voices', 'volume', 'voted', 'voter', 'votes', 'waited', 'waits', 'waken', 'walked',
  'walks', 'walls', 'wanted', 'wants', 'warmer', 'warned', 'warns', 'waste', 'watch',
  'water', 'waters', 'waves', 'weaker', 'wealth', 'weapon', 'wears', 'web', 'weeks',
  'weigh', 'weight', 'weird', 'wheat', 'wheel', 'where', 'which', 'while', 'white',
  'whole', 'wholly', 'whose', 'wider', 'widely', 'widget', 'width', 'wield', 'wives',
  'wills', 'window', 'winds', 'wines', 'wings', 'winner', 'winter', 'wired', 'wires',
  'wisdom', 'wisely', 'wished', 'wishes', 'within', 'wizard', 'woken', 'woman', 'women',
  'wonder', 'woods', 'words', 'worked', 'worker', 'works', 'world', 'worlds', 'worms',
  'worry', 'worse', 'worst', 'worth', 'would', 'wound', 'woven', 'wraps', 'wrath',
  'wreck', 'wrist', 'write', 'writer', 'writes', 'wrong', 'wrote', 'yards', 'years',
  'yield', 'yields', 'young', 'yours', 'youth', 'zeros', 'zones',
]);

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance bounded to maxDist=1.
 * Fast check: returns true if `a` and `b` are exactly 1 insertion, deletion,
 * substitution, or adjacent transposition apart.
 */
function isEditDistanceOne(a: string, b: string): boolean {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (a === b) return false;

  if (la === lb) {
    let diffs = 0;
    let firstDiff = -1;
    for (let i = 0; i < la; i++) {
      if (a[i] !== b[i]) {
        diffs++;
        if (diffs === 1) firstDiff = i;
        else if (diffs === 2) {
          // Adjacent transposition check
          if (i === firstDiff + 1 && a[firstDiff] === b[i] && a[i] === b[firstDiff]) {
            continue;
          }
          return false;
        } else {
          return false;
        }
      }
    }
    return diffs === 1 || diffs === 2;
  }

  // Length differs by 1: single insertion/deletion
  const shorter = la < lb ? a : b;
  const longer = la < lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i++;
      j++;
    } else {
      if (skipped) return false;
      skipped = true;
      j++;
    }
  }
  return true;
}

function hasValidIndonesianAffixRoot(word: string): boolean {
  // Recognize standard affixed Indonesian forms (e.g., ber-, ter-, di-, me-, pe-, -nya, -kan, -an)
  let stem = word;
  if (stem.endsWith('nya') && stem.length > 6) stem = stem.slice(0, -3);
  else if (stem.endsWith('kan') && stem.length > 6) stem = stem.slice(0, -3);
  else if (stem.endsWith('an') && stem.length > 6) stem = stem.slice(0, -2);
  if (CORE_ID_SET.has(stem) || SAFE_NEIGHBORS.has(stem)) return true;

  for (const pre of ['meng', 'meny', 'mem', 'men', 'ber', 'ter', 'per', 'di', 'ke', 'se', 'pe']) {
    if (stem.startsWith(pre) && stem.length - pre.length >= 4) {
      const rest = stem.slice(pre.length);
      if (CORE_ID_SET.has(rest) || SAFE_NEIGHBORS.has(rest)) return true;
    }
  }
  return false;
}

function hasValidEnglishInflectionRoot(word: string): boolean {
  const suffixes = ['ing', 'ed', 'es', 's', 'ly', 'er', 'est', 'ment', 'ness'];
  for (const suf of suffixes) {
    if (word.endsWith(suf) && word.length - suf.length >= 4) {
      const stem = word.slice(0, -suf.length);
      if (
        CORE_EN_SET.has(stem) ||
        CORE_EN_SET.has(`${stem}e`) ||
        SAFE_NEIGHBORS.has(stem) ||
        SAFE_NEIGHBORS.has(`${stem}e`)
      ) {
        return true;
      }
    }
  }
  return false;
}

export interface SpellSuggestion {
  word: string;
  suggestion: string;
}

/**
 * Checks a single word against the offline ID/EN academic lexicon matching `docLang`.
 * Returns a typo correction in the document's language if a high-confidence typo is detected.
 */
export function checkWordSpelling(
  rawWord: string,
  customDictionarySet?: Set<string>,
  docLang: DocumentLanguage = 'mixed'
): SpellSuggestion | null {
  // Ignore short tokens, acronyms (ALL CAPS), capitalized proper nouns (mid-sentence), or words with digits
  if (rawWord.length < 3 || /\d/.test(rawWord)) return null;
  if (rawWord === rawWord.toUpperCase() && rawWord.length >= 2) return null;

  const lower = rawWord.toLowerCase();
  if (customDictionarySet?.has(lower)) return null;

  // 1. Explicit high-confidence typo map filtered by detected document language
  const explicit =
    docLang === 'id'
      ? EXPLICIT_TYPOS_ID[lower]
      : docLang === 'en'
        ? EXPLICIT_TYPOS_EN[lower]
        : EXPLICIT_TYPOS_ID[lower] ?? EXPLICIT_TYPOS_EN[lower];

  if (explicit) {
    const cased =
      rawWord[0] === rawWord[0].toUpperCase()
        ? explicit.charAt(0).toUpperCase() + explicit.slice(1)
        : explicit;
    return { word: rawWord, suggestion: cased };
  }

  // Only run fuzzy 1-edit check on longer lowercase words (>= 6 chars) to keep precision near 100%
  if (lower.length < 6) return null;
  if (rawWord[0] === rawWord[0].toUpperCase()) return null;
  if (CORE_ALL_SET.has(lower) || SAFE_NEIGHBORS.has(lower)) return null;
  if (docLang !== 'en' && hasValidIndonesianAffixRoot(lower)) return null;
  if (docLang !== 'id' && hasValidEnglishInflectionRoot(lower)) return null;

  // Select candidate lexicon strictly matching the detected document language
  const byLen =
    docLang === 'id'
      ? CORE_ID_BY_LEN
      : docLang === 'en'
        ? CORE_EN_BY_LEN
        : CORE_ALL_BY_LEN;

  // Check Damerau-Levenshtein distance 1 against core words of length L-1, L, L+1
  const matches: string[] = [];
  for (const len of [lower.length, lower.length - 1, lower.length + 1]) {
    const bucket = byLen.get(len);
    if (!bucket) continue;
    for (const candidate of bucket) {
      // Same first letter greatly increases confidence & prevents false matches on unrelated words
      if (candidate[0] !== lower[0]) continue;
      if (isEditDistanceOne(lower, candidate)) {
        matches.push(candidate);
        if (matches.length >= 2) break;
      }
    }
    if (matches.length >= 2) break;
  }

  // Only flag when there is a single unambiguous correction
  if (matches.length === 1) {
    return { word: rawWord, suggestion: matches[0] };
  }
  return null;
}
