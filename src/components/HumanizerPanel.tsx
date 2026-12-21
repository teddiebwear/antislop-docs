import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  PlugZap,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wand2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { computeWordDiff } from '../utils/diff';
import { analyzeChapterText } from '../engine/analyzer';
import {
  AiProvider,
  AiRewriterSettings,
  HUMANIZE_MODE_OPTIONS,
  HumanizeMode,
  loadSecureAiConfig,
  OPENAI_COMPAT_PRESETS,
  probeAiProvider,
  PROVIDER_DEFAULTS,
  requestAiRewriteStream,
  saveSecureAiConfig,
} from '../utils/aiRewriterClient';

export interface EditorSelectionSnapshot {
  text: string;
  from: number;
  to: number;
}

interface HumanizerPanelProps {
  settings: AiRewriterSettings;
  onUpdateSettings: (next: AiRewriterSettings) => void;
  documentTypeLabel: string;
  selection: EditorSelectionSnapshot | null;
  activeChapterPlainText: string;
  isOriginalPreviewMode?: boolean;
  onApplyToSelection: (rewrittenText: string, range: { from: number; to: number }) => void;
  onApplyToChapter: (rewrittenText: string) => void;
  onQueueDocxPatch: (originalText: string, rewrittenText: string) => void;
  onInsertIntoEditor: (rewrittenText: string) => void;
  quickRequest?: {
    mode: HumanizeMode;
    selection: EditorSelectionSnapshot;
    nonce: number;
  } | null;
}

export const HumanizerPanel: React.FC<HumanizerPanelProps> = ({
  settings,
  onUpdateSettings,
  documentTypeLabel,
  selection,
  activeChapterPlainText,
  isOriginalPreviewMode = false,
  onApplyToSelection,
  onApplyToChapter,
  onQueueDocxPatch,
  onInsertIntoEditor,
  quickRequest,
}) => {
  const [showConfig, setShowConfig] = useState(
    () => settings.provider !== 'ollama' && !settings.apiKey
  );
  const [target, setTarget] = useState<'selection' | 'chapter' | 'custom'>(() =>
    selection?.text ? 'selection' : 'custom'
  );
  const [mode, setMode] = useState<HumanizeMode>(settings.defaultMode || 'anti_slop');
  const [customText, setCustomText] = useState('');
  const [extraInstruction, setExtraInstruction] = useState('');

  // Probe / connection state
  const [probing, setProbing] = useState(false);
  const [probeMessage, setProbeMessage] = useState('');
  const [probeError, setProbeError] = useState('');
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [diskKeyNotice, setDiskKeyNotice] = useState('');
  const handledQuickNonceRef = useRef<number>(0);

  // Sync with secure local disk config (~/.config/antislop-docs/ai-config.json) on mount
  useEffect(() => {
    let active = true;
    void loadSecureAiConfig().then((cfg) => {
      if (!active || !cfg) return;
      if (cfg.hasApiKey) {
        setDiskKeyNotice(`API key tersimpan aman di file lokal (${cfg.maskedApiKey})`);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-run paraphrase when triggered from Editor Floating Bubble Menu
  useEffect(() => {
    if (!quickRequest || quickRequest.nonce === handledQuickNonceRef.current) return;
    handledQuickNonceRef.current = quickRequest.nonce;
    setTarget('selection');
    setMode(quickRequest.mode);

    const runQuick = async () => {
      setRewriting(true);
      setRewriteError('');
      setAppliedFlash(false);
      const snap = {
        target: 'selection' as const,
        originalText: quickRequest.selection.text,
        selectionRange: {
          from: quickRequest.selection.from,
          to: quickRequest.selection.to,
        },
      };
      try {
        setSourceSnapshot(snap);
        setRewrittenText('');
        setPreviewMode('diff');
        const res = await requestAiRewriteStream(
          {
            text: quickRequest.selection.text,
            mode: quickRequest.mode,
            settings,
            documentType: documentTypeLabel,
          },
          (delta) => setRewrittenText((prev) => prev + delta)
        );
        setRewrittenText(res.rewrittenText);
        setMetaInfo(`${res.provider} · ${res.model} · ${(res.durationMs / 1000).toFixed(1)}d`);
      } catch (err) {
        setRewriteError(err instanceof Error ? err.message : String(err));
      } finally {
        setRewriting(false);
      }
    };
    void runQuick();
  }, [quickRequest, settings, documentTypeLabel]);

  const handleSaveSecureConfig = async () => {
    onUpdateSettings(settings);
    const res = await saveSecureAiConfig(settings);
    if (res.saved) {
      setDiskKeyNotice(
        res.maskedApiKey
          ? `Tersimpan aman ke disk (${res.maskedApiKey})`
          : 'Konfigurasi AI tersimpan ke disk lokal.'
      );
    } else {
      const masked =
        settings.apiKey.trim().length > 8
          ? `${settings.apiKey.trim().slice(0, 4)}…${settings.apiKey.trim().slice(-4)}`
          : '';
      setDiskKeyNotice(
        masked
          ? `Tersimpan aman di penyimpanan lokal aplikasi (${masked}) — koneksi API langsung aktif.`
          : 'Konfigurasi AI tersimpan di penyimpanan lokal aplikasi.'
      );
    }
  };

  // Rewrite execution + Before/After diff state
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState('');
  const [sourceSnapshot, setSourceSnapshot] = useState<{
    target: 'selection' | 'chapter' | 'custom';
    originalText: string;
    selectionRange?: { from: number; to: number };
  } | null>(null);
  const [rewrittenText, setRewrittenText] = useState('');
  const [metaInfo, setMetaInfo] = useState('');
  const [previewMode, setPreviewMode] = useState<'diff' | 'edit'>('diff');
  const [copied, setCopied] = useState(false);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const effectiveSourceText = useMemo(() => {
    if (target === 'selection') return selection?.text?.trim() ?? '';
    if (target === 'chapter') return activeChapterPlainText.trim();
    return customText.trim();
  }, [target, selection, activeChapterPlainText, customText]);

  const wordCount = useMemo(
    () => (effectiveSourceText ? effectiveSourceText.split(/\s+/).filter(Boolean).length : 0),
    [effectiveSourceText]
  );

  const diffTokens = useMemo(() => {
    if (!sourceSnapshot || !rewrittenText) return [];
    return computeWordDiff(sourceSnapshot.originalText, rewrittenText);
  }, [sourceSnapshot, rewrittenText]);

  const beforeAfterScores = useMemo(() => {
    if (!sourceSnapshot || !rewrittenText || rewriting) return null;
    const before = analyzeChapterText({
      chapterId: 'humanizer-before',
      documentType: 'skripsi',
      plainText: sourceSnapshot.originalText,
      references: [],
    }).metrics;
    const after = analyzeChapterText({
      chapterId: 'humanizer-after',
      documentType: 'skripsi',
      plainText: rewrittenText,
      references: [],
    }).metrics;
    return { before, after };
  }, [sourceSnapshot, rewrittenText, rewriting]);

  const handleProviderChange = (provider: AiProvider) => {
    const defaults = PROVIDER_DEFAULTS[provider];
    onUpdateSettings({
      ...settings,
      provider,
      baseUrl: defaults.baseUrl,
      model: defaults.model,
    });
    setAvailableModels([]);
    setProbeMessage('');
    setProbeError('');
  };

  const handleProbe = async () => {
    setProbing(true);
    setProbeError('');
    setProbeMessage('');
    try {
      const res = await probeAiProvider({
        provider: settings.provider,
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
      });
      setAvailableModels(res.models);
      setProbeMessage(res.message);
      if (res.models.length > 0 && !res.models.includes(settings.model)) {
        onUpdateSettings({ ...settings, model: res.models[0] });
      }
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : String(err));
    } finally {
      setProbing(false);
    }
  };

  const handleRewrite = async () => {
    const textToRewrite = effectiveSourceText;
    if (!textToRewrite) {
      setRewriteError(
        target === 'selection'
          ? 'Blok/pilih teks di editor terlebih dahulu, atau pilih target "Bab Aktif" / "Teks Bebas".'
          : 'Teks sumber masih kosong.'
      );
      return;
    }

    setRewriting(true);
    setRewriteError('');
    setAppliedFlash(false);

    const snap = {
      target,
      originalText: textToRewrite,
      selectionRange:
        target === 'selection' && selection
          ? { from: selection.from, to: selection.to }
          : undefined,
    };

    try {
      setSourceSnapshot(snap);
      setRewrittenText('');
      setPreviewMode('diff');
      const res = await requestAiRewriteStream(
        {
          text: textToRewrite,
          mode,
          settings,
          documentType: documentTypeLabel,
          instruction: extraInstruction.trim() || undefined,
        },
        (delta) => setRewrittenText((prev) => prev + delta)
      );
      setRewrittenText(res.rewrittenText);
      setMetaInfo(`${res.provider} · ${res.model} · ${(res.durationMs / 1000).toFixed(1)}d`);
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : String(err));
    } finally {
      setRewriting(false);
    }
  };

  const handleApplyResult = () => {
    if (!sourceSnapshot || !rewrittenText.trim()) return;

    if (isOriginalPreviewMode) {
      onQueueDocxPatch(sourceSnapshot.originalText, rewrittenText.trim());
    } else if (sourceSnapshot.target === 'selection' && sourceSnapshot.selectionRange) {
      onApplyToSelection(rewrittenText.trim(), sourceSnapshot.selectionRange);
    } else if (sourceSnapshot.target === 'chapter') {
      onApplyToChapter(rewrittenText.trim());
    } else {
      onInsertIntoEditor(rewrittenText.trim());
    }

    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleCopy = () => {
    if (!rewrittenText) return;
    void navigator.clipboard.writeText(rewrittenText).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
      {/* Provider Settings Card */}
      <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2">
        <button
          type="button"
          onClick={() => setShowConfig((v) => !v)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800">
            <Settings2 className="w-3.5 h-3.5 text-[#0B57D0]" />
            AI Provider: {PROVIDER_DEFAULTS[settings.provider].label}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-stone-500">
            <span className="max-w-28 truncate">{settings.model}</span>
            {showConfig ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {showConfig && (
          <div className="pt-2 border-t border-stone-100 space-y-2">
            {/* Provider Selector */}
            <div className="grid grid-cols-3 gap-1 bg-stone-100 p-0.5 rounded-lg">
              {(['gemini', 'openai', 'ollama'] as AiProvider[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleProviderChange(p)}
                  className={`py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                    settings.provider === p
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {p === 'gemini' ? 'Gemini' : p === 'openai' ? 'OpenAI+' : 'Ollama'}
                </button>
              ))}
            </div>

            {/* OpenAI-Compatible Presets */}
            {settings.provider === 'openai' && (
              <div className="flex flex-wrap gap-1">
                {OPENAI_COMPAT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        baseUrl: preset.baseUrl,
                        model: preset.model,
                      })
                    }
                    className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}

            {/* Base URL */}
            <div className="space-y-0.5">
              <label className="text-[10px] font-medium text-stone-500">Base URL</label>
              <input
                type="text"
                value={settings.baseUrl}
                onChange={(e) => onUpdateSettings({ ...settings, baseUrl: e.target.value })}
                placeholder={PROVIDER_DEFAULTS[settings.provider].baseUrl}
                className="w-full text-[11px] font-mono px-2 py-1 rounded border border-stone-200"
              />
            </div>

            {/* API Key (not needed for Ollama) */}
            {settings.provider !== 'ollama' && (
              <div className="space-y-0.5">
                <label className="text-[10px] font-medium text-stone-500">
                  API Key (tersimpan lokal di browser)
                </label>
                <input
                  type="password"
                  value={settings.apiKey}
                  onChange={(e) => onUpdateSettings({ ...settings, apiKey: e.target.value })}
                  placeholder={
                    settings.provider === 'gemini'
                      ? 'AIza... (atau env GEMINI_API_KEY)'
                      : 'sk-... (atau env OPENAI_API_KEY)'
                  }
                  className="w-full text-[11px] font-mono px-2 py-1 rounded border border-stone-200"
                />
              </div>
            )}

            {/* Model Input / Dropdown */}
            <div className="space-y-0.5">
              <label className="text-[10px] font-medium text-stone-500">Model</label>
              {availableModels.length > 0 ? (
                <select
                  value={settings.model}
                  onChange={(e) => onUpdateSettings({ ...settings, model: e.target.value })}
                  className="w-full text-[11px] font-mono px-2 py-1 rounded border border-stone-200 bg-white"
                >
                  {availableModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={settings.model}
                  onChange={(e) => onUpdateSettings({ ...settings, model: e.target.value })}
                  placeholder={PROVIDER_DEFAULTS[settings.provider].model}
                  className="w-full text-[11px] font-mono px-2 py-1 rounded border border-stone-200"
                />
              )}
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => void handleProbe()}
                disabled={probing}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-[11px] font-medium cursor-pointer"
              >
                {probing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5" />
                )}
                {settings.provider === 'ollama' ? 'Deteksi Ollama' : 'Uji Koneksi'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSecureConfig()}
                title="Simpan API key ke file lokal (~/.config/antislop-docs/ai-config.json)"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Simpan Aman
              </button>
            </div>

            {diskKeyNotice && (
              <div className="text-[10px] text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded px-2 py-1">
                {diskKeyNotice}
              </div>
            )}

            {probeMessage && (
              <div className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                {probeMessage}
              </div>
            )}
            {probeError && (
              <div className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                {probeError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Target & Style Controls */}
      <div className="bg-white rounded-xl border border-stone-200/90 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-stone-700">Sumber Teks</span>
          <span className="text-[10px] font-mono text-stone-500">{wordCount} kata</span>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-stone-100 p-0.5 rounded-lg">
          {[
            { id: 'selection' as const, label: 'Terpilih' },
            { id: 'chapter' as const, label: 'Bab Aktif' },
            { id: 'custom' as const, label: 'Teks Bebas' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTarget(t.id)}
              className={`py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                target === t.id ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {target === 'selection' && (
          <div className="rounded-lg bg-stone-50 border border-stone-200/80 p-2 text-[11px] text-stone-600 max-h-24 overflow-y-auto">
            {selection?.text ? (
              <span className="whitespace-pre-wrap">{selection.text}</span>
            ) : (
              <span className="italic text-stone-400">
                Blok kalimat atau paragraf di editor untuk memparafrase teks terpilih.
              </span>
            )}
          </div>
        )}

        {target === 'chapter' && (
          <div className="rounded-lg bg-stone-50 border border-stone-200/80 p-2 text-[10px] text-stone-600">
            Seluruh teks bab aktif ({wordCount} kata) akan diparafrase dengan mempertahankan kunci sitasi <code className="font-mono">[@Key]</code> dan rujukan <code className="font-mono">[[ref:...]]</code>.
          </div>
        )}

        {target === 'custom' && (
          <textarea
            rows={4}
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Tempel paragraf yang ingin di-humanize atau diparafrase di sini…"
            className="w-full text-[11px] p-2 rounded-lg border border-stone-200 focus:outline-none focus:ring-1 focus:ring-stone-400"
          />
        )}

        {/* Style Mode Pills */}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-stone-700">Gaya Humanizer</div>
          <div className="flex flex-wrap gap-1">
            {HUMANIZE_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.shortDesc}
                onClick={() => {
                  setMode(opt.id);
                  onUpdateSettings({ ...settings, defaultMode: opt.id });
                }}
                className={`px-2 py-1 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                  mode === opt.id
                    ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-stone-500">
            {HUMANIZE_MODE_OPTIONS.find((o) => o.id === mode)?.shortDesc}
          </p>
        </div>

        {/* Optional Custom Instruction */}
        <input
          type="text"
          value={extraInstruction}
          onChange={(e) => setExtraInstruction(e.target.value)}
          placeholder="Instruksi tambahan (opsional, mis. pertahankan istilah teknis EN)"
          className="w-full text-[11px] px-2.5 py-1.5 rounded-md border border-stone-200"
        />

        <button
          type="button"
          disabled={rewriting || !effectiveSourceText}
          onClick={() => void handleRewrite()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          {rewriting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {rewriting ? 'Sedang Memparafrase…' : 'Humanize / Parafrase Sekarang'}
        </button>

        {rewriteError && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-[11px] text-red-800 leading-snug">
            {rewriteError}
          </div>
        )}
      </div>

      {/* Before / After Diff Preview Card */}
      {sourceSnapshot && rewrittenText && (
        <div className="bg-white rounded-xl border border-[#A8C7FA] p-3 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#041E49]">
              <Wand2 className="w-3.5 h-3.5 text-[#0B57D0]" />
              Pratinjau Hasil
            </span>
            <div className="flex rounded-md bg-stone-100 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode('diff')}
                className={`px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                  previewMode === 'diff' ? 'bg-stone-900 text-white' : 'text-stone-600'
                }`}
              >
                Before/After
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('edit')}
                className={`px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                  previewMode === 'edit' ? 'bg-stone-900 text-white' : 'text-stone-600'
                }`}
              >
                Sunting
              </button>
            </div>
          </div>

          {metaInfo && <div className="text-[9px] font-mono text-stone-400">{metaInfo}</div>}

          {/* Live Before vs After Naturalness / Burstiness / Readability Delta */}
          {beforeAfterScores && (
            <div className="grid grid-cols-3 gap-1 text-[9px] font-mono">
              {[
                {
                  label: 'Kealamian',
                  b: beforeAfterScores.before.naturalnessScore,
                  a: beforeAfterScores.after.naturalnessScore,
                },
                {
                  label: 'Burstiness',
                  b: beforeAfterScores.before.burstinessScore,
                  a: beforeAfterScores.after.burstinessScore,
                },
                {
                  label: 'Keterbacaan',
                  b: beforeAfterScores.before.readabilityScore,
                  a: beforeAfterScores.after.readabilityScore,
                },
              ].map((m) => {
                const delta = m.a - m.b;
                return (
                  <div
                    key={m.label}
                    className="rounded-md bg-stone-50 border border-stone-200 px-1.5 py-1 text-center"
                  >
                    <div className="text-[8px] uppercase text-stone-500">{m.label}</div>
                    <div className="font-bold text-stone-800">
                      {m.b} → {m.a}
                      {delta !== 0 && (
                        <span
                          className={
                            delta > 0 ? ' text-emerald-700 ml-0.5' : ' text-amber-700 ml-0.5'
                          }
                        >
                          ({delta > 0 ? `+${delta}` : delta})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {previewMode === 'diff' ? (
            <div className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-[11px] leading-relaxed max-h-60 overflow-y-auto whitespace-pre-wrap">
              {diffTokens.map((tok, idx) => {
                if (tok.type === 'removed') {
                  return (
                    <span
                      key={idx}
                      className="bg-red-100 text-red-800 line-through decoration-red-500 px-0.5 rounded-xs mr-1"
                    >
                      {tok.text}
                    </span>
                  );
                }
                if (tok.type === 'added') {
                  return (
                    <span
                      key={idx}
                      className="bg-emerald-100 text-emerald-900 font-medium px-0.5 rounded-xs mr-1"
                    >
                      {tok.text}
                    </span>
                  );
                }
                return (
                  <span key={idx} className="text-stone-700 mr-1">
                    {tok.text}
                  </span>
                );
              })}
            </div>
          ) : (
            <textarea
              rows={6}
              value={rewrittenText}
              onChange={(e) => setRewrittenText(e.target.value)}
              className="w-full text-[11px] leading-relaxed p-2 rounded-lg border border-stone-200 focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
            />
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleApplyResult}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              {appliedFlash ? <Check className="w-3.5 h-3.5" /> : <Wand2 className="w-3.5 h-3.5" />}
              {appliedFlash
                ? 'Diterapkan!'
                : isOriginalPreviewMode
                  ? 'Antrekan Patch DOCX'
                  : sourceSnapshot.target === 'custom'
                    ? 'Sisipkan ke Editor'
                    : 'Terapkan ke Dokumen'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              title="Salin hasil"
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-600 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              disabled={rewriting}
              onClick={() => void handleRewrite()}
              title="Parafrase ulang"
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-600 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rewriting ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
