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
} from 'lucide-react';
import { AddonId, Chapter, ChapterKind, ThesisProjectSummary } from '../types/thesis';
import { DOCUMENT_TYPE_REGISTRY } from '../engine/detector';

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
  onOpenAddons,
  onOpenAlignment,
  onOpenSnapshots,
  onExportDocx,
  onPrintPdf,
  onExportJson,
  onResetDemo,
  isExporting,
}) => {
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
    <aside className="no-print w-64 shrink-0 bg-[#EFECE5] border-r border-stone-200/90 flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-4 py-3 border-b border-stone-200/80 space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-stone-900 text-amber-300 flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-4.5 h-4.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-stone-900 leading-tight">
              AntiSlop Docs
            </h1>
            <p className="text-[11px] text-stone-500">Pemeriksa & Editor Dokumen</p>
          </div>
        </div>

        {/* Project Switcher */}
        <div className="flex items-center gap-1">
          <select
            value={activeProjectId}
            onChange={(e) => onSelectProject(e.target.value)}
            title="Pilih Dokumen / Proyek"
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
            title="Buat Proyek Baru"
            className="p-1.5 rounded-md bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          {projects.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteProject(activeProjectId)}
              title="Hapus Proyek Aktif"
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
              placeholder="Judul proyek baru..."
              autoFocus
              className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded bg-white border border-stone-300 focus:outline-none"
            />
            <button
              type="submit"
              className="p-1 rounded bg-stone-900 text-white hover:bg-stone-700 cursor-pointer"
              title="Simpan Proyek"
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

      {/* Quick Tools & Add-ons Strip */}
      <div className="px-3 pt-2.5 pb-1 space-y-1.5">
        <button
          type="button"
          onClick={() => onOpenAddons('templates')}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-300 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Puzzle className="w-3.5 h-3.5" />
          Template & Add-on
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
                Bab I ↔ V
              </button>
            )}
            {enabledAddons.includes('snapshots') && (
              <button
                type="button"
                onClick={onOpenSnapshots}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-stone-200/90 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
              >
                <GitCompare className="w-3.5 h-3.5 text-violet-600" />
                Versi ({snapshotCount})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Chapter / Section List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Struktur Bagian
          </span>
          <div className="flex items-center gap-1">
            <input
              ref={docxInputRef}
              type="file"
              accept=".docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportDocx(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => docxInputRef.current?.click()}
              title="Impor dokumen (.docx / .txt / .md) untuk diperiksa"
              className="p-1 rounded hover:bg-stone-300/60 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddChapter}
              title="Tambah Bagian Baru"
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
              className={`group relative rounded-lg px-2.5 py-2 cursor-pointer transition-all ${
                isActive
                  ? 'bg-white shadow-sm ring-1 ring-stone-200/90 text-stone-900'
                  : 'text-stone-700 hover:bg-stone-200/60'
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
      <div className="p-3 border-t border-stone-200/80 bg-[#E9E5DC]/70 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-stone-600 px-1">
          <span>Total Naskah</span>
          <span className="font-mono font-semibold text-stone-800">
            {totalWords.toLocaleString('id-ID')} kata
          </span>
        </div>

        <button
          type="button"
          disabled={isExporting}
          onClick={onExportDocx}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium shadow-sm transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {isExporting ? 'Membuat .docx…' : 'Ekspor Dokumen (.docx)'}
        </button>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onPrintPdf}
            className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[10px] font-medium transition-colors cursor-pointer"
            title="Cetak / Simpan PDF"
          >
            <Printer className="w-3 h-3" />
            PDF
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[10px] font-medium transition-colors cursor-pointer"
            title="Unduh Backup JSON"
          >
            Backup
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
            title="Pulihkan dari Backup JSON"
          >
            <FileUp className="w-3 h-3" />
            Restore
          </button>
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset Dokumen Contoh
        </button>
      </div>
    </aside>
  );
};
