import React, { createContext, useContext, useEffect, useState } from 'react';
import type { DocumentLanguage, UiLanguage } from '../types/thesis';

const UI_LANG_STORAGE_KEY = 'antislop_ui_lang_v1';

export function loadUiLanguage(): UiLanguage {
  try {
    const raw = localStorage.getItem(UI_LANG_STORAGE_KEY);
    if (raw === 'en' || raw === 'id') return raw;
  } catch {
    // ignore storage errors
  }
  return 'id';
}

export function saveUiLanguage(lang: UiLanguage): void {
  try {
    localStorage.setItem(UI_LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export const UI_TRANSLATIONS = {
  id: {
    // Brand & App
    appSubtitle: 'Pemeriksa & Editor Dokumen',
    langSwitchTooltip: 'Ganti bahasa antarmuka (Indonesia / English). Pemeriksaan dokumen tetap otomatis mendeteksi bahasa isi dokumen.',

    // Top Menu Bar
    menuFile: 'File',
    menuEdit: 'Edit',
    menuView: 'Tampilan',
    menuInsert: 'Sisipkan',
    menuFormat: 'Format',
    menuTools: 'Alat & Add-on',

    // File menu
    fileNewBlank: 'Dokumen Baru (Kosong)',
    fileNewTemplate: 'Baru dari Template (12 Format)…',
    fileInsertDocHub: 'Masukkan / Buka Dokumen…',
    fileOpenNew: 'Buka File sebagai Dokumen Baru (.docx, .pdf, .txt, .md)…',
    fileImportActive: 'Sisipkan File ke Bagian Aktif (.docx, .pdf, .txt, .md)…',
    fileBatchAudit: 'Batch Audit Multi-Dokumen…',
    fileRestoreJson: 'Pulihkan Backup (.json)…',
    fileSaveSnapshot: 'Simpan Snapshot Versi',
    fileLocalBackup: 'Simpan Backup Lokal (~/.antislop-backups)',
    fileManageBackup: 'Kelola & Pulihkan Backup Lokal…',
    fileDownloadJson: 'Unduh Backup (.json)',
    fileExportDocx: 'Ekspor ke Word (.docx)',
    fileExportMd: 'Ekspor ke Markdown (.md)',
    fileExportTxt: 'Ekspor ke Teks Polos (.txt)',
    fileExportReport: 'Ekspor Laporan Audit Kualitas (.html)',
    filePrintPdf: 'Cetak / Simpan PDF…',
    fileResetDemo: 'Reset Dokumen Contoh',

    // Edit menu
    editUndo: 'Undo',
    editRedo: 'Redo',
    editFindReplace: 'Cari & Ganti…',
    editCopyClean: 'Salin Teks Bersih',
    editFixAll: 'Perbaiki Semua Otomatis ({count} isu)',
    editFixAllClean: 'Perbaiki Semua Otomatis (Bersih)',

    // View menu
    viewLeftPanel: 'Panel Kiri (Struktur & File)',
    viewRightPanel: 'Panel Kanan (Pemeriksa & Format)',
    viewZenMode: 'Mode Fokus (Zen Mode)',
    viewDarkMode: 'Mode Gelap (Dark Mode)',
    viewZoomIn: 'Perbesar Tampilan',
    viewZoomOut: 'Perkecil Tampilan',
    viewZoomReset: 'Reset Zoom (100%)',

    // Insert menu
    insertNewSection: 'Bagian / Bab Baru',
    insertTable: 'Tabel Inline (3×3)',
    insertDivider: 'Garis Pemisah (Kop / Bagian)',
    insertQuote: 'Kutipan Blok',
    insertMedia: 'Gambar / Tabel Terdaftar…',
    insertCitation: 'Sitasi / Referensi…',

    // Format menu
    fmtBold: 'Tebal',
    fmtItalic: 'Miring',
    fmtUnderline: 'Garis Bawah',
    fmtStrike: 'Coret (Strikethrough)',
    fmtHighlight: 'Sorot / Stabilo',
    fmtAlignLeft: 'Rata Kiri',
    fmtAlignCenter: 'Rata Tengah',
    fmtAlignRight: 'Rata Kanan',
    fmtAlignJustify: 'Rata Kiri-Kanan (Justify)',
    fmtClear: 'Bersihkan Format',
    fmtPageSetup: 'Pengaturan Halaman, Margin & Sampul…',

    // Tools menu
    toolsTemplates: 'Galeri Template Semua Dokumen…',
    toolsAddons: 'Manajer Add-on…',
    toolsAuditPanel: 'Panel Pemeriksa & Auto-Detect',
    toolsHumanizer: 'AI Humanizer / Paraphraser',
    toolsAlignment: 'Matriks Konsistensi Bab I ↔ V…',
    toolsSnapshots: 'Riwayat Versi & Diff Revisi…',
    toolsComments: 'Checklist Catatan Revisi & Komentar…',
    toolsStyleGuide: 'Custom Style Guide & Rule Pack Instansi…',
    toolsBatchAudit: 'Batch Audit Multi-Dokumen…',
    toolsTutorial: 'Panduan & Tutorial Penggunaan…',

    // Top bar quick pills
    btnGuide: 'Panduan',
    btnGuideTitle: 'Buka Panduan & Tutorial Interaktif (F1)',
    btnHumanizer: 'AI Humanizer',
    btnHumanizerTitle: 'Buka AI Humanizer / Paraphraser (Ctrl+Shift+H)',
    btnThemeLight: 'Beralih ke Mode Terang',
    btnThemeDark: 'Beralih ke Mode Gelap',
    btnInsertDoc: 'Masukkan Dokumen',
    btnInsertDocTitle: 'Buka file (.docx, .pdf, .txt, .md), tempel teks, atau pilih template (Ctrl+O)',

    // Sidebar
    sidebarSelectDoc: 'Pilih Dokumen / Proyek',
    sidebarNewProject: 'Buat Proyek Baru',
    sidebarDeleteProject: 'Hapus Proyek Aktif',
    sidebarNewProjectPlaceholder: 'Judul proyek baru...',
    sidebarSaveProject: 'Simpan Proyek',
    sidebarInsertDoc: 'Masukkan / Buka Dokumen',
    sidebarTemplatesAddons: 'Template & Add-on',
    sidebarAlignment: 'Bab I ↔ V',
    sidebarVersions: 'Versi ({count})',
    sidebarStructure: 'Struktur Bagian',
    sidebarImportTooltip: 'Masukkan / impor dokumen (.docx / .pdf / .txt / .md)',
    sidebarAddSectionTooltip: 'Tambah Bagian Baru',
    sidebarTotalWords: 'Total Naskah',
    sidebarWordsUnit: 'kata',
    sidebarExportDocx: 'Ekspor Dokumen (.docx)',
    sidebarExporting: 'Mengekspor…',
    sidebarPdf: 'PDF',
    sidebarBackup: 'Backup',
    sidebarRestore: 'Restore',
    sidebarResetDemo: 'Reset Dokumen Contoh',
    sidebarEditTitlePh: 'Judul (mis. BAB I)',
    sidebarEditSubPh: 'Subjudul (mis. PENDAHULUAN)',
    sidebarEditTarget: 'Target Kata',
    sidebarEditKind: 'Jenis Bagian',
    sidebarKindFront: 'Awal (Romawi)',
    sidebarKindChapter: 'Bab Utama',
    sidebarKindBack: 'Lampiran',
    btnCancel: 'Batal',
    btnSave: 'Simpan',

    // Header
    headerPreviewOriginal: 'Pratinjau Asli',
    headerFreeEdit: 'Sunting Bebas',
    headerZenExit: 'Keluar Zen',
    headerZenEnter: 'Zen',
    headerZenModeTitle: 'Mode Fokus (Zen)',
    headerDocLangTooltip: 'Bahasa isi dokumen terdeteksi otomatis. Semua pengecekan & saran perbaikan mengikuti bahasa dokumen ini.',
    headerDocLangId: 'Dok: ID',
    headerDocLangEn: 'Dok: EN',
    headerDocLangMixed: 'Dok: ID+EN',
    headerLoadingPreview: 'Memuat pratinjau DOCX…',
    saveStatusSavedLocal: 'Tersimpan lokal',
    saveStatusSaving: 'Menyimpan…',

    // Inspector Tabs
    tabAudit: 'Periksa',
    tabHumanizer: 'AI Humanizer',
    tabCitations: 'Sitasi',
    tabMedia: 'Media',
    tabFormat: 'Format',

    // Inspector Audit Section
    auditOriginalBannerTitle: 'Mode Periksa Non-Destruktif (File Asli Aman)',
    auditOriginalBannerBody: 'Perubahan belum mengubah file asli sampai Anda klik "Terapkan & Unduh .docx Asli".',
    auditQueuedPatches: '{count} perbaikan siap diterapkan',
    auditDetectedFormat: 'Format Terdeteksi',
    auditDocLanguage: 'Bahasa Dokumen',
    auditDocLangAutoNote: 'Auto-detect aktif — aturan & saran penggantian teks mengikuti bahasa dokumen.',
    auditScoreNatural: 'Naturalitas',
    auditScoreQuality: 'Skor Kualitas',
    auditScoreReadability: 'Keterbacaan',
    auditFixAllBtn: 'Perbaiki Semua ({count})',
    auditAnalyzing: 'Menganalisis dokumen…',
    auditCleanTitle: 'Dokumen Bersih!',
    auditCleanSubtitle: 'Tidak ada isu yang ditemukan pada kategori aktif.',
    auditApplyFix: 'Terapkan',
    auditQueueFix: 'Antrekan',
    auditIgnore: 'Abaikan',
    auditIgnoredCount: '{count} diabaikan',
    auditClearIgnored: 'Tampilkan lagi',
    auditCustomDict: 'Kamus Pribadi',
    auditAddWordPh: 'Tambah kata valid…',
    auditAddWordBtn: 'Tambah',
    auditCatSlop: 'AI-Slop',
    auditCatLinter: 'Bahasa & Ejaan',
    auditCatClaim: 'Klaim',
    auditCatCitation: 'Sitasi',
    auditCatStyle: 'Gaya & Tipografi',

    // Insert Document Modal
    insertModalTitle: 'Masukkan atau Buka Dokumen',
    insertModalSubtitle: 'Pilih cara tercepat memasukkan dokumen Anda — bahasa & format akan terdeteksi otomatis.',
    insertTabFile: 'Unggah / Buka File',
    insertTabPaste: 'Tempel Teks Langsung',
    insertTabTemplate: 'Template & Kosong',
    insertModeNewTitle: 'Buka sebagai Dokumen Baru',
    insertModeNewDesc: 'Mempertahankan tampilan asli .docx & membuat proyek terpisah.',
    insertModeActiveTitle: 'Sisipkan ke Bagian Aktif',
    insertModeActiveDesc: 'Mengganti isi bagian yang sedang dibuka untuk langsung diperiksa.',
    insertDropHeadline: 'Tarik & lepas file di sini, atau klik untuk memilih',
    insertDropSub: 'Mendukung .docx, .pdf (ekstraksi teks lokal), .txt, dan .md',
    insertBrowseBtn: 'Pilih File dari Komputer',
    insertPasteTitleLabel: 'Judul Dokumen (opsional)',
    insertPasteTitlePh: 'Misal: Abstrak Paper / Laporan Triwulan / Draft Artikel',
    insertPasteAreaLabel: 'Tempel atau ketik teks dokumen (Indonesia / English)',
    insertPasteAreaPh: 'Tempel paragraf atau seluruh naskah Anda di sini… AntiSlop Docs akan otomatis mendeteksi bahasa (ID/EN) dan memeriksa ejaan, tipografi, serta frasa AI-slop.',
    insertPasteSubmitNew: 'Buka & Periksa sebagai Dokumen Baru',
    insertPasteSubmitActive: 'Sisipkan ke Bagian Aktif & Periksa',
    insertTemplateBlankTitle: 'Dokumen Kosong Baru',
    insertTemplateBlankDesc: 'Mulai menulis dari halaman kosong dengan pemeriksaan real-time.',
    insertTemplateGalleryTitle: 'Buka Galeri 12 Template Dokumen',
    insertTemplateGalleryDesc: 'Skripsi, Makalah, Laporan, Proposal, Berita Acara, Surat Resmi, SOP, CV, dan lainnya.',
    insertBatchTitle: 'Batch Audit Banyak File Sekaligus',
    insertBatchDesc: 'Unggah beberapa file .docx/.pdf/.txt/.md untuk membandingkan skor kualitas dalam satu tabel.',
  },
  en: {
    // Brand & App
    appSubtitle: 'Document Checker & Editor',
    langSwitchTooltip: 'Switch interface language (Indonesian / English). Document checking always auto-detects the document content language.',

    // Top Menu Bar
    menuFile: 'File',
    menuEdit: 'Edit',
    menuView: 'View',
    menuInsert: 'Insert',
    menuFormat: 'Format',
    menuTools: 'Tools & Add-ons',

    // File menu
    fileNewBlank: 'New Blank Document',
    fileNewTemplate: 'New from Template (12 Formats)…',
    fileInsertDocHub: 'Insert / Open Document…',
    fileOpenNew: 'Open File as New Document (.docx, .pdf, .txt, .md)…',
    fileImportActive: 'Insert File into Active Section (.docx, .pdf, .txt, .md)…',
    fileBatchAudit: 'Batch Audit Multiple Documents…',
    fileRestoreJson: 'Restore Backup (.json)…',
    fileSaveSnapshot: 'Save Version Snapshot',
    fileLocalBackup: 'Save Local Backup (~/.antislop-backups)',
    fileManageBackup: 'Manage & Restore Local Backups…',
    fileDownloadJson: 'Download Backup (.json)',
    fileExportDocx: 'Export to Word (.docx)',
    fileExportMd: 'Export to Markdown (.md)',
    fileExportTxt: 'Export to Plain Text (.txt)',
    fileExportReport: 'Export Quality Audit Report (.html)',
    filePrintPdf: 'Print / Save as PDF…',
    fileResetDemo: 'Reset Sample Document',

    // Edit menu
    editUndo: 'Undo',
    editRedo: 'Redo',
    editFindReplace: 'Find & Replace…',
    editCopyClean: 'Copy Clean Text',
    editFixAll: 'Auto-Fix All ({count} issues)',
    editFixAllClean: 'Auto-Fix All (Clean)',

    // View menu
    viewLeftPanel: 'Left Panel (Structure & Files)',
    viewRightPanel: 'Right Panel (Inspector & Format)',
    viewZenMode: 'Focus Mode (Zen Mode)',
    viewDarkMode: 'Dark Mode',
    viewZoomIn: 'Zoom In',
    viewZoomOut: 'Zoom Out',
    viewZoomReset: 'Reset Zoom (100%)',

    // Insert menu
    insertNewSection: 'New Section / Chapter',
    insertTable: 'Inline Table (3×3)',
    insertDivider: 'Horizontal Divider',
    insertQuote: 'Block Quote',
    insertMedia: 'Registered Figure / Table…',
    insertCitation: 'Citation / Reference…',

    // Format menu
    fmtBold: 'Bold',
    fmtItalic: 'Italic',
    fmtUnderline: 'Underline',
    fmtStrike: 'Strikethrough',
    fmtHighlight: 'Highlight',
    fmtAlignLeft: 'Align Left',
    fmtAlignCenter: 'Align Center',
    fmtAlignRight: 'Align Right',
    fmtAlignJustify: 'Justify',
    fmtClear: 'Clear Formatting',
    fmtPageSetup: 'Page Setup, Margins & Cover…',

    // Tools menu
    toolsTemplates: 'All-Document Template Gallery…',
    toolsAddons: 'Add-on Manager…',
    toolsAuditPanel: 'Inspector & Auto-Detect Panel',
    toolsHumanizer: 'AI Humanizer / Paraphraser',
    toolsAlignment: 'Chapter I ↔ V Consistency Matrix…',
    toolsSnapshots: 'Version History & Revision Diff…',
    toolsComments: 'Revision Notes & Comments Checklist…',
    toolsStyleGuide: 'Custom Style Guide & Rule Packs…',
    toolsBatchAudit: 'Batch Audit Multiple Documents…',
    toolsTutorial: 'Guide & Interactive Tutorial…',

    // Top bar quick pills
    btnGuide: 'Guide',
    btnGuideTitle: 'Open Interactive Guide & Tutorial (F1)',
    btnHumanizer: 'AI Humanizer',
    btnHumanizerTitle: 'Open AI Humanizer / Paraphraser (Ctrl+Shift+H)',
    btnThemeLight: 'Switch to Light Mode',
    btnThemeDark: 'Switch to Dark Mode',
    btnInsertDoc: 'Insert Document',
    btnInsertDocTitle: 'Open a file (.docx, .pdf, .txt, .md), paste text, or pick a template (Ctrl+O)',

    // Sidebar
    sidebarSelectDoc: 'Select Document / Project',
    sidebarNewProject: 'Create New Project',
    sidebarDeleteProject: 'Delete Active Project',
    sidebarNewProjectPlaceholder: 'New project title...',
    sidebarSaveProject: 'Save Project',
    sidebarInsertDoc: 'Insert / Open Document',
    sidebarTemplatesAddons: 'Templates & Add-ons',
    sidebarAlignment: 'Ch. I ↔ V',
    sidebarVersions: 'Versions ({count})',
    sidebarStructure: 'Document Outline',
    sidebarImportTooltip: 'Insert / import document (.docx / .pdf / .txt / .md)',
    sidebarAddSectionTooltip: 'Add New Section',
    sidebarTotalWords: 'Total Words',
    sidebarWordsUnit: 'words',
    sidebarExportDocx: 'Export Document (.docx)',
    sidebarExporting: 'Exporting…',
    sidebarPdf: 'PDF',
    sidebarBackup: 'Backup',
    sidebarRestore: 'Restore',
    sidebarResetDemo: 'Reset Sample Document',
    sidebarEditTitlePh: 'Title (e.g. CHAPTER I)',
    sidebarEditSubPh: 'Subtitle (e.g. INTRODUCTION)',
    sidebarEditTarget: 'Word Target',
    sidebarEditKind: 'Section Type',
    sidebarKindFront: 'Front Matter (Roman)',
    sidebarKindChapter: 'Main Chapter',
    sidebarKindBack: 'Appendix',
    btnCancel: 'Cancel',
    btnSave: 'Save',

    // Header
    headerPreviewOriginal: 'Original Preview',
    headerFreeEdit: 'Free Edit',
    headerZenExit: 'Exit Zen',
    headerZenEnter: 'Zen',
    headerZenModeTitle: 'Focus Mode (Zen)',
    headerDocLangTooltip: 'Document content language is auto-detected. All checks and text replacements strictly follow the detected document language.',
    headerDocLangId: 'Doc: ID',
    headerDocLangEn: 'Doc: EN',
    headerDocLangMixed: 'Doc: ID+EN',
    headerLoadingPreview: 'Loading DOCX preview…',
    saveStatusSavedLocal: 'Saved locally',
    saveStatusSaving: 'Saving…',

    // Inspector Tabs
    tabAudit: 'Inspect',
    tabHumanizer: 'AI Humanizer',
    tabCitations: 'Citations',
    tabMedia: 'Media',
    tabFormat: 'Format',

    // Inspector Audit Section
    auditOriginalBannerTitle: 'Non-Destructive Check Mode (Original File Safe)',
    auditOriginalBannerBody: 'Changes will not touch your original file until you click "Apply & Download Original .docx".',
    auditQueuedPatches: '{count} fixes ready to apply',
    auditDetectedFormat: 'Detected Format',
    auditDocLanguage: 'Document Language',
    auditDocLangAutoNote: 'Auto-detect active — rules and text replacements match the document language.',
    auditScoreNatural: 'Naturalness',
    auditScoreQuality: 'Quality Score',
    auditScoreReadability: 'Readability',
    auditFixAllBtn: 'Fix All ({count})',
    auditAnalyzing: 'Analyzing document…',
    auditCleanTitle: 'Document Looks Clean!',
    auditCleanSubtitle: 'No issues found in the active categories.',
    auditApplyFix: 'Apply',
    auditQueueFix: 'Queue Fix',
    auditIgnore: 'Ignore',
    auditIgnoredCount: '{count} ignored',
    auditClearIgnored: 'Show all',
    auditCustomDict: 'Personal Dictionary',
    auditAddWordPh: 'Add valid word…',
    auditAddWordBtn: 'Add',
    auditCatSlop: 'AI-Slop',
    auditCatLinter: 'Language & Spelling',
    auditCatClaim: 'Claims',
    auditCatCitation: 'Citations',
    auditCatStyle: 'Style & Typography',

    // Insert Document Modal
    insertModalTitle: 'Insert or Open Document',
    insertModalSubtitle: 'Choose the fastest way to bring your document in — language & format are auto-detected.',
    insertTabFile: 'Upload / Open File',
    insertTabPaste: 'Paste Text Directly',
    insertTabTemplate: 'Templates & Blank',
    insertModeNewTitle: 'Open as New Document',
    insertModeNewDesc: 'Preserves original .docx layout & creates a separate project.',
    insertModeActiveTitle: 'Insert into Active Section',
    insertModeActiveDesc: 'Replaces the current section content for immediate checking.',
    insertDropHeadline: 'Drag & drop a file here, or click to browse',
    insertDropSub: 'Supports .docx, .pdf (offline text extraction), .txt, and .md',
    insertBrowseBtn: 'Browse File from Computer',
    insertPasteTitleLabel: 'Document Title (optional)',
    insertPasteTitlePh: 'e.g. Research Paper Abstract / Quarterly Report / Article Draft',
    insertPasteAreaLabel: 'Paste or type document text (English / Indonesian)',
    insertPasteAreaPh: 'Paste a paragraph or full draft here… AntiSlop Docs will automatically detect the language (EN/ID) and check spelling, typography, and AI-slop.',
    insertPasteSubmitNew: 'Open & Check as New Document',
    insertPasteSubmitActive: 'Insert into Active Section & Check',
    insertTemplateBlankTitle: 'New Blank Document',
    insertTemplateBlankDesc: 'Start writing on a clean page with real-time checking.',
    insertTemplateGalleryTitle: 'Browse 12 Document Templates',
    insertTemplateGalleryDesc: 'Thesis, Paper, Report, Proposal, Minutes, Official Letter, SOP, CV, and more.',
    insertBatchTitle: 'Batch Audit Multiple Files',
    insertBatchDesc: 'Upload several .docx/.pdf/.txt/.md files to compare quality scores in one table.',
  },
} as const;

export type TranslationKey = keyof typeof UI_TRANSLATIONS.id;

export function translate(
  lang: UiLanguage,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  let template: string = UI_TRANSLATIONS[lang]?.[key] ?? UI_TRANSLATIONS.id[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return template;
}

export function formatDocumentLanguageLabel(
  docLang: DocumentLanguage | undefined,
  uiLang: UiLanguage
): string {
  if (docLang === 'en') return uiLang === 'en' ? 'English' : 'Bahasa Inggris';
  if (docLang === 'mixed') return uiLang === 'en' ? 'Mixed (ID + EN)' : 'Campuran (ID + EN)';
  return uiLang === 'en' ? 'Indonesian' : 'Bahasa Indonesia';
}

interface LanguageContextValue {
  lang: UiLanguage;
  setLang: (lang: UiLanguage) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'id',
  setLang: () => {},
  t: (key, params) => translate('id', key, params),
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => loadUiLanguage());

  const setLang = (next: UiLanguage) => {
    setLangState(next);
    saveUiLanguage(next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = (key: TranslationKey, params?: Record<string, string | number>) =>
    translate(lang, key, params);

  return React.createElement(
    LanguageContext.Provider,
    { value: { lang, setLang, t } },
    children
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
