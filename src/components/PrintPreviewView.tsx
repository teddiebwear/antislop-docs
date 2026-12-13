import React from 'react';
import { ThesisDocument } from '../types/thesis';
import { formatReferenceEntry, resolveCitationsInText } from '../utils/citations';
import { computeNumberedFigures, resolveFigureRefsInText } from '../utils/figures';

interface PrintPreviewViewProps {
  thesis: ThesisDocument;
}

export const PrintPreviewView: React.FC<PrintPreviewViewProps> = ({ thesis }) => {
  const { metadata, chapters, references, figures } = thesis;
  const numberedFigures = computeNumberedFigures(figures, chapters);

  const sortedRefs =
    metadata.citationStyle === 'APA'
      ? [...references].sort((a, b) => a.authors.localeCompare(b.authors))
      : references;

  return (
    <div className="hidden print-only print-thesis-body">
      {/* Cover Page */}
      <div className="text-center py-12 flex flex-col justify-between min-h-[22cm]">
        <div>
          <h1 className="uppercase font-bold text-base mb-8">{metadata.title}</h1>
          <div className="font-bold text-base my-10">SKRIPSI</div>
        </div>

        <div className="my-10">
          <div>Disusun oleh:</div>
          <div className="font-bold mt-2">{metadata.author}</div>
          <div>NIM. {metadata.nim}</div>
        </div>

        <div className="my-8 text-sm">
          <div>Pembimbing I: {metadata.advisor1}</div>
          <div>Pembimbing II: {metadata.advisor2}</div>
        </div>

        <div className="font-bold uppercase mt-12">
          <div>PROGRAM STUDI {metadata.programStudy}</div>
          <div>{metadata.faculty}</div>
          <div>{metadata.university}</div>
          <div className="mt-2">{metadata.year}</div>
        </div>
      </div>

      {/* Chapters */}
      {chapters.map((ch) => {
        const withCite = resolveCitationsInText(
          ch.content,
          references,
          metadata.citationStyle
        );
        const resolvedHtml = resolveFigureRefsInText(withCite, numberedFigures);
        const chFigs = numberedFigures.filter((f) => f.chapterId === ch.id);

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

            {chFigs.map((fig) => (
              <div key={fig.id} className="my-4 text-center">
                {fig.kind === 'table' && fig.tableHeaders && fig.tableRows ? (
                  <>
                    <div className="text-xs font-bold mb-1">
                      {fig.numberLabel}. {fig.caption}
                    </div>
                    <table className="w-full border-collapse border border-black text-xs">
                      <thead>
                        <tr>
                          {fig.tableHeaders.map((h, i) => (
                            <th key={i} className="border border-black px-2 py-1 bg-stone-100">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {fig.tableRows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-black px-2 py-1">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <>
                    {fig.imageDataUrl && (
                      <img
                        src={fig.imageDataUrl}
                        alt={fig.caption}
                        className="mx-auto max-h-72 object-contain mb-1"
                      />
                    )}
                    <div className="text-xs">
                      <strong>{fig.numberLabel}.</strong> {fig.caption}
                    </div>
                  </>
                )}
              </div>
            ))}
          </section>
        );
      })}

      {/* Bibliography */}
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
    </div>
  );
};
