import { extractText, getDocumentProxy } from 'unpdf';

export interface ExtractedPdfPage {
  page_number: number;
  text: string;
}

export interface BoundedPageOffset {
  page_number: number;
  start_offset: number;
  end_offset: number;
  truncated: boolean;
}

export async function extractPdfPages(data: Uint8Array): Promise<{
  pageCount: number;
  pages: string[];
}> {
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pages = Array.isArray(text) ? text : [String(text ?? '')];
  return { pageCount: totalPages, pages };
}

export function computeBoundedPageOffsets(
  pages: ExtractedPdfPage[],
  joined: string,
  returnedLength: number
): BoundedPageOffset[] {
  const trimStart = joined.length - joined.trimStart().length;
  const trimEnd = joined.trimEnd().length;
  let position = 0;
  const bounds: BoundedPageOffset[] = [];

  for (const page of pages) {
    const rawEnd = position + page.text.length;
    const start = Math.max(0, Math.min(position, trimEnd) - trimStart);
    const end = Math.max(0, Math.min(rawEnd, trimEnd) - trimStart);
    bounds.push({
      page_number: page.page_number,
      start_offset: Math.min(start, returnedLength),
      end_offset: Math.min(end, returnedLength),
      truncated: end > returnedLength && end > start,
    });
    position = rawEnd + 2;
  }

  return bounds;
}

export interface PdfSearchMatch {
  page_number: number;
  text: string;
  match_start: number;
  match_end: number;
  passage_start: number;
  truncated: boolean;
}

export function searchPdfPages(
  pages: string[],
  query: string,
  limit = 10,
  contextChars = 200,
  maxTotalChars = 200_000
): {
  hasText: boolean;
  totalMatches: number;
  matches: PdfSearchMatch[];
  truncated: boolean;
} {
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'gi');

  const matches: PdfSearchMatch[] = [];
  let total = 0;
  let hasText = false;
  let budget = maxTotalChars;

  pages.forEach((rawText, idx) => {
    const pageNumber = idx + 1;
    const text = rawText ?? '';
    if (text.trim().length > 0) hasText = true;
    regex.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      total += 1;
      if (matches.length >= limit || budget <= 0) continue;

      const matchStart = match.index;
      const matchEnd = matchStart + match[0].length;
      const matchLength = matchEnd - matchStart;
      if (budget < matchLength) continue;

      const desiredLeft = Math.max(0, matchStart - contextChars);
      const desiredRight = Math.min(text.length, matchEnd + contextChars);

      const spare = budget - matchLength;
      let before = Math.min(matchStart - desiredLeft, Math.floor(spare / 2));
      const after = Math.min(desiredRight - matchEnd, spare - before);
      before = Math.min(matchStart - desiredLeft, spare - after);

      const left = matchStart - before;
      const right = matchEnd + after;
      const returned = text.slice(left, right);

      matches.push({
        page_number: pageNumber,
        text: returned,
        match_start: matchStart,
        match_end: matchEnd,
        passage_start: left,
        truncated: left > desiredLeft || right < desiredRight,
      });
      budget -= returned.length;
    }
  });

  return {
    hasText,
    totalMatches: total,
    matches,
    truncated: total > matches.length || matches.some((m) => m.truncated),
  };
}
