import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  NumberFormat,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { saveAs } from 'file-saver';
import { Chapter, ThesisDocument } from '../types/thesis';
import {
  buildCitationOrder,
  formatReferenceEntry,
  orderReferencesForStyle,
  resolveCitationsInText,
} from './citations';
import {
  computeNumberedFigures,
  NumberedFigure,
  resolveFigureRefsInText,
} from './figures';

function cmToTwip(cm: number): number {
  return convertMillimetersToTwip(cm * 10);
}

function base64ToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Reads natural pixel dimensions of a data URL image so DOCX export preserves aspect ratio.
 */
async function getFittedImageDimensions(
  dataUrl: string,
  maxWidth = 440,
  maxHeight = 300
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || maxWidth;
      const natH = img.naturalHeight || maxHeight;
      const ratio = Math.min(maxWidth / natW, maxHeight / natH, 1);
      resolve({
        width: Math.max(80, Math.round(natW * ratio)),
        height: Math.max(60, Math.round(natH * ratio)),
      });
    };
    img.onerror = () => resolve({ width: 420, height: 260 });
    img.src = dataUrl;
  });
}

function resolveAlignmentFromElement(
  node: Element,
  fallback: (typeof AlignmentType)[keyof typeof AlignmentType]
): (typeof AlignmentType)[keyof typeof AlignmentType] {
  const style = (node as HTMLElement).style?.textAlign?.toLowerCase();
  if (style === 'left') return AlignmentType.LEFT;
  if (style === 'center') return AlignmentType.CENTER;
  if (style === 'right') return AlignmentType.RIGHT;
  if (style === 'justify') return AlignmentType.JUSTIFIED;
  return fallback;
}

async function buildSingleFigureBlocks(
  fig: NumberedFigure,
  font: string,
  sizeHalfPt: number
): Promise<Array<Paragraph | Table>> {
  const blocks: Array<Paragraph | Table> = [];

  if (fig.kind === 'table') {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({ text: `${fig.numberLabel}. `, font, size: 22, bold: true }),
          new TextRun({ text: fig.caption, font, size: 22 }),
        ],
      })
    );

    const headers = fig.tableHeaders ?? ['Kolom 1', 'Kolom 2'];
    const rows = fig.tableRows ?? [['Data 1', 'Data 2']];

    const tableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (h) =>
            new TableCell({
              shading: { fill: 'F3F4F6' },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: h, font, size: 20, bold: true })],
                }),
              ],
            })
        ),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            children: r.map(
              (cell) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: cell, font, size: 20 })],
                    }),
                  ],
                })
            ),
          })
      ),
    ];

    blocks.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
          left: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' },
          right: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'DDDDDD' },
          insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'DDDDDD' },
        },
      }),
      new Paragraph({ spacing: { after: 160 } })
    );
  } else {
    const imgBytes = fig.imageDataUrl ? base64ToUint8Array(fig.imageDataUrl) : null;
    if (imgBytes && fig.imageDataUrl) {
      const isPng = fig.imageDataUrl.startsWith('data:image/png');
      const dims = await getFittedImageDimensions(fig.imageDataUrl);
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200, after: 80 },
          children: [
            new ImageRun({
              data: imgBytes,
              transformation: dims,
              type: isPng ? 'png' : 'jpg',
            }),
          ],
        })
      );
    } else {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({
              text: `[ Tempat Gambar: ${fig.numberLabel} ]`,
              font,
              size: sizeHalfPt,
              italics: true,
              color: '666666',
            }),
          ],
        })
      );
    }

    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({ text: `${fig.numberLabel}. `, font, size: 22, bold: true }),
          new TextRun({ text: fig.caption, font, size: 22 }),
        ],
      })
    );
  }

  return blocks;
}

async function htmlToDocxBlocks(
  html: string,
  doc: ThesisDocument,
  numberedFigures: NumberedFigure[],
  citedOrder: string[],
  embeddedFigureIds: Set<string>
): Promise<Array<Paragraph | Table>> {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const blocks: Array<Paragraph | Table> = [];
  const figMap = new Map(numberedFigures.map((f) => [f.id, f]));

  const font = doc.metadata.fontFamily;
  const sizeHalfPt = doc.metadata.fontSizePt * 2;
  const lineTwip = Math.round(doc.metadata.lineSpacing * 240);

  const extractRuns = (
    el: Node,
    bold = false,
    italics = false,
    underline = false,
    superScript = false,
    subScript = false,
    strike = false,
    highlight = false
  ): TextRun[] => {
    const runs: TextRun[] = [];
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const rawText = child.textContent ?? '';
        const withCitations = resolveCitationsInText(
          rawText,
          doc.references,
          doc.metadata.citationStyle,
          citedOrder
        );
        const resolved = resolveFigureRefsInText(withCitations, numberedFigures);
        if (resolved) {
          runs.push(
            new TextRun({
              text: resolved,
              font,
              size: sizeHalfPt,
              bold,
              italics,
              underline: underline ? {} : undefined,
              superScript: superScript || undefined,
              subScript: subScript || undefined,
              strike: strike || undefined,
              highlight: highlight ? 'yellow' : undefined,
            })
          );
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = (child as HTMLElement).tagName.toLowerCase();
        if (tag === 'br') {
          runs.push(new TextRun({ break: 1 }));
          return;
        }
        runs.push(
          ...extractRuns(
            child,
            bold || tag === 'strong' || tag === 'b',
            italics || tag === 'em' || tag === 'i',
            underline || tag === 'u',
            superScript || tag === 'sup',
            subScript || tag === 'sub',
            strike || tag === 's' || tag === 'del',
            highlight || tag === 'mark'
          )
        );
      }
    });
    return runs;
  };

  for (const node of Array.from(parsed.body.children)) {
    const tag = node.tagName.toLowerCase();
    const rawText = (node.textContent ?? '').trim();

    // Support inline [[embed:fig-id]] block placement!
    const embedMatch = rawText.match(/^\[\[embed:([A-Za-z0-9_-]+)\]\]$/);
    if (embedMatch && figMap.has(embedMatch[1])) {
      const fig = figMap.get(embedMatch[1])!;
      embeddedFigureIds.add(fig.id);
      blocks.push(...(await buildSingleFigureBlocks(fig, font, sizeHalfPt)));
      continue;
    }

    if (tag === 'table') {
      const htmlRows = Array.from(node.querySelectorAll('tr'));
      if (htmlRows.length > 0) {
        const docxRows = htmlRows.map((tr) => {
          const cells = Array.from(tr.children).filter(
            (c) => c.tagName.toLowerCase() === 'td' || c.tagName.toLowerCase() === 'th'
          );
          const isHeaderRow = cells.some((c) => c.tagName.toLowerCase() === 'th');
          return new TableRow({
            tableHeader: isHeaderRow,
            children: cells.map(
              (cell) =>
                new TableCell({
                  shading: cell.tagName.toLowerCase() === 'th' ? { fill: 'F3F4F6' } : undefined,
                  children: [
                    new Paragraph({
                      spacing: { after: 40 },
                      children: extractRuns(
                        cell,
                        cell.tagName.toLowerCase() === 'th',
                        false,
                        false
                      ),
                    }),
                  ],
                })
            ),
          });
        });

        blocks.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: docxRows,
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
              left: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' },
              right: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'DDDDDD' },
              insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'DDDDDD' },
            },
          }),
          new Paragraph({ spacing: { after: 120 } })
        );
      }
      continue;
    }

    if (tag === 'hr') {
      blocks.push(
        new Paragraph({
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: '888888' },
          },
          spacing: { before: 120, after: 120 },
        })
      );
      continue;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const level =
        tag === 'h1'
          ? HeadingLevel.HEADING_1
          : tag === 'h2'
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3;
      blocks.push(
        new Paragraph({
          heading: level,
          alignment: resolveAlignmentFromElement(node, AlignmentType.LEFT),
          spacing: { before: 240, after: 120, line: lineTwip },
          children: extractRuns(node, true, false, false),
        })
      );
    } else if (tag === 'p') {
      const runs = extractRuns(node);
      if (runs.length > 0) {
        const align = resolveAlignmentFromElement(node, AlignmentType.JUSTIFIED);
        blocks.push(
          new Paragraph({
            alignment: align,
            indent:
              align === AlignmentType.CENTER ? undefined : { firstLine: cmToTwip(1.25) },
            spacing: { after: 120, line: lineTwip },
            children: runs,
          })
        );
      }
    } else if (tag === 'blockquote') {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { left: cmToTwip(1.25), right: cmToTwip(1.0) },
          spacing: { before: 120, after: 120, line: 240 },
          children: extractRuns(node, false, true, false),
        })
      );
    } else if (tag === 'ol' || tag === 'ul') {
      let itemIdx = 0;
      Array.from(node.children).forEach((li) => {
        itemIdx++;
        const prefix = tag === 'ol' ? `${itemIdx}. ` : '• ';
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: cmToTwip(1.0), hanging: cmToTwip(0.5) },
            spacing: { after: 80, line: lineTwip },
            children: [
              new TextRun({ text: prefix, font, size: sizeHalfPt }),
              ...extractRuns(li),
            ],
          })
        );
      });
    }
  }

  return blocks;
}

export async function exportThesisToDocx(thesis: ThesisDocument): Promise<void> {
  const { metadata, chapters, references, figures } = thesis;
  const font = metadata.fontFamily;
  const sizeHalfPt = metadata.fontSizePt * 2;
  const lineTwip = Math.round(metadata.lineSpacing * 240);

  const citedOrder = buildCitationOrder(chapters);
  const numberedFigures = computeNumberedFigures(figures, chapters);
  const onlyFigures = numberedFigures.filter((f) => f.kind === 'figure');
  const onlyTables = numberedFigures.filter((f) => f.kind === 'table');
  const embeddedFigureIds = new Set<string>();

  const pageConfig = {
    size: {
      width: convertMillimetersToTwip(210), // A4
      height: convertMillimetersToTwip(297),
    },
    margin: {
      top: cmToTwip(metadata.marginsCm.top),
      left: cmToTwip(metadata.marginsCm.left),
      bottom: cmToTwip(metadata.marginsCm.bottom),
      right: cmToTwip(metadata.marginsCm.right),
    },
  };

  // === SECTION 1: COVER PAGE (No page number) ===
  const coverChildren: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 300 },
      children: [
        new TextRun({ text: metadata.title.toUpperCase(), font, size: 28, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 200 },
      children: [
        new TextRun({
          text: (metadata.documentLabel || 'DOKUMEN').toUpperCase(),
          font,
          size: 28,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 100 },
      children: [new TextRun({ text: 'Disusun oleh:', font, size: sizeHalfPt })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [new TextRun({ text: metadata.author, font, size: sizeHalfPt, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
      children: [new TextRun({ text: `NIM. ${metadata.nim}`, font, size: sizeHalfPt })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 80 },
      children: [
        new TextRun({ text: `Pembimbing I: ${metadata.advisor1}`, font, size: sizeHalfPt }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 900 },
      children: [
        new TextRun({ text: `Pembimbing II: ${metadata.advisor2}`, font, size: sizeHalfPt }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: `PROGRAM STUDI ${metadata.programStudy.toUpperCase()}`,
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({ text: metadata.faculty.toUpperCase(), font, size: sizeHalfPt, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: metadata.university.toUpperCase(),
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: metadata.year, font, size: sizeHalfPt, bold: true })],
    }),
  ];

  // === SECTION 2: FRONTMATTER (Roman Numerals: i, ii, iii) ===
  const frontChapters = chapters.filter((c) => c.kind === 'frontmatter');
  const mainChapters = chapters.filter((c) => c.kind !== 'frontmatter');
  const frontChildren: Array<Paragraph | Table | TableOfContents> = [];

  const renderChapterHeader = (ch: Chapter, addBreak: boolean): Paragraph[] => {
    const out: Paragraph[] = [];
    if (addBreak) out.push(new Paragraph({ children: [new PageBreak()] }));
    const headingText = ch.subtitle
      ? `${ch.title.toUpperCase()} ${ch.subtitle.toUpperCase()}`
      : ch.title.toUpperCase();
    out.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 280 },
        children: [new TextRun({ text: headingText, font, size: 28, bold: true })],
      })
    );
    return out;
  };

  for (let idx = 0; idx < frontChapters.length; idx++) {
    const ch = frontChapters[idx];
    frontChildren.push(...renderChapterHeader(ch, idx > 0));
    frontChildren.push(
      ...(await htmlToDocxBlocks(
        ch.content,
        thesis,
        numberedFigures,
        citedOrder,
        embeddedFigureIds
      ))
    );
  }

  // Auto-generated Word TableOfContents (only if includeToc is enabled)
  if (metadata.includeToc) {
    frontChildren.push(
      ...(frontChildren.length > 0 ? [new Paragraph({ children: [new PageBreak()] })] : []),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [new TextRun({ text: 'DAFTAR ISI', font, size: 28, bold: true })],
      }),
      new TableOfContents('Daftar Isi', {
        hyperlink: true,
        headingStyleRange: '1-3',
      }),
      new Paragraph({
        spacing: { before: 120, after: 120 },
        children: [
          new TextRun({
            text: '(Klik kanan → Update Field di Microsoft Word / LibreOffice untuk memperbarui nomor halaman otomatis)',
            font,
            size: 18,
            italics: true,
            color: '666666',
          }),
        ],
      })
    );
  }

  // Auto-generated DAFTAR GAMBAR
  if (onlyFigures.length > 0) {
    frontChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [new TextRun({ text: 'DAFTAR GAMBAR', font, size: 28, bold: true })],
      }),
      ...onlyFigures.map(
        (f) =>
          new Paragraph({
            spacing: { after: 80, line: lineTwip },
            children: [
              new TextRun({ text: `${f.numberLabel}. `, font, size: sizeHalfPt, bold: true }),
              new TextRun({ text: f.caption, font, size: sizeHalfPt }),
            ],
          })
      )
    );
  }

  // Auto-generated DAFTAR TABEL
  if (onlyTables.length > 0) {
    frontChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [new TextRun({ text: 'DAFTAR TABEL', font, size: 28, bold: true })],
      }),
      ...onlyTables.map(
        (t) =>
          new Paragraph({
            spacing: { after: 80, line: lineTwip },
            children: [
              new TextRun({ text: `${t.numberLabel}. `, font, size: sizeHalfPt, bold: true }),
              new TextRun({ text: t.caption, font, size: sizeHalfPt }),
            ],
          })
      )
    );
  }

  // === SECTION 3: MAIN CHAPTERS + BIBLIOGRAPHY (Arabic Numerals: 1, 2, 3) ===
  const bodyChildren: Array<Paragraph | Table> = [];
  for (let idx = 0; idx < mainChapters.length; idx++) {
    const ch = mainChapters[idx];
    bodyChildren.push(...renderChapterHeader(ch, idx > 0));
    bodyChildren.push(
      ...(await htmlToDocxBlocks(
        ch.content,
        thesis,
        numberedFigures,
        citedOrder,
        embeddedFigureIds
      ))
    );
    // Append any figures/tables assigned to this chapter that were not inline-embedded via [[embed:id]]
    const remainingFigures = numberedFigures.filter(
      (f) => f.chapterId === ch.id && !embeddedFigureIds.has(f.id)
    );
    for (const fig of remainingFigures) {
      bodyChildren.push(...(await buildSingleFigureBlocks(fig, font, sizeHalfPt)));
    }
  }

  // DAFTAR PUSTAKA (only if includeBibliography is enabled and references exist)
  if (metadata.includeBibliography && references.length > 0) {
    bodyChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 280 },
        children: [new TextRun({ text: 'DAFTAR PUSTAKA', font, size: 28, bold: true })],
      })
    );

    const sortedRefs = orderReferencesForStyle(references, metadata.citationStyle, citedOrder);

    sortedRefs.forEach((ref, idx) => {
      const formatted = formatReferenceEntry(ref, metadata.citationStyle, idx);
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { left: cmToTwip(1.25), hanging: cmToTwip(1.25) },
          spacing: { after: 120, line: lineTwip },
          children: [new TextRun({ text: formatted, font, size: sizeHalfPt })],
        })
      );
    });
  }

  const makePageFooter = () =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              children: [PageNumber.CURRENT],
              font,
              size: 22,
            }),
          ],
        }),
      ],
    });

  const sections = [];
  if (metadata.includeCover) {
    sections.push({
      properties: { page: pageConfig },
      children: coverChildren,
    });
  }
  if (frontChildren.length > 0) {
    sections.push({
      properties: {
        page: {
          ...pageConfig,
          pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN },
        },
      },
      footers: { default: makePageFooter() },
      children: frontChildren,
    });
  }
  sections.push({
    properties: {
      page: {
        ...pageConfig,
        pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
      },
    },
    footers: { default: makePageFooter() },
    children: bodyChildren,
  });

  const docxDoc = new Document({
    features: {
      updateFields: true,
    },
    sections,
  });

  const blob = await Packer.toBlob(docxDoc);
  const safeName = (metadata.title || metadata.author || 'dokumen')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  saveAs(blob, `${metadata.documentType || 'dokumen'}-${safeName || 'antislop'}.docx`);
}
