import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeChapterText, getDiagnosticSignature } from '../src/engine/analyzer.ts';
import { detectDocumentFormat } from '../src/engine/detector.ts';
import { DOCUMENT_TEMPLATES } from '../src/data/documentTemplates.ts';
import {
  buildCitationOrder,
  orderReferencesForStyle,
  parseBibTeXMultiple,
  resolveCitationsInText,
} from '../src/utils/citations.ts';
import { computeWordDiff, htmlToPlainText } from '../src/utils/diff.ts';
import { computeNumberedFigures, resolveFigureRefsInText } from '../src/utils/figures.ts';
import { parseImportedThesisJson } from '../src/utils/storage.ts';
import type { Chapter, FigureItem, ReferenceItem } from '../src/types/thesis.ts';

const sampleRefs: ReferenceItem[] = [
  {
    id: 'r1',
    key: 'Zaki2024',
    authors: 'Zaki, A.',
    year: '2024',
    title: 'Sistem Pertama',
    source: 'Jurnal A',
    type: 'journal',
  },
  {
    id: 'r2',
    key: 'Andi2023',
    authors: 'Andi, B., & Citra, D.',
    year: '2023',
    title: 'Sistem Kedua',
    source: 'Jurnal B',
    type: 'journal',
  },
  {
    id: 'r3',
    key: 'Budi2022',
    authors: 'Budi, C.',
    year: '2022',
    title: 'Referensi Tidak Dikutip',
    source: 'Jurnal C',
    type: 'journal',
  },
];

test('analyzeChapterText detects AI-slop, expanded KBBI rules, orphan citations, and respects ignoredDiagnostics', () => {
  const text =
    'Di era digital yang semakin berkembang, analisa kwalitas dan metoda ini di lakukan [@TidakAda] [@Zaki2024].';
  const res = analyzeChapterText({
    chapterId: 'ch-bab1',
    chapterTitle: 'BAB I PENDAHULUAN',
    plainText: text,
    references: sampleRefs,
    figures: [],
    allCitedKeysAcrossDoc: ['Zaki2024', 'TidakAda'],
  });

  const ruleIds = new Set(res.diagnostics.map((d) => d.ruleId));
  assert.ok(ruleIds.has('slop-id-era-digital'));
  assert.ok(ruleIds.has('eyd-analisa'));
  assert.ok(ruleIds.has('eyd-kwalitas'));
  assert.ok(ruleIds.has('eyd-metoda'));
  assert.ok(ruleIds.has('eyd-di-pasif'));
  assert.ok(ruleIds.has('cite-orphan'));
  assert.deepEqual(res.metrics.orphanCitations, ['TidakAda']);
  assert.deepEqual(res.metrics.uncitedReferences, ['Andi2023', 'Budi2022']);

  // Verify ignore mechanism filters out specific diagnostic and improves score
  const sig = getDiagnosticSignature('eyd-kwalitas', 'kwalitas');
  const resIgnored = analyzeChapterText({
    chapterId: 'ch-bab1',
    chapterTitle: 'BAB I PENDAHULUAN',
    plainText: text,
    references: sampleRefs,
    figures: [],
    allCitedKeysAcrossDoc: ['Zaki2024', 'TidakAda'],
    ignoredDiagnostics: [sig],
  });
  assert.equal(
    resIgnored.diagnostics.some((d) => d.ruleId === 'eyd-kwalitas'),
    false
  );
  assert.ok(resIgnored.metrics.academicScore >= res.metrics.academicScore);
});

test('IEEE citation order follows first appearance across chapters, while APA sorts alphabetically', () => {
  const chapters: Chapter[] = [
    {
      id: 'ch1',
      title: 'BAB I',
      kind: 'chapter',
      targetWords: 500,
      content: '<p>Rujukan awal [@Andi2023] kemudian [@Zaki2024].</p>',
    },
  ];
  const order = buildCitationOrder(chapters);
  assert.deepEqual(order, ['Andi2023', 'Zaki2024']);

  const ieeeOrdered = orderReferencesForStyle(sampleRefs, 'IEEE', order);
  assert.deepEqual(
    ieeeOrdered.map((r) => r.key),
    ['Andi2023', 'Zaki2024', 'Budi2022']
  );

  const apaOrdered = orderReferencesForStyle(sampleRefs, 'APA', order);
  assert.deepEqual(
    apaOrdered.map((r) => r.key),
    ['Andi2023', 'Budi2022', 'Zaki2024']
  );

  const resolvedIeee = resolveCitationsInText(
    'Lihat [@Andi2023] dan [@Zaki2024].',
    sampleRefs,
    'IEEE',
    order
  );
  assert.equal(resolvedIeee, 'Lihat [1] dan [2].');
});

test('parseBibTeXMultiple handles nested braces and multiple entries', () => {
  const raw = `
    @article{Santoso2024,
      author = {Santoso, Budi and Wijaya, R.},
      title = {{IoT} Anomaly Detection in {Edge} Systems},
      journal = {IEEE Access},
      year = 2024,
      volume = {12},
      pages = {100--112}
    }
    @inproceedings{Putri2025,
      author = "Putri, D.",
      title = "Evaluasi Kompresi Konteks",
      booktitle = "SNTI 2025",
      year = {2025}
    }
  `;
  const parsed = parseBibTeXMultiple(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].key, 'Santoso2024');
  assert.equal(parsed[0].title, 'IoT Anomaly Detection in Edge Systems');
  assert.equal(parsed[0].year, '2024');
  assert.equal(parsed[1].key, 'Putri2025');
  assert.equal(parsed[1].type, 'conference');
});

test('computeNumberedFigures and resolveFigureRefsInText number per chapter accurately', () => {
  const chapters: Chapter[] = [
    { id: 'c-abs', title: 'ABSTRAK', kind: 'frontmatter', targetWords: 200, content: '' },
    { id: 'c-1', title: 'BAB I', kind: 'chapter', targetWords: 500, content: '' },
    { id: 'c-2', title: 'BAB II', kind: 'chapter', targetWords: 500, content: '' },
  ];
  const figures: FigureItem[] = [
    { id: 'f1', kind: 'figure', chapterId: 'c-2', caption: 'Arsitektur' },
    { id: 't1', kind: 'table', chapterId: 'c-2', caption: 'Hasil' },
  ];
  const numbered = computeNumberedFigures(figures, chapters);
  assert.equal(numbered[0].numberLabel, 'Gambar 2.1');
  assert.equal(numbered[1].numberLabel, 'Tabel 2.1');
  assert.equal(
    resolveFigureRefsInText('Sesuai [[ref:f1]] dan [[ref:t1]].', numbered),
    'Sesuai Gambar 2.1 dan Tabel 2.1.'
  );
});

test('computeWordDiff and parseImportedThesisJson work reliably', () => {
  const diff = computeWordDiff('sistem ini cepat', 'sistem ini sangat cepat');
  assert.ok(diff.some((t) => t.type === 'added' && t.text === 'sangat'));
  assert.equal(htmlToPlainText('<p>Halo <b>dunia</b></p>'), 'Halo dunia');

  assert.equal(parseImportedThesisJson('invalid json'), null);
  assert.equal(parseImportedThesisJson('{"chapters": []}'), null);
  const valid = parseImportedThesisJson(
    JSON.stringify({
      id: 'proj-1',
      metadata: { title: 'Skripsi Uji' },
      chapters: [{ id: 'c1', title: 'BAB I', kind: 'chapter', content: '<p>Tes</p>', targetWords: 100 }],
    })
  );
  assert.ok(valid);
  assert.equal(valid?.metadata.title, 'Skripsi Uji');
});

test('detectDocumentFormat accurately identifies all 12 document templates', () => {
  for (const tpl of DOCUMENT_TEMPLATES) {
    const doc = tpl.buildDocument();
    const detected = detectDocumentFormat(doc.chapters, doc.metadata.title);
    assert.equal(
      detected.detectedType,
      tpl.documentType,
      `Template ${tpl.id} should be detected as ${tpl.documentType}, got ${detected.detectedType}`
    );
  }
});

test('universal checker flags pleonasme, punctuation spacing, and formal tone only when appropriate', () => {
  const formalRes = analyzeChapterText({
    chapterId: 'c1',
    documentType: 'berita_acara',
    plainText: 'Kegiatan ini gak bikin repot , agar supaya berjalan 95% lancar.',
    references: [],
  });
  const ids = new Set(formalRes.diagnostics.map((d) => d.ruleId));
  assert.ok(ids.has('formal-gak'));
  assert.ok(ids.has('formal-bikin'));
  assert.ok(ids.has('eyd-spasi-tanda-baca'));
  assert.ok(ids.has('eyd-pleonasme-agar-supaya'));
  // Berita Acara should NOT nag about uncited statistics like "95%"
  assert.equal(ids.has('claim-needs-citation'), false);

  const skripsiRes = analyzeChapterText({
    chapterId: 'ch-bab1',
    chapterTitle: 'BAB I PENDAHULUAN',
    documentType: 'skripsi',
    plainText: 'Banyak penelitian terdahulu terbukti meningkatkan akurasi sebesar 95% di kelas.',
    references: [],
  });
  assert.ok(skripsiRes.diagnostics.some((d) => d.ruleId === 'claim-needs-citation'));
});
