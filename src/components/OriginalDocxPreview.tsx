import React, { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import {
  ShieldCheck,
  CheckCheck,
  Download,
  RotateCcw,
  Pencil,
  ZoomIn,
  ZoomOut,
  FileUp,
} from 'lucide-react';
import { PendingDocxPatch } from '../types/thesis';
import { base64ToArrayBuffer } from '../utils/docxPatcher';

interface OriginalDocxPreviewProps {
  originalDocxBase64: string;
  fileName: string;
  pendingPatches: PendingDocxPatch[];
  wordCount: number;
  diagnosticCount: number;
  isApplying: boolean;
  onApplyAndDownloadOriginal: () => void;
  onClearPendingPatches: () => void;
  onSwitchToEditor: () => void;
  onDropDocumentFile: (file: File) => void;
}

export const OriginalDocxPreview: React.FC<OriginalDocxPreviewProps> = ({
  originalDocxBase64,
  fileName,
  pendingPatches,
  wordCount,
  diagnosticCount,
  isApplying,
  onApplyAndDownloadOriginal,
  onClearPendingPatches,
  onSwitchToEditor,
  onDropDocumentFile,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoomPct, setZoomPct] = useState(95);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !originalDocxBase64) return;
    let cancelled = false;
    setRenderError(null);
    el.innerHTML = '';

    const buffer = base64ToArrayBuffer(originalDocxBase64);
    renderAsync(buffer, el, undefined, {
      className: 'antislop-docx-page',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      useBase64URL: true,
    }).catch((err) => {
      if (!cancelled) {
        setRenderError(
          err instanceof Error ? err.message : 'Gagal merender pratinjau fisik .docx'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [originalDocxBase64]);

  return (
    <div
      className="flex flex-col h-full min-h-0 relative bg-[#E9EEF6]"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && /\.(docx|txt|md)$/i.test(file.name)) {
          onDropDocumentFile(file);
        }
      }}
    >
      {isDragging && (
        <div className="no-print absolute inset-0 z-40 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white rounded-3xl border-2 border-dashed border-[#1A73E8] px-8 py-6 text-center shadow-2xl">
            <FileUp className="w-8 h-8 text-[#1A73E8] mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-900">
              Lepaskan file untuk diperiksa tanpa merusak layout asli
            </div>
            <div className="text-xs text-slate-500 mt-1">Mendukung .docx, .txt, dan .md</div>
          </div>
        </div>
      )}

      {/* Material 3 Non-Destructive Protection Banner */}
      <div className="no-print px-4 py-2.5 bg-[#EDF2FA] border-b border-[#D3E3FD] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#D3E3FD] text-[#0B57D0] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#041E49] truncate">
              Mode Pratinjau Fisik Asli (Non-Destruktif) — {fileName}
            </div>
            <div className="text-[11px] text-[#444746]">
              Logo, tata letak, margin, dan tabel asli dipertahankan 100%. Klik perbaikan di panel kanan untuk mengantrekan patch.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pendingPatches.length > 0 && (
            <>
              <button
                type="button"
                onClick={onClearPendingPatches}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-[#DDE3EA] text-[#444746] text-[11px] font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Batal ({pendingPatches.length})
              </button>
              <button
                type="button"
                disabled={isApplying}
                onClick={onApplyAndDownloadOriginal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 text-white text-[11px] font-semibold shadow-xs cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {isApplying
                  ? 'Menerapkan Patch…'
                  : `Terapkan ${pendingPatches.length} Perbaikan & Unduh DOCX Asli`}
              </button>
            </>
          )}

          {pendingPatches.length === 0 && (
            <button
              type="button"
              onClick={onApplyAndDownloadOriginal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-[#DDE3EA] text-[#1F1F1F] text-[11px] font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0B57D0]" />
              Unduh DOCX Asli
            </button>
          )}

          <button
            type="button"
            onClick={onSwitchToEditor}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#D3E3FD] hover:bg-[#C2D7FC] text-[#041E49] text-[11px] font-semibold cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Sunting Bebas
          </button>
        </div>
      </div>

      {/* Faithful DOCX Canvas */}
      <div className="flex-1 overflow-auto p-6">
        {renderError ? (
          <div className="max-w-lg mx-auto bg-white rounded-2xl border border-red-200 p-6 text-center shadow-xs">
            <div className="text-sm font-semibold text-red-700">
              Gagal menampilkan pratinjau fisik .docx
            </div>
            <p className="text-xs text-slate-600 mt-1">{renderError}</p>
            <button
              type="button"
              onClick={onSwitchToEditor}
              className="mt-3 px-4 py-1.5 rounded-full bg-[#0B57D0] text-white text-xs font-medium cursor-pointer"
            >
              Buka di Mode Editor
            </button>
          </div>
        ) : (
          <div
            style={{
              transform: zoomPct !== 100 ? `scale(${zoomPct / 100})` : undefined,
              transformOrigin: 'top center',
            }}
            className="mx-auto transition-transform"
          >
            <div ref={containerRef} className="docx-preview-host" />
          </div>
        )}
      </div>

      {/* Material 3 + LibreOffice Status Bar */}
      <footer className="no-print h-7 shrink-0 px-3 bg-[#F0F4F9] border-t border-[#DDE3EA] flex items-center justify-between text-[11px] text-[#444746] select-none">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-semibold text-[#1F1F1F] truncate">{fileName}</span>
          <span className="text-slate-300">|</span>
          <span className="font-mono">{wordCount.toLocaleString('id-ID')} kata</span>
          <span className="hidden md:inline text-[#0B57D0] font-medium">
            Fisik Asli Terlindungi
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {pendingPatches.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#D3E3FD] text-[#041E49] text-[10px] font-semibold">
              {pendingPatches.length} siap diterapkan
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
              diagnosticCount === 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {diagnosticCount === 0 ? 'Bersih' : `${diagnosticCount} temuan`}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(70, z - 10))}
              className="p-0.5 rounded-full hover:bg-slate-200/80 cursor-pointer"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="font-mono text-[10px] w-8 text-center">{zoomPct}%</span>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(130, z + 10))}
              className="p-0.5 rounded-full hover:bg-slate-200/80 cursor-pointer"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
