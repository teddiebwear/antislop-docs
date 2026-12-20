import { loadCredentials, saveRefreshedTokens } from './auth.js';

export const MENDELEY_API_BASE = 'https://api.mendeley.com';
export const MENDELEY_TOKEN_URL = 'https://api.mendeley.com/oauth/token';
export const DOCUMENT_MEDIA_TYPE = 'application/vnd.mendeley-document.1+json';
export const FILE_MEDIA_TYPE = 'application/vnd.mendeley-file.1+json';
export const FOLDER_MEDIA_TYPE = 'application/vnd.mendeley-folder.1+json';
export const ANNOTATION_MEDIA_TYPE = 'application/vnd.mendeley-annotation.1+json';
export const BIBTEX_MEDIA_TYPE = 'application/x-bibtex';
export const MAX_PAGE_LIMIT = 500;
export const MAX_SEARCH_PAGE_LIMIT = 100;
export const MAX_PAGES = 100;

export class MendeleyHttpError extends Error {
  readonly statusCode: number;
  readonly responseText: string;

  constructor(statusCode: number, responseText: string) {
    const trimmed = responseText.trim();
    super(
      trimmed
        ? `Upstream Mendeley API error (${statusCode}): ${trimmed}`
        : `Upstream Mendeley API error (${statusCode}).`
    );
    this.name = 'MendeleyHttpError';
    this.statusCode = statusCode;
    this.responseText = responseText;
  }
}

export interface MendeleyAuthor {
  first_name?: string;
  last_name?: string;
}

export interface MendeleyCredentials {
  clientId: string;
  clientSecret: string;
  accessToken?: string;
  refreshToken?: string;
  persistTokens?: boolean;
}

export interface MendeleyDocument {
  id: string;
  title: string;
  type: string;
  authors: MendeleyAuthor[];
  year?: number;
  abstract?: string;
  source?: string;
  identifiers?: Record<string, string>;
  keywords?: string[];
  tags?: string[];
  folder_uuids?: string[];
  file_attached: boolean;
  created?: string;
  last_modified?: string;
  starred: boolean;
  read: boolean;
  notes?: string;
  volume?: string;
  pages?: string;
  publisher?: string;
}

export interface MendeleyFolder {
  id: string;
  name: string;
  parent_id?: string | null;
  created?: string | null;
}

export function formatMendeleyCitation(doc: MendeleyDocument): string {
  let authorStr = '';
  if (doc.authors && doc.authors.length > 0) {
    const names: string[] = [];
    for (const author of doc.authors.slice(0, 3)) {
      const last = author.last_name ?? '';
      const first = author.first_name ?? '';
      if (last) {
        names.push(first ? `${last}, ${first[0]}.` : last);
      }
    }
    authorStr = names.join('; ');
    if (doc.authors.length > 3) {
      authorStr += ' et al.';
    }
  }
  const yearStr = doc.year ? `(${doc.year})` : '';
  const sourceStr = doc.source ? `. ${doc.source}` : '';
  return `${authorStr} ${yearStr}. ${doc.title}${sourceStr}`.trim();
}

export function parseDocumentFromApi(data: Record<string, unknown>): MendeleyDocument {
  return {
    id: String(data.id ?? ''),
    title: typeof data.title === 'string' ? data.title : 'Untitled',
    type: typeof data.type === 'string' ? data.type : 'unknown',
    authors: Array.isArray(data.authors) ? (data.authors as MendeleyAuthor[]) : [],
    year: typeof data.year === 'number' ? data.year : undefined,
    abstract: typeof data.abstract === 'string' ? data.abstract : undefined,
    source: typeof data.source === 'string' ? data.source : undefined,
    identifiers:
      data.identifiers && typeof data.identifiers === 'object'
        ? (data.identifiers as Record<string, string>)
        : undefined,
    keywords: Array.isArray(data.keywords) ? (data.keywords as string[]) : undefined,
    tags: Array.isArray(data.tags) ? (data.tags as string[]) : undefined,
    folder_uuids: Array.isArray(data.folder_uuids) ? (data.folder_uuids as string[]) : undefined,
    file_attached: Boolean(data.file_attached),
    created: typeof data.created === 'string' ? data.created : undefined,
    last_modified: typeof data.last_modified === 'string' ? data.last_modified : undefined,
    starred: Boolean(data.starred),
    read: Boolean(data.read),
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    volume: typeof data.volume === 'string' ? data.volume : undefined,
    pages: typeof data.pages === 'string' ? data.pages : undefined,
    publisher: typeof data.publisher === 'string' ? data.publisher : undefined,
  };
}

export function parseFolderFromApi(data: Record<string, unknown>): MendeleyFolder {
  return {
    id: String(data.id ?? ''),
    name: String(data.name ?? ''),
    parent_id: typeof data.parent_id === 'string' ? data.parent_id : null,
    created: typeof data.created === 'string' ? data.created : null,
  };
}

export function resolveMendeleyCredentials(): MendeleyCredentials {
  const clientId = process.env.MENDELEY_CLIENT_ID?.trim();
  const clientSecret = process.env.MENDELEY_CLIENT_SECRET?.trim();
  const accessToken = process.env.MENDELEY_ACCESS_TOKEN?.trim();
  const refreshToken = process.env.MENDELEY_REFRESH_TOKEN?.trim();

  if (clientId && clientSecret && (accessToken || refreshToken)) {
    return {
      clientId,
      clientSecret,
      accessToken,
      refreshToken,
      persistTokens: false,
    };
  }

  const saved = loadCredentials();
  if (saved && (saved.access_token || saved.refresh_token)) {
    return {
      clientId: saved.client_id,
      clientSecret: saved.client_secret,
      accessToken: saved.access_token,
      refreshToken: saved.refresh_token,
      persistTokens: true,
    };
  }

  throw new Error(
    'No Mendeley credentials found. Either:\n' +
      "1. Run 'npm run mendeley:auth -- login' (or authenticate in AntiSlop Docs → Sitasi → Mendeley), or\n" +
      '2. Set MENDELEY_CLIENT_ID, MENDELEY_CLIENT_SECRET, and MENDELEY_REFRESH_TOKEN environment variables.\n' +
      'Register your app at: https://dev.mendeley.com/myapps.html'
  );
}

function extractNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="?next"?/i);
    if (match) return match[1];
  }
  return null;
}

export function splitBibtexEntries(text: string): string[] {
  return text
    .split(/(?=^@)/m)
    .map((entry) => (entry.endsWith('\n') ? entry : `${entry}\n`))
    .filter((entry) => entry.trim().length > 0);
}

export class MendeleyClient {
  private credentials: MendeleyCredentials;
  private tokenGeneration = 0;
  private activeRefresh: Promise<string> | null = null;

  constructor(credentials: MendeleyCredentials) {
    this.credentials = { ...credentials };
  }

  private assertObject(payload: unknown, resourceName: string): Record<string, unknown> {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error(`Unexpected ${resourceName} response from Mendeley API.`);
    }
    return payload as Record<string, unknown>;
  }

  private assertArray(payload: unknown, resourceName: string): unknown[] {
    if (!Array.isArray(payload)) {
      throw new Error(`Unexpected ${resourceName} response from Mendeley API.`);
    }
    return payload;
  }

  async refreshAccessToken(expectedGeneration?: number): Promise<string> {
    const gen = expectedGeneration ?? this.tokenGeneration;
    if (gen !== this.tokenGeneration && this.credentials.accessToken) {
      return this.credentials.accessToken;
    }
    if (this.activeRefresh) {
      return this.activeRefresh;
    }

    this.activeRefresh = this.doRefreshAccessToken().finally(() => {
      this.activeRefresh = null;
    });
    return this.activeRefresh;
  }

  private async doRefreshAccessToken(): Promise<string> {
    if (!this.credentials.refreshToken) {
      throw new Error('No refresh token available.');
    }

    const authHeader = Buffer.from(
      `${this.credentials.clientId}:${this.credentials.clientSecret}`,
      'utf-8'
    ).toString('base64');

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.credentials.refreshToken,
    });

    const response = await fetch(MENDELEY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      throw new MendeleyHttpError(response.status, await response.text());
    }

    const data = this.assertObject(await response.json(), 'token refresh');
    const accessToken = data.access_token;
    if (typeof accessToken !== 'string' || !accessToken.trim()) {
      throw new Error('Token refresh did not return an access token.');
    }
    const refreshToken =
      typeof data.refresh_token === 'string' && data.refresh_token.trim()
        ? data.refresh_token
        : this.credentials.refreshToken;

    const previousRefreshToken = this.credentials.refreshToken;
    this.credentials.accessToken = accessToken;
    this.credentials.refreshToken = refreshToken;
    this.tokenGeneration += 1;

    if (this.credentials.persistTokens) {
      try {
        saveRefreshedTokens(
          this.credentials.clientId,
          previousRefreshToken,
          accessToken,
          refreshToken
        );
      } catch {
        console.error(
          'Warning: Refreshed Mendeley credentials could not be saved. Session can continue.'
        );
      }
    }

    return accessToken;
  }

  private async request(
    method: string,
    pathOrUrl: string,
    options?: {
      accept?: string;
      contentType?: string;
      params?: Record<string, string | number | undefined>;
      json?: unknown;
      redirect?: 'follow' | 'error' | 'manual';
    }
  ): Promise<Response> {
    if (!this.credentials.accessToken && this.credentials.refreshToken) {
      await this.refreshAccessToken();
    }
    if (!this.credentials.accessToken) {
      throw new Error("No access token available. Run 'npm run mendeley:auth -- login' first.");
    }

    const url = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl, MENDELEY_API_BASE);

    if (options?.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined) {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const buildHeaders = (): Record<string, string> => {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.credentials.accessToken}`,
        Accept: options?.accept ?? 'application/json',
      };
      if (options?.contentType) {
        headers['Content-Type'] = options.contentType;
      }
      return headers;
    };

    const generation = this.tokenGeneration;
    const body = options?.json !== undefined ? JSON.stringify(options.json) : undefined;

    let response = await fetch(url.toString(), {
      method,
      headers: buildHeaders(),
      body,
      redirect: options?.redirect ?? 'follow',
      signal: AbortSignal.timeout(30_000),
    });

    if (response.status === 401 && this.credentials.refreshToken) {
      await this.refreshAccessToken(generation);
      response = await fetch(url.toString(), {
        method,
        headers: buildHeaders(),
        body,
        redirect: options?.redirect ?? 'follow',
        signal: AbortSignal.timeout(30_000),
      });
    }

    // Allow callers that explicitly pass redirect: 'manual' to inspect 3xx Location headers
    if (options?.redirect === 'manual' && response.status >= 300 && response.status < 400) {
      return response;
    }

    if (!response.ok) {
      throw new MendeleyHttpError(response.status, await response.text());
    }
    return response;
  }

  private async getAllPages<T>(
    pathStr: string,
    resourceName: string,
    accept: string,
    params: Record<string, string | number | undefined>,
    maxItems?: number,
    parse?: (response: Response) => Promise<T[]>
  ): Promise<T[]> {
    const items: T[] = [];
    let currentUrl = pathStr;
    let pageParams: Record<string, string | number | undefined> | undefined = params;
    let pages = 0;
    const expectedHost = new URL(MENDELEY_API_BASE).host;

    while (true) {
      const response = await this.request('GET', currentUrl, { accept, params: pageParams });
      const page = parse
        ? await parse(response)
        : (this.assertArray(await response.json(), resourceName) as T[]);
      items.push(...page);
      pages += 1;

      if (maxItems !== undefined && items.length >= maxItems) {
        return items.slice(0, maxItems);
      }

      const nextUrl = extractNextLink(response.headers.get('link'));
      if (!nextUrl || page.length === 0) {
        return items;
      }

      if (maxItems === undefined && pages >= MAX_PAGES) {
        throw new Error(`Mendeley ${resourceName} exceeded ${MAX_PAGES} pages; stopping pagination.`);
      }

      if (new URL(nextUrl).host !== expectedHost) {
        throw new Error(`Unexpected ${resourceName} pagination link from Mendeley API.`);
      }

      currentUrl = nextUrl;
      pageParams = undefined;
    }
  }

  async searchLibrary(
    query: string,
    options?: {
      limit?: number;
      author?: string;
      year?: number;
      tag?: string;
      folderId?: string;
    }
  ): Promise<MendeleyDocument[]> {
    const limit = options?.limit ?? 20;
    const narrowed = Boolean(options?.author || options?.tag || options?.folderId);
    const params: Record<string, string | number | undefined> = {
      query,
      limit: narrowed ? MAX_SEARCH_PAGE_LIMIT : Math.min(limit, MAX_SEARCH_PAGE_LIMIT),
      view: 'all',
    };
    if (options?.year !== undefined) {
      params.min_year = options.year;
      params.max_year = options.year;
    }

    const data = await this.getAllPages<Record<string, unknown>>(
      '/search/documents',
      'document search',
      DOCUMENT_MEDIA_TYPE,
      params,
      narrowed ? undefined : limit
    );

    let docs = data.map(parseDocumentFromApi);
    if (options?.author) {
      const needle = options.author.toLowerCase();
      docs = docs.filter((d) =>
        d.authors.some((a) =>
          `${a.first_name ?? ''} ${a.last_name ?? ''}`.toLowerCase().includes(needle)
        )
      );
    }
    if (options?.tag) {
      const wanted = options.tag.toLowerCase();
      docs = docs.filter((d) => (d.tags ?? []).some((t) => t.toLowerCase() === wanted));
    }
    if (options?.folderId) {
      docs = docs.filter((d) => (d.folder_uuids ?? []).includes(options.folderId!));
    }
    return docs.slice(0, limit);
  }

  async getDocuments(options?: {
    folderId?: string;
    limit?: number;
    sort?: string;
    order?: string;
  }): Promise<MendeleyDocument[]> {
    const limit = options?.limit ?? 50;
    const params: Record<string, string | number | undefined> = {
      limit: Math.min(limit, MAX_PAGE_LIMIT),
      sort: options?.sort ?? 'last_modified',
      order: options?.order ?? 'desc',
      view: 'all',
    };
    if (options?.folderId) {
      params.folder_id = options.folderId;
    }

    const data = await this.getAllPages<Record<string, unknown>>(
      '/documents',
      'document list',
      DOCUMENT_MEDIA_TYPE,
      params,
      limit
    );
    return data.map(parseDocumentFromApi);
  }

  async getDocument(documentId: string): Promise<MendeleyDocument> {
    const res = await this.request('GET', `/documents/${encodeURIComponent(documentId)}`, {
      accept: DOCUMENT_MEDIA_TYPE,
      params: { view: 'all' },
    });
    return parseDocumentFromApi(this.assertObject(await res.json(), 'document'));
  }

  async getFolders(): Promise<MendeleyFolder[]> {
    const data = await this.getAllPages<Record<string, unknown>>(
      '/folders',
      'folder list',
      FOLDER_MEDIA_TYPE,
      { limit: MAX_PAGE_LIMIT }
    );
    return data.map(parseFolderFromApi);
  }

  async getFolder(folderId: string): Promise<MendeleyFolder> {
    const res = await this.request('GET', `/folders/${encodeURIComponent(folderId)}`, {
      accept: FOLDER_MEDIA_TYPE,
    });
    return parseFolderFromApi(this.assertObject(await res.json(), 'folder'));
  }

  async createFolder(
    name: string,
    parentId?: string,
    groupId?: string
  ): Promise<MendeleyFolder> {
    const payload: Record<string, unknown> = { name };
    if (parentId) payload.parent_id = parentId;
    if (groupId) payload.group_id = groupId;
    const res = await this.request('POST', '/folders', {
      accept: FOLDER_MEDIA_TYPE,
      contentType: FOLDER_MEDIA_TYPE,
      json: payload,
    });
    return parseFolderFromApi(this.assertObject(await res.json(), 'folder'));
  }

  async renameFolder(folderId: string, name: string): Promise<MendeleyFolder> {
    await this.request('PATCH', `/folders/${encodeURIComponent(folderId)}`, {
      accept: FOLDER_MEDIA_TYPE,
      contentType: FOLDER_MEDIA_TYPE,
      json: { name },
    });
    return this.getFolder(folderId);
  }

  async deleteFolder(folderId: string): Promise<{ id: string; status: string }> {
    await this.request('DELETE', `/folders/${encodeURIComponent(folderId)}`, {
      accept: FOLDER_MEDIA_TYPE,
    });
    return { id: folderId, status: 'deleted' };
  }

  async addDocumentToFolder(
    folderId: string,
    documentId: string
  ): Promise<{ folder_id: string; document_id: string; status: string }> {
    await this.request('POST', `/folders/${encodeURIComponent(folderId)}/documents`, {
      accept: DOCUMENT_MEDIA_TYPE,
      contentType: DOCUMENT_MEDIA_TYPE,
      json: { id: documentId },
    });
    return { folder_id: folderId, document_id: documentId, status: 'added' };
  }

  async removeDocumentFromFolder(
    folderId: string,
    documentId: string
  ): Promise<{ folder_id: string; document_id: string; status: string }> {
    await this.request(
      'DELETE',
      `/folders/${encodeURIComponent(folderId)}/documents/${encodeURIComponent(documentId)}`,
      { accept: DOCUMENT_MEDIA_TYPE }
    );
    return { folder_id: folderId, document_id: documentId, status: 'removed' };
  }

  async getFileContent(documentId: string): Promise<Uint8Array | null> {
    const res = await this.request('GET', '/files', {
      accept: FILE_MEDIA_TYPE,
      params: { document_id: documentId },
    });
    const files = this.assertArray(await res.json(), 'file list') as Array<Record<string, unknown>>;
    if (files.length === 0) return null;

    const fileId = String(files[0].id ?? '');
    if (!fileId) return null;

    const redirectRes = await this.request('GET', `/files/${encodeURIComponent(fileId)}`, {
      accept: FILE_MEDIA_TYPE,
      redirect: 'manual',
    });

    const downloadUrl = redirectRes.headers.get('location');
    if (!downloadUrl) {
      if (redirectRes.ok) {
        return new Uint8Array(await redirectRes.arrayBuffer());
      }
      return null;
    }

    const fileRes = await fetch(downloadUrl, { signal: AbortSignal.timeout(60_000) });
    if (!fileRes.ok) {
      throw new Error(`PDF download failed (HTTP ${fileRes.status}).`);
    }
    return new Uint8Array(await fileRes.arrayBuffer());
  }

  async searchCatalog(query: string, limit = 20): Promise<Array<Record<string, unknown>>> {
    const res = await this.request('GET', '/search/catalog', {
      accept: DOCUMENT_MEDIA_TYPE,
      params: { query, limit: Math.min(limit, 100) },
    });
    return this.assertArray(await res.json(), 'catalog search') as Array<Record<string, unknown>>;
  }

  async getCatalogDocument(options: {
    catalogId?: string;
    doi?: string;
  }): Promise<Record<string, unknown> | null> {
    if (options.doi) {
      const res = await this.request('GET', '/catalog', {
        accept: DOCUMENT_MEDIA_TYPE,
        params: { doi: options.doi, view: 'all' },
      });
      const list = this.assertArray(await res.json(), 'catalog lookup') as Array<
        Record<string, unknown>
      >;
      return list[0] ?? null;
    }
    if (options.catalogId) {
      const res = await this.request(
        'GET',
        `/catalog/${encodeURIComponent(options.catalogId)}`,
        {
          accept: DOCUMENT_MEDIA_TYPE,
          params: { view: 'all' },
        }
      );
      return this.assertObject(await res.json(), 'catalog document');
    }
    throw new Error('Either catalogId or doi must be provided.');
  }

  async addDocument(payload: {
    title: string;
    type?: string;
    authors?: MendeleyAuthor[];
    year?: number;
    source?: string;
    abstract?: string;
    identifiers?: Record<string, string>;
  }): Promise<MendeleyDocument> {
    const body: Record<string, unknown> = {
      title: payload.title,
      type: payload.type ?? 'journal',
    };
    if (payload.authors) body.authors = payload.authors;
    if (payload.year) body.year = payload.year;
    if (payload.source) body.source = payload.source;
    if (payload.abstract) body.abstract = payload.abstract;
    if (payload.identifiers) body.identifiers = payload.identifiers;

    const res = await this.request('POST', '/documents', {
      accept: DOCUMENT_MEDIA_TYPE,
      contentType: DOCUMENT_MEDIA_TYPE,
      json: body,
    });
    return parseDocumentFromApi(this.assertObject(await res.json(), 'document'));
  }

  async updateDocument(
    documentId: string,
    updates: Record<string, unknown>
  ): Promise<MendeleyDocument> {
    await this.request('PATCH', `/documents/${encodeURIComponent(documentId)}`, {
      accept: DOCUMENT_MEDIA_TYPE,
      contentType: DOCUMENT_MEDIA_TYPE,
      json: updates,
    });
    return this.getDocument(documentId);
  }

  async deleteDocument(documentId: string): Promise<{ id: string; status: string }> {
    await this.request('DELETE', `/documents/${encodeURIComponent(documentId)}`, {
      accept: DOCUMENT_MEDIA_TYPE,
    });
    return { id: documentId, status: 'deleted' };
  }

  async getAnnotations(
    documentId: string,
    limit = 50
  ): Promise<Array<Record<string, unknown>>> {
    const res = await this.request('GET', '/annotations', {
      accept: ANNOTATION_MEDIA_TYPE,
      params: { document_id: documentId, limit },
    });
    return this.assertArray(await res.json(), 'annotation list') as Array<Record<string, unknown>>;
  }

  async addNote(documentId: string, text: string): Promise<Record<string, unknown>> {
    try {
      const res = await this.request('POST', '/annotations', {
        accept: ANNOTATION_MEDIA_TYPE,
        contentType: ANNOTATION_MEDIA_TYPE,
        json: { document_id: documentId, type: 'note', text },
      });
      return this.assertObject(await res.json(), 'annotation');
    } catch (err) {
      if (!(err instanceof MendeleyHttpError) || err.statusCode !== 409) {
        throw err;
      }
      const existingRes = await this.request(
        'GET',
        `/annotations/${encodeURIComponent(documentId)}`,
        { accept: ANNOTATION_MEDIA_TYPE }
      );
      const existing = this.assertObject(await existingRes.json(), 'annotation');
      const current = typeof existing.text === 'string' ? existing.text : '';
      const combined = current ? `${current}\n\n${text}` : text;
      const patchRes = await this.request(
        'PATCH',
        `/annotations/${encodeURIComponent(documentId)}`,
        {
          accept: ANNOTATION_MEDIA_TYPE,
          contentType: ANNOTATION_MEDIA_TYPE,
          json: { text: combined },
        }
      );
      return this.assertObject(await patchRes.json(), 'annotation');
    }
  }

  async exportBibtex(options: {
    documentId?: string;
    folderId?: string;
    limit?: number;
  }): Promise<string> {
    if (options.documentId) {
      const res = await this.request(
        'GET',
        `/documents/${encodeURIComponent(options.documentId)}`,
        { accept: BIBTEX_MEDIA_TYPE }
      );
      return res.text();
    }
    if (options.folderId) {
      const entries = await this.getAllPages<string>(
        '/documents',
        'BibTeX export',
        BIBTEX_MEDIA_TYPE,
        {
          folder_id: options.folderId,
          limit: Math.min(options.limit ?? MAX_PAGE_LIMIT, MAX_PAGE_LIMIT),
        },
        options.limit,
        async (res) => splitBibtexEntries(await res.text())
      );
      return entries.join('');
    }
    throw new Error('Either documentId or folderId must be provided.');
  }

  async getProfile(): Promise<{ first_name?: string; last_name?: string; email?: string }> {
    const res = await this.request('GET', '/profiles/me', {
      accept: 'application/vnd.mendeley-profiles.2+json',
    });
    return this.assertObject(await res.json(), 'profile') as {
      first_name?: string;
      last_name?: string;
      email?: string;
    };
  }
}
