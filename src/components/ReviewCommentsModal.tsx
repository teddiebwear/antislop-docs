import React, { useMemo, useState } from 'react';
import {
  X,
  MessageSquarePlus,
  CheckCircle2,
  Circle,
  Trash2,
  ArrowRight,
  Quote,
} from 'lucide-react';
import type { Chapter, ReviewComment } from '../types/thesis';

interface ReviewCommentsModalProps {
  chapters: Chapter[];
  activeChapterId: string;
  selectedQuote?: string;
  comments: ReviewComment[];
  onAddComment: (comment: Omit<ReviewComment, 'id' | 'createdAt'>) => void;
  onToggleResolve: (id: string) => void;
  onDeleteComment: (id: string) => void;
  onJumpToChapter: (chapterId: string) => void;
  onClose: () => void;
}

export const ReviewCommentsModal: React.FC<ReviewCommentsModalProps> = ({
  chapters,
  activeChapterId,
  selectedQuote,
  comments,
  onAddComment,
  onToggleResolve,
  onDeleteComment,
  onJumpToChapter,
  onClose,
}) => {
  const [chapterId, setChapterId] = useState(activeChapterId);
  const [authorLabel, setAuthorLabel] = useState('Dosen Pembimbing');
  const [quotedText, setQuotedText] = useState(selectedQuote ?? '');
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');

  const resolvedCount = comments.filter((c) => c.resolved).length;
  const pct =
    comments.length > 0 ? Math.round((resolvedCount / comments.length) * 100) : 0;

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const visibleComments = useMemo(() => {
    return comments.filter((c) => {
      if (filter === 'open') return !c.resolved;
      if (filter === 'resolved') return c.resolved;
      return true;
    });
  }, [comments, filter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    onAddComment({
      chapterId,
      authorLabel,
      quotedText: quotedText.trim() || undefined,
      note: note.trim(),
      resolved: false,
    });
    setNote('');
    setQuotedText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-[#DDE3EA] max-w-4xl w-full max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDE3EA] flex items-center justify-between bg-[#F7F9FC]">
          <div>
            <h2 className="text-base font-bold text-[#1F1F1F]">
              Checklist Catatan Revisi & Komentar Dokumen
            </h2>
            <p className="text-xs text-[#5F6368] mt-0.5">
              Catat poin revisi dari dosen pembimbing, penguji, atau atasan lalu centang satu per satu.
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

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left: Add Comment Form */}
          <form
            onSubmit={handleSubmit}
            className="w-full md:w-80 border-b md:border-b-0 md:border-r border-[#DDE3EA] bg-[#F7F9FC] p-4 space-y-2.5 shrink-0"
          >
            <div className="text-xs font-bold text-[#1F1F1F]">
              Tambah Poin Revisi Baru
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-0.5">
                Bagian / Bab Terkait
              </label>
              <select
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
              >
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {c.subtitle ? `— ${c.subtitle}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-0.5">
                Pemberi Catatan
              </label>
              <select
                value={authorLabel}
                onChange={(e) => setAuthorLabel(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
              >
                <option value="Dosen Pembimbing">Dosen Pembimbing</option>
                <option value="Dosen Penguji">Dosen Penguji</option>
                <option value="Atasan / Reviewer">Atasan / Reviewer</option>
                <option value="Editor / QA">Editor / QA</option>
                <option value="Catatan Pribadi">Catatan Pribadi</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-0.5">
                Kutipan Kalimat (opsional)
              </label>
              <input
                type="text"
                value={quotedText}
                onChange={(e) => setQuotedText(e.target.value)}
                placeholder="Teks yang dikomentari..."
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 mb-0.5">
                Instruksi / Catatan Revisi
              </label>
              <textarea
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Mis. Tambahkan sumber data primer tahun 2024–2026 dan perjelas metode sampling..."
                className="w-full text-xs p-2.5 rounded-lg border border-stone-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Simpan Catatan Revisi
            </button>
          </form>

          {/* Right: Checklist */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {/* Progress & Filter Strip */}
            <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold text-[#1F1F1F]">
                  Progres Revisi: {resolvedCount}/{comments.length} ({pct}%)
                </span>
                <div className="w-28 h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="inline-flex rounded-full bg-[#EDF2FA] p-0.5 gap-0.5">
                {(
                  [
                    ['all', `Semua (${comments.length})`],
                    ['open', `Belum (${comments.length - resolvedCount})`],
                    ['resolved', `Selesai (${resolvedCount})`],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      filter === id
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-[#444746] hover:bg-[#D3E3FD]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {visibleComments.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400">
                Belum ada catatan revisi pada filter ini. Tambahkan poin revisi di panel kiri.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleComments.map((item) => {
                  const ch = chapterMap.get(item.chapterId);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3.5 transition-all ${
                        item.resolved
                          ? 'bg-emerald-50/40 border-emerald-200/80 opacity-80'
                          : 'bg-white border-stone-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleResolve(item.id)}
                          className="flex items-start gap-2.5 text-left cursor-pointer flex-1 min-w-0"
                        >
                          {item.resolved ? (
                            <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-4.5 h-4.5 text-stone-400 hover:text-[#0B57D0] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#D3E3FD] text-[#041E49]">
                                {item.authorLabel}
                              </span>
                              {ch && (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                                  {ch.title}
                                </span>
                              )}
                              <span className="text-[10px] text-stone-400">
                                {new Date(item.createdAt).toLocaleDateString('id-ID')}
                              </span>
                            </div>

                            {item.quotedText && (
                              <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-stone-100 text-[11px] text-stone-600 italic flex items-start gap-1.5">
                                <Quote className="w-3 h-3 shrink-0 mt-0.5 text-stone-400" />
                                <span className="line-clamp-2">“{item.quotedText}”</span>
                              </div>
                            )}

                            <p
                              className={`text-xs leading-relaxed ${
                                item.resolved
                                  ? 'line-through text-stone-500'
                                  : 'text-stone-800'
                              }`}
                            >
                              {item.note}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {ch && (
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToChapter(ch.id);
                                onClose();
                              }}
                              title="Buka bagian ini di editor"
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[10px] font-semibold text-stone-700 cursor-pointer"
                            >
                              Buka <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteComment(item.id)}
                            title="Hapus catatan"
                            className="p-1 text-stone-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
