// K41: U2-041 (Y-10) dosya başlığı alıntısında iç ekler ve U2-015 isteğe bağlı yan formlarda kapalı düğme notu.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB = join(__dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');

describe('U2-041 dosya başlığında iç ekler', () => {
  // ozetAyir, Dosya.tsx'ten çıkarılıp (TypeScript'e özgü "!" kaldırılarak) aynen çalıştırılır.
  const satir = /export const ozetAyir = (\(x: string\) => \{[^\n]*\});/.exec(oku('Dosya.tsx'))![1]!.replace('(x: string)', '(x)').replace(/!\./g, '.');
  const ozetAyir = new Function(`return ${satir}`)() as (x: string) => { metin: string; sigorta: string; tur: string };
  it('iki ek birlikteyken ikisi de çıkar ve ayrı döner (U5 örneği)', () => {
    expect(ozetAyir("U5 Denetim A: Kıç güverte boyası kabarmış, boya yenilenmeli. · Bildirim Türü: Hasar · Sigorta Durumu: Türkiye'de Sigortalı"))
      .toEqual({ metin: 'U5 Denetim A: Kıç güverte boyası kabarmış, boya yenilenmeli.', sigorta: "Türkiye'de Sigortalı", tur: 'Hasar' });
    expect(ozetAyir('Pervane hasarı · Sigorta Durumu: Sigortasız · Bildirim Türü: Hasar')).toEqual({ metin: 'Pervane hasarı', sigorta: 'Sigortasız', tur: 'Hasar' });
    expect(ozetAyir('Yalnız metin')).toEqual({ metin: 'Yalnız metin', sigorta: '', tur: '' });
  });
  it('yat geçmişi ve dosya bağlantı özetinde iç ekler yazılmaz', () => {
    for (const f of ['YatGecmis.tsx', 'DosyaBag.tsx']) expect(oku(f)).toContain(String.raw`split(/\s·\s(?=(?:Bildirim Türü|Sigorta Durumu)\s*:)/u)[0]`);
  });
});

describe('U2-015 isteğe bağlı yan formlar', () => {
  it('ekip kartı, parça girişi ve teknik durum notu yan formdur; not yalnız forma dokununca; ana adım formları (Y-04) aynen', () => {
    const e = oku('Eksik.tsx'); expect(e).toContain("((u0 === 'ic' || yan) && !dokunuldu)");
    expect(oku('Portallar.tsx')).toContain('<EksikSatiri yan eylem="Parça girişi kaydedilemez"'); expect(oku('Portallar.tsx')).toContain('<EksikSatiri yan eylem="Ekip kartı oluşturulamaz"');
    expect(oku('Ticari.tsx')).toMatch(/<EksikSatiri yan eylem="Kaydedilemez" eksik=\{\[!not_\.trim\(\)/);
    // U2-015-Ö1 (karar 127, K42): İlerleme formu da yan formdur; Fatura Bilgisi ana adım formu olarak notu göstermeye devam eder (Y-04, FTR-Ö1).
    expect((oku('Ticari.tsx').match(/<EksikSatiri yan /g) ?? []).length).toBe(2); expect(oku('Ticari.tsx')).toContain('<EksikSatiri yan eylem="İlerleme kaydedilemez"');
  });
});
