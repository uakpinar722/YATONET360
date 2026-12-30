import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * RNK-2 (CEO 30.12.2026): durum rozetleri (Tamamlandı, Onaylandı, Bekliyor, Reddedildi…) sabit gri veya lacivert değil, anlam rengindedir:
 * durumRenk() (SiraliTablo.tsx) yeşil tamam, sarı bekliyor, kırmızı ret ve gecikme, lacivert nötr. Statik tarama (en iyi çaba): rozet sınıfı durumRenk,
 * bir renk sözlüğü (…RENK[x] ?? durumRenk(x)) veya sunucunun verdiği renk (x.renk) olmadan durum, statü, sonuç veya karar değeri yazılırsa ihlaldir.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const DURUM = /\b[\w.?!]*(durum|statu|sonuc|karar|asama|durumu)\b[\w.?!]*$/i;
const RENKLI = /durumRenk|[a-z]Renk\(|\.renk\b/; // ekrana özgü renk işlevi (statuRenk, kararRenk) renk açıklamasıyla birlikte kabul edilir

describe('RNK-2 durum rozeti rengi', () => {
  it('durum değeri yazan rozet anlam rengini kullanır (sabit gri veya lacivert değil)', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const s = readFileSync(join(WEB, f), 'utf8');
      for (const m of s.matchAll(/className=(?:"(rozet[^"]*)"|\{`(rozet[^`]*)`\})[^>]*>\{([^{}]{1,80})\}</g)) {
        const sinif = m[1] ?? m[2] ?? ''; const ifade = m[3]!.trim();
        if (!RENKLI.test(sinif) && DURUM.test(ifade)) ihlal.push(`${f}:${s.slice(0, m.index).split('\n').length} {${ifade}}`);
      }
      for (const m of s.matchAll(/<Rozet s=(\{[^}]*\}|"[^"]*") c=\{([^}]{1,80})\}/g)) if (!RENKLI.test(m[1]!) && DURUM.test(m[2]!.trim())) ihlal.push(`${f}:${s.slice(0, m.index).split('\n').length} <Rozet {${m[2]}}>`);
    }
    expect(ihlal).toEqual([]);
  });

  it('yaygın durumlar renklidir', async () => {
    const s = readFileSync(join(WEB, 'SiraliTablo.tsx'), 'utf8');
    for (const d of ['tamamlandı', 'onaylandı', 'onay bekliyor', 'iç onayda', 'reddedildi', 'askıda', 'kapalı', 'yürürlükte']) expect(s, d).toContain(`'${d}'`);
  });
});
