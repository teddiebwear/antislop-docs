import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  formatMendeleyCitation,
  MendeleyClient,
  MendeleyDocument,
  MendeleyFolder,
  resolveMendeleyCredentials,
} from './client.js';
import { computeBoundedPageOffsets, extractPdfPages, searchPdfPages } from './pdf.js';

function envOutputLimit(name: string, defaultValue: number, allowZero = false): number {
  const raw = process.env[name];
  if (raw === undefined) return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || (!allowZero && parsed === 0)) {
    throw new Error(
      `${name} must be ${allowZero ? 'an integer >= 0' : 'a positive integer'}.`
    );
  }
  return parsed;
}

const MAX_EMBEDDED_FILE_BYTES = envOutputLimit(
  'MENDELEY_MCP_MAX_FILE_BYTES',
  10 * 1024 * 1024,
  true
);
const MAX_EXTRACTED_TEXT_CHARS = envOutputLimit('MENDELEY_MCP_MAX_TEXT_CHARS', 200_000);

let sharedClient: MendeleyClient | null = null;

export function resetMendeleyClient(): void {
  sharedClient = null;
}

export function getMendeleyClient(): MendeleyClient {
  if (!sharedClient) {
    const creds = resolveMendeleyCredentials();
    sharedClient = new MendeleyClient(creds);
  }
  return sharedClient;
}

function truncate(text?: string, limit = 500): string | null {
  if (!text) return null;
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

export function formatDocumentSummary(doc: MendeleyDocument): Record<string, unknown> {
  return {
    id: doc.id,
    title: doc.title,
    authors: doc.authors.map((a) => `${a.last_name ?? ''}, ${a.first_name ?? ''}`),
    year: doc.year ?? null,
    type: doc.type,
    source: doc.source ?? null,
    abstract: truncate(doc.abstract),
    identifiers: doc.identifiers ?? null,
    keywords: doc.keywords ?? null,
    tags: doc.tags ?? null,
    has_pdf: doc.file_attached,
    starred: doc.starred,
    read: doc.read,
    notes: truncate(doc.notes),
    volume: doc.volume ?? null,
    pages: doc.pages ?? null,
    publisher: doc.publisher ?? null,
    citation: formatMendeleyCitation(doc),
  };
}

function folderPayload(folder: MendeleyFolder): Record<string, unknown> {
  return {
    id: folder.id,
    name: folder.name,
    parent_id: folder.parent_id ?? null,
    created: folder.created ?? null,
  };
}

function formatAnnotation(annotation: Record<string, unknown>): Record<string, unknown> {
  const positions = Array.isArray(annotation.positions) ? annotation.positions : [];
  const pages = Array.from(
    new Set(
      positions
        .map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>).page : undefined))
        .filter((p): p is number => typeof p === 'number' && Number.isInteger(p))
    )
  ).sort((a, b) => a - b);

  return {
    id: annotation.id ?? null,
    type: annotation.type ?? null,
    text: annotation.text ?? null,
    color: annotation.color ?? null,
    pages,
    created: annotation.created ?? null,
    last_modified: annotation.last_modified ?? null,
  };
}

function sanitizeFilename(name: string, defaultStem: string): string {
  let cleaned = name.replace(/[^\w.-]+/g, '_').replace(/^[._]+|[._]+$/g, '');
  if (!cleaned) cleaned = defaultStem;
  if (!cleaned.toLowerCase().endsWith('.pdf')) cleaned = `${cleaned}.pdf`;
  return cleaned;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function jsonText(payload: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
  };
}

function jsonError(err: unknown) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify({ error: errorMessage(err) }) }],
  };
}

async function resolveDocumentMetadata(
  client: MendeleyClient,
  documentId: string
): Promise<Record<string, unknown>> {
  try {
    const doc = await client.getDocument(documentId);
    return {
      document_id: doc.id,
      title: doc.title,
      year: doc.year ?? null,
      source: doc.source ?? null,
      identifiers: doc.identifiers ?? null,
      lookup_source: 'library',
    };
  } catch {
    // fallback to catalog
  }

  try {
    const catalogDoc = await client.getCatalogDocument({ catalogId: documentId });
    if (catalogDoc) {
      return {
        document_id: catalogDoc.id ?? documentId,
        title: catalogDoc.title ?? null,
        year: catalogDoc.year ?? null,
        source: catalogDoc.source ?? null,
        identifiers: catalogDoc.identifiers ?? null,
        lookup_source: 'catalog',
      };
    }
  } catch {
    // ignore
  }

  return {
    document_id: documentId,
    title: null,
    year: null,
    source: null,
    identifiers: null,
    lookup_source: 'unknown',
  };
}

const AuthorSchema = z.object({
  first_name: z.string().optional(),
  last_name: z.string().optional(),
});

export function createMendeleyServer(): McpServer {
  const server = new McpServer({
    name: 'mendeley',
    version: '0.9.0-ts',
  });

  server.registerTool(
    'mendeley_search_library',
    {
      title: 'Search Library',
      description:
        'Search the authenticated Mendeley library by title, authors, abstract, or notes and return concise document metadata, citation text, and PDF availability.',
      inputSchema: {
        query: z.string().min(1).describe('Search query'),
        limit: z.number().int().min(1).max(200).default(20),
        author: z.string().optional().describe('Optional author name filter'),
        year: z.number().int().optional().describe('Optional publication year filter'),
        tag: z.string().optional().describe('Optional exact tag filter (case-insensitive)'),
        folder_id: z.string().optional().describe('Optional folder ID filter'),
      },
    },
    async ({ query, limit, author, year, tag, folder_id }) => {
      try {
        const client = getMendeleyClient();
        const docs = await client.searchLibrary(query.trim(), {
          limit,
          author: author?.trim() || undefined,
          year,
          tag: tag?.trim() || undefined,
          folderId: folder_id?.trim() || undefined,
        });
        return jsonText(docs.map(formatDocumentSummary));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_get_document',
    {
      title: 'Get Document',
      description: 'Fetch full metadata for one library document by ID.',
      inputSchema: {
        document_id: z.string().min(1),
      },
    },
    async ({ document_id }) => {
      try {
        const doc = await getMendeleyClient().getDocument(document_id.trim());
        return jsonText({
          id: doc.id,
          title: doc.title,
          authors: doc.authors,
          year: doc.year ?? null,
          type: doc.type,
          source: doc.source ?? null,
          abstract: doc.abstract ?? null,
          identifiers: doc.identifiers ?? null,
          keywords: doc.keywords ?? null,
          tags: doc.tags ?? null,
          has_pdf: doc.file_attached,
          created: doc.created ?? null,
          last_modified: doc.last_modified ?? null,
          citation: formatMendeleyCitation(doc),
        });
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_list_documents',
    {
      title: 'List Documents',
      description: 'List documents from your Mendeley library, optionally filtered by folder.',
      inputSchema: {
        folder_id: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(50),
        sort_by: z.enum(['last_modified', 'created', 'title']).default('last_modified'),
      },
    },
    async ({ folder_id, limit, sort_by }) => {
      try {
        const docs = await getMendeleyClient().getDocuments({
          folderId: folder_id?.trim() || undefined,
          limit,
          sort: sort_by,
        });
        return jsonText(docs.map(formatDocumentSummary));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_list_folders',
    {
      title: 'List Folders',
      description: 'List all folders/collections in the authenticated Mendeley library.',
      inputSchema: {},
    },
    async () => {
      try {
        const folders = await getMendeleyClient().getFolders();
        return jsonText(
          folders.map((f) => ({ id: f.id, name: f.name, parent_id: f.parent_id ?? null }))
        );
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_create_folder',
    {
      title: 'Create Folder',
      description: 'Create a new folder in the personal library or in a group context.',
      inputSchema: {
        name: z.string().min(1),
        parent_id: z.string().optional(),
        group_id: z.string().optional(),
      },
    },
    async ({ name, parent_id, group_id }) => {
      try {
        const folder = await getMendeleyClient().createFolder(
          name.trim(),
          parent_id?.trim() || undefined,
          group_id?.trim() || undefined
        );
        return jsonText(folderPayload(folder));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_rename_folder',
    {
      title: 'Rename Folder',
      description: 'Rename an existing folder and return its updated state.',
      inputSchema: {
        folder_id: z.string().min(1),
        name: z.string().min(1),
      },
    },
    async ({ folder_id, name }) => {
      try {
        const folder = await getMendeleyClient().renameFolder(folder_id.trim(), name.trim());
        return jsonText(folderPayload(folder));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_delete_folder',
    {
      title: 'Delete Folder',
      description: 'Delete an existing folder and return confirmation.',
      inputSchema: {
        folder_id: z.string().min(1),
      },
    },
    async ({ folder_id }) => {
      try {
        const result = await getMendeleyClient().deleteFolder(folder_id.trim());
        return jsonText(result);
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_add_document_to_folder',
    {
      title: 'Add Document To Folder',
      description: 'Add an existing library document to an existing folder.',
      inputSchema: {
        folder_id: z.string().min(1),
        document_id: z.string().min(1),
      },
    },
    async ({ folder_id, document_id }) => {
      try {
        const result = await getMendeleyClient().addDocumentToFolder(
          folder_id.trim(),
          document_id.trim()
        );
        return jsonText(result);
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_remove_document_from_folder',
    {
      title: 'Remove Document From Folder',
      description: 'Remove a document from a folder without deleting it from the library.',
      inputSchema: {
        folder_id: z.string().min(1),
        document_id: z.string().min(1),
      },
    },
    async ({ folder_id, document_id }) => {
      try {
        const result = await getMendeleyClient().removeDocumentFromFolder(
          folder_id.trim(),
          document_id.trim()
        );
        return jsonText(result);
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_search_catalog',
    {
      title: 'Search Catalog',
      description: "Search Mendeley's global catalog (100M+ papers).",
      inputSchema: {
        query: z.string().min(1),
        limit: z.number().int().min(1).max(100).default(20),
      },
    },
    async ({ query, limit }) => {
      try {
        const results = await getMendeleyClient().searchCatalog(query.trim(), limit);
        const formatted = results.map((item) => {
          const authors = Array.isArray(item.authors)
            ? (item.authors as Array<Record<string, unknown>>).map(
                (a) => `${a.last_name ?? ''}, ${a.first_name ?? ''}`
              )
            : [];
          const abs = typeof item.abstract === 'string' ? item.abstract : null;
          return {
            catalog_id: item.id ?? null,
            title: item.title ?? null,
            authors,
            year: item.year ?? null,
            source: item.source ?? null,
            identifiers: item.identifiers ?? null,
            abstract: abs ? `${abs.slice(0, 300)}...` : null,
          };
        });
        return jsonText(formatted);
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_get_by_doi',
    {
      title: 'Get By DOI',
      description: 'Look up a paper by its DOI in the Mendeley catalog.',
      inputSchema: {
        doi: z.string().min(1),
      },
    },
    async ({ doi }) => {
      try {
        const result = await getMendeleyClient().getCatalogDocument({ doi: doi.trim() });
        if (!result) {
          return jsonText({ error: `No paper found with DOI: ${doi}` });
        }
        return jsonText({
          catalog_id: result.id ?? null,
          title: result.title ?? null,
          authors: result.authors ?? [],
          year: result.year ?? null,
          source: result.source ?? null,
          abstract: result.abstract ?? null,
          identifiers: result.identifiers ?? null,
          keywords: result.keywords ?? null,
          link: result.link ?? null,
        });
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_add_document',
    {
      title: 'Add Document',
      description: 'Create a new library entry in Mendeley from supplied bibliographic metadata.',
      inputSchema: {
        title: z.string().min(1),
        doc_type: z.string().default('journal'),
        authors: z.array(AuthorSchema).optional(),
        year: z.number().int().optional(),
        source: z.string().optional(),
        abstract: z.string().optional(),
        identifiers: z.record(z.string(), z.string()).optional(),
      },
    },
    async ({ title, doc_type, authors, year, source, abstract, identifiers }) => {
      try {
        const doc = await getMendeleyClient().addDocument({
          title: title.trim(),
          type: doc_type,
          authors,
          year,
          source,
          abstract,
          identifiers,
        });
        return jsonText(formatDocumentSummary(doc));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_update_document',
    {
      title: 'Update Document',
      description: 'Update fields on an existing library document.',
      inputSchema: {
        document_id: z.string().min(1),
        title: z.string().optional(),
        doc_type: z.string().optional(),
        authors: z.array(AuthorSchema).optional(),
        year: z.number().int().optional(),
        source: z.string().optional(),
        abstract: z.string().optional(),
        identifiers: z.record(z.string(), z.string()).optional(),
        tags: z.array(z.string().min(1)).optional(),
        keywords: z.array(z.string().min(1)).optional(),
      },
    },
    async ({
      document_id,
      title,
      doc_type,
      authors,
      year,
      source,
      abstract,
      identifiers,
      tags,
      keywords,
    }) => {
      try {
        const updates: Record<string, unknown> = {};
        if (title !== undefined) updates.title = title;
        if (doc_type !== undefined) updates.type = doc_type;
        if (authors !== undefined) updates.authors = authors;
        if (year !== undefined) updates.year = year;
        if (source !== undefined) updates.source = source;
        if (abstract !== undefined) updates.abstract = abstract;
        if (identifiers !== undefined) updates.identifiers = identifiers;
        if (tags !== undefined) updates.tags = tags.map((t) => t.trim());
        if (keywords !== undefined) updates.keywords = keywords.map((k) => k.trim());
        if (Object.keys(updates).length === 0) {
          throw new Error('At least one field to update must be provided.');
        }
        const doc = await getMendeleyClient().updateDocument(document_id.trim(), updates);
        return jsonText(formatDocumentSummary(doc));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_delete_document',
    {
      title: 'Delete Document',
      description:
        'Permanently delete a document from your Mendeley library. Confirm with the user before calling.',
      inputSchema: {
        document_id: z.string().min(1),
      },
    },
    async ({ document_id }) => {
      try {
        const result = await getMendeleyClient().deleteDocument(document_id.trim());
        return jsonText(result);
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_get_annotations',
    {
      title: 'Get Annotations',
      description: 'Get your annotations (PDF highlights and notes) on a library document.',
      inputSchema: {
        document_id: z.string().min(1),
        limit: z.number().int().min(1).max(200).default(50),
      },
    },
    async ({ document_id, limit }) => {
      try {
        const annotations = await getMendeleyClient().getAnnotations(document_id.trim(), limit);
        return jsonText(annotations.map(formatAnnotation));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_add_document_note',
    {
      title: 'Add Document Note',
      description: 'Write or append a note on a Mendeley library document.',
      inputSchema: {
        document_id: z.string().min(1),
        text: z.string().min(1),
      },
    },
    async ({ document_id, text }) => {
      try {
        if (!text.trim()) throw new Error('text must not be blank.');
        const note = await getMendeleyClient().addNote(document_id.trim(), text);
        return jsonText(formatAnnotation(note));
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_export_bibtex',
    {
      title: 'Export BibTeX',
      description:
        'Export one document or all documents in a folder as raw BibTeX. Provide either document_id or folder_id.',
      inputSchema: {
        document_id: z.string().optional(),
        folder_id: z.string().optional(),
        limit: z.number().int().min(1).optional(),
      },
    },
    async ({ document_id, folder_id, limit }) => {
      try {
        const docId = document_id?.trim() || undefined;
        const fldId = folder_id?.trim() || undefined;
        if (docId && fldId) {
          throw new Error('Provide either document_id or folder_id, not both.');
        }
        if (!docId && !fldId) {
          throw new Error('Either document_id or folder_id must be provided.');
        }
        const bibtex = await getMendeleyClient().exportBibtex({
          documentId: docId,
          folderId: fldId,
          limit,
        });
        return {
          content: [{ type: 'text' as const, text: bibtex }],
        };
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_get_file_content',
    {
      title: 'Get File Content',
      description: 'Download the first PDF file attached to a Mendeley document or catalog entry.',
      inputSchema: {
        document_id: z.string().min(1),
      },
    },
    async ({ document_id }) => {
      let client: MendeleyClient;
      try {
        client = getMendeleyClient();
      } catch (err) {
        return jsonError(err);
      }

      const metadata = await resolveDocumentMetadata(client, document_id.trim());
      try {
        const bytes = await client.getFileContent(document_id.trim());
        if (!bytes) {
          return {
            content: [
              {
                type: 'text' as const,
                text: `No attached file is available for document ${document_id}.`,
              },
            ],
            structuredContent: {
              ...metadata,
              file_available: false,
              mime_type: null,
              size_bytes: 0,
            },
          };
        }

        if (MAX_EMBEDDED_FILE_BYTES === 0 || bytes.byteLength > MAX_EMBEDDED_FILE_BYTES) {
          return {
            content: [
              {
                type: 'text' as const,
                text:
                  MAX_EMBEDDED_FILE_BYTES === 0
                    ? `Attached file is ${bytes.byteLength} bytes; embedding disabled by MENDELEY_MCP_MAX_FILE_BYTES=0.`
                    : `Attached file is ${bytes.byteLength} bytes, exceeding embed limit of ${MAX_EMBEDDED_FILE_BYTES} bytes.`,
              },
            ],
            structuredContent: {
              ...metadata,
              file_available: true,
              mime_type: 'application/pdf',
              size_bytes: bytes.byteLength,
            },
          };
        }

        const title = typeof metadata.title === 'string' && metadata.title ? metadata.title : document_id;
        const filename = sanitizeFilename(title, document_id);
        const uri = `mendeley://documents/${document_id}/file/${filename}`;

        return {
          content: [
            {
              type: 'text' as const,
              text: `Downloaded attached file for document ${document_id}.`,
            },
            {
              type: 'resource' as const,
              resource: {
                uri,
                mimeType: 'application/pdf',
                blob: Buffer.from(bytes).toString('base64'),
              },
            },
          ],
          structuredContent: {
            ...metadata,
            file_available: true,
            mime_type: 'application/pdf',
            size_bytes: bytes.byteLength,
            filename,
          },
        };
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: `Failed to download file content for document ${document_id}: ${errorMessage(err)}`,
            },
          ],
          structuredContent: {
            ...metadata,
            file_available: false,
            mime_type: null,
            size_bytes: null,
          },
        };
      }
    }
  );

  server.registerTool(
    'mendeley_get_document_text',
    {
      title: 'Get Document Text',
      description:
        'Extract and return text from the PDF attached to a Mendeley document (1-based page range supported).',
      inputSchema: {
        document_id: z.string().min(1),
        page_start: z.number().int().min(1).optional(),
        page_end: z.number().int().min(1).optional(),
      },
    },
    async ({ document_id, page_start, page_end }) => {
      if (page_start !== undefined && page_end !== undefined && page_start > page_end) {
        return jsonError(new Error('Invalid PDF page range: page_start must be <= page_end.'));
      }
      try {
        const client = getMendeleyClient();
        const metadata = await resolveDocumentMetadata(client, document_id.trim());
        const bytes = await client.getFileContent(document_id.trim());
        if (!bytes) {
          return {
            content: [
              {
                type: 'text' as const,
                text: `No attached file is available for document ${document_id}.`,
              },
            ],
            structuredContent: { ...metadata, file_available: false, text_available: false },
          };
        }

        const { pageCount, pages } = await extractPdfPages(bytes);
        const start = page_start ?? 1;
        const end = page_end ?? pageCount;
        if (start > pageCount || end > pageCount) {
          return jsonError(new Error(`PDF page range exceeds the document's ${pageCount} pages.`));
        }

        const extracted = [];
        for (let p = start; p <= end; p++) {
          extracted.push({ page_number: p, text: pages[p - 1] ?? '' });
        }
        const joined = extracted.map((p) => p.text).join('\n\n');
        const stripped = joined.trim();
        if (!stripped) {
          const msg = `Selected PDF pages ${start}-${end} have no extractable text layer.`;
          return {
            content: [{ type: 'text' as const, text: msg }],
            structuredContent: {
              ...metadata,
              message: msg,
              file_available: true,
              text_available: false,
              page_count: pageCount,
              page_start: start,
              page_end: end,
              pages: computeBoundedPageOffsets(extracted, joined, 0),
            },
          };
        }

        const truncated = stripped.length > MAX_EXTRACTED_TEXT_CHARS;
        const body = truncated ? stripped.slice(0, MAX_EXTRACTED_TEXT_CHARS) : stripped;
        const title = typeof metadata.title === 'string' && metadata.title ? metadata.title : document_id;
        const msg = `Extracted text from PDF pages ${start}-${end} of '${title}'${
          truncated ? ` (truncated to ${MAX_EXTRACTED_TEXT_CHARS} of ${stripped.length} chars)` : ''
        }.`;

        return {
          content: [
            { type: 'text' as const, text: msg },
            { type: 'text' as const, text: body },
          ],
          structuredContent: {
            ...metadata,
            message: msg,
            file_available: true,
            text_available: true,
            page_count: pageCount,
            page_start: start,
            page_end: end,
            pages: computeBoundedPageOffsets(extracted, joined, body.length),
            char_count: stripped.length,
            truncated,
            text: body,
          },
        };
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  server.registerTool(
    'mendeley_search_document_text',
    {
      title: 'Search Document Text',
      description: 'Find literal, case-insensitive phrases in an attached PDF with page numbers.',
      inputSchema: {
        document_id: z.string().min(1),
        query: z.string().min(1),
        limit: z.number().int().min(1).max(100).default(10),
        context_chars: z.number().int().min(0).max(2000).default(200),
      },
    },
    async ({ document_id, query, limit, context_chars }) => {
      try {
        const trimmed = query.trim();
        if (!trimmed) throw new Error('query must not be blank.');
        const client = getMendeleyClient();
        const metadata = await resolveDocumentMetadata(client, document_id.trim());
        const bytes = await client.getFileContent(document_id.trim());
        if (!bytes) {
          return {
            content: [
              {
                type: 'text' as const,
                text: `No attached file is available for document ${document_id}.`,
              },
            ],
            structuredContent: { ...metadata, file_available: false, text_available: false },
          };
        }

        const { pageCount, pages } = await extractPdfPages(bytes);
        const search = searchPdfPages(
          pages,
          trimmed,
          limit,
          context_chars,
          MAX_EXTRACTED_TEXT_CHARS
        );
        const msg = search.hasText
          ? `Found ${search.totalMatches} match(es); returned ${search.matches.length} passages.`
          : 'PDF has no extractable text layer; pages may be blank or image-only.';

        return {
          content: [{ type: 'text' as const, text: msg }],
          structuredContent: {
            ...metadata,
            message: msg,
            file_available: true,
            text_available: search.hasText,
            page_count: pageCount,
            query: trimmed,
            total_matches: search.totalMatches,
            matches: search.matches,
            truncated: search.truncated,
          },
        };
      } catch (err) {
        return jsonError(err);
      }
    }
  );

  // MCP Resources matching upstream mendeley-mcp
  server.registerResource(
    'recent-documents',
    'mendeley://library/recent',
    {
      title: 'Recent Mendeley Documents',
      description: 'The 10 most recently modified documents in your Mendeley library.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const docs = await getMendeleyClient().getDocuments({ limit: 10, sort: 'last_modified' });
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify(docs.map(formatDocumentSummary)),
            },
          ],
        };
      } catch (err) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: errorMessage(err) }),
            },
          ],
        };
      }
    }
  );

  server.registerResource(
    'library-folders',
    'mendeley://library/folders',
    {
      title: 'Mendeley Library Folders',
      description: 'All folders/collections in your Mendeley library.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const folders = await getMendeleyClient().getFolders();
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify(
                folders.map((f) => ({ id: f.id, name: f.name, parent_id: f.parent_id ?? null }))
              ),
            },
          ],
        };
      } catch (err) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: errorMessage(err) }),
            },
          ],
        };
      }
    }
  );

  return server;
}

async function main(): Promise<void> {
  const server = createMendeleyServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

const isDirectRun =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error('Mendeley MCP server fatal error:', err);
    process.exit(1);
  });
}
