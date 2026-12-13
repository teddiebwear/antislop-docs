import mammoth from 'mammoth';

export interface ImportedDocxResult {
  html: string;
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
 * Imports .docx (via Mammoth), .md, or .txt files into clean editor HTML.
 */
export async function importDocxFile(file: File): Promise<ImportedDocxResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = await file.text();
    return {
      html: markdownOrTextToHtml(text),
      fileName: file.name,
      warnings: [],
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return {
    html: result.value || '<p></p>',
    fileName: file.name,
    warnings: result.messages.map((m) => m.message),
  };
}
