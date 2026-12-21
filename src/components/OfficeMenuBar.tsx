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
  Bot,
  Moon,
  Sun,
  HardDrive,
  HelpCircle,
  MessageSquare,
  BookCheck,
  FolderSearch,
  ClipboardCheck,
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
  darkMode: boolean;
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
  onRunLocalAutoBackup: () => void;
  onOpenBackupManager: () => void;
  onExportDocx: () => void;
  onExportMarkdown: () => void;
  onExportPlainText: () => void;
  onExportJson: () => void;
  onPrintPdf: () => void;
  onResetDemo: () => void;
  onFixAll: () => void;
  onToggleZen: () => void;
  onToggleDarkMode: () => void;
  onToggleLeftSidebar: () => void;
  onToggleRightInspector: () => void;
  onAddChapter: () => void;
  onOpenMediaTab: () => void;
  onOpenCitationTab: () => void;
  onOpenFormatTab: () => void;
  onOpenAuditTab: () => void;
  onOpenHumanizerTab: () => void;
  onOpenTutorial: () => void;
  onOpenAlignment: () => void;
  onOpenSnapshots: () => void;
  onDownloadAuditReport: () => void;
  onOpenCommentsModal: () => void;
  onOpenStyleGuideModal: () => void;
  onOpenBatchAuditModal: () => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

export const OfficeMenuBar: React.FC<OfficeMenuBarProps> = ({
  zenMode,
  darkMode,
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
  onRunLocalAutoBackup,
  onOpenBackupManager,
  onExportDocx,
  onExportMarkdown,
  onExportPlainText,
  onExportJson,
  onPrintPdf,
  onResetDemo,
  onFixAll,
  onToggleZen,
  onToggleDarkMode,
  onToggleLeftSidebar,
  onToggleRightInspector,
  onAddChapter,
  onOpenMediaTab,
  onOpenCitationTab,
  onOpenFormatTab,
  onOpenAuditTab,
  onOpenHumanizerTab,
  onOpenTutorial,
  onOpenAlignment,
  onOpenSnapshots,
  onDownloadAuditReport,
  onOpenCommentsModal,
  onOpenStyleGuideModal,
  onOpenBatchAuditModal,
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
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        onOpenHumanizerTab();
      } else if (e.key === 'F1') {
        e.preventDefault();
        onOpenTutorial();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onQuickSaveSnapshot, onOpenHumanizerTab, onOpenTutorial]);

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
          label: 'Tambah / Buka File (.docx, .pdf, .txt, .md)…',
          shortcut: 'Ctrl+O',
          icon: FolderOpen,
          onClick: () => openFileNewRef.current?.click(),
        },
        {
          label: 'Batch Audit Multi-Dokumen…',
          icon: FolderSearch,
          onClick: onOpenBatchAuditModal,
        },
        {
          label: 'Impor File ke Bagian Aktif (.docx, .pdf, .txt, .md)…',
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
          label: 'Simpan Backup Lokal (~/.antislop-backups)',
          icon: HardDrive,
          onClick: onRunLocalAutoBackup,
        },
        {
          label: 'Kelola & Pulihkan Backup Lokal…',
          icon: RotateCcw,
          onClick: onOpenBackupManager,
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
          label: 'Ekspor Laporan Audit Kualitas (.html)',
          icon: ClipboardCheck,
          onClick: onDownloadAuditReport,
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
        {
          label: 'Mode Gelap (Dark Mode)',
          icon: darkMode ? Sun : Moon,
          checked: darkMode,
          onClick: onToggleDarkMode,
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
          label: 'AI Humanizer / Paraphraser',
          shortcut: 'Ctrl+Shift+H',
          icon: Bot,
          onClick: onOpenHumanizerTab,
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
        { type: 'divider' },
        {
          label: 'Checklist Catatan Revisi & Komentar…',
          icon: MessageSquare,
          onClick: onOpenCommentsModal,
        },
        {
          label: 'Custom Style Guide & Rule Pack Instansi…',
          icon: BookCheck,
          onClick: onOpenStyleGuideModal,
        },
        {
          label: 'Batch Audit Multi-Dokumen…',
          icon: FolderSearch,
          onClick: onOpenBatchAuditModal,
        },
        { type: 'divider' },
        {
          label: 'Panduan & Tutorial Penggunaan…',
          shortcut: 'F1',
          icon: HelpCircle,
          onClick: onOpenTutorial,
        },
      ],
    },
  ];

  return (
    <div
      ref={barRef}
      className="no-print h-9 shrink-0 px-3 bg-[#F7F9FC] border-b border-[#DDE3EA] flex items-center justify-between select-none z-30"
    >
      {/* Hidden File Inputs */}
      <input
        ref={openFileNewRef}
        type="file"
        accept=".docx,.pdf,.txt,.md"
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
        accept=".docx,.pdf,.txt,.md"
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
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  isOpen
                    ? 'bg-[#D3E3FD] text-[#041E49]'
                    : 'text-[#1F1F1F] hover:bg-[#E8EEF6]'
                }`}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div className="absolute left-0 top-full mt-1 w-72 bg-white rounded-2xl shadow-xl border border-[#DDE3EA] py-1.5 z-50">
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

      {/* Right: Panduan + AI Humanizer + Dark Mode + Material 3 Primary Pill "+ Add File" */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenTutorial}
          title="Buka Panduan & Tutorial Interaktif (F1)"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-[#E8EEF6] border border-[#DDE3EA] text-[#444746] text-[11px] font-medium transition-colors cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#0B57D0]" />
          Panduan
        </button>
        <button
          type="button"
          onClick={onOpenHumanizerTab}
          title="Buka AI Humanizer / Paraphraser (Ctrl+Shift+H)"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Bot className="w-3.5 h-3.5 text-[#0B57D0]" />
          AI Humanizer
        </button>
        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="p-1.5 rounded-full hover:bg-[#E8EEF6] text-[#444746] transition-colors cursor-pointer"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => openFileNewRef.current?.click()}
          title="Tambah / Buka file (.docx, .pdf, .txt, .md) sebagai dokumen baru (Ctrl+O)"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          + Add File
        </button>
      </div>
    </div>
  );
};
