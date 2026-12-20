const CUSTOM_DICT_KEY = 'antislop_custom_dictionary_v1';

export function loadCustomDictionary(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DICT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((v): v is string => typeof v === 'string')
          .map((w) => w.trim().toLowerCase())
          .filter(Boolean)
      )
    ).sort();
  } catch {
    return [];
  }
}

export function saveCustomDictionary(words: string[]): string[] {
  const normalized = Array.from(
    new Set(words.map((w) => w.trim().toLowerCase()).filter(Boolean))
  ).sort();
  try {
    localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  return normalized;
}
