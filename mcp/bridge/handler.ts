import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  advancedGoogleScholarSearch,
  getAuthorInfo,
  googleScholarSearch,
  ScholarBlockedError,
} from '../google-scholar/search.js';
import {
  deleteCredentials,
  loadCredentials,
  saveCredentials,
  startOAuthCallbackServer,
} from '../mendeley/auth.js';
import { MendeleyClient, MendeleyHttpError, resolveMendeleyCredentials } from '../mendeley/client.js';
import { extractPdfPages } from '../mendeley/pdf.js';
import { formatDocumentSummary, getMendeleyClient, resetMendeleyClient } from '../mendeley/server.js';
import {
  AI_CONFIG_FILE,
  loadSavedAiConfig,
  maskSecret,
  saveAiConfigToDisk,
} from '../ai/config.js';
import {
  AiProvider,
  HumanizeMode,
  probeProviderModels,
  rewriteTextWithAi,
  streamRewriteTextWithAi,
} from '../ai/rewriter.js';

const LOCAL_BACKUP_DIR = path.join(os.homedir(), '.antislop-backups');

let activeOAuthPromise: Promise<{ success: boolean; error?: string }> | null = null;
let lastOAuthResult: { status: 'idle' | 'pending' | 'success' | 'error'; error?: string } = {
  status: 'idle',
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Request body must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function getMendeleyAuthSummary(): {
  configured: boolean;
  source: 'env' | 'file' | 'none';
  clientId?: string;
} {
  if (
    process.env.MENDELEY_CLIENT_ID &&
    process.env.MENDELEY_CLIENT_SECRET &&
    (process.env.MENDELEY_ACCESS_TOKEN || process.env.MENDELEY_REFRESH_TOKEN)
  ) {
    return {
      configured: true,
      source: 'env',
      clientId: process.env.MENDELEY_CLIENT_ID,
    };
  }
  const saved = loadCredentials();
  if (saved && (saved.access_token || saved.refresh_token)) {
    return {
      configured: true,
      source: 'file',
      clientId: saved.client_id,
    };
  }
  return { configured: false, source: 'none' };
}

/**
 * Handles all `/api/mcp/*` requests. Returns true if the request was handled.
 */
export async function handleMcpBridgeRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const rawUrl = req.url ?? '/';
  if (!rawUrl.startsWith('/api/mcp')) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
  const pathname = parsedUrl.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  try {
    // Health & server overview
    if (method === 'GET' && pathname === '/api/mcp/health') {
      const mendeley = getMendeleyAuthSummary();
      sendJson(res, 200, {
        ok: true,
        servers: {
          googleScholar: { available: true },
          mendeley: {
            available: true,
            configured: mendeley.configured,
            source: mendeley.source,
            oauthState: lastOAuthResult,
          },
        },
      });
      return true;
    }

    // --- GOOGLE SCHOLAR ENDPOINTS ---
    if (method === 'POST' && pathname === '/api/mcp/scholar/search') {
      const body = await readJsonBody(req);
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      if (!query) {
        sendJson(res, 400, { error: 'query is required.' });
        return true;
      }
      const author = typeof body.author === 'string' && body.author.trim() ? body.author.trim() : undefined;
      const yearStart = typeof body.yearStart === 'number' && Number.isFinite(body.yearStart) ? body.yearStart : undefined;
      const yearEnd = typeof body.yearEnd === 'number' && Number.isFinite(body.yearEnd) ? body.yearEnd : undefined;
      const numResults =
        typeof body.numResults === 'number' && Number.isFinite(body.numResults)
          ? Math.max(1, Math.min(20, Math.round(body.numResults)))
          : 5;

      const hasAdvanced = Boolean(author || yearStart !== undefined || yearEnd !== undefined);
      const yearRange: [number, number] | undefined =
        yearStart !== undefined || yearEnd !== undefined
          ? [yearStart ?? 1900, yearEnd ?? new Date().getFullYear()]
          : undefined;

      const results = hasAdvanced
        ? await advancedGoogleScholarSearch(query, author, yearRange, numResults)
        : await googleScholarSearch(query, numResults);

      sendJson(res, 200, { results });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/scholar/author') {
      const body = await readJsonBody(req);
      const authorName = typeof body.authorName === 'string' ? body.authorName.trim() : '';
      if (!authorName) {
        sendJson(res, 400, { error: 'authorName is required.' });
        return true;
      }
      const author = await getAuthorInfo(authorName);
      sendJson(res, 200, { author });
      return true;
    }

    // --- MENDELEY AUTH ENDPOINTS ---
    if (method === 'GET' && pathname === '/api/mcp/mendeley/status') {
      const summary = getMendeleyAuthSummary();
      let profileName: string | undefined;
      let profileError: string | undefined;
      if (summary.configured) {
        try {
          const client = new MendeleyClient(resolveMendeleyCredentials());
          const profile = await client.getProfile();
          profileName = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || undefined;
        } catch (err) {
          profileError = err instanceof Error ? err.message : String(err);
        }
      }
      sendJson(res, 200, {
        ...summary,
        profileName,
        profileError,
        oauthState: lastOAuthResult,
      });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/auth/start') {
      const body = await readJsonBody(req);
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';
      const port = typeof body.port === 'number' && Number.isFinite(body.port) ? body.port : 8585;

      if (!clientId || !clientSecret) {
        sendJson(res, 400, { error: 'clientId and clientSecret are required.' });
        return true;
      }

      if (activeOAuthPromise && lastOAuthResult.status === 'pending') {
        sendJson(res, 409, {
          error: 'An OAuth login flow is already waiting for callback on port ' + port + '.',
        });
        return true;
      }

      const { authUrl, waitForResult } = await startOAuthCallbackServer({
        clientId,
        clientSecret,
        port,
      });

      lastOAuthResult = { status: 'pending' };
      activeOAuthPromise = waitForResult.then((result) => {
        if (result.success) {
          resetMendeleyClient();
          lastOAuthResult = { status: 'success' };
        } else {
          lastOAuthResult = { status: 'error', error: result.error };
        }
        activeOAuthPromise = null;
        return result;
      });

      sendJson(res, 200, { authUrl, redirectUri: `http://localhost:${port}/callback` });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/auth/token') {
      const body = await readJsonBody(req);
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';
      const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
      const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';

      if (!clientId || !clientSecret || (!accessToken && !refreshToken)) {
        sendJson(res, 400, {
          error: 'clientId, clientSecret, and at least refreshToken or accessToken are required.',
        });
        return true;
      }

      saveCredentials({
        clientId,
        clientSecret,
        accessToken,
        refreshToken,
      });
      resetMendeleyClient();
      lastOAuthResult = { status: 'success' };
      sendJson(res, 200, { saved: true });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/auth/logout') {
      deleteCredentials();
      resetMendeleyClient();
      lastOAuthResult = { status: 'idle' };
      sendJson(res, 200, { loggedOut: true });
      return true;
    }

    // --- MENDELEY LIBRARY & CATALOG ENDPOINTS ---
    if (method === 'GET' && pathname === '/api/mcp/mendeley/folders') {
      const folders = await getMendeleyClient().getFolders();
      sendJson(res, 200, { folders });
      return true;
    }

    if (method === 'GET' && pathname === '/api/mcp/mendeley/documents') {
      const folderId = parsedUrl.searchParams.get('folderId') || undefined;
      const limit = Number.parseInt(parsedUrl.searchParams.get('limit') ?? '50', 10) || 50;
      const sort = parsedUrl.searchParams.get('sort') || 'last_modified';
      const docs = await getMendeleyClient().getDocuments({ folderId, limit, sort });
      sendJson(res, 200, { documents: docs.map(formatDocumentSummary) });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/search-library') {
      const body = await readJsonBody(req);
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      if (!query) {
        sendJson(res, 400, { error: 'query is required.' });
        return true;
      }
      const docs = await getMendeleyClient().searchLibrary(query, {
        limit: typeof body.limit === 'number' ? body.limit : 20,
        author: typeof body.author === 'string' && body.author.trim() ? body.author.trim() : undefined,
        year: typeof body.year === 'number' ? body.year : undefined,
        tag: typeof body.tag === 'string' && body.tag.trim() ? body.tag.trim() : undefined,
        folderId: typeof body.folderId === 'string' && body.folderId.trim() ? body.folderId.trim() : undefined,
      });
      sendJson(res, 200, { documents: docs.map(formatDocumentSummary) });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/search-catalog') {
      const body = await readJsonBody(req);
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      if (!query) {
        sendJson(res, 400, { error: 'query is required.' });
        return true;
      }
      const limit = typeof body.limit === 'number' ? body.limit : 20;
      const results = await getMendeleyClient().searchCatalog(query, limit);
      const formatted = results.map((item) => {
        const authors = Array.isArray(item.authors)
          ? (item.authors as Array<Record<string, unknown>>).map(
              (a) => `${a.last_name ?? ''}, ${a.first_name ?? ''}`
            )
          : [];
        return {
          catalog_id: item.id ?? null,
          title: item.title ?? null,
          authors,
          year: item.year ?? null,
          source: item.source ?? null,
          identifiers: item.identifiers ?? null,
          abstract: typeof item.abstract === 'string' ? item.abstract.slice(0, 350) : null,
        };
      });
      sendJson(res, 200, { results: formatted });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/doi') {
      const body = await readJsonBody(req);
      const doi = typeof body.doi === 'string' ? body.doi.trim() : '';
      if (!doi) {
        sendJson(res, 400, { error: 'doi is required.' });
        return true;
      }
      const item = await getMendeleyClient().getCatalogDocument({ doi });
      sendJson(res, 200, { result: item });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/export-bibtex') {
      const body = await readJsonBody(req);
      const documentId =
        typeof body.documentId === 'string' && body.documentId.trim()
          ? body.documentId.trim()
          : undefined;
      const folderId =
        typeof body.folderId === 'string' && body.folderId.trim()
          ? body.folderId.trim()
          : undefined;
      const limit = typeof body.limit === 'number' ? body.limit : undefined;
      const bibtex = await getMendeleyClient().exportBibtex({ documentId, folderId, limit });
      sendJson(res, 200, { bibtex });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/add-document') {
      const body = await readJsonBody(req);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title) {
        sendJson(res, 400, { error: 'title is required.' });
        return true;
      }
      const doc = await getMendeleyClient().addDocument({
        title,
        type: typeof body.type === 'string' ? body.type : 'journal',
        authors: Array.isArray(body.authors)
          ? (body.authors as Array<{ first_name?: string; last_name?: string }>)
          : undefined,
        year: typeof body.year === 'number' ? body.year : undefined,
        source: typeof body.source === 'string' ? body.source : undefined,
        abstract: typeof body.abstract === 'string' ? body.abstract : undefined,
        identifiers:
          body.identifiers && typeof body.identifiers === 'object'
            ? (body.identifiers as Record<string, string>)
            : undefined,
      });
      sendJson(res, 200, { document: formatDocumentSummary(doc) });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/annotations') {
      const body = await readJsonBody(req);
      const documentId = typeof body.documentId === 'string' ? body.documentId.trim() : '';
      if (!documentId) {
        sendJson(res, 400, { error: 'documentId is required.' });
        return true;
      }
      const limit = typeof body.limit === 'number' ? body.limit : 50;
      const raw = await getMendeleyClient().getAnnotations(documentId, limit);
      const annotations = raw.map((a) => {
        const positions = Array.isArray(a.positions) ? a.positions : [];
        const pages = Array.from(
          new Set(
            positions
              .map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>).page : undefined))
              .filter((p): p is number => typeof p === 'number' && Number.isInteger(p))
          )
        ).sort((x, y) => x - y);
        return {
          id: a.id ?? null,
          type: a.type ?? null,
          text: typeof a.text === 'string' ? a.text : null,
          color: a.color ?? null,
          pages,
          created: a.created ?? null,
        };
      });
      sendJson(res, 200, { annotations });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/mendeley/document-text') {
      const body = await readJsonBody(req);
      const documentId = typeof body.documentId === 'string' ? body.documentId.trim() : '';
      if (!documentId) {
        sendJson(res, 400, { error: 'documentId is required.' });
        return true;
      }
      const bytes = await getMendeleyClient().getFileContent(documentId);
      if (!bytes) {
        sendJson(res, 200, { fileAvailable: false, pageCount: 0, text: '' });
        return true;
      }
      const { pageCount, pages } = await extractPdfPages(bytes);
      const start =
        typeof body.pageStart === 'number' && body.pageStart >= 1 ? body.pageStart : 1;
      const end =
        typeof body.pageEnd === 'number' && body.pageEnd >= start
          ? Math.min(body.pageEnd, pageCount)
          : pageCount;
      const selected = pages.slice(start - 1, end).join('\n\n').trim();
      sendJson(res, 200, {
        fileAvailable: true,
        pageCount,
        pageStart: start,
        pageEnd: end,
        text: selected.slice(0, 200_000),
      });
      return true;
    }

    // --- AI REWRITER / PARAPHRASER ENDPOINTS ---
    if (method === 'POST' && pathname === '/api/mcp/ai/rewrite') {
      const body = await readJsonBody(req);
      const text = typeof body.text === 'string' ? body.text : '';
      const provider = (typeof body.provider === 'string' ? body.provider : 'gemini') as AiProvider;
      const mode = (typeof body.mode === 'string' ? body.mode : 'anti_slop') as HumanizeMode;

      if (!text.trim()) {
        sendJson(res, 400, { error: 'text is required.' });
        return true;
      }

      const diagnosticContext =
        body.diagnosticContext && typeof body.diagnosticContext === 'object'
          ? (body.diagnosticContext as {
              title: string;
              message: string;
              surroundingContext?: string;
            })
          : undefined;

      const result = await rewriteTextWithAi({
        text,
        mode,
        provider,
        model: typeof body.model === 'string' ? body.model : undefined,
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        documentType: typeof body.documentType === 'string' ? body.documentType : undefined,
        instruction: typeof body.instruction === 'string' ? body.instruction : undefined,
        diagnosticContext,
      });
      sendJson(res, 200, result);
      return true;
    }

    // Streaming SSE rewrite endpoint for live token-by-token Humanizer UX
    if (method === 'POST' && pathname === '/api/mcp/ai/rewrite-stream') {
      const body = await readJsonBody(req);
      const text = typeof body.text === 'string' ? body.text : '';
      const provider = (typeof body.provider === 'string' ? body.provider : 'gemini') as AiProvider;
      const mode = (typeof body.mode === 'string' ? body.mode : 'anti_slop') as HumanizeMode;

      if (!text.trim()) {
        sendJson(res, 400, { error: 'text is required.' });
        return true;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });

      const writeEvent = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      try {
        const result = await streamRewriteTextWithAi(
          {
            text,
            mode,
            provider,
            model: typeof body.model === 'string' ? body.model : undefined,
            baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
            apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
            documentType: typeof body.documentType === 'string' ? body.documentType : undefined,
            instruction: typeof body.instruction === 'string' ? body.instruction : undefined,
          },
          (delta) => writeEvent('chunk', { delta })
        );
        writeEvent('done', result);
      } catch (err) {
        writeEvent('error', { error: err instanceof Error ? err.message : String(err) });
      } finally {
        res.end();
      }
      return true;
    }

    // --- SECURE LOCAL AI CONFIG (saved to ~/.config/antislop-docs/ai-config.json) ---
    if (method === 'GET' && pathname === '/api/mcp/ai/config') {
      const saved = loadSavedAiConfig();
      const provider = saved?.provider ?? 'gemini';
      const rawKey = saved?.apiKeys?.[provider] ?? '';
      sendJson(res, 200, {
        hasSavedConfig: Boolean(saved),
        configFile: AI_CONFIG_FILE,
        provider,
        model: saved?.model ?? '',
        baseUrl: saved?.baseUrl ?? '',
        defaultMode: saved?.defaultMode ?? 'anti_slop',
        hasApiKey: Boolean(rawKey),
        maskedApiKey: maskSecret(rawKey),
        savedProviders: Object.entries(saved?.apiKeys ?? {})
          .filter(([, v]) => Boolean(v))
          .map(([k]) => k),
      });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/ai/config') {
      const body = await readJsonBody(req);
      const provider = (typeof body.provider === 'string' ? body.provider : 'gemini') as AiProvider;
      const saved = saveAiConfigToDisk({
        provider,
        model: typeof body.model === 'string' ? body.model : '',
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : '',
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        defaultMode: typeof body.defaultMode === 'string' ? (body.defaultMode as HumanizeMode) : undefined,
      });
      const rawKey = saved.apiKeys?.[provider] ?? '';
      sendJson(res, 200, {
        saved: true,
        configFile: AI_CONFIG_FILE,
        hasApiKey: Boolean(rawKey),
        maskedApiKey: maskSecret(rawKey),
      });
      return true;
    }

    // --- PDF EXTRACTION (for .pdf import & Mendeley similarity checks) ---
    if (method === 'POST' && pathname === '/api/mcp/pdf/extract') {
      const body = await readJsonBody(req);
      const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      if (!base64) {
        sendJson(res, 400, { error: 'base64 PDF payload is required.' });
        return true;
      }
      const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
      const { pageCount, pages } = await extractPdfPages(bytes);
      const fullText = pages
        .map((p) => p.trim())
        .filter(Boolean)
        .join('\n\n');
      sendJson(res, 200, { pageCount, pages, fullText });
      return true;
    }

    // --- LOCAL AUTO-BACKUP (~/.antislop-backups/) ---
    if (method === 'POST' && pathname === '/api/mcp/backup/save') {
      const body = await readJsonBody(req);
      const projectId =
        typeof body.projectId === 'string'
          ? body.projectId.replace(/[^A-Za-z0-9_-]/g, '_')
          : 'project';
      const title = typeof body.title === 'string' ? body.title : 'Dokumen';
      const payload = body.document;
      if (!payload || typeof payload !== 'object') {
        sendJson(res, 400, { error: 'document payload is required.' });
        return true;
      }
      fs.mkdirSync(LOCAL_BACKUP_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `${projectId}__${stamp}.json`;
      const fullPath = path.join(LOCAL_BACKUP_DIR, fileName);
      fs.writeFileSync(
        fullPath,
        JSON.stringify({ savedAt: new Date().toISOString(), title, document: payload }, null, 2),
        'utf-8'
      );

      // Keep at most 20 backups per project to prevent unbounded disk growth
      const sameProjectFiles = fs
        .readdirSync(LOCAL_BACKUP_DIR)
        .filter((f) => f.startsWith(`${projectId}__`) && f.endsWith('.json'))
        .sort()
        .reverse();
      for (const oldFile of sameProjectFiles.slice(20)) {
        try {
          fs.unlinkSync(path.join(LOCAL_BACKUP_DIR, oldFile));
        } catch {
          // ignore
        }
      }

      sendJson(res, 200, {
        saved: true,
        fileName,
        backupDir: LOCAL_BACKUP_DIR,
      });
      return true;
    }

    if (method === 'GET' && pathname === '/api/mcp/backup/list') {
      fs.mkdirSync(LOCAL_BACKUP_DIR, { recursive: true });
      const files = fs
        .readdirSync(LOCAL_BACKUP_DIR)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, 30)
        .map((fileName) => {
          const full = path.join(LOCAL_BACKUP_DIR, fileName);
          const stat = fs.statSync(full);
          return {
            fileName,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          };
        });
      sendJson(res, 200, { backupDir: LOCAL_BACKUP_DIR, files });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/backup/load') {
      const body = await readJsonBody(req);
      const fileName = typeof body.fileName === 'string' ? path.basename(body.fileName) : '';
      if (!fileName || !fileName.endsWith('.json')) {
        sendJson(res, 400, { error: 'Valid backup fileName is required.' });
        return true;
      }
      const full = path.join(LOCAL_BACKUP_DIR, fileName);
      if (!fs.existsSync(full)) {
        sendJson(res, 404, { error: 'Backup file not found.' });
        return true;
      }
      const parsed = JSON.parse(fs.readFileSync(full, 'utf-8')) as Record<string, unknown>;
      sendJson(res, 200, parsed);
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/ai/models') {
      const body = await readJsonBody(req);
      const provider = (typeof body.provider === 'string' ? body.provider : 'ollama') as AiProvider;
      const result = await probeProviderModels({
        provider,
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      });
      sendJson(res, 200, result);
      return true;
    }

    // --- SECURE LOCAL AI CONFIG (saved to ~/.config/antislop-docs/ai-config.json) ---
    if (method === 'GET' && pathname === '/api/mcp/ai/config') {
      const saved = loadSavedAiConfig();
      const provider = saved?.provider ?? 'gemini';
      const rawKey = saved?.apiKeys?.[provider] ?? '';
      sendJson(res, 200, {
        hasSavedConfig: Boolean(saved),
        configFile: AI_CONFIG_FILE,
        provider,
        model: saved?.model ?? '',
        baseUrl: saved?.baseUrl ?? '',
        defaultMode: saved?.defaultMode ?? 'anti_slop',
        hasApiKey: Boolean(rawKey),
        maskedApiKey: maskSecret(rawKey),
        savedProviders: Object.entries(saved?.apiKeys ?? {})
          .filter(([, v]) => Boolean(v))
          .map(([k]) => k),
      });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/ai/config') {
      const body = await readJsonBody(req);
      const provider = (typeof body.provider === 'string' ? body.provider : 'gemini') as AiProvider;
      const saved = saveAiConfigToDisk({
        provider,
        model: typeof body.model === 'string' ? body.model : '',
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : '',
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        defaultMode: typeof body.defaultMode === 'string' ? (body.defaultMode as HumanizeMode) : undefined,
      });
      const rawKey = saved.apiKeys?.[provider] ?? '';
      sendJson(res, 200, {
        saved: true,
        configFile: AI_CONFIG_FILE,
        hasApiKey: Boolean(rawKey),
        maskedApiKey: maskSecret(rawKey),
      });
      return true;
    }

    // --- PDF EXTRACTION (for .pdf import & Mendeley similarity checks) ---
    if (method === 'POST' && pathname === '/api/mcp/pdf/extract') {
      const body = await readJsonBody(req);
      const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      if (!base64) {
        sendJson(res, 400, { error: 'base64 PDF payload is required.' });
        return true;
      }
      const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
      const { pageCount, pages } = await extractPdfPages(bytes);
      const fullText = pages
        .map((p) => p.trim())
        .filter(Boolean)
        .join('\n\n');
      sendJson(res, 200, { pageCount, pages, fullText });
      return true;
    }

    // --- LOCAL AUTO-BACKUP (~/.antislop-backups/) ---
    if (method === 'POST' && pathname === '/api/mcp/backup/save') {
      const body = await readJsonBody(req);
      const projectId =
        typeof body.projectId === 'string'
          ? body.projectId.replace(/[^A-Za-z0-9_-]/g, '_')
          : 'project';
      const title = typeof body.title === 'string' ? body.title : 'Dokumen';
      const payload = body.document;
      if (!payload || typeof payload !== 'object') {
        sendJson(res, 400, { error: 'document payload is required.' });
        return true;
      }
      fs.mkdirSync(LOCAL_BACKUP_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `${projectId}__${stamp}.json`;
      const fullPath = path.join(LOCAL_BACKUP_DIR, fileName);
      fs.writeFileSync(
        fullPath,
        JSON.stringify({ savedAt: new Date().toISOString(), title, document: payload }, null, 2),
        'utf-8'
      );

      // Keep at most 20 backups per project to prevent unbounded disk growth
      const sameProjectFiles = fs
        .readdirSync(LOCAL_BACKUP_DIR)
        .filter((f) => f.startsWith(`${projectId}__`) && f.endsWith('.json'))
        .sort()
        .reverse();
      for (const oldFile of sameProjectFiles.slice(20)) {
        try {
          fs.unlinkSync(path.join(LOCAL_BACKUP_DIR, oldFile));
        } catch {
          // ignore
        }
      }

      sendJson(res, 200, {
        saved: true,
        fileName,
        backupDir: LOCAL_BACKUP_DIR,
      });
      return true;
    }

    if (method === 'GET' && pathname === '/api/mcp/backup/list') {
      fs.mkdirSync(LOCAL_BACKUP_DIR, { recursive: true });
      const files = fs
        .readdirSync(LOCAL_BACKUP_DIR)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, 30)
        .map((fileName) => {
          const full = path.join(LOCAL_BACKUP_DIR, fileName);
          const stat = fs.statSync(full);
          return {
            fileName,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          };
        });
      sendJson(res, 200, { backupDir: LOCAL_BACKUP_DIR, files });
      return true;
    }

    if (method === 'POST' && pathname === '/api/mcp/backup/load') {
      const body = await readJsonBody(req);
      const fileName = typeof body.fileName === 'string' ? path.basename(body.fileName) : '';
      if (!fileName || !fileName.endsWith('.json')) {
        sendJson(res, 400, { error: 'Valid backup fileName is required.' });
        return true;
      }
      const full = path.join(LOCAL_BACKUP_DIR, fileName);
      if (!fs.existsSync(full)) {
        sendJson(res, 404, { error: 'Backup file not found.' });
        return true;
      }
      const parsed = JSON.parse(fs.readFileSync(full, 'utf-8')) as Record<string, unknown>;
      sendJson(res, 200, parsed);
      return true;
    }

    sendJson(res, 404, { error: `Unknown MCP bridge route: ${method} ${pathname}` });
    return true;
  } catch (err) {
    if (err instanceof ScholarBlockedError) {
      sendJson(res, 429, { error: err.message, blocked: true });
      return true;
    }
    if (err instanceof MendeleyHttpError) {
      sendJson(res, err.statusCode, { error: err.message });
      return true;
    }
    sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    return true;
  }
}
