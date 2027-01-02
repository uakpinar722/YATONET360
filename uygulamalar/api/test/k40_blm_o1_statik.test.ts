// BLM-Ö1 (CEO 02.01.2027, karar 122): veri yokken boş kalan koşullu bölümler (Teknik Kabul, Kapsam ve Metraj Cetveli, Teslim Süresi, Sigorta Ödeme Tutarı)
// ve U5'te aynı nitelikte görülen Dış Gönderim Teyidi "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez: bileşen veri yoksa hiç çizilmez (null).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const oku = (d: string) => readFileSync(join(__dirname, '..', '..', 'web', 'src', d), 'utf8');
const NOT = 'BLM-Ö1 (CEO 02.01.2027, karar 122)';
describe('BLM-Ö1 koşullu bölümler', () => {
  it.each([
    ['TeknikKabul.tsx', '  if (!v || !v.isEmirleri.length) return null;'],
    ['KesifPaketi.tsx', '  const eski = v.eskiCetvel ? eskiCetvel : null;'],
    ['TeslimSure.tsx', '  if (!v?.tahmini) return null;'],
    ['SigortaFark.tsx', '  if (!v?.yetkili || !v.teklifler.length) return null;'],
    ['Kalite.tsx', '  if (!l.length && !baglanti && !hata) return null;'],
  ])('%s veri yokken çizilmez', (d, satir) => { const s = oku(d); expect(s).toContain(`${satir} // ${NOT}`); });
});
