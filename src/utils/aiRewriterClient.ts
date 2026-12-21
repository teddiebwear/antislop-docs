export type AiProvider = 'gemini' | 'openai' | 'ollama';

export type HumanizeMode =
  | 'anti_slop'
  | 'academic'
  | 'concise'
  | 'formal'
  | 'vary_flow';

export interface AiRewriterSettings {
  provider: AiProvider;
  model: string;
  baseUrl: string;
  apiKey: string;
  defaultMode: HumanizeMode;
}

export interface AiRewriteResponse {
  rewrittenText: string;
  provider: AiProvider;
  model: string;
  durationMs: number;
}

export interface AiProbeResponse {
  ok: boolean;
  models: string[];
  message: string;
}

export interface HumanizeModeOption {
  id: HumanizeMode;
  label: string;
  shortDesc: string;
}

export const HUMANIZE_MODE_OPTIONS: HumanizeModeOption[] = [
  {
    id: 'anti_slop',
    label: 'Anti AI-Slop',
    shortDesc: 'Hapus klise AI, perbaiki ritme kalimat agar alami seperti tulisan manusia',
  },
  {
    id: 'academic',
    label: 'Akademik Natural',
    shortDesc: 'Gaya ilmiah lugas & objektif sesuai EYD V tanpa kalimat klise',
  },
  {
    id: 'concise',
    label: 'Ringkas & Padat',
    shortDesc: 'Pecah kalimat panjang & pangkas frasa bertele-tele',
  },
  {
    id: 'formal',
    label: 'Formal EYD V',
    shortDesc: 'Ubah bahasa santai/percakapan menjadi ragam resmi & baku',
  },
  {
    id: 'vary_flow',
    label: 'Variasi Kalimat',
    shortDesc: 'Ubah pembuka paragraf berulang & repetisi kata (word echo)',
  },
];

export const PROVIDER_DEFAULTS: Record<AiProvider, { baseUrl: string; model: string; label: string }> = {
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
  },
  openai: {
    label: 'OpenAI-Compatible',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  ollama: {
    label: 'Ollama (Lokal)',
    baseUrl: 'http://127.0.0.1:11434',
    model: 'llama3.2',
  },
};

export const OPENAI_COMPAT_PRESETS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'LM Studio', baseUrl: 'http://127.0.0.1:1234/v1', model: 'local-model' },
];

const SETTINGS_STORAGE_KEY = 'antislop_ai_rewriter_settings_v1';
const STANDALONE_BRIDGE_BASE = 'http://127.0.0.1:43115';

export function loadAiSettings(): AiRewriterSettings {
  const fallback: AiRewriterSettings = {
    provider: 'gemini',
    model: PROVIDER_DEFAULTS.gemini.model,
    baseUrl: PROVIDER_DEFAULTS.gemini.baseUrl,
    apiKey: '',
    defaultMode: 'anti_slop',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiRewriterSettings>;
    const provider: AiProvider =
      parsed.provider === 'gemini' || parsed.provider === 'openai' || parsed.provider === 'ollama'
        ? parsed.provider
        : 'gemini';
    return {
      provider,
      model: parsed.model || PROVIDER_DEFAULTS[provider].model,
      baseUrl: parsed.baseUrl || PROVIDER_DEFAULTS[provider].baseUrl,
      apiKey: parsed.apiKey ?? '',
      defaultMode: parsed.defaultMode || 'anti_slop',
    };
  } catch {
    return fallback;
  }
}

export function saveAiSettings(settings: AiRewriterSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

async function callBridgeJson<T>(endpoint: string, body: unknown): Promise<T> {
  let response: Response | null = null;
  let lastError: unknown;
  const candidates = [`/api/mcp${endpoint}`, `${STANDALONE_BRIDGE_BASE}/api/mcp${endpoint}`];

  for (const url of candidates) {
    try {
      const controller = new AbortController();
      const timeoutId = globalThis.setTimeout(() => controller.abort(), 2500);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      globalThis.clearTimeout(timeoutId);
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('application/json')) continue;
      response = res;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!response) {
    throw new Error(
      `Bridge AI lokal tidak aktif. Jalankan 'npm run dev' atau 'npm run mcp:bridge'.${
        lastError instanceof Error ? ` (${lastError.message})` : ''
      }`
    );
  }

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : `AI request gagal (${response.status})`
    );
  }
  return data as T;
}

export interface SecureAiConfigStatus {
  hasSavedConfig: boolean;
  configFile: string;
  provider: AiProvider;
  model: string;
  baseUrl: string;
  defaultMode: HumanizeMode;
  hasApiKey: boolean;
  maskedApiKey: string;
  savedProviders: string[];
}

export async function loadSecureAiConfig(): Promise<SecureAiConfigStatus | null> {
  for (const url of ['/api/mcp/ai/config', `${STANDALONE_BRIDGE_BASE}/api/mcp/ai/config`]) {
    try {
      const res = await fetch(url);
      const ct = res.headers.get('content-type') ?? '';
      if (!res.ok || !ct.includes('application/json')) continue;
      return (await res.json()) as SecureAiConfigStatus;
    } catch {
      // try next
    }
  }
  return null;
}

export async function saveSecureAiConfig(settings: AiRewriterSettings): Promise<{
  saved: boolean;
  configFile?: string;
  maskedApiKey?: string;
}> {
  try {
    return await callBridgeJson<{ saved: boolean; configFile?: string; maskedApiKey?: string }>(
      '/ai/config',
      {
        provider: settings.provider,
        model: settings.model,
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey || undefined,
        defaultMode: settings.defaultMode,
      }
    );
  } catch {
    return { saved: false };
  }
}

async function directBrowserRewriteFallback(params: {
  text: string;
  mode: HumanizeMode;
  settings: AiRewriterSettings;
  documentType?: string;
  instruction?: string;
  diagnosticContext?: {
    title: string;
    message: string;
    surroundingContext?: string;
  };
}): Promise<AiRewriteResponse> {
  const { settings, text, mode, documentType, instruction, diagnosticContext } = params;
  const t0 = performance.now();
  const diagNote = diagnosticContext
    ? ` Fokus perbaikan: ${diagnosticContext.title} — ${diagnosticContext.message}.`
    : '';
  const sysPrompt =
    `Anda adalah editor humanizer untuk AntiSlop Docs (${documentType ?? 'Dokumen'}). ` +
    `Mode: ${mode}. Pertahankan bahasa asli dokumen (Indonesia atau English), sitasi [@Key], rujukan [[ref:...]], dan fakta. ` +
    `Kembalikan HANYA hasil teks tanpa penjelasan.${diagNote}${instruction ? ` Instruksi: ${instruction}` : ''}`;

  if (settings.provider === 'gemini') {
    if (!settings.apiKey.trim()) {
      throw new Error('Gemini API Key belum diisi. Masukkan API Key dari Google AI Studio terlebih dahulu.');
    }
    const base = (settings.baseUrl || PROVIDER_DEFAULTS.gemini.baseUrl).replace(/\/+$/, '');
    const model = (settings.model || PROVIDER_DEFAULTS.gemini.model).replace(/^models\//, '');
    const res = await fetch(
      `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: 'user', parts: [{ text }] }],
        }),
      }
    );
    if (!res.ok) {
      const errBody = await res.text();
      let detail = errBody.slice(0, 220);
      try {
        const parsed = JSON.parse(errBody) as { error?: { message?: string } };
        if (parsed.error?.message) detail = parsed.error.message;
      } catch {
        // keep raw slice
      }
      throw new Error(`Gemini API error (${res.status}): ${detail}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const out =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';
    return { rewrittenText: out, provider: 'gemini', model, durationMs: Math.round(performance.now() - t0) };
  }

  if (settings.provider === 'openai') {
    const base = (settings.baseUrl || PROVIDER_DEFAULTS.openai.baseUrl).replace(/\/+$/, '');
    const model = settings.model || PROVIDER_DEFAULTS.openai.model;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (settings.apiKey.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`OpenAI-compatible error (${res.status}): ${errBody.slice(0, 220)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const out = data.choices?.[0]?.message?.content?.trim() ?? '';
    return { rewrittenText: out, provider: 'openai', model, durationMs: Math.round(performance.now() - t0) };
  }

  if (settings.provider === 'ollama') {
    const base = (settings.baseUrl || PROVIDER_DEFAULTS.ollama.baseUrl).replace(/\/+$/, '');
    const model = settings.model || PROVIDER_DEFAULTS.ollama.model;
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Ollama error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    const out = data.message?.content?.trim() ?? '';
    return { rewrittenText: out, provider: 'ollama', model, durationMs: Math.round(performance.now() - t0) };
  }

  throw new Error('Provider AI tidak dikenali.');
}

async function directBrowserProbeFallback(
  settings: Pick<AiRewriterSettings, 'provider' | 'baseUrl' | 'apiKey'>
): Promise<AiProbeResponse> {
  if (settings.provider === 'gemini') {
    const key = settings.apiKey.trim();
    if (!key) {
      throw new Error('API Key Google Gemini belum diisi.');
    }
    const base = (settings.baseUrl || PROVIDER_DEFAULTS.gemini.baseUrl).replace(/\/+$/, '');
    const res = await fetch(`${base}/models?key=${encodeURIComponent(key)}`);
    if (!res.ok) {
      const errBody = await res.text();
      let detail = errBody.slice(0, 220);
      try {
        const parsed = JSON.parse(errBody) as { error?: { message?: string } };
        if (parsed.error?.message) detail = parsed.error.message;
      } catch {
        // ignore
      }
      throw new Error(`Koneksi Gemini gagal (${res.status}): ${detail}`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const models = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter((name) => /^gemini-/i.test(name));

    // Prioritize latest flash/pro models first
    models.sort((a, b) => {
      const score = (n: string) =>
        n === 'gemini-2.5-flash'
          ? 0
          : n.startsWith('gemini-2.5-')
            ? 1
            : n.startsWith('gemini-2.0-')
              ? 2
              : 3;
      return score(a) - score(b) || a.localeCompare(b);
    });

    return {
      ok: true,
      models: models.length > 0 ? models : [PROVIDER_DEFAULTS.gemini.model],
      message: `Terhubung langsung ke Google Gemini (${models.length} model tersedia).`,
    };
  }

  if (settings.provider === 'openai') {
    const base = (settings.baseUrl || PROVIDER_DEFAULTS.openai.baseUrl).replace(/\/+$/, '');
    const headers: Record<string, string> = {};
    if (settings.apiKey.trim()) {
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    }
    const res = await fetch(`${base}/models`, { headers });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Koneksi OpenAI-Compatible gagal (${res.status}): ${errBody.slice(0, 220)}`);
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (data.data ?? [])
      .map((m) => m.id ?? '')
      .filter(Boolean)
      .slice(0, 40);
    return {
      ok: true,
      models,
      message: `Terhubung langsung ke endpoint OpenAI-Compatible (${models.length} model).`,
    };
  }

  // Ollama direct local probe
  const base = (settings.baseUrl || PROVIDER_DEFAULTS.ollama.baseUrl).replace(/\/+$/, '');
  const res = await fetch(`${base}/api/tags`);
  if (!res.ok) {
    throw new Error(`Gagal terhubung ke Ollama (${res.status}). Pastikan Ollama sedang berjalan.`);
  }
  const data = (await res.json()) as { models?: Array<{ name?: string }> };
  const models = (data.models ?? []).map((m) => m.name ?? '').filter(Boolean);
  return {
    ok: true,
    models,
    message: `Terhubung langsung ke Ollama lokal (${models.length} model).`,
  };
}

export async function requestAiRewrite(params: {
  text: string;
  mode: HumanizeMode;
  settings: AiRewriterSettings;
  documentType?: string;
  instruction?: string;
  diagnosticContext?: {
    title: string;
    message: string;
    surroundingContext?: string;
  };
}): Promise<AiRewriteResponse> {
  try {
    return await callBridgeJson<AiRewriteResponse>('/ai/rewrite', {
      text: params.text,
      mode: params.mode,
      provider: params.settings.provider,
      model: params.settings.model,
      baseUrl: params.settings.baseUrl,
      apiKey: params.settings.apiKey,
      documentType: params.documentType,
      instruction: params.instruction,
      diagnosticContext: params.diagnosticContext,
    });
  } catch (err) {
    // Fallback to direct browser/desktop API call if local bridge is unreachable (e.g. standalone .exe)
    if (err instanceof Error && err.message.includes('Bridge AI lokal tidak aktif')) {
      return directBrowserRewriteFallback(params);
    }
    throw err;
  }
}

export async function requestAiRewriteStream(
  params: {
    text: string;
    mode: HumanizeMode;
    settings: AiRewriterSettings;
    documentType?: string;
    instruction?: string;
  },
  onDelta: (delta: string) => void
): Promise<AiRewriteResponse> {
  const payload = JSON.stringify({
    text: params.text,
    mode: params.mode,
    provider: params.settings.provider,
    model: params.settings.model,
    baseUrl: params.settings.baseUrl,
    apiKey: params.settings.apiKey,
    documentType: params.documentType,
    instruction: params.instruction,
  });

  let response: Response | null = null;
  for (const url of ['/api/mcp/ai/rewrite-stream', `${STANDALONE_BRIDGE_BASE}/api/mcp/ai/rewrite-stream`]) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('text/event-stream')) continue;
      response = res;
      break;
    } catch {
      // try next
    }
  }

  // Fallback to non-streaming call (including browser fallback) when SSE bridge is unavailable
  if (!response || !response.body) {
    const res = await requestAiRewrite(params);
    onDelta(res.rewrittenText);
    return res;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';
  let finalResult: AiRewriteResponse | null = null;
  let streamError: string | null = null;
  let accumulated = '';

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const l of lines) {
      if (l.startsWith('event:')) eventName = l.slice(6).trim();
      else if (l.startsWith('data:')) dataLines.push(l.slice(5).trim());
    }
    const rawData = dataLines.join('\n');
    if (!rawData) return;
    currentEvent = eventName;
    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      if (currentEvent === 'chunk' && typeof parsed.delta === 'string') {
        accumulated += parsed.delta;
        onDelta(parsed.delta);
      } else if (currentEvent === 'done') {
        finalResult = parsed as unknown as AiRewriteResponse;
      } else if (currentEvent === 'error' && typeof parsed.error === 'string') {
        streamError = parsed.error;
      }
    } catch {
      // ignore malformed chunk
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      if (block.trim()) processBlock(block);
    }
  }
  if (buffer.trim()) processBlock(buffer);

  if (streamError) {
    throw new Error(streamError);
  }
  if (finalResult) {
    return finalResult;
  }
  return {
    rewrittenText: accumulated.trim(),
    provider: params.settings.provider,
    model: params.settings.model,
    durationMs: 0,
  };
}

export async function probeAiProvider(
  settings: Pick<AiRewriterSettings, 'provider' | 'baseUrl' | 'apiKey'>
): Promise<AiProbeResponse> {
  try {
    return await callBridgeJson<AiProbeResponse>('/ai/models', {
      provider: settings.provider,
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
    });
  } catch (err) {
    // Direct API probe fallback when running standalone desktop .exe without Node bridge
    if (err instanceof Error && err.message.includes('Bridge AI lokal tidak aktif')) {
      return directBrowserProbeFallback(settings);
    }
    throw err;
  }
}

export function extractSurroundingContext(
  plainText: string,
  start: number,
  end: number,
  radius = 180
): string {
  const from = Math.max(0, start - radius);
  const to = Math.min(plainText.length, end + radius);
  return plainText.slice(from, to).trim();
}

export function plainTextToParagraphsHtml(text: string): string {
  const escape = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const paragraphs = text
    .split(/\n{2,}|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return '<p></p>';
  return paragraphs.map((p) => `<p>${escape(p)}</p>`).join('');
}
