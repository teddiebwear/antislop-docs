import type { Chapter, ThesisDocument, UiLanguage } from '../types/thesis';
import {
  buildCitationOrder,
  formatReferenceEntry,
  orderReferencesForStyle,
} from './citations';
import { computeNumberedFigures } from './figures';

export type ThesisElementId =
  | 'lembar_pengesahan'
  | 'abstrak'
  | 'kata_pengantar'
  | 'daftar_isi'
  | 'daftar_gambar'
  | 'daftar_tabel'
  | 'bab_1'
  | 'bab_2'
  | 'bab_3'
  | 'bab_4'
  | 'bab_5'
  | 'daftar_pustaka'
  | 'lampiran';

export type ThesisElementStatus = 'ok' | 'outdated' | 'missing';

export interface ThesisElementAuditItem {
  id: ThesisElementId;
  group: 'frontmatter' | 'body' | 'backmatter';
  title: string;
  description: string;
  status: ThesisElementStatus;
  detail: string;
  actionLabel: string;
  chapterId?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function toRomanLower(num: number): string {
  const pairs: Array<[number, string]> = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of pairs) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function findChapterByPattern(chapters: Chapter[], regex: RegExp): Chapter | undefined {
  return chapters.find((ch) => regex.test(`${ch.title} ${ch.subtitle ?? ''}`));
}

/**
 * Extracts subheadings (h2, h3) from chapter HTML for Table of Contents generation.
 */
export function extractHeadingsFromHtml(html: string): Array<{ level: number; text: string }> {
  const results: Array<{ level: number; text: string }> = [];
  const re = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const text = stripTags(m[2]);
    if (text) results.push({ level: Number(m[1]), text });
  }
  return results;
}

/**
 * Extracts inline figure/table captions from HTML text (e.g., "Gambar 1.1 ...", "Figure 2.1 ...").
 */
function extractInlineMediaCaptions(chapters: Chapter[], kind: 'figure' | 'table'): string[] {
  const re =
    kind === 'figure'
      ? /\b((?:Gambar|Figure|Fig\.)\s+\d+(?:\.\d+)?[^\n<]{0,90})/gi
      : /\b((?:Tabel|Table)\s+\d+(?:\.\d+)?[^\n<]{0,90})/gi;
  const found = new Set<string>();
  for (const ch of chapters) {
    if (/daftar\s+(gambar|tabel|isi|pustaka)|list\s+of/i.test(ch.title)) continue;
    const plain = stripTags(ch.content);
    let m: RegExpExecArray | null;
    while ((m = re.exec(plain)) !== null) {
      const clean = m[1].trim().replace(/[.;,]+$/, '');
      if (clean.length >= 8) found.add(clean);
    }
  }
  return Array.from(found);
}

export function buildDaftarIsiHtml(doc: ThesisDocument): string {
  const rows: string[] = [];
  let frontPage = 1;
  let bodyPage = 1;

  for (const ch of doc.chapters) {
    if (/daftar\s+isi|table\s+of\s+contents/i.test(ch.title)) continue;
    const label = ch.subtitle ? `${ch.title} — ${ch.subtitle}` : ch.title;
    if (ch.kind === 'frontmatter') {
      rows.push(
        `<p><strong>${escapeHtml(label)}</strong> .................................................... ${toRomanLower(frontPage)}</p>`
      );
      frontPage++;
    } else {
      rows.push(
        `<p><strong>${escapeHtml(label)}</strong> .................................................... ${bodyPage}</p>`
      );
      const headings = extractHeadingsFromHtml(ch.content);
      for (const h of headings) {
        const indent = h.level === 3 ? '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;' : '&nbsp;&nbsp;&nbsp;';
        rows.push(`<p>${indent}${escapeHtml(h.text)} ........................................ ${bodyPage}</p>`);
      }
      const words = stripTags(ch.content).split(/\s+/).filter(Boolean).length;
      bodyPage += Math.max(1, Math.ceil(words / 350));
    }
  }

  return [
    '<h2>DAFTAR ISI</h2>',
    ...(rows.length > 0
      ? rows
      : ['<p><em>Belum ada bab atau subbab yang terdeteksi. Tambahkan bab lalu perbarui Daftar Isi.</em></p>']),
  ].join('\n');
}

export function buildDaftarGambarHtml(doc: ThesisDocument): string {
  const numbered = computeNumberedFigures(doc.figures, doc.chapters).filter(
    (f) => f.kind === 'figure'
  );
  const inline = extractInlineMediaCaptions(doc.chapters, 'figure');
  const items: string[] = numbered.map(
    (f) => `<p><strong>${escapeHtml(f.numberLabel)}</strong> ${escapeHtml(f.caption)}</p>`
  );
  for (const cap of inline) {
    if (!numbered.some((f) => cap.toLowerCase().includes(f.numberLabel.toLowerCase()))) {
      items.push(`<p>${escapeHtml(cap)}</p>`);
    }
  }
  return [
    '<h2>DAFTAR GAMBAR</h2>',
    ...(items.length > 0
      ? items
      : ['<p><em>Belum ada gambar terdaftar. Tambahkan gambar di tab Media lalu klik Perbarui Daftar Gambar.</em></p>']),
  ].join('\n');
}

export function buildDaftarTabelHtml(doc: ThesisDocument): string {
  const numbered = computeNumberedFigures(doc.figures, doc.chapters).filter(
    (f) => f.kind === 'table'
  );
  const inline = extractInlineMediaCaptions(doc.chapters, 'table');
  const items: string[] = numbered.map(
    (t) => `<p><strong>${escapeHtml(t.numberLabel)}</strong> ${escapeHtml(t.caption)}</p>`
  );
  for (const cap of inline) {
    if (!numbered.some((t) => cap.toLowerCase().includes(t.numberLabel.toLowerCase()))) {
      items.push(`<p>${escapeHtml(cap)}</p>`);
    }
  }
  return [
    '<h2>DAFTAR TABEL</h2>',
    ...(items.length > 0
      ? items
      : ['<p><em>Belum ada tabel terdaftar. Tambahkan tabel di tab Media lalu klik Perbarui Daftar Tabel.</em></p>']),
  ].join('\n');
}

export function buildDaftarPustakaHtml(doc: ThesisDocument): string {
  const citationOrder = buildCitationOrder(doc.chapters);
  const ordered = orderReferencesForStyle(
    doc.references,
    doc.metadata.citationStyle,
    citationOrder
  );
  const lines = ordered.map((ref, idx) => {
    const entry = formatReferenceEntry(ref, doc.metadata.citationStyle, idx + 1);
    return `<p>${escapeHtml(entry)}</p>`;
  });

  return [
    `<h2>DAFTAR PUSTAKA (${escapeHtml(doc.metadata.citationStyle)})</h2>`,
    ...(lines.length > 0
      ? lines
      : [
          '<p><em>Belum ada referensi terdaftar. Tambahkan referensi melalui tab Sitasi (DOI / Google Scholar / Mendeley / Zotero / BibTeX), lalu klik Perbarui Daftar Pustaka.</em></p>',
        ]),
  ].join('\n');
}

/**
 * Audits all standard thesis/academic elements and returns actionable status items.
 */
export function auditThesisElements(
  doc: ThesisDocument,
  uiLang: UiLanguage = 'id'
): ThesisElementAuditItem[] {
  const en = uiLang === 'en';
  const chs = doc.chapters;
  const numberedFigs = computeNumberedFigures(doc.figures, chs);
  const figCount =
    numberedFigs.filter((f) => f.kind === 'figure').length +
    extractInlineMediaCaptions(chs, 'figure').length;
  const tabCount =
    numberedFigs.filter((f) => f.kind === 'table').length +
    extractInlineMediaCaptions(chs, 'table').length;

  const items: ThesisElementAuditItem[] = [];

  // 1. Lembar Pengesahan
  const pengesahan = findChapterByPattern(chs, /pengesahan|persetujuan|approval/i);
  items.push({
    id: 'lembar_pengesahan',
    group: 'frontmatter',
    title: en ? 'Approval Sheet (Lembar Pengesahan)' : 'Lembar Pengesahan',
    description: en
      ? 'Formal approval page for advisor and examiner signatures.'
      : 'Halaman persetujuan dan tanda tangan pembimbing serta penguji.',
    status: pengesahan ? 'ok' : 'missing',
    detail: pengesahan
      ? en
        ? `Present in "${pengesahan.title}"`
        : `Sudah ada di "${pengesahan.title}"`
      : en
        ? 'Not found in document structure.'
        : 'Belum ada di struktur dokumen.',
    actionLabel: pengesahan ? (en ? 'Refresh' : 'Perbarui') : en ? 'Add Sheet' : 'Buat Lembar',
    chapterId: pengesahan?.id,
  });

  // 2. Abstrak
  const abstrak = findChapterByPattern(chs, /abstrak|abstract/i);
  const hasKeywords = abstrak ? /kata kunci|keywords/i.test(stripTags(abstrak.content)) : false;
  items.push({
    id: 'abstrak',
    group: 'frontmatter',
    title: en ? 'Abstract & Keywords' : 'Abstrak & Kata Kunci',
    description: en
      ? 'Concise summary (ID/EN) with 3–5 academic keywords.'
      : 'Ringkasan penelitian (ID & EN) disertai 3–5 kata kunci.',
    status: !abstrak ? 'missing' : hasKeywords ? 'ok' : 'outdated',
    detail: !abstrak
      ? en
        ? 'Abstract section is missing.'
        : 'Bagian Abstrak belum ada.'
      : hasKeywords
        ? en
          ? 'Abstract and keywords detected.'
          : 'Abstrak & kata kunci sudah lengkap.'
        : en
          ? 'Abstract exists, but "Keywords / Kata Kunci" line is missing.'
          : 'Abstrak ada, tetapi baris "Kata Kunci" belum terdeteksi.',
    actionLabel: !abstrak
      ? en
        ? 'Add Abstract'
        : 'Buat Abstrak'
      : en
        ? 'Add Keywords'
        : 'Lengkapi Kata Kunci',
    chapterId: abstrak?.id,
  });

  // 3. Kata Pengantar
  const pengantar = findChapterByPattern(chs, /kata pengantar|prakata|preface|acknowledg/i);
  items.push({
    id: 'kata_pengantar',
    group: 'frontmatter',
    title: en ? 'Preface / Acknowledgments' : 'Kata Pengantar',
    description: en
      ? 'Opening remarks and acknowledgments from the author.'
      : 'Ucapan syukur dan terima kasih penulis kepada pihak pendukung.',
    status: pengantar ? 'ok' : 'missing',
    detail: pengantar
      ? en
        ? `Present in "${pengantar.title}"`
        : `Sudah ada di "${pengantar.title}"`
      : en
        ? 'Not found yet.'
        : 'Belum ada di struktur dokumen.',
    actionLabel: pengantar ? (en ? 'Refresh' : 'Perbarui') : en ? 'Add Preface' : 'Buat Pengantar',
    chapterId: pengantar?.id,
  });

  // 4. Daftar Isi
  const daftarIsi = findChapterByPattern(chs, /daftar\s+isi|table\s+of\s+contents/i);
  const expectedTocHtml = buildDaftarIsiHtml(doc);
  const tocNeedsSync =
    daftarIsi !== undefined &&
    stripTags(daftarIsi.content).replace(/\s+/g, '') !==
      stripTags(expectedTocHtml).replace(/\s+/g, '');
  items.push({
    id: 'daftar_isi',
    group: 'frontmatter',
    title: en ? 'Table of Contents (Daftar Isi)' : 'Daftar Isi',
    description: en
      ? 'Auto-generated from all chapters and H2/H3 subheadings.'
      : 'Disusun otomatis dari seluruh bab dan subbab (H2/H3) dokumen.',
    status: !daftarIsi ? 'missing' : tocNeedsSync ? 'outdated' : 'ok',
    detail: !daftarIsi
      ? en
        ? `Missing (${chs.length} sections ready to index).`
        : `Belum ada (${chs.length} bagian siap diindeks otomatis).`
      : tocNeedsSync
        ? en
          ? 'Chapter/heading structure changed — sync recommended.'
          : 'Struktur bab/subbab berubah — disarankan sinkronisasi ulang.'
        : en
          ? 'Up to date with all chapters.'
          : 'Sudah sinkron dengan seluruh bab.',
    actionLabel: !daftarIsi
      ? en
        ? 'Generate TOC'
        : 'Buat Daftar Isi'
      : en
        ? 'Sync TOC'
        : 'Perbarui Daftar Isi',
    chapterId: daftarIsi?.id,
  });

  // 5. Daftar Gambar
  const daftarGambar = findChapterByPattern(chs, /daftar\s+gambar|list\s+of\s+figures/i);
  const expectedFigHtml = buildDaftarGambarHtml(doc);
  const figNeedsSync =
    daftarGambar !== undefined &&
    stripTags(daftarGambar.content).replace(/\s+/g, '') !==
      stripTags(expectedFigHtml).replace(/\s+/g, '');
  items.push({
    id: 'daftar_gambar',
    group: 'frontmatter',
    title: en ? 'List of Figures (Daftar Gambar)' : 'Daftar Gambar',
    description: en
      ? 'Auto-indexed from registered Media figures and inline captions.'
      : 'Otomatis memuat semua gambar terdaftar di Media & caption di naskah.',
    status: !daftarGambar ? 'missing' : figNeedsSync ? 'outdated' : 'ok',
    detail: !daftarGambar
      ? en
        ? `Missing (${figCount} figures detected).`
        : `Belum ada (${figCount} gambar terdeteksi).`
      : figNeedsSync
        ? en
          ? `Needs sync (${figCount} figures detected).`
          : `Perlu diperbarui (${figCount} gambar terdeteksi).`
        : en
          ? `Up to date (${figCount} figures).`
          : `Sudah sinkron (${figCount} gambar).`,
    actionLabel: !daftarGambar
      ? en
        ? 'Generate List'
        : 'Buat Daftar Gambar'
      : en
        ? 'Sync Figures'
        : 'Perbarui Gambar',
    chapterId: daftarGambar?.id,
  });

  // 6. Daftar Tabel
  const daftarTabel = findChapterByPattern(chs, /daftar\s+tabel|list\s+of\s+tables/i);
  const expectedTabHtml = buildDaftarTabelHtml(doc);
  const tabNeedsSync =
    daftarTabel !== undefined &&
    stripTags(daftarTabel.content).replace(/\s+/g, '') !==
      stripTags(expectedTabHtml).replace(/\s+/g, '');
  items.push({
    id: 'daftar_tabel',
    group: 'frontmatter',
    title: en ? 'List of Tables (Daftar Tabel)' : 'Daftar Tabel',
    description: en
      ? 'Auto-indexed from registered Media tables and inline table captions.'
      : 'Otomatis memuat semua tabel terdaftar di Media & caption tabel.',
    status: !daftarTabel ? 'missing' : tabNeedsSync ? 'outdated' : 'ok',
    detail: !daftarTabel
      ? en
        ? `Missing (${tabCount} tables detected).`
        : `Belum ada (${tabCount} tabel terdeteksi).`
      : tabNeedsSync
        ? en
          ? `Needs sync (${tabCount} tables detected).`
          : `Perlu diperbarui (${tabCount} tabel terdeteksi).`
        : en
          ? `Up to date (${tabCount} tables).`
          : `Sudah sinkron (${tabCount} tabel).`,
    actionLabel: !daftarTabel
      ? en
        ? 'Generate List'
        : 'Buat Daftar Tabel'
      : en
        ? 'Sync Tables'
        : 'Perbarui Tabel',
    chapterId: daftarTabel?.id,
  });

  // 7-11. BAB I - BAB V
  const bodySpecs: Array<{
    id: ThesisElementId;
    regex: RegExp;
    titleId: string;
    titleEn: string;
    descId: string;
    descEn: string;
  }> = [
    {
      id: 'bab_1',
      regex: /bab\s+(?:i|1)\b|pendahuluan|introduction/i,
      titleId: 'BAB I — Pendahuluan',
      titleEn: 'Chapter I — Introduction',
      descId: 'Latar belakang, rumusan masalah, tujuan, dan manfaat penelitian.',
      descEn: 'Background, problem statement, objectives, and significance.',
    },
    {
      id: 'bab_2',
      regex: /bab\s+(?:ii|2)\b|tinjauan\s+pustaka|landasan\s+teori|literature\s+review/i,
      titleId: 'BAB II — Tinjauan Pustaka',
      titleEn: 'Chapter II — Literature Review',
      descId: 'Landasan teori, penelitian terdahulu, dan kerangka pemikiran.',
      descEn: 'Theoretical foundation, prior studies, and conceptual framework.',
    },
    {
      id: 'bab_3',
      regex: /bab\s+(?:iii|3)\b|metodologi|metode\s+penelitian|methodology/i,
      titleId: 'BAB III — Metodologi Penelitian',
      titleEn: 'Chapter III — Methodology',
      descId: 'Desain penelitian, populasi/sampel, instrumen, dan teknik analisis.',
      descEn: 'Research design, sampling, instruments, and analysis workflow.',
    },
    {
      id: 'bab_4',
      regex: /bab\s+(?:iv|4)\b|hasil\s+dan\s+pembahasan|results\s+and\s+discussion/i,
      titleId: 'BAB IV — Hasil & Pembahasan',
      titleEn: 'Chapter IV — Results & Discussion',
      descId: 'Paparan hasil pengujian/observasi dan pembahasan ilmiah.',
      descEn: 'Experimental/empirical findings and analytical discussion.',
    },
    {
      id: 'bab_5',
      regex: /bab\s+(?:v|5)\b|penutup|kesimpulan|conclusion/i,
      titleId: 'BAB V — Penutup (Kesimpulan & Saran)',
      titleEn: 'Chapter V — Conclusion & Recommendations',
      descId: 'Kesimpulan menjawab rumusan masalah dan saran penelitian lanjutan.',
      descEn: 'Conclusions addressing objectives and future work suggestions.',
    },
  ];

  for (const spec of bodySpecs) {
    const found = findChapterByPattern(chs, spec.regex);
    items.push({
      id: spec.id,
      group: 'body',
      title: en ? spec.titleEn : spec.titleId,
      description: en ? spec.descEn : spec.descId,
      status: found ? 'ok' : 'missing',
      detail: found
        ? en
          ? `Present in "${found.title}"`
          : `Sudah ada di "${found.title}"`
        : en
          ? 'Chapter not found yet.'
          : 'Bab belum tersedia di naskah.',
      actionLabel: found ? (en ? 'Open' : 'Buka') : en ? 'Add Chapter' : 'Buat Bab',
      chapterId: found?.id,
    });
  }

  // 12. Daftar Pustaka
  const daftarPustaka = findChapterByPattern(chs, /daftar\s+pustaka|referensi|bibliography|references/i);
  const expectedBibHtml = buildDaftarPustakaHtml(doc);
  const bibNeedsSync =
    daftarPustaka !== undefined &&
    stripTags(daftarPustaka.content).replace(/\s+/g, '') !==
      stripTags(expectedBibHtml).replace(/\s+/g, '');
  items.push({
    id: 'daftar_pustaka',
    group: 'backmatter',
    title: en
      ? `Bibliography (${doc.metadata.citationStyle})`
      : `Daftar Pustaka (${doc.metadata.citationStyle})`,
    description: en
      ? 'Auto-formatted from all references in the active citation style.'
      : 'Disusun otomatis dari seluruh referensi sesuai gaya sitasi aktif.',
    status: !daftarPustaka ? 'missing' : bibNeedsSync ? 'outdated' : 'ok',
    detail: !daftarPustaka
      ? en
        ? `Missing (${doc.references.length} references ready to format).`
        : `Belum ada (${doc.references.length} referensi siap diformat).`
      : bibNeedsSync
        ? en
          ? `References changed — sync to ${doc.metadata.citationStyle} (${doc.references.length} refs).`
          : `Daftar referensi berubah — sinkronkan format ${doc.metadata.citationStyle} (${doc.references.length} ref).`
        : en
          ? `Up to date (${doc.references.length} references).`
          : `Sudah sinkron (${doc.references.length} referensi).`,
    actionLabel: !daftarPustaka
      ? en
        ? 'Generate Bibliography'
        : 'Buat Daftar Pustaka'
      : en
        ? 'Sync Bibliography'
        : 'Perbarui Pustaka',
    chapterId: daftarPustaka?.id,
  });

  // 13. Lampiran
  const lampiran = findChapterByPattern(chs, /lampiran|appendix|appendices/i);
  items.push({
    id: 'lampiran',
    group: 'backmatter',
    title: en ? 'Appendices (Lampiran)' : 'Lampiran',
    description: en
      ? 'Supporting instruments, raw data tables, or code snippets.'
      : 'Instrumen kuesioner, data mentah, kode program, atau dokumentasi.',
    status: lampiran ? 'ok' : 'missing',
    detail: lampiran
      ? en
        ? `Present in "${lampiran.title}"`
        : `Sudah ada di "${lampiran.title}"`
      : en
        ? 'Not added yet.'
        : 'Belum ada bagian lampiran.',
    actionLabel: lampiran ? (en ? 'Open' : 'Buka') : en ? 'Add Appendix' : 'Buat Lampiran',
    chapterId: lampiran?.id,
  });

  return items;
}

function upsertChapterInGroup(
  chapters: Chapter[],
  matchRegex: RegExp,
  newChapter: Chapter,
  group: 'frontmatter' | 'body' | 'backmatter'
): Chapter[] {
  const existingIdx = chapters.findIndex((ch) =>
    matchRegex.test(`${ch.title} ${ch.subtitle ?? ''}`)
  );
  if (existingIdx >= 0) {
    return chapters.map((ch, i) =>
      i === existingIdx ? { ...ch, content: newChapter.content } : ch
    );
  }

  const copy = [...chapters];
  if (group === 'frontmatter') {
    const firstBodyIdx = copy.findIndex((c) => c.kind !== 'frontmatter');
    if (firstBodyIdx === -1) copy.push(newChapter);
    else copy.splice(firstBodyIdx, 0, newChapter);
  } else if (group === 'body') {
    const firstBackIdx = copy.findIndex((c) => c.kind === 'backmatter');
    if (firstBackIdx === -1) copy.push(newChapter);
    else copy.splice(firstBackIdx, 0, newChapter);
  } else {
    copy.push(newChapter);
  }
  return copy;
}

/**
 * Creates or updates a single thesis element in the document cleanly.
 */
export function fixThesisElement(
  doc: ThesisDocument,
  elementId: ThesisElementId
): ThesisDocument {
  const meta = doc.metadata;
  const now = Date.now().toString(36);
  let chapters = [...doc.chapters];
  const nextMeta = { ...meta };

  switch (elementId) {
    case 'lembar_pengesahan': {
      const html = [
        '<h2>LEMBAR PENGESAHAN</h2>',
        `<p>Skripsi berjudul <strong>"${escapeHtml(meta.title)}"</strong> yang disusun oleh <strong>${escapeHtml(meta.author || '[Nama Penulis]')}</strong> (NIM: ${escapeHtml(meta.nim || '[NIM]')}) telah diperiksa dan disetujui untuk diajukan pada sidang ujian akhir.</p>`,
        `<p>Program Studi: ${escapeHtml(meta.programStudy || '[Program Studi]')}, ${escapeHtml(meta.faculty || '[Fakultas]')}, ${escapeHtml(meta.university || '[Universitas]')}.</p>`,
        `<p>Pembimbing I: <strong>${escapeHtml(meta.advisor1 || '[Nama Pembimbing I]')}</strong></p>`,
        `<p>Pembimbing II: <strong>${escapeHtml(meta.advisor2 || '[Nama Pembimbing II]')}</strong></p>`,
      ].join('\n');
      chapters = upsertChapterInGroup(
        chapters,
        /pengesahan|persetujuan|approval/i,
        {
          id: `ch-pengesahan-${now}`,
          title: 'LEMBAR PENGESAHAN',
          kind: 'frontmatter',
          targetWords: 120,
          content: html,
        },
        'frontmatter'
      );
      nextMeta.includeCover = true;
      break;
    }

    case 'abstrak': {
      const existing = findChapterByPattern(chapters, /abstrak|abstract/i);
      if (existing) {
        const hasKw = /kata kunci|keywords/i.test(stripTags(existing.content));
        const updatedContent = hasKw
          ? existing.content
          : `${existing.content}\n<p><strong>Kata Kunci:</strong> <em>[kata kunci 1, kata kunci 2, kata kunci 3]</em></p>`;
        chapters = chapters.map((c) =>
          c.id === existing.id ? { ...c, content: updatedContent } : c
        );
      } else {
        const html = [
          '<h2>ABSTRAK</h2>',
          `<p>Penelitian ini mengkaji permasalahan utama terkait ${escapeHtml(meta.title)}. Metode yang digunakan mencakup tahapan pengumpulan data, perancangan sistem, dan evaluasi kuantitatif. Hasil pengujian menunjukkan peningkatan efektivitas dibandingkan metode pembanding.</p>`,
          '<p><strong>Kata Kunci:</strong> <em>penelitian, evaluasi, sistem, metode</em></p>',
          '<h2>ABSTRACT</h2>',
          `<p>This study investigates the primary research problem regarding ${escapeHtml(meta.title)}. The methodology encompasses data collection, system design, and quantitative evaluation. Experimental results demonstrate measurable improvements over baseline approaches.</p>`,
          '<p><strong>Keywords:</strong> <em>research, evaluation, system, methodology</em></p>',
        ].join('\n');
        chapters = upsertChapterInGroup(
          chapters,
          /abstrak|abstract/i,
          {
            id: `ch-abstrak-${now}`,
            title: 'ABSTRAK',
            kind: 'frontmatter',
            targetWords: 250,
            content: html,
          },
          'frontmatter'
        );
      }
      break;
    }

    case 'kata_pengantar': {
      const html = [
        '<h2>KATA PENGANTAR</h2>',
        `<p>Puji syukur penulis panjatkan ke hadirat Tuhan Yang Maha Esa sehingga naskah berjudul "${escapeHtml(meta.title)}" ini dapat diselesaikan tepat waktu.</p>`,
        `<p>Penulis menyampaikan terima kasih kepada ${escapeHtml(meta.advisor1 || 'Dosen Pembimbing I')} dan ${escapeHtml(meta.advisor2 || 'Dosen Pembimbing II')} atas arahan, masukan, serta bimbingan selama penyusunan karya ilmiah ini.</p>`,
        '<p>Penulis menyadari naskah ini masih terbuka untuk penyempurnaan. Kritik dan saran yang membangun sangat diharapkan demi pengembangan penelitian selanjutnya.</p>',
      ].join('\n');
      chapters = upsertChapterInGroup(
        chapters,
        /kata pengantar|prakata|preface|acknowledg/i,
        {
          id: `ch-pengantar-${now}`,
          title: 'KATA PENGANTAR',
          kind: 'frontmatter',
          targetWords: 200,
          content: html,
        },
        'frontmatter'
      );
      break;
    }

    case 'daftar_isi': {
      const html = buildDaftarIsiHtml({ ...doc, chapters });
      chapters = upsertChapterInGroup(
        chapters,
        /daftar\s+isi|table\s+of\s+contents/i,
        {
          id: `ch-daftar-isi-${now}`,
          title: 'DAFTAR ISI',
          kind: 'frontmatter',
          targetWords: 150,
          content: html,
        },
        'frontmatter'
      );
      nextMeta.includeToc = true;
      break;
    }

    case 'daftar_gambar': {
      const html = buildDaftarGambarHtml({ ...doc, chapters });
      chapters = upsertChapterInGroup(
        chapters,
        /daftar\s+gambar|list\s+of\s+figures/i,
        {
          id: `ch-daftar-gambar-${now}`,
          title: 'DAFTAR GAMBAR',
          kind: 'frontmatter',
          targetWords: 100,
          content: html,
        },
        'frontmatter'
      );
      break;
    }

    case 'daftar_tabel': {
      const html = buildDaftarTabelHtml({ ...doc, chapters });
      chapters = upsertChapterInGroup(
        chapters,
        /daftar\s+tabel|list\s+of\s+tables/i,
        {
          id: `ch-daftar-tabel-${now}`,
          title: 'DAFTAR TABEL',
          kind: 'frontmatter',
          targetWords: 100,
          content: html,
        },
        'frontmatter'
      );
      break;
    }

    case 'bab_1': {
      chapters = upsertChapterInGroup(
        chapters,
        /bab\s+(?:i|1)\b|pendahuluan|introduction/i,
        {
          id: `ch-bab1-${now}`,
          title: 'BAB I',
          subtitle: 'PENDAHULUAN',
          kind: 'chapter',
          targetWords: 1000,
          content: [
            '<h2>1.1 Latar Belakang</h2>',
            '<p>Uraikan konteks fenomena, data empiris, serta kesenjangan penelitian yang mendasari topik ini.</p>',
            '<h2>1.2 Rumusan Masalah</h2>',
            '<p>1. Bagaimana merancang dan mengimplementasikan solusi yang terukur untuk permasalahan yang diteliti?</p>',
            '<h2>1.3 Tujuan Penelitian</h2>',
            '<p>1. Menghasilkan rancangan dan evaluasi terukur sesuai rumusan masalah.</p>',
            '<h2>1.4 Manfaat Penelitian</h2>',
            '<p>Jelaskan kontribusi teoretis dan praktis bagi bidang keilmuan serta pengguna akhir.</p>',
          ].join('\n'),
        },
        'body'
      );
      break;
    }

    case 'bab_2': {
      chapters = upsertChapterInGroup(
        chapters,
        /bab\s+(?:ii|2)\b|tinjauan\s+pustaka|landasan\s+teori|literature\s+review/i,
        {
          id: `ch-bab2-${now}`,
          title: 'BAB II',
          subtitle: 'TINJAUAN PUSTAKA',
          kind: 'chapter',
          targetWords: 1500,
          content: [
            '<h2>2.1 Landasan Teori</h2>',
            '<p>Paparkan konsep, definisi, dan kerangka teoretis yang mendukung penelitian dengan rujukan primer.</p>',
            '<h2>2.2 Penelitian Terdahulu</h2>',
            '<p>Bandingkan metode, dataset, temuan, serta keterbatasan penelitian sebelumnya.</p>',
            '<h2>2.3 Kerangka Pemikiran</h2>',
            '<p>Jelaskan alur logis hubungan antar variabel atau komponen solusi yang diajukan.</p>',
          ].join('\n'),
        },
        'body'
      );
      break;
    }

    case 'bab_3': {
      chapters = upsertChapterInGroup(
        chapters,
        /bab\s+(?:iii|3)\b|metodologi|metode\s+penelitian|methodology/i,
        {
          id: `ch-bab3-${now}`,
          title: 'BAB III',
          subtitle: 'METODOLOGI PENELITIAN',
          kind: 'chapter',
          targetWords: 1200,
          content: [
            '<h2>3.1 Desain dan Tahapan Penelitian</h2>',
            '<p>Jelaskan tahapan penelitian secara sistematis mulai dari identifikasi masalah hingga evaluasi.</p>',
            '<h2>3.2 Pengumpulan Data dan Instrumen</h2>',
            '<p>Rincikan sumber data, ukuran sampel, serta instrumen pengukuran yang digunakan.</p>',
            '<h2>3.3 Metode Evaluasi dan Analisis Data</h2>',
            '<p>Tentukan metrik evaluasi (akurasi, efisiensi, reliabilitas) yang digunakan untuk menguji hasil.</p>',
          ].join('\n'),
        },
        'body'
      );
      break;
    }

    case 'bab_4': {
      chapters = upsertChapterInGroup(
        chapters,
        /bab\s+(?:iv|4)\b|hasil\s+dan\s+pembahasan|results\s+and\s+discussion/i,
        {
          id: `ch-bab4-${now}`,
          title: 'BAB IV',
          subtitle: 'HASIL DAN PEMBAHASAN',
          kind: 'chapter',
          targetWords: 1500,
          content: [
            '<h2>4.1 Hasil Implementasi dan Pengujian</h2>',
            '<p>Sajikan data hasil pengujian secara objektif menggunakan tabel dan gambar yang terukur.</p>',
            '<h2>4.2 Pembahasan</h2>',
            '<p>Analisis makna temuan, bandingkan dengan studi terdahulu pada Bab II, serta bahas keterbatasan penelitian.</p>',
          ].join('\n'),
        },
        'body'
      );
      break;
    }

    case 'bab_5': {
      chapters = upsertChapterInGroup(
        chapters,
        /bab\s+(?:v|5)\b|penutup|kesimpulan|conclusion/i,
        {
          id: `ch-bab5-${now}`,
          title: 'BAB V',
          subtitle: 'PENUTUP',
          kind: 'chapter',
          targetWords: 500,
          content: [
            '<h2>5.1 Kesimpulan</h2>',
            '<p>Ringkas jawaban atas setiap poin rumusan masalah berdasarkan bukti empiris dari Bab IV.</p>',
            '<h2>5.2 Saran</h2>',
            '<p>Berikan rekomendasi konkret bagi praktisi dan arah pengembangan penelitian berikutnya.</p>',
          ].join('\n'),
        },
        'body'
      );
      break;
    }

    case 'daftar_pustaka': {
      const html = buildDaftarPustakaHtml({ ...doc, chapters });
      chapters = upsertChapterInGroup(
        chapters,
        /daftar\s+pustaka|referensi|bibliography|references/i,
        {
          id: `ch-daftar-pustaka-${now}`,
          title: 'DAFTAR PUSTAKA',
          kind: 'backmatter',
          targetWords: 200,
          content: html,
        },
        'backmatter'
      );
      nextMeta.includeBibliography = true;
      break;
    }

    case 'lampiran': {
      chapters = upsertChapterInGroup(
        chapters,
        /lampiran|appendix|appendices/i,
        {
          id: `ch-lampiran-${now}`,
          title: 'LAMPIRAN',
          kind: 'backmatter',
          targetWords: 200,
          content: [
            '<h2>LAMPIRAN A — INSTRUMEN PENELITIAN</h2>',
            '<p>Lampirkan daftar pertanyaan kuesioner, pedoman wawancara, atau skenario pengujian di sini.</p>',
          ].join('\n'),
        },
        'backmatter'
      );
      break;
    }
  }

  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    metadata: nextMeta,
    chapters,
  };
}

/**
 * One-click batch fixer: applies all missing/outdated thesis elements in proper order,
 * and always refreshes Daftar Isi at the end so newly created chapters are indexed!
 */
export function fixAllThesisElements(
  doc: ThesisDocument,
  elementIds?: ThesisElementId[]
): ThesisDocument {
  const audit = auditThesisElements(doc);
  const targets =
    elementIds ?? audit.filter((i) => i.status !== 'ok').map((i) => i.id);

  // Ensure Daftar Isi runs last so it indexes any newly added chapters
  const ordered = [
    ...targets.filter((id) => id !== 'daftar_isi'),
    ...(targets.includes('daftar_isi') ? (['daftar_isi'] as ThesisElementId[]) : []),
  ];

  let nextDoc = doc;
  for (const id of ordered) {
    nextDoc = fixThesisElement(nextDoc, id);
  }
  return nextDoc;
}
