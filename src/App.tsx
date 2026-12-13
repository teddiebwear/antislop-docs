import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import { Maximize2, Minimize2, AlertCircle } from 'lucide-react';
import {
  Chapter,
  DiagnosticItem,
  FigureItem,
  ReferenceItem,
  ThesisDocument,
  ThesisMetadata,
  ThesisProjectSummary,
  ThesisSnapshot,
  VerificationStatus,
} from './types/thesis';
import { DEFAULT_THESIS } from './data/defaultThesis';
import {
  createNewProjectAsync,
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
import { exportThesisToDocx } from './utils/exportDocx';
import { importDocxFile } from './utils/importDocx';
import { buildAlignmentReport } from './utils/alignment';
import { htmlToPlainText } from './utils/diff';
import { analyzeChapterText, getDiagnosticSignature } from './engine/analyzer';
import { useThesisAnalyzer } from './hooks/useThesisAnalyzer';
import { ChapterSidebar } from './components/ChapterSidebar';
import { EditorHandle, ThesisEditor } from './components/ThesisEditor';
import {
  ChapterAuditSummary,
  InspectorPanel,
  InspectorTab,
} from './components/InspectorPanel';
import { PrintPreviewView } from './components/PrintPreviewView';
import { AlignmentModal } from './components/AlignmentModal';
import { SnapshotModal } from './components/SnapshotModal';
import { PomodoroWidget } from './components/PomodoroWidget';
import { ConfirmDialogState, ConfirmModal } from './components/ConfirmModal';

function countWordsFromHtml(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function App() {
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
  const [showAlignment, setShowAlignment] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);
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

  // Web Worker analysis on active chapter
  const { result: analysis, isAnalyzing } = useThesisAnalyzer(
    activeChapter.id,
    `${activeChapter.title} ${activeChapter.subtitle ?? ''}`,
    activePlainText,
    thesis.references,
    thesis.figures,
    allCitedKeysAcrossDoc,
    ignoredDiagnostics
  );

  // Whole-document audit summary across all chapters
  const docAuditSummary: ChapterAuditSummary[] = useMemo(() => {
    return thesis.chapters.map((ch) => {
      const res = analyzeChapterText({
        chapterId: ch.id,
        chapterTitle: `${ch.title} ${ch.subtitle ?? ''}`,
        plainText: htmlToPlainText(ch.content),
        references: thesis.references,
        figures: thesis.figures,
        allCitedKeysAcrossDoc,
        ignoredDiagnostics,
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
    thesis.references,
    thesis.figures,
    allCitedKeysAcrossDoc,
    ignoredDiagnostics,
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

  const handleApplyFix = useCallback((diag: DiagnosticItem) => {
    editorHandleRef.current?.applyFix(diag);
    setActiveDiagnosticId(null);
  }, []);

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
    editorHandleRef.current?.replaceChapterHtml(nextCh.content);
    setActiveDiagnosticId(null);
  }, []);

  const handleCreateProject = useCallback(async (title: string) => {
    const created = await createNewProjectAsync(title);
    const updatedList = await listProjectsAsync();
    setProjects(updatedList);
    setThesis(created);
    setSnapshots([]);
    const nextCh = created.chapters.find((c) => c.id === 'ch-bab1') ?? created.chapters[0];
    setActiveChapterId(nextCh.id);
    editorHandleRef.current?.replaceChapterHtml(nextCh.content);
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
    const nextNum = thesis.chapters.filter((c) => c.kind === 'chapter').length + 1;
    const newChapter: Chapter = {
      id: `ch-custom-${Date.now()}`,
      title: `BAB ${nextNum}`,
      subtitle: 'BAGIAN BARU',
      kind: 'chapter',
      targetWords: 1000,
      content: `<h2>${nextNum}.1 Subbab Pertama</h2><p>Tuliskan uraian akademik Anda di sini.</p>`,
    };
    setThesis((prev) => ({
      ...prev,
      chapters: [...prev.chapters, newChapter],
    }));
    setActiveChapterId(newChapter.id);
  }, [thesis.chapters]);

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

  // Import DOCX with overwrite confirmation & Mammoth warning display
  const handleImportDocx = useCallback(
    async (file: File) => {
      try {
        const imported = await importDocxFile(file);
        const warningNote =
          imported.warnings.length > 0
            ? `\n\nCatatan konversi (${imported.warnings.length}):\n• ${imported.warnings.slice(0, 3).join('\n• ')}`
            : '';
        setConfirmDialog({
          title: 'Timpa Isi Bab Aktif dengan .docx?',
          message: `File "${imported.fileName}" akan menimpa seluruh isi pada "${activeChapter.title}". Lanjutkan?${warningNote}`,
          confirmLabel: 'Impor & Timpa',
          onConfirm: () => {
            editorHandleRef.current?.replaceChapterHtml(imported.html);
            setSaveState({ status: 'saved', label: `Diimpor: ${imported.fileName}` });
          },
        });
      } catch {
        alert('Gagal membaca file .docx. Pastikan file tidak rusak atau terenkripsi.');
      }
    },
    [activeChapter.title]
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
    saveAs(blob, `backup-skripsi-${thesis.metadata.year}.json`);
  };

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

  return (
    <>
      <div className="no-print flex h-screen w-screen overflow-hidden bg-[#F4F3EE]">
        {/* Left Sidebar (hidden in Zen Mode) */}
        {!zenMode && (
          <ChapterSidebar
            projects={projects}
            activeProjectId={thesis.id}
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
            onOpenAlignment={() => setShowAlignment(true)}
            onOpenSnapshots={() => setShowSnapshots(true)}
            onExportDocx={handleExportDocx}
            onPrintPdf={handlePrintPdf}
            onExportJson={handleExportJson}
            onResetDemo={handleResetDemo}
            isExporting={isExporting}
          />
        )}

        {/* Center: Main Academic Editor */}
        <main className="flex-1 flex flex-col min-w-0 h-full">
          {/* Top Status Strip */}
          <header className="h-11 shrink-0 px-4 bg-[#F8F7F3] border-b border-stone-200/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-stone-800 truncate">
                {zenMode
                  ? `${activeChapter.title} — Mode Fokus (Zen)`
                  : thesis.metadata.title}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <PomodoroWidget
                wordsToday={wordsToday}
                dailyTarget={dailyProgress.targetWords}
                onChangeTarget={handleChangeDailyTarget}
              />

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
                    <Minimize2 className="w-3 h-3" /> Keluar Zen
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3" /> Zen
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

          {/* WYSIWYG Editor */}
          <div className="flex-1 min-h-0">
            <ThesisEditor
              chapter={activeChapter}
              diagnostics={analysis?.diagnostics ?? []}
              activeDiagnosticId={activeDiagnosticId}
              enabledCategories={enabledCategories}
              zenMode={zenMode}
              references={thesis.references}
              numberedFigures={numberedFigures}
              onChangeContent={handleChangeContent}
              onSelectDiagnostic={handleSelectDiagnosticFromEditor}
              onOpenCitationPicker={() => setInspectorTab('references')}
              onOpenFigurePicker={() => setInspectorTab('media')}
              editorHandleRef={editorHandleRef}
            />
          </div>
        </main>

        {/* Right Sidebar (hidden in Zen Mode) */}
        {!zenMode && (
          <InspectorPanel
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            analysis={analysis}
            docAuditSummary={docAuditSummary}
            isAnalyzing={isAnalyzing}
            activeDiagnosticId={activeDiagnosticId}
            enabledCategories={enabledCategories}
            ignoredCount={ignoredDiagnostics.length}
            onToggleCategory={handleToggleCategory}
            onSelectDiagnostic={handleSelectDiagnosticFromPanel}
            onApplyFix={handleApplyFix}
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
          />
        )}
      </div>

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
