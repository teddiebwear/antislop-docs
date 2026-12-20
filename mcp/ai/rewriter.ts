import { getSavedApiKey } from './config.js';

export type AiProvider = 'gemini' | 'openai' | 'ollama';

export type HumanizeMode =
  | 'anti_slop'
  | 'academic'
  | 'concise'
  | 'formal'
  | 'vary_flow';

export interface AiRewriteRequest {
  text: string;
  mode: HumanizeMode;
  provider: AiProvider;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  documentType?: string;
  instruction?: string;
  diagnosticContext?: {
    title: string;
    message: string;
    surroundingContext?: string;
  };
}

export interface AiRewriteResult {
  rewrittenText: string;
  provider: AiProvider;
  model: string;
  durationMs: number;
}

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  ollama: 'llama3.2',
};

export const DEFAULT_BASE_URLS: Record<AiProvider, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  openai: 'https://api.openai.com/v1',
  ollama: 'http://127.0.0.1:11434',
};

const MODE_INSTRUCTIONS: Record<HumanizeMode, string> = {
  anti_slop:
    'Tulis ulang agar terdengar alami seperti ditulis manusia (anti AI-slop). Hapus klise khas AI (mis. "di era digital yang terus berkembang", "sangat penting untuk dicatat", "memainkan peran krusial", "lanskap yang terus berubah", "delve into", "rich tapestry"), kurangi tanda pisah panjang (—), hindari pembuka transisi klise berulang, dan variasikan panjang serta struktur kalimat (tingkatkan burstiness).',
  academic:
    'Tulis ulang dengan gaya akademik yang jernih, objektif, lugas, dan sesuai EYD V / KBBI. Hindari hiperbola dan kalimat bertele-tele, langsung fokus pada argumen dan fakta.',
  concise:
    'Ringkas dan padatkan teks tanpa menghilangkan informasi inti, data, atau makna teknis. Pecah kalimat yang terlalu panjang (>35 kata) menjadi kalimat yang efektif dan mudah dibaca.',
  formal:
    'Ubah menjadi bahasa resmi/formal sesuai EYD V dan KBBI. Ganti kata percakapan atau tidak baku menjadi padanan formal yang tepat.',
  vary_flow:
    'Perbaiki alur baca dengan memvariasikan struktur kalimat dan pembuka paragraf, serta ganti kata yang berulang (word echo) dengan sinonim yang natural dan akurat.',
};

export function buildRewritePrompts(req: AiRewriteRequest): {
  systemPrompt: string;
  userPrompt: string;
} {
  const modeRule = MODE_INSTRUCTIONS[req.mode] ?? MODE_INSTRUCTIONS.anti_slop;
  const docContext = req.documentType ? `Jenis dokumen: ${req.documentType}.` : '';

  const systemPrompt = [
    'Anda adalah editor bahasa dan humanizer naskah profesional untuk AntiSlop Docs.',
    modeRule,
    docContext,
    'Aturan WAJIB:',
    '1. Pertahankan bahasa asli teks (Indonesia tetap Indonesia, Inggris tetap Inggris).',
    '2. Jangan pernah mengubah, menghapus, atau mengarang kunci sitasi seperti [@Key] atau [@Key1; @Key2], rujukan seperti [[ref:...]] atau [[embed:...]], angka, statistik, nama tokoh, atau fakta teknis.',
    '3. Pertahankan pembagian paragraf jika input terdiri dari beberapa paragraf.',
    '4. Kembalikan HANYA teks hasil perbaikan tanpa pembuka, penjelasan, tanda kutip pembungkus, atau blok kode markdown.',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: string[] = [];
  if (req.diagnosticContext) {
    parts.push(`Temuan yang perlu diperbaiki: ${req.diagnosticContext.title}`);
    parts.push(`Catatan editor: ${req.diagnosticContext.message}`);
    if (req.diagnosticContext.surroundingContext) {
      parts.push(
        `Konteks kalimat sekitar (hanya untuk referensi, kembalikan HANYA pengganti untuk bagian target):\n${req.diagnosticContext.surroundingContext}`
      );
    }
  }
  if (req.instruction && req.instruction.trim()) {
    parts.push(`Instruksi tambahan pengguna: ${req.instruction.trim()}`);
  }
  parts.push(`Teks target untuk ditulis ulang:\n${req.text}`);

  return {
    systemPrompt,
    userPrompt: parts.join('\n\n'),
  };
}

export function cleanRewrittenOutput(raw: string, originalText: string): string {
  let out = raw.trim();
  // Strip wrapping code fences if the model added them
  out = out.replace(/^```(?:\w+)?\s*\n?([\s\S]*?)\n?```$/i, '$1').trim();
  // Strip wrapping quotes only if original text wasn't wrapped in quotes
  const origQuoted =
    (originalText.startsWith('"') && originalText.endsWith('"')) ||
    (originalText.startsWith('“') && originalText.endsWith('”'));
  if (!origQuoted) {
    if (
      (out.startsWith('"') && out.endsWith('"')) ||
      (out.startsWith('“') && out.endsWith('”'))
    ) {
      out = out.slice(1, -1).trim();
    }
  }
  return out;
}

function resolveApiKey(provider: AiProvider, provided?: string): string {
  const trimmed = provided?.trim();
  if (trimmed) return trimmed;
  const saved = getSavedApiKey(provider);
  if (saved) return saved;
  if (provider === 'gemini') {
    return process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '';
  }
  if (provider === 'openai') {
    return (
      process.env.OPENAI_API_KEY?.trim() ||
      process.env.OPENROUTER_API_KEY?.trim() ||
      process.env.GROQ_API_KEY?.trim() ||
      ''
    );
  }
  return '';
}

async function callGemini(
  req: AiRewriteRequest,
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; model: string }> {
  const apiKey = resolveApiKey('gemini', req.apiKey);
  if (!apiKey) {
    throw new Error(
      'Gemini API Key belum diisi. Masukkan API key di Pengaturan AI Humanizer atau set GEMINI_API_KEY.'
    );
  }
  const model = req.model?.trim() || DEFAULT_MODELS.gemini;
  const baseUrl = (req.baseUrl?.trim() || DEFAULT_BASE_URLS.gemini).replace(/\/+$/, '');
  const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.65,
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? '';
  if (!text) {
    throw new Error('Gemini tidak mengembalikan teks hasil parafrase.');
  }
  return { text, model };
}

async function callOpenAiCompatible(
  req: AiRewriteRequest,
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; model: string }> {
  const baseUrl = (req.baseUrl?.trim() || DEFAULT_BASE_URLS.openai).replace(/\/+$/, '');
  const apiKey = resolveApiKey('openai', req.apiKey);
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl);
  if (!apiKey && !isLocal) {
    throw new Error(
      'API Key untuk provider OpenAI-compatible belum diisi. Masukkan API key di Pengaturan AI Humanizer.'
    );
  }

  const model = req.model?.trim() || DEFAULT_MODELS.openai;
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.65,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI-compatible API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new Error('Provider tidak mengembalikan teks hasil parafrase.');
  }
  return { text, model };
}

async function callOllama(
  req: AiRewriteRequest,
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; model: string }> {
  const baseUrl = (req.baseUrl?.trim() || DEFAULT_BASE_URLS.ollama).replace(/\/+$/, '');
  const model = req.model?.trim() || DEFAULT_MODELS.ollama;
  const url = `${baseUrl}/api/chat`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0.65 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    throw new Error(
      `Gagal terhubung ke Ollama di ${baseUrl}. Pastikan Ollama berjalan ('ollama serve'). (${
        err instanceof Error ? err.message : String(err)
      })`
    );
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Ollama error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  const text = data.message?.content?.trim() ?? '';
  if (!text) {
    throw new Error('Ollama tidak mengembalikan teks hasil parafrase.');
  }
  return { text, model };
}

export async function rewriteTextWithAi(req: AiRewriteRequest): Promise<AiRewriteResult> {
  const text = req.text.trim();
  if (!text) {
    throw new Error('Teks yang akan diparafrase tidak boleh kosong.');
  }

  const t0 = performance.now();
  const { systemPrompt, userPrompt } = buildRewritePrompts({ ...req, text });

  let result: { text: string; model: string };
  if (req.provider === 'gemini') {
    result = await callGemini(req, systemPrompt, userPrompt);
  } else if (req.provider === 'openai') {
    result = await callOpenAiCompatible(req, systemPrompt, userPrompt);
  } else if (req.provider === 'ollama') {
    result = await callOllama(req, systemPrompt, userPrompt);
  } else {
    throw new Error(`Provider AI tidak dikenal: ${String(req.provider)}`);
  }

  const cleaned = cleanRewrittenOutput(result.text, text);
  return {
    rewrittenText: cleaned,
    provider: req.provider,
    model: result.model,
    durationMs: Math.round(performance.now() - t0),
  };
}

export async function probeProviderModels(params: {
  provider: AiProvider;
  baseUrl?: string;
  apiKey?: string;
}): Promise<{ ok: boolean; models: string[]; message: string }> {
  const { provider } = params;

  if (provider === 'ollama') {
    const baseUrl = (params.baseUrl?.trim() || DEFAULT_BASE_URLS.ollama).replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      throw new Error(`Ollama tidak merespons (${res.status}) di ${baseUrl}.`);
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = (data.models ?? [])
      .map((m) => m.name)
      .filter((n): n is string => Boolean(n));
    return {
      ok: true,
      models,
      message:
        models.length > 0
          ? `Ollama aktif (${models.length} model lokal ditemukan).`
          : 'Ollama aktif, tetapi belum ada model yang diunduh (jalankan: ollama pull llama3.2).',
    };
  }

  if (provider === 'gemini') {
    const apiKey = resolveApiKey('gemini', params.apiKey);
    if (!apiKey) {
      throw new Error('Masukkan Gemini API Key terlebih dahulu.');
    }
    const baseUrl = (params.baseUrl?.trim() || DEFAULT_BASE_URLS.gemini).replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/models?key=${encodeURIComponent(apiKey)}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gemini API key ditolak (${res.status}): ${txt.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const models = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter((n) => n.startsWith('gemini'))
      .slice(0, 20);
    return {
      ok: true,
      models,
      message: `Koneksi Gemini API berhasil (${models.length} model tersedia).`,
    };
  }

  // OpenAI-compatible
  const baseUrl = (params.baseUrl?.trim() || DEFAULT_BASE_URLS.openai).replace(/\/+$/, '');
  const apiKey = resolveApiKey('openai', params.apiKey);
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(`${baseUrl}/models`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Gagal mengakses ${baseUrl}/models (${res.status}): ${txt.slice(0, 200)}`);
  }
  const data = (await res.json()) as { data?: Array<{ id?: string }> };
  const models = (data.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => Boolean(id))
    .slice(0, 30);
  return {
    ok: true,
    models,
    message: `Koneksi berhasil (${models.length} model terdeteksi).`,
  };
}
