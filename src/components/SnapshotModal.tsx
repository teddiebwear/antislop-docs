import React, { useMemo, useState } from 'react';
import { X, Camera, RotateCcw, Trash2, GitCompare } from 'lucide-react';
import { Chapter, ThesisSnapshot } from '../types/thesis';
import { computeWordDiff, htmlToPlainText } from '../utils/diff';

interface SnapshotModalProps {
  snapshots: ThesisSnapshot[];
  currentChapter: Chapter;
  onSaveSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshot: ThesisSnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
  onClose: () => void;
}

export const SnapshotModal: React.FC<SnapshotModalProps> = ({
  snapshots,
  currentChapter,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onClose,
}) => {
  const [label, setLabel] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    snapshots[0]?.id ?? null
  );

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedId) ?? snapshots[0] ?? null,
    [snapshots, selectedId]
  );

  const diffTokens = useMemo(() => {
    if (!selectedSnapshot) return [];
    const oldCh = selectedSnapshot.chapters.find((c) => c.id === currentChapter.id);
    const oldText = oldCh ? htmlToPlainText(oldCh.content) : '';
    const newText = htmlToPlainText(currentChapter.content);
    return computeWordDiff(oldText, newText);
  }, [selectedSnapshot, currentChapter]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim() || `Revisi ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    onSaveSnapshot(trimmed);
    setLabel('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-5xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#F8F7F3]">
          <div className="flex items-center gap-2.5">
            <GitCompare className="w-5 h-5 text-stone-700" />
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Snapshot Versi & Diff “Revisi Dosen”
              </h2>
              <p className="text-xs text-stone-500">
                Bandingkan perubahan pada <strong>{currentChapter.title}</strong> dibanding snapshot tersimpan.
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

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left: Snapshot List & Create */}
          <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-stone-200 bg-[#FAF9F6] p-4 flex flex-col gap-3">
            <form onSubmit={handleSave} className="space-y-2">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Nama versi (mis. Draft Sempro)"
                className="w-full text-xs px-2.5 py-2 rounded-lg border border-stone-200 bg-white focus:outline-none focus:ring-1 focus:ring-stone-400"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Simpan Snapshot Saat Ini
              </button>
            </form>

            <div className="flex-1 overflow-y-auto space-y-1.5 pt-1">
              {snapshots.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-6">
                  Belum ada snapshot tersimpan. Simpan versi sebelum mulai revisi!
                </p>
              ) : (
                snapshots.map((snap) => {
                  const active = selectedSnapshot?.id === snap.id;
                  return (
                    <div
                      key={snap.id}
                      onClick={() => setSelectedId(snap.id)}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                        active
                          ? 'bg-white border-stone-400 shadow-xs'
                          : 'bg-white/60 border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-stone-900 truncate">
                          {snap.label}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSnapshot(snap.id);
                          }}
                          className="text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[10px] text-stone-500 mt-1 flex items-center justify-between">
                        <span>{new Date(snap.createdAt).toLocaleString('id-ID')}</span>
                        <span className="font-mono">{snap.totalWords} kata</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Diff Viewer */}
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
            {selectedSnapshot ? (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200">
                  <div className="text-xs text-stone-600">
                    Membandingkan <strong className="text-stone-900">{selectedSnapshot.label}</strong> →{' '}
                    <strong className="text-stone-900">Naskah Sekarang</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreSnapshot(selectedSnapshot);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Pulihkan Versi Ini
                  </button>
                </div>

                <div
                  className="text-sm leading-relaxed text-stone-800 whitespace-pre-wrap"
                  style={{ fontFamily: "'Newsreader', Georgia, serif" }}
                >
                  {diffTokens.map((tok, i) => {
                    if (tok.type === 'added') {
                      return (
                        <span
                          key={i}
                          className="bg-emerald-100 text-emerald-900 px-0.5 rounded mx-0.5"
                        >
                          {tok.text}
                        </span>
                      );
                    }
                    if (tok.type === 'removed') {
                      return (
                        <span
                          key={i}
                          className="bg-red-100 text-red-800 line-through px-0.5 rounded mx-0.5"
                        >
                          {tok.text}
                        </span>
                      );
                    }
                    return <span key={i}> {tok.text} </span>;
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-stone-400">
                Simpan snapshot pertama di sebelah kiri untuk melihat perbandingan revisi.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
