import JSZip from 'jszip';
import type { PendingDocxPatch } from '../types/thesis';

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function escapeXmlEntities(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function listEditableXmlParts(zip: JSZip): string[] {
  const parts: string[] = [];
  if (zip.file('word/document.xml')) parts.push('word/document.xml');
  if (zip.file('word/footnotes.xml')) parts.push('word/footnotes.xml');
  if (zip.file('word/endnotes.xml')) parts.push('word/endnotes.xml');

  const extra = Object.keys(zip.files)
    .filter((name) => /^word\/(header|footer)\d+\.xml$/i.test(name))
    .sort();
  parts.push(...extra);
  return parts;
}

function extractParagraphsFromXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;

  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pBody = pMatch[1];
    let pText = '';
    let tMatch: RegExpExecArray | null;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(pBody)) !== null) {
      pText += decodeXmlEntities(tMatch[1]);
    }
    if (pText.trim()) {
      paragraphs.push(pText);
    }
  }
  return paragraphs;
}

/**
 * Extracts plain text from word/document.xml (+ footnotes, headers, footers) without altering the .docx.
 */
export async function extractPlainTextFromDocxBase64(base64: string): Promise<string> {
  const zip = await JSZip.loadAsync(base64ToArrayBuffer(base64));
  const parts = listEditableXmlParts(zip);
  const allParagraphs: string[] = [];

  for (const part of parts) {
    const file = zip.file(part);
    if (!file) continue;
    const xml = await file.async('string');
    allParagraphs.push(...extractParagraphsFromXml(xml));
  }
  return allParagraphs.join('\n');
}

interface ParagraphMatchState {
  seenCount: number;
  replacedCount: number;
}

function patchParagraphXml(
  pXml: string,
  matchedText: string,
  replacement: string,
  targetOccurrence: number | undefined,
  state: ParagraphMatchState
): string {
  const replaceAll = targetOccurrence === -1;
  const wantedIndex = targetOccurrence ?? 0;

  if (!replaceAll && state.replacedCount > 0) {
    return pXml;
  }

  let currentXml = pXml;
  let searchFrom = 0;

  // Iterate occurrences within this paragraph (supporting multi-run splits & multiple hits in 1 paragraph)
  while (true) {
    const tRe = /(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g;
    const tMatches: Array<{
      start: number;
      end: number;
      openTag: string;
      text: string;
      textStart: number;
      textEnd: number;
    }> = [];
    let m: RegExpExecArray | null;
    let combined = '';

    while ((m = tRe.exec(currentXml)) !== null) {
      const decoded = decodeXmlEntities(m[2]);
      tMatches.push({
        start: m.index,
        end: m.index + m[0].length,
        openTag: m[1],
        text: decoded,
        textStart: combined.length,
        textEnd: combined.length + decoded.length,
      });
      combined += decoded;
    }

    const hitIdx = combined.indexOf(matchedText, searchFrom);
    if (hitIdx === -1) break;

    const currentOccIdx = state.seenCount;
    state.seenCount++;

    if (!replaceAll && currentOccIdx !== wantedIndex) {
      searchFrom = hitIdx + matchedText.length;
      continue;
    }

    const hitEnd = hitIdx + matchedText.length;
    let rebuilt = currentXml;
    let insertedReplacement = false;

    for (let i = tMatches.length - 1; i >= 0; i--) {
      const run = tMatches[i];
      if (run.textEnd <= hitIdx || run.textStart >= hitEnd) continue;

      const keepLeft = run.text.slice(0, Math.max(0, hitIdx - run.textStart));
      const keepRight = run.text.slice(Math.max(0, hitEnd - run.textStart));
      const isFirstOverlapping = i === 0 || tMatches[i - 1].textEnd <= hitIdx;

      let newRunText = keepLeft + keepRight;
      if (isFirstOverlapping && !insertedReplacement) {
        newRunText = keepLeft + replacement + keepRight;
        insertedReplacement = true;
      }

      const safeOpenTag = run.openTag.includes('xml:space')
        ? run.openTag
        : run.openTag.replace('<w:t', '<w:t xml:space="preserve"');
      const replacementXml = `${safeOpenTag}${escapeXmlEntities(newRunText)}</w:t>`;
      rebuilt = rebuilt.slice(0, run.start) + replacementXml + rebuilt.slice(run.end);
    }

    currentXml = rebuilt;
    state.replacedCount++;

    if (!replaceAll) break;
    searchFrom = hitIdx + replacement.length;
  }

  return currentXml;
}

/**
 * Applies text patches across word/document.xml, footnotes, endnotes, headers, and footers
 * of the ORIGINAL .docx binary, preserving 100% of original layout, images, margins, and styles.
 * Supports multi-occurrence patching via `patch.occurrenceIndex` (-1 = all occurrences).
 */
export async function applyPatchesToOriginalDocx(
  originalBase64: string,
  patches: PendingDocxPatch[]
): Promise<{ patchedBase64: string; blob: Blob; appliedCount: number }> {
  const zip = await JSZip.loadAsync(base64ToArrayBuffer(originalBase64));
  const parts = listEditableXmlParts(zip);
  if (parts.length === 0) {
    throw new Error('word/document.xml tidak ditemukan di dalam file .docx');
  }

  const xmlByPart = new Map<string, string>();
  for (const part of parts) {
    const file = zip.file(part);
    if (file) {
      xmlByPart.set(part, await file.async('string'));
    }
  }

  let appliedCount = 0;

  for (const patch of patches) {
    if (!patch.matchedText) continue;
    const state: ParagraphMatchState = { seenCount: 0, replacedCount: 0 };

    for (const part of parts) {
      const xml = xmlByPart.get(part);
      if (!xml) continue;
      if (patch.occurrenceIndex !== -1 && state.replacedCount > 0) break;

      const updatedXml = xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (pXml) =>
        patchParagraphXml(
          pXml,
          patch.matchedText,
          patch.suggestion,
          patch.occurrenceIndex,
          state
        )
      );
      xmlByPart.set(part, updatedXml);
    }

    appliedCount += state.replacedCount;
  }

  for (const [part, xml] of xmlByPart.entries()) {
    zip.file(part, xml);
  }

  const outArrayBuffer = await zip.generateAsync({ type: 'arraybuffer' });
  const blob = new Blob([outArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  return {
    patchedBase64: arrayBufferToBase64(outArrayBuffer),
    blob,
    appliedCount,
  };
}
