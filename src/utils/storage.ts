import { ThesisDocument, ThesisSnapshot } from '../types/thesis';
import { DEFAULT_THESIS } from '../data/defaultThesis';

const STORAGE_KEY = 'antislop-docs:thesis:v1';
const SNAPSHOTS_KEY = 'antislop-docs:snapshots:v1';
const DAILY_KEY = 'antislop-docs:daily:v1';

export function loadThesis(): ThesisDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THESIS;
    const parsed = JSON.parse(raw) as Partial<ThesisDocument>;
    if (!parsed || !Array.isArray(parsed.chapters) || parsed.chapters.length === 0) {
      return DEFAULT_THESIS;
    }
    return {
      ...DEFAULT_THESIS,
      ...parsed,
      metadata: {
        ...DEFAULT_THESIS.metadata,
        ...(parsed.metadata ?? {}),
      },
      figures: Array.isArray(parsed.figures) ? parsed.figures : DEFAULT_THESIS.figures,
      references: Array.isArray(parsed.references) ? parsed.references : DEFAULT_THESIS.references,
      chapters: parsed.chapters,
    };
  } catch {
    return DEFAULT_THESIS;
  }
}

export function saveThesis(doc: ThesisDocument): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...doc,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    console.warn('Failed to save thesis to localStorage:', err);
  }
}

export function resetThesis(): ThesisDocument {
  localStorage.removeItem(STORAGE_KEY);
  return DEFAULT_THESIS;
}

// Snapshots (Version History)
export function loadSnapshots(): ThesisSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ThesisSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSnapshots(snapshots: ThesisSnapshot[]): void {
  try {
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots.slice(0, 20)));
  } catch (err) {
    console.warn('Failed to save snapshots:', err);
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
  localStorage.setItem(DAILY_KEY, JSON.stringify(initial));
  return initial;
}

export function saveDailyProgress(progress: DailyProgress): void {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}
