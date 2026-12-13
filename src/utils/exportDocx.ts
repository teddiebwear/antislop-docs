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
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { saveAs } from 'file-saver';
import { Chapter, ThesisDocument } from '../types/thesis';
import { formatReferenceEntry, resolveCitationsInText } from './citations';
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

function extractSubheadings(html: string): string[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  return Array.from(parsed.querySelectorAll('h2')).map((h) => (h.textContent ?? '').trim()).filter(Boolean);
}

function htmlToDocxParagraphs(
  html: string,
  doc: ThesisDocument,
  numberedFigures: NumberedFigure[]
): Paragraph[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const paragraphs: Paragraph[] = [];

  const font = doc.metadata.fontFamily;
  const sizeHalfPt = doc.metadata.fontSizePt * 2;
  const lineTwip = Math.round(doc.metadata.lineSpacing * 240);

  const extractRuns = (
    el: Node,
    bold = false,
    italics = false,
    underline = false
  ): TextRun[] => {
    const runs: TextRun[] = [];
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const rawText = child.textContent ?? '';
        const withCitations = resolveCitationsInText(
          rawText,
          doc.references,
          doc.metadata.citationStyle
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
            })
          );
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = (child as HTMLElement).tagName.toLowerCase();
        runs.push(
          ...extractRuns(
            child,
            bold || tag === 'strong' || tag === 'b',
            italics || tag === 'em' || tag === 'i',
            underline || tag === 'u'
          )
        );
      }
    });
    return runs;
  };

  const walkBlock = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const level =
        tag === 'h1'
          ? HeadingLevel.HEADING_1
          : tag === 'h2'
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3;
      paragraphs.push(
        new Paragraph({
          heading: level,
          spacing: { before: 240, after: 120, line: lineTwip },
          children: extractRuns(node, true, false, false),
        })
      );
    } else if (tag === 'p') {
      const runs = extractRuns(node);
      if (runs.length > 0) {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { firstLine: cmToTwip(1.25) },
            spacing: { after: 120, line: lineTwip },
            children: runs,
          })
        );
      }
    } else if (tag === 'blockquote') {
      paragraphs.push(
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
        paragraphs.push(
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
  };

  Array.from(parsed.body.children).forEach(walkBlock);
  return paragraphs;
}

function buildFigureBlocks(
  chapterFigures: NumberedFigure[],
  font: string,
  sizeHalfPt: number
): Array<Paragraph | Table> {
  const blocks: Array<Paragraph | Table> = [];

  for (const fig of chapterFigures) {
    if (fig.kind === 'table') {
      // Caption above table (Indonesian thesis convention)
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
      // Figure: image (if uploaded) + caption below
      const imgBytes = fig.imageDataUrl ? base64ToUint8Array(fig.imageDataUrl) : null;
      if (imgBytes) {
        const isPng = fig.imageDataUrl?.startsWith('data:image/png');
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 80 },
            children: [
              new ImageRun({
                data: imgBytes,
                transformation: { width: 420, height: 260 },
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
  }

  return blocks;
}

export async function exportThesisToDocx(thesis: ThesisDocument): Promise<void> {
  const { metadata, chapters, references, figures } = thesis;
  const font = metadata.fontFamily;
  const sizeHalfPt = metadata.fontSizePt * 2;
  const lineTwip = Math.round(metadata.lineSpacing * 240);

  const numberedFigures = computeNumberedFigures(figures, chapters);
  const onlyFigures = numberedFigures.filter((f) => f.kind === 'figure');
  const onlyTables = numberedFigures.filter((f) => f.kind === 'table');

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
      children: [new TextRun({ text: 'SKRIPSI', font, size: 28, bold: true })],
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
      children: [new TextRun({ text: `Pembimbing I: ${metadata.advisor1}`, font, size: sizeHalfPt })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 900 },
      children: [new TextRun({ text: `Pembimbing II: ${metadata.advisor2}`, font, size: sizeHalfPt })],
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
      children: [new TextRun({ text: metadata.faculty.toUpperCase(), font, size: sizeHalfPt, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [new TextRun({ text: metadata.university.toUpperCase(), font, size: sizeHalfPt, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: metadata.year, font, size: sizeHalfPt, bold: true })],
    }),
  ];

  // === SECTION 2: FRONTMATTER (Roman Numerals: i, ii, iii) ===
  const frontChapters = chapters.filter((c) => c.kind === 'frontmatter');
  const mainChapters = chapters.filter((c) => c.kind !== 'frontmatter');
  const frontChildren: Paragraph[] = [];

  const renderChapterHeader = (ch: Chapter, addBreak: boolean): Paragraph[] => {
    const out: Paragraph[] = [];
    if (addBreak) out.push(new Paragraph({ children: [new PageBreak()] }));
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: ch.subtitle ? 60 : 280 },
        children: [new TextRun({ text: ch.title.toUpperCase(), font, size: 28, bold: true })],
      })
    );
    if (ch.subtitle) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 280 },
          children: [new TextRun({ text: ch.subtitle.toUpperCase(), font, size: 28, bold: true })],
        })
      );
    }
    return out;
  };

  frontChapters.forEach((ch, idx) => {
    frontChildren.push(...renderChapterHeader(ch, idx > 0));
    frontChildren.push(...htmlToDocxParagraphs(ch.content, thesis, numberedFigures));
  });

  // Auto-generated DAFTAR ISI
  frontChildren.push(
    ...(frontChildren.length > 0 ? [new Paragraph({ children: [new PageBreak()] })] : []),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [new TextRun({ text: 'DAFTAR ISI', font, size: 28, bold: true })],
    })
  );

  for (const ch of chapters) {
    frontChildren.push(
      new Paragraph({
        spacing: { after: 80, line: lineTwip },
        children: [
          new TextRun({
            text: ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title,
            font,
            size: sizeHalfPt,
            bold: true,
          }),
        ],
      })
    );
    const subs = extractSubheadings(ch.content);
    for (const sub of subs) {
      frontChildren.push(
        new Paragraph({
          indent: { left: cmToTwip(0.8) },
          spacing: { after: 40, line: lineTwip },
          children: [new TextRun({ text: sub, font, size: sizeHalfPt })],
        })
      );
    }
  }
  frontChildren.push(
    new Paragraph({
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'DAFTAR PUSTAKA', font, size: sizeHalfPt, bold: true })],
    })
  );

  // Auto-generated DAFTAR GAMBAR
  if (onlyFigures.length > 0) {
    frontChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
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
  mainChapters.forEach((ch, idx) => {
    bodyChildren.push(...renderChapterHeader(ch, idx > 0));
    bodyChildren.push(...htmlToDocxParagraphs(ch.content, thesis, numberedFigures));
    const chFigures = numberedFigures.filter((f) => f.chapterId === ch.id);
    if (chFigures.length > 0) {
      bodyChildren.push(...buildFigureBlocks(chFigures, font, sizeHalfPt));
    }
  });

  // DAFTAR PUSTAKA
  bodyChildren.push(
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [new TextRun({ text: 'DAFTAR PUSTAKA', font, size: 28, bold: true })],
    })
  );

  const sortedRefs =
    metadata.citationStyle === 'APA'
      ? [...references].sort((a, b) => a.authors.localeCompare(b.authors))
      : references;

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

  const docxDoc = new Document({
    sections: [
      {
        properties: { page: pageConfig },
        children: coverChildren,
      },
      {
        properties: {
          page: {
            ...pageConfig,
            pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN },
          },
        },
        footers: { default: makePageFooter() },
        children: frontChildren,
      },
      {
        properties: {
          page: {
            ...pageConfig,
            pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
          },
        },
        footers: { default: makePageFooter() },
        children: bodyChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(docxDoc);
  const safeName = metadata.author
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  saveAs(blob, `skripsi-${safeName || 'antislop'}.docx`);
}
