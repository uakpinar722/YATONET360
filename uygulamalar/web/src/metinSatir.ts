/**
 * CEO 14.12.2026: birden çok cümleli açıklama tek paragraf değil, satır satır gösterilir. Aynı etiketle başlayan cümleler
 * (ör. art arda "Firma fiyatı geldi: …") tek satırda birleşir. Cümle sonu: nokta + boşluk + büyük harf ("Rev.1" bölünmez).
 */
export function cumleler(m: string): { etiket: string | null; degerler: string[] }[] {
  const l: { etiket: string | null; degerler: string[] }[] = [];
  for (const c of m.split(/(?<=[.!?])\s+(?=[\p{Lu}0-9])/u).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)) {
    const e = /^([^:]{2,40}):\s+(.+)$/su.exec(c); const et = e ? e[1]!.trim() : null; const d = e ? e[2]!.trim() : c;
    const o = et ? l.find((x) => x.etiket === et) : undefined;
    if (o) o.degerler.push(d); else l.push({ etiket: et, degerler: [d] });
  }
  return l;
}

/**
 * KRT-1 (CEO 24.12.2026): kart açıklaması etiketli kısa satırlardır ("Etiket: değer" cümleleri ve " · " parçaları). Sıfır veya boş bilgi gösterilmez:
 * değeri boş/0 olan satır düşer; "0 teklif ve 1 iş emri" gibi cümlede sıfır parça atılır, bütün sayıları sıfır olan cümle hiç yazılmaz.
 */
const BOS_DEGER = /^(?:0(?:[.,]0+)?|-+|—|null|undefined)$/u;
export function sifirAyikla(m: string): string {
  const s = m.replace(/(^|\s)0 [\p{L}]+(?: [\p{L}]+)? ve (?=\d)/gu, '$1').replace(/ ve 0 [\p{L}]+(?: [\p{L}]+)?(?=\s|$)/gu, '').trim();
  const sayilar = s.match(/(?<![\d.,:])\d+(?![\d.,:])/g) ?? [];
  return sayilar.length > 0 && sayilar.every((x) => x === '0') ? '' : s;
}
export function kartAciklamaSatirlari(metin: string): { etiket: string | null; deger: string }[] {
  const l: { etiket: string | null; deger: string }[] = [];
  for (const p of metin.split(' · ').map((x) => x.trim()).filter(Boolean))
    for (const c of cumleler(p)) {
      const deger = sifirAyikla(c.degerler.join(', ')).replace(/\.$/, '');
      if (!deger || BOS_DEGER.test(deger)) continue;
      l.push({ etiket: c.etiket, deger });
    }
  return l;
}
