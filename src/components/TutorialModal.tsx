import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  FileText,
  GraduationCap,
  HelpCircle,
  Keyboard,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';

interface TutorialModalProps {
  onClose: () => void;
  onJumpToTab: (tab: 'audit' | 'humanizer' | 'references' | 'media' | 'format') => void;
  onOpenTemplates: () => void;
  onOpenBackups: () => void;
}

interface TutorialStep {
  id: string;
  badge: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  bullets: Array<{ heading: string; desc: string }>;
  tip: string;
  actionLabel?: string;
  onAction?: (props: TutorialModalProps) => void;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'start',
    badge: 'Langkah 1 dari 6',
    title: 'Membuka, Mengimpor & Menyunting Dokumen',
    icon: FileText,
    summary:
      'AntiSlop Docs mendukung 12 format dokumen (Skripsi, Makalah, Proposal, Laporan, Berita Acara, Notulen, Surat Resmi, CV, SOP, Kontrak) dengan penyimpanan local-first.',
    bullets: [
      {
        heading: 'Buka / Seret File (.docx, .pdf, .txt, .md)',
        desc: 'Klik tombol "+ Add File" (Ctrl+O) di pojok kanan atas atau drag-and-drop file langsung ke editor.',
      },
      {
        heading: 'Pratinjau Fisik Asli .docx (Non-Destruktif)',
        desc: 'File Word asli ditampilkan utuh (logo, kop, tabel, margin). Perbaikan diantrekan lalu ditambal langsung ke XML asli saat klik "Terapkan & Unduh DOCX Asli".',
      },
      {
        heading: 'Auto-Detect & 12 Template',
        desc: 'Sistem mendeteksi otomatis jenis dokumen Anda dan mengecek kelengkapan struktur bab/bagiannya.',
      },
    ],
    tip: 'Gunakan tombol "Baru dari Template" di menu File untuk langsung membuat kerangka Skripsi, Makalah, atau Surat Resmi.',
    actionLabel: 'Buka Galeri 12 Template →',
    onAction: (p) => {
      p.onClose();
      p.onOpenTemplates();
    },
  },
  {
    id: 'audit',
    badge: 'Langkah 2 dari 6',
    title: 'Pemeriksa AI-Slop, EYD V, Spellchecker & Kemiripan',
    icon: Sparkles,
    summary:
      'Tab "Periksa" menganalisis tulisan secara real-time untuk menghilangkan ciri teks AI, kesalahan KBBI/EYD V, typo acak, dan paragraf terlalu panjang.',
    bullets: [
      {
        heading: 'Skor Kealamian, Burstiness, Kosakata & Keterbacaan',
        desc: 'Pantau variasi panjang kalimat (Burstiness), Flesch Reading Ease, Gunning Fog Index, dan peringatan Wall of Text (>150 kata).',
      },
      {
        heading: 'Perbaiki Semua Otomatis (1-Klik Fix All)',
        desc: 'Klik "Perbaiki Semua Otomatis" untuk membereskan 70+ aturan KBBI, imbuhan di- pasif, pleonasme, kata ganda, dan typo dalam satu transaksi (bisa Ctrl+Z).',
      },
      {
        heading: 'Kamus Kustom & Cek Kemiripan Lokal (5-gram)',
        desc: 'Klik "+ Kamus" pada istilah khusus agar diabaikan lintas proyek, dan buka panel "Kamus Kustom & Cek Kemiripan" untuk mengecek duplikasi antar bab atau terhadap sumber PDF.',
      },
    ],
    tip: 'Klik kartu temuan mana saja di panel kanan untuk langsung menyorot posisi teksnya di editor.',
    actionLabel: 'Buka Tab Periksa →',
    onAction: (p) => {
      p.onJumpToTab('audit');
      p.onClose();
    },
  },
  {
    id: 'humanizer',
    badge: 'Langkah 3 dari 6',
    title: 'AI Humanizer / Paraphraser (Multi-Provider)',
    icon: Bot,
    summary:
      'Ubah kalimat kaku atau pola AI-slop menjadi bahasa alami manusia dengan tetap menjaga sitasi [@Key], rujukan [[ref:...]], dan fakta teknis.',
    bullets: [
      {
        heading: 'Pilih Provider Favorit Anda',
        desc: 'Buka tab "AI", pilih Google Gemini, OpenAI-Compatible (OpenAI, OpenRouter, Groq, DeepSeek, LM Studio), atau Ollama lokal (100% offline & gratis). Klik "Simpan Aman" untuk menyimpan API key di disk lokal.',
      },
      {
        heading: 'Floating Bubble Menu (Tercepat!)',
        desc: 'Blok kalimat/paragraf di editor → muncul toolbar melayang berisi "Humanize", "Ringkas", dan "Formal EYD". Hasilnya mengalir real-time (streaming)!',
      },
      {
        heading: 'Pratinjau Before/After & Kenaikan Skor',
        desc: 'Bandingkan diff merah/hijau serta perubahan skor Kealamian & Burstiness sebelum menekan "Terapkan ke Dokumen". Tersedia juga tombol "Parafrase AI" langsung di kartu temuan tab Periksa.',
      },
    ],
    tip: 'Tekan Ctrl+Shift+H kapan saja untuk langsung membuka panel AI Humanizer.',
    actionLabel: 'Atur & Coba AI Humanizer →',
    onAction: (p) => {
      p.onJumpToTab('humanizer');
      p.onClose();
    },
  },
  {
    id: 'citations',
    badge: 'Langkah 4 dari 6',
    title: 'Manajer Sitasi: Crossref DOI, Google Scholar & Mendeley',
    icon: GraduationCap,
    summary:
      'Kelola referensi akademik tanpa salah format, cegah sitasi fiktif, dan cari sumber pendukung langsung dari dalam editor.',
    bullets: [
      {
        heading: '5 Gaya Sitasi + Ekspor .bib',
        desc: 'Ganti gaya sitasi antara APA, IEEE, Harvard, Chicago, dan Vancouver secara instan. Ekspor seluruh Daftar Pustaka ke file BibTeX (.bib) dengan 1 klik.',
      },
      {
        heading: 'Google Scholar & Mendeley MCP',
        desc: 'Di tab "Sitasi", pilih "Scholar" untuk mencari artikel/profil penulis, atau "Mendeley" untuk mengakses pustaka pribadi, mengimpor 1 folder BibTeX, melihat Highlight/Catatan PDF, dan cek kemiripan langsung terhadap PDF Mendeley.',
      },
      {
        heading: 'Radar Klaim Tanpa Sitasi',
        desc: 'Saat temuan "Klaim Tanpa Bukti" muncul di tab Periksa, klik "Cari di Scholar" atau "Cari di Mendeley" untuk langsung mencari paper pendukung lalu ketik [@ di editor untuk menyisipkan sitasi.',
      },
    ],
    tip: 'Klik ikon kaca pembesar pada setiap item Daftar Pustaka untuk verifikasi DOI/judul ke Crossref (Anti-Halusinasi).',
    actionLabel: 'Buka Tab Sitasi & MCP →',
    onAction: (p) => {
      p.onJumpToTab('references');
      p.onClose();
    },
  },
  {
    id: 'workflow',
    badge: 'Langkah 5 dari 6',
    title: 'Media, Konsistensi Bab & Auto-Backup Lokal',
    icon: Layers,
    summary:
      'Jaga konsistensi seluruh naskah panjang dan pastikan pekerjaan Anda selalu aman dari kehilangan data.',
    bullets: [
      {
        heading: 'Rujukan Silang Gambar & Tabel Dinamis',
        desc: 'Daftarkan gambar/tabel di tab "Media" lalu ketik [[ref: di editor. Penomoran "Gambar 4.1" / "Tabel 3.2" diperbarui otomatis saat bab dipindah.',
      },
      {
        heading: 'Matriks Konsistensi Bab I ↔ V & Snapshot Diff',
        desc: 'Buka menu "Alat & Add-on" untuk memeriksa keselarasan rumusan masalah Bab I dengan kesimpulan Bab V, serta membandingkan revisi lewat Snapshot.',
      },
      {
        heading: 'Auto-Backup Lokal Berkala (~/.antislop-backups)',
        desc: 'Selain IndexedDB browser, aplikasi otomatis menyimpan cadangan JSON lokal setiap 5 menit (hingga 20 versi per proyek) yang dapat dipulihkan 1 klik lewat File → Kelola & Pulihkan Backup Lokal.',
      },
    ],
    tip: 'Tekan Ctrl+S kapan saja untuk menyimpan Snapshot Versi instan sebelum melakukan revisi besar.',
    actionLabel: 'Lihat Manajer Backup Lokal →',
    onAction: (p) => {
      p.onClose();
      p.onOpenBackups();
    },
  },
  {
    id: 'shortcuts',
    badge: 'Langkah 6 dari 6',
    title: 'Pintasan Keyboard & Mode Kerja Nyaman',
    icon: Keyboard,
    summary:
      'Gunakan pintasan keyboard, Mode Gelap (Dark Mode), dan Mode Fokus (Zen Mode) untuk menulis lebih cepat dan nyaman.',
    bullets: [
      {
        heading: 'Pintasan Utama',
        desc: 'Ctrl+O (Buka File) · Ctrl+S (Simpan Snapshot) · Ctrl+F / Ctrl+H (Cari & Ganti) · Ctrl+Shift+H (AI Humanizer) · Ctrl+P (Cetak / PDF) · F1 (Buka Panduan ini).',
      },
      {
        heading: 'Autocomplete Cepat di Editor',
        desc: 'Ketik [@ untuk menyisipkan sitasi dari Daftar Pustaka, atau ketik [[ref: untuk menyisipkan rujukan Gambar/Tabel.',
      },
      {
        heading: 'Dark Mode & Zen Mode',
        desc: 'Klik ikon Bulan/Matahari di menu bar kanan atas untuk Mode Gelap, atau klik "Zen" untuk menyembunyikan seluruh panel samping saat fokus menulis.',
      },
    ],
    tip: 'Anda bisa membuka panduan ini kembali kapan saja lewat tombol "? Panduan" di pojok kanan atas atau menekan tombol F1.',
  },
];

export const TUTORIAL_SEEN_KEY = 'antislop_tutorial_seen_v1';

export const TutorialModal: React.FC<TutorialModalProps> = (props) => {
  const { onClose } = props;
  const [stepIdx, setStepIdx] = useState(0);
  const step = TUTORIAL_STEPS[stepIdx];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
    } catch {
      // ignore
    }
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 bg-[#F7F9FC]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#D3E3FD] text-[#0B57D0] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#0B57D0]">
                Panduan AntiSlop Docs · {step.badge}
              </div>
              <h2 className="text-sm font-bold text-stone-900 truncate">{step.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            title="Tutup panduan"
            className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Navigation Pills */}
        <div className="px-5 py-2 border-b border-stone-100 flex items-center gap-1.5 overflow-x-auto">
          {TUTORIAL_STEPS.map((s, idx) => {
            const active = idx === stepIdx;
            const visited = idx < stepIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B57D0] text-white'
                    : visited
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {visited && <CheckCircle2 className="w-3 h-3" />}
                <span>
                  {idx + 1}.{' '}
                  {idx === 0
                    ? 'Mulai'
                    : idx === 1
                      ? 'Periksa'
                      : idx === 2
                        ? 'AI Humanizer'
                        : idx === 3
                          ? 'Sitasi & MCP'
                          : idx === 4
                            ? 'Media & Backup'
                            : 'Pintasan'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs text-stone-600 leading-relaxed">{step.summary}</p>

          <div className="space-y-2.5">
            {step.bullets.map((b, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-3 space-y-1"
              >
                <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#D3E3FD] text-[#041E49] text-[10px] font-mono font-bold inline-flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  {b.heading}
                </div>
                <p className="text-[11px] text-stone-600 leading-relaxed pl-5.5">{b.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-amber-900">
            <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Tips:</strong> {step.tip}
            </div>
          </div>

          {step.actionLabel && step.onAction && (
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
                } catch {
                  // ignore
                }
                step.onAction?.(props);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF2FA] hover:bg-[#D3E3FD] text-[#041E49] text-xs font-semibold cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0B57D0]" />
              {step.actionLabel}
            </button>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3 border-t border-stone-200 bg-[#F7F9FC] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleFinish}
            className="text-xs text-stone-500 hover:text-stone-800 font-medium cursor-pointer"
          >
            Lewati panduan
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 text-xs font-medium text-stone-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Sebelumnya
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mulai Menulis
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold cursor-pointer"
              >
                Lanjut
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
