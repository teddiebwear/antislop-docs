import { ReferenceItem, VerificationStatus } from '../types/thesis';

interface CrossrefAuthor {
  family?: string;
  given?: string;
}

interface CrossrefWork {
  DOI?: string;
  title?: string[];
  author?: CrossrefAuthor[];
  'container-title'?: string[];
  publisher?: string;
  volume?: string;
  issue?: string;
  page?: string;
  type?: string;
  published?: { 'date-parts'?: number[][] };
  'published-print'?: { 'date-parts'?: number[][] };
  'published-online'?: { 'date-parts'?: number[][] };
}

function cleanDoi(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function formatCrossrefAuthors(authors?: CrossrefAuthor[]): {
  formatted: string;
  firstLast: string;
} {
  if (!authors || authors.length === 0) {
    return { formatted: 'Anonim', firstLast: 'Anonim' };
  }
  const parts = authors.slice(0, 5).map((a) => {
    const family = a.family ?? '';
    const initials = (a.given ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((g) => `${g[0].toUpperCase()}.`)
      .join(' ');
    return initials ? `${family}, ${initials}` : family;
  });
  const firstLast = (authors[0].family ?? 'Ref').replace(/[^A-Za-z0-9]/g, '');
  if (parts.length === 1) return { formatted: parts[0], firstLast };
  const last = parts.pop();
  return {
    formatted: `${parts.join(', ')}, & ${last}${authors.length > 5 ? ', et al.' : ''}`,
    firstLast,
  };
}

export async function fetchReferenceByDoi(rawDoi: string): Promise<ReferenceItem | null> {
  const doi = cleanDoi(rawDoi);
  if (!doi) return null;

  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (!res.ok) return null;

  const data = (await res.json()) as { message?: CrossrefWork };
  const work = data.message;
  if (!work) return null;

  const year = String(
    work.published?.['date-parts']?.[0]?.[0] ??
      work['published-print']?.['date-parts']?.[0]?.[0] ??
      work['published-online']?.['date-parts']?.[0]?.[0] ??
      new Date().getFullYear()
  );

  const { formatted, firstLast } = formatCrossrefAuthors(work.author);
  const title = work.title?.[0] ?? 'Tanpa Judul';
  const source = work['container-title']?.[0] ?? work.publisher ?? 'Sumber Akademik';
  const volume = work.volume
    ? work.issue
      ? `${work.volume}(${work.issue})`
      : work.volume
    : undefined;

  let type: ReferenceItem['type'] = 'journal';
  if (work.type?.includes('book')) type = 'book';
  else if (work.type?.includes('proceedings')) type = 'conference';

  return {
    id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key: `${firstLast}${year}`,
    authors: formatted,
    year,
    title,
    source,
    volume,
    pages: work.page,
    doi: work.DOI ?? doi,
    type,
    verificationStatus: 'verified',
  };
}

/**
 * Verifies an existing reference via DOI (exact match) or Title search on Crossref
 * to catch AI-hallucinated / fake citations.
 */
export async function verifyReferenceOnline(
  ref: ReferenceItem
): Promise<VerificationStatus> {
  try {
    if (ref.doi) {
      const doi = cleanDoi(ref.doi);
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
      return res.ok ? 'verified' : 'not_found';
    }

    // Fallback: query Crossref by title
    const q = encodeURIComponent(ref.title);
    const res = await fetch(`https://api.crossref.org/works?query.title=${q}&rows=3`);
    if (!res.ok) return 'unverified';
    const data = (await res.json()) as { message?: { items?: CrossrefWork[] } };
    const items = data.message?.items ?? [];

    const normTarget = ref.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matched = items.some((item) => {
      const t = (item.title?.[0] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return t.length > 10 && (t.includes(normTarget.slice(0, 30)) || normTarget.includes(t.slice(0, 30)));
    });

    return matched ? 'verified' : 'not_found';
  } catch {
    return 'unverified';
  }
}
