import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dosyaEtiketi } from '../src/metin.js';

/**
 * DNY-1 (CEO 30.12.2026, kalıcı kural): kullanıcıya gösterilen her dosya numarasının yanında parantez içinde yat adı yazılır
 * ("LGM-2026-11-0002 (M/Y Enderin)"); yat adı bilinmiyorsa yalnız numara. Web'de dosyaEt / <DosyaNo/> / DosyaBag(yat) / DosyaOzetAc(yat),
 * API metinlerinde dosyaEtiketi ve bildirim kuyruğunda dosyaNoEtiketle kullanılır. Bu statik test JSX içinde yardımcısız yazılmış
 * dosya numarasını yakalar (en iyi çaba; giriş ve arama kutuları izinli listededir).
 */
const KOK = join(import.meta.dirname, '..', '..');
/** Gösterim değil: değer, giriş kutusu, arama ya da düğmede eylem metni. "dosya:satır parçası" biçiminde. */
const IZINLI: string[] = [
  'Portallar.tsx:{v.dosyaNo}', // kamuya açık Görevli Ekip Kartı doğrulama sayfası: yat adı (müşteri bilgisi) açıklanmaz
];

describe('DNY-1: dosya numarası yat adıyla', () => {
  it('ortak yardımcı: yat adı varsa parantez içinde, yoksa yalnız numara; boş parantez yok', () => {
    expect(dosyaEtiketi('LGM-2026-11-0002', 'M/Y Enderin')).toBe('LGM-2026-11-0002 (M/Y Enderin)');
    expect(dosyaEtiketi('LGM-2026-11-0002', null)).toBe('LGM-2026-11-0002');
    expect(dosyaEtiketi('LGM-2026-11-0002', '  ')).toBe('LGM-2026-11-0002');
    expect(dosyaEtiketi('LGM-2026-11-0002 (M/Y Enderin)', 'M/Y Enderin')).toBe('LGM-2026-11-0002 (M/Y Enderin)');
    const w = readFileSync(join(KOK, 'web', 'src', 'bicim.ts'), 'utf8');
    expect(w).toMatch(/export const dosyaEt = /);
  });

  it('web ekranlarında JSX içinde yalın {x.dosya_no} / {x.dosyaNo} gösterimi yok', () => {
    const d = join(KOK, 'web', 'src'); const ihlal: string[] = [];
    for (const f of readdirSync(d).filter((x) => x.endsWith('.tsx'))) {
      readFileSync(join(d, f), 'utf8').split('\n').forEach((satir, i) => {
        for (const m of satir.matchAll(/(?<![=$\w(])\{(\w+\.)?(dosya_no|dosyaNo)( \?\? [^}]*)?\}/g)) {
          const yer = `${f}:${m[0]}`; if (IZINLI.some((x) => yer.startsWith(x))) continue;
          const once = satir.slice(Math.max(0, m.index! - 12), m.index!);
          if (/value=$|key=$/.test(once)) continue;
          ihlal.push(`${f}:${i + 1} ${m[0]}`);
        }
      });
    }
    expect(ihlal).toEqual([]);
  });

  it('bildirim kuyruğu ve belge üretimi dosya numarasını merkezden etiketler', () => {
    const b = readFileSync(join(KOK, 'api', 'src', 'bildirim.ts'), 'utf8');
    expect(b).toMatch(/export async function dosyaNoEtiketle/);
    expect(b).toMatch(/await dosyaNoEtiketle\(c, g0\.konu, g0\.metin\)/);
    expect(readFileSync(join(KOK, 'api', 'src', 'is_motoru.ts'), 'utf8')).toMatch(/dosyaNoEtiketle\(b\.db, r\.baslik, r\.ozet\)/);
    expect(readFileSync(join(KOK, 'api', 'src', 'pdf.ts'), 'utf8')).toMatch(/const t = etiketliTanim\(t0\)/);
    expect(readFileSync(join(KOK, 'api', 'src', 'docx.ts'), 'utf8')).toMatch(/const t = etiketliTanim\(t0\)/);
  });
});
