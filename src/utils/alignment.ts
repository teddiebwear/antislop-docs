import { Chapter } from '../types/thesis';

export interface AlignmentReport {
  rumusanMasalah: string[];
  tujuanPenelitian: string[];
  kesimpulan: string[];
  bab1Id?: string;
  bab5Id?: string;
  isAligned: boolean;
  summary: string;
}

function extractSectionPoints(html: string, headingRegex: RegExp): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const nodes = Array.from(doc.body.children);
  const points: string[] = [];

  let capturing = false;
  for (const el of nodes) {
    const tag = el.tagName.toLowerCase();
    const text = (el.textContent ?? '').trim();

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      if (headingRegex.test(text)) {
        capturing = true;
        continue;
      } else if (capturing) {
        break;
      }
    }

    if (capturing) {
      if (tag === 'ol' || tag === 'ul') {
        Array.from(el.querySelectorAll('li')).forEach((li) => {
          const t = (li.textContent ?? '').trim();
          if (t) points.push(t);
        });
      } else if (tag === 'p' && text) {
        points.push(text);
      }
    }
  }

  return points;
}

export function buildAlignmentReport(chapters: Chapter[]): AlignmentReport {
  const bab1 = chapters.find((c) => /bab\s*i\b|bab\s*1\b|pendahuluan/i.test(`${c.title} ${c.subtitle ?? ''}`));
  const bab5 = chapters.find((c) => /bab\s*v\b|bab\s*5\b|penutup|kesimpulan/i.test(`${c.title} ${c.subtitle ?? ''}`));

  const rumusanMasalah = bab1
    ? extractSectionPoints(bab1.content, /rumusan masalah/i)
    : [];
  const tujuanPenelitian = bab1
    ? extractSectionPoints(bab1.content, /tujuan penelitian/i)
    : [];
  const kesimpulan = bab5
    ? extractSectionPoints(bab5.content, /kesimpulan|simpulan/i)
    : [];

  const rCount = rumusanMasalah.length;
  const tCount = tujuanPenelitian.length;
  const kCount = kesimpulan.length;

  const isAligned = rCount > 0 && rCount === tCount && rCount === kCount;
  let summary = '';
  if (rCount === 0) {
    summary = 'Belum ditemukan subbab "Rumusan Masalah" di Bab I.';
  } else if (isAligned) {
    summary = `Selaras! Jumlah poin Rumusan Masalah (${rCount}), Tujuan (${tCount}), dan Kesimpulan (${kCount}) sudah seimbang 1-to-1.`;
  } else {
    summary = `Perlu dicek: Rumusan Masalah (${rCount} poin), Tujuan (${tCount} poin), Kesimpulan (${kCount} poin). Pastikan setiap Rumusan Masalah terjawab di Kesimpulan.`;
  }

  return {
    rumusanMasalah,
    tujuanPenelitian,
    kesimpulan,
    bab1Id: bab1?.id,
    bab5Id: bab5?.id,
    isAligned,
    summary,
  };
}
