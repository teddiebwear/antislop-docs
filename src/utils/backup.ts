import type { ThesisDocument } from '../types/thesis';

export interface LocalBackupEntry {
  fileName: string;
  sizeBytes: number;
  updatedAt: string;
}

const STANDALONE_BRIDGE = 'http://127.0.0.1:43115';

async function backupFetch<T>(
  endpoint: string,
  options?: { method?: 'GET' | 'POST'; body?: unknown }
): Promise<T | null> {
  const init: RequestInit = {
    method: options?.method ?? 'GET',
    headers: options?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  };
  for (const url of [`/api/mcp${endpoint}`, `${STANDALONE_BRIDGE}/api/mcp${endpoint}`]) {
    try {
      const res = await fetch(url, init);
      const ct = res.headers.get('content-type') ?? '';
      if (!res.ok || !ct.includes('application/json')) continue;
      return (await res.json()) as T;
    } catch {
      // try next
    }
  }
  return null;
}

export async function saveLocalBackupFile(doc: ThesisDocument): Promise<{
  saved: boolean;
  fileName?: string;
  backupDir?: string;
} | null> {
  // Strip huge original binary only if > 8MB so backup JSON stays fast
  const compactDoc: ThesisDocument =
    doc.originalDocxBase64 && doc.originalDocxBase64.length > 10_000_000
      ? { ...doc, originalDocxBase64: undefined }
      : doc;

  return backupFetch('/backup/save', {
    method: 'POST',
    body: {
      projectId: doc.id,
      title: doc.metadata.title,
      document: compactDoc,
    },
  });
}

export async function listLocalBackupFiles(): Promise<{
  backupDir: string;
  files: LocalBackupEntry[];
} | null> {
  return backupFetch('/backup/list');
}

export async function loadLocalBackupFile(
  fileName: string
): Promise<{ savedAt?: string; title?: string; document?: ThesisDocument } | null> {
  return backupFetch('/backup/load', {
    method: 'POST',
    body: { fileName },
  });
}
