import React from 'react';
import { ThesisDocument } from '../types/thesis';
import {
  buildCitationOrder,
  formatReferenceEntry,
  orderReferencesForStyle,
  resolveCitationsInText,
} from '../utils/citations';
import {
  computeNumberedFigures,
  NumberedFigure,
  resolveFigureRefsInText,
} from '../utils/figures';

interface PrintPreviewViewProps {
  thesis: ThesisDocument;
}

function renderFigureBlockHtml(fig: NumberedFigure): string {
  if (fig.kind === 'table' && fig.tableHeaders && fig.tableRows) {
    const ths = fig.tableHeaders
      .map(
        (h) =>
          `<th style="border:1px solid #000;padding:4px 6px;background:#f5f5f4;font-weight:bold;">${h}</th>`
      )
      .join('');
    const trs = fig.tableRows
      .map(
        (r) =>
          `<tr>${r
            .map((c) => `<td style="border:1px solid #000;padding:4px 6px;">${c}</td>`)
            .join('')}</tr>`
      )
      .join('');
    return `<div style="margin:14pt 0;text-align:center;">
      <div style="font-size:11pt;font-weight:bold;margin-bottom:4pt;">${fig.numberLabel}. ${fig.caption}</div>
      <table style="width:100%;border-collapse:collapse;font-size:10pt;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>
    </div>`;
  }

  const imgHtml = fig.imageDataUrl
    ? `<img src="${fig.imageDataUrl}" alt="${fig.caption}" style="max-width:100%;max-height:11cm;object-fit:contain;margin:0 auto 4pt;" />`
    : `<div style="font-style:italic;color:#666;margin:8pt 0;">[ Tempat Gambar: ${fig.numberLabel} ]</div>`;

  return `<div style="margin:14pt 0;text-align:center;">
    ${imgHtml}
    <div style="font-size:11pt;"><strong>${fig.numberLabel}.</strong> ${fig.caption}</div>
  </div>`;
}

export const PrintPreviewView: React.FC<PrintPreviewViewProps> = ({ thesis }) => {
  const { metadata, chapters, references, figures } = thesis;
  const numberedFigures = computeNumberedFigures(figures, chapters);
  const onlyFigures = numberedFigures.filter((f) => f.kind === 'figure');
  const onlyTables = numberedFigures.filter((f) => f.kind === 'table');

  const citedOrder = buildCitationOrder(chapters);
  const sortedRefs = orderReferencesForStyle(references, metadata.citationStyle, citedOrder);

  // Sync print margins, font, size, and line spacing with Format tab settings
  const dynamicPrintCss = `
    @media print {
      @page {
        size: A4;
        margin: ${metadata.marginsCm.top}cm ${metadata.marginsCm.right}cm ${metadata.marginsCm.bottom}cm ${metadata.marginsCm.left}cm;
      }
      .print-thesis-body {
        font-family: '${metadata.fontFamily}', 'Times New Roman', serif !important;
        font-size: ${metadata.fontSizePt}pt !important;
        line-height: ${metadata.lineSpacing} !important;
      }
    }
  `;

  return (
    <div className="hidden print-only print-thesis-body">
      <style>{dynamicPrintCss}</style>

      {/* Cover Page (Optional) */}
      {metadata.includeCover && (
        <div className="text-center py-12 flex flex-col justify-between min-h-[22cm]">
          <div>
            <h1 className="uppercase font-bold text-base mb-8">{metadata.title}</h1>
            {metadata.documentLabel && (
              <div className="font-bold text-base my-10 uppercase">
                {metadata.documentLabel}
              </div>
            )}
          </div>

          <div className="my-10">
            <div>Disusun oleh:</div>
            <div className="font-bold mt-2">{metadata.author}</div>
            {metadata.nim && <div>NIM. {metadata.nim}</div>}
          </div>

          {(metadata.advisor1 || metadata.advisor2) && (
            <div className="my-8 text-sm">
              {metadata.advisor1 && <div>Pembimbing I: {metadata.advisor1}</div>}
              {metadata.advisor2 && <div>Pembimbing II: {metadata.advisor2}</div>}
            </div>
          )}

          <div className="font-bold uppercase mt-12">
            {metadata.programStudy && <div>PROGRAM STUDI {metadata.programStudy}</div>}
            {metadata.faculty && <div>{metadata.faculty}</div>}
            {metadata.university && <div>{metadata.university}</div>}
            <div className="mt-2">{metadata.year}</div>
          </div>
        </div>
      )}

      {/* Daftar Isi (Optional) */}
      {metadata.includeToc && (
        <section className={metadata.includeCover ? 'print-chapter-break' : ''}>
          <h1>DAFTAR ISI</h1>
          <div className="space-y-1.5">
            {chapters.map((ch) => (
              <div key={ch.id} className="font-semibold">
                {ch.title}
                {ch.subtitle ? ` — ${ch.subtitle}` : ''}
              </div>
            ))}
            {metadata.includeBibliography && references.length > 0 && (
              <div className="font-semibold">DAFTAR PUSTAKA</div>
            )}
          </div>
        </section>
      )}

      {/* Daftar Gambar */}
      {onlyFigures.length > 0 && (
        <section className="print-chapter-break">
          <h1>DAFTAR GAMBAR</h1>
          <div className="space-y-1">
            {onlyFigures.map((f) => (
              <div key={f.id}>
                <strong>{f.numberLabel}.</strong> {f.caption}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Daftar Tabel */}
      {onlyTables.length > 0 && (
        <section className="print-chapter-break">
          <h1>DAFTAR TABEL</h1>
          <div className="space-y-1">
            {onlyTables.map((t) => (
              <div key={t.id}>
                <strong>{t.numberLabel}.</strong> {t.caption}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chapters */}
      {chapters.map((ch) => {
        const embeddedIds = new Set<string>();
        const figMap = new Map(numberedFigures.map((f) => [f.id, f]));

        const withCite = resolveCitationsInText(
          ch.content,
          references,
          metadata.citationStyle,
          citedOrder
        );
        const withRefs = resolveFigureRefsInText(withCite, numberedFigures);
        const resolvedHtml = withRefs.replace(
          /<p[^>]*>\s*\[\[embed:([A-Za-z0-9_-]+)\]\]\s*<\/p>/gi,
          (_m, id: string) => {
            const fig = figMap.get(id);
            if (!fig) return '';
            embeddedIds.add(id);
            return renderFigureBlockHtml(fig);
          }
        );

        const remainingFigs = numberedFigures.filter(
          (f) => f.chapterId === ch.id && !embeddedIds.has(f.id)
        );

        return (
          <section key={ch.id} className="print-chapter-break">
            <h1 className="uppercase">
              {ch.title}
              {ch.subtitle ? (
                <>
                  <br />
                  {ch.subtitle}
                </>
              ) : null}
            </h1>
            <div dangerouslySetInnerHTML={{ __html: resolvedHtml }} />

            {remainingFigs.map((fig) => (
              <div
                key={fig.id}
                dangerouslySetInnerHTML={{ __html: renderFigureBlockHtml(fig) }}
              />
            ))}
          </section>
        );
      })}

      {/* Bibliography (Optional) */}
      {metadata.includeBibliography && sortedRefs.length > 0 && (
        <section className="print-chapter-break">
          <h1>DAFTAR PUSTAKA</h1>
          <div className="space-y-2">
            {sortedRefs.map((ref, idx) => (
              <p
                key={ref.id}
                style={{
                  textIndent: '-1.25cm',
                  paddingLeft: '1.25cm',
                  textAlign: 'justify',
                }}
              >
                {formatReferenceEntry(ref, metadata.citationStyle, idx)}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
