import type { CustomStylePack, CustomStyleRule } from '../types/thesis';

const STYLE_PACKS_STORAGE_KEY = 'antislop-docs:style-packs:v1';

export const BUILTIN_STYLE_PACKS: CustomStylePack[] = [
  {
    id: 'pack-tata-naskah-dinas',
    name: 'Tata Naskah Dinas Resmi (ANRI / Instansi)',
    institution: 'Instansi Pemerintah & Lembaga Resmi',
    description:
      'Menyeragamkan diksi surat dinas, berita acara, dan laporan resmi sesuai bahasa baku pemerintahan.',
    enabled: false,
    rules: [
      {
        id: 'tnd-1',
        wrongTerm: 'merubah',
        preferredTerm: 'mengubah',
        reason: 'Bentuk baku tata naskah dinas adalah "mengubah".',
      },
      {
        id: 'tnd-2',
        wrongTerm: 'dimana',
        preferredTerm: 'yang',
        reason: 'Hindari kata tanya "dimana" sebagai penghubung dalam naskah dinas.',
      },
      {
        id: 'tnd-3',
        wrongTerm: 'dikarenakan',
        preferredTerm: 'karena',
        reason: 'Kata "dikarenakan" tidak baku dalam surat dinas; gunakan "karena" atau "disebabkan oleh".',
      },
      {
        id: 'tnd-4',
        wrongTerm: 'menghimbau',
        preferredTerm: 'mengimbau',
        reason: 'Kata dasar "imbau" menjadi "mengimbau" menurut KBBI.',
      },
      {
        id: 'tnd-5',
        wrongTerm: 'silahkan',
        preferredTerm: 'silakan',
        reason: 'Bentuk baku menurut KBBI adalah "silakan", bukan "silahkan".',
      },
    ],
    formatPatch: {
      fontFamily: 'Arial',
      fontSizePt: 12,
      lineSpacing: 1.15,
      marginsCm: { top: 2.5, left: 3, bottom: 2.5, right: 2.5 },
    },
  },
  {
    id: 'pack-akademik-indonesia',
    name: 'Gaya Bahasa Ilmiah Indonesia (Padanan Istilah)',
    institution: 'Perguruan Tinggi Indonesia',
    description:
      'Mengutamakan padanan istilah bahasa Indonesia resmi (daring, luring, peladen, antarmuka, basis data) dibanding serapan mentah.',
    enabled: false,
    rules: [
      {
        id: 'akad-1',
        wrongTerm: 'database',
        preferredTerm: 'basis data',
        reason: 'Gunakan padanan istilah baku "basis data" dalam karya ilmiah bahasa Indonesia.',
      },
      {
        id: 'akad-2',
        wrongTerm: 'interface',
        preferredTerm: 'antarmuka',
        reason: 'Padanan istilah resmi untuk "interface" adalah "antarmuka".',
      },
      {
        id: 'akad-3',
        wrongTerm: 'user',
        preferredTerm: 'pengguna',
        reason: 'Gunakan "pengguna" agar konsisten berbahasa Indonesia ilmiah.',
      },
      {
        id: 'akad-4',
        wrongTerm: 'error',
        preferredTerm: 'galat',
        reason: 'Padanan baku bidang komputasi untuk "error" adalah "galat" atau "kesalahan".',
      },
    ],
    formatPatch: {
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 1.5,
      marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    },
  },
  {
    id: 'pack-korporat-profesional',
    name: 'Komunikasi Bisnis & Korporat Ringkas',
    institution: 'Perusahaan & Konsultan',
    description:
      'Menghindari frasa birokratis bertele-tele dalam proposal bisnis, SOP, dan laporan eksekutif.',
    enabled: false,
    rules: [
      {
        id: 'corp-1',
        wrongTerm: 'bersama ini kami sampaikan',
        preferredTerm: 'kami menyampaikan',
        reason: 'Gunakan kalimat aktif langsung agar laporan/proposal lebih ringkas.',
      },
      {
        id: 'corp-2',
        wrongTerm: 'pada dasarnya',
        preferredTerm: 'intinya',
        reason: 'Frasa pengisi yang dapat dipadatkan dalam dokumen eksekutif.',
      },
    ],
    formatPatch: {
      fontFamily: 'Calibri',
      fontSizePt: 11,
      lineSpacing: 1.15,
      marginsCm: { top: 2.5, left: 2.5, bottom: 2.5, right: 2.5 },
    },
  },
];

export function loadStylePacks(): CustomStylePack[] {
  try {
    const raw = localStorage.getItem(STYLE_PACKS_STORAGE_KEY);
    if (!raw) return BUILTIN_STYLE_PACKS;
    const parsed = JSON.parse(raw) as CustomStylePack[];
    if (!Array.isArray(parsed) || parsed.length === 0) return BUILTIN_STYLE_PACKS;
    // Merge built-ins that might not exist in older saved list
    const existingIds = new Set(parsed.map((p) => p.id));
    const missingBuiltins = BUILTIN_STYLE_PACKS.filter((b) => !existingIds.has(b.id));
    return [...parsed, ...missingBuiltins];
  } catch {
    return BUILTIN_STYLE_PACKS;
  }
}

export function saveStylePacks(packs: CustomStylePack[]): CustomStylePack[] {
  try {
    localStorage.setItem(STYLE_PACKS_STORAGE_KEY, JSON.stringify(packs));
  } catch {
    // ignore storage quota errors
  }
  return packs;
}

export function getActiveCustomRules(packs: CustomStylePack[]): CustomStyleRule[] {
  const out: CustomStyleRule[] = [];
  for (const pack of packs) {
    if (!pack.enabled) continue;
    for (const r of pack.rules) {
      if (r.wrongTerm?.trim()) out.push(r);
    }
  }
  return out;
}

export function parseImportedStylePackJson(rawJson: string): CustomStylePack | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<CustomStylePack>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.name !== 'string' || !Array.isArray(parsed.rules)) return null;
    const cleanRules: CustomStyleRule[] = parsed.rules
      .filter((r) => r && typeof r.wrongTerm === 'string' && r.wrongTerm.trim().length > 0)
      .map((r, i) => ({
        id: r.id || `rule-${Date.now()}-${i}`,
        wrongTerm: r.wrongTerm.trim(),
        preferredTerm: typeof r.preferredTerm === 'string' ? r.preferredTerm.trim() : '',
        reason: typeof r.reason === 'string' ? r.reason.trim() : 'Aturan gaya kustom',
        caseSensitive: Boolean(r.caseSensitive),
      }));

    return {
      id:
        typeof parsed.id === 'string' && parsed.id.trim()
          ? parsed.id
          : `pack-${Date.now().toString(36)}`,
      name: parsed.name.trim(),
      institution:
        typeof parsed.institution === 'string' ? parsed.institution.trim() : 'Instansi Kustom',
      description:
        typeof parsed.description === 'string'
          ? parsed.description.trim()
          : 'Paket aturan gaya bahasa kustom.',
      enabled: true,
      rules: cleanRules,
      formatPatch: parsed.formatPatch,
    };
  } catch {
    return null;
  }
}
