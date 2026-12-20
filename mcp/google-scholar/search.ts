import * as cheerio from 'cheerio';

export interface ScholarArticle {
  Title: string;
  Authors: string;
  Abstract: string;
  URL: string;
  Year?: string;
  Venue?: string;
  CitedBy?: number;
}

export interface ScholarAuthorPublication {
  title: string;
  year: string;
  citations: number;
}

export interface ScholarAuthorInfo {
  name: string;
  affiliation: string;
  interests: string[];
  citedby: number;
  profile_url?: string;
  publications: ScholarAuthorPublication[];
}

export class ScholarBlockedError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'ScholarBlockedError';
    this.statusCode = statusCode;
  }
}

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function assertNotBlocked(status: number, html: string): void {
  const lower = html.toLowerCase();
  const hasCaptcha =
    lower.includes('gs_captcha_ccl') ||
    lower.includes('unusual traffic from your computer network') ||
    lower.includes('please show you\'re not a robot') ||
    lower.includes('/sorry/index') ||
    lower.includes('g-recaptcha');

  if (status === 429 || hasCaptcha) {
    throw new ScholarBlockedError(
      'Google Scholar rate-limited this request or presented a CAPTCHA verification page. ' +
        'Automated CAPTCHA solving is not performed; wait a few minutes and retry, or use Crossref DOI / Mendeley.',
      status
    );
  }

  if (status < 200 || status >= 300) {
    throw new Error(`Failed to fetch Google Scholar data. HTTP Status code: ${status}`);
  }
}

function parseYearAndVenue(authorsMeta: string): { year?: string; venue?: string } {
  const yearMatch = authorsMeta.match(/\b(19|20)\d{2}\b/);
  const parts = authorsMeta.split(/\s+-\s+/);
  let venue: string | undefined;
  if (parts.length >= 2) {
    venue = parts[1].replace(/,?\s*\b(19|20)\d{2}\b/g, '').trim() || undefined;
  }
  return {
    year: yearMatch?.[0],
    venue,
  };
}

export function parseScholarSearchHtml(html: string, numResults = 5): ScholarArticle[] {
  const $ = cheerio.load(html);
  const results: ScholarArticle[] = [];
  const limit = Math.max(1, Math.min(numResults, 20));

  $('div.gs_ri').each((_, el) => {
    if (results.length >= limit) return false;
    const item = $(el);

    const titleEl = item.find('h3.gs_rt').first();
    const linkEl = titleEl.find('a').first();
    const link = linkEl.attr('href') || 'No link available';

    // Clone title element and strip leading [PDF]/[HTML]/[BOOK] badges
    const titleClone = titleEl.clone();
    titleClone.find('span.gs_ctc, span.gs_ctu').remove();
    const title = titleClone.text().replace(/\s+/g, ' ').trim() || 'No title available';

    const authorsRaw =
      item.find('div.gs_a').first().text().replace(/\s+/g, ' ').trim() || 'No authors available';
    const abstract =
      item.find('div.gs_rs').first().text().replace(/\s+/g, ' ').trim() || 'No abstract available';

    let citedBy: number | undefined;
    item.find('div.gs_fl a').each((__, aEl) => {
      const txt = $(aEl).text().trim();
      const m = txt.match(/Cited by\s+(\d+)/i);
      if (m) {
        citedBy = Number.parseInt(m[1], 10);
      }
    });

    const { year, venue } = parseYearAndVenue(authorsRaw);

    const entry: ScholarArticle = {
      Title: title,
      Authors: authorsRaw,
      Abstract: abstract,
      URL: link,
    };
    if (year) entry.Year = year;
    if (venue) entry.Venue = venue;
    if (citedBy !== undefined) entry.CitedBy = citedBy;

    results.push(entry);
    return undefined;
  });

  return results;
}

export function parseAuthorSearchHtml(html: string): string | null {
  const $ = cheerio.load(html);
  const href = $('h3.gs_ai_name a, a.gs_ai_pho, a[href*="/citations?"]').first().attr('href');
  if (!href) return null;
  const userMatch = href.match(/[?&]user=([^&]+)/);
  if (!userMatch) return null;
  return decodeURIComponent(userMatch[1]);
}

export function parseAuthorProfileHtml(html: string, profileUrl?: string): ScholarAuthorInfo {
  const $ = cheerio.load(html);

  const name = $('#gsc_prf_in').first().text().trim() || 'N/A';
  const affiliation = $('.gsc_prf_il').first().text().trim() || 'N/A';

  const interests: string[] = [];
  $('#gsc_prf_int a.gsc_prf_inta').each((_, el) => {
    const label = $(el).text().trim();
    if (label) interests.push(label);
  });

  const citedText = $('#gsc_rsb_st td.gsc_rsb_std').first().text().replace(/[^\d]/g, '');
  const citedby = citedText ? Number.parseInt(citedText, 10) : 0;

  const publications: ScholarAuthorPublication[] = [];
  $('#gsc_a_b tr.gsc_a_tr').each((_, row) => {
    if (publications.length >= 5) return false;
    const r = $(row);
    const title = r.find('a.gsc_a_at').first().text().trim() || 'N/A';
    const year = r.find('td.gsc_a_y span, td.gsc_a_y').first().text().trim() || 'N/A';
    const citText = r.find('td.gsc_a_c a, td.gsc_a_c').first().text().replace(/[^\d]/g, '');
    const citations = citText ? Number.parseInt(citText, 10) : 0;
    publications.push({ title, year, citations });
    return undefined;
  });

  return {
    name,
    affiliation,
    interests,
    citedby,
    profile_url: profileUrl,
    publications,
  };
}

async function fetchScholarPage(url: string): Promise<string> {
  const response = await fetch(url, {
    method: 'GET',
    headers: DEFAULT_HEADERS,
    signal: AbortSignal.timeout(20_000),
  });
  const html = await response.text();
  assertNotBlocked(response.status, html);
  return html;
}

export async function googleScholarSearch(
  query: string,
  numResults = 5
): Promise<ScholarArticle[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('query must not be empty.');
  }

  const params = new URLSearchParams({
    q: trimmed,
    hl: 'en',
  });
  const html = await fetchScholarPage(`https://scholar.google.com/scholar?${params.toString()}`);
  return parseScholarSearchHtml(html, numResults);
}

export async function advancedGoogleScholarSearch(
  query: string,
  author?: string,
  yearRange?: [number, number],
  numResults = 5
): Promise<ScholarArticle[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('query must not be empty.');
  }

  const params = new URLSearchParams({
    q: trimmed,
    hl: 'en',
  });
  if (author && author.trim()) {
    params.set('as_sauthors', author.trim());
  }
  if (yearRange && yearRange.length === 2) {
    const [startYear, endYear] = yearRange;
    if (Number.isFinite(startYear)) params.set('as_ylo', String(startYear));
    if (Number.isFinite(endYear)) params.set('as_yhi', String(endYear));
  }

  const html = await fetchScholarPage(`https://scholar.google.com/scholar?${params.toString()}`);
  return parseScholarSearchHtml(html, numResults);
}

export async function getAuthorInfo(authorName: string): Promise<ScholarAuthorInfo> {
  const trimmed = authorName.trim();
  if (!trimmed) {
    throw new Error('author_name must not be empty.');
  }

  const searchParams = new URLSearchParams({
    view_op: 'search_authors',
    mauthors: trimmed,
    hl: 'en',
  });
  const searchUrl = `https://scholar.google.com/citations?${searchParams.toString()}`;
  const searchHtml = await fetchScholarPage(searchUrl);

  const userId = parseAuthorSearchHtml(searchHtml);
  if (!userId) {
    throw new Error(`No Google Scholar author profile found for "${trimmed}".`);
  }

  const profileUrl = `https://scholar.google.com/citations?user=${encodeURIComponent(userId)}&hl=en`;
  const profileHtml = await fetchScholarPage(profileUrl);
  return parseAuthorProfileHtml(profileHtml, profileUrl);
}
