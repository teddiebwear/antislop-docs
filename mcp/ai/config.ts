import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AiProvider, HumanizeMode } from './rewriter.js';

export const AI_CONFIG_DIR = path.join(os.homedir(), '.config', 'antislop-docs');
export const AI_CONFIG_FILE = path.join(AI_CONFIG_DIR, 'ai-config.json');

export interface SavedAiConfig {
  provider: AiProvider;
  model: string;
  baseUrl: string;
  apiKeys?: Partial<Record<AiProvider, string>>;
  defaultMode?: HumanizeMode;
}

export function loadSavedAiConfig(): SavedAiConfig | null {
  if (!fs.existsSync(AI_CONFIG_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(AI_CONFIG_FILE, 'utf-8')) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const rec = raw as Record<string, unknown>;
    const provider: AiProvider =
      rec.provider === 'gemini' || rec.provider === 'openai' || rec.provider === 'ollama'
        ? rec.provider
        : 'gemini';
    return {
      provider,
      model: typeof rec.model === 'string' ? rec.model : '',
      baseUrl: typeof rec.baseUrl === 'string' ? rec.baseUrl : '',
      apiKeys:
        rec.apiKeys && typeof rec.apiKeys === 'object'
          ? (rec.apiKeys as Partial<Record<AiProvider, string>>)
          : {},
      defaultMode: typeof rec.defaultMode === 'string' ? (rec.defaultMode as HumanizeMode) : 'anti_slop',
    };
  } catch {
    return null;
  }
}

export function saveAiConfigToDisk(patch: {
  provider: AiProvider;
  model: string;
  baseUrl: string;
  apiKey?: string;
  defaultMode?: HumanizeMode;
}): SavedAiConfig {
  fs.mkdirSync(AI_CONFIG_DIR, { recursive: true });
  const existing = loadSavedAiConfig();
  const apiKeys: Partial<Record<AiProvider, string>> = { ...(existing?.apiKeys ?? {}) };
  if (patch.apiKey !== undefined && patch.apiKey.trim()) {
    apiKeys[patch.provider] = patch.apiKey.trim();
  }

  const next: SavedAiConfig = {
    provider: patch.provider,
    model: patch.model,
    baseUrl: patch.baseUrl,
    apiKeys,
    defaultMode: patch.defaultMode ?? existing?.defaultMode ?? 'anti_slop',
  };

  const tmp = path.join(AI_CONFIG_DIR, `.ai-config-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, AI_CONFIG_FILE);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
  return next;
}

export function maskSecret(secret?: string): string {
  if (!secret || secret.length < 8) return secret ? '••••' : '';
  return `${secret.slice(0, 4)}••••${secret.slice(-4)}`;
}

export function getSavedApiKey(provider: AiProvider): string {
  const cfg = loadSavedAiConfig();
  return cfg?.apiKeys?.[provider]?.trim() ?? '';
}
