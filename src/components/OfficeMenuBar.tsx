import React, { useEffect, useRef, useState } from 'react';
import {
  FilePlus,
  FolderOpen,
  FileUp,
  Save,
  Download,
  FileText,
  Printer,
  RotateCcw,
  Undo2,
  Redo2,
  Search,
  Copy,
  Sparkle,
  Maximize2,
  PanelLeft,
  PanelRight,
  ZoomIn,
  ZoomOut,
  Plus,
  Table as TableIcon,
  Minus,
  Quote,
  Image as ImageIcon,
  BookMarked,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  RemoveFormatting,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Sliders,
  LayoutTemplate,
  Puzzle,
  Layers,
  GitCompare,
  ScanSearch,
  Check,
} from 'lucide-react';
import { EditorHandle } from './ThesisEditor';

interface MenuItem {
  type?: 'item' | 'divider';
  label?: string;
  shortcut?: string;
  icon?: React.ComponentType<{ className?: string }>;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}

interface OfficeMenuBarProps {
  zenMode: boolean;
  showLeftSidebar: boolean;
  showRightInspector: boolean;
  fixableCount: number;
  onNewBlankDoc: () => void;
  onOpenTemplates: () => void;
  onOpenAddons: () => void;
  onOpenFileAsNewDoc: (file: File) => void;
  onImportFileToActive: (file: File) => void;
  onImportJson: (file: File) => void;
  onQuickSaveSnapshot: () => void;
  onExportDocx: () => void;
  onExportMarkdown: () => void;
  onExportPlainText: () => void;
  onExportJson: () => void;
  onPrintPdf: () => void;
  onResetDemo: () => void;
  onFixAll: () => void;
  onToggleZen: () => void;
  onToggleLeftSidebar: () => void;
  onToggleRightInspector: () => void;
  onAddChapter: () => void;
  onOpenMediaTab: () => void;
  onOpenCitationTab: () => void;
  onOpenFormatTab: () => void;
  onOpenAuditTab: () => void;
  onOpenAlignment: () => void;
  onOpenSnapshots: () => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

export const OfficeMenuBar: React.FC<OfficeMenuBarProps> = ({
  zenMode,
  showLeftSidebar,
  showRightInspector,
  fixableCount,
  onNewBlankDoc,
  onOpenTemplates,
  onOpenAddons,
  onOpenFileAsNewDoc,
  onImportFileToActive,
  onImportJson,
  onQuickSaveSnapshot,
  onExportDocx,
  onExportMarkdown,
  onExportPlainText,
  onExportJson,
  onPrintPdf,
  onResetDemo,
  onFixAll,
  onToggleZen,
  onToggleLeftSidebar,
  onToggleRightInspector,
  onAddChapter,
  onOpenMediaTab,
  onOpenCitationTab,
  onOpenFormatTab,
  onOpenAuditTab,
  onOpenAlignment,
  onOpenSnapshots,
  editorHandleRef,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  const openFileNewRef = useRef<HTMLInputElement | null>(null);
  const importFileActiveRef = useRef<HTMLInputElement | null>(null);
  const restoreJsonRef = useRef<HTMLInputElement | null>(null);

  // Close menu on outside click or Escape; handle Ctrl+O / Ctrl+S shortcuts
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        openFileNewRef.current?.click();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onQuickSaveSnapshot();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onQuickSaveSnapshot]);

  const menus: Array<{ id: string; label: string; items: MenuItem[] }> = [
    {
      id: 'file',
      label: 'File',
      items: [
        {
          label: 'Dokumen Baru (Kosong)',
          icon: FilePlus,
          onClick: onNewBlankDoc,
        },
        {
          label: 'Baru dari Template (12 Format)…',
          icon: LayoutTemplate,
          onClick: onOpenTemplates,
        },
        { type: 'divider' },
        {
          label: 'Tambah / Buka File (.docx, .txt, .md)…',
          shortcut: 'Ctrl+O',
          icon: FolderOpen,
          onClick: () => openFileNewRef.current?.click(),
        },
        {
          label: 'Impor File ke Bagian Aktif…',
          icon: FileUp,
          onClick: () => importFileActiveRef.current?.click(),
        },
        {
          label: 'Pulihkan Backup (.json)…',
          icon: FileUp,
          onClick: () => restoreJsonRef.current?.click(),
        },
        { type: 'divider' },
        {
          label: 'Simpan Snapshot Versi',
          shortcut: 'Ctrl+S',
          icon: Save,
          onClick: onQuickSaveSnapshot,
        },
        {
          label: 'Unduh Backup (.json)',
          icon: Download,
          onClick: onExportJson,
        },
        { type: 'divider' },
        {
          label: 'Ekspor ke Word (.docx)',
          icon: Download,
          onClick: onExportDocx,
        },
        {
          label: 'Ekspor ke Markdown (.md)',
          icon: FileText,
          onClick: onExportMarkdown,
        },
        {
          label: 'Ekspor ke Teks Polos (.txt)',
          icon: FileText,
          onClick: onExportPlainText,
        },
        {
          label: 'Cetak / Simpan PDF…',
          shortcut: 'Ctrl+P',
          icon: Printer,
          onClick: onPrintPdf,
        },
        { type: 'divider' },
        {
          label: 'Reset Dokumen Contoh',
          icon: RotateCcw,
          danger: true,
          onClick: onResetDemo,
        },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        {
          label: 'Undo',
          shortcut: 'Ctrl+Z',
          icon: Undo2,
          onClick: () => editorHandleRef.current?.execFormat('undo'),
        },
        {
          label: 'Redo',
          shortcut: 'Ctrl+Y',
          icon: Redo2,
          onClick: () => editorHandleRef.current?.execFormat('redo'),
        },
        { type: 'divider' },
        {
          label: 'Cari & Ganti…',
          shortcut: 'Ctrl+F',
          icon: Search,
          onClick: () => editorHandleRef.current?.openFindReplace(),
        },
        {
          label: 'Salin Teks Bersih',
          icon: Copy,
          onClick: () => editorHandleRef.current?.copyCleanText(),
        },
        { type: 'divider' },
        {
          label:
            fixableCount > 0
              ? `Perbaiki Semua Otomatis (${fixableCount} isu)`
              : 'Perbaiki Semua Otomatis (Bersih)',
          icon: Sparkle,
          disabled: fixableCount === 0,
          onClick: onFixAll,
        },
      ],
    },
    {
      id: 'view',
      label: 'Tampilan',
      items: [
        {
          label: 'Panel Kiri (Struktur & File)',
          icon: PanelLeft,
          checked: showLeftSidebar && !zenMode,
          onClick: onToggleLeftSidebar,
        },
        {
          label: 'Panel Kanan (Pemeriksa & Format)',
          icon: PanelRight,
          checked: showRightInspector && !zenMode,
          onClick: onToggleRightInspector,
        },
        {
          label: 'Mode Fokus (Zen Mode)',
          icon: Maximize2,
          checked: zenMode,
          onClick: onToggleZen,
        },
        { type: 'divider' },
        {
          label: 'Perbesar Tampilan',
          icon: ZoomIn,
          onClick: () => editorHandleRef.current?.adjustZoom('in'),
        },
        {
          label: 'Perkecil Tampilan',
          icon: ZoomOut,
          onClick: () => editorHandleRef.current?.adjustZoom('out'),
        },
        {
          label: 'Reset Zoom (100%)',
          onClick: () => editorHandleRef.current?.adjustZoom('reset'),
        },
      ],
    },
    {
      id: 'insert',
      label: 'Sisipkan',
      items: [
        {
          label: 'Bagian / Bab Baru',
          icon: Plus,
          onClick: onAddChapter,
        },
        {
          label: 'Tabel Inline (3×3)',
          icon: TableIcon,
          onClick: () => editorHandleRef.current?.execFormat('table'),
        },
        {
          label: 'Garis Pemisah (Kop / Bagian)',
          icon: Minus,
          onClick: () => editorHandleRef.current?.execFormat('hr'),
        },
        {
          label: 'Kutipan Blok',
          icon: Quote,
          onClick: () => editorHandleRef.current?.execFormat('blockquote'),
        },
        { type: 'divider' },
        {
          label: 'Gambar / Tabel Terdaftar…',
          icon: ImageIcon,
          onClick: onOpenMediaTab,
        },
        {
          label: 'Sitasi / Referensi…',
          icon: BookMarked,
          onClick: onOpenCitationTab,
        },
      ],
    },
    {
      id: 'format',
      label: 'Format',
      items: [
        {
          label: 'Tebal',
          shortcut: 'Ctrl+B',
          icon: Bold,
          onClick: () => editorHandleRef.current?.execFormat('bold'),
        },
        {
          label: 'Miring',
          shortcut: 'Ctrl+I',
          icon: Italic,
          onClick: () => editorHandleRef.current?.execFormat('italic'),
        },
        {
          label: 'Garis Bawah',
          shortcut: 'Ctrl+U',
          icon: Underline,
          onClick: () => editorHandleRef.current?.execFormat('underline'),
        },
        {
          label: 'Coret (Strikethrough)',
          icon: Strikethrough,
          onClick: () => editorHandleRef.current?.execFormat('strike'),
        },
        {
          label: 'Sorot / Stabilo',
          icon: Highlighter,
          onClick: () => editorHandleRef.current?.execFormat('highlight'),
        },
        { type: 'divider' },
        {
          label: 'Rata Kiri',
          icon: AlignLeft,
          onClick: () => editorHandleRef.current?.execFormat('alignLeft'),
        },
        {
          label: 'Rata Tengah',
          icon: AlignCenter,
          onClick: () => editorHandleRef.current?.execFormat('alignCenter'),
        },
        {
          label: 'Rata Kanan',
          icon: AlignRight,
          onClick: () => editorHandleRef.current?.execFormat('alignRight'),
        },
        {
          label: 'Rata Kiri-Kanan (Justify)',
          icon: AlignJustify,
          onClick: () => editorHandleRef.current?.execFormat('alignJustify'),
        },
        { type: 'divider' },
        {
          label: 'Bersihkan Format',
          icon: RemoveFormatting,
          onClick: () => editorHandleRef.current?.execFormat('clearFormat'),
        },
        {
          label: 'Pengaturan Halaman, Margin & Sampul…',
          icon: Sliders,
          onClick: onOpenFormatTab,
        },
      ],
    },
    {
      id: 'tools',
      label: 'Alat & Add-on',
      items: [
        {
          label: 'Galeri Template Semua Dokumen…',
          icon: LayoutTemplate,
          onClick: onOpenTemplates,
        },
        {
          label: 'Manajer Add-on…',
          icon: Puzzle,
          onClick: onOpenAddons,
        },
        { type: 'divider' },
        {
          label: 'Panel Pemeriksa & Auto-Detect',
          icon: ScanSearch,
          onClick: onOpenAuditTab,
        },
        {
          label: 'Matriks Konsistensi Bab I ↔ V…',
          icon: Layers,
          onClick: onOpenAlignment,
        },
        {
          label: 'Riwayat Versi & Diff Revisi…',
          icon: GitCompare,
          onClick: onOpenSnapshots,
        },
      ],
    },
  ];

  return (
    <div
      ref={barRef}
      className="no-print h-8 shrink-0 px-2 bg-[#E9E5DC] border-b border-stone-300/80 flex items-center justify-between select-none z-30"
    >
      {/* Hidden File Inputs */}
      <input
        ref={openFileNewRef}
        type="file"
        accept=".docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenFileAsNewDoc(f);
          e.target.value = '';
        }}
      />
      <input
        ref={importFileActiveRef}
        type="file"
        accept=".docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportFileToActive(f);
          e.target.value = '';
        }}
      />
      <input
        ref={restoreJsonRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportJson(f);
          e.target.value = '';
        }}
      />

      {/* Left: Classic Office Menu Items */}
      <div className="flex items-center gap-0.5">
        {menus.map((menu) => {
          const isOpen = openMenu === menu.id;
          return (
            <div key={menu.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(isOpen ? null : menu.id)}
                onMouseEnter={() => {
                  if (openMenu !== null && openMenu !== menu.id) {
                    setOpenMenu(menu.id);
                  }
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  isOpen
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-800 hover:bg-stone-300/70'
                }`}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div className="absolute left-0 top-full mt-0.5 w-68 bg-white rounded-lg shadow-xl border border-stone-200 py-1 z-50">
                  {menu.items.map((item, idx) => {
                    if (item.type === 'divider') {
                      return (
                        <div key={idx} className="my-1 border-t border-stone-100" />
                      );
                    }
                    const Icon = item.icon;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={item.disabled}
                        onClick={() => {
                          setOpenMenu(null);
                          item.onClick?.();
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors disabled:opacity-40 cursor-pointer ${
                          item.danger
                            ? 'text-red-700 hover:bg-red-50'
                            : 'text-stone-800 hover:bg-amber-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0 text-stone-500">
                            {item.checked !== undefined ? (
                              item.checked ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : null
                            ) : Icon ? (
                              <Icon className="w-3.5 h-3.5" />
                            ) : null}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <span className="text-[10px] font-mono text-stone-400 shrink-0">
                            {item.shortcut}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right: Quick "Add File" shortcut pill right on the menu bar */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => openFileNewRef.current?.click()}
          title="Tambah / Buka file (.docx, .txt, .md) sebagai dokumen baru (Ctrl+O)"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-stone-50 border border-stone-300/90 text-[11px] font-semibold text-stone-800 cursor-pointer"
        >
          <FolderOpen className="w-3 h-3 text-amber-600" />
          + Add File
        </button>
      </div>
    </div>
  );
};
