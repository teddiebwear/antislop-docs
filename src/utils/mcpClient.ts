import type { ReferenceItem } from '../types/thesis';

export interface ScholarArticleResult {
  Title: string;
  Authors: string;
  Abstract: string;
  URL: string;
  Year?: string;
  Venue?: string;
  CitedBy?: number;
}

export interface ScholarAuthorResult {
  name: string;
  affiliation: string;
  interests: string[];
  citedby: number;
  profile_url?: string;
  publications: Array<{
    title: string;
    year: string;
    citations: number;
  }>;
}

export interface MendeleyStatusResponse {
  configured: boolean;
  source: 'env' | 'file' | 'none';
  clientId?: string;
  profileName?: string;
  profileError?: string;
  oauthState?: {
    status: 'idle' | 'pending' | 'success' | 'error';
    error?: string;
  };
}

export interface MendeleyFolderItem {
  id: string;
  name: string;
  parent_id?: string | null;
}

export interface MendeleyDocumentSummary {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  type: string;
  source: string | null;
  abstract: string | null;
  identifiers: Record<string, string> | null;
  has_pdf: boolean;
  volume?: string | null;
  pages?: string | null;
  publisher?: string | null;
  citation?: string;
}

export interface MendeleyCatalogItem {
  catalog_id: string | null;
  title: string | null;
  authors: string[];
  year: number | null;
  source: string | null;
  identifiers: Record<string, string> | null;
  abstract: string | null;
}

const STANDALONE_BRIDGE_BASE = 'http://127.0.0.1:43115';

async function mcpFetch<T>(
  endpoint: string,
  options?: { method?: 'GET' | 'POST'; body?: unknown }
): Promise<T> {
  const init: RequestInit = {
    method: options?.method ?? 'GET',
    headers: options?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  };

  let response: Response | null = null;
  let lastError: unknown;

  // Try same-origin Vite middleware first, then fall back to standalone bridge server
  const candidates = [`/api/mcp${endpoint}`, `${STANDALONE_BRIDGE_BASE}/api/mcp${endpoint}`];
  for (const url of candidates) {
    try {
      const res = await fetch(url, init);
      const contentType = res.headers.get('content-type') ?? '';
      // If same-origin returns HTML (e.g., static SPA fallback in production), try standalone bridge
      if (!contentType.includes('application/json')) {
        continue;
      }
      response = res;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!response) {
    throw new Error(
      `Tidak dapat terhubung ke MCP Bridge lokal. Pastikan dev server ('npm run dev') atau bridge ('npm run mcp:bridge') sedang berjalan.${
        lastError instanceof Error ? ` (${lastError.message})` : ''
      }`
    );
  }

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const errMsg =
      typeof data.error === 'string' ? data.error : `MCP request failed (${response.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export async function searchGoogleScholarApi(params: {
  query: string;
  author?: string;
  yearStart?: number;
  yearEnd?: number;
  numResults?: number;
}): Promise<ScholarArticleResult[]> {
  const data = await mcpFetch<{ results: ScholarArticleResult[] }>('/scholar/search', {
    method: 'POST',
    body: params,
  });
  return data.results ?? [];
}

export async function getScholarAuthorApi(authorName: string): Promise<ScholarAuthorResult> {
  const data = await mcpFetch<{ author: ScholarAuthorResult }>('/scholar/author', {
    method: 'POST',
    body: { authorName },
  });
  return data.author;
}

export async function getMendeleyStatusApi(): Promise<MendeleyStatusResponse> {
  return mcpFetch<MendeleyStatusResponse>('/mendeley/status');
}

export async function startMendeleyOAuthApi(params: {
  clientId: string;
  clientSecret: string;
  port?: number;
}): Promise<{ authUrl: string; redirectUri: string }> {
  return mcpFetch<{ authUrl: string; redirectUri: string }>('/mendeley/auth/start', {
    method: 'POST',
    body: params,
  });
}

export async function saveMendeleyTokenApi(params: {
  clientId: string;
  clientSecret: string;
  accessToken?: string;
  refreshToken: string;
}): Promise<{ saved: boolean }> {
  return mcpFetch<{ saved: boolean }>('/mendeley/auth/token', {
    method: 'POST',
    body: params,
  });
}

export async function logoutMendeleyApi(): Promise<{ loggedOut: boolean }> {
  return mcpFetch<{ loggedOut: boolean }>('/mendeley/auth/logout', {
    method: 'POST',
  });
}

export async function listMendeleyFoldersApi(): Promise<MendeleyFolderItem[]> {
  const data = await mcpFetch<{ folders: MendeleyFolderItem[] }>('/mendeley/folders');
  return data.folders ?? [];
}

export async function listMendeleyDocumentsApi(params?: {
  folderId?: string;
  limit?: number;
  sort?: string;
}): Promise<MendeleyDocumentSummary[]> {
  const q = new URLSearchParams();
  if (params?.folderId) q.set('folderId', params.folderId);
  if (params?.limit) q.set('limit', String(params.limit));
  if (params?.sort) q.set('sort', params.sort);
  const qs = q.toString();
  const data = await mcpFetch<{ documents: MendeleyDocumentSummary[] }>(
    `/mendeley/documents${qs ? `?${qs}` : ''}`
  );
  return data.documents ?? [];
}

export async function searchMendeleyLibraryApi(params: {
  query: string;
  folderId?: string;
  limit?: number;
}): Promise<MendeleyDocumentSummary[]> {
  const data = await mcpFetch<{ documents: MendeleyDocumentSummary[] }>(
    '/mendeley/search-library',
    {
      method: 'POST',
      body: params,
    }
  );
  return data.documents ?? [];
}

export async function searchMendeleyCatalogApi(
  query: string,
  limit = 15
): Promise<MendeleyCatalogItem[]> {
  const data = await mcpFetch<{ results: MendeleyCatalogItem[] }>('/mendeley/search-catalog', {
    method: 'POST',
    body: { query, limit },
  });
  return data.results ?? [];
}

export async function exportMendeleyBibtexApi(params: {
  documentId?: string;
  folderId?: string;
  limit?: number;
}): Promise<string> {
  const data = await mcpFetch<{ bibtex: string }>('/mendeley/export-bibtex', {
    method: 'POST',
    body: params,
  });
  return data.bibtex ?? '';
}

export interface MendeleyAnnotationItem {
  id: string | null;
  type: string | null;
  text: string | null;
  pages: number[];
  created: string | null;
}

export async function getMendeleyAnnotationsApi(
  documentId: string,
  limit = 50
): Promise<MendeleyAnnotationItem[]> {
  const data = await mcpFetch<{ annotations: MendeleyAnnotationItem[] }>('/mendeley/annotations', {
    method: 'POST',
    body: { documentId, limit },
  });
  return data.annotations ?? [];
}

export async function getMendeleyDocumentTextApi(
  documentId: string,
  pageStart?: number,
  pageEnd?: number
): Promise<{ fileAvailable: boolean; pageCount: number; text: string }> {
  return mcpFetch<{ fileAvailable: boolean; pageCount: number; text: string }>(
    '/mendeley/document-text',
    {
      method: 'POST',
      body: { documentId, pageStart, pageEnd },
    }
  );
}

export async function addDocumentToMendeleyApi(payload: {
  title: string;
  type?: string;
  authors?: Array<{ first_name?: string; last_name?: string }>;
  year?: number;
  source?: string;
  abstract?: string;
  identifiers?: Record<string, string>;
}): Promise<MendeleyDocumentSummary> {
  const data = await mcpFetch<{ document: MendeleyDocumentSummary }>('/mendeley/add-document', {
    method: 'POST',
    body: payload,
  });
  return data.document;
}

function makeCitationKey(authorsText: string, year: string): string {
  const firstPart = authorsText.split(/[,;&-]/)[0]?.trim() || 'Ref';
  const tokens = firstPart.split(/\s+/).filter(Boolean);
  const lastName = (tokens[tokens.length - 1] ?? 'Ref').replace(/[^A-Za-z0-9]/g, '');
  const cleanYear = year.replace(/[^0-9]/g, '') || String(new Date().getFullYear());
  return `${lastName || 'Ref'}${cleanYear}`;
}

export function scholarArticleToReference(article: ScholarArticleResult): ReferenceItem {
  const rawParts = article.Authors.split(/\s+-\s+/);
  const authors = (rawParts[0] || 'Anonim').replace(/…/g, 'et al.').trim();
  const year =
    article.Year ||
    article.Authors.match(/\b(19|20)\d{2}\b/)?.[0] ||
    String(new Date().getFullYear());
  const source =
    article.Venue ||
    (rawParts[1] ? rawParts[1].replace(/,?\s*\b(19|20)\d{2}\b/g, '').trim() : '') ||
    (rawParts[2] ? rawParts[2].trim() : '') ||
    'Google Scholar';

  return {
    id: `ref-gs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key: makeCitationKey(authors, year),
    authors,
    year,
    title: article.Title || 'Tanpa Judul',
    source,
    type: 'journal',
    verificationStatus: 'unverified',
  };
}

function mapMendeleyType(rawType?: string): ReferenceItem['type'] {
  const lower = (rawType ?? '').toLowerCase();
  if (lower.includes('book')) return 'book';
  if (lower.includes('conference') || lower.includes('proceeding')) return 'conference';
  if (lower.includes('thesis')) return 'thesis';
  if (lower.includes('web')) return 'website';
  return 'journal';
}

export function mendeleyToReference(
  doc: MendeleyDocumentSummary | MendeleyCatalogItem
): ReferenceItem {
  const authorList = (doc.authors ?? [])
    .map((a) => a.replace(/,\s*$/, '').trim())
    .filter(Boolean);
  let authors = 'Anonim';
  if (authorList.length === 1) {
    authors = authorList[0];
  } else if (authorList.length > 1) {
    const shown = authorList.slice(0, 5);
    const last = shown.pop();
    authors = `${shown.join(', ')}, & ${last}${authorList.length > 5 ? ', et al.' : ''}`;
  }

  const year = doc.year ? String(doc.year) : String(new Date().getFullYear());
  const doi = doc.identifiers?.doi;
  const volume = 'volume' in doc ? doc.volume ?? undefined : undefined;
  const pages = 'pages' in doc ? doc.pages ?? undefined : undefined;
  const docType = 'type' in doc ? mapMendeleyType(doc.type) : 'journal';

  return {
    id: `ref-md-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key: makeCitationKey(authorList[0] ?? 'Ref', year),
    authors,
    year,
    title: doc.title || 'Tanpa Judul',
    source: doc.source || ('publisher' in doc ? doc.publisher : null) || 'Mendeley',
    volume,
    pages,
    doi,
    type: docType,
    verificationStatus: doi ? 'verified' : 'unverified',
  };
}
