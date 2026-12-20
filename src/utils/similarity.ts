import type { Chapter } from '../types/thesis';
import { htmlToPlainText } from './diff';

export interface SimilarityMatch {
  sourceLabel: string;
  targetLabel: string;
  similarityPct: number;
  sharedPhrases: string[];
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\[@[^\]]+\]|\[\[(?:ref|embed):[^\]]+\]\]/g, ' ')
    .replace(/[^a-z0-9\u00C0-\u024F\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function buildShingles(words: string[], n = 5): Set<string> {
  const shingles = new Set<string>();
  if (words.length < n) {
    if (words.length >= 3) shingles.add(words.join(' '));
    return shingles;
  }
  for (let i = 0; i <= words.length - n; i++) {
    shingles.add(words.slice(i, i + n).join(' '));
  }
  return shingles;
}

/**
 * Computes n-gram overlap similarity between two texts (0-100%) and extracts sample shared phrases.
 */
export function computeTextSimilarity(
  textA: string,
  textB: string,
  shingleSize = 5
): { similarityPct: number; sharedPhrases: string[] } {
  const wordsA = tokenizeWords(textA);
  const wordsB = tokenizeWords(textB);
  const setA = buildShingles(wordsA, shingleSize);
  const setB = buildShingles(wordsB, shingleSize);

  if (setA.size === 0 || setB.size === 0) {
    return { similarityPct: 0, sharedPhrases: [] };
  }

  const shared: string[] = [];
  for (const s of setA) {
    if (setB.has(s)) shared.push(s);
  }

  // Containment coefficient relative to smaller text (more sensitive for partial copying)
  const denom = Math.min(setA.size, setB.size);
  const pct = Math.min(100, Math.round((shared.length / denom) * 100));

  // Deduplicate overlapping adjacent shingles for readable samples
  const samplePhrases: string[] = [];
  for (const phrase of shared) {
    if (samplePhrases.length >= 4) break;
    const prefix = phrase.split(' ').slice(0, 3).join(' ');
    if (!samplePhrases.some((p) => p.includes(prefix))) {
      samplePhrases.push(phrase);
    }
  }

  return { similarityPct: pct, sharedPhrases: samplePhrases };
}

/**
 * Checks pairwise similarity across chapters in the same document to flag accidental duplicate text.
 */
export function computeCrossChapterSimilarity(chapters: Chapter[]): SimilarityMatch[] {
  const texts = chapters.map((ch) => ({
    label: ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title,
    text: htmlToPlainText(ch.content),
  }));

  const matches: SimilarityMatch[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const { similarityPct, sharedPhrases } = computeTextSimilarity(texts[i].text, texts[j].text);
      if (similarityPct >= 5 && sharedPhrases.length > 0) {
        matches.push({
          sourceLabel: texts[i].label,
          targetLabel: texts[j].label,
          similarityPct,
          sharedPhrases,
        });
      }
    }
  }
  return matches.sort((a, b) => b.similarityPct - a.similarityPct);
}
