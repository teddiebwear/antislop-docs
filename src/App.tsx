import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import { Maximize2, Minimize2, AlertCircle, ScanSearch, Languages } from 'lucide-react';
import { useLanguage } from './utils/i18n';
import {
  AddonId,
  Chapter,
  CustomStylePack,
  DiagnosticItem,
  DocumentType,
  FigureItem,
  PendingDocxPatch,
  ReferenceItem,
  ReviewComment,
  ThesisDocument,
  ThesisMetadata,
  ThesisProjectSummary,
  ThesisSnapshot,
  VerificationStatus,
} from './types/thesis';
import { DEFAULT_THESIS } from './data/defaultThesis';
import { DocumentTemplate } from './data/documentTemplates';
import {
  createNewProjectAsync,
  createProjectFromDocumentAsync,
  deleteProjectAsync,
  initializeWorkspaceStorage,
  listProjectsAsync,
  loadDailyProgress,
  loadProjectByIdAsync,
  parseImportedThesisJson,
  resetProjectToDemoAsync,
  saveDailyProgress,
  saveSnapshotsAsync,
  saveThesisAsync,
  toProjectSummary,
} from './utils/storage';
import { buildCitationOrder, extractCitedKeysFromHtml } from './utils/citations';
import { computeNumberedFigures } from './utils/figures';
import {
  applyPatchesToOriginalDocx,
  base64ToArrayBuffer,
  extractPlainTextFromDocxBase64,
} from './utils/docxPatcher';
import { buildAlignmentReport } from './utils/alignment';
import { htmlToPlainText } from './utils/diff';
import { loadCustomDictionary, saveCustomDictionary } from './utils/customDictionary';
import {
  getActiveCustomRules,
  loadStylePacks,
  saveStylePacks,
} from './utils/customStyleGuide';
import {
  buildDocumentAuditReportData,
  downloadAuditReportHtml,
} from './utils/auditReport';
import {
  auditThesisElements,
  fixAllThesisElements,
  fixThesisElement,
  ThesisElementId,
} from './utils/thesisElements';
import { saveLocalBackupFile } from './utils/backup';
import { analyzeChapterText, getDiagnosticSignature } from './engine/analyzer';
import {
  detectDocumentFormat,
  DOCUMENT_TYPE_REGISTRY,
  getMetadataPatchForDocumentType,
} from './engine/detector';
import { useThesisAnalyzer } from './hooks/useThesisAnalyzer';
import { ChapterSidebar } from './components/ChapterSidebar';
import { EditorHandle, ThesisEditor } from './components/ThesisEditor';
import {
  ChapterAuditSummary,
  InspectorPanel,
  InspectorTab,
} from './components/InspectorPanel';
import { PrintPreviewView } from './components/PrintPreviewView';
import { PomodoroWidget } from './components/PomodoroWidget';
import { ConfirmDialogState, ConfirmModal } from './components/ConfirmModal';
import { OfficeMenuBar } from './components/OfficeMenuBar';
import type { EditorSelectionSnapshot } from './components/HumanizerPanel';
import {
  AiRewriterSettings,
  HumanizeMode,
  loadAiSettings,
  plainTextToParagraphsHtml,
  saveAiSettings,
} from './utils/aiRewriterClient';

// Code-split heavy modals and docx-preview so initial startup stays lightweight
const AlignmentModal = lazy(() =>
  import('./components/AlignmentModal').then((m) => ({ default: m.AlignmentModal }))
);
const SnapshotModal = lazy(() =>
  import('./components/SnapshotModal').then((m) => ({ default: m.SnapshotModal }))
);
const AddonTemplateModal = lazy(() =>
  import('./components/AddonTemplateModal').then((m) => ({ default: m.AddonTemplateModal }))
);
const OriginalDocxPreview = lazy(() =>
  import('./components/OriginalDocxPreview').then((m) => ({ default: m.OriginalDocxPreview }))
);
const BackupModal = lazy(() =>
  import('./components/BackupModal').then((m) => ({ default: m.BackupModal }))
);
const TutorialModal = lazy(() =>
  import('./components/TutorialModal').then((m) => ({ default: m.TutorialModal }))
);
const ReviewCommentsModal = lazy(() =>
  import('./components/ReviewCommentsModal').then((m) => ({ default: m.ReviewCommentsModal }))
);
const BatchAuditModal = lazy(() =>
  import('./components/BatchAuditModal').then((m) => ({ default: m.BatchAuditModal }))
);
const StyleGuideModal = lazy(() =>
  import('./components/StyleGuideModal').then((m) => ({ default: m.StyleGuideModal }))
);
const InsertDocumentModal = lazy(() =>
  import('./components/InsertDocumentModal').then((m) => ({ default: m.InsertDocumentModal }))
);
const ThesisElementsModal = lazy(() =>
  import('./components/ThesisElementsModal').then((m) => ({ default: m.ThesisElementsModal }))
);

function countWordsFromHtml(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function App() {
  const { lang, t } = useLanguage();
  const [thesis, setThesis] = useState<ThesisDocument>(() => DEFAULT_THESIS);
  const [projects, setProjects] = useState<ThesisProjectSummary[]>(() => [
    toProjectSummary(DEFAULT_THESIS),
  ]);
  const [storageReady, setStorageReady] = useState(false);

  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    const bab1 = DEFAULT_THESIS.chapters.find((c) => c.id === 'ch-bab1');
    return bab1 ? bab1.id : DEFAULT_THESIS.chapters[0].id;
  });

  const [snapshots, setSnapshots] = useState<ThesisSnapshot[]>([]);
  const [activePlainText, setActivePlainText] = useState<string>('');
  const [editorSelection, setEditorSelection] = useState<EditorSelectionSnapshot | null>(null);
  const [aiSettings, setAiSettings] = useState<AiRewriterSettings>(() => loadAiSettings());
  const [quickHumanizeRequest, setQuickHumanizeRequest] = useState<{
    mode: HumanizeMode;
    selection: EditorSelectionSnapshot;
    nonce: number;
  } | null>(null);
  const [customDictionary, setCustomDictionary] = useState<string[]>(() => loadCustomDictionary());
  const [stylePacks, setStylePacks] = useState<CustomStylePack[]>(() => loadStylePacks());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('antislop_dark_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('audit');
  const [enabledCategories, setEnabledCategories] = useState<Record<string, boolean>>({
    slop: true,
    claim: true,
    linter: true,
    citation: true,
    style: true,
  });

  const [zenMode, setZenMode] = useState(false);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightInspector, setShowRightInspector] = useState(true);
  const [viewMode, setViewMode] = useState<'original' | 'free_edit' | 'editor'>('editor');
  const [isApplyingPatches, setIsApplyingPatches] = useState(false);
  const [showAlignment, setShowAlignment] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [showBatchAuditModal, setShowBatchAuditModal] = useState(false);
  const [showStyleGuideModal, setShowStyleGuideModal] = useState(false);
  const [showInsertModal, setShowInsertModal] = useState(false);
  const [showThesisElementsModal, setShowThesisElementsModal] = useState(false);
  const [showTutorial, setShowTutorial] = useState<boolean>(() => {
    try {
      return localStorage.getItem('antislop_tutorial_seen_v1') !== 'true';
    } catch {
      return false;
    }
  });
  const [addonsModalTab, setAddonsModalTab] = useState<'templates' | 'addons' | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [saveState, setSaveState] = useState<{
    status: 'saving' | 'saved' | 'error';
    label: string;
  }>({ status: 'saved', label: 'Memuat…' });

  const editorHandleRef = useRef<EditorHandle | null>(null);

  // Load persisted workspace from IndexedDB (with automatic localStorage migration)
  useEffect(() => {
    let mounted = true;
    initializeWorkspaceStorage().then(({ activeThesis, projects: projList, snapshots: snaps }) => {
      if (!mounted) return;
      setThesis(activeThesis);
      setProjects(projList);
      setSnapshots(snaps);
      const bab1 = activeThesis.chapters.find((c) => c.id === 'ch-bab1');
      const nextCh = bab1 ?? activeThesis.chapters[0];
      setActiveChapterId(nextCh.id);
      editorHandleRef.current?.replaceChapterHtml(nextCh.content);
      setSaveState({ status: 'saved', label: 'Tersimpan lokal (IndexedDB)' });
      setStorageReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync viewMode & plainText when switching to a project that has an original .docx
  useEffect(() => {
    if (thesis.originalDocxBase64) {
      setViewMode('original');
      extractPlainTextFromDocxBase64(thesis.originalDocxBase64).then((txt) => {
        if (txt) setActivePlainText(txt);
      });
    } else {
      setViewMode('editor');
    }
  }, [thesis.id, thesis.originalDocxBase64]);

  const activeChapter = useMemo(
    () =>
      thesis.chapters.find((c) => c.id === activeChapterId) ?? thesis.chapters[0],
    [thesis.chapters, activeChapterId]
  );

  // Auto-save thesis to IndexedDB with real error reporting
  useEffect(() => {
    if (!storageReady) return;
    setSaveState({ status: 'saving', label: 'Menyimpan…' });
    const timer = window.setTimeout(async () => {
      const res = await saveThesisAsync(thesis);
      if (res.ok) {
        setSaveState({ status: 'saved', label: 'Tersimpan lokal' });
        setProjects((prev) =>
          prev.map((p) => (p.id === thesis.id ? toProjectSummary(thesis) : p))
        );
      } else {
        setSaveState({
          status: 'error',
          label: `Gagal simpan: ${res.error ?? 'Penyimpanan penuh'}`,
        });
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [thesis, storageReady]);

  const wordCountsByChapter = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ch of thesis.chapters) {
      map[ch.id] = countWordsFromHtml(ch.content);
    }
    return map;
  }, [thesis.chapters]);

  const totalWords = useMemo(
    () => Object.values(wordCountsByChapter).reduce((a, b) => a + b, 0),
    [wordCountsByChapter]
  );

  const [dailyProgress, setDailyProgress] = useState(() =>
    loadDailyProgress(totalWords)
  );
  const wordsToday = totalWords - dailyProgress.startWords;

  const citationOrder = useMemo(
    () => buildCitationOrder(thesis.chapters),
    [thesis.chapters]
  );

  const allCitedKeysAcrossDoc = useMemo(() => {
    const set = new Set<string>();
    for (const ch of thesis.chapters) {
      extractCitedKeysFromHtml(ch.content).forEach((k) => set.add(k));
    }
    return Array.from(set);
  }, [thesis.chapters]);

  const numberedFigures = useMemo(
    () => computeNumberedFigures(thesis.figures, thesis.chapters),
    [thesis.figures, thesis.chapters]
  );

  const alignmentReport = useMemo(
    () => buildAlignmentReport(thesis.chapters),
    [thesis.chapters]
  );

  const ignoredDiagnostics = thesis.ignoredDiagnostics ?? [];
  const enabledAddons = thesis.metadata.enabledAddons ?? DEFAULT_THESIS.metadata.enabledAddons;
  const activeCustomRules = useMemo(() => getActiveCustomRules(stylePacks), [stylePacks]);

  // Live Auto-Detect Document Format across all sections
  const detection = useMemo(
    () => detectDocumentFormat(thesis.chapters, thesis.metadata.title),
    [thesis.chapters, thesis.metadata.title]
  );

  // Web Worker analysis on active chapter (profile-aware & language-auto-detected!)
  const { result: analysis, isAnalyzing } = useThesisAnalyzer(
    activeChapter.id,
    `${activeChapter.title} ${activeChapter.subtitle ?? ''}`,
    thesis.metadata.documentType,
    activePlainText,
    thesis.references,
    thesis.figures,
    allCitedKeysAcrossDoc,
    ignoredDiagnostics,
    customDictionary,
    activeCustomRules,
    lang
  );

  // Sync Dark Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark-theme', darkMode);
    try {
      localStorage.setItem('antislop_dark_mode_v1', String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Periodic automatic local folder backup every 5 minutes (silent if bridge isn't running)
  const latestThesisRef = useRef(thesis);
  latestThesisRef.current = thesis;
  useEffect(() => {
    const id = window.setInterval(() => {
      void saveLocalBackupFile(latestThesisRef.current);
    }, 5 * 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Whole-document audit summary across all chapters
  const docAuditSummary: ChapterAuditSummary[] = useMemo(() => {
    return thesis.chapters.map((ch) => {
      const res = analyzeChapterText({
        chapterId: ch.id,
        chapterTitle: `${ch.title} ${ch.subtitle ?? ''}`,
        documentType: thesis.metadata.documentType,
        uiLanguage: lang,
        plainText: htmlToPlainText(ch.content),
        references: thesis.references,
        figures: thesis.figures,
        allCitedKeysAcrossDoc,
        ignoredDiagnostics,
        customDictionary,
        customRules: activeCustomRules,
      });
      return {
        chapterId: ch.id,
        title: ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title,
        issueCount: res.diagnostics.length,
        naturalnessScore: res.metrics.naturalnessScore,
      };
    });
  }, [
    thesis.chapters,
    thesis.metadata.documentType,
    thesis.references,
    thesis.figures,
    allCitedKeysAcrossDoc,
    ignoredDiagnostics,
    customDictionary,
    activeCustomRules,
    lang,
  ]);

  const handleChangeContent = useCallback(
    (html: string, plainText: string) => {
      setActivePlainText(plainText);
      setThesis((prev) => ({
        ...prev,
        chapters: prev.chapters.map((ch) =>
          ch.id === activeChapterId ? { ...ch, content: html } : ch
        ),
      }));
    },
    [activeChapterId]
  );

  const handleSelectDiagnosticFromEditor = useCallback((id: string) => {
    setActiveDiagnosticId(id);
    setInspectorTab('audit');
  }, []);

  const handleSelectDiagnosticFromPanel = useCallback((diag: DiagnosticItem) => {
    setActiveDiagnosticId(diag.id);
    editorHandleRef.current?.focusDiagnostic(diag);
  }, []);

  const hasOriginalDocx = Boolean(thesis.originalDocxBase64);
  const isOriginalPreviewMode =
    hasOriginalDocx && (viewMode === 'original' || viewMode === 'free_edit');
  const pendingPatches = thesis.pendingPatches ?? [];

  const handleApplyFix = useCallback(
    (diag: DiagnosticItem) => {
      if (diag.suggestion === undefined) return;
      if (isOriginalPreviewMode) {
        const patch: PendingDocxPatch = {
          id: `patch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ruleId: diag.ruleId,
          title: diag.title,
          matchedText: diag.matchedText,
          suggestion: diag.suggestion,
        };
        setThesis((prev) => {
          const existing = prev.pendingPatches ?? [];
          if (
            existing.some(
              (p) =>
                p.matchedText === patch.matchedText && p.suggestion === patch.suggestion
            )
          ) {
            return prev;
          }
          return { ...prev, pendingPatches: [...existing, patch] };
        });
        setSaveState({
          status: 'saved',
          label: `Diantrekan: "${diag.matchedText}" → "${diag.suggestion}"`,
        });
        return;
      }
      editorHandleRef.current?.applyFix(diag);
      setActiveDiagnosticId(null);
    },
    [isOriginalPreviewMode]
  );

  const handleUpdateAiSettings = useCallback((next: AiRewriterSettings) => {
    setAiSettings(next);
    saveAiSettings(next);
  }, []);

  const handleQueueCustomDocxPatch = useCallback((originalText: string, rewrittenText: string) => {
    const patch: PendingDocxPatch = {
      id: `patch-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ruleId: 'ai-humanizer',
      title: 'AI Humanizer / Parafrase',
      matchedText: originalText,
      suggestion: rewrittenText,
    };
    setThesis((prev) => ({
      ...prev,
      pendingPatches: [...(prev.pendingPatches ?? []), patch],
    }));
    setSaveState({ status: 'saved', label: 'Parafrase AI diantrekan ke patch DOCX' });
  }, []);

  const handleApplyAiToSelection = useCallback(
    (rewrittenText: string, range: { from: number; to: number }) => {
      const ok = editorHandleRef.current?.replaceSelection(rewrittenText, range);
      if (ok) {
        setEditorSelection(null);
        setSaveState({ status: 'saved', label: 'Teks terpilih diperbarui dengan AI Humanizer' });
      }
    },
    []
  );

  const handleApplyAiToChapter = useCallback((rewrittenText: string) => {
    const html = plainTextToParagraphsHtml(rewrittenText);
    editorHandleRef.current?.replaceChapterHtml(html);
    setSaveState({ status: 'saved', label: 'Seluruh bab diperbarui dengan AI Humanizer' });
  }, []);

  const handleApplyAiDiagnosticRewrite = useCallback(
    (diag: DiagnosticItem, originalSlice: string, rewrittenText: string) => {
      if (isOriginalPreviewMode) {
        handleQueueCustomDocxPatch(originalSlice, rewrittenText);
        return;
      }
      const ok = editorHandleRef.current?.replaceTextRange(diag.start, diag.end, rewrittenText);
      if (ok) {
        setActiveDiagnosticId(null);
        setSaveState({ status: 'saved', label: `Parafrase AI diterapkan (${diag.title})` });
      }
    },
    [isOriginalPreviewMode, handleQueueCustomDocxPatch]
  );

  const handleInsertAiText = useCallback((rewrittenText: string) => {
    editorHandleRef.current?.insertRawText(rewrittenText);
    setSaveState({ status: 'saved', label: 'Hasil parafrase AI disisipkan' });
  }, []);

  const handleQuickHumanizeSelection = useCallback(
    (mode: HumanizeMode, selection: EditorSelectionSnapshot) => {
      setEditorSelection(selection);
      setShowRightInspector(true);
      setInspectorTab('humanizer');
      setQuickHumanizeRequest({ mode, selection, nonce: Date.now() });
    },
    []
  );

  const handleAddCustomWord = useCallback((word: string) => {
    setCustomDictionary((prev) => saveCustomDictionary([...prev, word]));
    setSaveState({ status: 'saved', label: `"${word}" ditambahkan ke Kamus Kustom` });
  }, []);

  const handleRemoveCustomWord = useCallback((word: string) => {
    setCustomDictionary((prev) =>
      saveCustomDictionary(prev.filter((w) => w.toLowerCase() !== word.toLowerCase()))
    );
  }, []);

  const handleUpdateStylePacks = useCallback((next: CustomStylePack[]) => {
    setStylePacks(saveStylePacks(next));
  }, []);

  const handleAddComment = useCallback(
    (draft: Omit<ReviewComment, 'id' | 'createdAt'>) => {
      const item: ReviewComment = {
        ...draft,
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setThesis((prev) => ({
        ...prev,
        comments: [item, ...(prev.comments ?? [])],
      }));
    },
    []
  );

  const handleToggleResolveComment = useCallback((id: string) => {
    setThesis((prev) => ({
      ...prev,
      comments: (prev.comments ?? []).map((c) =>
        c.id === id ? { ...c, resolved: !c.resolved } : c
      ),
    }));
  }, []);

  const handleDeleteComment = useCallback((id: string) => {
    setThesis((prev) => ({
      ...prev,
      comments: (prev.comments ?? []).filter((c) => c.id !== id),
    }));
  }, []);

  const handleDownloadAuditReport = useCallback(() => {
    const reportData = buildDocumentAuditReportData(
      thesis,
      detection,
      customDictionary,
      activeCustomRules,
      thesis.originalDocxBase64 ? activePlainText : undefined
    );
    downloadAuditReportHtml(reportData);
    setSaveState({ status: 'saved', label: 'Laporan Audit (.html) diunduh' });
  }, [thesis, detection, customDictionary, activeCustomRules, activePlainText]);

  const handleRunLocalAutoBackup = useCallback(async () => {
    const res = await saveLocalBackupFile(thesis);
    if (res?.saved) {
      setSaveState({
        status: 'saved',
        label: `Backup tersimpan: ${res.fileName}`,
      });
    } else {
      setSaveState({
        status: 'error',
        label: 'Bridge lokal tidak aktif — gunakan Unduh Backup (.json)',
      });
    }
  }, [thesis]);

  const handleApplyAllFixes = useCallback(
    (diags: DiagnosticItem[]) => {
      if (isOriginalPreviewMode) {
        const fixable = diags.filter((d) => d.suggestion !== undefined);
        if (fixable.length === 0) return;
        setThesis((prev) => {
          const existing = prev.pendingPatches ?? [];
          const added: PendingDocxPatch[] = [];
          for (const d of fixable) {
            if (
              !existing.some(
                (p) => p.matchedText === d.matchedText && p.suggestion === d.suggestion
              ) &&
              !added.some(
                (p) => p.matchedText === d.matchedText && p.suggestion === d.suggestion
              )
            ) {
              added.push({
                id: `patch-${Date.now()}-${added.length}`,
                ruleId: d.ruleId,
                title: d.title,
                matchedText: d.matchedText,
                suggestion: d.suggestion!,
              });
            }
          }
          return { ...prev, pendingPatches: [...existing, ...added] };
        });
        setSaveState({
          status: 'saved',
          label: `${fixable.length} perbaikan diantrekan (belum ubah file asli)`,
        });
        return;
      }
      const count = editorHandleRef.current?.applyAllFixes(diags) ?? 0;
      if (count > 0) {
        setActiveDiagnosticId(null);
        setSaveState({ status: 'saved', label: `${count} isu diperbaiki otomatis` });
      }
    },
    [isOriginalPreviewMode]
  );

  const handleApplyAndDownloadOriginalDocx = useCallback(async () => {
    if (!thesis.originalDocxBase64) return;
    setIsApplyingPatches(true);
    try {
      const patches = thesis.pendingPatches ?? [];
      if (patches.length === 0) {
        const blob = new Blob([base64ToArrayBuffer(thesis.originalDocxBase64)], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
        saveAs(blob, thesis.originalFileName || `${thesis.metadata.title || 'dokumen'}.docx`);
        return;
      }
      const { patchedBase64, blob, appliedCount } = await applyPatchesToOriginalDocx(
        thesis.originalDocxBase64,
        patches
      );
      const updatedPlain = await extractPlainTextFromDocxBase64(patchedBase64);
      setThesis((prev) => ({
        ...prev,
        originalDocxBase64: patchedBase64,
        pendingPatches: [],
      }));
      setActivePlainText(updatedPlain);
      const outName = (thesis.originalFileName || 'dokumen.docx').replace(
        /\.docx$/i,
        '-diperbaiki.docx'
      );
      saveAs(blob, outName);
      setSaveState({
        status: 'saved',
        label: `${appliedCount} perbaikan diterapkan ke DOCX asli`,
      });
    } catch {
      alert('Gagal menerapkan perbaikan ke XML dokumen asli.');
    } finally {
      setIsApplyingPatches(false);
    }
  }, [thesis.originalDocxBase64, thesis.originalFileName, thesis.pendingPatches, thesis.metadata.title]);

  const handleClearPendingPatches = useCallback(() => {
    setThesis((prev) => ({ ...prev, pendingPatches: [] }));
  }, []);

  // True 1-click apply & download for Original .docx non-destructive mode
  const handleOneClickApplyAndDownloadDocx = useCallback(
    async (selectedDiags: DiagnosticItem[]) => {
      if (!thesis.originalDocxBase64) return;
      setIsApplyingPatches(true);
      try {
        const existing = thesis.pendingPatches ?? [];
        const merged: PendingDocxPatch[] = [...existing];
        for (const d of selectedDiags) {
          if (
            d.suggestion !== undefined &&
            !merged.some((p) => p.matchedText === d.matchedText && p.suggestion === d.suggestion)
          ) {
            merged.push({
              id: `patch-1c-${Date.now()}-${merged.length}`,
              ruleId: d.ruleId,
              title: d.title,
              matchedText: d.matchedText,
              suggestion: d.suggestion,
            });
          }
        }
        if (merged.length === 0) return;
        const { patchedBase64, blob, appliedCount } = await applyPatchesToOriginalDocx(
          thesis.originalDocxBase64,
          merged
        );
        const updatedPlain = await extractPlainTextFromDocxBase64(patchedBase64);
        setThesis((prev) => ({
          ...prev,
          originalDocxBase64: patchedBase64,
          pendingPatches: [],
        }));
        setActivePlainText(updatedPlain);
        const outName = (thesis.originalFileName || 'dokumen.docx').replace(
          /\.docx$/i,
          '-diperbaiki.docx'
        );
        saveAs(blob, outName);
        setSaveState({
          status: 'saved',
          label:
            lang === 'en'
              ? `1-click applied ${appliedCount} fixes to original .docx`
              : `1-klik: ${appliedCount} perbaikan diterapkan ke DOCX asli`,
        });
      } catch {
        alert(
          lang === 'en'
            ? 'Failed to apply fixes to the original .docx XML.'
            : 'Gagal menerapkan perbaikan ke XML dokumen asli.'
        );
      } finally {
        setIsApplyingPatches(false);
      }
    },
    [thesis.originalDocxBase64, thesis.originalFileName, thesis.pendingPatches, lang]
  );

  // Thesis structural elements (Daftar Isi, Daftar Gambar, Daftar Tabel, Daftar Pustaka, BAB I-V, etc.)
  const thesisElementsMissingCount = useMemo(
    () => auditThesisElements(thesis, lang).filter((i) => i.status !== 'ok').length,
    [thesis, lang]
  );

  const handleFixThesisElement = useCallback(
    (elementId: ThesisElementId) => {
      setThesis((prev) => fixThesisElement(prev, elementId));
      setSaveState({
        status: 'saved',
        label: lang === 'en' ? 'Thesis element updated' : 'Elemen skripsi diperbarui',
      });
    },
    [lang]
  );

  const handleFixAllThesisElements = useCallback(
    (elementIds: ThesisElementId[]) => {
      setThesis((prev) => fixAllThesisElements(prev, elementIds));
      setSaveState({
        status: 'saved',
        label:
          lang === 'en'
            ? `${elementIds.length} thesis elements fixed (1-click)`
            : `${elementIds.length} elemen skripsi diperbaiki (1-klik)`,
      });
    },
    [lang]
  );

  const handleManualDocxEdits = useCallback(
    (manualPatches: PendingDocxPatch[], livePlainText: string) => {
      setActivePlainText(livePlainText);
      setThesis((prev) => {
        const autoPatches = (prev.pendingPatches ?? []).filter(
          (p) => p.ruleId !== 'manual-edit'
        );
        return {
          ...prev,
          pendingPatches: [...autoPatches, ...manualPatches],
        };
      });
    },
    []
  );

  const handleApplyDetectedFormat = useCallback((docType: DocumentType) => {
    const patch = getMetadataPatchForDocumentType(docType);
    const info = DOCUMENT_TYPE_REGISTRY[docType];
    setThesis((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        ...patch,
        enabledAddons: Array.from(new Set([...(prev.metadata.enabledAddons ?? []), ...info.defaultAddons])),
      },
    }));
    setSaveState({ status: 'saved', label: `Mode: ${info.shortLabel}` });
  }, []);

  const handleToggleAddon = useCallback(
    (addonId: AddonId) => {
      setThesis((prev) => {
        const current = prev.metadata.enabledAddons ?? DEFAULT_THESIS.metadata.enabledAddons;
        const next = current.includes(addonId)
          ? current.filter((a) => a !== addonId)
          : [...current, addonId];
        if (addonId === 'citations' && !next.includes('citations') && inspectorTab === 'references') {
          setInspectorTab('audit');
        }
        if (addonId === 'media' && !next.includes('media') && inspectorTab === 'media') {
          setInspectorTab('audit');
        }
        return {
          ...prev,
          metadata: { ...prev.metadata, enabledAddons: next },
        };
      });
    },
    [inspectorTab]
  );

  const handleCreateFromTemplate = useCallback(async (tpl: DocumentTemplate) => {
    const built = tpl.buildDocument();
    const saved = await createProjectFromDocumentAsync(built);
    const updatedList = await listProjectsAsync();
    setProjects(updatedList);
    setThesis(saved);
    setSnapshots([]);
    setActiveChapterId(saved.chapters[0].id);
    setInspectorTab('audit');
    setSaveState({ status: 'saved', label: `Template: ${tpl.name}` });
  }, []);

  const handleApplyTemplateToCurrent = useCallback(
    (tpl: DocumentTemplate) => {
      setConfirmDialog({
        title: `Terapkan Template "${tpl.name}"?`,
        message:
          'Isi dan struktur dokumen aktif saat ini akan diganti dengan template pilihan Anda. Anda bisa memilih "Dokumen Baru" di galeri template jika ingin menyimpan dokumen lama secara terpisah.',
        confirmLabel: 'Terapkan Template',
        onConfirm: () => {
          const built = tpl.buildDocument(thesis.id);
          setThesis(built);
          const nextCh = built.chapters[0];
          setActiveChapterId(nextCh.id);
          editorHandleRef.current?.replaceChapterHtml(nextCh.content);
          setInspectorTab('audit');
        },
      });
    },
    [thesis.id]
  );

  const handleIgnoreDiagnostic = useCallback((diag: DiagnosticItem) => {
    const sig = getDiagnosticSignature(diag.ruleId, diag.matchedText);
    setThesis((prev) => {
      const current = prev.ignoredDiagnostics ?? [];
      if (current.includes(sig)) return prev;
      return { ...prev, ignoredDiagnostics: [...current, sig] };
    });
    setActiveDiagnosticId(null);
  }, []);

  const handleClearIgnored = useCallback(() => {
    setThesis((prev) => ({ ...prev, ignoredDiagnostics: [] }));
  }, []);

  const handleToggleCategory = useCallback((cat: string) => {
    setEnabledCategories((prev) => ({ ...prev, [cat]: prev[cat] === false }));
  }, []);

  // Multi-project handlers
  const handleSelectProject = useCallback(async (projectId: string) => {
    const { thesis: loaded, snapshots: snaps } = await loadProjectByIdAsync(projectId);
    if (!loaded) return;
    setThesis(loaded);
    setSnapshots(snaps);
    const nextCh = loaded.chapters.find((c) => c.id === 'ch-bab1') ?? loaded.chapters[0];
    setActiveChapterId(nextCh.id);
    setActiveDiagnosticId(null);
    setInspectorTab('audit');
  }, []);

  const handleCreateProject = useCallback(async (title: string) => {
    const created = await createNewProjectAsync(title);
    const updatedList = await listProjectsAsync();
    setProjects(updatedList);
    setThesis(created);
    setSnapshots([]);
    setActiveChapterId(created.chapters[0].id);
    setInspectorTab('audit');
  }, []);

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      setConfirmDialog({
        title: 'Hapus Proyek Skripsi?',
        message: `Proyek "${target?.title ?? projectId}" beserta seluruh snapshot-nya akan dihapus permanen dari penyimpanan lokal.`,
        confirmLabel: 'Hapus Proyek',
        danger: true,
        onConfirm: async () => {
          await deleteProjectAsync(projectId);
          const remaining = await listProjectsAsync();
          if (remaining.length > 0) {
            setProjects(remaining);
            await handleSelectProject(remaining[0].id);
          } else {
            const fresh = await createNewProjectAsync('Skripsi Baru');
            setProjects([toProjectSummary(fresh)]);
            setThesis(fresh);
            setSnapshots([]);
            setActiveChapterId(fresh.chapters[0].id);
          }
        },
      });
    },
    [projects, handleSelectProject]
  );

  // Chapter CRUD & reorder
  const handleAddChapter = useCallback(() => {
    const isSkripsi = thesis.metadata.documentType === 'skripsi';
    const nextNum = thesis.chapters.filter((c) => c.kind === 'chapter').length + 1;
    const newChapter: Chapter = {
      id: `ch-custom-${Date.now()}`,
      title: isSkripsi ? `BAB ${nextNum}` : `BAGIAN ${nextNum}`,
      subtitle: isSkripsi ? 'BAGIAN BARU' : undefined,
      kind: 'chapter',
      targetWords: isSkripsi ? 1000 : 400,
      content: isSkripsi
        ? `<h2>${nextNum}.1 Subbab Pertama</h2><p>Tuliskan uraian akademik Anda di sini.</p>`
        : '<p>Tuliskan isi bagian ini di sini.</p>',
    };
    setThesis((prev) => ({
      ...prev,
      chapters: [...prev.chapters, newChapter],
    }));
    setActiveChapterId(newChapter.id);
  }, [thesis.chapters, thesis.metadata.documentType]);

  const handleUpdateChapter = useCallback((id: string, patch: Partial<Chapter>) => {
    setThesis((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch)),
    }));
  }, []);

  const handleMoveChapter = useCallback((id: string, direction: 'up' | 'down') => {
    setThesis((prev) => {
      const idx = prev.chapters.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.chapters.length) return prev;
      const copy = [...prev.chapters];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return { ...prev, chapters: copy };
    });
  }, []);

  const handleDeleteChapter = useCallback(
    (id: string) => {
      const target = thesis.chapters.find((c) => c.id === id);
      setConfirmDialog({
        title: 'Hapus Bab?',
        message: `Seluruh isi "${target?.title ?? 'bab ini'}" akan dihapus. Anda bisa membuat snapshot terlebih dahulu jika ingin menyimpannya.`,
        confirmLabel: 'Hapus Bab',
        danger: true,
        onConfirm: () => {
          setThesis((prev) => {
            const filtered = prev.chapters.filter((c) => c.id !== id);
            if (filtered.length === 0) return prev;
            if (activeChapterId === id) {
              setActiveChapterId(filtered[0].id);
            }
            return { ...prev, chapters: filtered };
          });
        },
      });
    },
    [thesis.chapters, activeChapterId]
  );

  // Open / Add File (.docx, .pdf, .txt, .md) as a brand-new document with Auto-Detect
  const handleOpenFileAsNewDoc = useCallback(async (file: File) => {
    try {
      const { importDocxFile } = await import('./utils/importDocx');
      const imported = await importDocxFile(file);
      const cleanTitle = file.name.replace(/\.(docx|pdf|txt|md)$/i, '').trim() || 'DOKUMEN IMPOR';
      const firstChapter: Chapter = {
        id: `sec-${Date.now().toString(36)}`,
        title: cleanTitle.toUpperCase(),
        kind: 'chapter',
        targetWords: 500,
        content: imported.html,
      };
      const detected = detectDocumentFormat([firstChapter], cleanTitle);
      const typePatch = getMetadataPatchForDocumentType(detected.detectedType);
      const info = DOCUMENT_TYPE_REGISTRY[detected.detectedType];

      const newDoc: ThesisDocument = {
        ...DEFAULT_THESIS,
        id: `doc-${Date.now().toString(36)}`,
        updatedAt: new Date().toISOString(),
        metadata: {
          ...DEFAULT_THESIS.metadata,
          ...typePatch,
          title: cleanTitle,
          enabledAddons: [...info.defaultAddons],
          marginsCm:
            detected.detectedType === 'skripsi'
              ? { top: 4, left: 4, bottom: 3, right: 3 }
              : { top: 2.5, left: 2.5, bottom: 2.5, right: 2.5 },
          lineSpacing: detected.detectedType === 'skripsi' ? 1.5 : 1.15,
        },
        chapters: [firstChapter],
        references: [],
        figures: [],
        ignoredDiagnostics: [],
        originalDocxBase64: imported.originalDocxBase64,
        originalFileName: imported.fileName,
        pendingPatches: [],
      };

      const saved = await createProjectFromDocumentAsync(newDoc);
      const updatedList = await listProjectsAsync();
      setProjects(updatedList);
      setThesis(saved);
      setSnapshots([]);
      setActiveChapterId(firstChapter.id);
      if (imported.originalDocxBase64) {
        setViewMode('original');
        if (imported.plainText) setActivePlainText(imported.plainText);
      } else {
        setViewMode('editor');
      }
      setInspectorTab('audit');
      setSaveState({
        status: 'saved',
        label: `Dibuka (${info.shortLabel}): ${imported.fileName}`,
      });
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Gagal membuka file. Pastikan file .docx/.pdf/.txt/.md tidak rusak atau terenkripsi.'
      );
    }
  }, []);

  // Paste plain text directly as a brand-new document (auto-detects format & language)
  const handlePasteTextAsNewDoc = useCallback(async (title: string, text: string) => {
    const html = plainTextToParagraphsHtml(text);
    const firstChapter: Chapter = {
      id: `sec-${Date.now().toString(36)}`,
      title: title.toUpperCase(),
      kind: 'chapter',
      targetWords: 500,
      content: html,
    };
    const detected = detectDocumentFormat([firstChapter], title);
    const typePatch = getMetadataPatchForDocumentType(detected.detectedType);
    const info = DOCUMENT_TYPE_REGISTRY[detected.detectedType];

    const newDoc: ThesisDocument = {
      ...DEFAULT_THESIS,
      id: `doc-${Date.now().toString(36)}`,
      updatedAt: new Date().toISOString(),
      metadata: {
        ...DEFAULT_THESIS.metadata,
        ...typePatch,
        title,
        enabledAddons: [...info.defaultAddons],
        marginsCm:
          detected.detectedType === 'skripsi'
            ? { top: 4, left: 4, bottom: 3, right: 3 }
            : { top: 2.5, left: 2.5, bottom: 2.5, right: 2.5 },
        lineSpacing: detected.detectedType === 'skripsi' ? 1.5 : 1.15,
      },
      chapters: [firstChapter],
      references: [],
      figures: [],
      ignoredDiagnostics: [],
      pendingPatches: [],
    };

    const saved = await createProjectFromDocumentAsync(newDoc);
    const updatedList = await listProjectsAsync();
    setProjects(updatedList);
    setThesis(saved);
    setSnapshots([]);
    setActiveChapterId(firstChapter.id);
    setViewMode('editor');
    setInspectorTab('audit');
    setSaveState({
      status: 'saved',
      label: `${lang === 'en' ? 'Opened' : 'Dibuka'}: ${title}`,
    });
  }, [lang]);

  // Paste plain text directly into active section
  const handlePasteTextIntoActive = useCallback(
    (text: string) => {
      const html = plainTextToParagraphsHtml(text);
      editorHandleRef.current?.replaceChapterHtml(html);
      setThesis((prev) => ({
        ...prev,
        chapters: prev.chapters.map((ch) =>
          ch.id === activeChapter.id ? { ...ch, content: html } : ch
        ),
      }));
      setInspectorTab('audit');
    },
    [activeChapter.id]
  );

  // Import DOCX / PDF / TXT / MD into active section with automatic format detection
  const handleImportDocx = useCallback(
    async (file: File) => {
      try {
        const { importDocxFile } = await import('./utils/importDocx');
        const imported = await importDocxFile(file);
        const tempChapter: Chapter = {
          id: 'imp-preview',
          title: file.name.replace(/\.(docx|pdf|txt|md)$/i, ''),
          kind: 'chapter',
          targetWords: 500,
          content: imported.html,
        };
        const detected = detectDocumentFormat([tempChapter], tempChapter.title);
        const warningNote =
          imported.warnings.length > 0
            ? `\n\nCatatan konversi (${imported.warnings.length}):\n• ${imported.warnings.slice(0, 3).join('\n• ')}`
            : '';
        setConfirmDialog({
          title: 'Impor Dokumen untuk Diperiksa?',
          message: `File "${imported.fileName}" terdeteksi sebagai: ${detected.label} (${detected.confidence}% yakin).\n\nIsi bagian "${activeChapter.title}" akan diganti dan mode pemeriksaan disesuaikan otomatis.${warningNote}`,
          confirmLabel: 'Impor & Periksa',
          onConfirm: () => {
            editorHandleRef.current?.replaceChapterHtml(imported.html);
            if (detected.detectedType !== 'umum') {
              handleApplyDetectedFormat(detected.detectedType);
            }
            setInspectorTab('audit');
            setSaveState({
              status: 'saved',
              label: `Diimpor (${DOCUMENT_TYPE_REGISTRY[detected.detectedType].shortLabel}): ${imported.fileName}`,
            });
          },
        });
      } catch (err) {
        alert(
          err instanceof Error
            ? err.message
            : 'Gagal membaca file dokumen. Pastikan file .docx/.pdf/.txt/.md tidak rusak atau terenkripsi.'
        );
      }
    },
    [activeChapter.title, handleApplyDetectedFormat]
  );

  // Restore / Import Backup JSON
  const handleImportJson = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseImportedThesisJson(text);
      if (!parsed) {
        alert('File JSON tidak valid atau bukan format backup AntiSlop Docs.');
        return;
      }
      setConfirmDialog({
        title: 'Pulihkan Backup JSON?',
        message: `Naskah "${parsed.metadata.title}" (${parsed.chapters.length} bab, ${parsed.references.length} referensi) akan dimuat ke workspace Anda.`,
        confirmLabel: 'Pulihkan Backup',
        onConfirm: async () => {
          await saveThesisAsync(parsed);
          const updatedList = await listProjectsAsync();
          setProjects(updatedList);
          setThesis(parsed);
          const nextCh =
            parsed.chapters.find((c) => c.id === 'ch-bab1') ?? parsed.chapters[0];
          setActiveChapterId(nextCh.id);
          editorHandleRef.current?.replaceChapterHtml(nextCh.content);
          setSaveState({ status: 'saved', label: `Dipulihkan: ${file.name}` });
        },
      });
    } catch {
      alert('Gagal membaca file backup JSON.');
    }
  }, []);

  const handleInsertCitation = useCallback((key: string) => {
    editorHandleRef.current?.insertCitation(key);
  }, []);

  const handleInsertFigureRef = useCallback((figId: string) => {
    editorHandleRef.current?.insertRawText(`[[ref:${figId}]]`);
  }, []);

  const handleInsertFigureEmbed = useCallback((figId: string) => {
    editorHandleRef.current?.insertRawText(`\n[[embed:${figId}]]\n`);
  }, []);

  const handleAddReference = useCallback((ref: ReferenceItem) => {
    setThesis((prev) => ({
      ...prev,
      references: [...prev.references, ref],
    }));
  }, []);

  const handleAddReferencesBatch = useCallback((refs: ReferenceItem[]) => {
    setThesis((prev) => {
      const existingKeys = new Set(prev.references.map((r) => r.key));
      const fresh = refs.filter((r) => !existingKeys.has(r.key));
      return {
        ...prev,
        references: [...prev.references, ...fresh],
      };
    });
  }, []);

  const handleUpdateReference = useCallback(
    (id: string, patch: Partial<ReferenceItem>) => {
      setThesis((prev) => ({
        ...prev,
        references: prev.references.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
    },
    []
  );

  const handleUpdateReferenceStatus = useCallback(
    (id: string, status: VerificationStatus) => {
      setThesis((prev) => ({
        ...prev,
        references: prev.references.map((r) =>
          r.id === id ? { ...r, verificationStatus: status } : r
        ),
      }));
    },
    []
  );

  const handleDeleteReference = useCallback(
    (id: string) => {
      const target = thesis.references.find((r) => r.id === id);
      setConfirmDialog({
        title: 'Hapus Referensi?',
        message: `Referensi "@${target?.key ?? ''}" akan dihapus dari Daftar Pustaka.`,
        confirmLabel: 'Hapus',
        danger: true,
        onConfirm: () => {
          setThesis((prev) => ({
            ...prev,
            references: prev.references.filter((r) => r.id !== id),
          }));
        },
      });
    },
    [thesis.references]
  );

  const handleAddFigure = useCallback((fig: FigureItem) => {
    setThesis((prev) => ({
      ...prev,
      figures: [...prev.figures, fig],
    }));
  }, []);

  const handleUpdateFigure = useCallback((id: string, patch: Partial<FigureItem>) => {
    setThesis((prev) => ({
      ...prev,
      figures: prev.figures.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }, []);

  const handleDeleteFigure = useCallback(
    (id: string) => {
      const target = thesis.figures.find((f) => f.id === id);
      setConfirmDialog({
        title: 'Hapus Gambar/Tabel?',
        message: `"${target?.caption ?? 'Item ini'}" akan dihapus dari daftar media.`,
        confirmLabel: 'Hapus',
        danger: true,
        onConfirm: () => {
          setThesis((prev) => ({
            ...prev,
            figures: prev.figures.filter((f) => f.id !== id),
          }));
        },
      });
    },
    [thesis.figures]
  );

  const handleUpdateMetadata = useCallback((patch: Partial<ThesisMetadata>) => {
    setThesis((prev) => ({
      ...prev,
      metadata: { ...prev.metadata, ...patch },
    }));
  }, []);

  const handleSaveSnapshot = useCallback(
    (label: string) => {
      const newSnap: ThesisSnapshot = {
        id: `snap-${Date.now()}`,
        label,
        createdAt: new Date().toISOString(),
        totalWords,
        chapters: JSON.parse(JSON.stringify(thesis.chapters)) as Chapter[],
      };
      setSnapshots((prev) => {
        const next = [newSnap, ...prev];
        void saveSnapshotsAsync(thesis.id, next);
        return next;
      });
    },
    [thesis.id, thesis.chapters, totalWords]
  );

  const handleRestoreSnapshot = useCallback(
    (snap: ThesisSnapshot) => {
      setConfirmDialog({
        title: 'Pulihkan Snapshot Versi?',
        message: `Seluruh isi bab saat ini akan digantikan oleh versi "${snap.label}". Pastikan Anda sudah menyimpan snapshot versi sekarang jika masih diperlukan.`,
        confirmLabel: 'Pulihkan Versi',
        onConfirm: () => {
          const cloned = JSON.parse(JSON.stringify(snap.chapters)) as Chapter[];
          setThesis((prev) => ({ ...prev, chapters: cloned }));
          const matching =
            cloned.find((c) => c.id === activeChapterId) ?? cloned[0];
          if (matching) {
            setActiveChapterId(matching.id);
            editorHandleRef.current?.replaceChapterHtml(matching.content);
          }
          setShowSnapshots(false);
        },
      });
    },
    [activeChapterId]
  );

  const handleDeleteSnapshot = useCallback(
    (id: string) => {
      setSnapshots((prev) => {
        const next = prev.filter((s) => s.id !== id);
        void saveSnapshotsAsync(thesis.id, next);
        return next;
      });
    },
    [thesis.id]
  );

  const handleChangeDailyTarget = useCallback((newTarget: number) => {
    setDailyProgress((prev) => {
      const next = { ...prev, targetWords: newTarget };
      saveDailyProgress(next);
      return next;
    });
  }, []);

  const handleExportDocx = async () => {
    setIsExporting(true);
    try {
      const { exportThesisToDocx } = await import('./utils/exportDocx');
      await exportThesisToDocx(thesis);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(thesis, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    saveAs(blob, `backup-dokumen-${thesis.metadata.year}.json`);
  };

  const handleExportMarkdown = () => {
    const md = thesis.chapters
      .map((ch) => {
        const heading = ch.subtitle ? `# ${ch.title} — ${ch.subtitle}` : `# ${ch.title}`;
        return `${heading}\n\n${htmlToPlainText(ch.content)}`;
      })
      .join('\n\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const safeName = (thesis.metadata.title || 'dokumen')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40);
    saveAs(blob, `${safeName || 'dokumen'}.md`);
  };

  const handleExportPlainText = () => {
    const txt = thesis.chapters
      .map((ch) => {
        const heading = ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title;
        return `${heading}\n${'='.repeat(heading.length)}\n\n${htmlToPlainText(ch.content)}`;
      })
      .join('\n\n\n');
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const safeName = (thesis.metadata.title || 'dokumen')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40);
    saveAs(blob, `${safeName || 'dokumen'}.txt`);
  };

  const handleQuickSaveSnapshot = useCallback(() => {
    const label = `Simpan ${new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    handleSaveSnapshot(label);
    setSaveState({ status: 'saved', label: `Snapshot tersimpan (${label})` });
  }, [handleSaveSnapshot]);

  const handleResetDemo = () => {
    setConfirmDialog({
      title: 'Reset ke Contoh Skripsi?',
      message:
        'Seluruh perubahan pada proyek aktif akan dihapus dan dikembalikan ke naskah contoh bawaan. Disarankan membuat Backup JSON terlebih dahulu.',
      confirmLabel: 'Ya, Reset Sekarang',
      danger: true,
      onConfirm: async () => {
        const fresh = await resetProjectToDemoAsync(thesis.id);
        setThesis(fresh);
        const bab1 = fresh.chapters.find((c) => c.id === 'ch-bab1') ?? fresh.chapters[0];
        setActiveChapterId(bab1.id);
        editorHandleRef.current?.replaceChapterHtml(bab1.content);
      },
    });
  };

  const fixableDiagnostics = useMemo(
    () =>
      (analysis?.diagnostics ?? []).filter(
        (d) => enabledCategories[d.category] !== false && d.suggestion !== undefined
      ),
    [analysis?.diagnostics, enabledCategories]
  );

  return (
    <>
      <div className="no-print flex flex-col h-screen w-screen overflow-hidden bg-[#F4F3EE]">
        {/* Classic Office Word Processor Menu Bar */}
        {!zenMode && (
          <OfficeMenuBar
            zenMode={zenMode}
            darkMode={darkMode}
            showLeftSidebar={showLeftSidebar}
            showRightInspector={showRightInspector}
            fixableCount={fixableDiagnostics.length}
            onNewBlankDoc={() => handleCreateProject(lang === 'en' ? 'Untitled Document' : 'Dokumen Baru')}
            onOpenInsertModal={() => setShowInsertModal(true)}
            onOpenTemplates={() => setAddonsModalTab('templates')}
            onOpenAddons={() => setAddonsModalTab('addons')}
            onOpenFileAsNewDoc={handleOpenFileAsNewDoc}
            onImportFileToActive={handleImportDocx}
            onImportJson={handleImportJson}
            onQuickSaveSnapshot={handleQuickSaveSnapshot}
            onRunLocalAutoBackup={() => void handleRunLocalAutoBackup()}
            onOpenBackupManager={() => setShowBackupModal(true)}
            onExportDocx={handleExportDocx}
            onExportMarkdown={handleExportMarkdown}
            onExportPlainText={handleExportPlainText}
            onExportJson={handleExportJson}
            onPrintPdf={handlePrintPdf}
            onResetDemo={handleResetDemo}
            onFixAll={() => handleApplyAllFixes(fixableDiagnostics)}
            onToggleZen={() => setZenMode((z) => !z)}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onToggleLeftSidebar={() => setShowLeftSidebar((v) => !v)}
            onToggleRightInspector={() => setShowRightInspector((v) => !v)}
            onAddChapter={handleAddChapter}
            onOpenMediaTab={() => {
              setShowRightInspector(true);
              setInspectorTab('media');
            }}
            onOpenCitationTab={() => {
              setShowRightInspector(true);
              setInspectorTab('references');
            }}
            onOpenFormatTab={() => {
              setShowRightInspector(true);
              setInspectorTab('format');
            }}
            onOpenAuditTab={() => {
              setShowRightInspector(true);
              setInspectorTab('audit');
            }}
            onOpenHumanizerTab={() => {
              setShowRightInspector(true);
              setInspectorTab('humanizer');
            }}
            onOpenTutorial={() => setShowTutorial(true)}
            onOpenAlignment={() => setShowAlignment(true)}
            onOpenSnapshots={() => setShowSnapshots(true)}
            onDownloadAuditReport={handleDownloadAuditReport}
            onOpenCommentsModal={() => setShowCommentsModal(true)}
            onOpenStyleGuideModal={() => setShowStyleGuideModal(true)}
            onOpenBatchAuditModal={() => setShowBatchAuditModal(true)}
            onOpenThesisElementsModal={() => setShowThesisElementsModal(true)}
            editorHandleRef={editorHandleRef}
          />
        )}

        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Sidebar (hidden in Zen Mode or toggled off) */}
          {!zenMode && showLeftSidebar && (
          <ChapterSidebar
            projects={projects}
            activeProjectId={thesis.id}
            enabledAddons={enabledAddons}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onDeleteProject={handleDeleteProject}
            chapters={thesis.chapters}
            activeChapterId={activeChapter.id}
            wordCountsByChapter={wordCountsByChapter}
            totalWords={totalWords}
            snapshotCount={snapshots.length}
            onSelectChapter={(id) => {
              setActiveChapterId(id);
              setActiveDiagnosticId(null);
            }}
            onAddChapter={handleAddChapter}
            onUpdateChapter={handleUpdateChapter}
            onMoveChapter={handleMoveChapter}
            onDeleteChapter={handleDeleteChapter}
            onImportDocx={handleImportDocx}
            onImportJson={handleImportJson}
            onOpenInsertModal={() => setShowInsertModal(true)}
            onOpenThesisElementsModal={() => setShowThesisElementsModal(true)}
            onOpenAddons={(tab = 'templates') => setAddonsModalTab(tab)}
            onOpenAlignment={() => setShowAlignment(true)}
            onOpenSnapshots={() => setShowSnapshots(true)}
            onExportDocx={handleExportDocx}
            onPrintPdf={handlePrintPdf}
            onExportJson={handleExportJson}
            onResetDemo={handleResetDemo}
            isExporting={isExporting}
          />
        )}

        {/* Center: Main Universal Document Editor */}
        <main className="flex-1 flex flex-col min-w-0 h-full">
          {/* Top Status Strip (Material Design 3) */}
          <header className="h-11 shrink-0 px-4 bg-[#F7F9FC] border-b border-[#DDE3EA] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {enabledAddons.includes('autodetect') && (
                <button
                  type="button"
                  onClick={() => setInspectorTab('audit')}
                  title={`${t('auditDetectedFormat')}: ${detection.label} (${detection.confidence}%)`}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold cursor-pointer hover:bg-[#C2D7FC]"
                >
                  <ScanSearch className="w-3 h-3" />
                  {DOCUMENT_TYPE_REGISTRY[detection.detectedType].shortLabel}
                  <span className="font-mono opacity-80">{detection.confidence}%</span>
                </button>
              )}

              {/* Auto-Detected Document Language Badge (independent of UI language) */}
              {analysis?.metrics.detectedLanguage && (
                <button
                  type="button"
                  onClick={() => setInspectorTab('audit')}
                  title={t('headerDocLangTooltip')}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold cursor-pointer hover:bg-emerald-100"
                >
                  <Languages className="w-3 h-3" />
                  {analysis.metrics.detectedLanguage === 'en'
                    ? t('headerDocLangEn')
                    : analysis.metrics.detectedLanguage === 'mixed'
                      ? t('headerDocLangMixed')
                      : t('headerDocLangId')}
                  <span className="font-mono opacity-80">
                    {analysis.metrics.languageConfidence ?? 100}%
                  </span>
                </button>
              )}

              {hasOriginalDocx && (
                <div className="inline-flex rounded-full bg-[#E8EEF6] p-0.5 border border-[#DDE3EA] shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('original')}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                      viewMode === 'original'
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-[#444746] hover:text-[#1F1F1F]'
                    }`}
                  >
                    {t('headerPreviewOriginal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('free_edit')}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                      viewMode === 'free_edit'
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-[#444746] hover:text-[#1F1F1F]'
                    }`}
                  >
                    {t('headerFreeEdit')}
                  </button>
                </div>
              )}

              <span className="text-xs font-semibold text-[#1F1F1F] truncate">
                {zenMode
                  ? `${activeChapter.title} — ${t('headerZenModeTitle')}`
                  : thesis.metadata.title}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {enabledAddons.includes('pomodoro') && (
                <PomodoroWidget
                  wordsToday={wordsToday}
                  dailyTarget={dailyProgress.targetWords}
                  onChangeTarget={handleChangeDailyTarget}
                />
              )}

              <button
                type="button"
                onClick={() => setZenMode((z) => !z)}
                title={zenMode ? 'Keluar Mode Fokus' : 'Masuk Mode Fokus (Zen Mode)'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                  zenMode
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {zenMode ? (
                  <>
                    <Minimize2 className="w-3 h-3" /> {t('headerZenExit')}
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3" /> {t('headerZenEnter')}
                  </>
                )}
              </button>

              {!zenMode && (
                <span
                  title={saveState.label}
                  className={`hidden xl:inline-flex items-center gap-1.5 text-[11px] font-medium ${
                    saveState.status === 'error'
                      ? 'text-red-700'
                      : saveState.status === 'saving'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {saveState.status === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        saveState.status === 'saving'
                          ? 'bg-amber-500 animate-pulse'
                          : 'bg-emerald-500'
                      }`}
                    />
                  )}
                  <span className="max-w-44 truncate">{saveState.label}</span>
                </span>
              )}
            </div>
          </header>

          {/* Main Workspace: Faithful Original .docx Preview OR TipTap Editor */}
          <div className="flex-1 min-h-0">
            {isOriginalPreviewMode && thesis.originalDocxBase64 ? (
              <Suspense
                fallback={
                  <div className="flex items-center justify-center h-full text-xs text-stone-500">
                    Memuat pratinjau DOCX…
                  </div>
                }
              >
                <OriginalDocxPreview
                  originalDocxBase64={thesis.originalDocxBase64}
                  fileName={thesis.originalFileName || `${thesis.metadata.title}.docx`}
                  pendingPatches={pendingPatches}
                  freeEditMode={viewMode === 'free_edit'}
                  wordCount={analysis?.metrics.wordCount ?? totalWords}
                  diagnosticCount={analysis?.diagnostics.length ?? 0}
                  isApplying={isApplyingPatches}
                  onToggleFreeEdit={() =>
                    setViewMode((m) => (m === 'free_edit' ? 'original' : 'free_edit'))
                  }
                  onManualEditsChange={handleManualDocxEdits}
                  onApplyAndDownloadOriginal={handleApplyAndDownloadOriginalDocx}
                  onClearPendingPatches={handleClearPendingPatches}
                  onDropDocumentFile={handleOpenFileAsNewDoc}
                />
              </Suspense>
            ) : (
              <ThesisEditor
                projectId={thesis.id}
                chapter={activeChapter}
                metadata={thesis.metadata}
                enabledAddons={enabledAddons}
                diagnostics={analysis?.diagnostics ?? []}
                activeDiagnosticId={activeDiagnosticId}
                enabledCategories={enabledCategories}
                zenMode={zenMode}
                references={thesis.references}
                numberedFigures={numberedFigures}
                onChangeContent={handleChangeContent}
                onUpdateMetadata={handleUpdateMetadata}
                onSelectDiagnostic={handleSelectDiagnosticFromEditor}
                onOpenCitationPicker={() => setInspectorTab('references')}
                onOpenFigurePicker={() => setInspectorTab('media')}
                onSelectionChange={setEditorSelection}
                onQuickHumanizeSelection={handleQuickHumanizeSelection}
                onDropDocumentFile={handleOpenFileAsNewDoc}
                editorHandleRef={editorHandleRef}
              />
            )}
          </div>
        </main>

        {/* Right Sidebar (hidden in Zen Mode or toggled off) */}
        {!zenMode && showRightInspector && (
          <InspectorPanel
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            isOriginalPreviewMode={isOriginalPreviewMode}
            queuedPatchCount={pendingPatches.length}
            enabledAddons={enabledAddons}
            detection={detection}
            onApplyDetectedFormat={handleApplyDetectedFormat}
            analysis={analysis}
            docAuditSummary={docAuditSummary}
            isAnalyzing={isAnalyzing}
            activeDiagnosticId={activeDiagnosticId}
            enabledCategories={enabledCategories}
            ignoredCount={ignoredDiagnostics.length}
            onToggleCategory={handleToggleCategory}
            onSelectDiagnostic={handleSelectDiagnosticFromPanel}
            onApplyFix={handleApplyFix}
            onApplyAllFixes={handleApplyAllFixes}
            onIgnoreDiagnostic={handleIgnoreDiagnostic}
            onClearIgnored={handleClearIgnored}
            onJumpToChapter={(chId) => {
              setActiveChapterId(chId);
              setActiveDiagnosticId(null);
            }}
            references={thesis.references}
            citationOrder={citationOrder}
            figures={thesis.figures}
            chapters={thesis.chapters}
            activeChapterId={activeChapter.id}
            metadata={thesis.metadata}
            onInsertCitation={handleInsertCitation}
            onInsertFigureRef={handleInsertFigureRef}
            onInsertFigureEmbed={handleInsertFigureEmbed}
            onAddReference={handleAddReference}
            onAddReferencesBatch={handleAddReferencesBatch}
            onUpdateReference={handleUpdateReference}
            onUpdateReferenceStatus={handleUpdateReferenceStatus}
            onDeleteReference={handleDeleteReference}
            onAddFigure={handleAddFigure}
            onUpdateFigure={handleUpdateFigure}
            onDeleteFigure={handleDeleteFigure}
            onUpdateMetadata={handleUpdateMetadata}
            aiSettings={aiSettings}
            onUpdateAiSettings={handleUpdateAiSettings}
            editorSelection={editorSelection}
            activeChapterPlainText={activePlainText}
            onApplyAiToSelection={handleApplyAiToSelection}
            onApplyAiToChapter={handleApplyAiToChapter}
            onApplyAiDiagnosticRewrite={handleApplyAiDiagnosticRewrite}
            onQueueCustomDocxPatch={handleQueueCustomDocxPatch}
            onInsertAiText={handleInsertAiText}
            quickHumanizeRequest={quickHumanizeRequest}
            customDictionary={customDictionary}
            onAddCustomWord={handleAddCustomWord}
            onRemoveCustomWord={handleRemoveCustomWord}
            commentStats={{
              open: (thesis.comments ?? []).filter((c) => !c.resolved).length,
              total: (thesis.comments ?? []).length,
            }}
            activeStyleRulesCount={activeCustomRules.length}
            onDownloadAuditReport={handleDownloadAuditReport}
            onOpenCommentsModal={() => setShowCommentsModal(true)}
            onOpenStyleGuideModal={() => setShowStyleGuideModal(true)}
            onOpenBatchAuditModal={() => setShowBatchAuditModal(true)}
            onOpenThesisElementsModal={() => setShowThesisElementsModal(true)}
            thesisElementsMissingCount={thesisElementsMissingCount}
            onOneClickApplyAndDownloadDocx={(diags) => void handleOneClickApplyAndDownloadDocx(diags)}
            onClearPendingPatches={handleClearPendingPatches}
          />
        )}
        </div>
      </div>

      {/* Add-on & Template Gallery Modal */}
      <Suspense fallback={null}>
        {addonsModalTab && (
          <AddonTemplateModal
            initialTab={addonsModalTab}
            enabledAddons={enabledAddons}
            onToggleAddon={handleToggleAddon}
            onCreateFromTemplate={handleCreateFromTemplate}
            onApplyTemplateToCurrent={handleApplyTemplateToCurrent}
            onClose={() => setAddonsModalTab(null)}
          />
        )}

        {/* Alignment Matrix Modal */}
        {showAlignment && (
          <AlignmentModal
            report={alignmentReport}
            onClose={() => setShowAlignment(false)}
            onJumpToChapter={(chId) => setActiveChapterId(chId)}
          />
        )}

        {/* Snapshot & Diff Modal */}
        {showSnapshots && (
          <SnapshotModal
            snapshots={snapshots}
            currentChapter={activeChapter}
            onSaveSnapshot={handleSaveSnapshot}
            onRestoreSnapshot={handleRestoreSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onClose={() => setShowSnapshots(false)}
          />
        )}

        {/* Local Auto-Backup Restore Modal */}
        {showBackupModal && (
          <BackupModal
            currentDocument={thesis}
            onRestoreDocument={(restored) => {
              setThesis(restored);
              const firstCh = restored.chapters[0];
              if (firstCh) {
                setActiveChapterId(firstCh.id);
                editorHandleRef.current?.replaceChapterHtml(firstCh.content);
              }
              setSaveState({ status: 'saved', label: `Backup dipulihkan: ${restored.metadata.title}` });
            }}
            onClose={() => setShowBackupModal(false)}
          />
        )}
        {/* Interactive In-App Tutorial / Walkthrough Modal */}
        {showTutorial && (
          <TutorialModal
            onClose={() => setShowTutorial(false)}
            onJumpToTab={(tab) => {
              setShowRightInspector(true);
              setInspectorTab(tab);
            }}
            onOpenTemplates={() => setAddonsModalTab('templates')}
            onOpenBackups={() => setShowBackupModal(true)}
          />
        )}

        {/* Checklist Catatan Revisi & Komentar Modal */}
        {showCommentsModal && (
          <ReviewCommentsModal
            chapters={thesis.chapters}
            activeChapterId={activeChapter.id}
            selectedQuote={editorSelection?.text}
            comments={thesis.comments ?? []}
            onAddComment={handleAddComment}
            onToggleResolve={handleToggleResolveComment}
            onDeleteComment={handleDeleteComment}
            onJumpToChapter={(chId) => setActiveChapterId(chId)}
            onClose={() => setShowCommentsModal(false)}
          />
        )}

        {/* Batch Audit Multi-Dokumen Modal */}
        {showBatchAuditModal && (
          <BatchAuditModal
            customDictionary={customDictionary}
            customRules={activeCustomRules}
            onOpenFileInWorkspace={handleOpenFileAsNewDoc}
            onClose={() => setShowBatchAuditModal(false)}
          />
        )}

        {/* Thesis Structural Elements Checker & 1-Click Fixer Modal */}
        {showThesisElementsModal && (
          <ThesisElementsModal
            document={thesis}
            onFixElement={handleFixThesisElement}
            onFixAllElements={handleFixAllThesisElements}
            onJumpToChapter={(chId) => {
              setActiveChapterId(chId);
              setActiveDiagnosticId(null);
            }}
            onClose={() => setShowThesisElementsModal(false)}
          />
        )}

        {/* Unified Insert / Open Document Modal */}
        {showInsertModal && (
          <InsertDocumentModal
            activeSectionTitle={activeChapter.title}
            onOpenFileAsNewDoc={handleOpenFileAsNewDoc}
            onImportFileToActive={handleImportDocx}
            onPasteTextAsNewDoc={(title, text) => void handlePasteTextAsNewDoc(title, text)}
            onPasteTextIntoActive={handlePasteTextIntoActive}
            onNewBlankDoc={() =>
              handleCreateProject(lang === 'en' ? 'Untitled Document' : 'Dokumen Baru')
            }
            onOpenTemplates={() => setAddonsModalTab('templates')}
            onOpenBatchAudit={() => setShowBatchAuditModal(true)}
            onClose={() => setShowInsertModal(false)}
          />
        )}

        {/* Custom Style Guide & Rule Pack Modal */}
        {showStyleGuideModal && (
          <StyleGuideModal
            packs={stylePacks}
            onUpdatePacks={handleUpdateStylePacks}
            onApplyFormatPatch={(patch) => {
              handleUpdateMetadata(patch);
              setSaveState({ status: 'saved', label: 'Format Style Guide diterapkan' });
            }}
            onClose={() => setShowStyleGuideModal(false)}
          />
        )}
      </Suspense>

      {/* Reusable Confirmation Modal */}
      {confirmDialog && (
        <ConfirmModal
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}

      {/* Print / PDF View */}
      <PrintPreviewView thesis={thesis} />
    </>
  );
}

export default App;
