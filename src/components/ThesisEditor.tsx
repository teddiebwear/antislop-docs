import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  RemoveFormatting,
  List,
  ListOrdered,
  Quote,
  Minus,
  Undo2,
  Redo2,
  BookMarked,
  AlignLeft,
  AlignJustify,
  AlignCenter,
  AlignRight,
  Image as ImageIcon,
  Superscript,
  Subscript,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  Replace,
  ZoomIn,
  ZoomOut,
  Table as TableIcon,
  Copy,
  Check,
  FileUp,
  Sparkles,
} from 'lucide-react';
import type { HumanizeMode } from '../utils/aiRewriterClient';
import {
  AddonId,
  Chapter,
  DiagnosticItem,
  ReferenceItem,
  ThesisMetadata,
} from '../types/thesis';
import { NumberedFigure } from '../utils/figures';
import { DOCUMENT_TYPE_REGISTRY } from '../engine/detector';
import {
  DiagnosticHighlight,
  diagnosticPluginKey,
  extractTextWithPosMap,
} from '../editor/DiagnosticHighlight';
import {
  SubscriptMark,
  SuperscriptMark,
  TextHighlightMark,
} from '../editor/AcademicMarks';

export interface EditorHandle {
  applyFix: (diag: DiagnosticItem) => void;
  applyAllFixes: (diags: DiagnosticItem[]) => number;
  focusDiagnostic: (diag: DiagnosticItem) => void;
  insertCitation: (refKey: string) => void;
  insertRawText: (text: string) => void;
  replaceChapterHtml: (html: string) => void;
  getSelectedText: () => { text: string; from: number; to: number } | null;
  replaceSelection: (text: string, range?: { from: number; to: number }) => boolean;
  replaceTextRange: (start: number, end: number, replacement: string) => boolean;
  openFindReplace: () => void;
  copyCleanText: () => void;
  adjustZoom: (deltaOrReset: 'in' | 'out' | 'reset') => void;
  execFormat: (
    cmd:
      | 'undo'
      | 'redo'
      | 'bold'
      | 'italic'
      | 'underline'
      | 'strike'
      | 'highlight'
      | 'superscript'
      | 'subscript'
      | 'clearFormat'
      | 'alignLeft'
      | 'alignCenter'
      | 'alignRight'
      | 'alignJustify'
      | 'blockquote'
      | 'hr'
      | 'table'
  ) => void;
}

interface ThesisEditorProps {
  projectId: string;
  chapter: Chapter;
  metadata: ThesisMetadata;
  enabledAddons: AddonId[];
  diagnostics: DiagnosticItem[];
  activeDiagnosticId: string | null;
  enabledCategories: Record<string, boolean>;
  zenMode: boolean;
  references: ReferenceItem[];
  numberedFigures: NumberedFigure[];
  onChangeContent: (html: string, plainText: string) => void;
  onUpdateMetadata: (patch: Partial<ThesisMetadata>) => void;
  onSelectDiagnostic: (id: string) => void;
  onOpenCitationPicker: () => void;
  onOpenFigurePicker: () => void;
  onSelectionChange?: (selection: { text: string; from: number; to: number } | null) => void;
  onQuickHumanizeSelection?: (
    mode: HumanizeMode,
    selection: { text: string; from: number; to: number }
  ) => void;
  onDropDocumentFile: (file: File) => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

interface AutocompleteState {
  kind: 'citation' | 'figure';
  query: string;
  triggerFrom: number;
  triggerTo: number;
}

export const ThesisEditor: React.FC<ThesisEditorProps> = ({
  projectId,
  chapter,
  metadata,
  enabledAddons,
  diagnostics,
  activeDiagnosticId,
  enabledCategories,
  zenMode,
  references,
  numberedFigures,
  onChangeContent,
  onUpdateMetadata,
  onSelectDiagnostic,
  onOpenCitationPicker,
  onOpenFigurePicker,
  onSelectionChange,
  onQuickHumanizeSelection,
  onDropDocumentFile,
  editorHandleRef,
}) => {
  const lastSyncKeyRef = useRef<string>(`${projectId}::${chapter.id}`);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedClean, setCopiedClean] = useState(false);

  // LibreOffice-style zoom
  const [zoomPct, setZoomPct] = useState(100);

  // Find & Replace state
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  // Inline autocomplete for [@ and [[ref:
  const [autocomplete, setAutocomplete] = useState<AutocompleteState | null>(null);

  // Floating Bubble Menu above highlighted text
  const [bubbleState, setBubbleState] = useState<{
    text: string;
    from: number;
    to: number;
    top: number;
    left: number;
  } | null>(null);
  const editorWrapperRef = useRef<HTMLDivElement | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      SuperscriptMark,
      SubscriptMark,
      TextHighlightMark,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder:
          'Mulai menulis, tempel teks, atau impor file (.docx / .txt / .md) untuk diperiksa & diperbaiki secara otomatis…',
      }),
      DiagnosticHighlight.configure({
        onSelectDiagnostic,
      }),
    ],
    content: chapter.content,
    onCreate({ editor: ed }) {
      const { plainText } = extractTextWithPosMap(ed.state.doc);
      onChangeContent(ed.getHTML(), plainText);
    },
    onSelectionUpdate({ editor: ed }) {
      const { from, to } = ed.state.selection;
      if (to > from) {
        const text = ed.state.doc.textBetween(from, to, '\n').trim();
        onSelectionChange?.(text ? { text, from, to } : null);
        if (text.length >= 4 && editorWrapperRef.current) {
          try {
            const startCoords = ed.view.coordsAtPos(from);
            const endCoords = ed.view.coordsAtPos(to);
            const rect = editorWrapperRef.current.getBoundingClientRect();
            const midX = (startCoords.left + endCoords.right) / 2 - rect.left;
            const topY = Math.max(8, startCoords.top - rect.top - 44);
            setBubbleState({
              text,
              from,
              to,
              top: topY,
              left: Math.max(120, Math.min(rect.width - 120, midX)),
            });
          } catch {
            setBubbleState(null);
          }
        } else {
          setBubbleState(null);
        }
      } else {
        onSelectionChange?.(null);
        setBubbleState(null);
      }
    },
    onUpdate({ editor: ed }) {
      const { plainText } = extractTextWithPosMap(ed.state.doc);
      onChangeContent(ed.getHTML(), plainText);

      // Detect inline autocomplete triggers near cursor
      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 32), from, '\n');
      const citeTrigger = textBefore.match(/\[@([A-Za-z0-9_-]*)$/);
      const figTrigger = textBefore.match(/\[\[(?:ref|embed):([A-Za-z0-9_-]*)$/);

      if (citeTrigger && enabledAddons.includes('citations')) {
        setAutocomplete({
          kind: 'citation',
          query: citeTrigger[1].toLowerCase(),
          triggerFrom: from - citeTrigger[0].length,
          triggerTo: from,
        });
      } else if (figTrigger && enabledAddons.includes('media')) {
        setAutocomplete({
          kind: 'figure',
          query: figTrigger[1].toLowerCase(),
          triggerFrom: from - figTrigger[0].length,
          triggerTo: from,
        });
      } else {
        setAutocomplete(null);
      }
    },
  });

  // Keyboard shortcut Ctrl+F / Ctrl+H for Find & Replace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')
      ) {
        e.preventDefault();
        setShowFindBar(true);
        window.setTimeout(() => findInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape') {
        setAutocomplete(null);
        setShowFindBar(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync editor content whenever projectId or chapter.id changes (prevents stale cross-project overwrites)
  useEffect(() => {
    if (!editor) return;
    const syncKey = `${projectId}::${chapter.id}`;
    if (lastSyncKeyRef.current !== syncKey) {
      lastSyncKeyRef.current = syncKey;
      editor.commands.setContent(chapter.content, false);
      const { plainText } = extractTextWithPosMap(editor.state.doc);
      onChangeContent(editor.getHTML(), plainText);
      setAutocomplete(null);
    }
  }, [projectId, chapter.id, chapter.content, editor, onChangeContent]);

  // Push diagnostic decorations into ProseMirror plugin state (muted in Zen Mode)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const tr = editor.state.tr.setMeta(diagnosticPluginKey, {
      diagnostics: zenMode ? [] : diagnostics,
      activeId: zenMode ? null : activeDiagnosticId,
      enabledCategories,
    });
    editor.view.dispatch(tr);
  }, [editor, diagnostics, activeDiagnosticId, enabledCategories, zenMode]);

  // Expose imperative actions to parent (including 1-click Fix All!)
  useEffect(() => {
    if (!editor) {
      editorHandleRef.current = null;
      return;
    }

    editorHandleRef.current = {
      applyFix(diag: DiagnosticItem) {
        if (diag.suggestion === undefined) return;
        const { posMap } = extractTextWithPosMap(editor.state.doc);
        if (diag.start >= posMap.length) return;
        const from = posMap[diag.start];
        const endIdx = Math.min(diag.end - 1, posMap.length - 1);
        const to = posMap[endIdx] + 1;
        if (from === undefined || to === undefined || from >= to) return;

        editor
          .chain()
          .focus()
          .insertContentAt({ from, to }, diag.suggestion)
          .run();
      },
      applyAllFixes(diags: DiagnosticItem[]) {
        const fixable = diags
          .filter((d) => d.suggestion !== undefined && d.start >= 0 && d.end > d.start)
          .sort((a, b) => a.start - b.start);
        if (fixable.length === 0) return 0;

        // Filter out overlapping ranges so back-to-front replacement stays exact
        const nonOverlapping: DiagnosticItem[] = [];
        let lastEnd = -1;
        for (const d of fixable) {
          if (d.start >= lastEnd) {
            nonOverlapping.push(d);
            lastEnd = d.end;
          }
        }

        const { posMap } = extractTextWithPosMap(editor.state.doc);
        let applied = 0;
        const tr = editor.state.tr;

        for (let i = nonOverlapping.length - 1; i >= 0; i--) {
          const d = nonOverlapping[i];
          if (d.start >= posMap.length) continue;
          const from = posMap[d.start];
          const endIdx = Math.min(d.end - 1, posMap.length - 1);
          const to = posMap[endIdx] + 1;
          if (from === undefined || to === undefined || from >= to) continue;
          tr.insertText(d.suggestion!, from, to);
          applied++;
        }

        if (applied > 0) {
          editor.view.dispatch(tr);
          editor.commands.focus();
        }
        return applied;
      },
      focusDiagnostic(diag: DiagnosticItem) {
        const { posMap } = extractTextWithPosMap(editor.state.doc);
        if (diag.start >= posMap.length) return;
        const from = posMap[diag.start];
        const endIdx = Math.min(diag.end - 1, posMap.length - 1);
        const to = posMap[endIdx] + 1;
        if (from === undefined || to === undefined) return;

        editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
      },
      insertCitation(refKey: string) {
        editor.chain().focus().insertContent(`[@${refKey}]`).run();
      },
      insertRawText(text: string) {
        editor.chain().focus().insertContent(text).run();
      },
      replaceChapterHtml(html: string) {
        editor.commands.setContent(html, true);
        const { plainText } = extractTextWithPosMap(editor.state.doc);
        onChangeContent(editor.getHTML(), plainText);
      },
      getSelectedText() {
        const { from, to } = editor.state.selection;
        if (to <= from) return null;
        const text = editor.state.doc.textBetween(from, to, '\n').trim();
        return text ? { text, from, to } : null;
      },
      replaceSelection(text: string, range?: { from: number; to: number }) {
        const from = range?.from ?? editor.state.selection.from;
        const to = range?.to ?? editor.state.selection.to;
        if (to <= from) return false;
        editor.chain().focus().insertContentAt({ from, to }, text).run();
        return true;
      },
      replaceTextRange(start: number, end: number, replacement: string) {
        const { posMap } = extractTextWithPosMap(editor.state.doc);
        if (start < 0 || start >= posMap.length) return false;
        const from = posMap[start];
        const endIdx = Math.min(end - 1, posMap.length - 1);
        const to = posMap[endIdx] + 1;
        if (from === undefined || to === undefined || from >= to) return false;
        editor.chain().focus().insertContentAt({ from, to }, replacement).run();
        return true;
      },
      openFindReplace() {
        setShowFindBar(true);
        window.setTimeout(() => findInputRef.current?.focus(), 20);
      },
      copyCleanText() {
        const { plainText } = extractTextWithPosMap(editor.state.doc);
        void navigator.clipboard.writeText(plainText).then(() => {
          setCopiedClean(true);
          window.setTimeout(() => setCopiedClean(false), 1800);
        });
      },
      adjustZoom(mode) {
        if (mode === 'reset') setZoomPct(100);
        else if (mode === 'in') setZoomPct((z) => Math.min(130, z + 15));
        else setZoomPct((z) => Math.max(85, z - 15));
      },
      execFormat(cmd) {
        const c = editor.chain().focus();
        switch (cmd) {
          case 'undo':
            c.undo().run();
            break;
          case 'redo':
            c.redo().run();
            break;
          case 'bold':
            c.toggleBold().run();
            break;
          case 'italic':
            c.toggleItalic().run();
            break;
          case 'underline':
            c.toggleUnderline().run();
            break;
          case 'strike':
            c.toggleStrike().run();
            break;
          case 'highlight':
            c.toggleTextHighlight().run();
            break;
          case 'superscript':
            c.toggleSuperscript().run();
            break;
          case 'subscript':
            c.toggleSubscript().run();
            break;
          case 'clearFormat':
            c.unsetAllMarks().clearNodes().run();
            break;
          case 'alignLeft':
            c.setTextAlign('left').run();
            break;
          case 'alignCenter':
            c.setTextAlign('center').run();
            break;
          case 'alignRight':
            c.setTextAlign('right').run();
            break;
          case 'alignJustify':
            c.setTextAlign('justify').run();
            break;
          case 'blockquote':
            c.toggleBlockquote().run();
            break;
          case 'hr':
            c.setHorizontalRule().run();
            break;
          case 'table':
            c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
            break;
        }
      },
    };
  }, [editor, editorHandleRef, onChangeContent]);

  // Compute Find & Replace matches
  const findMatches = useMemo(() => {
    if (!editor || !findQuery.trim()) return [];
    const { plainText, posMap } = extractTextWithPosMap(editor.state.doc);
    const q = findQuery.toLowerCase();
    const lowerText = plainText.toLowerCase();
    const matches: Array<{ from: number; to: number }> = [];
    let idx = 0;
    while ((idx = lowerText.indexOf(q, idx)) !== -1) {
      const from = posMap[idx];
      const endIdx = Math.min(idx + q.length - 1, posMap.length - 1);
      const to = posMap[endIdx] + 1;
      if (from !== undefined && to !== undefined && from < to) {
        matches.push({ from, to });
      }
      idx += q.length;
    }
    return matches;
  }, [editor, findQuery, chapter.content]);

  useEffect(() => {
    setMatchCount(findMatches.length);
    if (matchIndex >= findMatches.length) {
      setMatchIndex(0);
    }
  }, [findMatches.length, matchIndex]);

  const jumpToMatch = (nextIdx: number) => {
    if (!editor || findMatches.length === 0) return;
    const safeIdx = ((nextIdx % findMatches.length) + findMatches.length) % findMatches.length;
    setMatchIndex(safeIdx);
    const target = findMatches[safeIdx];
    editor.chain().focus().setTextSelection(target).scrollIntoView().run();
  };

  const handleReplaceCurrent = () => {
    if (!editor || findMatches.length === 0) return;
    const safeIdx = Math.min(matchIndex, findMatches.length - 1);
    const target = findMatches[safeIdx];
    editor.chain().focus().insertContentAt(target, replaceQuery).run();
  };

  const handleReplaceAll = () => {
    if (!editor || findMatches.length === 0) return;
    const chain = editor.chain().focus();
    for (let i = findMatches.length - 1; i >= 0; i--) {
      chain.insertContentAt(findMatches[i], replaceQuery);
    }
    chain.run();
  };

  const autocompleteItems = useMemo(() => {
    if (!autocomplete) return [];
    if (autocomplete.kind === 'citation') {
      return references
        .filter(
          (r) =>
            !autocomplete.query ||
            r.key.toLowerCase().includes(autocomplete.query) ||
            r.title.toLowerCase().includes(autocomplete.query) ||
            r.authors.toLowerCase().includes(autocomplete.query)
        )
        .slice(0, 6)
        .map((r) => ({
          id: r.id,
          label: `@${r.key}`,
          sub: `${r.authors} (${r.year}) — ${r.title}`,
          insert: `[@${r.key}]`,
        }));
    }
    return numberedFigures
      .filter(
        (f) =>
          !autocomplete.query ||
          f.id.toLowerCase().includes(autocomplete.query) ||
          f.numberLabel.toLowerCase().includes(autocomplete.query) ||
          f.caption.toLowerCase().includes(autocomplete.query)
      )
      .slice(0, 6)
      .map((f) => ({
        id: f.id,
        label: f.numberLabel,
        sub: f.caption,
        insert: `[[ref:${f.id}]]`,
      }));
  }, [autocomplete, references, numberedFigures]);

  const handlePickAutocomplete = (insertText: string) => {
    if (!editor || !autocomplete) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: autocomplete.triggerFrom, to: autocomplete.triggerTo }, insertText)
      .run();
    setAutocomplete(null);
  };

  // Status bar stats
  const statusStats = useMemo(() => {
    const text = chapter.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const words = text ? text.split(' ').filter((w) => /[A-Za-z0-9]/.test(w)).length : 0;
    const chars = text.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { words, chars, readMin };
  }, [chapter.content]);

  if (!editor) return null;

  const currentHeadingValue = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';

  const handleStyleSelect = (val: string) => {
    if (val === 'p') editor.chain().focus().setParagraph().run();
    else if (val === 'h1') editor.chain().focus().setHeading({ level: 1 }).run();
    else if (val === 'h2') editor.chain().focus().setHeading({ level: 2 }).run();
    else if (val === 'h3') editor.chain().focus().setHeading({ level: 3 }).run();
  };

  const docTypeInfo = DOCUMENT_TYPE_REGISTRY[metadata.documentType] ?? DOCUMENT_TYPE_REGISTRY.umum;
  const paperFontFamily =
    metadata.fontFamily === 'Times New Roman'
      ? "'Newsreader', 'Times New Roman', Georgia, serif"
      : metadata.fontFamily === 'Georgia'
        ? "Georgia, 'Newsreader', serif"
        : metadata.fontFamily === 'Calibri'
          ? "Calibri, 'Inter', system-ui, sans-serif"
          : "Arial, 'Inter', system-ui, sans-serif";

  const ToolBtn = ({
    active,
    onClick,
    title,
    children,
  }: {
    active?: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
        active
          ? 'bg-stone-800 text-white'
          : 'text-stone-600 hover:bg-stone-200/80 hover:text-stone-900'
      }`}
    >
      {children}
    </button>
  );

  const handleCopyCleanText = async () => {
    if (!editor) return;
    const { plainText } = extractTextWithPosMap(editor.state.doc);
    try {
      await navigator.clipboard.writeText(plainText);
      setCopiedClean(true);
      window.setTimeout(() => setCopiedClean(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="flex flex-col h-full min-h-0 relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file && /\.(docx|pdf|txt|md)$/i.test(file.name)) {
          onDropDocumentFile(file);
        }
      }}
    >
      {/* Drag-and-Drop File Overlay */}
      {isDraggingFile && (
        <div className="no-print absolute inset-0 z-40 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white rounded-2xl border-2 border-dashed border-amber-500 px-8 py-6 text-center shadow-2xl">
            <FileUp className="w-8 h-8 text-amber-600 mx-auto mb-2" />
            <div className="text-sm font-bold text-stone-900">
              Lepaskan file untuk diperiksa & diperbaiki
            </div>
            <div className="text-xs text-stone-500 mt-1">
              Mendukung .docx, .pdf, .txt, dan .md (Auto-Detect format otomatis)
            </div>
          </div>
        </div>
      )}
      {/* LibreOffice-style Material 3 Formatting Ribbon (hidden in Zen Mode) */}
      {!zenMode && (
        <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 px-3 py-1.5 bg-[#F7F9FC] border-b border-[#DDE3EA] flex-wrap">
          <div className="flex items-center gap-0.5 flex-wrap">
            {/* Paragraph Style Selector */}
            <select
              value={currentHeadingValue}
              onChange={(e) => handleStyleSelect(e.target.value)}
              title="Gaya Paragraf"
              className="text-[11px] font-medium px-2 py-1 rounded-md border border-stone-200 bg-white text-stone-700 mr-1 focus:outline-none"
            >
              <option value="p">Paragraf</option>
              <option value="h1">Judul 1</option>
              <option value="h2">Judul 2</option>
              <option value="h3">Judul 3</option>
            </select>

            {/* Font Family & Size */}
            <select
              value={metadata.fontFamily}
              onChange={(e) =>
                onUpdateMetadata({
                  fontFamily: e.target.value as ThesisMetadata['fontFamily'],
                })
              }
              title="Jenis Huruf Dokumen"
              className="hidden sm:inline-block text-[11px] px-1.5 py-1 rounded-md border border-stone-200 bg-white text-stone-700 mr-1 focus:outline-none"
            >
              <option value="Times New Roman">Times New Roman</option>
              <option value="Georgia">Georgia</option>
              <option value="Calibri">Calibri</option>
              <option value="Arial">Arial</option>
            </select>

            <select
              value={metadata.fontSizePt}
              onChange={(e) => onUpdateMetadata({ fontSizePt: Number(e.target.value) })}
              title="Ukuran Huruf (pt)"
              className="hidden sm:inline-block text-[11px] font-mono px-1.5 py-1 rounded-md border border-stone-200 bg-white text-stone-700 mr-1 focus:outline-none"
            >
              <option value={10}>10pt</option>
              <option value={11}>11pt</option>
              <option value={12}>12pt</option>
              <option value={13}>13pt</option>
              <option value={14}>14pt</option>
            </select>

            <div className="w-px h-4 bg-stone-300 mx-1" />

            <ToolBtn
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Tebal (Ctrl+B)"
            >
              <Bold className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Miring (Ctrl+I)"
            >
              <Italic className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="Garis Bawah (Ctrl+U)"
            >
              <UnderlineIcon className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('strike')}
              onClick={() => editor.chain().focus().toggleStrike().run()}
              title="Coret (Strikethrough)"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('textHighlight')}
              onClick={() => editor.chain().focus().toggleTextHighlight().run()}
              title="Sorot / Stabilo"
            >
              <Highlighter className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('superscript')}
              onClick={() => editor.chain().focus().toggleSuperscript().run()}
              title="Pangkat Atas (Superscript)"
            >
              <Superscript className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('subscript')}
              onClick={() => editor.chain().focus().toggleSubscript().run()}
              title="Indeks Bawah (Subscript)"
            >
              <Subscript className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
              title="Bersihkan Format"
            >
              <RemoveFormatting className="w-3.5 h-3.5" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1" />

            <ToolBtn
              active={editor.isActive({ textAlign: 'left' })}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              title="Rata Kiri"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive({ textAlign: 'center' })}
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              title="Rata Tengah"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive({ textAlign: 'right' })}
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
              title="Rata Kanan"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive({ textAlign: 'justify' })}
              onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              title="Rata Kiri-Kanan (Justify)"
            >
              <AlignJustify className="w-3.5 h-3.5" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1" />

            <ToolBtn
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Daftar Poin"
            >
              <List className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('orderedList')}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="Daftar Bernomor"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('blockquote')}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="Kutipan Blok"
            >
              <Quote className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
              title="Garis Pemisah (Kop / Bagian)"
            >
              <Minus className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('table')}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                  .run()
              }
              title="Sisipkan Tabel 3×3"
            >
              <TableIcon className="w-3.5 h-3.5" />
            </ToolBtn>

            {editor.isActive('table') && (
              <div className="inline-flex items-center gap-0.5 ml-1 px-1 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px]">
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addRowAfter().run()}
                  className="px-1.5 py-0.5 rounded hover:bg-amber-200/70 text-amber-900 font-medium cursor-pointer"
                >
                  +Baris
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addColumnAfter().run()}
                  className="px-1.5 py-0.5 rounded hover:bg-amber-200/70 text-amber-900 font-medium cursor-pointer"
                >
                  +Kolom
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteTable().run()}
                  className="px-1.5 py-0.5 rounded hover:bg-red-100 text-red-700 font-medium cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            )}

            <div className="w-px h-4 bg-stone-300 mx-1" />

            <ToolBtn
              onClick={() => editor.chain().focus().undo().run()}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              onClick={() => editor.chain().focus().redo().run()}
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </ToolBtn>
            <ToolBtn
              active={showFindBar}
              onClick={() => {
                setShowFindBar((v) => !v);
                window.setTimeout(() => findInputRef.current?.focus(), 20);
              }}
              title="Cari & Ganti (Ctrl+F)"
            >
              <Search className="w-3.5 h-3.5" />
            </ToolBtn>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyCleanText}
              title="Salin teks bersih bagian ini ke clipboard"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              {copiedClean ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Disalin
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Salin Teks
                </>
              )}
            </button>
            {enabledAddons.includes('media') && (
              <button
                type="button"
                onClick={onOpenFigurePicker}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200/80 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Media
              </button>
            )}
            {enabledAddons.includes('citations') && (
              <button
                type="button"
                onClick={onOpenCitationPicker}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 transition-colors cursor-pointer"
              >
                <BookMarked className="w-3.5 h-3.5" />
                Sitasi
              </button>
            )}
          </div>
        </div>
      )}

      {/* Find & Replace Bar */}
      {showFindBar && (
        <div className="no-print px-4 py-2 bg-white border-b border-stone-200 flex flex-wrap items-center gap-2 text-xs shadow-2xs">
          <div className="flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-stone-400" />
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setMatchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToMatch(e.shiftKey ? matchIndex - 1 : matchIndex + 1);
                }
              }}
              placeholder="Cari di bagian ini..."
              className="w-44 px-2 py-1 rounded border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
            />
            <span className="font-mono text-[11px] text-stone-500 min-w-12 text-center">
              {matchCount > 0 ? `${matchIndex + 1}/${matchCount}` : '0/0'}
            </span>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex - 1)}
              disabled={matchCount === 0}
              className="p-1 rounded hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
              title="Sebelumnya"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex + 1)}
              disabled={matchCount === 0}
              className="p-1 rounded hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
              title="Berikutnya"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <Replace className="w-3.5 h-3.5 text-stone-400" />
            <input
              type="text"
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              placeholder="Ganti dengan..."
              className="w-40 px-2 py-1 rounded border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
            />
            <button
              type="button"
              onClick={handleReplaceCurrent}
              disabled={matchCount === 0}
              className="px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-40 font-medium cursor-pointer"
            >
              Ganti
            </button>
            <button
              type="button"
              onClick={handleReplaceAll}
              disabled={matchCount === 0}
              className="px-2 py-1 rounded bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-40 font-medium cursor-pointer"
            >
              Semua
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFindBar(false)}
            className="ml-auto p-1 rounded hover:bg-stone-100 text-stone-500 cursor-pointer"
            title="Tutup (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Autocomplete Floating Bar */}
      {autocomplete && autocompleteItems.length > 0 && (
        <div className="no-print absolute bottom-10 left-1/2 -translate-x-1/2 z-30 w-[min(92%,520px)] bg-white border border-stone-300 rounded-xl shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 bg-stone-100 border-b border-stone-200 flex items-center justify-between text-[11px] font-semibold text-stone-600">
            <span>
              {autocomplete.kind === 'citation'
                ? 'Sisipkan Sitasi Cepat ([@...)'
                : 'Sisipkan Rujukan Gambar/Tabel ([[ref:...)'}
            </span>
            <button
              type="button"
              onClick={() => setAutocomplete(null)}
              className="text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-stone-100">
            {autocompleteItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePickAutocomplete(item.insert)}
                className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-baseline gap-2 cursor-pointer"
              >
                <span className="font-mono text-xs font-semibold text-violet-700 shrink-0">
                  {item.label}
                </span>
                <span className="text-xs text-stone-600 truncate">{item.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Document Canvas (Material 3 + LibreOffice A4 Paper Feel) */}
      <div
        ref={editorWrapperRef}
        className="relative flex-1 overflow-y-auto px-4 sm:px-8 py-6 bg-[#E9EEF6]"
      >
        {/* Floating AI Humanizer Bubble Menu on text selection */}
        {bubbleState && onQuickHumanizeSelection && (
          <div
            onMouseDown={(e) => e.preventDefault()}
            style={{ top: bubbleState.top, left: bubbleState.left }}
            className="no-print absolute -translate-x-1/2 z-40 flex items-center gap-1 px-1.5 py-1 rounded-full bg-stone-900 text-white shadow-xl border border-stone-700/80 text-[11px]"
          >
            <button
              type="button"
              onClick={() => {
                onQuickHumanizeSelection('anti_slop', {
                  text: bubbleState.text,
                  from: bubbleState.from,
                  to: bubbleState.to,
                });
                setBubbleState(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0B57D0] hover:bg-[#1a68e8] font-semibold cursor-pointer"
              title="Parafrase anti AI-slop (Ctrl+Shift+H)"
            >
              <Sparkles className="w-3 h-3" />
              Humanize
            </button>
            <button
              type="button"
              onClick={() => {
                onQuickHumanizeSelection('concise', {
                  text: bubbleState.text,
                  from: bubbleState.from,
                  to: bubbleState.to,
                });
                setBubbleState(null);
              }}
              className="px-2 py-0.5 rounded-full hover:bg-stone-700 cursor-pointer"
            >
              Ringkas
            </button>
            <button
              type="button"
              onClick={() => {
                onQuickHumanizeSelection('formal', {
                  text: bubbleState.text,
                  from: bubbleState.from,
                  to: bubbleState.to,
                });
                setBubbleState(null);
              }}
              className="px-2 py-0.5 rounded-full hover:bg-stone-700 cursor-pointer"
            >
              Formal EYD
            </button>
            {enabledAddons.includes('citations') && (
              <button
                type="button"
                onClick={() => {
                  onOpenCitationPicker();
                  setBubbleState(null);
                }}
                className="px-2 py-0.5 rounded-full hover:bg-stone-700 text-violet-300 cursor-pointer"
              >
                + Sitasi
              </button>
            )}
          </div>
        )}
        <div
          className={`mx-auto bg-white rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.06),0_8px_24px_rgba(28,27,24,0.04)] border border-stone-200/80 px-8 sm:px-14 py-10 transition-all ${
            zenMode ? 'max-w-[740px] my-4' : 'max-w-[800px]'
          }`}
          style={{
            transform: zoomPct !== 100 ? `scale(${zoomPct / 100})` : undefined,
            transformOrigin: 'top center',
          }}
        >
          {/* Section Header Banner */}
          <div className="text-center mb-7 pb-5 border-b border-stone-100">
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-stone-400 mb-1">
              {docTypeInfo.shortLabel}
              {chapter.kind === 'frontmatter'
                ? ' · Bagian Awal'
                : chapter.kind === 'backmatter'
                  ? ' · Lampiran'
                  : ''}
            </div>
            <h1
              className="text-2xl font-bold text-stone-900 tracking-wide"
              style={{ fontFamily: paperFontFamily }}
            >
              {chapter.title}
            </h1>
            {chapter.subtitle && (
              <div
                className="text-base font-semibold text-stone-700 mt-0.5 tracking-wide"
                style={{ fontFamily: paperFontFamily }}
              >
                {chapter.subtitle}
              </div>
            )}
          </div>

          {/* TipTap Paper with Live Font & Spacing */}
          <div
            className="thesis-paper"
            style={{
              fontFamily: paperFontFamily,
              fontSize: `${Math.round(metadata.fontSizePt * 1.35)}px`,
              lineHeight: metadata.lineSpacing * 1.15,
            }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* LibreOffice-style Material 3 Bottom Status Bar */}
      <footer className="no-print h-7 shrink-0 px-3 bg-[#F0F4F9] border-t border-[#DDE3EA] flex items-center justify-between text-[11px] text-[#444746] select-none">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-semibold text-stone-800 truncate">{chapter.title}</span>
          <span className="hidden sm:inline text-stone-400">|</span>
          <span className="font-mono">{statusStats.words} kata</span>
          <span className="hidden md:inline font-mono text-stone-500">
            {statusStats.chars.toLocaleString('id-ID')} karakter
          </span>
          <span className="hidden lg:inline text-stone-500">
            ~{statusStats.readMin} mnt baca
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
              diagnostics.length === 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {diagnostics.length === 0 ? 'Bersih' : `${diagnostics.length} temuan`}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(85, z - 15))}
              title="Perkecil Tampilan"
              className="p-0.5 rounded hover:bg-stone-300/60 cursor-pointer"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="font-mono text-[10px] w-8 text-center">{zoomPct}%</span>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(130, z + 15))}
              title="Perbesar Tampilan"
              className="p-0.5 rounded hover:bg-stone-300/60 cursor-pointer"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
