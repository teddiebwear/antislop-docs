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

/**
 * Extracts plain text directly from word/document.xml inside a .docx without altering it.
 */
export async function extractPlainTextFromDocxBase64(base64: string): Promise<string> {
  const zip = await JSZip.loadAsync(base64ToArrayBuffer(base64));
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) return '';
  const xml = await docXmlFile.async('string');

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
  return paragraphs.join('\n');
}

/**
 * Applies text patches directly inside word/document.xml of the ORIGINAL .docx binary,
 * preserving 100% of original images, logos, margins, styles, headers, footers, and tables.
 */
export async function applyPatchesToOriginalDocx(
  originalBase64: string,
  patches: PendingDocxPatch[]
): Promise<{ patchedBase64: string; blob: Blob; appliedCount: number }> {
  const zip = await JSZip.loadAsync(base64ToArrayBuffer(originalBase64));
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('word/document.xml tidak ditemukan di dalam file .docx');
  }

  let xml = await docXmlFile.async('string');
  let appliedCount = 0;

  for (const patch of patches) {
    if (!patch.matchedText) continue;
    const escapedTarget = escapeXmlEntities(patch.matchedText);
    const escapedReplacement = escapeXmlEntities(patch.suggestion);

    // 1. Fast path: matchedText sits inside a single <w:t> node
    const singleNodeRe = new RegExp(
      `(<w:t\\b[^>]*>[^<]*?)${escapedTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^<]*?<\\/w:t>)`
    );
    if (singleNodeRe.test(xml)) {
      xml = xml.replace(singleNodeRe, `$1${escapedReplacement}$2`);
      appliedCount++;
      continue;
    }

    // 2. Multi-run path: matchedText is split across consecutive <w:t> runs in a paragraph
    const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
    let patchedThisItem = false;
    xml = xml.replace(pRegex, (pXml) => {
      if (patchedThisItem) return pXml;

      const tNodes: Array<{ full: string; openTag: string; text: string; index: number }> = [];
      const tRe = /(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g;
      let m: RegExpExecArray | null;
      let combined = '';
      while ((m = tRe.exec(pXml)) !== null) {
        const decoded = decodeXmlEntities(m[2]);
        tNodes.push({
          full: m[0],
          openTag: m[1],
          text: decoded,
          index: combined.length,
        });
        combined += decoded;
      }

      const hitIdx = combined.indexOf(patch.matchedText);
      if (hitIdx === -1) return pXml;

      const hitEnd = hitIdx + patch.matchedText.length;
      let rebuilt = pXml;
      // Walk runs in reverse order to preserve string offsets inside pXml
      const tMatches: Array<{ start: number; end: number; openTag: string; text: string; textStart: number; textEnd: number }> = [];
      tRe.lastIndex = 0;
      let cursor = 0;
      while ((m = tRe.exec(pXml)) !== null) {
        const decoded = decodeXmlEntities(m[2]);
        tMatches.push({
          start: m.index,
          end: m.index + m[0].length,
          openTag: m[1],
          text: decoded,
          textStart: cursor,
          textEnd: cursor + decoded.length,
        });
        cursor += decoded.length;
      }

      let insertedReplacement = false;
      for (let i = tMatches.length - 1; i >= 0; i--) {
        const run = tMatches[i];
        if (run.textEnd <= hitIdx || run.textStart >= hitEnd) continue;

        const keepLeft = run.text.slice(0, Math.max(0, hitIdx - run.textStart));
        const keepRight = run.text.slice(Math.max(0, hitEnd - run.textStart));
        const isFirstOverlapping =
          i === 0 || tMatches[i - 1].textEnd <= hitIdx;

        let newRunText = keepLeft + keepRight;
        if (isFirstOverlapping && !insertedReplacement) {
          newRunText = keepLeft + patch.suggestion + keepRight;
          insertedReplacement = true;
        }

        const safeOpenTag = run.openTag.includes('xml:space')
          ? run.openTag
          : run.openTag.replace('<w:t', '<w:t xml:space="preserve"');
        const replacementXml = `${safeOpenTag}${escapeXmlEntities(newRunText)}</w:t>`;
        rebuilt = rebuilt.slice(0, run.start) + replacementXml + rebuilt.slice(run.end);
      }

      patchedThisItem = true;
      appliedCount++;
      return rebuilt;
    });
  }

  zip.file('word/document.xml', xml);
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
