import React from 'react';
import { X, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { AlignmentReport } from '../utils/alignment';

interface AlignmentModalProps {
  report: AlignmentReport;
  onClose: () => void;
  onJumpToChapter: (chapterId: string) => void;
}

export const AlignmentModal: React.FC<AlignmentModalProps> = ({
  report,
  onClose,
  onJumpToChapter,
}) => {
  const maxRows = Math.max(
    report.rumusanMasalah.length,
    report.tujuanPenelitian.length,
    report.kesimpulan.length,
    1
  );

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-5xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#F8F7F3]">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Matriks Konsistensi Bab I ↔ Bab V
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Pastikan setiap Rumusan Masalah selaras dengan Tujuan Penelitian dan terjawab di Kesimpulan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Banner */}
        <div className="px-6 pt-4">
          <div
            className={`rounded-xl border px-4 py-3 flex items-center gap-3 text-xs ${
              report.isAligned
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {report.isAligned ? (
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4.5 h-4.5 text-amber-600 shrink-0" />
            )}
            <span className="font-medium">{report.summary}</span>
          </div>
        </div>

        {/* 3-Column Matrix */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Column 1 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  1. Rumusan Masalah (Bab I)
                </span>
                {report.bab1Id && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToChapter(report.bab1Id!);
                      onClose();
                    }}
                    className="text-[11px] text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    Edit <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              {Array.from({ length: maxRows }).map((_, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs leading-relaxed min-h-[76px] ${
                    report.rumusanMasalah[idx]
                      ? 'bg-stone-50 border-stone-200 text-stone-800'
                      : 'bg-red-50/50 border-dashed border-red-200 text-red-500 italic'
                  }`}
                >
                  <span className="font-mono font-bold text-stone-400 mr-1.5">
                    #{idx + 1}
                  </span>
                  {report.rumusanMasalah[idx] ?? 'Belum ada poin rumusan masalah.'}
                </div>
              ))}
            </div>

            {/* Column 2 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  2. Tujuan Penelitian (Bab I)
                </span>
              </div>
              {Array.from({ length: maxRows }).map((_, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs leading-relaxed min-h-[76px] ${
                    report.tujuanPenelitian[idx]
                      ? 'bg-stone-50 border-stone-200 text-stone-800'
                      : 'bg-amber-50/50 border-dashed border-amber-200 text-amber-600 italic'
                  }`}
                >
                  <span className="font-mono font-bold text-stone-400 mr-1.5">
                    #{idx + 1}
                  </span>
                  {report.tujuanPenelitian[idx] ?? 'Belum ada poin tujuan yang sejajar.'}
                </div>
              ))}
            </div>

            {/* Column 3 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  3. Kesimpulan (Bab V)
                </span>
                {report.bab5Id && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToChapter(report.bab5Id!);
                      onClose();
                    }}
                    className="text-[11px] text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    Edit <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              {Array.from({ length: maxRows }).map((_, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs leading-relaxed min-h-[76px] ${
                    report.kesimpulan[idx]
                      ? 'bg-emerald-50/50 border-emerald-200 text-stone-800'
                      : 'bg-red-50/50 border-dashed border-red-200 text-red-500 italic'
                  }`}
                >
                  <span className="font-mono font-bold text-stone-400 mr-1.5">
                    #{idx + 1}
                  </span>
                  {report.kesimpulan[idx] ?? 'Rumusan masalah ini belum terjawab di Kesimpulan!'}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
