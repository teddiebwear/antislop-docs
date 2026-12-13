import React, { useMemo, useState } from 'react';
import {
  X,
  Puzzle,
  LayoutTemplate,
  Search,
  PlusCircle,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { AddonId } from '../types/thesis';
import {
  ADDON_CATALOG,
  DOCUMENT_TEMPLATES,
  DocumentTemplate,
} from '../data/documentTemplates';

interface AddonTemplateModalProps {
  initialTab?: 'templates' | 'addons';
  enabledAddons: AddonId[];
  onToggleAddon: (id: AddonId) => void;
  onCreateFromTemplate: (tpl: DocumentTemplate) => void;
  onApplyTemplateToCurrent: (tpl: DocumentTemplate) => void;
  onClose: () => void;
}

export const AddonTemplateModal: React.FC<AddonTemplateModalProps> = ({
  initialTab = 'templates',
  enabledAddons,
  onToggleAddon,
  onCreateFromTemplate,
  onApplyTemplateToCurrent,
  onClose,
}) => {
  const [tab, setTab] = useState<'templates' | 'addons'>(initialTab);
  const [category, setCategory] = useState<string>('Semua');
  const [search, setSearch] = useState('');

  const categories = ['Semua', 'Akademik', 'Administrasi & Hukum', 'Bisnis & Kerja', 'Umum'];

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DOCUMENT_TEMPLATES.filter((t) => {
      const catOk = category === 'Semua' || t.category === category;
      const qOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.documentType.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, search]);

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#F8F7F3] gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center">
              <Puzzle className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Pusat Add-on & Galeri Template Dokumen
              </h2>
              <p className="text-xs text-stone-500">
                Pilih template siap pakai untuk segala jenis dokumen atau aktifkan/nonaktifkan modul add-on.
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

        {/* Sub-nav Tabs */}
        <div className="px-6 py-2.5 bg-[#EFECE5]/70 border-b border-stone-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex rounded-lg bg-stone-200/80 p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tab === 'templates'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Galeri Template ({DOCUMENT_TEMPLATES.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('addons')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tab === 'addons'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Puzzle className="w-3.5 h-3.5" />
              Manajer Add-on ({enabledAddons.length}/{ADDON_CATALOG.length} Aktif)
            </button>
          </div>

          {tab === 'templates' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari template (skripsi, berita acara, surat...)"
                className="w-64 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-200 bg-white focus:outline-none focus:ring-1 focus:ring-stone-400"
              />
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'templates' ? (
            <div className="space-y-4">
              {/* Category Pills */}
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      category === cat
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Template Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-stone-200 bg-[#FAF9F6] hover:border-stone-400 transition-all p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-200/80 text-stone-700 mb-2">
                        {tpl.category}
                      </span>
                      <h3 className="text-sm font-bold text-stone-900 leading-snug">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {tpl.tagline}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-stone-200/80">
                      <button
                        type="button"
                        onClick={() => {
                          onCreateFromTemplate(tpl);
                          onClose();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Dokumen Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTemplateToCurrent(tpl);
                          onClose();
                        }}
                        title="Ganti isi dokumen aktif dengan template ini"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-medium cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Pakai
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ADDON_CATALOG.map((addon) => {
                const isEnabled = enabledAddons.includes(addon.id);
                return (
                  <div
                    key={addon.id}
                    className={`rounded-xl border p-4 flex items-start justify-between gap-3 transition-all ${
                      isEnabled
                        ? 'bg-white border-stone-300 shadow-2xs'
                        : 'bg-stone-50 border-stone-200 opacity-75'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-stone-900">
                          {addon.name}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                          {addon.category}
                        </span>
                        {addon.badge && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            {addon.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        {addon.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAddon(addon.id)}
                      className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        isEnabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-stone-200 hover:bg-stone-300 text-stone-700'
                      }`}
                    >
                      {isEnabled && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {isEnabled ? 'Aktif' : 'Aktifkan'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
