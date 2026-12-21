export type CitationStyle = 'APA' | 'IEEE' | 'Harvard' | 'Chicago' | 'Vancouver';

export type UiLanguage = 'id' | 'en';
export type DocumentLanguage = 'id' | 'en' | 'mixed';

export type ChapterKind = 'frontmatter' | 'chapter' | 'backmatter';

export type DocumentType =
  | 'skripsi'
  | 'makalah'
  | 'berita_acara'
  | 'notulen'
  | 'surat_resmi'
  | 'surat_lamaran'
  | 'proposal'
  | 'laporan'
  | 'cv'
  | 'sop'
  | 'kontrak'
  | 'umum';

export type AddonId =
  | 'templates'
  | 'autofix'
  | 'autodetect'
  | 'citations'
  | 'media'
  | 'alignment'
  | 'snapshots'
  | 'pomodoro';

export interface DocumentDetectionResult {
  detectedType: DocumentType;
  label: string;
  confidence: number; // 0-100
  matchedSignals: string[];
  missingExpectedSections: string[];
  secondBest?: { type: DocumentType; label: string; confidence: number };
}

export interface Chapter {
  id: string;
  title: string;
  subtitle?: string;
  kind: ChapterKind;
  content: string; // HTML stored from TipTap
  targetWords: number;
}

export type VerificationStatus = 'unverified' | 'verified' | 'not_found';

export interface ReferenceItem {
  id: string;
  key: string; // e.g. "Santoso2023"
  authors: string; // e.g. "Santoso, B., & Wijaya, R."
  year: string;
  title: string;
  source: string; // Journal / Publisher
  volume?: string;
  pages?: string;
  doi?: string;
  type: 'journal' | 'book' | 'conference' | 'website' | 'thesis';
  verificationStatus?: VerificationStatus;
}

export interface FigureItem {
  id: string;
  kind: 'figure' | 'table';
  chapterId: string;
  caption: string;
  imageDataUrl?: string; // optional base64 image for figures
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface ThesisMetadata {
  documentType: DocumentType;
  documentLabel?: string; // e.g. "SKRIPSI", "LAPORAN KERJA", "PROPOSAL", ""
  autoDetectFormat: boolean;
  includeCover: boolean;
  includeToc: boolean;
  includeBibliography: boolean;
  enabledAddons: AddonId[];
  title: string;
  author: string;
  nim: string;
  programStudy: string;
  faculty: string;
  university: string;
  year: string;
  advisor1: string;
  advisor2: string;
  citationStyle: CitationStyle;
  campusPreset?: string;
  marginsCm: {
    top: number;
    left: number;
    bottom: number;
    right: number;
  };
  fontFamily: 'Times New Roman' | 'Georgia' | 'Calibri' | 'Arial';
  fontSizePt: number;
  lineSpacing: 1.5 | 2.0 | 1.15 | 1.0;
}

export interface PendingDocxPatch {
  id: string;
  ruleId: string;
  title: string;
  matchedText: string;
  suggestion: string;
  occurrenceIndex?: number; // 0-based occurrence index; undefined = first match, -1 = all matches
}

export interface ReviewComment {
  id: string;
  chapterId: string;
  quotedText?: string;
  authorLabel: string; // e.g. "Dosen Pembimbing", "Atasan / Reviewer", "Catatan Pribadi"
  note: string;
  resolved: boolean;
  createdAt: string;
}

export interface CustomStyleRule {
  id: string;
  wrongTerm: string;
  preferredTerm: string;
  reason: string;
  caseSensitive?: boolean;
}

export interface CustomStylePack {
  id: string;
  name: string;
  institution: string;
  description: string;
  enabled: boolean;
  rules: CustomStyleRule[];
  requiredPhrases?: string[];
  formatPatch?: Partial<ThesisMetadata>;
}

export interface ThesisDocument {
  id: string;
  updatedAt: string;
  metadata: ThesisMetadata;
  chapters: Chapter[];
  references: ReferenceItem[];
  figures: FigureItem[];
  comments?: ReviewComment[];
  ignoredDiagnostics?: string[]; // keys like "ruleId::matchedText"
  originalDocxBase64?: string; // preserved original .docx binary for non-destructive checking
  originalFileName?: string;
  pendingPatches?: PendingDocxPatch[];
}

export interface ThesisProjectSummary {
  id: string;
  title: string;
  author: string;
  documentType: DocumentType;
  updatedAt: string;
  chapterCount: number;
}

export interface ThesisSnapshot {
  id: string;
  label: string;
  createdAt: string;
  totalWords: number;
  chapters: Chapter[];
}

export type DiagnosticCategory = 'slop' | 'linter' | 'citation' | 'claim' | 'style';
export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface DiagnosticItem {
  id: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  ruleId: string;
  title: string;
  message: string;
  matchedText: string;
  suggestion?: string;
  start: number; // character offset in plain text
  end: number;
}

export interface AnalysisMetrics {
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  avgSentenceLength: number;
  sentenceLengthStdDev: number;
  burstinessScore: number; // 0-100 (higher = more natural human variation)
  naturalnessScore: number; // 0-100 (higher = less AI-slop)
  academicScore: number; // 0-100
  lexicalDiversity: number; // 0-100% (unique meaningful words / total meaningful words)
  readabilityScore: number; // 0-100 (Flesch Reading Ease)
  readabilityLabel: string; // e.g. "Mudah", "Akademik Ideal", "Padat / Teknis"
  fogIndex: number; // Gunning Fog Index
  longParagraphCount: number; // Paragraphs > 150 words
  slopCount: number;
  linterCount: number;
  citationErrorCount: number;
  claimWarningCount: number;
  citedKeys: string[];
  orphanCitations: string[];
  uncitedReferences: string[];
  detectedLanguage?: DocumentLanguage;
  languageConfidence?: number; // 0-100
}

export interface AnalysisResult {
  chapterId: string;
  diagnostics: DiagnosticItem[];
  metrics: AnalysisMetrics;
  durationMs: number;
}
