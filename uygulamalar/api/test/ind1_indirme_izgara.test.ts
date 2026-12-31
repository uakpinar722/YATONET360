import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * IND-1 (CEO 30.12.2026, #6): PDF, Word ve Excel indirmeleri ortak indirme ızgarasıyla (Indirme.tsx, IndirmeIzgara) verilir: satıra yayılan,
 * biçim renkli (PDF kırmızı, Word mavi, Excel yeşil) ve simgeli düğmeler. Düz "btn2" indirme bağlantısı yazılmaz; tablo satırındaki tek belge
 * bağlantıları (satır işlemi) izinli listededir.
 */
const W = join(import.meta.dirname, '..', '..', 'web', 'src');
/** Tablo satırında kayıt başına belge bağlantısı (ızgara satırı şişirir); "dosya:href parçası". */
const IZINLI = ['Dosya.tsx:/api/belge/', 'Ik.tsx:calisma-belgesi.pdf', 'KontrolListeleri.tsx:/api/kontrol-listesi/', 'TeknikCizim.tsx:/api/teknik-cizim/', 'FormKatalogu.tsx:bos.pdf', 'SahaSorumlusu.tsx:/api/belge/'];

describe('IND-1: ortak indirme ızgarası', () => {
  it('Indirme.tsx üç biçimi renkli verir; Excel yeşil CSS tanımlı', () => {
    const s = readFileSync(join(W, 'Indirme.tsx'), 'utf8');
    expect(s).toMatch(/export function IndirmeIzgara/);
    expect(s).toMatch(/excel: '#1D6F42'/);
    expect(readFileSync(join(W, 'stil_kabuk.css'), 'utf8')).toMatch(/\.indirme\.ind-excel \{ --r: #1D6F42; \}/);
  });
  it('düz btn2 PDF/Word/Excel indirme bağlantısı yok; Yönetim Raporu ortak bileşeni kullanır', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(W).filter((x) => x.endsWith('.tsx'))) {
      const s = readFileSync(join(W, f), 'utf8');
      for (const m of s.matchAll(/<a [^>]*className="btn2[^"]*"[^>]*href=\{?[`"]([^`"]*(?:\.pdf|\/pdf|\.csv|bicim=csv|bicim=docx|\/excel|xlsx|disa-aktarim|\/indir)[^`"]*)/g)) {
        if (IZINLI.some((x) => `${f}:${m[1]}`.startsWith(x.split(':')[0]!) && m[1]!.includes(x.split(':')[1]!))) continue;
        ihlal.push(`${f}: ${m[1]}`);
      }
    }
    expect(ihlal).toEqual([]);
    expect(readFileSync(join(W, 'YonetimRaporu.tsx'), 'utf8')).toMatch(/<IndirmeIzgara /);
  });
});
