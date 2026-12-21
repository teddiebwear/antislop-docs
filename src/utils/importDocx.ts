import mammoth from 'mammoth';
import { arrayBufferToBase64, extractPlainTextFromDocxBase64 } from './docxPatcher';

export interface ImportedDocxResult {
  html: string;
  plainText?: string;
  originalDocxBase64?: string;
  fileName: string;
  warnings: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markdownOrTextToHtml(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    if (/^###\s+/.test(trimmed)) {
      closeLists();
      htmlParts.push(`<h3>${escapeHtml(trimmed.replace(/^###\s+/, ''))}</h3>`);
    } else if (/^##\s+/.test(trimmed)) {
      closeLists();
      htmlParts.push(`<h2>${escapeHtml(trimmed.replace(/^##\s+/, ''))}</h2>`);
    } else if (/^#\s+/.test(trimmed)) {
      closeLists();
      htmlParts.push(`<h1>${escapeHtml(trimmed.replace(/^#\s+/, ''))}</h1>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${escapeHtml(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${escapeHtml(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeLists();
      const formatted = escapeHtml(trimmed)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');
      htmlParts.push(`<p>${formatted}</p>`);
    }
  }

  closeLists();
  return htmlParts.join('') || '<p></p>';
}

/**
 * Imports .docx (via Mammoth), .pdf (via local MCP PDF extractor), .md, or .txt files into clean editor HTML.
 */
export async function importDocxFile(file: File): Promise<ImportedDocxResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = await file.text();
    return {
      html: markdownOrTextToHtml(text),
      plainText: text,
      fileName: file.name,
      warnings: [],
    };
  }

  if (lower.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    let extracted: { pageCount?: number; fullText?: string } | null = null;

    // 1. Primary: pure client-side offline extraction via unpdf (works inside .exe & offline browser)
    try {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer.slice(0)));
      const { totalPages, text } = await extractText(pdf, { mergePages: false });
      const pages = Array.isArray(text) ? text : [String(text ?? '')];
      const fullText = pages.map((p) => p.trim()).filter(Boolean).join('\n\n');
      if (fullText) {
        extracted = { pageCount: totalPages, fullText };
      }
    } catch {
      // Fallback to local MCP bridge below
    }

    // 2. Fallback: local MCP HTTP bridge if running
    if (!extracted?.fullText?.trim()) {
      const base64 = arrayBufferToBase64(arrayBuffer);
      for (const url of ['/api/mcp/pdf/extract', 'http://127.0.0.1:43115/api/mcp/pdf/extract']) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64, fileName: file.name }),
          });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (!ct.includes('application/json')) continue;
          extracted = (await res.json()) as { pageCount?: number; fullText?: string };
          break;
        } catch {
          // try next
        }
      }
    }

    if (!extracted || !extracted.fullText?.trim()) {
      throw new Error(
        'Gagal mengekstrak teks PDF. Pastikan PDF berbasis teks (bukan hasil scan gambar tanpa OCR).'
      );
    }
    const paragraphs = extracted.fullText
      .split(/\n{2,}|\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const html = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('') || '<p></p>';
    return {
      html,
      plainText: extracted.fullText,
      fileName: file.name,
      warnings: [`Diekstrak langsung secara lokal dari ${extracted.pageCount ?? 1} halaman PDF.`],
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const originalDocxBase64 = arrayBufferToBase64(arrayBuffer);
  const [result, plainText] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer }),
    extractPlainTextFromDocxBase64(originalDocxBase64),
  ]);
  return {
    html: result.value || '<p></p>',
    plainText,
    originalDocxBase64,
    fileName: file.name,
    warnings: result.messages.map((m) => m.message),
  };
}
