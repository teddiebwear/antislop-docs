import { CitationStyle, ReferenceItem } from '../types/thesis';

export function formatReferenceEntry(
  ref: ReferenceItem,
  style: CitationStyle,
  index?: number
): string {
  if (style === 'IEEE') {
    const num = index !== undefined ? `[${index + 1}] ` : '';
    const vol = ref.volume ? `, vol. ${ref.volume}` : '';
    const pages = ref.pages ? `, pp. ${ref.pages}` : '';
    const doi = ref.doi ? `, doi: ${ref.doi}` : '';
    return `${num}${ref.authors}, "${ref.title}," ${ref.source}${vol}${pages}, ${ref.year}${doi}.`;
  }

  // Default: APA 7th Edition
  const vol = ref.volume ? `, ${ref.volume}` : '';
  const pages = ref.pages ? `, ${ref.pages}` : '';
  const doi = ref.doi ? ` https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : '';
  return `${ref.authors} (${ref.year}). ${ref.title}. ${ref.source}${vol}${pages}.${doi}`;
}

export function formatInlineCitation(
  key: string,
  references: ReferenceItem[],
  style: CitationStyle
): string {
  const idx = references.findIndex((r) => r.key === key);
  if (idx === -1) return `[@${key}?]`;
  const ref = references[idx];
  if (style === 'IEEE') {
    return `[${idx + 1}]`;
  }
  // APA short author + year
  const firstAuthor = ref.authors.split(',')[0].trim();
  const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
  return hasMultiple ? `(${firstAuthor} et al., ${ref.year})` : `(${firstAuthor}, ${ref.year})`;
}

export function resolveCitationsInText(
  text: string,
  references: ReferenceItem[],
  style: CitationStyle
): string {
  return text.replace(/\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g, (_m, inner: string) => {
    const keys = inner
      .split(';')
      .map((s) => s.trim().replace(/^@/, ''))
      .filter(Boolean);
    if (style === 'IEEE') {
      const nums = keys.map((k) => {
        const idx = references.findIndex((r) => r.key === k);
        return idx === -1 ? `?${k}` : `${idx + 1}`;
      });
      return `[${nums.join(', ')}]`;
    }
    const parts = keys.map((k) => {
      const ref = references.find((r) => r.key === k);
      if (!ref) return `${k}?`;
      const firstAuthor = ref.authors.split(',')[0].trim();
      const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
      return hasMultiple ? `${firstAuthor} et al., ${ref.year}` : `${firstAuthor}, ${ref.year}`;
    });
    return `(${parts.join('; ')})`;
  });
}

export function extractCitedKeysFromHtml(html: string): string[] {
  const keys = new Set<string>();
  const regex = /\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    match[1]
      .split(';')
      .map((s) => s.trim().replace(/^@/, ''))
      .filter(Boolean)
      .forEach((k) => keys.add(k));
  }
  return Array.from(keys);
}

/**
 * Lightweight BibTeX parser so students can paste entries from Google Scholar / Zotero.
 */
export function parseBibTeX(bibtex: string): ReferenceItem | null {
  const headerMatch = bibtex.match(/@(\w+)\s*\{\s*([^,\s]+)\s*,/i);
  if (!headerMatch) return null;

  const rawType = headerMatch[1].toLowerCase();
  const key = headerMatch[2].trim();

  const getField = (field: string): string => {
    const re = new RegExp(`${field}\\s*=\\s*(?:\\{([^}]*)\\}|"([^"]*)"|(\\d+))`, 'i');
    const m = bibtex.match(re);
    return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').replace(/\s+/g, ' ').trim();
  };

  const title = getField('title');
  const authors = getField('author') || 'Anonim';
  const year = getField('year') || new Date().getFullYear().toString();
  const source =
    getField('journal') ||
    getField('booktitle') ||
    getField('publisher') ||
    'Sumber Akademik';
  const volume = getField('volume') || undefined;
  const pages = getField('pages') || undefined;
  const doi = getField('doi') || undefined;

  if (!title) return null;

  let type: ReferenceItem['type'] = 'journal';
  if (rawType.includes('book')) type = 'book';
  else if (rawType.includes('proc') || rawType.includes('conf')) type = 'conference';
  else if (rawType.includes('thesis')) type = 'thesis';
  else if (rawType.includes('misc') || rawType.includes('online')) type = 'website';

  return {
    id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key,
    authors,
    year,
    title,
    source,
    volume,
    pages,
    doi,
    type,
  };
}
