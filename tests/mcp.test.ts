import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  parseAuthorProfileHtml,
  parseAuthorSearchHtml,
  parseScholarSearchHtml,
} from '../mcp/google-scholar/search.ts';
import { buildAuthorizeUrl } from '../mcp/mendeley/auth.ts';
import {
  formatMendeleyCitation,
  parseDocumentFromApi,
  splitBibtexEntries,
} from '../mcp/mendeley/client.ts';
import JSZip from 'jszip';
import { computeBoundedPageOffsets, searchPdfPages } from '../mcp/mendeley/pdf.ts';
import { buildRewritePrompts, cleanRewrittenOutput } from '../mcp/ai/rewriter.ts';
import { maskSecret } from '../mcp/ai/config.ts';
import { mendeleyToReference, scholarArticleToReference } from '../src/utils/mcpClient.ts';
import {
  extractSurroundingContext,
  plainTextToParagraphsHtml,
} from '../src/utils/aiRewriterClient.ts';
import {
  exportReferencesToBibTeX,
  formatInlineCitation,
  formatReferenceEntry,
  parseBibTeXMultiple,
} from '../src/utils/citations.ts';
import { analyzeChapterText } from '../src/engine/analyzer.ts';
import { checkWordSpelling } from '../src/engine/spellchecker.ts';
import { computeCrossChapterSimilarity, computeTextSimilarity } from '../src/utils/similarity.ts';
import {
  applyPatchesToOriginalDocx,
  arrayBufferToBase64,
  extractPlainTextFromDocxBase64,
} from '../src/utils/docxPatcher.ts';

test('parseScholarSearchHtml extracts title, authors, abstract, url, year, venue, citations', () => {
  const html = `
    <html><body>
      <div class="gs_ri">
        <h3 class="gs_rt"><span class="gs_ctc">[PDF]</span> <a href="https://arxiv.org/abs/1706.03762">Attention Is All You Need</a></h3>
        <div class="gs_a">A Vaswani, N Shazeer, N Parmar - Advances in neural information processing systems, 2017 - proceedings.neurips.cc</div>
        <div class="gs_rs">The dominant sequence transduction models are based on complex recurrent or convolutional neural networks.</div>
        <div class="gs_fl"><a href="/scholar?cites=123">Cited by 125000</a></div>
      </div>
    </body></html>
  `;
  const results = parseScholarSearchHtml(html, 5);
  assert.equal(results.length, 1);
  assert.equal(results[0].Title, 'Attention Is All You Need');
  assert.equal(results[0].URL, 'https://arxiv.org/abs/1706.03762');
  assert.equal(results[0].Year, '2017');
  assert.equal(results[0].Venue, 'Advances in neural information processing systems');
  assert.equal(results[0].CitedBy, 125000);
});

test('parseAuthorSearchHtml and parseAuthorProfileHtml extract author profile and top 5 pubs', () => {
  const searchHtml = `<h3 class="gs_ai_name"><a href="/citations?hl=en&user=JicYPdAAAAAJ">Geoffrey Hinton</a></h3>`;
  assert.equal(parseAuthorSearchHtml(searchHtml), 'JicYPdAAAAAJ');

  const profileHtml = `
    <div id="gsc_prf_in">Geoffrey Hinton</div>
    <div class="gsc_prf_il">University of Toronto</div>
    <div id="gsc_prf_int">
      <a class="gsc_prf_inta">deep learning</a>
      <a class="gsc_prf_inta">machine learning</a>
    </div>
    <table id="gsc_rsb_st"><tr><td class="gsc_rsb_std">850,123</td></tr></table>
    <table><tbody id="gsc_a_b">
      <tr class="gsc_a_tr">
        <td><a class="gsc_a_at">Deep learning</a></td>
        <td class="gsc_a_c"><a>95000</a></td>
        <td class="gsc_a_y"><span>2015</span></td>
      </tr>
    </tbody></table>
  `;
  const info = parseAuthorProfileHtml(profileHtml);
  assert.equal(info.name, 'Geoffrey Hinton');
  assert.equal(info.affiliation, 'University of Toronto');
  assert.deepEqual(info.interests, ['deep learning', 'machine learning']);
  assert.equal(info.citedby, 850123);
  assert.equal(info.publications.length, 1);
  assert.equal(info.publications[0].title, 'Deep learning');
  assert.equal(info.publications[0].year, '2015');
  assert.equal(info.publications[0].citations, 95000);
});

test('Mendeley client helpers format citations, split BibTeX, and build OAuth URL', () => {
  const doc = parseDocumentFromApi({
    id: 'doc-1',
    title: 'Edge AI Diagnostics',
    type: 'journal',
    year: 2024,
    source: 'IEEE Edge',
    authors: [
      { first_name: 'Budi', last_name: 'Santoso' },
      { first_name: 'Rina', last_name: 'Wijaya' },
    ],
  });
  assert.equal(formatMendeleyCitation(doc), 'Santoso, B.; Wijaya, R. (2024). Edge AI Diagnostics. IEEE Edge');

  const entries = splitBibtexEntries('@article{A, title={One}}\n@book{B, title={Two}}\n');
  assert.equal(entries.length, 2);

  const { authUrl, redirectUri } = buildAuthorizeUrl('12345', 8585, 'state-xyz');
  assert.equal(redirectUri, 'http://localhost:8585/callback');
  assert.ok(authUrl.includes('client_id=12345'));
  assert.ok(authUrl.includes('state=state-xyz'));
});

test('PDF search and bounded page offsets work cleanly', () => {
  const pages = ['Intro text about neural networks.', 'Second page mentions Neural Networks again.'];
  const search = searchPdfPages(pages, 'neural networks', 10, 15);
  assert.equal(search.hasText, true);
  assert.equal(search.totalMatches, 2);
  assert.equal(search.matches[0].page_number, 1);
  assert.equal(search.matches[1].page_number, 2);

  const extracted = [
    { page_number: 1, text: 'Page one' },
    { page_number: 2, text: 'Page two' },
  ];
  const joined = 'Page one\n\nPage two';
  const bounds = computeBoundedPageOffsets(extracted, joined, joined.length);
  assert.equal(bounds[0].start_offset, 0);
  assert.equal(bounds[0].end_offset, 8);
  assert.equal(bounds[1].start_offset, 10);
  assert.equal(bounds[1].end_offset, 18);
});

test('Frontend converters map Google Scholar & Mendeley items to ReferenceItem', () => {
  const gsRef = scholarArticleToReference({
    Title: 'Deep Residual Learning',
    Authors: 'K He, X Zhang - CVPR, 2016 - openaccess.thecvf.com',
    Abstract: 'Deeper neural networks are more difficult to train.',
    URL: 'https://example.com',
    Year: '2016',
    Venue: 'CVPR',
  });
  assert.equal(gsRef.year, '2016');
  assert.equal(gsRef.source, 'CVPR');
  assert.equal(gsRef.key, 'He2016');

  const mdRef = mendeleyToReference({
    id: 'm1',
    title: 'Semantic Parsing',
    authors: ['Santoso, Budi', 'Wijaya, Rina'],
    year: 2025,
    type: 'journal',
    source: 'Jurnal TI',
    abstract: null,
    identifiers: { doi: '10.1000/test' },
    has_pdf: true,
  });
  assert.equal(mdRef.doi, '10.1000/test');
  assert.equal(mdRef.verificationStatus, 'verified');
  assert.equal(mdRef.key, 'Santoso2025');
});

test('Compiled Google Scholar MCP server responds to MCP stdio listTools()', async () => {
  const serverPath = path.resolve('dist-mcp/google-scholar/server.js');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
  });
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      'get_author_info',
      'search_google_scholar_advanced',
      'search_google_scholar_key_words',
    ]);
  } finally {
    await client.close();
  }
});

test('Compiled Mendeley MCP server responds to MCP stdio listTools() & listResources()', async () => {
  const serverPath = path.resolve('dist-mcp/mendeley/server.js');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
  });
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const toolNames = new Set(tools.map((t) => t.name));
    assert.equal(toolNames.size, 20);
    assert.ok(toolNames.has('mendeley_search_library'));
    assert.ok(toolNames.has('mendeley_export_bibtex'));
    assert.ok(toolNames.has('mendeley_get_document_text'));
    assert.ok(toolNames.has('mendeley_search_document_text'));

    const { resources } = await client.listResources();
    const uris = resources.map((r) => r.uri).sort();
    assert.deepEqual(uris, ['mendeley://library/folders', 'mendeley://library/recent']);
  } finally {
    await client.close();
  }
});

test('AI Rewriter prompt builder, output cleaner, and HTML converter work accurately', () => {
  const { systemPrompt, userPrompt } = buildRewritePrompts({
    text: 'Di era digital yang terus berkembang, sistem ini memainkan peran krusial [@Santoso2023].',
    mode: 'anti_slop',
    provider: 'gemini',
    documentType: 'Skripsi / Tesis',
    diagnosticContext: {
      title: 'Klise Pembuka AI (ID)',
      message: 'Hindari frasa klise pembuka.',
      surroundingContext: 'Di era digital yang terus berkembang, sistem ini memainkan peran krusial.',
    },
  });
  assert.ok(systemPrompt.includes('[@Key]'));
  assert.ok(systemPrompt.includes('Skripsi / Tesis'));
  assert.ok(userPrompt.includes('Klise Pembuka AI'));

  const cleaned = cleanRewrittenOutput(
    '```\n"Sistem ini berdampak langsung pada efisiensi operasional [@Santoso2023]."\n```',
    'Di era digital yang terus berkembang...'
  );
  assert.equal(cleaned, 'Sistem ini berdampak langsung pada efisiensi operasional [@Santoso2023].');

  const ctx = extractSurroundingContext('Kalimat pertama. Target utama di sini. Kalimat akhir.', 17, 37, 10);
  assert.ok(ctx.includes('Target utama di sini'));

  const html = plainTextToParagraphsHtml('Paragraf 1 <uji>\n\nParagraf 2 & hasil');
  assert.equal(html, '<p>Paragraf 1 &lt;uji&gt;</p><p>Paragraf 2 &amp; hasil</p>');
  assert.equal(maskSecret('AIzaSyTestKey1234'), 'AIza••••1234');
});

test('Harvard, Chicago, Vancouver citation styles and BibTeX export roundtrip', () => {
  const ref = {
    id: 'r1',
    key: 'Santoso2024',
    authors: 'Santoso, B., & Wijaya, R.',
    year: '2024',
    title: 'Edge AI Systems',
    source: 'Jurnal Informatika',
    volume: '12(1)',
    pages: '10-20',
    doi: '10.1000/edge',
    type: 'journal' as const,
  };
  assert.ok(formatReferenceEntry(ref, 'Harvard').includes("'Edge AI Systems'"));
  assert.ok(formatReferenceEntry(ref, 'Chicago').includes('"Edge AI Systems."'));
  assert.ok(formatReferenceEntry(ref, 'Vancouver', 0).startsWith('1. '));
  assert.equal(formatInlineCitation('Santoso2024', [ref], 'Vancouver', ['Santoso2024']), '(1)');
  assert.equal(formatInlineCitation('Santoso2024', [ref], 'Chicago'), '(Santoso et al. 2024)');

  const bib = exportReferencesToBibTeX([ref]);
  const parsed = parseBibTeXMultiple(bib);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].key, 'Santoso2024');
  assert.equal(parsed[0].doi, '10.1000/edge');
});

test('Extended KBBI rules, custom dictionary, wall-of-text, readability, and similarity', () => {
  const longPara = Array.from({ length: 160 }, (_, i) => `kata${i}`).join(' ') + '.';
  const text = `Di apotik tersebut hirarki sistem silahkan diperiksa.\n${longPara}`;

  const rawRes = analyzeChapterText({
    chapterId: 'ch1',
    documentType: 'skripsi',
    plainText: text,
    references: [],
  });
  const ids = new Set(rawRes.diagnostics.map((d) => d.ruleId));
  assert.ok(ids.has('eyd-kbbi-apotik'));
  assert.ok(ids.has('eyd-kbbi-hirarki'));
  assert.ok(ids.has('style-long-paragraph'));
  assert.equal(rawRes.metrics.longParagraphCount, 1);
  assert.ok(rawRes.metrics.readabilityScore >= 5 && rawRes.metrics.readabilityScore <= 100);
  assert.ok(rawRes.metrics.fogIndex > 0);

  // Custom dictionary suppresses user-approved words
  const dictRes = analyzeChapterText({
    chapterId: 'ch1',
    documentType: 'skripsi',
    plainText: text,
    references: [],
    customDictionary: ['apotik', 'hirarki'],
  });
  const dictIds = new Set(dictRes.diagnostics.map((d) => d.ruleId));
  assert.ok(!dictIds.has('eyd-kbbi-apotik'));
  assert.ok(!dictIds.has('eyd-kbbi-hirarki'));

  // Local 5-gram similarity
  const sim = computeTextSimilarity(
    'Sistem komputasi tepi dapat menurunkan latensi inferensi model secara signifikan.',
    'Penelitian ini menunjukkan sistem komputasi tepi dapat menurunkan latensi inferensi model pada perangkat.'
  );
  assert.ok(sim.similarityPct >= 40);
  assert.ok(sim.sharedPhrases.length > 0);

  const cross = computeCrossChapterSimilarity([
    {
      id: 'c1',
      title: 'BAB I',
      kind: 'chapter',
      targetWords: 100,
      content: '<p>Sistem komputasi tepi dapat menurunkan latensi inferensi model secara signifikan.</p>',
    },
    {
      id: 'c2',
      title: 'BAB V',
      kind: 'chapter',
      targetWords: 100,
      content: '<p>Sistem komputasi tepi dapat menurunkan latensi inferensi model secara signifikan.</p>',
    },
  ]);
  assert.equal(cross.length, 1);
  assert.equal(cross[0].similarityPct, 100);
});

test('DOCX patcher patches headers, footnotes, and multi-occurrences cleanly', async () => {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    '<w:document><w:body><w:p><w:r><w:t>analisa pertama dan analisa kedua</w:t></w:r></w:p></w:body></w:document>'
  );
  zip.file(
    'word/header1.xml',
    '<w:hdr><w:p><w:r><w:t>Judul analisa resmi</w:t></w:r></w:p></w:hdr>'
  );
  zip.file(
    'word/footnotes.xml',
    '<w:footnotes><w:footnote><w:p><w:r><w:t>Catatan analisa kaki</w:t></w:r></w:p></w:footnote></w:footnotes>'
  );
  const base64 = arrayBufferToBase64(await zip.generateAsync({ type: 'arraybuffer' }));

  const { patchedBase64, appliedCount } = await applyPatchesToOriginalDocx(base64, [
    {
      id: 'p1',
      ruleId: 'eyd-analisa',
      title: 'KBBI',
      matchedText: 'analisa',
      suggestion: 'analisis',
      occurrenceIndex: -1, // patch ALL occurrences across document, header, and footnote!
    },
  ]);

  assert.equal(appliedCount, 4);
  const extracted = await extractPlainTextFromDocxBase64(patchedBase64);
  assert.ok(!extracted.includes('analisa'));
  assert.ok(extracted.includes('analisis pertama dan analisis kedua'));
  assert.ok(extracted.includes('Judul analisis resmi'));
  assert.ok(extracted.includes('Catatan analisis kaki'));
});

test('Offline ID/EN academic spellchecker detects real typos with high precision', () => {
  assert.equal(checkWordSpelling('penelitan')?.suggestion, 'penelitian');
  assert.equal(checkWordSpelling('dikembnagkan')?.suggestion, 'dikembangkan');
  assert.equal(checkWordSpelling('menganlisis')?.suggestion, 'menganalisis');
  assert.equal(checkWordSpelling('recieve')?.suggestion, 'receive');
  assert.equal(checkWordSpelling('teh')?.suggestion, 'the');

  // Valid words, acronyms, proper nouns, and custom dictionary entries must not false-positive
  assert.equal(checkWordSpelling('penelitian'), null);
  assert.equal(checkWordSpelling('IEEE'), null);
  assert.equal(checkWordSpelling('Bandung'), null);
  assert.equal(checkWordSpelling('penelitan', new Set(['penelitan'])), null);

  // Integrated inside analyzeChapterText
  const res = analyzeChapterText({
    chapterId: 'ch-spell',
    documentType: 'skripsi',
    plainText: 'Hasil penelitan ini telah dikembnagkan untuk menganlisis performa model.',
    references: [],
  });
  const spellDiags = res.diagnostics.filter((d) => d.ruleId === 'eyd-spell-typo');
  assert.ok(spellDiags.length >= 3);
});
