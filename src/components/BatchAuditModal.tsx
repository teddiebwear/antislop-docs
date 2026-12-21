import React, { useRef, useState } from 'react';
import {
  X,
  FolderSearch,
  Upload,
  Download,
  ExternalLink,
  Loader2,
  Trash2,
} from 'lucide-react';
import { saveAs } from 'file-saver';
import type { Chapter, CustomStyleRule } from '../types/thesis';
import { importDocxFile } from '../utils/importDocx';
import { detectDocumentFormat, DOCUMENT_TYPE_REGISTRY } from '../engine/detector';
import { analyzeChapterText } from '../engine/analyzer';
import { htmlToPlainText } from '../utils/diff';

interface BatchAuditRow {
  id: string;
  file: File;
  fileName: string;
  detectedFormat: string;
  confidence: number;
  wordCount: number;
  naturalnessScore: number;
  academicScore: number;
  readabilityScore: number;
  slopCount: number;
  linterCount: number;
  totalIssues: number;
  error?: string;
}

interface BatchAuditModalProps {
  customDictionary: string[];
  customRules: CustomStyleRule[];
  onOpenFileInWorkspace: (file: File) => void;
  onClose: () => void;
}

export const BatchAuditModal: React.FC<BatchAuditModalProps> = ({
  customDictionary,
  customRules,
  onOpenFileInWorkspace,
  onClose,
}) => {
  const [rows, setRows] = useState<BatchAuditRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      /\.(docx|pdf|txt|md)$/i.test(f.name)
    );
    if (files.length === 0) return;

    setIsProcessing(true);
    const newRows: BatchAuditRow[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgressText(`Memeriksa ${i + 1}/${files.length}: ${file.name}…`);
      try {
        const imported = await importDocxFile(file);
        const cleanTitle = file.name.replace(/\.(docx|pdf|txt|md)$/i, '');
        const tempCh: Chapter = {
          id: `batch-${i}`,
          title: cleanTitle,
          kind: 'chapter',
          targetWords: 500,
          content: imported.html,
        };
        const detected = detectDocumentFormat([tempCh], cleanTitle);
        const plain = imported.plainText || htmlToPlainText(imported.html);
        const analysis = analyzeChapterText({
          chapterId: tempCh.id,
          chapterTitle: cleanTitle,
          documentType: detected.detectedType,
          plainText: plain,
          references: [],
          figures: [],
          customDictionary,
          customRules,
        });

        newRows.push({
          id: `${file.name}-${Date.now()}-${i}`,
          file,
          fileName: file.name,
          detectedFormat: DOCUMENT_TYPE_REGISTRY[detected.detectedType].shortLabel,
          confidence: detected.confidence,
          wordCount: analysis.metrics.wordCount,
          naturalnessScore: analysis.metrics.naturalnessScore,
          academicScore: analysis.metrics.academicScore,
          readabilityScore: analysis.metrics.readabilityScore,
          slopCount: analysis.metrics.slopCount,
          linterCount: analysis.metrics.linterCount,
          totalIssues: analysis.diagnostics.length,
        });
      } catch (err) {
        newRows.push({
          id: `${file.name}-${Date.now()}-${i}`,
          file,
          fileName: file.name,
          detectedFormat: 'Gagal',
          confidence: 0,
          wordCount: 0,
          naturalnessScore: 0,
          academicScore: 0,
          readabilityScore: 0,
          slopCount: 0,
          linterCount: 0,
          totalIssues: 0,
          error: err instanceof Error ? err.message : 'Gagal membaca file',
        });
      }
    }

    setRows((prev) => [...newRows, ...prev]);
    setIsProcessing(false);
    setProgressText('');
  };

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const header = [
      'Nama File',
      'Format Terdeteksi',
      'Keyakinan (%)',
      'Jumlah Kata',
      'Skor Kealamian',
      'Skor Kualitas',
      'Skor Keterbacaan',
      'AI-Slop',
      'EYD/KBBI',
      'Total Temuan',
      'Status',
    ];
    const csvLines = [
      header.join(','),
      ...rows.map((r) => {
        const status = r.error
          ? `Error: ${r.error}`
          : r.totalIssues === 0
            ? 'Siap Kirim'
            : r.totalIssues <= 5
              ? 'Revisi Ringan'
              : 'Perlu Perbaikan';
        return [
          `"${r.fileName.replace(/"/g, '""')}"`,
          `"${r.detectedFormat}"`,
          r.confidence,
          r.wordCount,
          r.naturalnessScore,
          r.academicScore,
          r.readabilityScore,
          r.slopCount,
          r.linterCount,
          r.totalIssues,
          `"${status}"`,
        ].join(',');
      }),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    saveAs(blob, `rekap-batch-audit-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-[#DDE3EA] max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDE3EA] flex items-center justify-between bg-[#F7F9FC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0B57D0] text-white flex items-center justify-center">
              <FolderSearch className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1F1F1F]">
                Batch Audit Multi-Dokumen
              </h2>
              <p className="text-xs text-[#5F6368]">
                Periksa banyak file (.docx, .pdf, .txt, .md) sekaligus untuk membandingkan skor kealamian, EYD, dan format.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dropzone & Actions */}
        <div className="p-5 border-b border-[#DDE3EA] bg-[#F7F9FC]/60">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".docx,.pdf,.txt,.md"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void processFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files) void processFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-[#A8C7FA] hover:border-[#0B57D0] bg-white rounded-2xl p-5 text-center cursor-pointer transition-colors"
          >
            {isProcessing ? (
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#0B57D0]">
                <Loader2 className="w-4 h-4 animate-spin" />
                {progressText}
              </div>
            ) : (
              <>
                <Upload className="w-6 h-6 text-[#0B57D0] mx-auto mb-1.5" />
                <div className="text-xs font-bold text-[#1F1F1F]">
                  Klik atau seret banyak file ke sini (.docx, .pdf, .txt, .md)
                </div>
                <div className="text-[11px] text-[#5F6368] mt-0.5">
                  Seluruh pemeriksaan berjalan 100% lokal di perangkat Anda
                </div>
              </>
            )}
          </div>

          {rows.length > 0 && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-700">
                Hasil Pemeriksaan ({rows.length} dokumen)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRows([])}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-stone-200 text-[11px] text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Bersihkan Daftar
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Rekap (.csv)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Results Table */}
        <div className="flex-1 overflow-auto p-5">
          {rows.length === 0 ? (
            <div className="py-12 text-center text-xs text-stone-400">
              Belum ada dokumen yang dimasukkan. Pilih beberapa file di atas untuk memulai Batch Audit.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#EDF2FA] text-[#041E49] text-left">
                  <th className="p-2.5 rounded-tl-lg">Dokumen</th>
                  <th className="p-2.5">Format</th>
                  <th className="p-2.5 text-right">Kata</th>
                  <th className="p-2.5 text-center">Kealamian</th>
                  <th className="p-2.5 text-center">Kualitas</th>
                  <th className="p-2.5 text-center">AI-Slop</th>
                  <th className="p-2.5 text-center">EYD</th>
                  <th className="p-2.5 text-center">Total Isu</th>
                  <th className="p-2.5 rounded-tr-lg text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-stone-50">
                    <td className="p-2.5 font-semibold text-stone-900 max-w-56 truncate">
                      {r.fileName}
                      {r.error && (
                        <div className="text-[10px] text-red-600 font-normal">
                          {r.error}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded-full bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold">
                        {r.detectedFormat}
                      </span>
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {r.wordCount.toLocaleString('id-ID')}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold">
                      {r.naturalnessScore}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold">
                      {r.academicScore}
                    </td>
                    <td className="p-2.5 text-center font-mono text-red-600">
                      {r.slopCount}
                    </td>
                    <td className="p-2.5 text-center font-mono text-amber-700">
                      {r.linterCount}
                    </td>
                    <td className="p-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          r.error
                            ? 'bg-red-100 text-red-700'
                            : r.totalIssues === 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.error ? 'Gagal' : `${r.totalIssues} temuan`}
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      {!r.error && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenFileInWorkspace(r.file);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-[10px] font-semibold cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Buka
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
