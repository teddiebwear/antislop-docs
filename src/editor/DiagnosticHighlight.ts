import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { DiagnosticItem } from '../types/thesis';

export const diagnosticPluginKey = new PluginKey<DiagnosticPluginState>('diagnosticHighlight');

export interface DiagnosticPluginState {
  diagnostics: DiagnosticItem[];
  activeId: string | null;
  enabledCategories: Record<string, boolean>;
}

/**
 * Extracts plain text from a ProseMirror doc along with a position map
 * from plainText character index -> ProseMirror document position.
 * This guarantees 100% alignment between Web Worker offsets and ProseMirror decorations.
 */
export function extractTextWithPosMap(doc: ProseMirrorNode): {
  plainText: string;
  posMap: number[];
} {
  let plainText = '';
  const posMap: number[] = [];
  let isFirstBlock = true;

  doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      for (let i = 0; i < node.text.length; i++) {
        plainText += node.text[i];
        posMap.push(pos + i);
      }
      return false;
    }

    if (node.isBlock && node.type.name !== 'doc') {
      if (!isFirstBlock && plainText.length > 0 && !plainText.endsWith('\n')) {
        plainText += '\n';
        posMap.push(pos);
      }
      isFirstBlock = false;
    }
    return true;
  });

  return { plainText, posMap };
}

export function buildDecorations(
  doc: ProseMirrorNode,
  diagnostics: DiagnosticItem[],
  activeId: string | null,
  enabledCategories: Record<string, boolean>
): DecorationSet {
  if (!diagnostics.length) return DecorationSet.empty;

  const { posMap } = extractTextWithPosMap(doc);
  const decorations: Decoration[] = [];

  for (const diag of diagnostics) {
    if (enabledCategories[diag.category] === false) continue;
    if (diag.start < 0 || diag.end <= diag.start) continue;
    if (diag.start >= posMap.length) continue;

    const from = posMap[diag.start];
    const endIdx = Math.min(diag.end - 1, posMap.length - 1);
    const to = posMap[endIdx] + 1;

    if (from === undefined || to === undefined || from >= to || to > doc.content.size) {
      continue;
    }

    const classes = [`diag-${diag.category}`];
    if (activeId === diag.id) {
      classes.push('diag-active');
    }

    decorations.push(
      Decoration.inline(from, to, {
        class: classes.join(' '),
        'data-diag-id': diag.id,
        title: `${diag.title}: ${diag.message}`,
      })
    );
  }

  return DecorationSet.create(doc, decorations);
}

export interface DiagnosticHighlightOptions {
  onSelectDiagnostic?: (id: string) => void;
}

export const DiagnosticHighlight = Extension.create<DiagnosticHighlightOptions>({
  name: 'diagnosticHighlight',

  addOptions() {
    return {
      onSelectDiagnostic: undefined,
    };
  },

  addProseMirrorPlugins() {
    const onSelect = this.options.onSelectDiagnostic;

    return [
      new Plugin<DiagnosticPluginState>({
        key: diagnosticPluginKey,
        state: {
          init(): DiagnosticPluginState {
            return {
              diagnostics: [],
              activeId: null,
              enabledCategories: {
                slop: true,
                claim: true,
                linter: true,
                citation: true,
                style: true,
              },
            };
          },
          apply(tr, prev): DiagnosticPluginState {
            const meta = tr.getMeta(diagnosticPluginKey) as
              | Partial<DiagnosticPluginState>
              | undefined;
            if (meta) {
              return {
                diagnostics: meta.diagnostics ?? prev.diagnostics,
                activeId: meta.activeId !== undefined ? meta.activeId : prev.activeId,
                enabledCategories: meta.enabledCategories ?? prev.enabledCategories,
              };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            const pluginState = diagnosticPluginKey.getState(state);
            if (!pluginState) return DecorationSet.empty;
            return buildDecorations(
              state.doc,
              pluginState.diagnostics,
              pluginState.activeId,
              pluginState.enabledCategories
            );
          },
          handleClick(_view, _pos, event) {
            const target = event.target as HTMLElement | null;
            const diagEl = target?.closest?.('[data-diag-id]') as HTMLElement | null;
            if (diagEl && onSelect) {
              const id = diagEl.getAttribute('data-diag-id');
              if (id) {
                onSelect(id);
                return false;
              }
            }
            return false;
          },
        },
      }),
    ];
  },
});
