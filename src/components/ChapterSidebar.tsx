import React, { useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Trash2,
  Download,
  Printer,
  ShieldCheck,
  RotateCcw,
  Upload,
  GitCompare,
  Layers,
  Pencil,
  ArrowUp,
  ArrowDown,
  FolderPlus,
  FileUp,
  Check,
  X,
  Puzzle,
  FolderOpen,
} from 'lucide-react';
import { AddonId, Chapter, ChapterKind, ThesisProjectSummary } from '../types/thesis';
import { DOCUMENT_TYPE_REGISTRY } from '../engine/detector';
import { useLanguage } from '../utils/i18n';

interface ChapterSidebarProps {
  projects: ThesisProjectSummary[];
  activeProjectId: string;
  enabledAddons: AddonId[];
  onSelectProject: (projectId: string) => void;
  onCreateProject: (title: string) => void;
  onDeleteProject: (projectId: string) => void;
  chapters: Chapter[];
  activeChapterId: string;
  wordCountsByChapter: Record<string, number>;
  totalWords: number;
  snapshotCount: number;
  onSelectChapter: (id: string) => void;
  onAddChapter: () => void;
  onUpdateChapter: (id: string, patch: Partial<Chapter>) => void;
  onMoveChapter: (id: string, direction: 'up' | 'down') => void;
  onDeleteChapter: (id: string) => void;
  onImportDocx: (file: File) => void;
  onImportJson: (file: File) => void;
  onOpenInsertModal: () => void;
  onOpenThesisElementsModal: () => void;
  onOpenAddons: (tab?: 'templates' | 'addons') => void;
  onOpenAlignment: () => void;
  onOpenSnapshots: () => void;
  onExportDocx: () => void;
  onPrintPdf: () => void;
  onExportJson: () => void;
  onResetDemo: () => void;
  isExporting: boolean;
}

export const ChapterSidebar: React.FC<ChapterSidebarProps> = ({
  projects,
  activeProjectId,
  enabledAddons,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  chapters,
  activeChapterId,
  wordCountsByChapter,
  totalWords,
  snapshotCount,
  onSelectChapter,
  onAddChapter,
  onUpdateChapter,
  onMoveChapter,
  onDeleteChapter,
  onImportDocx,
  onImportJson,
  onOpenInsertModal,
  onOpenThesisElementsModal,
  onOpenAddons,
  onOpenAlignment,
  onOpenSnapshots,
  onExportDocx,
  onPrintPdf,
  onExportJson,
  onResetDemo,
  isExporting,
}) => {
  const { t, lang } = useLanguage();
  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  // New project quick form
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');

  // Inline chapter editing state
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editTarget, setEditTarget] = useState(1000);
  const [editKind, setEditKind] = useState<ChapterKind>('chapter');

  const startEditChapter = (ch: Chapter) => {
    setEditingChapterId(ch.id);
    setEditTitle(ch.title);
    setEditSubtitle(ch.subtitle ?? '');
    setEditTarget(ch.targetWords);
    setEditKind(ch.kind);
  };

  const commitEditChapter = (id: string) => {
    onUpdateChapter(id, {
      title: editTitle.trim() || 'BAB BARU',
      subtitle: editSubtitle.trim() || undefined,
      targetWords: Math.max(50, Number(editTarget) || 500),
      kind: editKind,
    });
    setEditingChapterId(null);
  };

  const handleCreateProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateProject(newProjectTitle.trim() || 'Skripsi Baru');
    setNewProjectTitle('');
    setCreatingProject(false);
  };

  return (
    <aside className="no-print w-64 shrink-0 bg-[#F7F9FC] border-r border-[#DDE3EA] flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-4 py-3 border-b border-[#DDE3EA] space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#0B57D0] text-white flex items-center justify-center shadow-xs">
            <ShieldCheck className="w-4.5 h-4.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-[#1F1F1F] leading-tight">
              AntiSlop Docs
            </h1>
            <p className="text-[11px] text-[#5F6368]">{t('appSubtitle')}</p>
          </div>
        </div>

        {/* Project Switcher */}
        <div className="flex items-center gap-1">
          <select
            value={activeProjectId}
            onChange={(e) => onSelectProject(e.target.value)}
            title={t('sidebarSelectDoc')}
            className="flex-1 min-w-0 text-[11px] font-medium px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-800 truncate focus:outline-none focus:ring-1 focus:ring-stone-400"
          >
            {projects.map((p) => {
              const typeBadge =
                DOCUMENT_TYPE_REGISTRY[p.documentType]?.shortLabel ?? 'Dokumen';
              return (
                <option key={p.id} value={p.id}>
                  [{typeBadge}] {p.title.length > 22 ? `${p.title.slice(0, 22)}…` : p.title}
                </option>
              );
            })}
          </select>
          <button
            type="button"
            onClick={() => setCreatingProject((v) => !v)}
            title={t('sidebarNewProject')}
            className="p-1.5 rounded-md bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          {projects.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteProject(activeProjectId)}
              title={t('sidebarDeleteProject')}
              className="p-1.5 rounded-md bg-white border border-stone-200 text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {creatingProject && (
          <form onSubmit={handleCreateProjectSubmit} className="flex items-center gap-1">
            <input
              type="text"
              value={newProjectTitle}
              onChange={(e) => setNewProjectTitle(e.target.value)}
              placeholder={t('sidebarNewProjectPlaceholder')}
              autoFocus
              className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded bg-white border border-stone-300 focus:outline-none"
            />
            <button
              type="submit"
              className="p-1 rounded bg-stone-900 text-white hover:bg-stone-700 cursor-pointer"
              title={t('sidebarSaveProject')}
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCreatingProject(false)}
              className="p-1 rounded bg-stone-200 text-stone-600 hover:bg-stone-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {/* Primary Insert / Open Document & Quick Tools Strip */}
      <div className="px-3 pt-2.5 pb-1 space-y-1.5">
        <button
          type="button"
          onClick={onOpenInsertModal}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          + {t('sidebarInsertDoc')}
        </button>

        <button
          type="button"
          onClick={onOpenThesisElementsModal}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200/80 text-amber-950 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-amber-700" />
          {lang === 'en' ? 'Thesis Elements (TOC / Refs)' : 'Elemen Skripsi (Daftar Isi…)'}
        </button>

        <button
          type="button"
          onClick={() => onOpenAddons('templates')}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D3E3FD] hover:bg-[#C2D7FC] text-[#041E49] text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Puzzle className="w-3.5 h-3.5" />
          {t('sidebarTemplatesAddons')}
        </button>

        {(enabledAddons.includes('alignment') || enabledAddons.includes('snapshots')) && (
          <div className="grid grid-cols-2 gap-1.5">
            {enabledAddons.includes('alignment') && (
              <button
                type="button"
                onClick={onOpenAlignment}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-stone-200/90 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600" />
                {t('sidebarAlignment')}
              </button>
            )}
            {enabledAddons.includes('snapshots') && (
              <button
                type="button"
                onClick={onOpenSnapshots}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-stone-200/90 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
              >
                <GitCompare className="w-3.5 h-3.5 text-violet-600" />
                {t('sidebarVersions', { count: snapshotCount })}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Chapter / Section List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            {t('sidebarStructure')}
          </span>
          <div className="flex items-center gap-1">
            <input
              ref={docxInputRef}
              type="file"
              accept=".docx,.pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportDocx(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onOpenInsertModal}
              title={t('sidebarImportTooltip')}
              className="p-1 rounded hover:bg-stone-300/60 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddChapter}
              title={t('sidebarAddSectionTooltip')}
              className="p-1 rounded hover:bg-stone-300/60 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {chapters.map((ch, idx) => {
          const isActive = ch.id === activeChapterId;
          const isEditing = editingChapterId === ch.id;
          const words = wordCountsByChapter[ch.id] ?? 0;
          const pct = Math.min(
            100,
            Math.round((words / Math.max(1, ch.targetWords)) * 100)
          );

          if (isEditing) {
            return (
              <div
                key={ch.id}
                className="rounded-lg p-2.5 bg-white border border-stone-300 shadow-xs space-y-1.5"
              >
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Judul (mis. BAB I)"
                  className="w-full text-xs font-semibold px-2 py-1 rounded border border-stone-200"
                />
                <input
                  type="text"
                  value={editSubtitle}
                  onChange={(e) => setEditSubtitle(e.target.value)}
                  placeholder="Subjudul (mis. PENDAHULUAN)"
                  className="w-full text-[11px] px-2 py-1 rounded border border-stone-200"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[9px] text-stone-500">Target Kata</label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      value={editTarget}
                      onChange={(e) => setEditTarget(Number(e.target.value))}
                      className="w-full text-[11px] font-mono px-1.5 py-0.5 rounded border border-stone-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] text-stone-500">Jenis Bagian</label>
                    <select
                      value={editKind}
                      onChange={(e) => setEditKind(e.target.value as ChapterKind)}
                      className="w-full text-[10px] px-1 py-0.5 rounded border border-stone-200 bg-white"
                    >
                      <option value="frontmatter">Awal (Romawi)</option>
                      <option value="chapter">Bab Utama</option>
                      <option value="backmatter">Lampiran</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingChapterId(null)}
                    className="px-2 py-0.5 rounded text-[10px] bg-stone-100 text-stone-600 hover:bg-stone-200 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => commitEditChapter(ch.id)}
                    className="px-2 py-0.5 rounded text-[10px] bg-stone-900 text-white hover:bg-stone-700 cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={ch.id}
              onClick={() => onSelectChapter(ch.id)}
              className={`group relative rounded-xl px-2.5 py-2 cursor-pointer transition-all ${
                isActive
                  ? 'bg-[#D3E3FD]/80 text-[#041E49] font-medium'
                  : 'text-[#444746] hover:bg-[#E8EEF6]'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-amber-600' : 'text-stone-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{ch.title}</div>
                    {ch.subtitle && (
                      <div className="text-[11px] text-stone-500 truncate">
                        {ch.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                {/* Chapter quick actions on hover */}
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveChapter(ch.id, 'up');
                      }}
                      title="Pindah ke Atas"
                      className="p-0.5 rounded hover:bg-stone-200 text-stone-400 hover:text-stone-800 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                  )}
                  {idx < chapters.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveChapter(ch.id, 'down');
                      }}
                      title="Pindah ke Bawah"
                      className="p-0.5 rounded hover:bg-stone-200 text-stone-400 hover:text-stone-800 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startEditChapter(ch);
                    }}
                    title="Edit Bab"
                    className="p-0.5 rounded hover:bg-stone-200 text-stone-400 hover:text-stone-800 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChapter(ch.id);
                      }}
                      title="Hapus Bab"
                      className="p-0.5 rounded hover:bg-red-100 text-stone-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1 bg-stone-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct >= 80 ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-stone-500 shrink-0">
                  {words}/{ch.targetWords}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Export Actions */}
      <div className="p-3 border-t border-[#DDE3EA] bg-[#F0F4F9] space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#444746] px-1">
          <span>{t('sidebarTotalWords')}</span>
          <span className="font-mono font-semibold text-[#1F1F1F]">
            {totalWords.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')} {t('sidebarWordsUnit')}
          </span>
        </div>

        <button
          type="button"
          disabled={isExporting}
          onClick={onExportDocx}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {isExporting ? t('sidebarExporting') : t('sidebarExportDocx')}
        </button>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onPrintPdf}
            className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[10px] font-medium transition-colors cursor-pointer"
            title={t('filePrintPdf')}
          >
            <Printer className="w-3 h-3" />
            {t('sidebarPdf')}
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[10px] font-medium transition-colors cursor-pointer"
            title={t('fileDownloadJson')}
          >
            {t('sidebarBackup')}
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[10px] font-medium transition-colors cursor-pointer"
            title={t('fileRestoreJson')}
          >
            <FileUp className="w-3 h-3" />
            {t('sidebarRestore')}
          </button>
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          {t('sidebarResetDemo')}
        </button>
      </div>
    </aside>
  );
};
