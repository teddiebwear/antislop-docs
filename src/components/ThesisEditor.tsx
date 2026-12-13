import React, { useEffect, useRef } from 'react';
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
  Image as ImageIcon,
} from 'lucide-react';
import { Chapter, DiagnosticItem, ReferenceItem } from '../types/thesis';
import {
  DiagnosticHighlight,
  diagnosticPluginKey,
  extractTextWithPosMap,
} from '../editor/DiagnosticHighlight';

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
  onChangeContent: (html: string, plainText: string) => void;
  onSelectDiagnostic: (id: string) => void;
  onOpenCitationPicker: () => void;
  onOpenFigurePicker: () => void;
  editorHandleRef: React.MutableRefObject<EditorHandle | null>;
}

export const ThesisEditor: React.FC<ThesisEditorProps> = ({
  chapter,
  diagnostics,
  activeDiagnosticId,
  enabledCategories,
  zenMode,
  onChangeContent,
  onSelectDiagnostic,
  onOpenCitationPicker,
  onOpenFigurePicker,
  editorHandleRef,
}) => {
  const lastChapterIdRef = useRef<string>(chapter.id);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder:
          'Mulai menulis argumen akademik Anda di sini… Gunakan [@KunciRef] untuk sitasi dan [[ref:id]] untuk rujukan gambar/tabel.',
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
    },
  });

  // Sync chapter switching
  useEffect(() => {
    if (!editor) return;
    if (lastChapterIdRef.current !== chapter.id) {
      lastChapterIdRef.current = chapter.id;
      editor.commands.setContent(chapter.content, false);
      const { plainText } = extractTextWithPosMap(editor.state.doc);
      onChangeContent(editor.getHTML(), plainText);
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
    <div className="flex flex-col h-full min-h-0">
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
              {chapter.kind === 'frontmatter' ? 'Bagian Awal' : 'Naskah Skripsi'}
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
