export type CitationStyle = 'APA' | 'IEEE';

export type ChapterKind = 'frontmatter' | 'chapter' | 'backmatter';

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
  fontFamily: 'Times New Roman' | 'Georgia' | 'Calibri';
  fontSizePt: number;
  lineSpacing: 1.5 | 2.0 | 1.15;
}

export interface ThesisDocument {
  id: string;
  updatedAt: string;
  metadata: ThesisMetadata;
  chapters: Chapter[];
  references: ReferenceItem[];
  figures: FigureItem[];
  ignoredDiagnostics?: string[]; // keys like "ruleId::matchedText"
}

export interface ThesisProjectSummary {
  id: string;
  title: string;
  author: string;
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
  slopCount: number;
  linterCount: number;
  citationErrorCount: number;
  claimWarningCount: number;
  citedKeys: string[];
  orphanCitations: string[];
  uncitedReferences: string[];
}

export interface AnalysisResult {
  chapterId: string;
  diagnostics: DiagnosticItem[];
  metrics: AnalysisMetrics;
  durationMs: number;
}
