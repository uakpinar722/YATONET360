/** CEO 14.12.2026: başlıkta her kelimenin ilk harfi büyük; bağlaçlar (ve, veya, ile, ya, da/de, ki, mi) küçük kalır. İlk kelime her zaman büyük. */
const BAGLAC = new Set(['ve', 'veya', 'ile', 'ya', 'da', 'de', 'ki', 'mi']);
const DAR = /(^|[\s(])(\p{L}+)/gu;
const GENIS = /(^|[\s(/-])(\p{L}+)/gu;
export const basHarfBuyuk = (m: string, genis = false) => m.replace(genis ? GENIS : DAR, (_t, o: string, w: string, ofs: number) =>
  ofs > 0 && BAGLAC.has(w.toLocaleLowerCase('tr-TR')) ? o + w.toLocaleLowerCase('tr-TR') : o + w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1));

/**
 * EKS3-T6 (CEO 20.12.2026): ekranda form ve belge kodu gösterilmez (FR-HUK-002, Ek-1, Ek II). Yalnız görüntü içindir;
 * veritabanındaki değer, iç anahtar ve PDF/Word belgeleri değişmez. Kod ayıracıyla (" · ", parantez, baştaki kod) birlikte çıkarılır.
 */
const KOD = String.raw`(?:FR-[A-ZÇĞİÖŞÜ]{2,5}-\d{2,4}|Ek-(?:\d+|[IVX]+)|Ek [IVX]+)(?![\p{L}\d])`;
const KOD_PARANTEZ = new RegExp(String.raw`\s*\(\s*${KOD}\s*\)`, 'gu');
const KOD_AYRAC = new RegExp(String.raw`\s*[·|]\s*${KOD}`, 'gu');
const KOD_BAS = new RegExp(String.raw`^\s*${KOD}\s*[·:|–-]?\s*`, 'u');
const KOD_ARA = new RegExp(String.raw`(^|\s)${KOD}`, 'gu');
export const kodsuz = (m: string) => {
  const s = m.replace(KOD_PARANTEZ, '').replace(KOD_AYRAC, '').replace(KOD_BAS, '').replace(KOD_ARA, '$1').replace(/\s{2,}/g, ' ').replace(/^\s*·\s*|\s*·\s*$/g, '').trim();
  return s || m;
};

/**
 * İŞE-1 (CEO 02.01.2027, karar 116): iş emri numarasının tür eki ("-KN02", "-ON01") ekranda iç kod olarak yazılmaz; yerine iş emri türünün adı yazılır.
 * Dosya numarası kuralı (dosya no + yat adı) aynen kalır: "LGM-2027-01-0022-KN02 · İşe Başlama Kontrolü" → "LGM-2027-01-0022 · Keşif İş Emri · İşe Başlama Kontrolü".
 * Yalnız görüntü içindir; kayıttaki numara, belgeler (PDF), e-postalar ve aramalar numarayla sürer.
 */
const IS_EMRI_TURU: Record<string, string> = { KN: 'Keşif', ON: 'Onarım', EK: 'Ek İş', AC: 'Acil', GR: 'Garanti ve Düzeltme', PH: 'Planlı Hizmet' };
const IS_EMRI_NO = /(LGM-\d{4}-\d{2}-\d{4})-(KN|ON|EK|AC|GR|PH)(\d{2})(?![\p{L}\d])/gu;
const IS_EMRI_EKI_BAS = /^(KN|ON|EK|AC|GR|PH)(\d{2}) · /u;
/** İŞE-Ö1 (CEO 02.01.2027, karar 122): aynı dosyada aynı türden ikinci ve sonraki iş emri "(No: 2)", "(No: 3)" ekiyle yazılır; ilk (tek) iş emrinde ek yoktur. Sıra tür içindedir (KN01, KN02). */
const siraEki = (n: string | undefined) => { const x = Number(n); return x > 1 ? ` (No: ${x})` : ''; };
/** Numaradan türün adı ("Keşif", "Onarım"); tanınmazsa null. */
export const isEmriTurAdi = (no: string | null | undefined): string | null => { const m = /-(KN|ON|EK|AC|GR|PH)\d{2}$/.exec(no ?? ''); return m ? IS_EMRI_TURU[m[1]!]! : null; };
/** Tek iş emrinin ekran adı: "Keşif İş Emri" (dosya no bağlamdan bilinir); tanınmayan numara olduğu gibi döner. */
export const isEmriAdi = (no: string | null | undefined): string => { const t = isEmriTurAdi(no); return t ? `${t} İş Emri${siraEki(/(\d{2})$/.exec(no ?? '')?.[1])}` : (no ?? ''); };
/** Metindeki iş emri numaralarının eki türün adıyla yazılır; dosya numarası kalır. Başta tek kalmış ek ("KN02 · …") da çevrilir. */
export const isEmriAdli = (m: string): string => m.replace(IS_EMRI_NO, (_t, d: string, k: string, n: string) => `${d} · ${IS_EMRI_TURU[k]} İş Emri${siraEki(n)}`).replace(IS_EMRI_EKI_BAS, (_t, k: string, n: string) => `${IS_EMRI_TURU[k]} İş Emri${siraEki(n)} · `);

/**
 * BHB-1 (CEO 31.12.2026): liste veya kayıt değeri küçük harfle başlıyorsa (ör. "diesel", "dıştan takma") gösterimde yalnız ilk harf Türkçe kurala göre büyütülür.
 * E-posta, bağlantı, kod ve dosya no gibi değerlere dokunulmaz (içinde @, :// veya www. geçen, boşluksuz ve rakam/tire/eğik çizgi içeren ya da rakamla başlayan değer).
 */
export function ilkHarfBuyuk(x: string): string {
  const s = x.trimStart(); const ilk = s.charAt(0);
  if (!ilk || ilk === ilk.toLocaleUpperCase('tr') || /@|:\/\/|^www\./i.test(s) || (!/\s/.test(s.trim()) && /[\d\-_/.]/.test(s))) return x;
  return x.slice(0, x.length - s.length) + ilk.toLocaleUpperCase('tr') + s.slice(1);
}
