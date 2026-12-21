import React, { useRef, useState } from 'react';
import {
  X,
  BookCheck,
  Plus,
  Trash2,
  Download,
  Upload,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { saveAs } from 'file-saver';
import type { CustomStylePack, ThesisMetadata } from '../types/thesis';
import { parseImportedStylePackJson } from '../utils/customStyleGuide';

interface StyleGuideModalProps {
  packs: CustomStylePack[];
  onUpdatePacks: (next: CustomStylePack[]) => void;
  onApplyFormatPatch: (patch: Partial<ThesisMetadata>) => void;
  onClose: () => void;
}

export const StyleGuideModal: React.FC<StyleGuideModalProps> = ({
  packs,
  onUpdatePacks,
  onApplyFormatPatch,
  onClose,
}) => {
  const [selectedPackId, setSelectedPackId] = useState<string>(packs[0]?.id ?? '');
  const [newPackName, setNewPackName] = useState('');
  const [newPackInst, setNewPackInst] = useState('');

  const [wrongTerm, setWrongTerm] = useState('');
  const [preferredTerm, setPreferredTerm] = useState('');
  const [reason, setReason] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? packs[0];

  const handleTogglePack = (id: string) => {
    onUpdatePacks(
      packs.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const handleCreatePack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPackName.trim()) return;
    const created: CustomStylePack = {
      id: `pack-${Date.now().toString(36)}`,
      name: newPackName.trim(),
      institution: newPackInst.trim() || 'Instansi / Kampus Kustom',
      description: 'Paket aturan istilah dan format kustom.',
      enabled: true,
      rules: [],
    };
    onUpdatePacks([created, ...packs]);
    setSelectedPackId(created.id);
    setNewPackName('');
    setNewPackInst('');
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPack || !wrongTerm.trim()) return;
    const nextRule = {
      id: `r-${Date.now().toString(36)}`,
      wrongTerm: wrongTerm.trim(),
      preferredTerm: preferredTerm.trim(),
      reason:
        reason.trim() ||
        `Gunakan "${preferredTerm.trim() || '(hapus)'}" sesuai panduan ${selectedPack.name}.`,
    };
    onUpdatePacks(
      packs.map((p) =>
        p.id === selectedPack.id ? { ...p, rules: [...p.rules, nextRule] } : p
      )
    );
    setWrongTerm('');
    setPreferredTerm('');
    setReason('');
  };

  const handleDeleteRule = (packId: string, ruleId: string) => {
    onUpdatePacks(
      packs.map((p) =>
        p.id === packId
          ? { ...p, rules: p.rules.filter((r) => r.id !== ruleId) }
          : p
      )
    );
  };

  const handleExportPack = (pack: CustomStylePack) => {
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const safe = pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
    saveAs(blob, `style-guide-${safe || 'custom'}.json`);
  };

  const handleImportPack = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseImportedStylePackJson(raw);
      if (!parsed) {
        alert('File JSON bukan paket Style Guide AntiSlop Docs yang valid.');
        return;
      }
      const deduped = packs.filter((p) => p.id !== parsed.id);
      onUpdatePacks([parsed, ...deduped]);
      setSelectedPackId(parsed.id);
    } catch {
      alert('Gagal membaca file Style Guide JSON.');
    }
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
              <BookCheck className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1F1F1F]">
                Custom Style Guide & Rule Pack (Instansi / Kampus)
              </h2>
              <p className="text-xs text-[#5F6368]">
                Atur daftar istilah wajib/terlarang khusus organisasi atau prodi, lalu bagikan sebagai file .json.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportPack(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor Rule Pack (.json)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left: Pack List & Create */}
          <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-[#DDE3EA] bg-[#F7F9FC] p-4 flex flex-col gap-3">
            <form onSubmit={handleCreatePack} className="space-y-1.5">
              <input
                type="text"
                value={newPackName}
                onChange={(e) => setNewPackName(e.target.value)}
                placeholder="Nama Rule Pack baru..."
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newPackInst}
                  onChange={(e) => setNewPackInst(e.target.value)}
                  placeholder="Instansi / Fakultas"
                  className="flex-1 min-w-0 text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold cursor-pointer"
                >
                  + Buat
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto space-y-2 pt-1">
              {packs.map((pack) => {
                const isSelected = selectedPack?.id === pack.id;
                return (
                  <div
                    key={pack.id}
                    onClick={() => setSelectedPackId(pack.id)}
                    className={`rounded-xl border p-3 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-white border-[#0B57D0] shadow-xs'
                        : 'bg-white/70 border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-stone-900 truncate">
                          {pack.name}
                        </div>
                        <div className="text-[10px] text-stone-500 truncate">
                          {pack.institution} · {pack.rules.length} aturan
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePack(pack.id);
                        }}
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                          pack.enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {pack.enabled && <CheckCircle2 className="w-3 h-3" />}
                        {pack.enabled ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Pack Rules */}
          {selectedPack && (
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-stone-200">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    {selectedPack.name}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {selectedPack.description}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedPack.formatPatch && (
                    <button
                      type="button"
                      onClick={() => onApplyFormatPatch(selectedPack.formatPatch!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-xs font-semibold cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      Terapkan Format Huruf & Margin
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportPack(selectedPack)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor .json
                  </button>
                </div>
              </div>

              {/* Add Custom Rule to Pack */}
              <form
                onSubmit={handleAddRule}
                className="bg-[#F7F9FC] rounded-xl border border-[#DDE3EA] p-3.5 space-y-2"
              >
                <div className="text-xs font-semibold text-stone-800">
                  Tambah Aturan Istilah ke “{selectedPack.name}”
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={wrongTerm}
                    onChange={(e) => setWrongTerm(e.target.value)}
                    placeholder="Kata/frasa terlarang (mis. customer)"
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
                  />
                  <input
                    type="text"
                    value={preferredTerm}
                    onChange={(e) => setPreferredTerm(e.target.value)}
                    placeholder="Padanan wajib (mis. pelanggan)"
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Alasan / penjelasan aturan (opsional)"
                    className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </div>
              </form>

              {/* Rules List */}
              <div className="space-y-2">
                {selectedPack.rules.length === 0 ? (
                  <div className="py-8 text-center text-xs text-stone-400">
                    Belum ada aturan istilah di paket ini.
                  </div>
                ) : (
                  selectedPack.rules.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-stone-200 p-3 flex items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-mono">
                          <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 line-through">
                            {r.wrongTerm}
                          </span>
                          <span className="text-stone-400">→</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
                            {r.preferredTerm || '(hapus)'}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 mt-1">{r.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(selectedPack.id, r.id)}
                        className="p-1 text-stone-400 hover:text-red-600 cursor-pointer shrink-0"
                        title="Hapus aturan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
