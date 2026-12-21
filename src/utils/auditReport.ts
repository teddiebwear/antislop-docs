import type {
  CustomStyleRule,
  DiagnosticItem,
  DocumentDetectionResult,
  ThesisDocument,
} from '../types/thesis';
import { analyzeChapterText } from '../engine/analyzer';
import { extractCitedKeysFromHtml } from './citations';
import { htmlToPlainText } from './diff';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface DocumentAuditReportData {
  generatedAt: string;
  title: string;
  author: string;
  institution: string;
  detectedFormat: string;
  confidence: number;
  missingSections: string[];
  totalWords: number;
  avgNaturalness: number;
  avgAcademicScore: number;
  avgReadability: number;
  totalIssues: number;
  categoryCounts: Record<string, number>;
  chapterReports: Array<{
    title: string;
    words: number;
    naturalness: number;
    academic: number;
    readability: string;
    diagnostics: DiagnosticItem[];
  }>;
  pendingPatchesCount: number;
  commentsTotal: number;
  commentsResolved: number;
}

export function buildDocumentAuditReportData(
  doc: ThesisDocument,
  detection: DocumentDetectionResult,
  customDictionary: string[] = [],
  customRules: CustomStyleRule[] = [],
  overridePlainTextForSingleDoc?: string
): DocumentAuditReportData {
  const allCitedSet = new Set<string>();
  for (const ch of doc.chapters) {
    extractCitedKeysFromHtml(ch.content).forEach((k) => allCitedSet.add(k));
  }
  const allCitedKeys = Array.from(allCitedSet);

  const categoryCounts: Record<string, number> = {
    slop: 0,
    linter: 0,
    claim: 0,
    citation: 0,
    style: 0,
  };

  const chapterReports = doc.chapters.map((ch, idx) => {
    const plain =
      idx === 0 && doc.chapters.length === 1 && overridePlainTextForSingleDoc?.trim()
        ? overridePlainTextForSingleDoc
        : htmlToPlainText(ch.content);
    const res = analyzeChapterText({
      chapterId: ch.id,
      chapterTitle: `${ch.title} ${ch.subtitle ?? ''}`,
      documentType: doc.metadata.documentType,
      plainText: plain,
      references: doc.references,
      figures: doc.figures,
      allCitedKeysAcrossDoc: allCitedKeys,
      ignoredDiagnostics: doc.ignoredDiagnostics ?? [],
      customDictionary,
      customRules,
    });

    for (const d of res.diagnostics) {
      categoryCounts[d.category] = (categoryCounts[d.category] ?? 0) + 1;
    }

    return {
      title: ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title,
      words: res.metrics.wordCount,
      naturalness: res.metrics.naturalnessScore,
      academic: res.metrics.academicScore,
      readability: `${res.metrics.readabilityScore} (${res.metrics.readabilityLabel})`,
      readabilityNum: res.metrics.readabilityScore,
      diagnostics: res.diagnostics,
    };
  });

  const totalWords = chapterReports.reduce((acc, c) => acc + c.words, 0);
  const count = Math.max(1, chapterReports.length);
  const avgNaturalness = Math.round(
    chapterReports.reduce((acc, c) => acc + c.naturalness, 0) / count
  );
  const avgAcademicScore = Math.round(
    chapterReports.reduce((acc, c) => acc + c.academic, 0) / count
  );
  const avgReadability = Math.round(
    chapterReports.reduce((acc, c) => acc + c.readabilityNum, 0) / count
  );
  const totalIssues = chapterReports.reduce((acc, c) => acc + c.diagnostics.length, 0);

  const comments = doc.comments ?? [];
  const commentsResolved = comments.filter((c) => c.resolved).length;

  return {
    generatedAt: new Date().toLocaleString('id-ID'),
    title: doc.metadata.title || 'Dokumen Tanpa Judul',
    author: doc.metadata.author || 'Anonim',
    institution: doc.metadata.university || '-',
    detectedFormat: detection.label,
    confidence: detection.confidence,
    missingSections: detection.missingExpectedSections,
    totalWords,
    avgNaturalness,
    avgAcademicScore,
    avgReadability,
    totalIssues,
    categoryCounts,
    chapterReports: chapterReports.map(({ readabilityNum: _r, ...rest }) => rest),
    pendingPatchesCount: (doc.pendingPatches ?? []).length,
    commentsTotal: comments.length,
    commentsResolved,
  };
}

export function renderAuditReportHtml(report: DocumentAuditReportData): string {
  const catLabel: Record<string, string> = {
    slop: 'AI-Slop',
    linter: 'EYD / KBBI / Gaya Instansi',
    claim: 'Klaim Tanpa Sitasi',
    citation: 'Sitasi & Rujukan',
    style: 'Gaya & Konsistensi',
  };

  const chapterSectionsHtml = report.chapterReports
    .map((ch) => {
      const rows =
        ch.diagnostics.length === 0
          ? `<tr><td colspan="4" style="text-align:center;color:#059669;padding:14px;">Bersih — tidak ditemukan isu pada bagian ini.</td></tr>`
          : ch.diagnostics
              .map(
                (d) => `<tr>
              <td style="font-weight:600;white-space:nowrap;">${escapeHtml(catLabel[d.category] ?? d.category)}</td>
              <td><strong>${escapeHtml(d.title)}</strong><div style="color:#475569;font-size:12px;margin-top:2px;">${escapeHtml(d.message)}</div></td>
              <td style="font-family:monospace;background:#f8fafc;">“${escapeHtml(d.matchedText)}”</td>
              <td style="color:#0b57d0;font-weight:600;">${d.suggestion ? escapeHtml(d.suggestion) : '—'}</td>
            </tr>`
              )
              .join('');

      return `<section class="section-card">
        <div class="sec-header">
          <h3>${escapeHtml(ch.title)}</h3>
          <span class="sec-meta">${ch.words.toLocaleString('id-ID')} kata · Kealamian ${ch.naturalness}/100 · Kualitas ${ch.academic}/100 · Keterbacaan ${escapeHtml(ch.readability)}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:15%">Kategori</th>
              <th style="width:43%">Temuan & Penjelasan</th>
              <th style="width:22%">Teks Terdeteksi</th>
              <th style="width:20%">Saran Perbaikan</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </section>`;
    })
    .join('\n');

  const missingHtml =
    report.missingSections.length > 0
      ? `<div class="warn-box"><strong>Kelengkapan Struktur (${report.missingSections.length} bagian belum terdeteksi):</strong> ${report.missingSections.map(escapeHtml).join(', ')}</div>`
      : `<div class="ok-box"><strong>Kelengkapan Struktur:</strong> Seluruh bagian utama untuk format <em>${escapeHtml(report.detectedFormat)}</em> telah terdeteksi.</div>`;

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Audit Dokumen — ${escapeHtml(report.title)}</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; background: #f3f6fb; color: #1e293b; margin: 0; padding: 32px 16px; }
    .container { max-width: 980px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 32px; box-shadow: 0 4px 20px rgba(15,23,42,0.06); border: 1px solid #e2e8f0; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 22px; gap: 16px; }
    .badge { display: inline-block; background: #d3e3fd; color: #041e49; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    h1 { font-size: 20px; margin: 8px 0 4px; color: #0f172a; }
    .meta { font-size: 13px; color: #64748b; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .metric { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #f8fafc; }
    .metric .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 700; }
    .metric .val { font-size: 26px; font-weight: 800; color: #0b57d0; margin-top: 4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .chip { font-size: 12px; padding: 5px 12px; border-radius: 999px; background: #f1f5f9; border: 1px solid #cbd5e1; font-weight: 600; }
    .warn-box { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 12px 16px; border-radius: 10px; font-size: 13px; margin-bottom: 22px; }
    .ok-box { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 12px 16px; border-radius: 10px; font-size: 13px; margin-bottom: 22px; }
    .section-card { margin-top: 24px; }
    .sec-header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .sec-header h3 { margin: 0; font-size: 15px; color: #0f172a; }
    .sec-meta { font-size: 12px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 9px 11px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 12px; color: #334155; }
    .print-btn { background: #0b57d0; color: #fff; border: none; padding: 8px 16px; border-radius: 999px; font-weight: 600; font-size: 12px; cursor: pointer; }
    @media print {
      body { background: #fff; padding: 0; }
      .container { box-shadow: none; border: none; padding: 0; max-width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <span class="badge">AntiSlop Docs · Laporan Audit Kualitas Dokumen</span>
        <h1>${escapeHtml(report.title)}</h1>
        <div class="meta">Penulis: <strong>${escapeHtml(report.author)}</strong> · Instansi: <strong>${escapeHtml(report.institution)}</strong> · Dicetak: ${escapeHtml(report.generatedAt)}</div>
        <div class="meta" style="margin-top:4px;">Format Terdeteksi: <strong>${escapeHtml(report.detectedFormat)}</strong> (${report.confidence}% keyakinan)</div>
      </div>
      <button class="print-btn no-print" onclick="window.print()">Cetak / Simpan PDF</button>
    </div>

    <div class="grid">
      <div class="metric"><div class="lbl">Skor Kealamian</div><div class="val">${report.avgNaturalness}/100</div></div>
      <div class="metric"><div class="lbl">Skor Kualitas</div><div class="val">${report.avgAcademicScore}/100</div></div>
      <div class="metric"><div class="lbl">Total Kata</div><div class="val">${report.totalWords.toLocaleString('id-ID')}</div></div>
      <div class="metric"><div class="lbl">Total Temuan</div><div class="val">${report.totalIssues}</div></div>
    </div>

    <div class="chips">
      <span class="chip">AI-Slop: ${report.categoryCounts.slop ?? 0}</span>
      <span class="chip">EYD / KBBI: ${report.categoryCounts.linter ?? 0}</span>
      <span class="chip">Klaim: ${report.categoryCounts.claim ?? 0}</span>
      <span class="chip">Sitasi: ${report.categoryCounts.citation ?? 0}</span>
      <span class="chip">Gaya & Konsistensi: ${report.categoryCounts.style ?? 0}</span>
      ${report.commentsTotal > 0 ? `<span class="chip">Checklist Revisi: ${report.commentsResolved}/${report.commentsTotal} selesai</span>` : ''}
      ${report.pendingPatchesCount > 0 ? `<span class="chip">Antrean Patch DOCX: ${report.pendingPatchesCount}</span>` : ''}
    </div>

    ${missingHtml}

    ${chapterSectionsHtml}
  </div>
</body>
</html>`;
}

export function downloadAuditReportHtml(report: DocumentAuditReportData): void {
  const html = renderAuditReportHtml(report);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const safeName = report.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `laporan-audit-${safeName || 'dokumen'}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
