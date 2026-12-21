import type { Chapter, CitationStyle, ReferenceItem } from '../types/thesis';

export function formatReferenceEntry(
  ref: ReferenceItem,
  style: CitationStyle,
  index?: number
): string {
  const cleanDoi = ref.doi ? ref.doi.replace(/^https?:\/\/doi\.org\//i, '') : '';

  if (style === 'IEEE') {
    const num = index !== undefined ? `[${index + 1}] ` : '';
    const vol = ref.volume ? `, vol. ${ref.volume}` : '';
    const pages = ref.pages ? `, pp. ${ref.pages}` : '';
    const doi = cleanDoi ? `, doi: ${cleanDoi}` : '';
    return `${num}${ref.authors}, "${ref.title}," ${ref.source}${vol}${pages}, ${ref.year}${doi}.`;
  }

  if (style === 'Vancouver') {
    const num = index !== undefined ? `${index + 1}. ` : '';
    const vancAuthors = ref.authors
      .replace(/,\s*&\s*/g, ', ')
      .replace(/\./g, '')
      .replace(/,/g, '');
    const volPages = ref.volume
      ? ref.pages
        ? `;${ref.volume}:${ref.pages}`
        : `;${ref.volume}`
      : ref.pages
        ? `:${ref.pages}`
        : '';
    const doi = cleanDoi ? ` doi:${cleanDoi}` : '';
    return `${num}${vancAuthors}. ${ref.title}. ${ref.source}. ${ref.year}${volPages}.${doi}`;
  }

  if (style === 'Harvard') {
    const vol = ref.volume ? `, ${ref.volume}` : '';
    const pages = ref.pages ? `, pp. ${ref.pages}` : '';
    const doi = cleanDoi ? ` Available at: https://doi.org/${cleanDoi}.` : '';
    return `${ref.authors} (${ref.year}) '${ref.title}', ${ref.source}${vol}${pages}.${doi}`;
  }

  if (style === 'Chicago') {
    const vol = ref.volume ? ` ${ref.volume}` : '';
    const pages = ref.pages ? `: ${ref.pages}` : '';
    const doi = cleanDoi ? ` https://doi.org/${cleanDoi}.` : '';
    return `${ref.authors}. ${ref.year}. "${ref.title}." ${ref.source}${vol}${pages}.${doi}`;
  }

  // Default: APA 7th Edition
  const vol = ref.volume ? `, ${ref.volume}` : '';
  const pages = ref.pages ? `, ${ref.pages}` : '';
  const doi = cleanDoi ? ` https://doi.org/${cleanDoi}` : '';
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
 * Orders bibliography entries properly for author-date styles (APA/Harvard/Chicago: alphabetical)
 * or numbered styles (IEEE/Vancouver: first-appearance order).
 */
export function orderReferencesForStyle(
  references: ReferenceItem[],
  style: CitationStyle,
  citedOrder?: string[]
): ReferenceItem[] {
  if (style === 'APA' || style === 'Harvard' || style === 'Chicago') {
    return [...references].sort((a, b) => a.authors.localeCompare(b.authors));
  }

  // IEEE / Vancouver: order by first appearance in text, then append uncited refs in original order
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
  const isNumbered = style === 'IEEE' || style === 'Vancouver';
  const orderedRefs = isNumbered
    ? orderReferencesForStyle(references, style, citedOrder)
    : references;
  const idx = orderedRefs.findIndex((r) => r.key === key);
  if (idx === -1) return `[@${key}?]`;
  const ref = orderedRefs[idx];
  if (style === 'IEEE') {
    return `[${idx + 1}]`;
  }
  if (style === 'Vancouver') {
    return `(${idx + 1})`;
  }
  const firstAuthor = ref.authors.split(',')[0].trim();
  const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
  if (style === 'Chicago') {
    return hasMultiple ? `(${firstAuthor} et al. ${ref.year})` : `(${firstAuthor} ${ref.year})`;
  }
  return hasMultiple ? `(${firstAuthor} et al., ${ref.year})` : `(${firstAuthor}, ${ref.year})`;
}

export function resolveCitationsInText(
  text: string,
  references: ReferenceItem[],
  style: CitationStyle,
  citedOrder?: string[]
): string {
  const isNumbered = style === 'IEEE' || style === 'Vancouver';
  const orderedRefs = isNumbered
    ? orderReferencesForStyle(references, style, citedOrder)
    : references;

  return text.replace(
    /\[@([A-Za-z0-9_-]+(?:\s*;\s*@[A-Za-z0-9_-]+)*)\]/g,
    (_m, inner: string) => {
      const keys = inner
        .split(';')
        .map((s) => s.trim().replace(/^@/, ''))
        .filter(Boolean);
      if (isNumbered) {
        const nums = keys.map((k) => {
          const idx = orderedRefs.findIndex((r) => r.key === k);
          return idx === -1 ? `?${k}` : `${idx + 1}`;
        });
        return style === 'Vancouver' ? `(${nums.join(', ')})` : `[${nums.join(', ')}]`;
      }
      const parts = keys.map((k) => {
        const ref = references.find((r) => r.key === k);
        if (!ref) return `${k}?`;
        const firstAuthor = ref.authors.split(',')[0].trim();
        const hasMultiple = ref.authors.includes('&') || ref.authors.split(',').length > 2;
        if (style === 'Chicago') {
          return hasMultiple
            ? `${firstAuthor} et al. ${ref.year}`
            : `${firstAuthor} ${ref.year}`;
        }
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

/**
 * Exports all references to standard BibTeX (.bib) format.
 */
export function exportReferencesToBibTeX(references: ReferenceItem[]): string {
  return references
    .map((ref) => {
      const bibType =
        ref.type === 'book'
          ? 'book'
          : ref.type === 'conference'
            ? 'inproceedings'
            : ref.type === 'thesis'
              ? 'mastersthesis'
              : ref.type === 'website'
                ? 'misc'
                : 'article';
      const venueField =
        bibType === 'book'
          ? 'publisher'
          : bibType === 'inproceedings'
            ? 'booktitle'
            : bibType === 'misc'
              ? 'howpublished'
              : 'journal';
      const lines = [
        `@${bibType}{${ref.key},`,
        `  author = {${ref.authors}},`,
        `  title = {${ref.title}},`,
        `  ${venueField} = {${ref.source}},`,
        `  year = {${ref.year}},`,
      ];
      if (ref.volume) lines.push(`  volume = {${ref.volume}},`);
      if (ref.pages) lines.push(`  pages = {${ref.pages}},`);
      if (ref.doi) lines.push(`  doi = {${ref.doi}},`);
      // Remove trailing comma on last field
      lines[lines.length - 1] = lines[lines.length - 1].replace(/,$/, '');
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

function buildCitationKey(authors: string, year: string, fallbackIndex: number): string {
  const firstToken = authors
    .split(/[,;&]/)[0]
    .trim()
    .split(/\s+/)[0]
    .replace(/[^A-Za-z0-9]/g, '');
  const cleanYear = year.replace(/[^0-9]/g, '').slice(0, 4) || new Date().getFullYear().toString();
  return `${firstToken || `Ref${fallbackIndex + 1}`}${cleanYear}`;
}

/**
 * Parses Zotero / EndNote / Mendeley RIS (.ris) files into ReferenceItem[].
 */
export function parseRISMultiple(risText: string): ReferenceItem[] {
  const results: ReferenceItem[] = [];
  const rawRecords = risText.split(/\r?\nER\s*-\s*[^\r\n]*/i);

  for (const record of rawRecords) {
    if (!/\bTY\s*-\s*/i.test(record)) continue;
    const lines = record.split(/\r?\n/);
    let ty = 'JOUR';
    let title = '';
    const authors: string[] = [];
    let year = '';
    let source = '';
    let volume = '';
    let sp = '';
    let ep = '';
    let doi = '';
    let customKey = '';

    for (const line of lines) {
      const m = line.match(/^([A-Z0-9]{2})\s*-\s*(.+)$/);
      if (!m) continue;
      const tag = m[1].toUpperCase();
      const val = m[2].trim();
      if (!val) continue;

      if (tag === 'TY') ty = val.toUpperCase();
      else if ((tag === 'TI' || tag === 'T1') && !title) title = val;
      else if (tag === 'AU' || tag === 'A1') authors.push(val);
      else if ((tag === 'PY' || tag === 'Y1' || tag === 'DA') && !year) {
        const ym = val.match(/\b(19|20)\d{2}\b/);
        if (ym) year = ym[0];
      } else if ((tag === 'JO' || tag === 'JF' || tag === 'T2' || tag === 'PB') && !source) {
        source = val;
      } else if (tag === 'VL' && !volume) volume = val;
      else if (tag === 'SP' && !sp) sp = val;
      else if (tag === 'EP' && !ep) ep = val;
      else if (tag === 'DO' && !doi) doi = val;
      else if (tag === 'ID' && !customKey) customKey = val.replace(/[^A-Za-z0-9_-]/g, '');
    }

    if (!title) continue;
    const cleanYear = year || new Date().getFullYear().toString();
    const formattedAuthors =
      authors.length === 0
        ? 'Anonim'
        : authors.length === 1
          ? authors[0]
          : `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`;
    const pages = sp ? (ep ? `${sp}-${ep}` : sp) : undefined;

    let type: ReferenceItem['type'] = 'journal';
    if (ty.includes('BOOK')) type = 'book';
    else if (ty.includes('CONF') || ty.includes('CPAPER')) type = 'conference';
    else if (ty.includes('THES')) type = 'thesis';
    else if (ty.includes('ELEC') || ty.includes('WEB')) type = 'website';

    results.push({
      id: `ref-ris-${Date.now()}-${results.length}-${Math.random().toString(36).slice(2, 6)}`,
      key: customKey || buildCitationKey(formattedAuthors, cleanYear, results.length),
      authors: formattedAuthors,
      year: cleanYear,
      title,
      source: source || 'Sumber Akademik',
      volume: volume || undefined,
      pages,
      doi: doi || undefined,
      type,
    });
  }

  return results;
}

interface CslAuthor {
  family?: string;
  given?: string;
  literal?: string;
}

interface CslItem {
  id?: string | number;
  'citation-key'?: string;
  type?: string;
  title?: string;
  author?: CslAuthor[];
  issued?: { 'date-parts'?: Array<Array<number | string>> };
  'container-title'?: string;
  publisher?: string;
  volume?: string | number;
  page?: string;
  DOI?: string;
}

/**
 * Parses Zotero / Citeproc CSL-JSON (.json / .csljson) into ReferenceItem[].
 */
export function parseCSLJsonMultiple(jsonText: string): ReferenceItem[] {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    const list: CslItem[] = Array.isArray(parsed)
      ? (parsed as CslItem[])
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: CslItem[] }).items)
        ? (parsed as { items: CslItem[] }).items
        : parsed && typeof parsed === 'object'
          ? [parsed as CslItem]
          : [];

    const results: ReferenceItem[] = [];
    for (const item of list) {
      // Handle Zotero Web/Local API wrapper { data: { title, creators, date, ... } }
      const maybeZoteroData = (item as { data?: Record<string, unknown> }).data;
      if (maybeZoteroData && typeof maybeZoteroData.title === 'string') {
        const zTitle = maybeZoteroData.title.trim();
        if (!zTitle) continue;
        const creators = Array.isArray(maybeZoteroData.creators)
          ? (maybeZoteroData.creators as Array<{ lastName?: string; firstName?: string; name?: string }>)
          : [];
        const authorParts = creators.map((c) => {
          if (c.name) return c.name;
          const init = c.firstName ? `${c.firstName.trim()[0]?.toUpperCase() ?? ''}.` : '';
          return [c.lastName, init].filter(Boolean).join(', ');
        });
        const authors =
          authorParts.length === 0
            ? 'Anonim'
            : authorParts.length === 1
              ? authorParts[0]
              : `${authorParts.slice(0, -1).join(', ')}, & ${authorParts[authorParts.length - 1]}`;
        const rawDate = String(maybeZoteroData.date ?? '');
        const ym = rawDate.match(/\b(19|20)\d{2}\b/);
        const year = ym ? ym[0] : new Date().getFullYear().toString();
        const source =
          String(
            maybeZoteroData.publicationTitle ??
              maybeZoteroData.proceedingsTitle ??
              maybeZoteroData.publisher ??
              'Sumber Akademik'
          ).trim() || 'Sumber Akademik';
        const rawType = String(maybeZoteroData.itemType ?? 'journalArticle');
        let type: ReferenceItem['type'] = 'journal';
        if (rawType.toLowerCase().includes('book')) type = 'book';
        else if (rawType.toLowerCase().includes('conference')) type = 'conference';
        else if (rawType.toLowerCase().includes('thesis')) type = 'thesis';
        else if (rawType.toLowerCase().includes('webpage')) type = 'website';

        results.push({
          id: `ref-zot-${Date.now()}-${results.length}-${Math.random().toString(36).slice(2, 6)}`,
          key: buildCitationKey(authors, year, results.length),
          authors,
          year,
          title: zTitle,
          source,
          volume: maybeZoteroData.volume ? String(maybeZoteroData.volume) : undefined,
          pages: maybeZoteroData.pages ? String(maybeZoteroData.pages) : undefined,
          doi: maybeZoteroData.DOI ? String(maybeZoteroData.DOI) : undefined,
          type,
        });
        continue;
      }

      if (!item || typeof item.title !== 'string' || !item.title.trim()) continue;
      const authorParts = (item.author ?? [])
        .map((a) => {
          if (a.literal) return a.literal;
          const family = a.family ?? '';
          const initials = (a.given ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((g) => `${g[0].toUpperCase()}.`)
            .join(' ');
          return initials ? `${family}, ${initials}` : family;
        })
        .filter(Boolean);

      const authors =
        authorParts.length === 0
          ? 'Anonim'
          : authorParts.length === 1
            ? authorParts[0]
            : `${authorParts.slice(0, -1).join(', ')}, & ${authorParts[authorParts.length - 1]}`;

      const year = String(
        item.issued?.['date-parts']?.[0]?.[0] ?? new Date().getFullYear()
      );
      const rawKey = String(item['citation-key'] ?? item.id ?? '').replace(
        /[^A-Za-z0-9_-]/g,
        ''
      );
      const key =
        rawKey && /[A-Za-z]/.test(rawKey)
          ? rawKey
          : buildCitationKey(authors, year, results.length);

      const rawType = (item.type ?? '').toLowerCase();
      let type: ReferenceItem['type'] = 'journal';
      if (rawType.includes('book') && !rawType.includes('chapter')) type = 'book';
      else if (rawType.includes('paper-conference') || rawType.includes('conf')) {
        type = 'conference';
      } else if (rawType.includes('thesis')) type = 'thesis';
      else if (rawType.includes('webpage') || rawType.includes('post')) type = 'website';

      results.push({
        id: `ref-csl-${Date.now()}-${results.length}-${Math.random().toString(36).slice(2, 6)}`,
        key,
        authors,
        year,
        title: item.title.trim(),
        source: item['container-title'] || item.publisher || 'Sumber Akademik',
        volume: item.volume !== undefined ? String(item.volume) : undefined,
        pages: item.page || undefined,
        doi: item.DOI || undefined,
        type,
      });
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Auto-detects and parses BibTeX (.bib), RIS (.ris), or Zotero CSL-JSON (.json / .csljson).
 */
export function parseAnyReferenceFormat(raw: string): ReferenceItem[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const csl = parseCSLJsonMultiple(trimmed);
    if (csl.length > 0) return csl;
  }
  if (/^TY\s*-/m.test(trimmed)) {
    const ris = parseRISMultiple(trimmed);
    if (ris.length > 0) return ris;
  }
  return parseBibTeXMultiple(trimmed);
}

/**
 * Exports references to standard RIS (.ris) format compatible with Zotero, Mendeley, and EndNote.
 */
export function exportReferencesToRIS(references: ReferenceItem[]): string {
  return references
    .map((ref) => {
      const ty =
        ref.type === 'book'
          ? 'BOOK'
          : ref.type === 'conference'
            ? 'CONF'
            : ref.type === 'thesis'
              ? 'THES'
              : ref.type === 'website'
                ? 'ELEC'
                : 'JOUR';
      const lines = [
        `TY  - ${ty}`,
        `ID  - ${ref.key}`,
        `TI  - ${ref.title}`,
        ...ref.authors
          .split(/,\s*&\s*|;\s*/)
          .map((a) => a.trim())
          .filter(Boolean)
          .map((a) => `AU  - ${a}`),
        `PY  - ${ref.year}`,
        `JO  - ${ref.source}`,
      ];
      if (ref.volume) lines.push(`VL  - ${ref.volume}`);
      if (ref.pages) lines.push(`SP  - ${ref.pages}`);
      if (ref.doi) lines.push(`DO  - ${ref.doi}`);
      lines.push('ER  - ');
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Fetches items directly from Zotero Desktop's local HTTP API (port 23119) when Zotero is running
 * with "Allow other applications on this computer to communicate with Zotero" enabled.
 */
export async function fetchZoteroLocalItems(
  query = ''
): Promise<{ ok: boolean; items: ReferenceItem[]; message?: string }> {
  try {
    const qParam = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
    const res = await fetch(
      `http://127.0.0.1:23119/api/users/0/items?format=csljson&limit=30${qParam}`
    );
    if (!res.ok) {
      return {
        ok: false,
        items: [],
        message: `Zotero Desktop merespons HTTP ${res.status}. Pastikan opsi "Allow other applications on this computer to communicate with Zotero" aktif di Zotero Settings → Advanced.`,
      };
    }
    const text = await res.text();
    const items = parseCSLJsonMultiple(text);
    return {
      ok: true,
      items,
      message:
        items.length > 0
          ? `Ditemukan ${items.length} referensi dari Zotero Desktop.`
          : 'Pustaka Zotero terhubung namun belum ada item yang cocok.',
    };
  } catch {
    return {
      ok: false,
      items: [],
      message:
        'Zotero Desktop tidak terdeteksi di port 23119. Buka Zotero Desktop atau impor file ekspor Zotero (.ris / .csljson / .bib).',
    };
  }
}
