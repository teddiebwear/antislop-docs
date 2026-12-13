import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import { Maximize2, Minimize2 } from 'lucide-react';
import {
  Chapter,
  DiagnosticItem,
  FigureItem,
  ReferenceItem,
  ThesisDocument,
  ThesisMetadata,
  ThesisSnapshot,
  VerificationStatus,
} from './types/thesis';
import {
  loadDailyProgress,
  loadSnapshots,
  loadThesis,
  resetThesis,
  saveDailyProgress,
  saveSnapshots,
  saveThesis,
} from './utils/storage';
import { extractCitedKeysFromHtml } from './utils/citations';
import { exportThesisToDocx } from './utils/exportDocx';
import { importDocxFile } from './utils/importDocx';
import { buildAlignmentReport } from './utils/alignment';
import { useThesisAnalyzer } from './hooks/useThesisAnalyzer';
import { ChapterSidebar } from './components/ChapterSidebar';
import { EditorHandle, ThesisEditor } from './components/ThesisEditor';
import { InspectorPanel, InspectorTab } from './components/InspectorPanel';
import { PrintPreviewView } from './components/PrintPreviewView';
import { AlignmentModal } from './components/AlignmentModal';
import { SnapshotModal } from './components/SnapshotModal';
import { PomodoroWidget } from './components/PomodoroWidget';

function countWordsFromHtml(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function App() {
  const [thesis, setThesis] = useState<ThesisDocument>(() => loadThesis());
  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    const initial = loadThesis();
    const bab1 = initial.chapters.find((c) => c.id === 'ch-bab1');
    return bab1 ? bab1.id : initial.chapters[0].id;
  });

  const [snapshots, setSnapshots] = useState<ThesisSnapshot[]>(() => loadSnapshots());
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
  const [isExporting, setIsExporting] = useState(false);
  const [saveLabel, setSaveLabel] = useState('Tersimpan lokal');

  const editorHandleRef = useRef<EditorHandle | null>(null);

  const activeChapter = useMemo(
    () =>
      thesis.chapters.find((c) => c.id === activeChapterId) ?? thesis.chapters[0],
    [thesis.chapters, activeChapterId]
  );

  // Auto-save thesis to localStorage
  useEffect(() => {
    setSaveLabel('Menyimpan…');
    const timer = window.setTimeout(() => {
      saveThesis(thesis);
      setSaveLabel('Tersimpan lokal');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [thesis]);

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

  const allCitedKeysAcrossDoc = useMemo(() => {
    const set = new Set<string>();
    for (const ch of thesis.chapters) {
      extractCitedKeysFromHtml(ch.content).forEach((k) => set.add(k));
    }
    return Array.from(set);
  }, [thesis.chapters]);

  const alignmentReport = useMemo(
    () => buildAlignmentReport(thesis.chapters),
    [thesis.chapters]
  );

  // Web Worker analysis on active chapter
  const { result: analysis, isAnalyzing } = useThesisAnalyzer(
    activeChapter.id,
    `${activeChapter.title} ${activeChapter.subtitle ?? ''}`,
    activePlainText,
    thesis.references,
    thesis.figures,
    allCitedKeysAcrossDoc
  );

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

  const handleToggleCategory = useCallback((cat: string) => {
    setEnabledCategories((prev) => ({ ...prev, [cat]: prev[cat] === false }));
  }, []);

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

  const handleDeleteChapter = useCallback(
    (id: string) => {
      setThesis((prev) => {
        const filtered = prev.chapters.filter((c) => c.id !== id);
        if (filtered.length === 0) return prev;
        if (activeChapterId === id) {
          setActiveChapterId(filtered[0].id);
        }
        return { ...prev, chapters: filtered };
      });
    },
    [activeChapterId]
  );

  const handleImportDocx = useCallback(async (file: File) => {
    try {
      const imported = await importDocxFile(file);
      editorHandleRef.current?.replaceChapterHtml(imported.html);
      setSaveLabel(`Diimpor: ${imported.fileName}`);
    } catch {
      alert('Gagal membaca file .docx. Pastikan file tidak rusak atau terenkripsi.');
    }
  }, []);

  const handleInsertCitation = useCallback((key: string) => {
    editorHandleRef.current?.insertCitation(key);
  }, []);

  const handleInsertFigureRef = useCallback((figId: string) => {
    editorHandleRef.current?.insertRawText(`[[ref:${figId}]]`);
  }, []);

  const handleAddReference = useCallback((ref: ReferenceItem) => {
    setThesis((prev) => ({
      ...prev,
      references: [...prev.references, ref],
    }));
  }, []);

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

  const handleDeleteReference = useCallback((id: string) => {
    setThesis((prev) => ({
      ...prev,
      references: prev.references.filter((r) => r.id !== id),
    }));
  }, []);

  const handleAddFigure = useCallback((fig: FigureItem) => {
    setThesis((prev) => ({
      ...prev,
      figures: [...prev.figures, fig],
    }));
  }, []);

  const handleDeleteFigure = useCallback((id: string) => {
    setThesis((prev) => ({
      ...prev,
      figures: prev.figures.filter((f) => f.id !== id),
    }));
  }, []);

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
        saveSnapshots(next);
        return next;
      });
    },
    [thesis.chapters, totalWords]
  );

  const handleRestoreSnapshot = useCallback(
    (snap: ThesisSnapshot) => {
      const cloned = JSON.parse(JSON.stringify(snap.chapters)) as Chapter[];
      setThesis((prev) => ({ ...prev, chapters: cloned }));
      const matching = cloned.find((c) => c.id === activeChapterId) ?? cloned[0];
      if (matching) {
        setActiveChapterId(matching.id);
        editorHandleRef.current?.replaceChapterHtml(matching.content);
      }
    },
    [activeChapterId]
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSnapshots(next);
      return next;
    });
  }, []);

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
    const fresh = resetThesis();
    setThesis(fresh);
    setActiveChapterId('ch-bab1');
  };

  return (
    <>
      <div className="no-print flex h-screen w-screen overflow-hidden bg-[#F4F3EE]">
        {/* Left Sidebar (hidden in Zen Mode) */}
        {!zenMode && (
          <ChapterSidebar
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
            onDeleteChapter={handleDeleteChapter}
            onImportDocx={handleImportDocx}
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
                {zenMode ? `${activeChapter.title} — Mode Fokus (Zen)` : thesis.metadata.title}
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
                <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {saveLabel}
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
            isAnalyzing={isAnalyzing}
            activeDiagnosticId={activeDiagnosticId}
            enabledCategories={enabledCategories}
            onToggleCategory={handleToggleCategory}
            onSelectDiagnostic={handleSelectDiagnosticFromPanel}
            onApplyFix={handleApplyFix}
            references={thesis.references}
            figures={thesis.figures}
            chapters={thesis.chapters}
            activeChapterId={activeChapter.id}
            metadata={thesis.metadata}
            onInsertCitation={handleInsertCitation}
            onInsertFigureRef={handleInsertFigureRef}
            onAddReference={handleAddReference}
            onUpdateReferenceStatus={handleUpdateReferenceStatus}
            onDeleteReference={handleDeleteReference}
            onAddFigure={handleAddFigure}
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

      {/* Print / PDF View */}
      <PrintPreviewView thesis={thesis} />
    </>
  );
}

export default App;
