import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * YG-1401, KK-1 (CEO 30.11.2026): tek tasarım sistemi. Ana renk koyu lacivert #162442 (kurumsal kimlik seti, bronz #A6743E ile), Source ailesi
 * (gövde Source Sans 3, başlık Source Serif 4); onay, uyarı ve hata durum renkleri metinle birlikte WCAG AA (4,5:1) kontrastını sağlar.
 */
const WEB = join(__dirname, '..', '..', 'web', 'src');
const css = ['stil.css', 'stil_kabuk.css', 'stil_ilk.css'].map((f) => readFileSync(join(WEB, f), 'utf8')).join('\n');
const kok = Object.fromEntries([...css.matchAll(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
const renk = (v: string) => { const r = v.startsWith('var(') ? kok[v.slice(6, -1)]! : v; return r.length === 4 ? `#${[...r.slice(1)].map((c) => c + c).join('')}` : r; };
const isik = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
const oran = (a: string, b: string) => { const [x, y] = [isik(renk(a)), isik(renk(b))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Seçicinin CSS kuralındaki zemin ve yazı rengi (beyaz zemin varsayılır). */
const kural = (secici: string) => {
  const m = new RegExp(`${secici.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css); if (!m) throw new Error(`kural yok: ${secici}`);
  const al = (ad: string) => new RegExp(`(?:^|;|\\s)${ad}:\\s*(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3}\\b|var\\(--[a-z-]+\\))`).exec(m[1]!)?.[1];
  return { zemin: al('background') ?? '#FFFFFF', yazi: al('color') ?? kok.met! };
};

describe('tasarım sistemi (YG-1401, KK-1)', () => {
  it('ana renk #162442, bronz #A6743E; tek yazı ailesi (Source)', () => {
    expect(kok.lac).toBe('#162442'); expect(kok.brz).toBe('#A6743E');
    const aileler = new Set([...css.matchAll(/font-family:\s*'([^']+)'/g)].map((m) => m[1]!));
    expect([...aileler].every((a) => a.startsWith('Source '))).toBe(true);
  });
  it('durum rozetleri, düğmeler ve uyarılar WCAG AA kontrastını sağlar', () => {
    const SECICI = ['.rozet.kirmizi', '.rozet.sari', '.rozet.gri', '.rozet.yesil', '.o-k', '.o-y', '.o-g', '.cevap.c-y', '.cevap.c-s', '.cevap.c-k', '.cevap.c-t', '.m-y', '.m-s', '.m-k', '.m-g', '.rozet.yanip-5', '.rozet.yanip-3', '.rozet.yanip-gecti', '.sure.s-y', '.sure.s-s', '.sure.s-k', '.ood'];
    const zayif = SECICI.map((s) => ({ s, ...kural(s) })).map((k) => ({ ...k, o: oran(k.yazi, k.zemin) })).filter((k) => k.o < 4.5);
    expect(zayif).toEqual([]);
    for (const [y, z] of [['var(--met)', 'var(--krem)'], ['var(--lac)', 'var(--krem)'], ['var(--brz-metin)', 'var(--krem)'], ['var(--gri)', 'var(--krem)'], ['var(--hata)', '#FFFFFF'], ['#FFFFFF', 'var(--lac)'], ['#FFFFFF', '#1E6B3A']]) expect(oran(y!, z!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('YG-1401: boş ekranda ilk adım', () => {
  it('liste boş metni ("… bulunmamaktadır.") ilk adımla birlikte gösterilir', async () => {
    const { readdirSync } = await import('node:fs');
    // Liste dışı bilgi metinleri (yetki, metin bulunamadı) ilk adım istemez.
    const istisna = [/Metin bulunamadı/, /yetkiniz bulunmamaktadır/, /Kart bulunamadı/, /dosyanız açıldığında burada görünecektir/];
    const eksik = readdirSync(WEB).filter((f) => f.endsWith('.tsx')).flatMap((f) => { const L = readFileSync(join(WEB, f), 'utf8').split('\n'); return L.map((l, i) => [f, i + 1, l, L[i + 1] ?? ''] as const); })
      .filter(([, , l, sonraki]) => /className="(ozet bos|not|bos)">[^<{]*bulunmamaktadır\.|<Bos m=/.test(l) && !/ilk-adim|adim=/.test(l + sonraki) && !istisna.some((r) => r.test(l)))
      .map(([f, n]) => `${f}:${n}`);
    expect(eksik).toEqual([]);
  });
});
