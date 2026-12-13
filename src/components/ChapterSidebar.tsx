import React, { useRef } from 'react';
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
} from 'lucide-react';
import { Chapter } from '../types/thesis';

interface ChapterSidebarProps {
  chapters: Chapter[];
  activeChapterId: string;
  wordCountsByChapter: Record<string, number>;
  totalWords: number;
  snapshotCount: number;
  onSelectChapter: (id: string) => void;
  onAddChapter: () => void;
  onDeleteChapter: (id: string) => void;
  onImportDocx: (file: File) => void;
  onOpenAlignment: () => void;
  onOpenSnapshots: () => void;
  onExportDocx: () => void;
  onPrintPdf: () => void;
  onExportJson: () => void;
  onResetDemo: () => void;
  isExporting: boolean;
}

export const ChapterSidebar: React.FC<ChapterSidebarProps> = ({
  chapters,
  activeChapterId,
  wordCountsByChapter,
  totalWords,
  snapshotCount,
  onSelectChapter,
  onAddChapter,
  onDeleteChapter,
  onImportDocx,
  onOpenAlignment,
  onOpenSnapshots,
  onExportDocx,
  onPrintPdf,
  onExportJson,
  onResetDemo,
  isExporting,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <aside className="no-print w-64 shrink-0 bg-[#EFECE5] border-r border-stone-200/90 flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-4 py-3.5 border-b border-stone-200/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-stone-900 text-amber-300 flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-4.5 h-4.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-stone-900 leading-tight">
              AntiSlop Docs
            </h1>
            <p className="text-[11px] text-stone-500">Editor Skripsi Local-First</p>
          </div>
        </div>
      </div>

      {/* Quick Tools Strip */}
      <div className="px-3 pt-2.5 pb-1 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onOpenAlignment}
          className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-stone-200/90 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-amber-600" />
          Bab I ↔ V
        </button>
        <button
          type="button"
          onClick={onOpenSnapshots}
          className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-stone-200/90 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
        >
          <GitCompare className="w-3.5 h-3.5 text-violet-600" />
          Versi ({snapshotCount})
        </button>
      </div>

      {/* Chapter List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Struktur Bab
          </span>
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportDocx(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Impor file .docx ke bab aktif"
              className="p-1 rounded hover:bg-stone-300/60 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddChapter}
              title="Tambah Bab Baru"
              className="p-1 rounded hover:bg-stone-300/60 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {chapters.map((ch) => {
          const isActive = ch.id === activeChapterId;
          const words = wordCountsByChapter[ch.id] ?? 0;
          const pct = Math.min(
            100,
            Math.round((words / Math.max(1, ch.targetWords)) * 100)
          );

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
              <div className="flex items-start justify-between gap-2">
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
                {chapters.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChapter(ch.id);
                    }}
                    title="Hapus Bab"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-100 text-stone-400 hover:text-red-600 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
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
                  {words} kata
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
          {isExporting ? 'Membuat .docx…' : 'Ekspor Skripsi (.docx)'}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onPrintPdf}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[11px] font-medium transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[11px] font-medium transition-colors cursor-pointer"
          >
            Backup JSON
          </button>
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset Contoh Skripsi
        </button>
      </div>
    </aside>
  );
};
