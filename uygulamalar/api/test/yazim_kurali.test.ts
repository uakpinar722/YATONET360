import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** YG-1559: cümle olmayan düğme, başlık, bölüm ve etiketlerde her kelimenin baş harfi büyüktür ("ve", "veya", "ile" gibi bağlaçlar küçük); birim kurala girmez. CEO 11.12.2026: parantez içi açıklamada da kelime başları büyüktür. */
const KUCUK = new Set(['ve', 'veya', 'ile', 'ya', 'da', 'de', 'ki', 'mi', 'için', 'or', 'and', 'of', 'the', 'to', 'in', 'a', 'on', 'for', 'by']);
const BIRIM = new Set(['m', 'cm', 'mm', 'km', 'kg', 'g', 'ml', 'l', 'lt', 'sa', 'dk', 'sn', 'kw', 'hp', 'kb', 'mb', 'gb', 'nm', 'kn', 'x', 'm²', 'm2', 'm³', 'mt']);
const RX = [/<button[^>]*>([^<{]{2,60})<\/button>/g, /className="bolum[^"]*">([^<{]{2,60})</g, /<Bolum b="([^"{]{2,60})"/g, /baslik="([^"{]{2,60})"/g, /<summary>([^<{]{2,60})<\/summary>/g, /className="oz-bas">([^<{]{2,60})</g, /<label[^>]*>([^<{]{2,60})<\/label>/g];
const kural = (ham: string) => {
  const s = ham.split('>').pop()!.trim();
  if (!s || s.length > 60 || s.endsWith('.') || s.includes('?') || s.includes(':')) return true;
  return s.split(/[ /(),·]+/).every((w) => !w || !/^\p{L}/u.test(w) || KUCUK.has(w.toLocaleLowerCase('tr')) || BIRIM.has(w.toLocaleLowerCase('tr')) || w[0] === w[0]!.toLocaleUpperCase('tr'));
};

describe('ekran yazım kuralı (YG-1559)', () => {
  it('CEO 11.12.2026: metinlerdeki etiketli bilgi parantezi büyük harfle başlar (Eksik: …, Sıra: …)', () => {
    const ETK = /(?<=[\s>`'"])\((?!\$)[a-zçğıöşü][a-zçğıöşü]+(?: [a-zçğıöşü]+){0,2}: /;
    const DIZE = /`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;
    const SQL = /\b(SELECT|WHERE|INSERT|UPDATE|DELETE|FROM|JOIN|CASE WHEN|COALESCE|ORDER BY)\b/;
    const kok = join(import.meta.dirname, '..', '..');
    const ihlal: string[] = [];
    for (const [d, uz] of [['web/src', '.tsx'], ['api/src', '.ts']] as const) for (const f of readdirSync(join(kok, d)).filter((x) => x.endsWith(uz) && x !== 'disa_aktarim.ts')) {
      for (const m of readFileSync(join(kok, d, f), 'utf8').matchAll(DIZE)) if (!SQL.test(m[0]) && ETK.test(m[0])) ihlal.push(`${f}: ${m[0].slice(0, 80)}`);
    }
    expect(ihlal).toEqual([]);
  });
  it('düğme, başlık ve etiketlerde kelime başları büyük harftir', () => {
    const k = join(import.meta.dirname, '..', '..', 'web', 'src');
    const ihlal: string[] = [];
    for (const f of readdirSync(k).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(k, f), 'utf8');
      for (const rx of RX) for (const m of t.matchAll(rx)) if (!kural(m[1]!)) ihlal.push(`${f}: ${m[1]!.split('>').pop()!.trim()}`);
    }
    expect(ihlal).toEqual([]);
  });
});
