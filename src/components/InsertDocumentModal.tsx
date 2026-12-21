import React, { useRef, useState } from 'react';
import {
  X,
  FolderOpen,
  FileUp,
  ClipboardPaste,
  LayoutTemplate,
  FilePlus,
  FolderSearch,
  CheckCircle2,
  Languages,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';

interface InsertDocumentModalProps {
  activeSectionTitle: string;
  onOpenFileAsNewDoc: (file: File) => void;
  onImportFileToActive: (file: File) => void;
  onPasteTextAsNewDoc: (title: string, text: string) => void;
  onPasteTextIntoActive: (text: string) => void;
  onNewBlankDoc: () => void;
  onOpenTemplates: () => void;
  onOpenBatchAudit: () => void;
  onClose: () => void;
}

export const InsertDocumentModal: React.FC<InsertDocumentModalProps> = ({
  activeSectionTitle,
  onOpenFileAsNewDoc,
  onImportFileToActive,
  onPasteTextAsNewDoc,
  onPasteTextIntoActive,
  onNewBlankDoc,
  onOpenTemplates,
  onOpenBatchAudit,
  onClose,
}) => {
  const { t, lang } = useLanguage();
  const [tab, setTab] = useState<'file' | 'paste' | 'template'>('file');
  const [insertMode, setInsertMode] = useState<'new' | 'active'>('new');
  const [isDragging, setIsDragging] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectedFile = (file: File) => {
    if (insertMode === 'new') {
      onOpenFileAsNewDoc(file);
    } else {
      onImportFileToActive(file);
    }
    onClose();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handlePasteSubmit = (mode: 'new' | 'active') => {
    const trimmed = pasteText.trim();
    if (!trimmed) return;
    if (mode === 'new') {
      onPasteTextAsNewDoc(
        pasteTitle.trim() || (lang === 'en' ? 'Pasted Document' : 'Dokumen Tempelan'),
        trimmed
      );
    } else {
      onPasteTextIntoActive(trimmed);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-[#DDE3EA] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#F7F9FC] border-b border-[#DDE3EA] flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#1F1F1F] flex items-center gap-2">
              <FolderOpen className="w-4.5 h-4.5 text-[#0B57D0]" />
              {t('insertModalTitle')}
            </h2>
            <p className="text-xs text-[#5F6368] mt-0.5">{t('insertModalSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#E8EEF6] text-[#5F6368] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Clear Navigation Tabs */}
        <div className="px-6 pt-3 pb-0 bg-white border-b border-[#DDE3EA] flex gap-1.5">
          {[
            { id: 'file' as const, label: t('insertTabFile'), icon: FileUp },
            { id: 'paste' as const, label: t('insertTabPaste'), icon: ClipboardPaste },
            { id: 'template' as const, label: t('insertTabTemplate'), icon: LayoutTemplate },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B57D0] text-[#0B57D0] bg-[#EDF2FA]/70'
                    : 'border-transparent text-[#5F6368] hover:text-[#1F1F1F] hover:bg-[#F7F9FC]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'file' && (
            <>
              {/* Mode selector: New Document vs Active Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setInsertMode('new')}
                  className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                    insertMode === 'new'
                      ? 'border-[#0B57D0] bg-[#EDF2FA]/60'
                      : 'border-[#DDE3EA] bg-white hover:border-[#B8C7DC]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1F1F1F]">
                      {t('insertModeNewTitle')}
                    </span>
                    {insertMode === 'new' && (
                      <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5F6368] mt-1 leading-relaxed">
                    {t('insertModeNewDesc')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setInsertMode('active')}
                  className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                    insertMode === 'active'
                      ? 'border-[#0B57D0] bg-[#EDF2FA]/60'
                      : 'border-[#DDE3EA] bg-white hover:border-[#B8C7DC]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1F1F1F]">
                      {t('insertModeActiveTitle')}
                    </span>
                    {insertMode === 'active' && (
                      <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5F6368] mt-1 leading-relaxed">
                    {t('insertModeActiveDesc')} ({activeSectionTitle})
                  </p>
                </button>
              </div>

              {/* Large Drag & Drop Zone */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx,.pdf,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleSelectedFile(f);
                  e.target.value = '';
                }}
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-[#0B57D0] bg-[#D3E3FD]/40'
                    : 'border-[#C4D0E0] bg-[#F7F9FC] hover:border-[#0B57D0] hover:bg-[#EDF2FA]/50'
                }`}
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#D3E3FD] text-[#0B57D0] flex items-center justify-center mb-3">
                  <FileUp className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-[#1F1F1F]">{t('insertDropHeadline')}</p>
                <p className="text-xs text-[#5F6368] mt-1">{t('insertDropSub')}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B57D0] text-white text-xs font-semibold shadow-xs">
                  <FolderOpen className="w-3.5 h-3.5" />
                  {t('insertBrowseBtn')}
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-900">
                <Languages className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{t('auditDocLangAutoNote')}</span>
              </div>
            </>
          )}

          {tab === 'paste' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1F1F1F] mb-1">
                  {t('insertPasteTitleLabel')}
                </label>
                <input
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder={t('insertPasteTitlePh')}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DDE3EA] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30 focus:border-[#0B57D0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1F1F1F] mb-1">
                  {t('insertPasteAreaLabel')}
                </label>
                <textarea
                  rows={8}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={t('insertPasteAreaPh')}
                  autoFocus
                  className="w-full px-3.5 py-2.5 text-xs leading-relaxed rounded-xl border border-[#DDE3EA] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30 focus:border-[#0B57D0] resize-y"
                />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => handlePasteSubmit('active')}
                  className="px-4 py-2 rounded-full border border-[#DDE3EA] bg-white hover:bg-[#F7F9FC] text-[#1F1F1F] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {t('insertPasteSubmitActive')}
                </button>
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => handlePasteSubmit('new')}
                  className="px-4 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {t('insertPasteSubmitNew')}
                </button>
              </div>
            </div>
          )}

          {tab === 'template' && (
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewBlankDoc();
                }}
                className="flex items-start gap-3.5 p-4 rounded-2xl border border-[#DDE3EA] bg-white hover:border-[#0B57D0] hover:bg-[#EDF2FA]/40 text-left transition-all cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EDF2FA] text-[#0B57D0] flex items-center justify-center shrink-0">
                  <FilePlus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1F1F1F]">{t('insertTemplateBlankTitle')}</p>
                  <p className="text-[11px] text-[#5F6368] mt-0.5">{t('insertTemplateBlankDesc')}</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTemplates();
                }}
                className="flex items-start gap-3.5 p-4 rounded-2xl border border-[#DDE3EA] bg-white hover:border-[#0B57D0] hover:bg-[#EDF2FA]/40 text-left transition-all cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <LayoutTemplate className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1F1F1F]">
                    {t('insertTemplateGalleryTitle')}
                  </p>
                  <p className="text-[11px] text-[#5F6368] mt-0.5">
                    {t('insertTemplateGalleryDesc')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBatchAudit();
                }}
                className="flex items-start gap-3.5 p-4 rounded-2xl border border-[#DDE3EA] bg-white hover:border-[#0B57D0] hover:bg-[#EDF2FA]/40 text-left transition-all cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <FolderSearch className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1F1F1F]">{t('insertBatchTitle')}</p>
                  <p className="text-[11px] text-[#5F6368] mt-0.5">{t('insertBatchDesc')}</p>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
