import type { Chapter, CitationStyle, ReferenceItem } from '../types/thesis';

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

/**
 * Extracts citation keys in exact order of first appearance across all chapters.
 */
export function buildCitationOrder(chapters: Chapter[]): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const regex = /\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g;

  for (const ch of chapters) {
    let match: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((match = regex.exec(ch.content)) !== null) {
      match[1]
        .split(';')
        .map((s) => s.trim().replace(/^@/, ''))
        .filter(Boolean)
        .forEach((k) => {
          if (!seen.has(k)) {
            seen.add(k);
            ordered.push(k);
          }
        });
    }
  }
  return ordered;
}

/**
 * Orders bibliography entries properly for APA (alphabetical) or IEEE (first-appearance order).
 */
export function orderReferencesForStyle(
  references: ReferenceItem[],
  style: CitationStyle,
  citedOrder?: string[]
): ReferenceItem[] {
  if (style === 'APA') {
    return [...references].sort((a, b) => a.authors.localeCompare(b.authors));
  }

  // IEEE: order by first appearance in text, then append uncited refs in original order
  if (!citedOrder || citedOrder.length === 0) {
    return [...references];
  }
  const orderMap = new Map(citedOrder.map((k, idx) => [k, idx]));
  return [...references].sort((a, b) => {
    const ia = orderMap.has(a.key) ? orderMap.get(a.key)! : Number.MAX_SAFE_INTEGER;
    const ib = orderMap.has(b.key) ? orderMap.get(b.key)! : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return 0;
  });
}

export function formatInlineCitation(
  key: string,
  references: ReferenceItem[],
  style: CitationStyle,
  citedOrder?: string[]
): string {
  const orderedRefs =
    style === 'IEEE' ? orderReferencesForStyle(references, 'IEEE', citedOrder) : references;
  const idx = orderedRefs.findIndex((r) => r.key === key);
  if (idx === -1) return `[@${key}?]`;
  const ref = orderedRefs[idx];
  if (style === 'IEEE') {
    return `[${idx + 1}]`;
  }
  const firstAuthor = ref.authors.split(',')[0].trim();
  const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
  return hasMultiple ? `(${firstAuthor} et al., ${ref.year})` : `(${firstAuthor}, ${ref.year})`;
}

export function resolveCitationsInText(
  text: string,
  references: ReferenceItem[],
  style: CitationStyle,
  citedOrder?: string[]
): string {
  const orderedRefs =
    style === 'IEEE' ? orderReferencesForStyle(references, 'IEEE', citedOrder) : references;

  return text.replace(
    /\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g,
    (_m, inner: string) => {
      const keys = inner
        .split(';')
        .map((s) => s.trim().replace(/^@/, ''))
        .filter(Boolean);
      if (style === 'IEEE') {
        const nums = keys.map((k) => {
          const idx = orderedRefs.findIndex((r) => r.key === k);
          return idx === -1 ? `?${k}` : `${idx + 1}`;
        });
        return `[${nums.join(', ')}]`;
      }
      const parts = keys.map((k) => {
        const ref = references.find((r) => r.key === k);
        if (!ref) return `${k}?`;
        const firstAuthor = ref.authors.split(',')[0].trim();
        const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
        return hasMultiple
          ? `${firstAuthor} et al., ${ref.year}`
          : `${firstAuthor}, ${ref.year}`;
      });
      return `(${parts.join('; ')})`;
    }
  );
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
 * Extracts a BibTeX field value supporting nested braces like title={{IoT} System}.
 */
function extractBibTeXField(entryBody: string, fieldName: string): string {
  const re = new RegExp(`(?:^|[,\\s])${fieldName}\\s*=\\s*`, 'i');
  const match = re.exec(entryBody);
  if (!match) return '';

  let pos = match.index + match[0].length;
  while (pos < entryBody.length && /\s/.test(entryBody[pos])) pos++;
  if (pos >= entryBody.length) return '';

  const startChar = entryBody[pos];
  if (startChar === '{') {
    let depth = 0;
    const start = pos + 1;
    while (pos < entryBody.length) {
      if (entryBody[pos] === '{') depth++;
      else if (entryBody[pos] === '}') {
        depth--;
        if (depth === 0) {
          return entryBody
            .slice(start, pos)
            .replace(/[{}]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        }
      }
      pos++;
    }
    return '';
  }

  if (startChar === '"') {
    const start = pos + 1;
    pos++;
    while (pos < entryBody.length) {
      if (entryBody[pos] === '"' && entryBody[pos - 1] !== '\\') {
        return entryBody
          .slice(start, pos)
          .replace(/[{}]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      }
      pos++;
    }
    return '';
  }

  // Bare token (e.g. year = 2025)
  const bareMatch = entryBody.slice(pos).match(/^([^,\r\n}]+)/);
  return bareMatch ? bareMatch[1].trim() : '';
}

/**
 * Parses one or more BibTeX entries (supports nested braces and batch .bib files).
 */
export function parseBibTeXMultiple(bibtex: string): ReferenceItem[] {
  const results: ReferenceItem[] = [];
  const headerRe = /@(\w+)\s*\{\s*([^,\s]+)\s*,/g;
  let match: RegExpExecArray | null;

  while ((match = headerRe.exec(bibtex)) !== null) {
    const rawType = match[1].toLowerCase();
    const key = match[2].trim();

    // Find matching closing brace for this entry
    let pos = match.index + match[0].length;
    let depth = 1;
    const bodyStart = pos;
    while (pos < bibtex.length && depth > 0) {
      if (bibtex[pos] === '{') depth++;
      else if (bibtex[pos] === '}') depth--;
      pos++;
    }
    const body = bibtex.slice(bodyStart, Math.max(bodyStart, pos - 1));
    headerRe.lastIndex = pos;

    const title = extractBibTeXField(body, 'title');
    if (!title) continue;

    const authors = extractBibTeXField(body, 'author') || 'Anonim';
    const year = extractBibTeXField(body, 'year') || new Date().getFullYear().toString();
    const source =
      extractBibTeXField(body, 'journal') ||
      extractBibTeXField(body, 'booktitle') ||
      extractBibTeXField(body, 'publisher') ||
      'Sumber Akademik';
    const volume = extractBibTeXField(body, 'volume') || undefined;
    const pages = extractBibTeXField(body, 'pages') || undefined;
    const doi = extractBibTeXField(body, 'doi') || undefined;

    let type: ReferenceItem['type'] = 'journal';
    if (rawType.includes('book') && !rawType.includes('inbook')) type = 'book';
    else if (rawType.includes('proc') || rawType.includes('conf')) type = 'conference';
    else if (rawType.includes('thesis')) type = 'thesis';
    else if (rawType.includes('misc') || rawType.includes('online')) type = 'website';

    results.push({
      id: `ref-${Date.now()}-${results.length}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      authors,
      year,
      title,
      source,
      volume,
      pages,
      doi,
      type,
    });
  }

  return results;
}

export function parseBibTeX(bibtex: string): ReferenceItem | null {
  const all = parseBibTeXMultiple(bibtex);
  return all.length > 0 ? all[0] : null;
}
