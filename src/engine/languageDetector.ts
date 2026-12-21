import type { DocumentLanguage } from '../types/thesis';

export interface DocumentLanguageDetection {
  language: DocumentLanguage;
  confidence: number; // 0-100
  idScore: number;
  enScore: number;
}

// High-frequency unambiguous Indonesian function & academic words
const ID_MARKERS = new Set([
  'yang', 'dan', 'dengan', 'untuk', 'dari', 'pada', 'dalam', 'tidak', 'adalah',
  'dapat', 'sebagai', 'bahwa', 'telah', 'oleh', 'secara', 'terhadap', 'karena',
  'sehingga', 'namun', 'tetapi', 'serta', 'hanya', 'sangat', 'masih', 'belum',
  'harus', 'sudah', 'bisa', 'saat', 'ketika', 'setiap', 'semua', 'berbagai',
  'beberapa', 'tersebut', 'atau', 'juga', 'lebih', 'antara', 'melalui', 'akan',
  'merupakan', 'berdasarkan', 'penelitian', 'hasil', 'digunakan', 'dilakukan',
  'menunjukkan', 'menggunakan', 'pembahasan', 'kesimpulan', 'skripsi', 'laporan',
  'bab', 'subbab', 'bagian', 'tujuan', 'metode', 'analisis', 'pengujian', 'sistem',
  'aplikasi', 'pengembangan', 'perancangan', 'masalah', 'solusi', 'terdapat',
  'memiliki', 'menjadi', 'selain', 'kemudian', 'sebelum', 'setelah', 'apabila',
  'jika', 'maka', 'agar', 'supaya', 'tentang', 'menurut', 'melakukan', 'memberikan',
]);

// High-frequency unambiguous English function & academic words
const EN_MARKERS = new Set([
  'the', 'and', 'with', 'for', 'from', 'that', 'this', 'which', 'are', 'was',
  'were', 'have', 'has', 'been', 'will', 'would', 'could', 'should', 'their',
  'there', 'these', 'those', 'between', 'through', 'however', 'therefore',
  'because', 'although', 'while', 'where', 'when', 'what', 'into', 'onto',
  'about', 'above', 'below', 'under', 'over', 'after', 'before', 'during',
  'without', 'within', 'among', 'across', 'toward', 'towards', 'using', 'based',
  'research', 'analysis', 'results', 'method', 'methods', 'methodology', 'study',
  'paper', 'thesis', 'report', 'document', 'system', 'performance', 'evaluation',
  'shows', 'demonstrates', 'indicates', 'suggests', 'provides', 'requires',
  'important', 'significant', 'different', 'various', 'several', 'many', 'most',
  'some', 'such', 'other', 'more', 'than', 'also', 'only', 'very', 'much',
  'not', 'but', 'can', 'may', 'might', 'must', 'does', 'did', 'its', 'our',
  'they', 'them', 'we', 'you', 'your', 'is', 'be', 'to', 'of', 'in', 'on', 'at', 'by', 'as',
]);

/**
 * Automatically detects whether document content is Indonesian ('id'),
 * English ('en'), or bilingual ('mixed'), independent of the app UI language.
 */
export function detectDocumentLanguage(plainText: string): DocumentLanguageDetection {
  const cleaned = plainText
    .replace(/\[@[^\]]+\]/g, ' ')
    .replace(/\[\[(?:ref|embed):[^\]]+\]\]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');

  const tokens = cleaned.toLowerCase().match(/[a-z]{2,}/g) ?? [];
  if (tokens.length === 0) {
    return { language: 'id', confidence: 50, idScore: 0, enScore: 0 };
  }

  let idScore = 0;
  let enScore = 0;

  for (const tok of tokens) {
    if (ID_MARKERS.has(tok)) {
      idScore += 2.2;
      continue;
    }
    if (EN_MARKERS.has(tok)) {
      // Short 2-letter words like 'in', 'on', 'to', 'of', 'is', 'as', 'at', 'by', 'be'
      enScore += tok.length <= 2 ? 1.1 : 2.2;
      continue;
    }

    // Morphological signals for non-stopword content tokens (>= 6 chars)
    if (tok.length >= 6) {
      if (
        /^(meng|meny|mem|men|ber|ter|per|ke|pe)/.test(tok) &&
        /(kan|nya|an)$/.test(tok)
      ) {
        idScore += 1.2;
      } else if (/(nya|kan)$/.test(tok) && !/(tion|sion)$/.test(tok)) {
        idScore += 0.7;
      } else if (/(tion|sion|ment|ness|ingly|edly|able|ible|ous|ful|less|ship)$/.test(tok)) {
        enScore += 1.1;
      } else if (/(ing|ed)$/.test(tok) && !/^(meng|peng)/.test(tok)) {
        enScore += 0.6;
      }
    }
  }

  const total = idScore + enScore;
  if (total < 1.5) {
    return { language: 'id', confidence: 50, idScore: 0, enScore: 0 };
  }

  const idRatio = idScore / total;
  const enRatio = enScore / total;

  // Mixed when both languages have substantial presence
  if (idRatio >= 0.28 && enRatio >= 0.28 && idScore >= 8 && enScore >= 8) {
    const balance = 1 - Math.abs(idRatio - enRatio);
    const confidence = Math.round(65 + balance * 30);
    return {
      language: 'mixed',
      confidence: Math.min(98, confidence),
      idScore: Number(idScore.toFixed(1)),
      enScore: Number(enScore.toFixed(1)),
    };
  }

  if (enRatio > idRatio) {
    const confidence = Math.round(Math.min(99, Math.max(55, enRatio * 100)));
    return {
      language: 'en',
      confidence,
      idScore: Number(idScore.toFixed(1)),
      enScore: Number(enScore.toFixed(1)),
    };
  }

  const confidence = Math.round(Math.min(99, Math.max(55, idRatio * 100)));
  return {
    language: 'id',
    confidence,
    idScore: Number(idScore.toFixed(1)),
    enScore: Number(enScore.toFixed(1)),
  };
}
