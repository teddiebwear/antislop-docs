import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeChapterText, getDiagnosticSignature } from '../src/engine/analyzer.ts';
import { detectDocumentFormat } from '../src/engine/detector.ts';
import { detectDocumentLanguage } from '../src/engine/languageDetector.ts';
import { UI_TRANSLATIONS } from '../src/utils/i18n.ts';
import { auditThesisElements, fixAllThesisElements } from '../src/utils/thesisElements.ts';
import { DOCUMENT_TEMPLATES } from '../src/data/documentTemplates.ts';
import {
  buildCitationOrder,
  exportReferencesToRIS,
  orderReferencesForStyle,
  parseAnyReferenceFormat,
  parseBibTeXMultiple,
  parseCSLJsonMultiple,
  parseRISMultiple,
  resolveCitationsInText,
} from '../src/utils/citations.ts';
import {
  BUILTIN_STYLE_PACKS,
  getActiveCustomRules,
  parseImportedStylePackJson,
} from '../src/utils/customStyleGuide.ts';
import {
  buildDocumentAuditReportData,
  renderAuditReportHtml,
} from '../src/utils/auditReport.ts';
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

test('consistency & acronym checker flags Rupiah/percent formatting, mixed variants, undefined acronyms, and custom style rules', () => {
  const res = analyzeChapterText({
    chapterId: 'ch-1',
    documentType: 'laporan',
    plainText:
      'Anggaran sebesar Rp 50.000 mencapai 95 % untuk sistem SIAKAD. Kirim email atau e-mail kepada customer.',
    references: [],
    customRules: [
      {
        id: 'cust-1',
        wrongTerm: 'customer',
        preferredTerm: 'pelanggan',
        reason: 'Gunakan istilah baku pelanggan.',
      },
    ],
  });

  const ruleIds = new Set(res.diagnostics.map((d) => d.ruleId));
  assert.ok(ruleIds.has('eyd-format-rupiah'));
  assert.ok(ruleIds.has('eyd-format-persen'));
  assert.ok(ruleIds.has('cons-mixed-email'));
  assert.ok(ruleIds.has('cons-acronym-first-use'));
  assert.ok(ruleIds.has('custom-rule-cust-1'));

  const rpHit = res.diagnostics.find((d) => d.ruleId === 'eyd-format-rupiah');
  assert.equal(rpHit?.suggestion, 'Rp50.000');

  // Defined acronym on first use should NOT be flagged
  const cleanRes = analyzeChapterText({
    chapterId: 'ch-2',
    documentType: 'laporan',
    plainText: 'Sistem Informasi Akademik (SIAKAD) telah aktif digunakan.',
    references: [],
  });
  assert.equal(
    cleanRes.diagnostics.some(
      (d) => d.ruleId === 'cons-acronym-first-use' && d.matchedText === 'SIAKAD'
    ),
    false
  );
});

test('RIS and Zotero CSL-JSON parsers and RIS export roundtrip accurately', () => {
  const risSample = [
    'TY  - JOUR',
    'ID  - Pratama2025',
    'TI  - Optimasi Penyimpanan Dokumen Lokal',
    'AU  - Pratama, Budi',
    'AU  - Sari, Dewi',
    'PY  - 2025/04/12',
    'JO  - Jurnal Sistem Informasi',
    'VL  - 14',
    'SP  - 22',
    'EP  - 35',
    'DO  - 10.1234/jsi.2025.04',
    'ER  - ',
  ].join('\n');

  const fromRis = parseRISMultiple(risSample);
  assert.equal(fromRis.length, 1);
  assert.equal(fromRis[0].key, 'Pratama2025');
  assert.equal(fromRis[0].year, '2025');
  assert.equal(fromRis[0].pages, '22-35');

  const exportedRis = exportReferencesToRIS(fromRis);
  assert.equal(parseAnyReferenceFormat(exportedRis).length, 1);

  const cslSample = JSON.stringify([
    {
      id: 'Wijaya2026',
      type: 'paper-conference',
      title: 'Evaluasi Tata Bahasa Otomatis',
      author: [{ family: 'Wijaya', given: 'Rama' }],
      issued: { 'date-parts': [[2026]] },
      'container-title': 'Prosiding SNTI',
      DOI: '10.5555/snti.2026.1',
    },
  ]);
  const fromCsl = parseCSLJsonMultiple(cslSample);
  assert.equal(fromCsl.length, 1);
  assert.equal(fromCsl[0].key, 'Wijaya2026');
  assert.equal(fromCsl[0].type, 'conference');
  assert.equal(parseAnyReferenceFormat(cslSample)[0].authors, 'Wijaya, R.');
});

test('custom style pack import/activation and HTML audit report generator work cleanly', () => {
  const active = getActiveCustomRules(
    BUILTIN_STYLE_PACKS.map((p, idx) => (idx === 0 ? { ...p, enabled: true } : p))
  );
  assert.ok(active.length >= 3);

  const importedPack = parseImportedStylePackJson(
    JSON.stringify({
      name: 'Panduan Prodi TI',
      institution: 'Universitas Nusantara',
      rules: [{ wrongTerm: 'hardware', preferredTerm: 'perangkat keras', reason: 'Padanan baku' }],
    })
  );
  assert.ok(importedPack);
  assert.equal(importedPack?.rules.length, 1);

  const tplDoc = DOCUMENT_TEMPLATES[0].buildDocument();
  tplDoc.comments = [
    {
      id: 'c1',
      chapterId: tplDoc.chapters[0].id,
      authorLabel: 'Dosen Pembimbing',
      note: 'Perjelas abstrak',
      resolved: true,
      createdAt: new Date().toISOString(),
    },
  ];
  const detection = detectDocumentFormat(tplDoc.chapters, tplDoc.metadata.title);
  const reportData = buildDocumentAuditReportData(tplDoc, detection, [], active);
  const html = renderAuditReportHtml(reportData);
  assert.ok(html.includes('Laporan Audit Kualitas Dokumen'));
  assert.ok(html.includes('Checklist Revisi: 1/1 selesai'));
});

test('document language auto-detector accurately identifies Indonesian, English, and Mixed text', () => {
  const idRes = detectDocumentLanguage(
    'Penelitian ini bertujuan untuk menganalisis kinerja sistem deteksi otomatis berdasarkan data pengujian yang dikumpulkan dari lapangan.'
  );
  assert.equal(idRes.language, 'id');
  assert.ok(idRes.confidence >= 80);

  const enRes = detectDocumentLanguage(
    'This research evaluates the performance of an automated detection system based on experimental data collected across multiple environments.'
  );
  assert.equal(enRes.language, 'en');
  assert.ok(enRes.confidence >= 80);

  const mixedRes = detectDocumentLanguage(
    'Penelitian ini menggunakan pendekatan modern untuk mengevaluasi sistem secara menyeluruh. This study demonstrates that the proposed framework improves performance across multiple benchmarks and environments.'
  );
  assert.equal(mixedRes.language, 'mixed');
});

test('analyzer strictly applies language-matching rules and suggestions independent of UI language', () => {
  // English document analyzed while UI is set to Indonesian ('id')
  const enDocWithIdUi = analyzeChapterText({
    chapterId: 'ch-en',
    documentType: 'makalah',
    uiLanguage: 'id',
    plainText:
      'In this paper, we delve into teh system performance due to the fact that we recieve different results. We analyze the behavior and also analyse the behaviour.',
    references: [],
  });
  assert.equal(enDocWithIdUi.metrics.detectedLanguage, 'en');
  const enRules = new Map(enDocWithIdUi.diagnostics.map((d) => [d.ruleId, d]));
  assert.equal(enRules.get('slop-en-delve')?.suggestion, 'examine');
  assert.equal(enRules.get('en-wordy-due-to-fact')?.suggestion, 'because');
  assert.ok(
    enDocWithIdUi.diagnostics.some((d) => d.matchedText === 'recieve' && d.suggestion === 'receive')
  );
  assert.ok(
    enDocWithIdUi.diagnostics.some((d) => d.matchedText === 'teh' && d.suggestion === 'the')
  );
  assert.ok(enRules.has('cons-mixed-en-analyze'));
  // Must NOT trigger Indonesian-only rules
  assert.equal(enRules.has('eyd-format-rupiah'), false);

  // Indonesian document analyzed while UI is set to English ('en')
  const idDocWithEnUi = analyzeChapterText({
    chapterId: 'ch-id',
    documentType: 'laporan',
    uiLanguage: 'en',
    plainText:
      'Hasil analisa penelitan ini menunjukkan bahwa minuman teh hangat bernilai Rp 50.000 per paket di pasar lokal.',
    references: [],
  });
  assert.equal(idDocWithEnUi.metrics.detectedLanguage, 'id');
  const idRules = new Map(idDocWithEnUi.diagnostics.map((d) => [d.ruleId, d]));
  assert.equal(idRules.get('eyd-analisa')?.suggestion, 'analisis');
  assert.equal(idRules.get('eyd-format-rupiah')?.suggestion, 'Rp50.000');
  assert.ok(
    idDocWithEnUi.diagnostics.some(
      (d) => d.matchedText === 'penelitan' && d.suggestion === 'penelitian'
    )
  );
  // Valid Indonesian word "teh" (tea) must NOT be replaced with English "the"!
  assert.equal(
    idDocWithEnUi.diagnostics.some((d) => d.matchedText.toLowerCase() === 'teh'),
    false
  );
  // Readability label reflects UI language ('en')
  assert.ok(['Easy to Read', 'Ideal Academic', 'Dense / Technical'].includes(idDocWithEnUi.metrics.readabilityLabel));
});

test('bilingual UI_TRANSLATIONS has complete key parity between Indonesian and English', () => {
  const idKeys = Object.keys(UI_TRANSLATIONS.id).sort();
  const enKeys = Object.keys(UI_TRANSLATIONS.en).sort();
  assert.deepEqual(enKeys, idKeys);
  for (const key of idKeys) {
    assert.ok(UI_TRANSLATIONS.id[key as keyof typeof UI_TRANSLATIONS.id].length > 0);
    assert.ok(UI_TRANSLATIONS.en[key as keyof typeof UI_TRANSLATIONS.en].length > 0);
  }
});

test('thesis elements auditor and 1-click fixer generates Daftar Isi, Daftar Gambar, Daftar Tabel, and Daftar Pustaka', () => {
  const baseDoc = DOCUMENT_TEMPLATES[0].buildDocument();
  baseDoc.references = sampleRefs;
  baseDoc.figures = [
    {
      id: 'fig-1',
      kind: 'figure',
      chapterId: baseDoc.chapters[1]?.id ?? baseDoc.chapters[0].id,
      caption: 'Arsitektur Sistem',
    },
    {
      id: 'tab-1',
      kind: 'table',
      chapterId: baseDoc.chapters[1]?.id ?? baseDoc.chapters[0].id,
      caption: 'Perbandingan Metrik',
      tableHeaders: ['Metrik', 'Nilai'],
      tableRows: [['F1', '95%']],
    },
  ];

  const before = auditThesisElements(baseDoc, 'id');
  assert.ok(before.some((i) => i.id === 'daftar_isi' && i.status === 'missing'));
  assert.ok(before.some((i) => i.id === 'daftar_gambar' && i.status === 'missing'));
  assert.ok(before.some((i) => i.id === 'daftar_tabel' && i.status === 'missing'));
  assert.ok(before.some((i) => i.id === 'daftar_pustaka' && i.status === 'missing'));

  const fixed = fixAllThesisElements(baseDoc);
  const after = auditThesisElements(fixed, 'id');
  const stillBroken = after.filter((i) => i.status !== 'ok');
  assert.equal(stillBroken.length, 0, `Expected 0 missing/outdated items, got: ${stillBroken.map((s) => s.id).join(', ')}`);

  const toc = fixed.chapters.find((c) => /daftar\s+isi/i.test(c.title));
  const bib = fixed.chapters.find((c) => /daftar\s+pustaka/i.test(c.title));
  assert.ok(toc?.content.includes('BAB I'));
  assert.ok(bib?.content.includes('Zaki'));
});
