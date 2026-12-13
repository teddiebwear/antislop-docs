import type { ThesisDocument, ThesisProjectSummary, ThesisSnapshot } from '../types/thesis';
import { DEFAULT_THESIS } from '../data/defaultThesis';

const LEGACY_STORAGE_KEY = 'antislop-docs:thesis:v1';
const LEGACY_SNAPSHOTS_KEY = 'antislop-docs:snapshots:v1';
const ACTIVE_PROJECT_KEY = 'antislop-docs:active-project:v2';
const DAILY_KEY = 'antislop-docs:daily:v1';

const DB_NAME = 'antislop-docs-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SNAPSHOTS = 'snapshots';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

function cloneDefaultThesis(overrides?: Partial<ThesisDocument>): ThesisDocument {
  const base = JSON.parse(JSON.stringify(DEFAULT_THESIS)) as ThesisDocument;
  return {
    ...base,
    ...overrides,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeThesisDocument(
  parsed: Partial<ThesisDocument> | null | undefined
): ThesisDocument {
  const fallback = cloneDefaultThesis();
  if (!parsed || !Array.isArray(parsed.chapters) || parsed.chapters.length === 0) {
    return fallback;
  }
  return {
    ...fallback,
    ...parsed,
    id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id : fallback.id,
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    metadata: {
      ...fallback.metadata,
      ...(parsed.metadata ?? {}),
      marginsCm: {
        ...fallback.metadata.marginsCm,
        ...(parsed.metadata?.marginsCm ?? {}),
      },
    },
    figures: Array.isArray(parsed.figures) ? parsed.figures : fallback.figures,
    references: Array.isArray(parsed.references) ? parsed.references : fallback.references,
    chapters: parsed.chapters,
    ignoredDiagnostics: Array.isArray(parsed.ignoredDiagnostics)
      ? parsed.ignoredDiagnostics
      : [],
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'projectId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Gagal menyimpan ke IndexedDB.'));
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Gagal menghapus dari IndexedDB.'));
  });
}

function loadLegacyLocalStorageThesis(): ThesisDocument | null {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ThesisDocument>;
    return normalizeThesisDocument(parsed);
  } catch {
    return null;
  }
}

function loadLegacyLocalStorageSnapshots(): ThesisSnapshot[] {
  try {
    const raw = localStorage.getItem(LEGACY_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ThesisSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  } catch {
    // ignore
  }
}

export function toProjectSummary(doc: ThesisDocument): ThesisProjectSummary {
  return {
    id: doc.id,
    title: doc.metadata.title || 'Skripsi Tanpa Judul',
    author: doc.metadata.author || 'Anonim',
    updatedAt: doc.updatedAt,
    chapterCount: doc.chapters.length,
  };
}

/**
 * Loads initial workspace from IndexedDB, automatically migrating legacy localStorage data if present.
 */
export async function initializeWorkspaceStorage(): Promise<{
  activeThesis: ThesisDocument;
  projects: ThesisProjectSummary[];
  snapshots: ThesisSnapshot[];
}> {
  try {
    let allDocs = await idbGetAll<ThesisDocument>(STORE_PROJECTS);

    // One-time migration from legacy localStorage
    if (allDocs.length === 0) {
      const legacyDoc = loadLegacyLocalStorageThesis() ?? cloneDefaultThesis();
      await idbPut(STORE_PROJECTS, legacyDoc);
      const legacySnaps = loadLegacyLocalStorageSnapshots();
      if (legacySnaps.length > 0) {
        await idbPut(STORE_SNAPSHOTS, { projectId: legacyDoc.id, items: legacySnaps });
      }
      allDocs = [legacyDoc];
    }

    const savedActiveId = getActiveProjectId();
    const activeDoc =
      allDocs.find((d) => d.id === savedActiveId) ??
      allDocs.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];

    const normalized = normalizeThesisDocument(activeDoc);
    setActiveProjectId(normalized.id);

    const snapRecord = await idbGet<{ projectId: string; items: ThesisSnapshot[] }>(
      STORE_SNAPSHOTS,
      normalized.id
    );

    const projects = allDocs
      .map((d) => toProjectSummary(normalizeThesisDocument(d)))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    return {
      activeThesis: normalized,
      projects,
      snapshots: Array.isArray(snapRecord?.items) ? snapRecord.items : [],
    };
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to localStorage:', err);
    const fallbackDoc = loadLegacyLocalStorageThesis() ?? cloneDefaultThesis();
    return {
      activeThesis: fallbackDoc,
      projects: [toProjectSummary(fallbackDoc)],
      snapshots: loadLegacyLocalStorageSnapshots(),
    };
  }
}

export async function listProjectsAsync(): Promise<ThesisProjectSummary[]> {
  try {
    const allDocs = await idbGetAll<ThesisDocument>(STORE_PROJECTS);
    return allDocs
      .map((d) => toProjectSummary(normalizeThesisDocument(d)))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch {
    return [];
  }
}

export async function loadProjectByIdAsync(projectId: string): Promise<{
  thesis: ThesisDocument | null;
  snapshots: ThesisSnapshot[];
}> {
  try {
    const doc = await idbGet<ThesisDocument>(STORE_PROJECTS, projectId);
    if (!doc) return { thesis: null, snapshots: [] };
    const snapRecord = await idbGet<{ projectId: string; items: ThesisSnapshot[] }>(
      STORE_SNAPSHOTS,
      projectId
    );
    setActiveProjectId(projectId);
    return {
      thesis: normalizeThesisDocument(doc),
      snapshots: Array.isArray(snapRecord?.items) ? snapRecord.items : [],
    };
  } catch {
    return { thesis: null, snapshots: [] };
  }
}

export async function saveThesisAsync(doc: ThesisDocument): Promise<SaveResult> {
  const payload: ThesisDocument = {
    ...doc,
    updatedAt: new Date().toISOString(),
  };

  try {
    await idbPut(STORE_PROJECTS, payload);
    setActiveProjectId(payload.id);
    return { ok: true };
  } catch (err) {
    // Fallback to localStorage if IndexedDB fails
    try {
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(payload));
      return { ok: true };
    } catch (lsErr) {
      const msg =
        err instanceof Error
          ? err.message
          : lsErr instanceof Error
            ? lsErr.message
            : 'Penyimpanan lokal penuh atau tidak dapat diakses.';
      console.error('Failed to save thesis:', err, lsErr);
      return { ok: false, error: msg };
    }
  }
}

export async function createNewProjectAsync(title: string): Promise<ThesisDocument> {
  const id = `skripsi-${Date.now().toString(36)}`;
  const fresh = cloneDefaultThesis({
    id,
    metadata: {
      ...DEFAULT_THESIS.metadata,
      title: title.trim() || 'JUDUL SKRIPSI BARU',
    },
    chapters: [
      {
        id: 'ch-abstrak',
        title: 'ABSTRAK',
        kind: 'frontmatter',
        targetWords: 250,
        content: '<p>Tuliskan ringkasan penelitian Anda di sini.</p>',
      },
      {
        id: 'ch-bab1',
        title: 'BAB I',
        subtitle: 'PENDAHULUAN',
        kind: 'chapter',
        targetWords: 1200,
        content:
          '<h2>1.1 Latar Belakang</h2><p>Mulai tulis latar belakang masalah penelitian Anda.</p><h2>1.2 Rumusan Masalah</h2><ol><li>Bagaimana ...?</li></ol><h2>1.3 Tujuan Penelitian</h2><ol><li>Menganalisis ...</li></ol>',
      },
      {
        id: 'ch-bab2',
        title: 'BAB II',
        subtitle: 'TINJAUAN PUSTAKA',
        kind: 'chapter',
        targetWords: 1500,
        content: '<h2>2.1 Penelitian Terdahulu</h2><p>Uraikan tinjauan pustaka di sini.</p>',
      },
      {
        id: 'ch-bab3',
        title: 'BAB III',
        subtitle: 'METODOLOGI PENELITIAN',
        kind: 'chapter',
        targetWords: 1200,
        content: '<h2>3.1 Desain Penelitian</h2><p>Jelaskan metode dan tahapan penelitian.</p>',
      },
      {
        id: 'ch-bab4',
        title: 'BAB IV',
        subtitle: 'HASIL DAN PEMBAHASAN',
        kind: 'chapter',
        targetWords: 1800,
        content: '<h2>4.1 Hasil Pengujian</h2><p>Sajikan temuan dan pembahasan.</p>',
      },
      {
        id: 'ch-bab5',
        title: 'BAB V',
        subtitle: 'PENUTUP',
        kind: 'chapter',
        targetWords: 500,
        content:
          '<h2>5.1 Kesimpulan</h2><ol><li>...</li></ol><h2>5.2 Saran</h2><p>Saran untuk penelitian selanjutnya.</p>',
      },
    ],
    references: [],
    figures: [],
    ignoredDiagnostics: [],
  });
  await saveThesisAsync(fresh);
  return fresh;
}

export async function deleteProjectAsync(projectId: string): Promise<void> {
  try {
    await idbDelete(STORE_PROJECTS, projectId);
    await idbDelete(STORE_SNAPSHOTS, projectId);
  } catch (err) {
    console.warn('Failed to delete project:', err);
  }
}

export async function resetProjectToDemoAsync(projectId: string): Promise<ThesisDocument> {
  const fresh = cloneDefaultThesis({ id: projectId });
  await saveThesisAsync(fresh);
  return fresh;
}

export async function saveSnapshotsAsync(
  projectId: string,
  snapshots: ThesisSnapshot[]
): Promise<SaveResult> {
  const trimmed = snapshots.slice(0, 30);
  try {
    await idbPut(STORE_SNAPSHOTS, { projectId, items: trimmed });
    return { ok: true };
  } catch (err) {
    console.warn('Failed to save snapshots:', err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan snapshot.',
    };
  }
}

/**
 * Validates and parses an imported JSON backup file.
 */
export function parseImportedThesisJson(rawJson: string): ThesisDocument | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<ThesisDocument>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.chapters) || parsed.chapters.length === 0) return null;
    const validChapters = parsed.chapters.every(
      (c) =>
        c &&
        typeof c.id === 'string' &&
        typeof c.title === 'string' &&
        typeof c.content === 'string'
    );
    if (!validChapters) return null;
    return normalizeThesisDocument(parsed);
  } catch {
    return null;
  }
}

// Daily Word Goal Tracking
export interface DailyProgress {
  date: string; // YYYY-MM-DD
  startWords: number;
  targetWords: number;
}

export function loadDailyProgress(currentTotalWords: number): DailyProgress {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyProgress;
      if (parsed.date === today) return parsed;
      const fresh: DailyProgress = {
        date: today,
        startWords: currentTotalWords,
        targetWords: parsed.targetWords || 500,
      };
      localStorage.setItem(DAILY_KEY, JSON.stringify(fresh));
      return fresh;
    }
  } catch {
    // ignore
  }
  const initial: DailyProgress = {
    date: today,
    startWords: currentTotalWords,
    targetWords: 500,
  };
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

export function saveDailyProgress(progress: DailyProgress): void {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}
