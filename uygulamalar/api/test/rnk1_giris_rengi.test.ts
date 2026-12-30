import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * RNK-1 (CEO 30.12.2026): programın hiçbir yerinde renksiz (beyaz veya saydam) giriş kutusu kalmaz. Seçim, metin, sayı, tarih, e-posta, telefon,
 * çok satırlı metin ve dosya alanları tek ortak açık mavi görünümdedir (stil_kabuk.css RNK-1 bloğu). Bu test CSS'te bir giriş kutusuna beyaz,
 * saydam veya zeminsiz kural yazılırsa ve TSX satır içi stilinde giriş kutusuna beyaz zemin verilirse kırılır.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const BEYAZ = /\bbackground(?:-color)?\s*:\s*(#fff\b|#ffffff\b|white\b|transparent\b|none\b)/i;
/** Seçicinin son parçası bir giriş kutusunu hedefliyor mu (onay kutusu, radyo, kaydırıcı ve düğme türleri hariç). */
const girisMi = (sec: string) => {
  const son = sec.trim().split(/[\s>+~]+/).pop() ?? '';
  if (/:focus/.test(son)) return false; // odakta beyaz zemin ortak kuraldır
  if (!/^(input|select|textarea)(?![\w-])/.test(son)) return false;
  if (/\[type=["']?(checkbox|radio|range|hidden|color|submit|button|reset|image)/.test(son)) return false;
  return !/::file-selector-button/.test(son);
};

describe('RNK-1 giriş kutusu rengi', () => {
  it('CSS dosyalarında giriş kutusuna beyaz veya saydam zemin verilmez', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.css'))) {
      const css = readFileSync(join(WEB, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const seciciler = m[1]!.trim(); const govde = m[2]!;
        if (seciciler.startsWith('@') || !BEYAZ.test(govde)) continue;
        for (const s of seciciler.split(',')) if (girisMi(s)) ihlal.push(`${f}: ${s.trim()}`);
      }
    }
    expect(ihlal).toEqual([]);
  });

  it('ortak kural programın tamamına uygulanır (yalnız main içinde değil) ve açık mavi zemindir', () => {
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    const blok = css.slice(css.indexOf('/* RNK-1'));
    expect(blok).toMatch(/--giris-zemin:\s*#F3F6FB/);
    expect(blok).toMatch(/\n(input:where\([^{]*\)), select, textarea \{\s*background-color: var\(--giris-zemin\)/);
    expect(blok).toMatch(/:is\(\.eksik-alan, \[aria-invalid="true"\]\)/);
    expect(blok).toMatch(/textarea\[readonly\]/);
  });

  it('TSX satır içi stilinde giriş kutusuna beyaz zemin verilmez', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      for (const m of t.matchAll(/<(input|select|textarea)\b[^>]*style=\{\{([^}]*)\}\}/g)) {
        if (/background(?:Color)?:\s*['"](#fff|#ffffff|white|transparent)['"]/i.test(m[2]!)) ihlal.push(`${f}: <${m[1]}>`);
      }
    }
    expect(ihlal).toEqual([]);
  });
});
