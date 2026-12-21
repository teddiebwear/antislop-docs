import React, { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  BookOpen,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  Wand2,
  Plus,
  Trash2,
  Zap,
  FileCode2,
  Image as ImageIcon,
  Table as TableIcon,
  SearchCheck,
  ShieldAlert,
  Loader2,
  EyeOff,
  Pencil,
  Upload,
  LayoutList,
  ScanSearch,
  Sparkle,
  Bot,
  RefreshCw,
  Download,
  BookA,
  FileSearch,
  MessageSquare,
  BookCheck,
  FileSpreadsheet,
  Languages,
  ListChecks,
  GraduationCap,
  RotateCcw,
} from 'lucide-react';
import { formatDocumentLanguageLabel, useLanguage } from '../utils/i18n';
import { saveAs } from 'file-saver';
import {
  AddonId,
  AnalysisResult,
  Chapter,
  CitationStyle,
  DiagnosticItem,
  DocumentDetectionResult,
  DocumentType,
  FigureItem,
  ReferenceItem,
  ThesisMetadata,
  VerificationStatus,
} from '../types/thesis';
import { DOCUMENT_TYPE_REGISTRY } from '../engine/detector';
import {
  exportReferencesToBibTeX,
  exportReferencesToRIS,
  fetchZoteroLocalItems,
  formatReferenceEntry,
  orderReferencesForStyle,
  parseAnyReferenceFormat,
} from '../utils/citations';
import { computeCrossChapterSimilarity, computeTextSimilarity } from '../utils/similarity';
import { fetchReferenceByDoi, verifyReferenceOnline } from '../utils/crossref';
import { McpCitationPanel } from './McpCitationPanel';
import {
  EditorSelectionSnapshot,
  HumanizerPanel,
} from './HumanizerPanel';
import {
  AiRewriterSettings,
  extractSurroundingContext,
  HumanizeMode,
  requestAiRewrite,
} from '../utils/aiRewriterClient';
import { computeWordDiff } from '../utils/diff';
import { computeNumberedFigures } from '../utils/figures';
import { CAMPUS_PRESETS } from '../data/defaultThesis';

export type InspectorTab = 'audit' | 'humanizer' | 'references' | 'media' | 'format';

export interface ChapterAuditSummary {
  chapterId: string;
  title: string;
  issueCount: number;
  naturalnessScore: number;
}

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  isOriginalPreviewMode?: boolean;
  queuedPatchCount?: number;
  enabledAddons: AddonId[];
  detection: DocumentDetectionResult;
  onApplyDetectedFormat: (type: DocumentType) => void;
  analysis: AnalysisResult | null;
  docAuditSummary: ChapterAuditSummary[];
  isAnalyzing: boolean;
  activeDiagnosticId: string | null;
  enabledCategories: Record<string, boolean>;
  ignoredCount: number;
  onToggleCategory: (cat: string) => void;
  onSelectDiagnostic: (diag: DiagnosticItem) => void;
  onApplyFix: (diag: DiagnosticItem) => void;
  onApplyAllFixes: (diags: DiagnosticItem[]) => void;
  onIgnoreDiagnostic: (diag: DiagnosticItem) => void;
  onClearIgnored: () => void;
  onJumpToChapter: (chapterId: string) => void;
  references: ReferenceItem[];
  citationOrder: string[];
  figures: FigureItem[];
  chapters: Chapter[];
  activeChapterId: string;
  metadata: ThesisMetadata;
  onInsertCitation: (key: string) => void;
  onInsertFigureRef: (figId: string) => void;
  onInsertFigureEmbed: (figId: string) => void;
  onAddReference: (ref: ReferenceItem) => void;
  onAddReferencesBatch: (refs: ReferenceItem[]) => void;
  onUpdateReference: (id: string, patch: Partial<ReferenceItem>) => void;
  onUpdateReferenceStatus: (id: string, status: VerificationStatus) => void;
  onDeleteReference: (id: string) => void;
  onAddFigure: (fig: FigureItem) => void;
  onUpdateFigure: (id: string, patch: Partial<FigureItem>) => void;
  onDeleteFigure: (id: string) => void;
  onUpdateMetadata: (patch: Partial<ThesisMetadata>) => void;
  // AI Humanizer props
  aiSettings: AiRewriterSettings;
  onUpdateAiSettings: (next: AiRewriterSettings) => void;
  editorSelection: EditorSelectionSnapshot | null;
  activeChapterPlainText: string;
  onApplyAiToSelection: (rewrittenText: string, range: { from: number; to: number }) => void;
  onApplyAiToChapter: (rewrittenText: string) => void;
  onApplyAiDiagnosticRewrite: (diag: DiagnosticItem, originalSlice: string, rewrittenText: string) => void;
  onQueueCustomDocxPatch: (originalText: string, rewrittenText: string) => void;
  onInsertAiText: (rewrittenText: string) => void;
  quickHumanizeRequest?: {
    mode: HumanizeMode;
    selection: EditorSelectionSnapshot;
    nonce: number;
  } | null;
  // Custom dictionary props
  customDictionary: string[];
  onAddCustomWord: (word: string) => void;
  onRemoveCustomWord: (word: string) => void;
  // Audit Report, Comments, Style Guide, & Batch Audit callbacks
  commentStats?: { open: number; total: number };
  activeStyleRulesCount?: number;
  onDownloadAuditReport?: () => void;
  onOpenCommentsModal?: () => void;
  onOpenStyleGuideModal?: () => void;
  onOpenBatchAuditModal?: () => void;
  onOpenThesisElementsModal?: () => void;
  thesisElementsMissingCount?: number;
  onOneClickApplyAndDownloadDocx?: (diags: DiagnosticItem[]) => void;
  onClearPendingPatches?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onChangeTab,
  isOriginalPreviewMode = false,
  queuedPatchCount = 0,
  enabledAddons,
  detection,
  onApplyDetectedFormat,
  analysis,
  docAuditSummary,
  isAnalyzing,
  activeDiagnosticId,
  enabledCategories,
  ignoredCount,
  onToggleCategory,
  onSelectDiagnostic,
  onApplyFix,
  onApplyAllFixes,
  onIgnoreDiagnostic,
  onClearIgnored,
  onJumpToChapter,
  references,
  citationOrder,
  figures,
  chapters,
  activeChapterId,
  metadata,
  onInsertCitation,
  onInsertFigureRef,
  onInsertFigureEmbed,
  onAddReference,
  onAddReferencesBatch,
  onUpdateReference,
  onUpdateReferenceStatus,
  onDeleteReference,
  onAddFigure,
  onUpdateFigure,
  onDeleteFigure,
  onUpdateMetadata,
  aiSettings,
  onUpdateAiSettings,
  editorSelection,
  activeChapterPlainText,
  onApplyAiToSelection,
  onApplyAiToChapter,
  onApplyAiDiagnosticRewrite,
  onQueueCustomDocxPatch,
  onInsertAiText,
  quickHumanizeRequest,
  customDictionary,
  onAddCustomWord,
  onRemoveCustomWord,
  commentStats = { open: 0, total: 0 },
  activeStyleRulesCount = 0,
  onDownloadAuditReport,
  onOpenCommentsModal,
  onOpenStyleGuideModal,
  onOpenBatchAuditModal,
  onOpenThesisElementsModal,
  thesisElementsMissingCount = 0,
  onOneClickApplyAndDownloadDocx,
  onClearPendingPatches,
}) => {
  const { lang, t } = useLanguage();
  // Manual review checklist state for Fix Queue
  const [showManualQueue, setShowManualQueue] = useState(false);
  const [excludedFixIds, setExcludedFixIds] = useState<Set<string>>(() => new Set());
  // Reference form states
  const [refMode, setRefMode] = useState<
    'doi' | 'scholar' | 'mendeley' | 'zotero' | 'bibtex' | 'manual'
  >('doi');
  const [zoteroQuery, setZoteroQuery] = useState('');
  const [zoteroLoading, setZoteroLoading] = useState(false);
  const [zoteroMessage, setZoteroMessage] = useState('');
  const [zoteroResults, setZoteroResults] = useState<ReferenceItem[]>([]);
  const [doiInput, setDoiInput] = useState('');
  const [doiLoading, setDoiLoading] = useState(false);
  const [doiMessage, setDoiMessage] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const [bibtexInput, setBibtexInput] = useState('');
  const [bibtexError, setBibtexError] = useState('');
  const bibFileInputRef = useRef<HTMLInputElement | null>(null);

  const [newKey, setNewKey] = useState('');
  const [newAuthors, setNewAuthors] = useState('');
  const [newYear, setNewYear] = useState('2025');
  const [newTitle, setNewTitle] = useState('');
  const [newSource, setNewSource] = useState('');

  // Edit existing reference state
  const [editingRefId, setEditingRefId] = useState<string | null>(null);
  const [editRefDraft, setEditRefDraft] = useState<Partial<ReferenceItem>>({});

  // Media (Figure/Table) form states
  const [mediaKind, setMediaKind] = useState<'figure' | 'table'>('figure');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaImageData, setMediaImageData] = useState<string | undefined>(undefined);
  const [tableCsv, setTableCsv] = useState(
    'Metrik, Baseline, Usulan\nF1-Score, 95.1%, 94.2%\nRAM, 512 MB, 302 MB'
  );

  // Edit existing figure/table state
  const [editingFigId, setEditingFigId] = useState<string | null>(null);
  const [editFigCaption, setEditFigCaption] = useState('');
  const [editFigChapterId, setEditFigChapterId] = useState('');
  const [editFigCsv, setEditFigCsv] = useState('');

  const [showDocOverview, setShowDocOverview] = useState(false);
  const [showToolsCard, setShowToolsCard] = useState(false);
  const [newDictWord, setNewDictWord] = useState('');
  const [similarityCompareText, setSimilarityCompareText] = useState('');
  const [claimSearchReq, setClaimSearchReq] = useState<{
    query: string;
    target: 'scholar' | 'mendeley';
    nonce: number;
  } | null>(null);

  const handleFindSourceForClaim = (diag: DiagnosticItem, target: 'scholar' | 'mendeley') => {
    const context = extractSurroundingContext(activeChapterPlainText, diag.start, diag.end, 90);
    // Extract a clean, concise academic search phrase (~8 words)
    const cleaned = context
      .replace(/\[@[^\]]+\]|\[\[(?:ref|embed):[^\]]+\]\]/g, '')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 8)
      .join(' ');
    const query = cleaned || diag.matchedText;
    setRefMode(target);
    onChangeTab('references');
    setClaimSearchReq({ query, target, nonce: Date.now() });
  };

  const crossChapterMatches = useMemo(
    () => (showToolsCard ? computeCrossChapterSimilarity(chapters) : []),
    [showToolsCard, chapters]
  );

  const externalSimilarity = useMemo(() => {
    if (!similarityCompareText.trim() || !activeChapterPlainText.trim()) return null;
    return computeTextSimilarity(activeChapterPlainText, similarityCompareText);
  }, [activeChapterPlainText, similarityCompareText]);

  const handleExportBibtexFile = () => {
    if (references.length === 0) return;
    const bib = exportReferencesToBibTeX(references);
    const blob = new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' });
    const safeTitle = (metadata.title || 'referensi').replace(/[^a-zA-Z0-9-_]+/g, '_');
    saveAs(blob, `${safeTitle}.bib`);
  };

  const handleExportRisFile = () => {
    if (references.length === 0) return;
    const ris = exportReferencesToRIS(references);
    const blob = new Blob([ris], { type: 'application/x-research-info-systems;charset=utf-8' });
    const safeTitle = (metadata.title || 'referensi').replace(/[^a-zA-Z0-9-_]+/g, '_');
    saveAs(blob, `${safeTitle}.ris`);
  };

  const handleFetchZoteroDesktop = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setZoteroLoading(true);
    setZoteroMessage('');
    const res = await fetchZoteroLocalItems(zoteroQuery);
    setZoteroResults(res.items);
    setZoteroMessage(res.message ?? '');
    setZoteroLoading(false);
  };

  // Per-diagnostic inline AI paraphrase state
  const [diagAiLoadingId, setDiagAiLoadingId] = useState<string | null>(null);
  const [diagAiDrafts, setDiagAiDrafts] = useState<
    Record<string, { original: string; rewritten: string; error?: string }>
  >({});

  const handleParaphraseDiagnostic = async (diag: DiagnosticItem) => {
    const exactSlice =
      diag.start >= 0 &&
      diag.end > diag.start &&
      diag.end <= activeChapterPlainText.length
        ? activeChapterPlainText.slice(diag.start, diag.end)
        : diag.matchedText;

    setDiagAiLoadingId(diag.id);
    setDiagAiDrafts((prev) => ({
      ...prev,
      [diag.id]: { original: exactSlice, rewritten: '', error: undefined },
    }));

    try {
      const mode =
        diag.category === 'slop'
          ? 'anti_slop'
          : diag.ruleId === 'style-long-sentence'
            ? 'concise'
            : diag.category === 'style'
              ? 'vary_flow'
              : 'formal';
      const surrounding = extractSurroundingContext(
        activeChapterPlainText,
        diag.start,
        diag.end
      );
      const res = await requestAiRewrite({
        text: exactSlice,
        mode,
        settings: aiSettings,
        documentType: DOCUMENT_TYPE_REGISTRY[metadata.documentType].label,
        diagnosticContext: {
          title: diag.title,
          message: diag.message,
          surroundingContext: surrounding,
        },
      });
      setDiagAiDrafts((prev) => ({
        ...prev,
        [diag.id]: { original: exactSlice, rewritten: res.rewrittenText },
      }));
    } catch (err) {
      setDiagAiDrafts((prev) => ({
        ...prev,
        [diag.id]: {
          original: exactSlice,
          rewritten: '',
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      setDiagAiLoadingId(null);
    }
  };

  const metrics = analysis?.metrics;
  const numberedFigures = useMemo(
    () => computeNumberedFigures(figures, chapters),
    [figures, chapters]
  );

  const displayReferences = useMemo(
    () => orderReferencesForStyle(references, metadata.citationStyle, citationOrder),
    [references, metadata.citationStyle, citationOrder]
  );

  const visibleDiagnostics = (analysis?.diagnostics ?? []).filter(
    (d) => enabledCategories[d.category] !== false
  );
  const fixableDiagnostics = visibleDiagnostics.filter(
    (d) => d.suggestion !== undefined
  );

  const tabs = [
    { id: 'audit' as const, label: t('tabAudit'), icon: Sparkles, show: true },
    { id: 'humanizer' as const, label: 'AI', icon: Bot, show: true },
    {
      id: 'references' as const,
      label: t('tabCitations'),
      icon: BookOpen,
      show: enabledAddons.includes('citations'),
    },
    {
      id: 'media' as const,
      label: t('tabMedia'),
      icon: ImageIcon,
      show: enabledAddons.includes('media'),
    },
    { id: 'format' as const, label: t('tabFormat'), icon: Sliders, show: true },
  ].filter((t) => t.show);

  const totalDocIssues = docAuditSummary.reduce((acc, s) => acc + s.issueCount, 0);
  const avgDocNaturalness =
    docAuditSummary.length > 0
      ? Math.round(
          docAuditSummary.reduce((acc, s) => acc + s.naturalnessScore, 0) /
            docAuditSummary.length
        )
      : 100;

  const handleDoiFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doiInput.trim()) return;
    setDoiLoading(true);
    setDoiMessage('');
    try {
      const item = await fetchReferenceByDoi(doiInput);
      if (!item) {
        setDoiMessage(
          'DOI tidak ditemukan di Crossref. Periksa kembali atau waspadai sitasi fiktif.'
        );
      } else {
        onAddReference(item);
        setDoiInput('');
        setDoiMessage(`Berhasil ditambahkan & terverifikasi: @${item.key}`);
      }
    } catch {
      setDoiMessage('Gagal terhubung ke Crossref (cek koneksi internet).');
    } finally {
      setDoiLoading(false);
    }
  };

  const handleVerifyRef = async (ref: ReferenceItem) => {
    setVerifyingId(ref.id);
    const status = await verifyReferenceOnline(ref);
    onUpdateReferenceStatus(ref.id, status);
    setVerifyingId(null);
  };

  const handleManualAddRef = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newTitle.trim() || !newAuthors.trim()) return;
    onAddReference({
      id: `ref-${Date.now()}`,
      key: newKey.trim().replace(/\s+/g, ''),
      authors: newAuthors.trim(),
      year: newYear.trim() || '2025',
      title: newTitle.trim(),
      source: newSource.trim() || 'Jurnal Akademik',
      type: 'journal',
      verificationStatus: 'unverified',
    });
    setNewKey('');
    setNewAuthors('');
    setNewTitle('');
    setNewSource('');
  };

  const handleImportBibtexText = (raw: string) => {
    const parsedList = parseAnyReferenceFormat(raw);
    if (parsedList.length === 0) {
      setBibtexError(
        'Format tidak dikenali. Mendukung BibTeX (.bib), RIS (.ris), atau Zotero CSL-JSON (.json).'
      );
      return;
    }
    onAddReferencesBatch(
      parsedList.map((r) => ({ ...r, verificationStatus: 'unverified' as const }))
    );
    setBibtexInput('');
    setBibtexError('');
  };

  const handleBibFileUpload = async (file: File) => {
    const text = await file.text();
    handleImportBibtexText(text);
  };

  const startEditRef = (ref: ReferenceItem) => {
    setEditingRefId(ref.id);
    setEditRefDraft({
      key: ref.key,
      authors: ref.authors,
      year: ref.year,
      title: ref.title,
      source: ref.source,
      volume: ref.volume ?? '',
      pages: ref.pages ?? '',
      doi: ref.doi ?? '',
    });
  };

  const saveEditRef = (id: string) => {
    onUpdateReference(id, {
      key: (editRefDraft.key ?? '').trim().replace(/\s+/g, '') || 'Ref',
      authors: (editRefDraft.authors ?? '').trim() || 'Anonim',
      year: (editRefDraft.year ?? '').trim() || '2025',
      title: (editRefDraft.title ?? '').trim() || 'Tanpa Judul',
      source: (editRefDraft.source ?? '').trim() || 'Sumber Akademik',
      volume: (editRefDraft.volume ?? '').trim() || undefined,
      pages: (editRefDraft.pages ?? '').trim() || undefined,
      doi: (editRefDraft.doi ?? '').trim() || undefined,
    });
    setEditingRefId(null);
  };

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaImageData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaCaption.trim()) return;
    const id = `${mediaKind === 'figure' ? 'fig' : 'tab'}-${Date.now().toString(36)}`;

    if (mediaKind === 'table') {
      const lines = tableCsv
        .split('\n')
        .map((l) => l.split(',').map((c) => c.trim()))
        .filter((r) => r.some(Boolean));
      const headers = lines[0] ?? ['Kolom 1', 'Kolom 2'];
      const rows = lines.slice(1);
      onAddFigure({
        id,
        kind: 'table',
        chapterId: activeChapterId,
        caption: mediaCaption.trim(),
        tableHeaders: headers,
        tableRows: rows.length > 0 ? rows : [['-', '-']],
      });
    } else {
      onAddFigure({
        id,
        kind: 'figure',
        chapterId: activeChapterId,
        caption: mediaCaption.trim(),
        imageDataUrl: mediaImageData,
      });
    }
    setMediaCaption('');
    setMediaImageData(undefined);
  };

  const startEditFigure = (fig: FigureItem) => {
    setEditingFigId(fig.id);
    setEditFigCaption(fig.caption);
    setEditFigChapterId(fig.chapterId);
    if (fig.kind === 'table') {
      const allRows = [fig.tableHeaders ?? [], ...(fig.tableRows ?? [])];
      setEditFigCsv(allRows.map((r) => r.join(', ')).join('\n'));
    } else {
      setEditFigCsv('');
    }
  };

  const saveEditFigure = (fig: FigureItem) => {
    if (fig.kind === 'table') {
      const lines = editFigCsv
        .split('\n')
        .map((l) => l.split(',').map((c) => c.trim()))
        .filter((r) => r.some(Boolean));
      const headers = lines[0] ?? ['Kolom 1', 'Kolom 2'];
      const rows = lines.slice(1);
      onUpdateFigure(fig.id, {
        caption: editFigCaption.trim() || fig.caption,
        chapterId: editFigChapterId || fig.chapterId,
        tableHeaders: headers,
        tableRows: rows.length > 0 ? rows : [['-', '-']],
      });
    } else {
      onUpdateFigure(fig.id, {
        caption: editFigCaption.trim() || fig.caption,
        chapterId: editFigChapterId || fig.chapterId,
      });
    }
    setEditingFigId(null);
  };

  const scoreColor = (score: number) => {
    if (score >= 80) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (score >= 60) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-red-700 bg-red-50 border-red-200';
  };

  const categoryBadge = (cat: DiagnosticItem['category']) => {
    switch (cat) {
      case 'slop':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'linter':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'citation':
        return 'bg-violet-100 text-violet-800 border-violet-200';
      case 'claim':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-sky-100 text-sky-800 border-sky-200';
    }
  };

  const categoryLabel = (cat: DiagnosticItem['category']) => {
    switch (cat) {
      case 'slop':
        return t('auditCatSlop');
      case 'linter':
        return t('auditCatLinter');
      case 'citation':
        return t('auditCatCitation');
      case 'claim':
        return t('auditCatClaim');
      default:
        return t('auditCatStyle');
    }
  };

  return (
    <aside className="no-print w-84 shrink-0 bg-[#F7F9FC] border-l border-[#DDE3EA] flex flex-col h-full">
      {/* Material 3 Segmented Tabs */}
      <div
        className="grid p-1.5 gap-1 bg-[#EDF2FA] border-b border-[#DDE3EA]"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#D3E3FD] text-[#041E49] shadow-2xs'
                  : 'text-[#444746] hover:bg-[#E1E9F4]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AUTO-DETECT, FIX-ALL, ANTI-SLOP & LINTER */}
      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Auto-Detect Document Format Card */}
          {enabledAddons.includes('autodetect') && (
            <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800">
                  <ScanSearch className="w-3.5 h-3.5 text-amber-600" />
                  Auto-Detect Format
                </span>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                  {detection.confidence}% yakin
                </span>
              </div>

              <div className="text-xs font-bold text-stone-900">
                {detection.label}
              </div>

              {/* Detected Document Language Strip */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#EDF2FA]/80 border border-[#D3E3FD]">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#041E49]">
                  <Languages className="w-3.5 h-3.5 text-[#0B57D0]" />
                  {t('auditDocLanguage')}: {formatDocumentLanguageLabel(metrics?.detectedLanguage, lang)}
                </span>
                <span className="text-[10px] font-mono font-semibold text-[#0B57D0]">
                  {metrics?.languageConfidence ?? 100}%
                </span>
              </div>
              <p className="text-[10px] text-stone-500 leading-snug">
                {t('auditDocLangAutoNote')}
              </p>

              {detection.matchedSignals.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {detection.matchedSignals.slice(0, 3).map((sig, i) => (
                    <span
                      key={i}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600"
                    >
                      {sig}
                    </span>
                  ))}
                </div>
              )}

              {detection.detectedType !== metadata.documentType && (
                <button
                  type="button"
                  onClick={() => onApplyDetectedFormat(detection.detectedType)}
                  className="w-full py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  Terapkan Mode “{DOCUMENT_TYPE_REGISTRY[detection.detectedType].shortLabel}”
                </button>
              )}

              {detection.missingExpectedSections.length > 0 && (
                <div className="pt-2 border-t border-stone-100">
                  <div className="text-[10px] font-semibold text-amber-800 mb-1">
                    Kelengkapan Struktur ({detection.missingExpectedSections.length} belum terdeteksi):
                  </div>
                  <ul className="space-y-0.5 text-[10px] text-stone-600 list-disc pl-4">
                    {detection.missingExpectedSections.map((sec, i) => (
                      <li key={i}>{sec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* One-Click Fix Queue + Manual Review Checklist */}
          {enabledAddons.includes('autofix') && (fixableDiagnostics.length > 0 || (isOriginalPreviewMode && queuedPatchCount > 0)) && (() => {
            const selectedFixes = fixableDiagnostics.filter((d) => !excludedFixIds.has(d.id));
            const allSelected = selectedFixes.length === fixableDiagnostics.length && fixableDiagnostics.length > 0;
            const en = lang === 'en';
            return (
              <div className="bg-white rounded-2xl border border-[#C2D7FC] shadow-2xs p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#041E49]">
                    <Sparkle className="w-3.5 h-3.5 text-[#0B57D0]" />
                    {en ? 'One-Click Fix Queue' : 'Antrean Perbaikan 1-Klik'}
                  </span>
                  {fixableDiagnostics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManualQueue((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold cursor-pointer"
                    >
                      <ListChecks className="w-3 h-3" />
                      {showManualQueue
                        ? en
                          ? 'Hide Manual'
                          : 'Tutup Manual'
                        : en
                          ? `Manual Review (${selectedFixes.length}/${fixableDiagnostics.length})`
                          : `Tinjau Manual (${selectedFixes.length}/${fixableDiagnostics.length})`}
                    </button>
                  )}
                </div>

                {/* Primary 1-Click Action */}
                {isOriginalPreviewMode ? (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={selectedFixes.length === 0 && queuedPatchCount === 0}
                      onClick={() =>
                        onOneClickApplyAndDownloadDocx
                          ? onOneClickApplyAndDownloadDocx(selectedFixes)
                          : onApplyAllFixes(selectedFixes)
                      }
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-40 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {en
                        ? `1-Click Fix & Download Original .docx (${selectedFixes.length + queuedPatchCount})`
                        : `1-Klik Perbaiki & Unduh .docx Asli (${selectedFixes.length + queuedPatchCount})`}
                    </button>
                    {queuedPatchCount > 0 && (
                      <div className="flex items-center justify-between text-[10px] text-[#041E49] bg-[#EDF2FA] px-2.5 py-1 rounded-lg">
                        <span>
                          {en
                            ? `${queuedPatchCount} fixes already queued`
                            : `${queuedPatchCount} perbaikan sudah di antrean`}
                        </span>
                        {onClearPendingPatches && (
                          <button
                            type="button"
                            onClick={onClearPendingPatches}
                            className="inline-flex items-center gap-0.5 text-red-700 hover:underline font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Reset
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={selectedFixes.length === 0}
                    onClick={() => onApplyAllFixes(selectedFixes)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-40 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Sparkle className="w-3.5 h-3.5" />
                    {en
                      ? `1-Click Fix Selected (${selectedFixes.length} issues)`
                      : `Perbaiki 1-Klik (${selectedFixes.length} isu terpilih)`}
                  </button>
                )}

                {/* Expandable Manual Review Checklist */}
                {showManualQueue && fixableDiagnostics.length > 0 && (
                  <div className="pt-2 border-t border-[#DDE3EA] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#5F6368]">
                        {en
                          ? 'Uncheck any item to skip it:'
                          : 'Hapus centang jika ingin melewati perbaikan:'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExcludedFixIds(
                            allSelected
                              ? new Set(fixableDiagnostics.map((d) => d.id))
                              : new Set()
                          )
                        }
                        className="text-[#0B57D0] font-semibold hover:underline cursor-pointer"
                      >
                        {allSelected
                          ? en
                            ? 'Unselect All'
                            : 'Batal Semua'
                          : en
                            ? 'Select All'
                            : 'Pilih Semua'}
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                      {fixableDiagnostics.map((d) => {
                        const checked = !excludedFixIds.has(d.id);
                        return (
                          <div
                            key={d.id}
                            className={`flex items-start justify-between gap-2 p-1.5 rounded-lg border text-[10px] ${
                              checked
                                ? 'bg-[#F7F9FC] border-[#DDE3EA]'
                                : 'bg-stone-50 border-stone-200 opacity-60'
                            }`}
                          >
                            <label className="flex items-start gap-1.5 min-w-0 cursor-pointer flex-1">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setExcludedFixIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(d.id)) next.delete(d.id);
                                    else next.add(d.id);
                                    return next;
                                  })
                                }
                                className="mt-0.5 rounded border-stone-300 text-[#0B57D0] cursor-pointer"
                              />
                              <span className="min-w-0 truncate">
                                <span className="line-through text-red-700 font-mono">
                                  {d.matchedText}
                                </span>{' '}
                                →{' '}
                                <span className="text-emerald-700 font-semibold font-mono">
                                  {d.suggestion}
                                </span>
                              </span>
                            </label>
                            <button
                              type="button"
                              onClick={() => onApplyFix(d)}
                              className="shrink-0 px-1.5 py-0.5 rounded bg-white hover:bg-[#D3E3FD] border border-[#DDE3EA] text-[#041E49] font-semibold cursor-pointer"
                            >
                              {t('auditApplyFix')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {/* Whole-Document Audit Summary + Quick Tools Strip */}
          <div className="bg-white rounded-xl border border-stone-200/90 p-2.5 space-y-2">
            <button
              type="button"
              onClick={() => setShowDocOverview((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                <LayoutList className="w-3.5 h-3.5 text-stone-500" />
                Ringkasan Seluruh Naskah
              </span>
              <span className="text-[10px] font-mono text-stone-500">
                Skor {avgDocNaturalness} · {totalDocIssues} temuan
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-stone-100">
              {onOpenThesisElementsModal && (
                <button
                  type="button"
                  onClick={onOpenThesisElementsModal}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-amber-700" />
                  {lang === 'en'
                    ? 'Thesis Elements (TOC, Figures, Tables, Refs)'
                    : 'Elemen Skripsi (Daftar Isi, Gambar, Tabel, Pustaka)'}
                  {thesisElementsMissingCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[9px] font-mono">
                      {thesisElementsMissingCount}
                    </span>
                  )}
                </button>
              )}
              {onDownloadAuditReport && (
                <button
                  type="button"
                  onClick={onDownloadAuditReport}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Laporan Audit
                </button>
              )}
              {onOpenCommentsModal && (
                <button
                  type="button"
                  onClick={onOpenCommentsModal}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3" />
                  Revisi ({commentStats.total - commentStats.open}/{commentStats.total})
                </button>
              )}
              {onOpenStyleGuideModal && (
                <button
                  type="button"
                  onClick={onOpenStyleGuideModal}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-semibold cursor-pointer"
                >
                  <BookCheck className="w-3 h-3" />
                  Style Guide ({activeStyleRulesCount})
                </button>
              )}
              {onOpenBatchAuditModal && (
                <button
                  type="button"
                  onClick={onOpenBatchAuditModal}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  Batch Audit
                </button>
              )}
            </div>

            {showDocOverview && (
              <div className="mt-2 pt-2 border-t border-stone-100 space-y-1">
                {docAuditSummary.map((s) => (
                  <button
                    key={s.chapterId}
                    type="button"
                    onClick={() => onJumpToChapter(s.chapterId)}
                    className={`w-full flex items-center justify-between px-2 py-1 rounded text-[11px] hover:bg-stone-100 cursor-pointer ${
                      s.chapterId === activeChapterId
                        ? 'bg-stone-100 font-semibold text-stone-900'
                        : 'text-stone-600'
                    }`}
                  >
                    <span className="truncate">{s.title}</span>
                    <span className="font-mono text-[10px] shrink-0">
                      {s.issueCount === 0 ? (
                        <span className="text-emerald-600">Bersih</span>
                      ) : (
                        <span className="text-amber-700">{s.issueCount} isu</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Score Cards */}
          <div className="grid grid-cols-3 gap-1.5">
            <div
              className={`rounded-xl border p-2 ${scoreColor(metrics?.naturalnessScore ?? 100)}`}
            >
              <div className="text-[9px] font-semibold uppercase tracking-wider opacity-80">
                {t('auditScoreNatural')}
              </div>
              <div className="text-xl font-bold font-mono mt-0.5">
                {metrics?.naturalnessScore ?? 100}
              </div>
              <div className="text-[9px] opacity-80 truncate">
                {metrics?.slopCount ?? 0} slop
              </div>
            </div>

            <div
              className={`rounded-xl border p-2 ${scoreColor(metrics?.burstinessScore ?? 75)}`}
            >
              <div className="text-[9px] font-semibold uppercase tracking-wider opacity-80">
                Burstiness
              </div>
              <div className="text-xl font-bold font-mono mt-0.5">
                {metrics?.burstinessScore ?? 75}
              </div>
              <div className="text-[9px] opacity-80 truncate">
                ~{metrics?.avgSentenceLength ?? 0} {t('sidebarWordsUnit')}
              </div>
            </div>

            <div
              className={`rounded-xl border p-2 ${scoreColor(metrics?.lexicalDiversity ?? 80)}`}
            >
              <div className="text-[9px] font-semibold uppercase tracking-wider opacity-80">
                {lang === 'en' ? 'Lexicon' : 'Kosakata'}
              </div>
              <div className="text-xl font-bold font-mono mt-0.5">
                {metrics?.lexicalDiversity ?? 100}
                <span className="text-[10px]">%</span>
              </div>
              <div className="text-[9px] opacity-80 truncate">
                {lang === 'en' ? 'Diversity' : 'Keragaman'}
              </div>
            </div>
          </div>

          {/* Readability & Fog Index Strip */}
          <div className="bg-white rounded-xl border border-stone-200/90 px-2.5 py-2 flex items-center justify-between gap-2 text-[10px]">
            <div>
              <span className="font-semibold text-stone-700">{t('auditScoreReadability')}:</span>{' '}
              <span className="font-mono font-bold text-[#0B57D0]">
                {metrics?.readabilityScore ?? 65}
              </span>{' '}
              <span className="text-stone-500">
                ({metrics?.readabilityLabel ?? (lang === 'en' ? 'Ideal Academic' : 'Akademik Ideal')})
              </span>
            </div>
            <div className="font-mono text-stone-500 shrink-0">
              Fog {metrics?.fogIndex ?? 10}
              {(metrics?.longParagraphCount ?? 0) > 0 && (
                <span className="ml-1.5 text-amber-700 font-semibold">
                  · {metrics?.longParagraphCount} prg panjang
                </span>
              )}
            </div>
          </div>

          {/* Collapsible Custom Dictionary & Local Similarity Checker */}
          <div className="bg-white rounded-xl border border-stone-200/90 p-2.5">
            <button
              type="button"
              onClick={() => setShowToolsCard((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                <FileSearch className="w-3.5 h-3.5 text-stone-500" />
                Kamus Kustom & Cek Kemiripan
              </span>
              <span className="text-[10px] font-mono text-stone-500">
                {customDictionary.length} kata
              </span>
            </button>

            {showToolsCard && (
              <div className="mt-2.5 pt-2.5 border-t border-stone-100 space-y-3">
                {/* Custom Dictionary */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold text-stone-700 inline-flex items-center gap-1">
                    <BookA className="w-3 h-3 text-amber-600" />
                    Kamus Kustom (abaikan kata lintas proyek)
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newDictWord.trim()) return;
                      onAddCustomWord(newDictWord.trim());
                      setNewDictWord('');
                    }}
                    className="flex gap-1"
                  >
                    <input
                      type="text"
                      value={newDictWord}
                      onChange={(e) => setNewDictWord(e.target.value)}
                      placeholder="Tambah istilah khusus..."
                      className="flex-1 text-[11px] px-2 py-1 rounded border border-stone-200"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded bg-stone-900 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      + Tambah
                    </button>
                  </form>
                  {customDictionary.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {customDictionary.map((w) => (
                        <span
                          key={w}
                          className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-700"
                        >
                          {w}
                          <button
                            type="button"
                            onClick={() => onRemoveCustomWord(w)}
                            className="text-stone-400 hover:text-red-600 cursor-pointer"
                            title="Hapus dari kamus"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cross-Chapter & External Similarity */}
                <div className="space-y-1.5 pt-2 border-t border-stone-100">
                  <div className="text-[10px] font-semibold text-stone-700">
                    Cek Kemiripan Lokal (5-gram)
                  </div>
                  {crossChapterMatches.length === 0 ? (
                    <div className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                      Tidak ada duplikasi antar bab (≥5%).
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {crossChapterMatches.slice(0, 3).map((m, i) => (
                        <div
                          key={i}
                          className="text-[10px] bg-amber-50 border border-amber-200 rounded p-1.5 text-amber-900"
                        >
                          <div className="font-semibold">
                            {m.sourceLabel} ↔ {m.targetLabel}: {m.similarityPct}%
                          </div>
                          <div className="text-[9px] opacity-80 truncate">
                            “{m.sharedPhrases[0]}”
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={similarityCompareText}
                    onChange={(e) => setSimilarityCompareText(e.target.value)}
                    placeholder="Tempel kutipan/teks PDF sumber untuk cek % kemiripan dengan bab aktif..."
                    className="w-full text-[10px] p-1.5 rounded border border-stone-200"
                  />
                  {externalSimilarity && (
                    <div className="text-[10px] px-2 py-1 rounded bg-stone-100 text-stone-700">
                      Kemiripan terhadap sumber:{' '}
                      <strong
                        className={
                          externalSimilarity.similarityPct >= 20
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }
                      >
                        {externalSimilarity.similarityPct}%
                      </strong>
                      {externalSimilarity.sharedPhrases[0] && (
                        <div className="text-[9px] text-stone-500 truncate mt-0.5">
                          Frasa cocok: “{externalSimilarity.sharedPhrases[0]}”
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Add-on Layer Toggles */}
          <div className="bg-white rounded-xl border border-stone-200/90 p-2.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-stone-700">
                Add-on Aktif
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-stone-400">
                <Zap className="w-3 h-3 text-amber-500" />
                {isAnalyzing ? 'Menganalisis…' : `${analysis?.durationMs ?? 0} ms`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'slop', label: t('auditCatSlop'), dot: 'bg-red-500' },
                { key: 'claim', label: t('auditCatClaim'), dot: 'bg-orange-500' },
                { key: 'linter', label: t('auditCatLinter'), dot: 'bg-amber-500' },
                { key: 'citation', label: t('auditCatCitation'), dot: 'bg-violet-500' },
                { key: 'style', label: t('auditCatStyle'), dot: 'bg-sky-500' },
              ].map((item) => {
                const enabled = enabledCategories[item.key] !== false;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleCategory(item.key)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-medium border transition-all cursor-pointer ${
                      enabled
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-100 text-stone-500 border-stone-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} />
                    {item.label}
                  </button>
                );
              })}
            </div>
            {ignoredCount > 0 && (
              <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between text-[10px] text-stone-500">
                <span>{ignoredCount} temuan diabaikan</span>
                <button
                  type="button"
                  onClick={onClearIgnored}
                  className="text-amber-700 hover:underline font-medium cursor-pointer"
                >
                  Tampilkan lagi
                </button>
              </div>
            )}
          </div>

          {/* Diagnostics List */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 px-0.5">
              Temuan Bab Ini ({visibleDiagnostics.length})
            </div>

            {visibleDiagnostics.length === 0 ? (
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-4 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                <div className="text-xs font-semibold text-emerald-900">
                  Naskah Bersih!
                </div>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Tidak ada frasa AI-slop, klaim tanpa sitasi, atau kesalahan EYD di bab ini.
                </p>
              </div>
            ) : (
              visibleDiagnostics.map((diag) => {
                const isSelected = activeDiagnosticId === diag.id;
                return (
                  <div
                    key={diag.id}
                    onClick={() => onSelectDiagnostic(diag)}
                    className={`rounded-xl border p-3 bg-white transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-amber-400 border-amber-300 shadow-xs'
                        : 'border-stone-200/90 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${categoryBadge(
                          diag.category
                        )}`}
                      >
                        {categoryLabel(diag.category)}
                      </span>
                      <div className="flex items-center gap-1">
                        {diag.category === 'linter' &&
                          /^[A-Za-z-]+$/.test(diag.matchedText.trim()) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAddCustomWord(diag.matchedText.trim());
                              }}
                              title="Tambahkan kata ini ke Kamus Kustom (lintas proyek)"
                              className="px-1.5 py-0.5 rounded text-[10px] text-amber-700 hover:bg-amber-50 cursor-pointer"
                            >
                              + Kamus
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onIgnoreDiagnostic(diag);
                          }}
                          title="Abaikan temuan ini di seluruh naskah"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          Abaikan
                        </button>
                        <AlertTriangle className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-stone-900">
                      {diag.title}
                    </div>
                    <div className="mt-1 px-2 py-1 rounded bg-stone-100 font-mono text-[11px] text-stone-700 break-words">
                      “{diag.matchedText}”
                    </div>
                    <p className="text-[11px] text-stone-600 mt-1.5 leading-relaxed">
                      {diag.message}
                    </p>
                    {diag.suggestion && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onApplyFix(diag);
                        }}
                        className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" />
                        Ganti menjadi “{diag.suggestion}”
                      </button>
                    )}

                    {/* Claim Radar: 1-click search supporting citation in Scholar / Mendeley */}
                    {diag.category === 'claim' && enabledAddons.includes('citations') && (
                      <div
                        className="mt-2 grid grid-cols-2 gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleFindSourceForClaim(diag, 'scholar')}
                          className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[10px] font-semibold cursor-pointer"
                        >
                          <SearchCheck className="w-3 h-3" />
                          Cari di Scholar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFindSourceForClaim(diag, 'mendeley')}
                          className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 text-[10px] font-semibold cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          Cari di Mendeley
                        </button>
                      </div>
                    )}

                    {/* Per-diagnostic AI Paraphrase / Humanizer */}
                    {(diag.category === 'slop' ||
                      diag.category === 'style' ||
                      diag.category === 'linter') && (
                      <div
                        className="mt-2 space-y-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={diagAiLoadingId === diag.id}
                          onClick={() => void handleParaphraseDiagnostic(diag)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EDF2FA] hover:bg-[#D3E3FD] disabled:opacity-50 text-[#041E49] border border-[#C2D7FC] text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          {diagAiLoadingId === diag.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Bot className="w-3 h-3 text-[#0B57D0]" />
                          )}
                          {diagAiLoadingId === diag.id
                            ? 'Memparafrase dengan AI…'
                            : diagAiDrafts[diag.id]?.rewritten
                              ? 'Parafrase Ulang (AI)'
                              : 'Parafrase AI'}
                        </button>

                        {diagAiDrafts[diag.id]?.error && (
                          <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-[10px] text-red-800 space-y-1">
                            <div>{diagAiDrafts[diag.id].error}</div>
                            <button
                              type="button"
                              onClick={() => onChangeTab('humanizer')}
                              className="underline font-semibold text-red-900 cursor-pointer"
                            >
                              Buka Pengaturan AI →
                            </button>
                          </div>
                        )}

                        {diagAiDrafts[diag.id]?.rewritten && (
                          <div className="rounded-lg bg-[#F7F9FC] border border-[#A8C7FA] p-2 space-y-1.5">
                            <div className="text-[9px] font-semibold uppercase tracking-wider text-[#0B57D0]">
                              Pratinjau Before / After (AI)
                            </div>
                            <div className="text-[10px] leading-relaxed whitespace-pre-wrap">
                              {computeWordDiff(
                                diagAiDrafts[diag.id].original,
                                diagAiDrafts[diag.id].rewritten
                              ).map((tok, tIdx) => {
                                if (tok.type === 'removed') {
                                  return (
                                    <span
                                      key={tIdx}
                                      className="bg-red-100 text-red-800 line-through px-0.5 rounded-xs mr-1"
                                    >
                                      {tok.text}
                                    </span>
                                  );
                                }
                                if (tok.type === 'added') {
                                  return (
                                    <span
                                      key={tIdx}
                                      className="bg-emerald-100 text-emerald-900 font-medium px-0.5 rounded-xs mr-1"
                                    >
                                      {tok.text}
                                    </span>
                                  );
                                }
                                return (
                                  <span key={tIdx} className="text-stone-700 mr-1">
                                    {tok.text}
                                  </span>
                                );
                              })}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const draft = diagAiDrafts[diag.id];
                                  if (!draft?.rewritten) return;
                                  onApplyAiDiagnosticRewrite(diag, draft.original, draft.rewritten);
                                  setDiagAiDrafts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[diag.id];
                                    return copy;
                                  });
                                }}
                                className="flex-1 py-1 px-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {isOriginalPreviewMode ? 'Antrekan Patch DOCX' : 'Terapkan Parafrase'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleParaphraseDiagnostic(diag)}
                                title="Coba lagi"
                                className="p-1 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 1.5: AI HUMANIZER / REWRITER */}
      {activeTab === 'humanizer' && (
        <HumanizerPanel
          settings={aiSettings}
          onUpdateSettings={onUpdateAiSettings}
          documentTypeLabel={DOCUMENT_TYPE_REGISTRY[metadata.documentType].label}
          selection={editorSelection}
          activeChapterPlainText={activeChapterPlainText}
          isOriginalPreviewMode={isOriginalPreviewMode}
          onApplyToSelection={onApplyAiToSelection}
          onApplyToChapter={onApplyAiToChapter}
          onQueueDocxPatch={onQueueCustomDocxPatch}
          onInsertIntoEditor={onInsertAiText}
          quickRequest={quickHumanizeRequest}
        />
      )}

      {/* TAB 2: REFERENCES, DOI AUTO-FILL & ANTI-HALLUCINATION VERIFIER */}
      {activeTab === 'references' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Style Switcher: APA / IEEE / Harvard / Chicago / Vancouver */}
          <div className="bg-white p-2.5 rounded-xl border border-stone-200/90 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-700">Gaya Sitasi</span>
              {references.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleExportBibtexFile}
                    title="Unduh seluruh Daftar Pustaka sebagai file .bib (BibTeX)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-semibold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    .bib
                  </button>
                  <button
                    type="button"
                    onClick={handleExportRisFile}
                    title="Unduh seluruh Daftar Pustaka sebagai file .ris (Zotero / Mendeley / EndNote)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-semibold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    .ris
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-5 gap-0.5 rounded-lg bg-stone-100 p-0.5">
              {(['APA', 'IEEE', 'Harvard', 'Chicago', 'Vancouver'] as CitationStyle[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdateMetadata({ citationStyle: st })}
                  className={`py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                    metadata.citationStyle === st
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {st === 'Vancouver' ? 'Vanc.' : st}
                </button>
              ))}
            </div>
          </div>

          {/* Orphan Citations Alert */}
          {(metrics?.orphanCitations.length ?? 0) > 0 && (
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-2.5 text-[11px] text-violet-900">
              <div className="font-semibold mb-0.5">Sitasi Yatim Terdeteksi:</div>
              <p>
                Kunci{' '}
                <span className="font-mono font-semibold">
                  {metrics?.orphanCitations.join(', ')}
                </span>{' '}
                belum ada di Daftar Pustaka.
              </p>
            </div>
          )}

          {/* Uncited References Alert */}
          {(metrics?.uncitedReferences.length ?? 0) > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900">
              <div className="font-semibold mb-0.5">
                Referensi Belum Dikutip ({metrics?.uncitedReferences.length}):
              </div>
              <p>
                <span className="font-mono font-semibold">
                  {metrics?.uncitedReferences.map((k) => `@${k}`).join(', ')}
                </span>{' '}
                terdaftar di Daftar Pustaka tetapi belum dikutip di bab mana pun.
              </p>
            </div>
          )}

          {/* Mode Selector: DOI / Scholar / Mendeley / Zotero / File(.bib/.ris/.json) / Manual */}
          <div className="grid grid-cols-6 gap-0.5 bg-stone-200/70 p-1 rounded-lg">
            {[
              { id: 'doi' as const, label: 'DOI' },
              { id: 'scholar' as const, label: 'Scholar' },
              { id: 'mendeley' as const, label: 'Mendeley' },
              { id: 'zotero' as const, label: 'Zotero' },
              { id: 'bibtex' as const, label: 'Bib/RIS' },
              { id: 'manual' as const, label: 'Manual' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setRefMode(m.id)}
                className={`py-1 rounded-md text-[10px] font-medium cursor-pointer ${
                  refMode === m.id ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {refMode === 'zotero' && (
            <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-stone-700">
                  Zotero Desktop (Port 23119) / File Zotero
                </span>
                <button
                  type="button"
                  onClick={() => bibFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Impor .ris/.json
                </button>
              </div>
              <form onSubmit={handleFetchZoteroDesktop} className="flex gap-1.5">
                <input
                  type="text"
                  value={zoteroQuery}
                  onChange={(e) => setZoteroQuery(e.target.value)}
                  placeholder="Cari pustaka Zotero lokal (kosongkan = terbaru)..."
                  className="flex-1 min-w-0 text-xs px-2.5 py-1.5 rounded-md border border-stone-200"
                />
                <button
                  type="submit"
                  disabled={zoteroLoading}
                  className="px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold cursor-pointer"
                >
                  {zoteroLoading ? '...' : 'Ambil'}
                </button>
              </form>
              {zoteroMessage && (
                <div className="text-[11px] text-stone-600 leading-snug">{zoteroMessage}</div>
              )}
              {zoteroResults.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1">
                  <button
                    type="button"
                    onClick={() => onAddReferencesBatch(zoteroResults)}
                    className="w-full py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + Impor Semua ({zoteroResults.length} referensi)
                  </button>
                  {zoteroResults.map((zr) => (
                    <div
                      key={zr.id}
                      className="p-2 rounded-lg border border-stone-200 flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-800 truncate">{zr.title}</div>
                        <div className="text-[10px] text-stone-500 truncate">
                          {zr.authors} ({zr.year})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddReference(zr)}
                        className="shrink-0 px-2 py-0.5 rounded bg-stone-900 text-white text-[10px] font-medium cursor-pointer"
                      >
                        + Tambah
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(refMode === 'scholar' || refMode === 'mendeley') && (
            <McpCitationPanel
              mode={refMode}
              onAddReference={onAddReference}
              onAddReferencesBatch={onAddReferencesBatch}
              activeChapterPlainText={activeChapterPlainText}
              onInsertTextIntoEditor={onInsertAiText}
              autoSearchRequest={claimSearchReq}
            />
          )}

          {refMode === 'doi' && (
            <form
              onSubmit={handleDoiFetch}
              className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2"
            >
              <div className="text-[11px] font-semibold text-stone-700">
                Ambil & Verifikasi via DOI (Crossref)
              </div>
              <input
                type="text"
                placeholder="Contoh: 10.1109/EDGE.2022.00024"
                value={doiInput}
                onChange={(e) => setDoiInput(e.target.value)}
                className="w-full text-xs font-mono px-2.5 py-1.5 rounded-md border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
              />
              <button
                type="submit"
                disabled={doiLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {doiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <SearchCheck className="w-3.5 h-3.5" />
                )}
                {doiLoading ? 'Mencari di Crossref…' : 'Ambil Metadata DOI'}
              </button>
              {doiMessage && (
                <div className="text-[11px] text-stone-600 leading-snug">{doiMessage}</div>
              )}
            </form>
          )}

          {refMode === 'bibtex' && (
            <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-stone-700">
                  Tempel BibTeX / RIS / Zotero CSL-JSON
                </span>
                <input
                  ref={bibFileInputRef}
                  type="file"
                  accept=".bib,.ris,.json,.csljson,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleBibFileUpload(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => bibFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Impor .bib/.ris/.json
                </button>
              </div>
              <textarea
                rows={4}
                value={bibtexInput}
                onChange={(e) => setBibtexInput(e.target.value)}
                placeholder={
                  '@article{Wibowo2025,\n  author={Wibowo, A.},\n  title={{IoT} Standardisasi Log},\n  journal={Jurnal TI},\n  year={2025}\n}'
                }
                className="w-full text-[11px] font-mono p-2 rounded-lg border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
              />
              {bibtexError && <div className="text-[11px] text-red-600">{bibtexError}</div>}
              <button
                type="button"
                onClick={() => handleImportBibtexText(bibtexInput)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Simpan dari BibTeX
              </button>
            </div>
          )}

          {refMode === 'manual' && (
            <form
              onSubmit={handleManualAddRef}
              className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="Kunci (Wibowo2025)"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  className="text-xs px-2 py-1.5 rounded-md border border-stone-200"
                />
                <input
                  type="text"
                  placeholder="Tahun (2025)"
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className="text-xs px-2 py-1.5 rounded-md border border-stone-200"
                />
              </div>
              <input
                type="text"
                placeholder="Penulis (mis. Wibowo, A.)"
                value={newAuthors}
                onChange={(e) => setNewAuthors(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200"
              />
              <input
                type="text"
                placeholder="Judul Artikel / Buku"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200"
              />
              <input
                type="text"
                placeholder="Jurnal / Penerbit"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Referensi
              </button>
            </form>
          )}

          {/* Reference List */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Daftar Pustaka ({displayReferences.length})
            </div>
            {displayReferences.map((ref, idx) => {
              if (editingRefId === ref.id) {
                return (
                  <div
                    key={ref.id}
                    className="bg-white rounded-xl border border-stone-300 p-2.5 space-y-1.5"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={editRefDraft.key ?? ''}
                        onChange={(e) =>
                          setEditRefDraft((p) => ({ ...p, key: e.target.value }))
                        }
                        placeholder="Kunci"
                        className="text-xs font-mono px-2 py-1 rounded border border-stone-200"
                      />
                      <input
                        type="text"
                        value={editRefDraft.year ?? ''}
                        onChange={(e) =>
                          setEditRefDraft((p) => ({ ...p, year: e.target.value }))
                        }
                        placeholder="Tahun"
                        className="text-xs px-2 py-1 rounded border border-stone-200"
                      />
                    </div>
                    <input
                      type="text"
                      value={editRefDraft.authors ?? ''}
                      onChange={(e) =>
                        setEditRefDraft((p) => ({ ...p, authors: e.target.value }))
                      }
                      placeholder="Penulis"
                      className="w-full text-xs px-2 py-1 rounded border border-stone-200"
                    />
                    <input
                      type="text"
                      value={editRefDraft.title ?? ''}
                      onChange={(e) =>
                        setEditRefDraft((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="Judul"
                      className="w-full text-xs px-2 py-1 rounded border border-stone-200"
                    />
                    <input
                      type="text"
                      value={editRefDraft.source ?? ''}
                      onChange={(e) =>
                        setEditRefDraft((p) => ({ ...p, source: e.target.value }))
                      }
                      placeholder="Jurnal / Penerbit"
                      className="w-full text-xs px-2 py-1 rounded border border-stone-200"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={editRefDraft.volume ?? ''}
                        onChange={(e) =>
                          setEditRefDraft((p) => ({ ...p, volume: e.target.value }))
                        }
                        placeholder="Volume (opsional)"
                        className="text-xs px-2 py-1 rounded border border-stone-200"
                      />
                      <input
                        type="text"
                        value={editRefDraft.pages ?? ''}
                        onChange={(e) =>
                          setEditRefDraft((p) => ({ ...p, pages: e.target.value }))
                        }
                        placeholder="Halaman (opsional)"
                        className="text-xs px-2 py-1 rounded border border-stone-200"
                      />
                    </div>
                    <input
                      type="text"
                      value={editRefDraft.doi ?? ''}
                      onChange={(e) =>
                        setEditRefDraft((p) => ({ ...p, doi: e.target.value }))
                      }
                      placeholder="DOI (opsional)"
                      className="w-full text-xs font-mono px-2 py-1 rounded border border-stone-200"
                    />
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingRefId(null)}
                        className="px-2.5 py-1 rounded bg-stone-100 text-stone-700 text-[11px] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEditRef(ref.id)}
                        className="px-2.5 py-1 rounded bg-stone-900 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={ref.id}
                  className="bg-white rounded-xl border border-stone-200/90 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded truncate">
                        @{ref.key}
                      </span>
                      {ref.verificationStatus === 'verified' && (
                        <span
                          title="Terverifikasi di Crossref"
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Valid
                        </span>
                      )}
                      {ref.verificationStatus === 'not_found' && (
                        <span
                          title="Tidak ditemukan di Crossref — periksa kemungkinan sitasi halusinasi AI"
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-red-700 bg-red-50 px-1.5 py-0.5 rounded"
                        >
                          <ShieldAlert className="w-3 h-3" /> Cek!
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleVerifyRef(ref)}
                        disabled={verifyingId === ref.id}
                        title="Verifikasi ke Crossref (Anti-Halusinasi)"
                        className="p-1 rounded hover:bg-stone-100 text-stone-500 hover:text-emerald-700 cursor-pointer"
                      >
                        {verifyingId === ref.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <SearchCheck className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditRef(ref)}
                        title="Edit Referensi"
                        className="p-1 rounded hover:bg-stone-100 text-stone-400 hover:text-stone-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onInsertCitation(ref.key)}
                        className="text-[11px] font-medium px-2 py-0.5 rounded bg-stone-900 text-white hover:bg-stone-700 cursor-pointer"
                      >
                        + Sitasi
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReference(ref.id)}
                        title="Hapus Referensi"
                        className="p-1 text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {formatReferenceEntry(ref, metadata.citationStyle, idx)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FIGURES & TABLES (DYNAMIC CROSS-REFERENCE) */}
      {activeTab === 'media' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          <form
            onSubmit={handleAddMedia}
            className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-700">
                Tambah ke Bab Aktif
              </span>
              <div className="flex rounded-md bg-stone-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setMediaKind('figure')}
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                    mediaKind === 'figure' ? 'bg-stone-900 text-white' : 'text-stone-600'
                  }`}
                >
                  Gambar
                </button>
                <button
                  type="button"
                  onClick={() => setMediaKind('table')}
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                    mediaKind === 'table' ? 'bg-stone-900 text-white' : 'text-stone-600'
                  }`}
                >
                  Tabel
                </button>
              </div>
            </div>

            <input
              type="text"
              placeholder={
                mediaKind === 'figure'
                  ? 'Judul Gambar (mis. Diagram Alur Sistem)'
                  : 'Judul Tabel (mis. Hasil Pengujian Akurasi)'
              }
              value={mediaCaption}
              onChange={(e) => setMediaCaption(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200"
            />

            {mediaKind === 'figure' ? (
              <div className="space-y-1">
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload(f);
                  }}
                  className="w-full text-[11px] text-stone-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-[11px] file:bg-stone-100 file:text-stone-700"
                />
                {mediaImageData && (
                  <img
                    src={mediaImageData}
                    alt="Preview"
                    className="w-full h-24 object-contain rounded border border-stone-200 bg-stone-50"
                  />
                )}
              </div>
            ) : (
              <div>
                <label className="block text-[10px] text-stone-500 mb-0.5">
                  Data Tabel (pisahkan kolom dengan koma)
                </label>
                <textarea
                  rows={3}
                  value={tableCsv}
                  onChange={(e) => setTableCsv(e.target.value)}
                  className="w-full text-[11px] font-mono p-2 rounded-md border border-stone-200"
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan {mediaKind === 'figure' ? 'Gambar' : 'Tabel'}
            </button>
          </form>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Daftar Gambar & Tabel ({numberedFigures.length})
            </div>
            {numberedFigures.map((fig) => {
              if (editingFigId === fig.id) {
                return (
                  <div
                    key={fig.id}
                    className="bg-white rounded-xl border border-stone-300 p-2.5 space-y-2"
                  >
                    <input
                      type="text"
                      value={editFigCaption}
                      onChange={(e) => setEditFigCaption(e.target.value)}
                      className="w-full text-xs px-2 py-1 rounded border border-stone-200"
                      placeholder="Judul / Caption"
                    />
                    <select
                      value={editFigChapterId}
                      onChange={(e) => setEditFigChapterId(e.target.value)}
                      className="w-full text-xs px-2 py-1 rounded border border-stone-200 bg-white"
                    >
                      {chapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} {c.subtitle ? `— ${c.subtitle}` : ''}
                        </option>
                      ))}
                    </select>
                    {fig.kind === 'table' && (
                      <textarea
                        rows={4}
                        value={editFigCsv}
                        onChange={(e) => setEditFigCsv(e.target.value)}
                        className="w-full text-[11px] font-mono p-2 rounded border border-stone-200"
                      />
                    )}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingFigId(null)}
                        className="px-2.5 py-1 rounded bg-stone-100 text-stone-700 text-[11px] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEditFigure(fig)}
                        className="px-2.5 py-1 rounded bg-stone-900 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={fig.id}
                  className="bg-white rounded-xl border border-stone-200/90 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-800">
                      {fig.kind === 'figure' ? (
                        <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <TableIcon className="w-3.5 h-3.5 text-sky-600" />
                      )}
                      {fig.numberLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onInsertFigureRef(fig.id)}
                        title="Sisipkan teks rujukan (mis. Gambar 3.1)"
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-900 text-white hover:bg-stone-700 cursor-pointer"
                      >
                        + Rujuk
                      </button>
                      <button
                        type="button"
                        onClick={() => onInsertFigureEmbed(fig.id)}
                        title="Sisipkan blok gambar/tabel tepat di posisi kursor saat ekspor DOCX/PDF"
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer"
                      >
                        + Blok
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditFigure(fig)}
                        title="Edit Gambar/Tabel"
                        className="p-1 text-stone-400 hover:text-stone-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFigure(fig.id)}
                        title="Hapus"
                        className="p-1 text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-snug">{fig.caption}</p>
                  {fig.imageDataUrl && (
                    <img
                      src={fig.imageDataUrl}
                      alt={fig.caption}
                      className="w-full h-20 object-contain rounded border border-stone-100 bg-stone-50"
                    />
                  )}
                  <div className="text-[10px] font-mono text-stone-400">
                    Rujuk: [[ref:{fig.id}]] · Posisi: [[embed:{fig.id}]]
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: UNIVERSAL DOCUMENT FORMAT, PROFILE & EXPORT OPTIONS */}
      {activeTab === 'format' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Document Profile & Export Structure */}
          <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
            <div className="text-xs font-semibold text-stone-800">
              Profil & Struktur Dokumen
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-0.5">
                Jenis Dokumen Aktif
              </label>
              <select
                value={metadata.documentType}
                onChange={(e) =>
                  onApplyDetectedFormat(e.target.value as DocumentType)
                }
                className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200 bg-white"
              >
                {Object.values(DOCUMENT_TYPE_REGISTRY).map((info) => (
                  <option key={info.type} value={info.type}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 pt-1 text-[11px] text-stone-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={metadata.includeCover}
                  onChange={(e) => onUpdateMetadata({ includeCover: e.target.checked })}
                />
                Sertakan Halaman Sampul (Cover) saat ekspor
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={metadata.includeToc}
                  onChange={(e) => onUpdateMetadata({ includeToc: e.target.checked })}
                />
                Sertakan Daftar Isi otomatis
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={metadata.includeBibliography}
                  onChange={(e) =>
                    onUpdateMetadata({ includeBibliography: e.target.checked })
                  }
                />
                Sertakan Daftar Pustaka
              </label>
            </div>

            {metadata.includeCover && (
              <div>
                <label className="block text-[11px] text-stone-500 mb-0.5">
                  Label Sampul (mis. SKRIPSI / LAPORAN / PROPOSAL)
                </label>
                <input
                  type="text"
                  value={metadata.documentLabel ?? ''}
                  onChange={(e) => onUpdateMetadata({ documentLabel: e.target.value })}
                  placeholder="Kosongkan jika tidak perlu"
                  className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200"
                />
              </div>
            )}
          </div>

          {/* Campus Presets (shown for academic documents) */}
          {(metadata.documentType === 'skripsi' || metadata.documentType === 'makalah') && (
            <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2">
              <div className="text-xs font-semibold text-stone-800">
                Preset Format Kampus
              </div>
              <div className="space-y-1.5">
                {CAMPUS_PRESETS.map((preset) => {
                  const active = metadata.campusPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMetadata(preset.patch)}
                      className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer ${
                        active
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-800'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{preset.name}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-stone-300' : 'text-stone-500'
                        }`}
                      >
                        {preset.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
            <div className="text-xs font-semibold text-stone-800">
              {metadata.documentType === 'skripsi' || metadata.documentType === 'makalah'
                ? 'Identitas & Halaman Sampul'
                : 'Identitas Dokumen'}
            </div>
            {(
              metadata.documentType === 'skripsi' || metadata.documentType === 'makalah'
                ? ([
                    ['Judul Dokumen', 'title'],
                    ['Nama Penulis', 'author'],
                    ['NIM', 'nim'],
                    ['Program Studi', 'programStudy'],
                    ['Fakultas', 'faculty'],
                    ['Universitas', 'university'],
                    ['Pembimbing I', 'advisor1'],
                    ['Pembimbing II', 'advisor2'],
                    ['Tahun', 'year'],
                  ] as const)
                : ([
                    ['Judul Dokumen', 'title'],
                    ['Penulis / Penanggung Jawab', 'author'],
                    ['Instansi / Perusahaan', 'university'],
                    ['Divisi / Unit', 'faculty'],
                    ['Tahun', 'year'],
                  ] as const)
            ).map(([label, field]) => (
              <div key={field}>
                <label className="block text-[11px] text-stone-500 mb-0.5">
                  {label}
                </label>
                {field === 'title' ? (
                  <textarea
                    rows={3}
                    value={metadata[field]}
                    onChange={(e) => onUpdateMetadata({ [field]: e.target.value })}
                    className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
                  />
                ) : (
                  <input
                    type="text"
                    value={metadata[field]}
                    onChange={(e) => onUpdateMetadata({ [field]: e.target.value })}
                    className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
            <div className="text-xs font-semibold text-stone-800">
              Kustomisasi Ekspor DOCX & PDF (A4)
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-stone-500 mb-0.5">Font</label>
                <select
                  value={metadata.fontFamily}
                  onChange={(e) =>
                    onUpdateMetadata({
                      fontFamily: e.target.value as ThesisMetadata['fontFamily'],
                    })
                  }
                  className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200 bg-white"
                >
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Georgia">Georgia</option>
                  <option value="Calibri">Calibri</option>
                  <option value="Arial">Arial</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 mb-0.5">Spasi</label>
                <select
                  value={metadata.lineSpacing}
                  onChange={(e) =>
                    onUpdateMetadata({
                      lineSpacing: Number(e.target.value) as ThesisMetadata['lineSpacing'],
                    })
                  }
                  className="w-full text-xs px-2 py-1.5 rounded-md border border-stone-200 bg-white"
                >
                  <option value={1.0}>1.0 (Tunggal)</option>
                  <option value={1.15}>1.15 (Ringkas)</option>
                  <option value={1.5}>1.5 (Standar)</option>
                  <option value={2.0}>2.0 (Ganda)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-1">
                Margin Halaman (cm) — Romawi (Awal) & Arab (Bab)
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['Atas', 'top'],
                    ['Kiri', 'left'],
                    ['Bawah', 'bottom'],
                    ['Kanan', 'right'],
                  ] as const
                ).map(([lbl, side]) => (
                  <div key={side}>
                    <span className="block text-[10px] text-stone-400 text-center">
                      {lbl}
                    </span>
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      max={6}
                      value={metadata.marginsCm[side]}
                      onChange={(e) =>
                        onUpdateMetadata({
                          marginsCm: {
                            ...metadata.marginsCm,
                            [side]: Number(e.target.value) || 3,
                          },
                        })
                      }
                      className="w-full text-center font-mono text-xs py-1 rounded border border-stone-200"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
