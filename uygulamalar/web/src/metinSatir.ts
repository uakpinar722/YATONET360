/**
 * CEO 14.12.2026: birden çok cümleli açıklama tek paragraf değil, satır satır gösterilir. Aynı etiketle başlayan cümleler
 * (ör. art arda "Firma fiyatı geldi: …") tek satırda birleşir. Cümle sonu: nokta + boşluk + büyük harf ("Rev.1" bölünmez).
 */
export function cumleler(m: string): { etiket: string | null; degerler: string[] }[] {
  const l: { etiket: string | null; degerler: string[] }[] = [];
  // U5-Y07 (K40): kısaltmadaki nokta ("VUK md. 231/5", "vb.", "No.") cümle sonu sayılmaz.
  for (const c of m.split(/(?<![\s(](?:md|vb|No|bkz|örn|Rev|s)\.)(?<=[.!?])\s+(?=[\p{Lu}0-9])/u).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)) {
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

/**
 * KRT-2 A (CEO 30.12.2026): kartın ikinci satırı tek satırlık özet, parçalar " · " ile. Eksik bilgi "Eksik: …" (İlk Durum: Eksik ayrıca yazılmaz, "Eksik (Eksik: …)" yinelemesi yok),
 * ihtiyaç ve kısa özet tırnak içinde, diğer etiketli bilgiler "Etiket: değer".
 */
export type OzetParca = { tur: 'ozet' | 'eksik' | 'sigorta' | 'diger'; metin: string };
const kucuk = (x: string) => x.split(' ').map((k) => (/^[A-ZÇĞİÖŞÜ]{2,}$/u.test(k) ? k : k.toLocaleLowerCase('tr'))).join(' ');
/** NET-1 C: eksik alan adları ekran etiketi biçiminde (kelime başları büyük; ve, ile, veya küçük). */
const etiketBicimi = (x: string) => x.trim().split(' ').map((k, n) => (n > 0 && ['ve', 'ile', 'veya'].includes(k.toLocaleLowerCase('tr')) ? k.toLocaleLowerCase('tr') : /^[A-ZÇĞİÖŞÜ]{2,}$/u.test(k) ? k : k.charAt(0).toLocaleUpperCase('tr') + k.slice(1))).join(' ');
/** İlk kelime büyük, diğerleri küçük ("Türkiye'de Sigortalı" → "Türkiye'de sigortalı"). */
const cumleDuzeni = (x: string) => { const [b, ...s] = x.split(' '); return [b, ...s.map(kucuk)].join(' '); };
/**
 * KRT-2 B (CEO 30.12.2026): ikinci satırın parçaları sırayla: önce özet (ne oldu; tırnakta, soluk italik), sonra eksik ("Eksik: olay tarihi, olay yeri"; ilk kelimeden
 * sonrası küçük harf), sonra sigorta (etiketsiz değer: "Sigortasız", "Türkiye'de sigortalı"), en sonda diğer etiketli bilgiler.
 */
export function kartOzetParcalari(metin: string): OzetParca[] {
  const l = kartAciklamaSatirlari(metin);
  const eksikVar = l.some((x) => x.etiket && /^eksik/iu.test(x.etiket));
  const p: OzetParca[] = [];
  for (const x of l) {
    if (eksikVar && x.etiket && x.etiket.toLocaleLowerCase('tr') === 'ilk durum' && /^eksik$/iu.test(x.deger)) continue;
    const ic = /^eksik\s*\(\s*eksik(?: bilgi)?\s*:\s*(.+)\)$/iu.exec(x.deger);
    if (ic) { p.push({ tur: 'eksik', metin: `Eksik: ${ic[1]!.split(', ').map(etiketBicimi).join(', ')}` }); continue; }
    const et = x.etiket?.toLocaleLowerCase('tr') ?? '';
    if (!x.etiket || /^(ihtiyaç|özet|kısa özet|talep)$/u.test(et)) p.push({ tur: 'ozet', metin: `“${x.deger}”` });
    else if (/^eksik/iu.test(x.etiket)) p.push({ tur: 'eksik', metin: `Eksik: ${x.deger.replace(/^eksik(?: bilgi)?\s*:\s*/iu, '').split(', ').map(etiketBicimi).join(', ')}` });
    else if (/^sigorta durumu$/u.test(et)) p.push({ tur: 'sigorta', metin: cumleDuzeni(x.deger) });
    else p.push({ tur: 'diger', metin: `${x.etiket}: ${x.deger}` });
  }
  const sira = { ozet: 0, eksik: 1, sigorta: 2, diger: 3 } as const;
  return p.map((x, n) => ({ x, n })).sort((a, b) => sira[a.x.tur] - sira[b.x.tur] || a.n - b.n).map((y) => y.x);
}
export function kartOzetMetni(metin: string): string { return kartOzetParcalari(metin).map((x) => x.metin).join(' · '); }

/** IPC-1: her cümlenin ve " · " ile ayrılan her parçanın ilk harfini Türkçeye uygun büyütür (i → İ, ı → I). */
export function bolumBuyut(x: string): string {
  const b = (s: string) => s.replace(/^(\s*["“(]?)(\p{Ll})/u, (_m, on: string, h: string) => on + h.toLocaleUpperCase('tr'));
  return x.split(' · ').map((p) => p.split(/(?<=[.!?]\s)/u).map(b).join('')).join(' · ');
}
