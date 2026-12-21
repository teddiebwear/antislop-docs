import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  PlusCircle,
  Sparkles,
  BookOpen,
  ListChecks,
  ExternalLink,
} from 'lucide-react';
import type { ThesisDocument } from '../types/thesis';
import {
  auditThesisElements,
  ThesisElementId,
} from '../utils/thesisElements';
import { useLanguage } from '../utils/i18n';

interface ThesisElementsModalProps {
  document: ThesisDocument;
  onFixElement: (elementId: ThesisElementId) => void;
  onFixAllElements: (elementIds: ThesisElementId[]) => void;
  onJumpToChapter: (chapterId: string) => void;
  onClose: () => void;
}

export const ThesisElementsModal: React.FC<ThesisElementsModalProps> = ({
  document,
  onFixElement,
  onFixAllElements,
  onJumpToChapter,
  onClose,
}) => {
  const { lang } = useLanguage();
  const en = lang === 'en';

  const items = useMemo(() => auditThesisElements(document, lang), [document, lang]);
  const actionableIds = useMemo(
    () => items.filter((i) => i.status !== 'ok').map((i) => i.id),
    [items]
  );

  // Manual selection checklist (defaults to all missing/outdated items)
  const [selectedIds, setSelectedIds] = useState<Set<ThesisElementId>>(
    () => new Set(actionableIds)
  );

  const toggleSelection = (id: ThesisElementId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const okCount = items.filter((i) => i.status === 'ok').length;
  const pct = Math.round((okCount / Math.max(1, items.length)) * 100);

  const groups: Array<{
    key: 'frontmatter' | 'body' | 'backmatter';
    label: string;
  }> = [
    {
      key: 'frontmatter',
      label: en
        ? 'Front Matter (Approval, Abstract, TOC, Figures, Tables)'
        : 'Bagian Awal (Pengesahan, Abstrak, Daftar Isi, Gambar & Tabel)',
    },
    {
      key: 'body',
      label: en ? 'Main Chapters (Chapters I – V)' : 'Bagian Utama (BAB I – BAB V)',
    },
    {
      key: 'backmatter',
      label: en
        ? 'Back Matter (Bibliography & Appendices)'
        : 'Bagian Akhir (Daftar Pustaka & Lampiran)',
    },
  ];

  const selectedActionable = actionableIds.filter((id) => selectedIds.has(id));

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-[#DDE3EA] overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#F7F9FC] border-b border-[#DDE3EA] flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#1F1F1F] flex items-center gap-2">
              <BookOpen className="w-4.5 h-4.5 text-[#0B57D0]" />
              {en
                ? 'Thesis & Academic Elements Fixer'
                : 'Pemeriksa & Perbaikan Elemen Skripsi'}
            </h2>
            <p className="text-xs text-[#5F6368] mt-0.5">
              {en
                ? 'Auto-generate or sync Table of Contents, List of Figures, List of Tables, Bibliography, and all standard thesis sections.'
                : 'Buat atau sinkronkan otomatis Daftar Isi, Daftar Gambar, Daftar Tabel, Daftar Pustaka, serta seluruh kelengkapan bab skripsi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#E8EEF6] text-[#5F6368] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & 1-Click Fix Bar */}
        <div className="px-6 py-3 bg-[#EDF2FA]/70 border-b border-[#DDE3EA] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white border border-[#DDE3EA] flex flex-col items-center justify-center">
              <span className="text-sm font-bold font-mono text-[#0B57D0]">{pct}%</span>
            </div>
            <div>
              <div className="text-xs font-bold text-[#1F1F1F]">
                {en
                  ? `${okCount} of ${items.length} elements ready`
                  : `${okCount} dari ${items.length} elemen sudah lengkap`}
              </div>
              <div className="text-[11px] text-[#5F6368]">
                {actionableIds.length > 0
                  ? en
                    ? `${actionableIds.length} elements missing or need sync`
                    : `${actionableIds.length} elemen belum ada atau perlu disinkronkan`
                  : en
                    ? 'All thesis elements are complete and synced!'
                    : 'Seluruh elemen skripsi sudah lengkap dan sinkron!'}
              </div>
            </div>
          </div>

          {actionableIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedActionable.length === actionableIds.length
                      ? new Set()
                      : new Set(actionableIds)
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-stone-50 border border-[#DDE3EA] text-[#1F1F1F] text-[11px] font-semibold cursor-pointer"
              >
                <ListChecks className="w-3.5 h-3.5 text-[#0B57D0]" />
                {selectedActionable.length === actionableIds.length
                  ? en
                    ? 'Unselect All'
                    : 'Batal Pilih'
                  : en
                    ? 'Select All'
                    : 'Pilih Semua'}
              </button>
              <button
                type="button"
                disabled={selectedActionable.length === 0}
                onClick={() => onFixAllElements(selectedActionable)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-40 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {en
                  ? `Fix Selected (1-Click: ${selectedActionable.length})`
                  : `Perbaiki 1-Klik (${selectedActionable.length} elemen)`}
              </button>
            </div>
          )}
        </div>

        {/* Checklist Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {groups.map((grp) => {
            const grpItems = items.filter((i) => i.group === grp.key);
            return (
              <div key={grp.key} className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#5F6368] px-1">
                  {grp.label}
                </h3>
                <div className="space-y-1.5">
                  {grpItems.map((item) => {
                    const isOk = item.status === 'ok';
                    const isOutdated = item.status === 'outdated';
                    const isChecked = selectedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition-colors ${
                          isOk
                            ? 'bg-emerald-50/40 border-emerald-200/80'
                            : isOutdated
                              ? 'bg-amber-50/50 border-amber-200'
                              : 'bg-white border-[#DDE3EA]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {!isOk ? (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelection(item.id)}
                              className="mt-1 rounded border-stone-300 text-[#0B57D0] cursor-pointer"
                            />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-[#1F1F1F]">
                                {item.title}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  isOk
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isOutdated
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-stone-100 text-stone-600'
                                }`}
                              >
                                {isOk
                                  ? en
                                    ? 'Ready'
                                    : 'Lengkap'
                                  : isOutdated
                                    ? en
                                      ? 'Needs Sync'
                                      : 'Perlu Sinkron'
                                    : en
                                      ? 'Missing'
                                      : 'Belum Ada'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5F6368] mt-0.5">{item.detail}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.chapterId && (
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToChapter(item.chapterId!);
                                onClose();
                              }}
                              title={en ? 'Open section' : 'Buka bagian'}
                              className="p-1.5 rounded-full bg-white hover:bg-[#E8EEF6] border border-[#DDE3EA] text-[#444746] cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(!isOk ||
                            item.id === 'daftar_isi' ||
                            item.id === 'daftar_gambar' ||
                            item.id === 'daftar_tabel' ||
                            item.id === 'daftar_pustaka') && (
                            <button
                              type="button"
                              onClick={() => onFixElement(item.id)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                                isOk
                                  ? 'bg-white hover:bg-[#E8EEF6] border border-[#DDE3EA] text-[#1F1F1F]'
                                  : isOutdated
                                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                    : 'bg-[#0B57D0] hover:bg-[#0842A0] text-white'
                              }`}
                            >
                              {isOutdated ? (
                                <AlertTriangle className="w-3 h-3" />
                              ) : (
                                <PlusCircle className="w-3 h-3" />
                              )}
                              {item.actionLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
