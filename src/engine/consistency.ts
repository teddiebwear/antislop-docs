import type {
  CustomStyleRule,
  DiagnosticItem,
  DocumentLanguage,
  UiLanguage,
} from '../types/thesis';

/**
 * Common universal abbreviations/symbols that do not need expansion on first use.
 */
const EXEMPT_ACRONYMS = new Set([
  'BAB', 'SUB', 'NIM', 'NIK', 'NIP', 'NIDN', 'KTP', 'NPWP', 'SIM',
  'PDF', 'DOCX', 'DOC', 'TXT', 'CSV', 'JSON', 'XML', 'HTML', 'CSS', 'SQL',
  'URL', 'URI', 'API', 'SDK', 'CLI', 'GUI', 'IDE', 'HTTP', 'HTTPS', 'TCP', 'UDP', 'SSH', 'SSL', 'TLS', 'DNS',
  'CPU', 'GPU', 'RAM', 'ROM', 'SSD', 'HDD', 'USB', 'LAN', 'WAN', 'WIFI', 'IOT', 'LLM',
  'WIB', 'WITA', 'WIT', 'UTC', 'GMT', 'IDR', 'USD', 'EUR',
  'APA', 'IEEE', 'KBBI', 'EYD', 'PUEBI', 'ISBN', 'ISSN', 'DOI',
  'SMA', 'SMK', 'SMP', 'SDN', 'PTN', 'PTS', 'TNI', 'POLRI', 'DPR', 'MPR', 'KPK', 'BUMN', 'UMKM',
  'CEO', 'CTO', 'CFO', 'COO', 'HRD', 'PIC', 'SOP', 'RAB', 'MOU', 'BAST', 'PKS',
  'PIHAK', 'PERTAMA', 'KEDUA', 'PASAL', 'AYAT', 'NOMOR', 'HAL', 'YTH', 'TTD',
  'DAN', 'ATAU', 'YANG', 'PADA', 'DARI', 'UNTUK', 'DALAM', 'OLEH', 'DENGAN',
]);

interface VariantPair {
  id: string;
  lang: 'id' | 'en' | 'both';
  label: string;
  labelEn?: string;
  canonical: string;
  variants: RegExp[];
}

const CONSISTENCY_VARIANT_GROUPS: VariantPair[] = [
  {
    id: 'email',
    lang: 'both',
    label: 'email / e-mail',
    canonical: 'email',
    variants: [/\bemail\b/gi, /\be-mail\b/gi],
  },
  {
    id: 'online',
    lang: 'both',
    label: 'online / on-line',
    canonical: 'online',
    variants: [/\bonline\b/gi, /\bon-line\b/gi],
  },
  {
    id: 'offline',
    lang: 'both',
    label: 'offline / off-line',
    canonical: 'offline',
    variants: [/\boffline\b/gi, /\boff-line\b/gi],
  },
  {
    id: 'website',
    lang: 'both',
    label: 'website / web site',
    canonical: 'website',
    variants: [/\bwebsite\b/gi, /\bweb\s+site\b/gi],
  },
  {
    id: 'bab-numbering',
    lang: 'id',
    label: 'Penomoran Bab (Romawi vs Arab)',
    labelEn: 'Chapter Numbering (Roman vs Arabic)',
    canonical: 'BAB I',
    variants: [/\bbab\s+[IVX]+\b/gi, /\bbab\s+[1-9]\d*\b/gi],
  },
  {
    id: 'en-analyze',
    lang: 'en',
    label: 'analyze / analyse (US vs UK)',
    canonical: 'analyze',
    variants: [/\banalyz(?:e|ed|ing|es)\b/gi, /\banalys(?:e|ed|ing|es)\b/gi],
  },
  {
    id: 'en-optimize',
    lang: 'en',
    label: 'optimize / optimise (US vs UK)',
    canonical: 'optimize',
    variants: [/\boptimiz(?:e|ed|ing|ation)\b/gi, /\boptimis(?:e|ed|ing|ation)\b/gi],
  },
  {
    id: 'en-behavior',
    lang: 'en',
    label: 'behavior / behaviour (US vs UK)',
    canonical: 'behavior',
    variants: [/\bbehavior\b/gi, /\bbehaviour\b/gi],
  },
  {
    id: 'en-color',
    lang: 'en',
    label: 'color / colour (US vs UK)',
    canonical: 'color',
    variants: [/\bcolor\b/gi, /\bcolour\b/gi],
  },
  {
    id: 'en-center',
    lang: 'en',
    label: 'center / centre (US vs UK)',
    canonical: 'center',
    variants: [/\bcenter\b/gi, /\bcentre\b/gi],
  },
  {
    id: 'en-organization',
    lang: 'en',
    label: 'organization / organisation (US vs UK)',
    canonical: 'organization',
    variants: [/\borganization\b/gi, /\borganisation\b/gi],
  },
  {
    id: 'en-modeling',
    lang: 'en',
    label: 'modeling / modelling (US vs UK)',
    canonical: 'modeling',
    variants: [/\bmodeling\b/gi, /\bmodelling\b/gi],
  },
];

/**
 * Checks terminology consistency, language-appropriate currency/percent formatting,
 * undefined acronyms on first appearance, and user-defined Custom Style Guide rules.
 */
export function runConsistencyAndStyleChecks(
  plainText: string,
  customRules: CustomStyleRule[] = [],
  startDiagIndex = 1000,
  docLang: DocumentLanguage = 'id',
  uiLang: UiLanguage = 'id'
): DiagnosticItem[] {
  const results: DiagnosticItem[] = [];
  let counter = startDiagIndex;
  const isEnUi = uiLang === 'en';

  if (!plainText.trim()) return results;

  // 1. EYD V Currency format: "Rp 50.000" or "Rp. 50.000" -> "Rp50.000" (Indonesian / Mixed docs)
  if (docLang !== 'en') {
    const rpRegex = /\bRp(?:\.\s*|\s+)(\d[\d.,]*)/g;
    let rpMatch: RegExpExecArray | null;
    while ((rpMatch = rpRegex.exec(plainText)) !== null) {
      results.push({
        id: `d-cons-${++counter}`,
        category: 'linter',
        severity: 'warning',
        ruleId: 'eyd-format-rupiah',
        title: isEnUi ? 'Rupiah Currency Format (EYD V)' : 'Format Penulisan Rupiah (EYD V)',
        message: isEnUi
          ? 'Per Indonesian EYD V, write "Rp" attached directly to digits with no period or space.'
          : 'Menurut EYD V, lambang mata uang "Rp" ditulis serangkai tanpa tanda titik dan tanpa spasi sebelum angka.',
        matchedText: rpMatch[0],
        suggestion: `Rp${rpMatch[1]}`,
        start: rpMatch.index,
        end: rpMatch.index + rpMatch[0].length,
      });
    }
  }

  // 2. Percentage format: "95 %" -> "95%" (applies to both ID & EN)
  const pctRegex = /\b(\d+(?:[.,]\d+)?)\s+%/g;
  let pctMatch: RegExpExecArray | null;
  while ((pctMatch = pctRegex.exec(plainText)) !== null) {
    results.push({
      id: `d-cons-${++counter}`,
      category: 'linter',
      severity: 'info',
      ruleId: 'eyd-format-persen',
      title: isEnUi ? 'Space Before Percent Sign (%)' : 'Spasi Sebelum Tanda Persen (%)',
      message: isEnUi
        ? 'The percent sign (%) should follow the number directly without a space.'
        : 'Tanda persen (%) ditulis melekat langsung pada angka tanpa spasi.',
      matchedText: pctMatch[0],
      suggestion: `${pctMatch[1]}%`,
      start: pctMatch.index,
      end: pctMatch.index + pctMatch[0].length,
    });
  }

  // 3. Mixed Terminology Consistency within the same text
  for (const group of CONSISTENCY_VARIANT_GROUPS) {
    if (group.lang !== 'both' && docLang !== 'mixed' && group.lang !== docLang) continue;
    const matchedVariants: Array<{ variantIdx: number; firstHit: RegExpExecArray }> = [];
    group.variants.forEach((re, idx) => {
      const clone = new RegExp(re.source, re.flags);
      const hit = clone.exec(plainText);
      if (hit) {
        matchedVariants.push({ variantIdx: idx, firstHit: hit });
      }
    });

    if (matchedVariants.length >= 2) {
      // Flag the secondary variant so the writer standardizes on one form
      const second = matchedVariants[1].firstHit;
      const firstWord = matchedVariants[0].firstHit[0];
      const groupLabel = isEnUi && group.labelEn ? group.labelEn : group.label;
      results.push({
        id: `d-cons-${++counter}`,
        category: 'style',
        severity: 'warning',
        ruleId: `cons-mixed-${group.id}`,
        title: isEnUi
          ? `Inconsistent Terminology (${groupLabel})`
          : `Inkonsistensi Istilah (${groupLabel})`,
        message: isEnUi
          ? `This document mixes "${firstWord}" and "${second[0]}". Pick one form consistently across the document.`
          : `Dokumen ini mencampur penulisan "${firstWord}" dan "${second[0]}". Gunakan satu bentuk secara konsisten di seluruh naskah.`,
        matchedText: second[0],
        suggestion: firstWord,
        start: second.index,
        end: second.index + second[0].length,
      });
    }
  }

  // 4. Undefined Acronym on First Use
  // Skip lines that are completely ALL CAPS (headings/titles like "PROPOSAL SKRIPSI")
  const seenAcronyms = new Set<string>();
  const lines = plainText.split('\n');
  let lineOffset = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const lettersOnly = trimmed.replace(/[^A-Za-z]/g, '');
    const isAllCapsHeading =
      lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase();

    if (!isAllCapsHeading && trimmed.length > 0) {
      const acrRe = /\b[A-Z]{3,6}\b/g;
      let am: RegExpExecArray | null;
      while ((am = acrRe.exec(line)) !== null) {
        const acr = am[0];
        if (EXEMPT_ACRONYMS.has(acr) || seenAcronyms.has(acr)) continue;
        seenAcronyms.add(acr);

        const globalIdx = lineOffset + am.index;
        // Consider defined if surrounded by parentheses "(ACR)" or followed by "(...)"
        const charBefore = globalIdx > 0 ? plainText[globalIdx - 1] : '';
        const charAfter =
          globalIdx + acr.length < plainText.length ? plainText[globalIdx + acr.length] : '';
        const afterSlice = plainText.slice(globalIdx + acr.length, globalIdx + acr.length + 6);
        const beforeSlice = plainText.slice(Math.max(0, globalIdx - 60), globalIdx);

        const isInsideParens = charBefore === '(' && charAfter === ')';
        const hasParensRightAfter = /^\s*\([^)]{4,}/.test(afterSlice + plainText.slice(globalIdx + acr.length + 6, globalIdx + acr.length + 40));
        // Also check if preceding words match initial letters of the acronym
        const prevWords = beforeSlice
          .trim()
          .split(/\s+/)
          .slice(-acr.length);
        const initialsMatch =
          prevWords.length === acr.length &&
          prevWords.every(
            (w, i) => w.length > 0 && w[0].toUpperCase() === acr[i]
          );

        if (!isInsideParens && !hasParensRightAfter && !initialsMatch) {
          results.push({
            id: `d-cons-${++counter}`,
            category: 'style',
            severity: 'info',
            ruleId: 'cons-acronym-first-use',
            title: isEnUi
              ? `Acronym "${acr}" Not Defined`
              : `Singkatan "${acr}" Belum Dijelaskan`,
            message: isEnUi
              ? `The acronym "${acr}" appears for the first time without expansion. Spell it out followed by (${acr}) on first use.`
              : `Singkatan "${acr}" muncul pertama kali tanpa kepanjangan. Sebaiknya tulis kepanjangannya diikuti (${acr}) pada kemunculan pertama.`,
            matchedText: acr,
            start: globalIdx,
            end: globalIdx + acr.length,
          });
        }
      }
    } else if (isAllCapsHeading) {
      // Do not penalize words in headings, and don't mark them seen yet unless defined later
    }

    lineOffset += line.length + 1;
  }

  // 5. Custom Style Guide / Rule Pack (Institution & Campus Rules)
  for (const rule of customRules) {
    const wrong = rule.wrongTerm.trim();
    if (!wrong) continue;
    const escaped = wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flags = rule.caseSensitive ? 'g' : 'gi';
    const re = new RegExp(`\\b${escaped}\\b`, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(plainText)) !== null) {
      results.push({
        id: `d-cons-${++counter}`,
        category: 'linter',
        severity: 'warning',
        ruleId: `custom-rule-${rule.id}`,
        title: isEnUi ? 'Custom Style Guide Rule' : 'Panduan Gaya Instansi / Kustom',
        message:
          rule.reason ||
          (isEnUi
            ? `Use "${rule.preferredTerm}" instead of "${m[0]}" per active style guide.`
            : `Gunakan "${rule.preferredTerm}" sebagai pengganti "${m[0]}" sesuai panduan gaya aktif.`),
        matchedText: m[0],
        suggestion: rule.preferredTerm || undefined,
        start: m.index,
        end: m.index + m[0].length,
      });
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }

  return results;
}
