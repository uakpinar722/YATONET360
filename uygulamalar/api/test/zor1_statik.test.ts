import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ZOR-1 (CEO kuralı, programın tamamı): "zorunlu alanları tamamlayınız" gibi alan adı vermeyen genel ileti yazılmaz; sunucu eksik alanları adıyla
 * (ve eksik: string[] ile) döner. Zorunlu (required) alanın etiketi hemen önündedir; stil.css "label + [required]" kuralıyla kırmızı * kendiliğinden çıkar.
 */
const KOK = join(import.meta.dirname, '..', '..');
const GENEL = /zorunlu alanlar|tüm (zorunlu )?alanlar|alanları (tamamla|doldur)|^Eksik bilgi\.?$|bilgileri eksik|gerekli alanları|bilgileri tamamlayınız|^Eksik alan(lar)? (var|bulunmaktadır)/i;

describe('ZOR-1: eksik alanlar adıyla', () => {
  it('API hata iletileri alan adı vermeyen genel zorunlu alan metni içermez', () => {
    const ihlal: string[] = [];
    const d = join(KOK, 'api', 'src');
    for (const f of readdirSync(d).filter((x) => x.endsWith('.ts'))) {
      const s = readFileSync(join(d, f), 'utf8');
      for (const m of s.matchAll(/hata:\s*(['`])((?:(?!\1).)*)\1/g)) if (GENEL.test(m[2]!)) ihlal.push(`${f}: ${m[2]!.slice(0, 80)}`);
    }
    expect(ihlal).toEqual([]);
  });

  it('ekranda genel "zorunlu alanları tamamlayınız" notu yoktur (Eksik satırı alan adlarını sayar)', () => {
    const ihlal: string[] = [];
    const d = join(KOK, 'web', 'src');
    for (const f of readdirSync(d).filter((x) => x.endsWith('.tsx') && x !== 'BolumAciklama.tsx')) {
      const s = readFileSync(join(d, f), 'utf8');
      for (const m of s.matchAll(/>([^<>{}]*zorunlu alanları[^<>{}]*)</gi)) ihlal.push(`${f}: ${m[1]!.trim().slice(0, 80)}`);
    }
    expect(ihlal).toEqual([]);
  });

  it('required alanın önünde etiketi vardır (kırmızı * kendiliğinden); onay kutusu ve satır içi aria-label alanları hariç', () => {
    const ihlal: string[] = [];
    const d = join(KOK, 'web', 'src');
    for (const f of readdirSync(d).filter((x) => x.endsWith('.tsx'))) {
      const s = readFileSync(join(d, f), 'utf8');
      for (const m of s.matchAll(/<(input|select|textarea)\b((?:=>|[^>])*)>/g)) {
        if (!/\brequired\b/.test(m[2]!) || /type="checkbox"|aria-label=/.test(m[2]!)) continue;
        const once = s.slice(Math.max(0, m.index! - 300), m.index); const i = once.lastIndexOf('</label>');
        const ara = i < 0 ? null : once.slice(i + 8);
        // {kosul ? <textarea … /> : <input … />} biçiminde iki seçenekli alan tek etiketi paylaşır.
        const uygun = ara !== null && (!/<(input|select|textarea|div|Bolum|BelgeSec|button)\b/.test(ara) || (/^\s*\{\s*[\w.]+\s*\?\s*<textarea\b/.test(ara) && /\/>\s*:\s*$/.test(ara)));
        if (!uygun) ihlal.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(ihlal).toEqual([]);
  });
});
