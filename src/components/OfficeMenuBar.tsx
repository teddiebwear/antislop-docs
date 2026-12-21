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
  Languages,
} from 'lucide-react';
import { EditorHandle } from './ThesisEditor';
import { useLanguage } from '../utils/i18n';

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
  onOpenInsertModal: () => void;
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
  onOpenThesisElementsModal: () => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

export const OfficeMenuBar: React.FC<OfficeMenuBarProps> = ({
  zenMode,
  darkMode,
  showLeftSidebar,
  showRightInspector,
  fixableCount,
  onNewBlankDoc,
  onOpenInsertModal,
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
  onOpenThesisElementsModal,
  editorHandleRef,
}) => {
  const { lang, setLang, t } = useLanguage();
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
        onOpenInsertModal();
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
  }, [onOpenInsertModal, onQuickSaveSnapshot, onOpenHumanizerTab, onOpenTutorial]);

  const menus: Array<{ id: string; label: string; items: MenuItem[] }> = [
    {
      id: 'file',
      label: t('menuFile'),
      items: [
        {
          label: t('fileInsertDocHub'),
          shortcut: 'Ctrl+O',
          icon: FolderOpen,
          onClick: onOpenInsertModal,
        },
        {
          label: t('fileNewBlank'),
          icon: FilePlus,
          onClick: onNewBlankDoc,
        },
        {
          label: t('fileNewTemplate'),
          icon: LayoutTemplate,
          onClick: onOpenTemplates,
        },
        { type: 'divider' },
        {
          label: t('fileOpenNew'),
          icon: FolderOpen,
          onClick: () => openFileNewRef.current?.click(),
        },
        {
          label: t('fileImportActive'),
          icon: FileUp,
          onClick: () => importFileActiveRef.current?.click(),
        },
        {
          label: t('fileBatchAudit'),
          icon: FolderSearch,
          onClick: onOpenBatchAuditModal,
        },
        {
          label: t('fileRestoreJson'),
          icon: FileUp,
          onClick: () => restoreJsonRef.current?.click(),
        },
        { type: 'divider' },
        {
          label: t('fileSaveSnapshot'),
          shortcut: 'Ctrl+S',
          icon: Save,
          onClick: onQuickSaveSnapshot,
        },
        {
          label: t('fileLocalBackup'),
          icon: HardDrive,
          onClick: onRunLocalAutoBackup,
        },
        {
          label: t('fileManageBackup'),
          icon: RotateCcw,
          onClick: onOpenBackupManager,
        },
        {
          label: t('fileDownloadJson'),
          icon: Download,
          onClick: onExportJson,
        },
        { type: 'divider' },
        {
          label: t('fileExportDocx'),
          icon: Download,
          onClick: onExportDocx,
        },
        {
          label: t('fileExportMd'),
          icon: FileText,
          onClick: onExportMarkdown,
        },
        {
          label: t('fileExportTxt'),
          icon: FileText,
          onClick: onExportPlainText,
        },
        {
          label: t('fileExportReport'),
          icon: ClipboardCheck,
          onClick: onDownloadAuditReport,
        },
        {
          label: t('filePrintPdf'),
          shortcut: 'Ctrl+P',
          icon: Printer,
          onClick: onPrintPdf,
        },
        { type: 'divider' },
        {
          label: t('fileResetDemo'),
          icon: RotateCcw,
          danger: true,
          onClick: onResetDemo,
        },
      ],
    },
    {
      id: 'edit',
      label: t('menuEdit'),
      items: [
        {
          label: t('editUndo'),
          shortcut: 'Ctrl+Z',
          icon: Undo2,
          onClick: () => editorHandleRef.current?.execFormat('undo'),
        },
        {
          label: t('editRedo'),
          shortcut: 'Ctrl+Y',
          icon: Redo2,
          onClick: () => editorHandleRef.current?.execFormat('redo'),
        },
        { type: 'divider' },
        {
          label: t('editFindReplace'),
          shortcut: 'Ctrl+F',
          icon: Search,
          onClick: () => editorHandleRef.current?.openFindReplace(),
        },
        {
          label: t('editCopyClean'),
          icon: Copy,
          onClick: () => editorHandleRef.current?.copyCleanText(),
        },
        { type: 'divider' },
        {
          label:
            fixableCount > 0
              ? t('editFixAll', { count: fixableCount })
              : t('editFixAllClean'),
          icon: Sparkle,
          disabled: fixableCount === 0,
          onClick: onFixAll,
        },
      ],
    },
    {
      id: 'view',
      label: t('menuView'),
      items: [
        {
          label: t('viewLeftPanel'),
          icon: PanelLeft,
          checked: showLeftSidebar && !zenMode,
          onClick: onToggleLeftSidebar,
        },
        {
          label: t('viewRightPanel'),
          icon: PanelRight,
          checked: showRightInspector && !zenMode,
          onClick: onToggleRightInspector,
        },
        {
          label: t('viewZenMode'),
          icon: Maximize2,
          checked: zenMode,
          onClick: onToggleZen,
        },
        {
          label: t('viewDarkMode'),
          icon: darkMode ? Sun : Moon,
          checked: darkMode,
          onClick: onToggleDarkMode,
        },
        { type: 'divider' },
        {
          label: t('viewZoomIn'),
          icon: ZoomIn,
          onClick: () => editorHandleRef.current?.adjustZoom('in'),
        },
        {
          label: t('viewZoomOut'),
          icon: ZoomOut,
          onClick: () => editorHandleRef.current?.adjustZoom('out'),
        },
        {
          label: t('viewZoomReset'),
          onClick: () => editorHandleRef.current?.adjustZoom('reset'),
        },
      ],
    },
    {
      id: 'insert',
      label: t('menuInsert'),
      items: [
        {
          label: t('fileInsertDocHub'),
          shortcut: 'Ctrl+O',
          icon: FolderOpen,
          onClick: onOpenInsertModal,
        },
        { type: 'divider' },
        {
          label: t('insertNewSection'),
          icon: Plus,
          onClick: onAddChapter,
        },
        {
          label: t('insertTable'),
          icon: TableIcon,
          onClick: () => editorHandleRef.current?.execFormat('table'),
        },
        {
          label: t('insertDivider'),
          icon: Minus,
          onClick: () => editorHandleRef.current?.execFormat('hr'),
        },
        {
          label: t('insertQuote'),
          icon: Quote,
          onClick: () => editorHandleRef.current?.execFormat('blockquote'),
        },
        { type: 'divider' },
        {
          label: t('insertMedia'),
          icon: ImageIcon,
          onClick: onOpenMediaTab,
        },
        {
          label: t('insertCitation'),
          icon: BookMarked,
          onClick: onOpenCitationTab,
        },
      ],
    },
    {
      id: 'format',
      label: t('menuFormat'),
      items: [
        {
          label: t('fmtBold'),
          shortcut: 'Ctrl+B',
          icon: Bold,
          onClick: () => editorHandleRef.current?.execFormat('bold'),
        },
        {
          label: t('fmtItalic'),
          shortcut: 'Ctrl+I',
          icon: Italic,
          onClick: () => editorHandleRef.current?.execFormat('italic'),
        },
        {
          label: t('fmtUnderline'),
          shortcut: 'Ctrl+U',
          icon: Underline,
          onClick: () => editorHandleRef.current?.execFormat('underline'),
        },
        {
          label: t('fmtStrike'),
          icon: Strikethrough,
          onClick: () => editorHandleRef.current?.execFormat('strike'),
        },
        {
          label: t('fmtHighlight'),
          icon: Highlighter,
          onClick: () => editorHandleRef.current?.execFormat('highlight'),
        },
        { type: 'divider' },
        {
          label: t('fmtAlignLeft'),
          icon: AlignLeft,
          onClick: () => editorHandleRef.current?.execFormat('alignLeft'),
        },
        {
          label: t('fmtAlignCenter'),
          icon: AlignCenter,
          onClick: () => editorHandleRef.current?.execFormat('alignCenter'),
        },
        {
          label: t('fmtAlignRight'),
          icon: AlignRight,
          onClick: () => editorHandleRef.current?.execFormat('alignRight'),
        },
        {
          label: t('fmtAlignJustify'),
          icon: AlignJustify,
          onClick: () => editorHandleRef.current?.execFormat('alignJustify'),
        },
        { type: 'divider' },
        {
          label: t('fmtClear'),
          icon: RemoveFormatting,
          onClick: () => editorHandleRef.current?.execFormat('clearFormat'),
        },
        {
          label: t('fmtPageSetup'),
          icon: Sliders,
          onClick: onOpenFormatTab,
        },
      ],
    },
    {
      id: 'tools',
      label: t('menuTools'),
      items: [
        {
          label: t('toolsTemplates'),
          icon: LayoutTemplate,
          onClick: onOpenTemplates,
        },
        {
          label: t('toolsAddons'),
          icon: Puzzle,
          onClick: onOpenAddons,
        },
        { type: 'divider' },
        {
          label: t('toolsAuditPanel'),
          icon: ScanSearch,
          onClick: onOpenAuditTab,
        },
        {
          label: t('toolsHumanizer'),
          shortcut: 'Ctrl+Shift+H',
          icon: Bot,
          onClick: onOpenHumanizerTab,
        },
        {
          label:
            lang === 'en'
              ? 'Thesis Elements (TOC, Figures, Tables, Bibliography)…'
              : 'Perbaikan Elemen Skripsi (Daftar Isi, Gambar, Tabel, Pustaka)…',
          icon: BookCheck,
          onClick: onOpenThesisElementsModal,
        },
        {
          label: t('toolsAlignment'),
          icon: Layers,
          onClick: onOpenAlignment,
        },
        {
          label: t('toolsSnapshots'),
          icon: GitCompare,
          onClick: onOpenSnapshots,
        },
        { type: 'divider' },
        {
          label: t('toolsComments'),
          icon: MessageSquare,
          onClick: onOpenCommentsModal,
        },
        {
          label: t('toolsStyleGuide'),
          icon: BookCheck,
          onClick: onOpenStyleGuideModal,
        },
        {
          label: t('toolsBatchAudit'),
          icon: FolderSearch,
          onClick: onOpenBatchAuditModal,
        },
        { type: 'divider' },
        {
          label: t('toolsTutorial'),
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

      {/* Right: Language Toggle (ID/EN) + Guide + AI Humanizer + Dark Mode + Primary "+ Insert Document" */}
      <div className="flex items-center gap-1.5">
        <div
          title={t('langSwitchTooltip')}
          className="inline-flex items-center rounded-full bg-[#E8EEF6] p-0.5 border border-[#DDE3EA]"
        >
          <Languages className="w-3 h-3 text-[#5F6368] ml-1.5 mr-1" />
          <button
            type="button"
            onClick={() => setLang('id')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
              lang === 'id'
                ? 'bg-[#0B57D0] text-white shadow-2xs'
                : 'text-[#444746] hover:text-[#1F1F1F]'
            }`}
          >
            ID
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
              lang === 'en'
                ? 'bg-[#0B57D0] text-white shadow-2xs'
                : 'text-[#444746] hover:text-[#1F1F1F]'
            }`}
          >
            EN
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenTutorial}
          title={t('btnGuideTitle')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-[#E8EEF6] border border-[#DDE3EA] text-[#444746] text-[11px] font-medium transition-colors cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#0B57D0]" />
          {t('btnGuide')}
        </button>
        <button
          type="button"
          onClick={onOpenHumanizerTab}
          title={t('btnHumanizerTitle')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Bot className="w-3.5 h-3.5 text-[#0B57D0]" />
          {t('btnHumanizer')}
        </button>
        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? t('btnThemeLight') : t('btnThemeDark')}
          className="p-1.5 rounded-full hover:bg-[#E8EEF6] text-[#444746] transition-colors cursor-pointer"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={onOpenInsertModal}
          title={t('btnInsertDocTitle')}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          + {t('btnInsertDoc')}
        </button>
      </div>
    </div>
  );
};
