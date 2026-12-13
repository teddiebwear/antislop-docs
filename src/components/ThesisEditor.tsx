import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Undo2,
  Redo2,
  BookMarked,
  AlignLeft,
  AlignJustify,
  AlignCenter,
  Image as ImageIcon,
  Superscript,
  Subscript,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  Replace,
} from 'lucide-react';
import { Chapter, DiagnosticItem, ReferenceItem } from '../types/thesis';
import { NumberedFigure } from '../utils/figures';
import {
  DiagnosticHighlight,
  diagnosticPluginKey,
  extractTextWithPosMap,
} from '../editor/DiagnosticHighlight';
import { SubscriptMark, SuperscriptMark } from '../editor/AcademicMarks';

export interface EditorHandle {
  applyFix: (diag: DiagnosticItem) => void;
  focusDiagnostic: (diag: DiagnosticItem) => void;
  insertCitation: (refKey: string) => void;
  insertRawText: (text: string) => void;
  replaceChapterHtml: (html: string) => void;
}

interface ThesisEditorProps {
  chapter: Chapter;
  diagnostics: DiagnosticItem[];
  activeDiagnosticId: string | null;
  enabledCategories: Record<string, boolean>;
  zenMode: boolean;
  references: ReferenceItem[];
  numberedFigures: NumberedFigure[];
  onChangeContent: (html: string, plainText: string) => void;
  onSelectDiagnostic: (id: string) => void;
  onOpenCitationPicker: () => void;
  onOpenFigurePicker: () => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

interface AutocompleteState {
  kind: 'citation' | 'figure';
  query: string;
  triggerFrom: number;
  triggerTo: number;
}

export const ThesisEditor: React.FC<ThesisEditorProps> = ({
  chapter,
  diagnostics,
  activeDiagnosticId,
  enabledCategories,
  zenMode,
  references,
  numberedFigures,
  onChangeContent,
  onSelectDiagnostic,
  onOpenCitationPicker,
  onOpenFigurePicker,
  editorHandleRef,
}) => {
  const lastChapterIdRef = useRef<string>(chapter.id);

  // Find & Replace state
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  // Inline autocomplete for [@ and [[ref:
  const [autocomplete, setAutocomplete] = useState<AutocompleteState | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      SuperscriptMark,
      SubscriptMark,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder:
          'Mulai menulis argumen akademik Anda di sini… Ketik [@ untuk sitasi atau [[ref: untuk rujukan gambar/tabel.',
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
    onUpdate({ editor: ed }) {
      const { plainText } = extractTextWithPosMap(ed.state.doc);
      onChangeContent(ed.getHTML(), plainText);

      // Detect inline autocomplete triggers near cursor
      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 32), from, '\n');
      const citeTrigger = textBefore.match(/\[@([A-Za-z0-9_-]*)$/);
      const figTrigger = textBefore.match(/\[\[(?:ref|embed):([A-Za-z0-9_-]*)$/);

      if (citeTrigger) {
        setAutocomplete({
          kind: 'citation',
          query: citeTrigger[1].toLowerCase(),
          triggerFrom: from - citeTrigger[0].length,
          triggerTo: from,
        });
      } else if (figTrigger) {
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
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) {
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

  // Sync chapter switching
  useEffect(() => {
    if (!editor) return;
    if (lastChapterIdRef.current !== chapter.id) {
      lastChapterIdRef.current = chapter.id;
      editor.commands.setContent(chapter.content, false);
      const { plainText } = extractTextWithPosMap(editor.state.doc);
      onChangeContent(editor.getHTML(), plainText);
      setAutocomplete(null);
    }
  }, [chapter.id, chapter.content, editor, onChangeContent]);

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

  // Expose imperative actions to parent
  useEffect(() => {
    if (!editor) {
      editorHandleRef.current = null;
      return;
    }

    editorHandleRef.current = {
      applyFix(diag: DiagnosticItem) {
        if (!diag.suggestion) return;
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
    // Replace from back to front so earlier positions remain valid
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

  if (!editor) return null;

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

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      {/* Formatting Toolbar (hidden in Zen Mode) */}
      {!zenMode && (
        <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-2 bg-[#F8F7F3]/95 backdrop-blur border-b border-stone-200/90">
          <div className="flex items-center gap-0.5 flex-wrap">
            <ToolBtn
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Tebal (Ctrl+B)"
            >
              <Bold className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Miring (Ctrl+I)"
            >
              <Italic className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="Garis Bawah (Ctrl+U)"
            >
              <UnderlineIcon className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('superscript')}
              onClick={() => editor.chain().focus().toggleSuperscript().run()}
              title="Pangkat Atas (Superscript)"
            >
              <Superscript className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('subscript')}
              onClick={() => editor.chain().focus().toggleSubscript().run()}
              title="Indeks Bawah (Subscript)"
            >
              <Subscript className="w-4 h-4" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1.5" />

            <ToolBtn
              active={editor.isActive('heading', { level: 2 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              title="Subbab (Heading 2)"
            >
              <Heading2 className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('heading', { level: 3 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              title="Sub-subbab (Heading 3)"
            >
              <Heading3 className="w-4 h-4" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1.5" />

            <ToolBtn
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Daftar Poin"
            >
              <List className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('orderedList')}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="Daftar Bernomor"
            >
              <ListOrdered className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive('blockquote')}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="Kutipan Blok"
            >
              <Quote className="w-4 h-4" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1.5" />

            <ToolBtn
              active={editor.isActive({ textAlign: 'justify' })}
              onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              title="Rata Kiri-Kanan (Justify)"
            >
              <AlignJustify className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive({ textAlign: 'left' })}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              title="Rata Kiri"
            >
              <AlignLeft className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={editor.isActive({ textAlign: 'center' })}
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              title="Rata Tengah"
            >
              <AlignCenter className="w-4 h-4" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1.5" />

            <ToolBtn
              onClick={() => editor.chain().focus().undo().run()}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              onClick={() => editor.chain().focus().redo().run()}
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </ToolBtn>

            <div className="w-px h-4 bg-stone-300 mx-1.5" />

            <ToolBtn
              active={showFindBar}
              onClick={() => {
                setShowFindBar((v) => !v);
                window.setTimeout(() => findInputRef.current?.focus(), 20);
              }}
              title="Cari & Ganti (Ctrl+F)"
            >
              <Search className="w-4 h-4" />
            </ToolBtn>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenFigurePicker}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200/80 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Gambar/Tabel
            </button>
            <button
              type="button"
              onClick={onOpenCitationPicker}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 transition-colors cursor-pointer"
            >
              <BookMarked className="w-3.5 h-3.5" />
              Sitasi
            </button>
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
              placeholder="Cari di bab ini..."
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

      {/* Inline Autocomplete Floating Bar for [@ and [[ref: */}
      {autocomplete && autocompleteItems.length > 0 && (
        <div className="no-print absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(92%,520px)] bg-white border border-stone-300 rounded-xl shadow-xl overflow-hidden">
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

      {/* Document Canvas */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
        <div
          className={`mx-auto bg-white rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.06),0_8px_24px_rgba(28,27,24,0.04)] border border-stone-200/80 px-8 sm:px-14 py-12 transition-all ${
            zenMode ? 'max-w-[740px] my-4' : 'max-w-[780px]'
          }`}
        >
          {/* Chapter Header Banner */}
          <div className="text-center mb-8 pb-6 border-b border-stone-100">
            <div className="text-xs font-semibold tracking-[0.18em] uppercase text-stone-400 mb-1">
              {chapter.kind === 'frontmatter'
                ? 'Bagian Awal'
                : chapter.kind === 'backmatter'
                  ? 'Bagian Akhir'
                  : 'Naskah Skripsi'}
            </div>
            <h1
              className="text-2xl font-bold text-stone-900 tracking-wide"
              style={{ fontFamily: "'Newsreader', 'Times New Roman', serif" }}
            >
              {chapter.title}
            </h1>
            {chapter.subtitle && (
              <div
                className="text-lg font-semibold text-stone-700 mt-0.5 tracking-wide"
                style={{ fontFamily: "'Newsreader', 'Times New Roman', serif" }}
              >
                {chapter.subtitle}
              </div>
            )}
          </div>

          {/* TipTap Paper */}
          <div className="thesis-paper">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>
  );
};
