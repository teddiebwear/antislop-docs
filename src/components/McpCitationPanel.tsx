import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  KeyRound,
  Library,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  UserSearch,
  FileDown,
  CloudUpload,
  Highlighter,
  FileSearch,
} from 'lucide-react';
import type { ReferenceItem } from '../types/thesis';
import { parseBibTeXMultiple } from '../utils/citations';
import { computeTextSimilarity } from '../utils/similarity';
import {
  addDocumentToMendeleyApi,
  exportMendeleyBibtexApi,
  getMendeleyAnnotationsApi,
  getMendeleyDocumentTextApi,
  getMendeleyStatusApi,
  getScholarAuthorApi,
  listMendeleyDocumentsApi,
  listMendeleyFoldersApi,
  logoutMendeleyApi,
  MendeleyAnnotationItem,
  MendeleyCatalogItem,
  MendeleyDocumentSummary,
  MendeleyFolderItem,
  MendeleyStatusResponse,
  mendeleyToReference,
  saveMendeleyTokenApi,
  ScholarArticleResult,
  scholarArticleToReference,
  ScholarAuthorResult,
  searchGoogleScholarApi,
  searchMendeleyCatalogApi,
  searchMendeleyLibraryApi,
  startMendeleyOAuthApi,
} from '../utils/mcpClient';

interface McpCitationPanelProps {
  mode: 'scholar' | 'mendeley';
  onAddReference: (ref: ReferenceItem) => void;
  onAddReferencesBatch: (refs: ReferenceItem[]) => void;
  activeChapterPlainText?: string;
  onInsertTextIntoEditor?: (text: string) => void;
  autoSearchRequest?: {
    query: string;
    target: 'scholar' | 'mendeley';
    nonce: number;
  } | null;
}

export const McpCitationPanel: React.FC<McpCitationPanelProps> = ({
  mode,
  onAddReference,
  onAddReferencesBatch,
  activeChapterPlainText = '',
  onInsertTextIntoEditor,
  autoSearchRequest,
}) => {
  // --- Google Scholar state ---
  const [scholarSubTab, setScholarSubTab] = useState<'papers' | 'author'>('papers');
  const [scholarQuery, setScholarQuery] = useState('');
  const [scholarAuthorFilter, setScholarAuthorFilter] = useState('');
  const [scholarYearStart, setScholarYearStart] = useState('');
  const [scholarYearEnd, setScholarYearEnd] = useState('');
  const [scholarLimit, setScholarLimit] = useState(5);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [scholarLoading, setScholarLoading] = useState(false);
  const [scholarError, setScholarError] = useState('');
  const [scholarResults, setScholarResults] = useState<ScholarArticleResult[]>([]);
  const [authorQuery, setAuthorQuery] = useState('');
  const [authorProfile, setAuthorProfile] = useState<ScholarAuthorResult | null>(null);
  const [addedKeys, setAddedKeys] = useState<Record<string, boolean>>({});

  // --- Mendeley state ---
  const [mendeleyStatus, setMendeleyStatus] = useState<MendeleyStatusResponse | null>(null);
  const [mendeleyChecking, setMendeleyChecking] = useState(false);
  const [mendeleyError, setMendeleyError] = useState('');
  const [mendeleyMessage, setMendeleyMessage] = useState('');

  // Mendeley Auth setup form
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [manualRefreshToken, setManualRefreshToken] = useState('');
  const [showManualToken, setShowManualToken] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Mendeley Library / Catalog
  const [mendeleyTab, setMendeleyTab] = useState<'library' | 'catalog'>('library');
  const [folders, setFolders] = useState<MendeleyFolderItem[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryDocs, setLibraryDocs] = useState<MendeleyDocumentSummary[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [folderExporting, setFolderExporting] = useState(false);

  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<MendeleyCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [savingToMendeleyKey, setSavingToMendeleyKey] = useState<string | null>(null);

  // Mendeley PDF Annotations & PDF Similarity per document
  const [annotationsByDoc, setAnnotationsByDoc] = useState<
    Record<string, { loading: boolean; items: MendeleyAnnotationItem[]; error?: string }>
  >({});
  const [pdfSimByDoc, setPdfSimByDoc] = useState<
    Record<string, { loading: boolean; pct?: number; phrase?: string; error?: string }>
  >({});
  const handledAutoSearchNonceRef = React.useRef<number>(0);

  // Auto-trigger search when invoked from Claim Radar ("Cari Sumber")
  useEffect(() => {
    if (!autoSearchRequest || autoSearchRequest.nonce === handledAutoSearchNonceRef.current) return;
    if (autoSearchRequest.target !== mode) return;
    handledAutoSearchNonceRef.current = autoSearchRequest.nonce;

    if (mode === 'scholar') {
      setScholarSubTab('papers');
      setScholarQuery(autoSearchRequest.query);
      setScholarLoading(true);
      setScholarError('');
      void searchGoogleScholarApi({ query: autoSearchRequest.query, numResults: 5 })
        .then((res) => {
          setScholarResults(res);
          if (res.length === 0) setScholarError('Tidak ditemukan artikel untuk klaim tersebut.');
        })
        .catch((err) => setScholarError(err instanceof Error ? err.message : String(err)))
        .finally(() => setScholarLoading(false));
    } else if (mode === 'mendeley') {
      setMendeleyTab('library');
      setLibraryQuery(autoSearchRequest.query);
      if (mendeleyStatus?.configured) {
        setLibraryLoading(true);
        void searchMendeleyLibraryApi({ query: autoSearchRequest.query, limit: 20 })
          .then(setLibraryDocs)
          .catch((err) => setMendeleyError(err instanceof Error ? err.message : String(err)))
          .finally(() => setLibraryLoading(false));
      }
    }
  }, [autoSearchRequest, mode, mendeleyStatus?.configured]);

  const handleLoadAnnotations = async (docId: string) => {
    setAnnotationsByDoc((p) => ({ ...p, [docId]: { loading: true, items: [] } }));
    try {
      const items = await getMendeleyAnnotationsApi(docId, 30);
      setAnnotationsByDoc((p) => ({ ...p, [docId]: { loading: false, items } }));
    } catch (err) {
      setAnnotationsByDoc((p) => ({
        ...p,
        [docId]: {
          loading: false,
          items: [],
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  };

  const handleCheckPdfSimilarity = async (docId: string) => {
    setPdfSimByDoc((p) => ({ ...p, [docId]: { loading: true } }));
    try {
      const res = await getMendeleyDocumentTextApi(docId);
      if (!res.fileAvailable || !res.text) {
        setPdfSimByDoc((p) => ({
          ...p,
          [docId]: { loading: false, error: 'PDF tidak memiliki lapisan teks.' },
        }));
        return;
      }
      const sim = computeTextSimilarity(activeChapterPlainText, res.text);
      setPdfSimByDoc((p) => ({
        ...p,
        [docId]: {
          loading: false,
          pct: sim.similarityPct,
          phrase: sim.sharedPhrases[0],
        },
      }));
    } catch (err) {
      setPdfSimByDoc((p) => ({
        ...p,
        [docId]: { loading: false, error: err instanceof Error ? err.message : String(err) },
      }));
    }
  };

  const loadMendeleyStatus = useCallback(async () => {
    setMendeleyChecking(true);
    setMendeleyError('');
    try {
      const status = await getMendeleyStatusApi();
      setMendeleyStatus(status);
      if (status.configured) {
        const [flds, docs] = await Promise.all([
          listMendeleyFoldersApi().catch(() => []),
          listMendeleyDocumentsApi({ limit: 25 }).catch(() => []),
        ]);
        setFolders(flds);
        setLibraryDocs(docs);
      }
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setMendeleyChecking(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'mendeley' && !mendeleyStatus && !mendeleyChecking) {
      void loadMendeleyStatus();
    }
  }, [mode, mendeleyStatus, mendeleyChecking, loadMendeleyStatus]);

  // --- Google Scholar handlers ---
  const handleScholarSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scholarQuery.trim()) return;
    setScholarLoading(true);
    setScholarError('');
    try {
      const ys = scholarYearStart.trim() ? Number.parseInt(scholarYearStart, 10) : undefined;
      const ye = scholarYearEnd.trim() ? Number.parseInt(scholarYearEnd, 10) : undefined;
      const results = await searchGoogleScholarApi({
        query: scholarQuery.trim(),
        author: scholarAuthorFilter.trim() || undefined,
        yearStart: Number.isFinite(ys) ? ys : undefined,
        yearEnd: Number.isFinite(ye) ? ye : undefined,
        numResults: scholarLimit,
      });
      setScholarResults(results);
      if (results.length === 0) {
        setScholarError('Tidak ditemukan artikel untuk kata kunci tersebut.');
      }
    } catch (err) {
      setScholarError(err instanceof Error ? err.message : String(err));
    } finally {
      setScholarLoading(false);
    }
  };

  const handleScholarAuthorSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorQuery.trim()) return;
    setScholarLoading(true);
    setScholarError('');
    setAuthorProfile(null);
    try {
      const profile = await getScholarAuthorApi(authorQuery.trim());
      setAuthorProfile(profile);
    } catch (err) {
      setScholarError(err instanceof Error ? err.message : String(err));
    } finally {
      setScholarLoading(false);
    }
  };

  const handleAddScholarArticle = (article: ScholarArticleResult, idx: number) => {
    const ref = scholarArticleToReference(article);
    onAddReference(ref);
    setAddedKeys((prev) => ({ ...prev, [`gs-${idx}-${article.Title}`]: true }));
  };

  const handleAddAuthorPublication = (
    pub: { title: string; year: string; citations: number },
    authorName: string
  ) => {
    const year = pub.year && /\d{4}/.test(pub.year) ? pub.year : String(new Date().getFullYear());
    const parts = authorName.trim().split(/\s+/);
    const last = (parts[parts.length - 1] ?? 'Author').replace(/[^A-Za-z0-9]/g, '');
    onAddReference({
      id: `ref-gsa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key: `${last || 'Author'}${year}`,
      authors: authorName,
      year,
      title: pub.title,
      source: 'Google Scholar',
      type: 'journal',
      verificationStatus: 'unverified',
    });
    setAddedKeys((prev) => ({ ...prev, [`gsa-${pub.title}`]: true }));
  };

  // --- Mendeley handlers ---
  const handleStartMendeleyOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim() || !clientSecret.trim()) return;
    setAuthBusy(true);
    setMendeleyError('');
    setMendeleyMessage('');
    try {
      const { authUrl } = await startMendeleyOAuthApi({
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim(),
      });
      window.open(authUrl, '_blank', 'noopener,noreferrer');
      setMendeleyMessage(
        'Tab login Mendeley telah dibuka. Setelah selesai mengizinkan aplikasi, klik "Periksa Status".'
      );
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveManualMendeleyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim() || !clientSecret.trim() || !manualRefreshToken.trim()) return;
    setAuthBusy(true);
    setMendeleyError('');
    try {
      await saveMendeleyTokenApi({
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim(),
        refreshToken: manualRefreshToken.trim(),
      });
      setManualRefreshToken('');
      setMendeleyMessage('Kredensial Mendeley tersimpan.');
      await loadMendeleyStatus();
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleMendeleyLogout = async () => {
    await logoutMendeleyApi();
    setMendeleyStatus({ configured: false, source: 'none' });
    setFolders([]);
    setLibraryDocs([]);
    setMendeleyMessage('Berhasil keluar dari Mendeley.');
  };

  const handleRefreshLibrary = async (folderIdOverride?: string) => {
    const folderId = folderIdOverride !== undefined ? folderIdOverride : selectedFolderId;
    setLibraryLoading(true);
    setMendeleyError('');
    try {
      const docs = libraryQuery.trim()
        ? await searchMendeleyLibraryApi({
            query: libraryQuery.trim(),
            folderId: folderId || undefined,
            limit: 30,
          })
        : await listMendeleyDocumentsApi({
            folderId: folderId || undefined,
            limit: 30,
          });
      setLibraryDocs(docs);
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setLibraryLoading(false);
    }
  };

  const handleImportFolderBibtex = async () => {
    if (!selectedFolderId) return;
    setFolderExporting(true);
    setMendeleyError('');
    setMendeleyMessage('');
    try {
      const bibtex = await exportMendeleyBibtexApi({ folderId: selectedFolderId });
      const parsed = parseBibTeXMultiple(bibtex);
      if (parsed.length === 0) {
        setMendeleyMessage('Tidak ada entri BibTeX pada folder ini.');
      } else {
        onAddReferencesBatch(
          parsed.map((r) => ({ ...r, verificationStatus: r.doi ? 'verified' : 'unverified' }))
        );
        setMendeleyMessage(`Berhasil mengimpor ${parsed.length} referensi dari folder Mendeley.`);
      }
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setFolderExporting(false);
    }
  };

  const handleSearchCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogQuery.trim()) return;
    setCatalogLoading(true);
    setMendeleyError('');
    try {
      const results = await searchMendeleyCatalogApi(catalogQuery.trim(), 15);
      setCatalogResults(results);
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleSaveCatalogItemToMendeley = async (item: MendeleyCatalogItem, key: string) => {
    if (!item.title) return;
    setSavingToMendeleyKey(key);
    setMendeleyError('');
    try {
      const authors = item.authors.map((a) => {
        const [last, first] = a.split(',').map((s) => s.trim());
        return { first_name: first || '', last_name: last || '' };
      });
      await addDocumentToMendeleyApi({
        title: item.title,
        authors,
        year: item.year ?? undefined,
        source: item.source ?? undefined,
        abstract: item.abstract ?? undefined,
        identifiers: item.identifiers ?? undefined,
      });
      setMendeleyMessage(`Disimpan ke pustaka Mendeley: "${item.title.slice(0, 50)}..."`);
    } catch (err) {
      setMendeleyError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingToMendeleyKey(null);
    }
  };

  // ==================== GOOGLE SCHOLAR UI ====================
  if (mode === 'scholar') {
    return (
      <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800">
            <GraduationCap className="w-3.5 h-3.5 text-sky-700" />
            Google Scholar MCP
          </span>
          <div className="flex rounded-md bg-stone-100 p-0.5">
            <button
              type="button"
              onClick={() => setScholarSubTab('papers')}
              className={`px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                scholarSubTab === 'papers' ? 'bg-stone-900 text-white' : 'text-stone-600'
              }`}
            >
              Artikel
            </button>
            <button
              type="button"
              onClick={() => setScholarSubTab('author')}
              className={`px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                scholarSubTab === 'author' ? 'bg-stone-900 text-white' : 'text-stone-600'
              }`}
            >
              Penulis
            </button>
          </div>
        </div>

        {scholarSubTab === 'papers' ? (
          <form onSubmit={handleScholarSearch} className="space-y-2">
            <input
              type="text"
              placeholder="Cari artikel (mis. large language models)..."
              value={scholarQuery}
              onChange={(e) => setScholarQuery(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
            />
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-[10px] text-stone-500 hover:text-stone-800 underline cursor-pointer"
            >
              {showAdvanced ? 'Sembunyikan filter lanjutan' : 'Filter lanjutan (penulis / tahun)'}
            </button>

            {showAdvanced && (
              <div className="space-y-1.5 p-2 rounded-lg bg-stone-50 border border-stone-200/80">
                <input
                  type="text"
                  placeholder="Nama penulis (opsional)"
                  value={scholarAuthorFilter}
                  onChange={(e) => setScholarAuthorFilter(e.target.value)}
                  className="w-full text-[11px] px-2 py-1 rounded border border-stone-200 bg-white"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    placeholder="Dari thn"
                    value={scholarYearStart}
                    onChange={(e) => setScholarYearStart(e.target.value)}
                    className="text-[11px] px-2 py-1 rounded border border-stone-200 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Sampai thn"
                    value={scholarYearEnd}
                    onChange={(e) => setScholarYearEnd(e.target.value)}
                    className="text-[11px] px-2 py-1 rounded border border-stone-200 bg-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={scholarLimit}
                    onChange={(e) =>
                      setScholarLimit(Math.max(1, Math.min(20, Number(e.target.value) || 5)))
                    }
                    title="Jumlah hasil"
                    className="text-[11px] px-2 py-1 rounded border border-stone-200 bg-white"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={scholarLoading}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              {scholarLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              {scholarLoading ? 'Mencari di Google Scholar…' : 'Cari di Google Scholar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleScholarAuthorSearch} className="space-y-2">
            <input
              type="text"
              placeholder="Nama penulis (mis. Geoffrey Hinton)..."
              value={authorQuery}
              onChange={(e) => setAuthorQuery(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded-md border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
            />
            <button
              type="submit"
              disabled={scholarLoading}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              {scholarLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserSearch className="w-3.5 h-3.5" />
              )}
              {scholarLoading ? 'Mengambil profil…' : 'Cari Profil Penulis'}
            </button>
          </form>
        )}

        {scholarError && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-900 leading-snug">
            {scholarError}
          </div>
        )}

        {/* Paper Results */}
        {scholarSubTab === 'papers' && scholarResults.length > 0 && (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {scholarResults.map((item, idx) => {
              const key = `gs-${idx}-${item.Title}`;
              const added = addedKeys[key];
              return (
                <div
                  key={key}
                  className="rounded-lg border border-stone-200 p-2 bg-stone-50/70 space-y-1"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="text-[11px] font-semibold text-stone-900 leading-snug">
                      {item.URL && item.URL !== 'No link available' ? (
                        <a
                          href={item.URL}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline inline-flex items-center gap-1"
                        >
                          {item.Title}
                          <ExternalLink className="w-2.5 h-2.5 shrink-0 text-stone-400" />
                        </a>
                      ) : (
                        item.Title
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddScholarArticle(item, idx)}
                      className={`shrink-0 inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        added
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-900 text-white hover:bg-stone-700'
                      }`}
                    >
                      {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      {added ? 'Ditambahkan' : 'Tambah'}
                    </button>
                  </div>
                  <div className="text-[10px] text-stone-500">{item.Authors}</div>
                  {item.Abstract && item.Abstract !== 'No abstract available' && (
                    <p className="text-[10px] text-stone-600 line-clamp-2">{item.Abstract}</p>
                  )}
                  {item.CitedBy !== undefined && (
                    <div className="text-[10px] font-mono text-sky-700">
                      Dikutip {item.CitedBy}×
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Author Profile Result */}
        {scholarSubTab === 'author' && authorProfile && (
          <div className="rounded-lg border border-stone-200 p-2.5 bg-stone-50/80 space-y-2">
            <div>
              <div className="text-xs font-bold text-stone-900">{authorProfile.name}</div>
              <div className="text-[10px] text-stone-600">{authorProfile.affiliation}</div>
              <div className="text-[10px] font-mono text-sky-700 mt-0.5">
                Total Sitasi: {authorProfile.citedby.toLocaleString()}
              </div>
            </div>
            {authorProfile.interests.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {authorProfile.interests.slice(0, 5).map((tag) => (
                  <span
                    key={tag}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            {authorProfile.publications.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-stone-200">
                <div className="text-[10px] font-semibold text-stone-700">Publikasi Teratas</div>
                {authorProfile.publications.map((pub) => {
                  const key = `gsa-${pub.title}`;
                  const added = addedKeys[key];
                  return (
                    <div
                      key={key}
                      className="flex items-start justify-between gap-1.5 bg-white p-1.5 rounded border border-stone-200/70"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-stone-800 leading-snug">
                          {pub.title}
                        </div>
                        <div className="text-[9px] text-stone-500 font-mono">
                          {pub.year} · {pub.citations} sitasi
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddAuthorPublication(pub, authorProfile.name)}
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          added
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-900 text-white hover:bg-stone-700'
                        }`}
                      >
                        {added ? '✓' : '+'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== MENDELEY UI ====================
  return (
    <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800">
          <Library className="w-3.5 h-3.5 text-rose-700" />
          Mendeley MCP
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void loadMendeleyStatus()}
            disabled={mendeleyChecking}
            title="Periksa status Mendeley"
            className="p-1 rounded hover:bg-stone-100 text-stone-500 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${mendeleyChecking ? 'animate-spin' : ''}`} />
          </button>
          {mendeleyStatus?.configured && (
            <button
              type="button"
              onClick={() => void handleMendeleyLogout()}
              title="Putuskan koneksi Mendeley"
              className="p-1 rounded hover:bg-red-50 text-stone-400 hover:text-red-600 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {mendeleyError && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-[11px] text-red-800 leading-snug">
          {mendeleyError}
        </div>
      )}

      {mendeleyMessage && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-[11px] text-emerald-900 leading-snug">
          {mendeleyMessage}
        </div>
      )}

      {mendeleyChecking && !mendeleyStatus ? (
        <div className="flex items-center justify-center gap-1.5 py-4 text-xs text-stone-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Memeriksa koneksi Mendeley…
        </div>
      ) : !mendeleyStatus?.configured ? (
        <div className="space-y-2">
          <p className="text-[11px] text-stone-600 leading-relaxed">
            Daftarkan aplikasi di{' '}
            <a
              href="https://dev.mendeley.com/myapps.html"
              target="_blank"
              rel="noreferrer"
              className="text-sky-700 underline font-medium"
            >
              dev.mendeley.com
            </a>{' '}
            dengan Redirect URL{' '}
            <code className="px-1 py-0.5 rounded bg-stone-100 text-[10px]">
              http://localhost:8585/callback
            </code>
            .
          </p>

          <form onSubmit={handleStartMendeleyOAuth} className="space-y-1.5">
            <input
              type="text"
              placeholder="Mendeley Client ID"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full text-xs font-mono px-2 py-1.5 rounded-md border border-stone-200"
            />
            <input
              type="password"
              placeholder="Mendeley Client Secret"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              className="w-full text-xs font-mono px-2 py-1.5 rounded-md border border-stone-200"
            />
            <button
              type="submit"
              disabled={authBusy || !clientId.trim() || !clientSecret.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              {authBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              Login Mendeley via Browser
            </button>
          </form>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowManualToken((v) => !v)}
              className="text-[10px] text-stone-500 hover:text-stone-800 underline cursor-pointer"
            >
              {showManualToken ? 'Tutup token manual' : 'Punya refresh token? Simpan manual'}
            </button>
            <button
              type="button"
              onClick={() => void loadMendeleyStatus()}
              className="text-[10px] font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Periksa Status
            </button>
          </div>

          {showManualToken && (
            <form onSubmit={handleSaveManualMendeleyToken} className="space-y-1.5 pt-1">
              <input
                type="password"
                placeholder="MENDELEY_REFRESH_TOKEN"
                value={manualRefreshToken}
                onChange={(e) => setManualRefreshToken(e.target.value)}
                className="w-full text-xs font-mono px-2 py-1.5 rounded-md border border-stone-200"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-medium cursor-pointer"
              >
                Simpan Token Mendeley
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Connected Banner */}
          <div className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[10px] text-emerald-900">
            <span className="truncate font-medium">
              Terhubung{mendeleyStatus.profileName ? `: ${mendeleyStatus.profileName}` : ''}
            </span>
            <span className="font-mono text-[9px] uppercase opacity-75">
              {mendeleyStatus.source}
            </span>
          </div>

          {/* Sub-tabs: Pustaka Saya / Katalog Global */}
          <div className="grid grid-cols-2 gap-1 bg-stone-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setMendeleyTab('library')}
              className={`py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                mendeleyTab === 'library' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
              }`}
            >
              Pustaka Saya
            </button>
            <button
              type="button"
              onClick={() => setMendeleyTab('catalog')}
              className={`py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                mendeleyTab === 'catalog' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
              }`}
            >
              Katalog 100M+
            </button>
          </div>

          {mendeleyTab === 'library' ? (
            <div className="space-y-2">
              {/* Folder Filter + Batch Import */}
              <div className="flex gap-1">
                <div className="relative flex-1">
                  <FolderOpen className="w-3 h-3 text-stone-400 absolute left-2 top-2 pointer-events-none" />
                  <select
                    value={selectedFolderId}
                    onChange={(e) => {
                      setSelectedFolderId(e.target.value);
                      void handleRefreshLibrary(e.target.value);
                    }}
                    className="w-full pl-6 pr-2 py-1 text-[11px] rounded-md border border-stone-200 bg-white"
                  >
                    <option value="">Semua Folder ({folders.length})</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedFolderId && (
                  <button
                    type="button"
                    disabled={folderExporting}
                    onClick={() => void handleImportFolderBibtex()}
                    title="Impor seluruh isi folder sebagai BibTeX ke Daftar Pustaka"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-semibold shrink-0 cursor-pointer"
                  >
                    {folderExporting ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileDown className="w-3 h-3" />
                    )}
                    Impor Folder
                  </button>
                )}
              </div>

              {/* Search Library */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRefreshLibrary();
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  placeholder="Cari di pustaka Mendeley..."
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  className="flex-1 text-xs px-2 py-1.5 rounded-md border border-stone-200"
                />
                <button
                  type="submit"
                  disabled={libraryLoading}
                  className="px-2.5 py-1.5 rounded-md bg-stone-900 hover:bg-stone-800 text-white text-xs cursor-pointer"
                >
                  {libraryLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                </button>
              </form>

              {/* Library Document List */}
              <div className="space-y-1.5 max-h-68 overflow-y-auto pr-0.5">
                {libraryDocs.length === 0 ? (
                  <div className="text-[11px] text-stone-500 text-center py-3">
                    {libraryLoading ? 'Memuat dokumen…' : 'Belum ada dokumen ditampilkan.'}
                  </div>
                ) : (
                  libraryDocs.map((doc) => {
                    const key = `md-lib-${doc.id}`;
                    const added = addedKeys[key];
                    return (
                      <div
                        key={doc.id}
                        className="rounded-lg border border-stone-200 p-2 bg-stone-50/70 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="text-[11px] font-semibold text-stone-900 leading-snug">
                            {doc.title}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onAddReference(mendeleyToReference(doc));
                              setAddedKeys((p) => ({ ...p, [key]: true }));
                            }}
                            className={`shrink-0 inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                              added
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-900 text-white hover:bg-stone-700'
                            }`}
                          >
                            {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            {added ? 'OK' : 'Tambah'}
                          </button>
                        </div>
                        <div className="text-[10px] text-stone-500">
                          {doc.authors.slice(0, 3).join('; ')}
                          {doc.year ? ` (${doc.year})` : ''}
                          {doc.source ? ` · ${doc.source}` : ''}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {doc.has_pdf && (
                            <span className="inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              PDF
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleLoadAnnotations(doc.id)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-stone-200 hover:bg-amber-50 text-[9px] font-medium text-stone-700 cursor-pointer"
                          >
                            <Highlighter className="w-2.5 h-2.5 text-amber-600" />
                            Highlight/Catatan
                          </button>
                          {doc.has_pdf && (
                            <button
                              type="button"
                              onClick={() => void handleCheckPdfSimilarity(doc.id)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-stone-200 hover:bg-sky-50 text-[9px] font-medium text-stone-700 cursor-pointer"
                            >
                              <FileSearch className="w-2.5 h-2.5 text-sky-600" />
                              Cek Kemiripan PDF
                            </button>
                          )}
                        </div>

                        {pdfSimByDoc[doc.id] && (
                          <div className="text-[9px] px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-900">
                            {pdfSimByDoc[doc.id].loading ? (
                              'Mengekstrak teks PDF & menghitung kemiripan…'
                            ) : pdfSimByDoc[doc.id].error ? (
                              pdfSimByDoc[doc.id].error
                            ) : (
                              <>
                                Kemiripan dengan bab aktif:{' '}
                                <strong>{pdfSimByDoc[doc.id].pct}%</strong>
                                {pdfSimByDoc[doc.id].phrase && (
                                  <div className="truncate opacity-80">
                                    “{pdfSimByDoc[doc.id].phrase}”
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {annotationsByDoc[doc.id] && (
                          <div className="rounded bg-amber-50/70 border border-amber-200 p-1.5 space-y-1 text-[9px]">
                            {annotationsByDoc[doc.id].loading ? (
                              <span className="text-stone-500">Memuat highlight & catatan…</span>
                            ) : annotationsByDoc[doc.id].error ? (
                              <span className="text-red-700">{annotationsByDoc[doc.id].error}</span>
                            ) : annotationsByDoc[doc.id].items.length === 0 ? (
                              <span className="text-stone-500">
                                Tidak ada highlight/catatan pada dokumen ini.
                              </span>
                            ) : (
                              annotationsByDoc[doc.id].items.slice(0, 5).map((ann, aIdx) => (
                                <div
                                  key={ann.id ?? aIdx}
                                  className="bg-white rounded p-1 border border-amber-200/70 space-y-0.5"
                                >
                                  <div className="flex items-center justify-between text-stone-500">
                                    <span className="uppercase font-semibold">{ann.type}</span>
                                    {ann.pages.length > 0 && (
                                      <span className="font-mono">hlm. {ann.pages.join(', ')}</span>
                                    )}
                                  </div>
                                  {ann.text && (
                                    <p className="text-stone-800 leading-snug">{ann.text}</p>
                                  )}
                                  {ann.text && onInsertTextIntoEditor && (
                                    <button
                                      type="button"
                                      onClick={() => onInsertTextIntoEditor(`"${ann.text}" `)}
                                      className="text-sky-700 hover:underline font-semibold cursor-pointer"
                                    >
                                      + Sisipkan ke Editor
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <form onSubmit={handleSearchCatalog} className="flex gap-1">
                <input
                  type="text"
                  placeholder="Cari di katalog global Mendeley..."
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  className="flex-1 text-xs px-2 py-1.5 rounded-md border border-stone-200"
                />
                <button
                  type="submit"
                  disabled={catalogLoading}
                  className="px-2.5 py-1.5 rounded-md bg-stone-900 hover:bg-stone-800 text-white text-xs cursor-pointer"
                >
                  {catalogLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                </button>
              </form>

              <div className="space-y-1.5 max-h-68 overflow-y-auto pr-0.5">
                {catalogResults.map((item, idx) => {
                  const key = `md-cat-${item.catalog_id ?? idx}`;
                  const added = addedKeys[key];
                  return (
                    <div
                      key={key}
                      className="rounded-lg border border-stone-200 p-2 bg-stone-50/70 space-y-1"
                    >
                      <div className="text-[11px] font-semibold text-stone-900 leading-snug">
                        {item.title ?? 'Tanpa Judul'}
                      </div>
                      <div className="text-[10px] text-stone-500">
                        {item.authors.slice(0, 3).join('; ')}
                        {item.year ? ` (${item.year})` : ''}
                        {item.source ? ` · ${item.source}` : ''}
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onAddReference(mendeleyToReference(item));
                            setAddedKeys((p) => ({ ...p, [key]: true }));
                          }}
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            added
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-900 text-white hover:bg-stone-700'
                          }`}
                        >
                          {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          {added ? 'Di Daftar Pustaka' : 'Ke Daftar Pustaka'}
                        </button>
                        <button
                          type="button"
                          disabled={savingToMendeleyKey === key}
                          onClick={() => void handleSaveCatalogItemToMendeley(item, key)}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-medium bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer"
                        >
                          {savingToMendeleyKey === key ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3 h-3" />
                          )}
                          Simpan Mendeley
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
