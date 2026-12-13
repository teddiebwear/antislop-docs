import type { Chapter, FigureItem } from '../types/thesis';

export interface NumberedFigure extends FigureItem {
  numberLabel: string; // e.g. "Gambar 3.1" or "Tabel 4.1"
  chapterNumber: number;
  indexInChapter: number;
}

function getChapterNumber(chapters: Chapter[], chapterId: string): number {
  let num = 0;
  for (const ch of chapters) {
    if (ch.kind === 'chapter') {
      num++;
      if (ch.id === chapterId) return num;
    }
  }
  return 0;
}

export function computeNumberedFigures(
  figures: FigureItem[],
  chapters: Chapter[]
): NumberedFigure[] {
  const figCounterByChapter: Record<string, number> = {};
  const tabCounterByChapter: Record<string, number> = {};

  return figures.map((fig) => {
    const chNum = getChapterNumber(chapters, fig.chapterId);
    const prefix = fig.kind === 'figure' ? 'Gambar' : 'Tabel';

    let idx = 1;
    if (fig.kind === 'figure') {
      idx = (figCounterByChapter[fig.chapterId] ?? 0) + 1;
      figCounterByChapter[fig.chapterId] = idx;
    } else {
      idx = (tabCounterByChapter[fig.chapterId] ?? 0) + 1;
      tabCounterByChapter[fig.chapterId] = idx;
    }

    const numberLabel = chNum > 0 ? `${prefix} ${chNum}.${idx}` : `${prefix} ${idx}`;
    return {
      ...fig,
      numberLabel,
      chapterNumber: chNum,
      indexInChapter: idx,
    };
  });
}

export function resolveFigureRefsInText(
  text: string,
  numberedFigures: NumberedFigure[]
): string {
  const map = new Map(numberedFigures.map((f) => [f.id, f.numberLabel]));
  return text.replace(/\[\[ref:([A-Za-z0-9_-]+)\]\]/g, (_m, id: string) => {
    return map.get(id) ?? `[Rujukan ${id}?]`;
  });
}
