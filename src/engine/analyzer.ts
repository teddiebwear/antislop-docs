import type {
  AnalysisMetrics,
  AnalysisResult,
  CustomStyleRule,
  DiagnosticItem,
  DocumentType,
  FigureItem,
  ReferenceItem,
  UiLanguage,
} from '../types/thesis';
import {
  ACADEMIC_SYNONYMS,
  AI_SLOP_RULES,
  ENGLISH_ACADEMIC_SYNONYMS,
  ENGLISH_FORMAL_TONE_RULES,
  ENGLISH_LINTER_RULES,
  ENGLISH_STOPWORDS,
  EYD_LINTER_RULES,
  FORMAL_TONE_RULES,
  INDONESIAN_STOPWORDS,
} from './rules';
import { DOCUMENT_TYPE_REGISTRY } from './detector';
import { detectDocumentLanguage } from './languageDetector';
import { checkWordSpelling } from './spellchecker';
import { runConsistencyAndStyleChecks } from './consistency';

export interface AnalyzePayload {
  chapterId: string;
  chapterTitle?: string;
  documentType?: DocumentType;
  uiLanguage?: UiLanguage;
  plainText: string;
  references: ReferenceItem[];
  figures?: FigureItem[];
  allCitedKeysAcrossDoc?: string[];
  ignoredDiagnostics?: string[];
  customDictionary?: string[];
  customRules?: CustomStyleRule[];
}

export function getDiagnosticSignature(ruleId: string, matchedText: string): string {
  return `${ruleId}::${matchedText.trim().toLowerCase()}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function analyzeChapterText(payload: AnalyzePayload): AnalysisResult {
  const t0 = performance.now();
  const {
    chapterId,
    chapterTitle = '',
    documentType = 'umum',
    uiLanguage = 'id',
    plainText,
    references,
    figures = [],
  } = payload;
  const isEnUi = uiLanguage === 'en';
  const docProfile = DOCUMENT_TYPE_REGISTRY[documentType] ?? DOCUMENT_TYPE_REGISTRY.umum;
  const langDetection = detectDocumentLanguage(plainText);
  const docLang = langDetection.language;
  const diagnostics: DiagnosticItem[] = [];
  let diagCounter = 0;

  const refKeySet = new Set(references.map((r) => r.key));
  const figIdSet = new Set(figures.map((f) => f.id));

  // 1. Run language-filtered Anti AI-Slop, Linter (ID EYD / EN Grammar), and Formal Tone rules
  const candidateRules = [
    ...AI_SLOP_RULES,
    ...EYD_LINTER_RULES,
    ...ENGLISH_LINTER_RULES,
    ...(docProfile.checkFormalTone ? [...FORMAL_TONE_RULES, ...ENGLISH_FORMAL_TONE_RULES] : []),
  ];
  const allRules = candidateRules.filter((r) => {
    const ruleLang = r.lang ?? 'id';
    return ruleLang === 'both' || docLang === 'mixed' || ruleLang === docLang;
  });

  for (const rule of allRules) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(plainText)) !== null) {
      const matchedText = match[0];
      let suggestion = rule.suggestion;

      if (rule.id === 'eyd-di-pasif' && match[1]) {
        const prefix = matchedText.startsWith('D') ? 'Di' : 'di';
        suggestion = `${prefix}${match[1]}`;
      } else if (rule.id === 'eyd-spasi-tanda-baca' && match[1]) {
        suggestion = match[1];
      } else if (rule.id === 'typo-repeated-punct' && match[1]) {
        suggestion = match[1];
      } else if (rule.id === 'en-grammar-modal-of' && match[1]) {
        suggestion = `${match[1]} have`;
      } else if (
        suggestion &&
        matchedText[0] === matchedText[0].toUpperCase() &&
        matchedText[0] !== matchedText[0].toLowerCase()
      ) {
        suggestion = suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
      }

      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: rule.category,
        severity: rule.severity,
        ruleId: rule.id,
        title: isEnUi && rule.titleEn ? rule.titleEn : rule.title,
        message: isEnUi && rule.messageEn ? rule.messageEn : rule.message,
        matchedText,
        suggestion,
        start: match.index,
        end: match.index + matchedText.length,
      });

      if (match.index === regex.lastIndex) regex.lastIndex++;
    }
  }

  // 2. Structural AI-Slop: Excessive em-dashes (—)
  const emDashMatches: number[] = [];
  const emDashRegex = /—/g;
  let emMatch: RegExpExecArray | null;
  while ((emMatch = emDashRegex.exec(plainText)) !== null) {
    emDashMatches.push(emMatch.index);
  }
  if (emDashMatches.length >= 3) {
    const pos = emDashMatches[2];
    diagnostics.push({
      id: `d-${++diagCounter}`,
      category: 'slop',
      severity: 'info',
      ruleId: 'slop-emdash-overuse',
      title: isEnUi
        ? `Excessive Em-Dash Usage (${emDashMatches.length}×)`
        : `Penggunaan Em-Dash Berlebihan (${emDashMatches.length}×)`,
      message: isEnUi
        ? 'Repeated em-dashes (—) are a common hallmark of LLM text. Use commas, semicolons, or shorter sentences.'
        : 'Penggunaan tanda pisah panjang (—) berulang kali merupakan ciri umum teks hasil LLM. Gunakan koma, titik koma, atau pecah kalimat.',
      matchedText: '—',
      suggestion: ',',
      start: pos,
      end: pos + 1,
    });
  }

  // 3. Structural AI-Slop: Repetitive AI transition paragraph openers & Word Echo
  const transitionOpeners =
    docLang === 'en'
      ? /^(Furthermore|Moreover|In addition|Additionally|However|On the other hand|Therefore|Consequently),/i
      : docLang === 'mixed'
        ? /^(Selain itu|Di sisi lain|Lebih lanjut|Selanjutnya|Oleh karena itu|Dengan demikian|Furthermore|Moreover|In addition|Additionally|However|Therefore),/i
        : /^(Selain itu|Di sisi lain|Lebih lanjut|Selanjutnya|Oleh karena itu|Dengan demikian),/i;
  let transitionOpenerCount = 0;

  const activeStopwords =
    docLang === 'en'
      ? ENGLISH_STOPWORDS
      : docLang === 'mixed'
        ? new Set([...INDONESIAN_STOPWORDS, ...ENGLISH_STOPWORDS])
        : INDONESIAN_STOPWORDS;
  const activeSynonyms =
    docLang === 'en'
      ? ENGLISH_ACADEMIC_SYNONYMS
      : docLang === 'mixed'
        ? { ...ACADEMIC_SYNONYMS, ...ENGLISH_ACADEMIC_SYNONYMS }
        : ACADEMIC_SYNONYMS;

  let cursor = 0;
  let longParagraphCount = 0;
  const rawParagraphs = plainText.split('\n');
  for (const para of rawParagraphs) {
    const paraStart = cursor;
    cursor += para.length + 1;
    const trimmed = para.trim();
    if (trimmed.length < 10) continue;
    const leadSpace = para.indexOf(trimmed);

    // 3.0 Wall-of-text check (> 150 words in a single paragraph)
    const paraWords = trimmed.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    if (paraWords.length > 150) {
      longParagraphCount++;
      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: 'style',
        severity: 'info',
        ruleId: 'style-long-paragraph',
        title: isEnUi
          ? `Dense Paragraph (${paraWords.length} words)`
          : `Paragraf Terlalu Padat (${paraWords.length} kata)`,
        message: isEnUi
          ? 'This paragraph exceeds 150 words (wall of text). Split it into two focused paragraphs with one main idea each.'
          : 'Paragraf melebihi 150 kata (wall of text) sehingga melelahkan pembaca. Pecah menjadi dua paragraf dengan 1 gagasan utama per paragraf.',
        matchedText: trimmed.slice(0, 60) + '…',
        start: paraStart + leadSpace,
        end: paraStart + leadSpace + trimmed.length,
      });
    }

    // 3a. Transition Opener Check
    const transMatch = trimmed.match(transitionOpeners);
    if (transMatch) {
      transitionOpenerCount++;
      if (transitionOpenerCount >= 2) {
        diagnostics.push({
          id: `d-${++diagCounter}`,
          category: 'slop',
          severity: 'info',
          ruleId: 'slop-transition-opener',
          title: isEnUi
            ? 'Repetitive Paragraph Transition Opener (AI)'
            : 'Pola Pembuka Paragraf Berulang (AI)',
          message: isEnUi
            ? `Paragraphs repeatedly start with transition words ("${transMatch[0]}"). Vary your openings by leading with the main subject.`
            : `Paragraf berulang kali dibuka dengan konjungsi transisi ("${transMatch[0]}"). Variasikan pembuka paragraf dengan subjek argumen langsung.`,
          matchedText: transMatch[0],
          start: paraStart + leadSpace,
          end: paraStart + leadSpace + transMatch[0].length,
        });
      }
    }

    // 3b. Word Echo (same meaningful word >= 4x in a single paragraph)
    const wordPositions = new Map<string, Array<{ start: number; end: number; raw: string }>>();
    const wordRe = /\b[a-zA-Z]{5,}\b/g;
    let wm: RegExpExecArray | null;
    while ((wm = wordRe.exec(para)) !== null) {
      const lower = wm[0].toLowerCase();
      if (activeStopwords.has(lower)) continue;
      const list = wordPositions.get(lower) ?? [];
      list.push({ start: paraStart + wm.index, end: paraStart + wm.index + wm[0].length, raw: wm[0] });
      wordPositions.set(lower, list);
    }

    for (const [word, occurrences] of wordPositions.entries()) {
      if (occurrences.length >= 4) {
        const lastOcc = occurrences[occurrences.length - 1];
        const syns = activeSynonyms[word];
        diagnostics.push({
          id: `d-${++diagCounter}`,
          category: 'style',
          severity: 'info',
          ruleId: 'style-word-echo',
          title: isEnUi
            ? `Word Repetition "${lastOcc.raw}" (${occurrences.length}× in 1 paragraph)`
            : `Repetisi Kata "${lastOcc.raw}" (${occurrences.length}× di 1 paragraf)`,
          message: syns
            ? isEnUi
              ? `"${lastOcc.raw}" is repeated ${occurrences.length} times in the same paragraph. Suggested alternatives: ${syns.join(', ')}.`
              : `Kata "${lastOcc.raw}" diulang ${occurrences.length} kali dalam paragraf yang sama. Alternatif sinonim akademik: ${syns.join(', ')}.`
            : isEnUi
              ? `"${lastOcc.raw}" is repeated ${occurrences.length} times in one paragraph. Consider varying your word choice.`
              : `Kata "${lastOcc.raw}" diulang ${occurrences.length} kali dalam satu paragraf. Pertimbangkan menggunakan sinonim atau kata ganti agar lebih mengalir.`,
          matchedText: lastOcc.raw,
          suggestion: syns ? syns[0] : undefined,
          start: lastOcc.start,
          end: lastOcc.end,
        });
      }
    }
  }

  // 4. Citation Checker: [@Key] or [@Key1; @Key2] + Cross-ref [[ref:id]]
  const citedKeysSet = new Set<string>();
  const orphanCitationsSet = new Set<string>();
  const citeRegex = /\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g;
  let citeMatch: RegExpExecArray | null;
  while ((citeMatch = citeRegex.exec(plainText)) !== null) {
    const fullMatch = citeMatch[0];
    const keys = citeMatch[1]
      .split(';')
      .map((s) => s.trim().replace(/^@/, ''))
      .filter(Boolean);

    const missingKeys: string[] = [];
    for (const k of keys) {
      citedKeysSet.add(k);
      if (!refKeySet.has(k)) {
        missingKeys.push(k);
        orphanCitationsSet.add(k);
      }
    }

    if (missingKeys.length > 0) {
      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: 'citation',
        severity: 'error',
        ruleId: 'cite-orphan',
        title: 'Sitasi Yatim (Tidak Ada di Daftar Pustaka)',
        message: `Kunci referensi "${missingKeys.join(', ')}" dikutip di teks tetapi belum terdaftar di Daftar Pustaka.`,
        matchedText: fullMatch,
        start: citeMatch.index,
        end: citeMatch.index + fullMatch.length,
      });
    }
  }

  // Cross-reference check [[ref:fig-id]] and [[embed:fig-id]]
  const figRefRegex = /\[\[(?:ref|embed):([A-Za-z0-9_-]+)\]\]/g;
  let figMatch: RegExpExecArray | null;
  while ((figMatch = figRefRegex.exec(plainText)) !== null) {
    const targetId = figMatch[1];
    if (!figIdSet.has(targetId)) {
      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: 'citation',
        severity: 'error',
        ruleId: 'ref-figure-missing',
        title: 'Rujukan Gambar/Tabel Tidak Ditemukan',
        message: `ID rujukan "${targetId}" tidak ada di daftar Gambar & Tabel.`,
        matchedText: figMatch[0],
        start: figMatch.index,
        end: figMatch.index + figMatch[0].length,
      });
    }
  }

  // 5. Sentences: Long Sentence + Uncited Claim Radar (Citation Needed)
  const isResultsOrAbstract = /abstrak|abstract|bab iv|bab v|hasil|results|penutup|kesimpulan|conclusion/i.test(
    `${chapterId} ${chapterTitle}`
  );
  const claimTriggerRegex =
    docLang === 'en'
      ? /\b(many studies|previous studies|prior research|experts agree|according to experts|proven to (?:increase|reduce)|significantly|\d+(?:[.,]\d+)?%)\b/i
      : /\b(banyak penelitian|menurut para ahli|para ahli sepakat|penelitian terdahulu|studi sebelumnya|terbukti (meningkatkan|menurunkan)|secara signifikan|previous studies|many studies|\d+(?:[.,]\d+)?%)\b/i;

  const sentenceRegex = /[^.!?\n]+[.!?]?/g;
  const sentenceLengths: number[] = [];
  let sentMatch: RegExpExecArray | null;

  while ((sentMatch = sentenceRegex.exec(plainText)) !== null) {
    const rawSentence = sentMatch[0];
    const trimmed = rawSentence.trim();
    if (trimmed.length < 4) continue;

    const words = trimmed.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    if (words.length >= 3) {
      sentenceLengths.push(words.length);
    }

    const leadOffset = rawSentence.indexOf(trimmed);

    // 5a. Long sentence (> 38 words)
    if (words.length > 38) {
      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: 'style',
        severity: 'info',
        ruleId: 'style-long-sentence',
        title: isEnUi
          ? `Overly Long Sentence (${words.length} words)`
          : `Kalimat Terlalu Panjang (${words.length} kata)`,
        message: isEnUi
          ? 'This sentence exceeds 38 words and may reduce readability. Consider splitting it into two concise sentences.'
          : 'Kalimat melebihi 38 kata sehingga sulit dibaca. Pertimbangkan memecahnya menjadi dua kalimat akademik yang lebih ringkas.',
        matchedText: trimmed.slice(0, 60) + (trimmed.length > 60 ? '…' : ''),
        start: sentMatch.index + leadOffset,
        end: sentMatch.index + leadOffset + trimmed.length,
      });
    }

    // 5b. Citation Needed Radar (only active for academic document types: skripsi & makalah)
    if (docProfile.checkClaimsByDefault && !isResultsOrAbstract && words.length >= 6) {
      const hasCitation = /\[@[A-Za-z0-9_-]+/.test(trimmed);
      const claimMatch = trimmed.match(claimTriggerRegex);
      if (!hasCitation && claimMatch) {
        const triggerOffset = trimmed.indexOf(claimMatch[0]);
        diagnostics.push({
          id: `d-${++diagCounter}`,
          category: 'claim',
          severity: 'warning',
          ruleId: 'claim-needs-citation',
          title: isEnUi
            ? 'Uncited Claim (Citation Needed)'
            : 'Klaim Tanpa Bukti (Perlu Sitasi)',
          message: isEnUi
            ? `This sentence makes a claim/statistic ("${claimMatch[0]}") without a [@RefKey] citation. Add a primary source.`
            : `Kalimat ini memuat klaim/angka ("${claimMatch[0]}") tanpa rujukan [@KunciRef]. Tambahkan sitasi primer agar tidak dianggap opini tanpa dasar.`,
          matchedText: claimMatch[0],
          start: sentMatch.index + leadOffset + triggerOffset,
          end: sentMatch.index + leadOffset + triggerOffset + claimMatch[0].length,
        });
      }
    }
  }

  // 6. Duplicate consecutive word check
  const dupWordRegex = /\b([a-zA-Z]{3,})\s+\1\b/gi;
  let dupMatch: RegExpExecArray | null;
  while ((dupMatch = dupWordRegex.exec(plainText)) !== null) {
    diagnostics.push({
      id: `d-${++diagCounter}`,
      category: 'linter',
      severity: 'error',
      ruleId: 'eyd-dup-word',
      title: isEnUi ? 'Accidental Duplicate Word' : 'Kata Ganda Tidak Sengaja',
      message: isEnUi
        ? `The word "${dupMatch[1]}" is written twice in a row.`
        : `Kata "${dupMatch[1]}" tertulis dua kali berturut-turut.`,
      matchedText: dupMatch[0],
      suggestion: dupMatch[1],
      start: dupMatch.index,
      end: dupMatch.index + dupMatch[0].length,
    });
  }

  // 6b. Language-Aware Offline ID/EN Academic Spellchecker
  const earlyCustomDictSet = new Set(
    (payload.customDictionary ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean)
  );
  const existingLinterRanges = diagnostics
    .filter((d) => d.category === 'linter' || d.category === 'citation')
    .map((d) => [d.start, d.end] as const);

  // Strip citation/figure bracket ranges from spellcheck
  const tokenRe = /\b[A-Za-z]{3,}\b/g;
  let tokMatch: RegExpExecArray | null;
  while ((tokMatch = tokenRe.exec(plainText)) !== null) {
    const start = tokMatch.index;
    const end = start + tokMatch[0].length;
    // Skip words inside [@Key] or [[ref:...]] or already flagged by EYD rules
    const beforeChar = start > 0 ? plainText[start - 1] : '';
    if (beforeChar === '@' || beforeChar === ':') continue;
    if (existingLinterRanges.some(([s, e]) => start < e && end > s)) continue;

    const spellHit = checkWordSpelling(tokMatch[0], earlyCustomDictSet, docLang);
    if (spellHit) {
      diagnostics.push({
        id: `d-${++diagCounter}`,
        category: 'linter',
        severity: 'warning',
        ruleId: 'eyd-spell-typo',
        title: isEnUi ? 'Possible Typo / Misspelling' : 'Kemungkinan Typo / Salah Eja',
        message: isEnUi
          ? `"${spellHit.word}" may be misspelled. Suggested fix: "${spellHit.suggestion}".`
          : `Kata "${spellHit.word}" kemungkinan salah ketik. Saran perbaikan: "${spellHit.suggestion}".`,
        matchedText: spellHit.word,
        suggestion: spellHit.suggestion,
        start,
        end,
      });
    }
  }

  // 6c. Acronym First-Use, Terminology Consistency, Rupiah/% EYD V, & Custom Style Rules
  const consistencyHits = runConsistencyAndStyleChecks(
    plainText,
    payload.customRules ?? [],
    diagCounter + 500,
    docLang,
    uiLanguage
  );
  for (const hit of consistencyHits) {
    diagnostics.push(hit);
  }

  // 7. Compute Metrics (Word Count, Burstiness, Lexical Diversity, Naturalness)
  const allWords = plainText
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w));
  const wordCount = allWords.length;

  const meaningfulWords = allWords
    .map((w) => w.toLowerCase().replace(/[^a-z]/g, ''))
    .filter((w) => w.length >= 4 && !activeStopwords.has(w));
  const uniqueMeaningful = new Set(meaningfulWords);
  const lexicalDiversity =
    meaningfulWords.length > 0
      ? Math.round((uniqueMeaningful.size / meaningfulWords.length) * 100)
      : 100;

  const paragraphs = plainText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const paragraphCount = paragraphs.length;
  const sentenceCount = sentenceLengths.length;

  const avgSentenceLength =
    sentenceCount > 0
      ? sentenceLengths.reduce((acc, v) => acc + v, 0) / sentenceCount
      : 0;

  let variance = 0;
  if (sentenceCount > 1) {
    variance =
      sentenceLengths.reduce((acc, v) => acc + Math.pow(v - avgSentenceLength, 2), 0) /
      sentenceCount;
  }
  const sentenceLengthStdDev = Math.sqrt(variance);

  const cv = avgSentenceLength > 0 ? sentenceLengthStdDev / avgSentenceLength : 0;
  const burstinessScore =
    sentenceCount < 3 ? 75 : Math.round(clamp((cv / 0.55) * 100, 15, 100));

  // Readability metrics (Flesch Reading Ease & Gunning Fog Index)
  const estimateSyllables = (word: string): number => {
    const clean = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!clean) return 0;
    const vowelGroups = clean.match(/[aeiouy]+/g);
    return Math.max(1, vowelGroups ? vowelGroups.length : 1);
  };
  let totalSyllables = 0;
  let complexWords = 0;
  for (const w of allWords) {
    const syl = estimateSyllables(w);
    totalSyllables += syl;
    if (syl >= 3 && w.length >= 7) complexWords++;
  }
  const avgSyllablesPerWord = wordCount > 0 ? totalSyllables / wordCount : 1.5;
  const rawFlesch =
    sentenceCount > 0 && wordCount > 0
      ? 206.835 - 1.015 * avgSentenceLength - 84.6 * (avgSyllablesPerWord * 0.72)
      : 65;
  const readabilityScore = Math.round(clamp(rawFlesch, 5, 100));
  const readabilityLabel = isEnUi
    ? readabilityScore >= 70
      ? 'Easy to Read'
      : readabilityScore >= 45
        ? 'Ideal Academic'
        : 'Dense / Technical'
    : readabilityScore >= 70
      ? 'Mudah Dibaca'
      : readabilityScore >= 45
        ? 'Akademik Ideal'
        : 'Padat / Teknis';
  const complexPct = wordCount > 0 ? (complexWords / wordCount) * 100 : 0;
  const fogIndex =
    sentenceCount > 0 && wordCount > 0
      ? Number((0.4 * (avgSentenceLength + complexPct)).toFixed(1))
      : 10.0;

  const ignoredSet = new Set(payload.ignoredDiagnostics ?? []);
  const customDictSet = new Set(
    (payload.customDictionary ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean)
  );
  const activeDiagnostics = diagnostics.filter((d) => {
    if (ignoredSet.has(getDiagnosticSignature(d.ruleId, d.matchedText))) return false;
    if (
      (d.category === 'linter' || d.category === 'style') &&
      customDictSet.has(d.matchedText.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const slopCount = activeDiagnostics.filter((d) => d.category === 'slop').length;
  const linterCount = activeDiagnostics.filter((d) => d.category === 'linter').length;
  const citationErrorCount = activeDiagnostics.filter((d) => d.category === 'citation').length;
  const claimWarningCount = activeDiagnostics.filter((d) => d.category === 'claim').length;

  const slopPenalty = slopCount * 11;
  const lowBurstinessPenalty =
    sentenceCount >= 4 && burstinessScore < 45 ? (45 - burstinessScore) * 0.5 : 0;
  const naturalnessScore = Math.round(clamp(100 - slopPenalty - lowBurstinessPenalty, 0, 100));

  const academicScore = Math.round(
    clamp(
      100 - slopCount * 8 - linterCount * 6 - citationErrorCount * 12 - claimWarningCount * 5,
      0,
      100
    )
  );

  const citedAll = new Set(payload.allCitedKeysAcrossDoc ?? Array.from(citedKeysSet));
  const uncitedReferences = references
    .map((r) => r.key)
    .filter((key) => !citedAll.has(key));

  activeDiagnostics.sort((a, b) => a.start - b.start);

  const metrics: AnalysisMetrics = {
    wordCount,
    sentenceCount,
    paragraphCount,
    avgSentenceLength: Number(avgSentenceLength.toFixed(1)),
    sentenceLengthStdDev: Number(sentenceLengthStdDev.toFixed(1)),
    burstinessScore,
    naturalnessScore,
    academicScore,
    lexicalDiversity,
    readabilityScore,
    readabilityLabel,
    fogIndex,
    longParagraphCount,
    slopCount,
    linterCount,
    citationErrorCount,
    claimWarningCount,
    citedKeys: Array.from(citedKeysSet),
    orphanCitations: Array.from(orphanCitationsSet),
    uncitedReferences,
    detectedLanguage: docLang,
    languageConfidence: langDetection.confidence,
  };

  return {
    chapterId,
    diagnostics: activeDiagnostics,
    metrics,
    durationMs: Number((performance.now() - t0).toFixed(2)),
  };
}
