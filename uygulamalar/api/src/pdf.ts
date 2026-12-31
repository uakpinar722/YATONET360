import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import { dosyaEtiketi, type Dil } from './metin.js';
import { pdfSeritParcalari, pdfUretimDamgasi } from './uyelik_seridi.js';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
// YG-701 resmî unvan. İletişim ve sicil bilgileri NUM-1 gereği şirket bilgileri (ŞB) kesinleşince parametreden gelir; YG-676 o zaman tamamlanır.
const UNVAN = 'LİMİT GLOBAL MARINE Denizcilik Onarım ve Teknik Hizmetler Sanayi ve Ticaret Limited Şirketi';
/** YG-1750: şirket bilgileri kesinleşene kadar alt bilgide yalnız resmî unvan; web, telefon ve sicil bilgileri sirket_bilgisi'nden girildiğinde eklenir. */
let altBilgiEki = '';
export async function sirketAltBilgisiYukle(db: import('pg').Pool | import('pg').PoolClient): Promise<string> {
  const m = new Map((await db.query(`SELECT anahtar, deger FROM sirket_bilgisi WHERE anahtar IN ('web_adresi', 'genel_telefon', 'mersis_no', 'ticaret_sicil_no')`)).rows.map((r) => [r.anahtar as string, String(r.deger).trim()]));
  altBilgiEki = [m.get('web_adresi'), m.get('genel_telefon'), m.get('mersis_no') ? `MERSİS: ${m.get('mersis_no')}` : '', m.get('ticaret_sicil_no') ? `Ticaret Sicil No: ${m.get('ticaret_sicil_no')}` : ''].filter(Boolean).join(' · ');
  return altBilgiEki;
}

const ETIKET = {
  tr: { sayfa: 'Sayfa', belgeNo: 'Belge No', dosyaNo: 'Dosya No', tarih: 'Tarih', surum: 'Sürüm', icindekiler: 'İçindekiler', onay: 'YATONET 360 Onay Kaydı', onaylayan: 'Onaylayan', zaman: 'Tarih-Saat', kanal: 'Kanal', kod: 'Onay Kodu', ic: 'İÇ KAYIT · DIŞARIYA GÖNDERİLMEZ' },
  en: { sayfa: 'Page', belgeNo: 'Document No', dosyaNo: 'File No', tarih: 'Date', surum: 'Version', icindekiler: 'Contents', onay: 'YATONET 360 Approval Record', onaylayan: 'Approved By', zaman: 'Date and Time', kanal: 'Channel', kod: 'Approval Code', ic: 'INTERNAL RECORD · NOT FOR EXTERNAL USE' },
};

export type Hiza = 'sol' | 'ort' | 'sag';
/** YG-684: Hayır yeşil, Bilinmiyor sarı, Kısmen turuncu, Evet kırmızı. */
export type Renk = 'yesil' | 'sari' | 'turuncu' | 'kirmizi';
export type Hucre = string | number | null | undefined | { m: string; renk: Renk };
export type Bolum =
  | { baslik: string; tur: 'alanlar'; alanlar: { et: string; deger: string | null | undefined; genis?: boolean }[]; numarasiz?: boolean }
  | { baslik: string; tur: 'metin'; metin: string; numarasiz?: boolean }
  /** YG-679: çizim veya kroki görseli (data URI); altında antet ve revizyon tablosu ayrı bölümlerdir. */
  | { baslik: string; tur: 'gorsel'; src: string; altyazi?: string; numarasiz?: boolean }
  /** YG-713: fotoğraf kanıt sayfası; iki sütun, her görselin altında Şekil n altyazısı. */
  | { baslik: string; tur: 'fotolar'; ogeler: { src: string | null; altyazi: string }[]; numarasiz?: boolean }
  | { baslik: string; tur: 'tablo'; sutunlar: { ad: string; hiza?: Hiza }[]; satirlar: Hucre[][]; toplamlar?: { et: string; deger: string; ana?: boolean }[]; numarasiz?: boolean };

export interface BelgeTanim {
  ad: string; kod?: string; no: string; dosyaNo?: string; tarih: string; surum: string; dil: Dil; yat?: string;
  /** Rapor: 5 sayfayı aşınca İçindekiler de üretilir (YG-677). */
  rapor?: boolean; icKayit?: boolean;
  /** YG-610: gizlilik işareti, kullanıcı rolü ve tarih. */
  isaret?: string;
  matbuBas?: string[]; bolumler: Bolum[]; matbuSon?: string[];
  onay?: { rol: string; zaman: string; kanal: string; kod?: string };
  /** LGM'nin düzenlediği belgede kaşe; sözleşmelerde kullanılmaz (CEO 09.11). */
  kase?: boolean;
  /** YG-720: belgeye özgü kimlik bandı alanları. */
  bandEk?: { et: string; deger: string }[];
  /** YG-1442: yerine yeni revizyon geçmiş belgede başlık altındaki damga (ör. GEÇERSİZ). */
  damga?: string;
}

const k = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const css = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\A ');
const dolu = (x: unknown) => (x === null || x === undefined || x === '' ? '---' : String(x)); // YG-687, YG-686, YG-1377: boş alan "---" (CEO 12.11.2026)
const b64 = (yol: string) => readFileSync(join(KOK, yol)).toString('base64');
const onbellek = new Map<string, string>();
const gorsel = (yol: string) => { if (!onbellek.has(yol)) onbellek.set(yol, `data:image/png;base64,${b64(yol)}`); return onbellek.get(yol)!; };

function stil(t: BelgeTanim, kapak: boolean) {
  const e = ETIKET[t.dil];
  const ust = `${t.kod ? `${t.kod} — ` : ''}${t.ad}`;
  const sag = `${t.no} · ${t.surum}`;
  /*
   * ABK-1 (CEO 31.12.2026): profesyonel ve ızgaraya oturan alt/üst bilgi.
   * Üst bilgi: solda belge adı ve no · sürüm (ilk sayfada gövdedeki LGM logosu ve başlık), sağda gizlilik sınıfı · dosya no ve altında küçük, soluk
   * "YATONET 360 ile üretilmiştir" damgası. Alt bilgi iki katman: üstte ince bronz çizgi ve ortada "Belgeli Yönetim Sistemleri" madalyon şeridi (ABYC solda,
   * SCMS sağda, aynı yükseklikte ve dikey ortalı); en altta tek satır küçük gri yazı: solda şirket unvanı · web · telefon · MERSİS · Ticaret Sicil, sağda Sayfa n / N.
   * YATONET 360 logosu alt bilgiden kalktı. Bütün kenar kutuları aynı yazı ailesini (Calibri) ve aynı küçük punto düzenini kullanır.
   */
  const alt = `${UNVAN}${altBilgiEki ? ` · ${altBilgiEki}` : ''}`;
  const isaret = t.isaret ?? '';
  const damga = pdfUretimDamgasi(gorsel('uygulamalar/web/public/yatonet.png'), t.dil);
  const SOL_ORAN = 0.84; // sol alt kutu 149,5 mm (şerit + unvan satırı), sağ alt kutu 28,5 mm (SCMS + sayfa no)
  const serit = pdfSeritParcalari(178, SOL_ORAN, new Date(), false); // çizgi kenar kutusunun üst kenarı (aşağıda)
  const satir = 3.4; // alt yazı satırı (7 pt) yüksekliği, mm
  const altKenar = (serit.boyMm + 2 + satir * 2 + 3).toFixed(1); // şerit + aralık + en çok iki satır unvan + alt boşluk
  const yazi = 'font-family: Calibri, Carlito, Arial, sans-serif;';
  const ustOrtak = `${yazi} font-size: 8pt; line-height: 1.35; color: #A6743E; border-bottom: .5pt solid #D9C7AE; vertical-align: bottom; padding-bottom: 2.2pt; margin-bottom: 3mm;`;
  const ustSag = `@top-right { content: "${css(isaret)}${isaret ? '\\A ' : ''}" url("${damga}"); white-space: pre; ${ustOrtak} text-align: right; width: 45%; }`;
  const altOrtak = `${yazi} font-size: 7pt; line-height: ${satir}mm; color: #6B7280; vertical-align: top; margin-top: 2mm; border-top: .7pt solid #A6743E;`;
  return `
@page { size: A4; margin: 21mm 16mm ${altKenar}mm;
  @top-left { content: "${css(ust)}\\A ${css(sag)}"; white-space: pre; ${ustOrtak} width: 55%; }
  ${ustSag}
  @bottom-left { content: url("${serit.sol}") "\\A ${css(alt)}"; white-space: pre-wrap; ${altOrtak} text-align: left; width: ${(SOL_ORAN * 100).toFixed(0)}%; }
  @bottom-right { content: url("${serit.sag}") "\\A ${e.sayfa} " counter(page) " / " counter(pages); white-space: pre; ${altOrtak} text-align: right; width: ${(100 - SOL_ORAN * 100).toFixed(0)}%; }
}
@page :first { @top-left { content: none; border: 0; } @top-right { border: 0; } /* ilk sayfada gövdedeki başlık çizgisi yeterli */ ${kapak ? `@top-right { content: none; border: 0; } @bottom-left { content: url("${serit.sol}"); border-top: .7pt solid #A6743E; } @bottom-right { content: url("${serit.sag}"); border-top: .7pt solid #A6743E; }` : ''} }
`+`* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.35 Calibri, Carlito, Arial, sans-serif; color: #162442; background: #fff; }
h1, .kapak h1 { font-family: Cambria, Caladea, Georgia, serif; font-weight: 400; }
.bas { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.2pt solid #A6743E; padding-bottom: 3pt; }
.bas img { height: 13mm; }
.bas h1 { font-size: 19pt; margin: 0; text-align: right; }
.bas .kod { font-size: 9pt; color: #A6743E; text-align: right; }
.ic { margin-top: 3mm; padding: 1.5mm; text-align: center; font-weight: 700; color: #B3261E; border: .6pt solid #B3261E; }
table { width: 100%; border-collapse: collapse; margin-top: 4mm; }
table.band { margin-top: 5mm; }
table.fotolar td { width: 50%; border: .5pt solid #D9D4CC; padding: 2mm; text-align: center; vertical-align: top; page-break-inside: avoid; } table.fotolar img { max-width: 100%; max-height: 70mm; } table.fotolar .bos { height: 40mm; line-height: 40mm; color: #5A6478; }
table.gorsel td { border: .5pt solid #D9D4CC; padding: 3mm; text-align: center; } table.gorsel img { max-width: 100%; max-height: 150mm; } .altyazi { font-size: 8.5pt; color: #5A6478; margin-top: 2mm; }
.band td { border: .5pt solid #D9D4CC; border-top: 1.5pt solid #A6743E; background: #F7F5F1; padding: 3pt 6pt; }
.band b { display: block; font-size: 11pt; margin-top: 1pt; }
.et { font-size: 8pt; color: #6B6B6B; }
tr { break-inside: avoid; }
thead { display: table-header-group; }
th.kb { background: #F7F5F1; border: .5pt solid #D9D4CC; border-top: 1.5pt solid #A6743E; padding: 4pt 6pt; font-size: 9.5pt; font-weight: 700; text-align: left; letter-spacing: .03em; }
th.su { font-size: 8.5pt; font-weight: 400; color: #6B6B6B; border: .5pt solid #D9D4CC; padding: 3pt 5pt; }
td.h { border: .5pt solid #D9D4CC; padding: 3pt 5pt; font-size: 10pt; vertical-align: middle; }
td.a { border: .5pt solid #D9D4CC; padding: 3pt 6pt; vertical-align: top; }
td.a .d { font-size: 10.5pt; }
td.a.uzun .d, .metin { text-align: justify; }
td.metin { border: .5pt solid #D9D4CC; padding: 5pt 6pt; }
tr.mt { break-inside: auto; }
.sol { text-align: left; } .ort { text-align: center; } .sag { text-align: right; }
.yesil { background: #DDEFE2; } .sari { background: #FBF2CC; } .turuncu { background: #FBE3CC; } .kirmizi { background: #F7D9D6; }
td.top { border: .5pt solid #D9D4CC; padding: 3pt 5pt; text-align: right; }
tr.ana td { background: #F7F5F1; font-weight: 700; border-top: 1.2pt solid #A6743E; font-size: 11pt; }
.matbu { margin-top: 3mm; text-align: justify; break-inside: avoid; }
.matbu.son { font-size: 9.5pt; color: #333; }
.kase { margin-top: 3mm; text-align: right; break-inside: avoid; }
.kase img { width: 55mm; }
.kapak { break-after: page; height: ${(297 - 21 - Number(altKenar) - 1).toFixed(1)}mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.kapak .lg { height: 22mm; }
.kapak .si { width: 120mm; margin: 14mm 0; }
.kapak h1 { font-size: 26pt; margin: 0 0 4mm; }
.kapak .bl { font-size: 11pt; line-height: 1.7; }
.toc { break-after: page; }
.toc h2 { font-family: Cambria, Caladea, Georgia, serif; font-weight: 400; font-size: 17pt; border-bottom: 1.2pt solid #A6743E; padding-bottom: 3pt; }
.toc div { display: flex; justify-content: space-between; padding: 2pt 0; border-bottom: .4pt dotted #D9D4CC; }
`;
}

function hucre(h: Hucre, hiza: Hiza = 'sol') {
  const nes = typeof h === 'object' && h !== null;
  return `<td class="h ${hiza}${nes ? ` ${h.renk}` : ''}">${k(dolu(nes ? h.m : h))}</td>`;
}

const bolumAdi = (t: BelgeTanim, bolumler: Bolum[], b: Bolum) => {
  const n = bolumler.filter((x) => !x.numarasiz).indexOf(b) + 1;
  const ad = b.baslik.toLocaleUpperCase(t.dil === 'en' ? 'en-US' : 'tr-TR');
  return b.numarasiz ? ad : `${String(n).padStart(2, '0')} · ${ad}`;
};

/** YG-672: bölüm başlığı thead'dedir, sayfa bölününce tekrarlanır. YG-668: dikey sütun çizgileri. YG-670: hizalar. */
/** YG-670: başlığa göre varsayılan hiza. */
const ORTA = /^(Durum|Tür|Etiket|Kabul Sınıfı|Kabul|Tarih|.*Tarihi|İşin Niteliği|Nitelik|Bedel Türü|Sonuç|Önem|Rev\.|No|Sıra|Paket|Süre|Status|Type|Label|Date|.*Date|Nature|Cost Type|Result|Severity|Package|Period)$/i;
const SAG = /(Tutar|Fiyat|Miktar|EUR|TL|Amount|Price|Qty|Quantity)/i;
const hizaBul = (s: { ad: string; hiza?: Hiza }): Hiza => s.hiza ?? (ORTA.test(s.ad.trim()) ? 'ort' : SAG.test(s.ad) ? 'sag' : 'sol');
function bolumHtml(t: BelgeTanim, bolumler: Bolum[], b: Bolum, yalnizIlk = false): string {
  const ad = k(bolumAdi(t, bolumler, b));
  if (b.tur === 'metin') return `<table><thead><tr><th class="kb">${ad}</th></tr></thead><tbody><tr class="mt"><td class="metin">${k(yalnizIlk ? b.metin.slice(0, 40) : b.metin)}</td></tr></tbody></table>`;
  if (b.tur === 'fotolar') {
    const h = (x: { src: string | null; altyazi: string } | undefined) => (x ? `<td>${x.src ? `<img src="${x.src}" alt="${k(x.altyazi)}">` : '<div class="bos">---</div>'}<div class="altyazi">${k(x.altyazi)}</div></td>` : '<td></td>');
    const satir: string[] = []; for (let n = 0; n < b.ogeler.length; n += 2) satir.push(`<tr>${h(b.ogeler[n])}${h(b.ogeler[n + 1])}</tr>`);
    return `<table class="fotolar"><thead><tr><th class="kb" colspan="2">${ad}</th></tr></thead><tbody>${satir.join('')}</tbody></table>`;
  }
  if (b.tur === 'gorsel') return `<table class="gorsel"><thead><tr><th class="kb">${ad}</th></tr></thead><tbody><tr><td><img src="${b.src}" alt="${k(b.altyazi ?? '')}">${b.altyazi ? `<div class="altyazi">${k(b.altyazi)}</div>` : ''}</td></tr></tbody></table>`;
  if (b.tur === 'tablo') {
    const n = b.sutunlar.length;
    const satirlar = yalnizIlk ? b.satirlar.slice(0, 1) : b.satirlar;
    const top = yalnizIlk ? [] : b.toplamlar ?? [];
    return `<table><thead><tr><th class="kb" colspan="${n}">${ad}</th></tr><tr>${b.sutunlar.map((s) => `<th class="su ${hizaBul(s)}">${k(s.ad)}</th>`).join('')}</tr></thead><tbody>${
      satirlar.map((r) => `<tr>${r.map((h, i) => hucre(h, b.sutunlar[i] ? hizaBul(b.sutunlar[i]!) : undefined)).join('')}</tr>`).join('')}${
      top.map((x) => `<tr class="${x.ana ? 'ana' : ''}"><td class="top" colspan="${n - 1}">${k(x.et)}</td><td class="top">${k(x.deger)}</td></tr>`).join('')}</tbody></table>`;
  }
  // Alanlar üç sütunda dizilir; satır sonunda boş hücre kalmaz (YG-686).
  const satirlar: string[] = []; let dizi: typeof b.alanlar = [];
  const kapat = () => {
    if (!dizi.length) return;
    const son = 6 - (dizi.length - 1) * 2;
    satirlar.push(`<tr>${dizi.map((a, i) => `<td class="a" colspan="${i === dizi.length - 1 ? son : 2}"><div class="et">${k(a.et)}</div><div class="d">${k(dolu(a.deger))}</div></td>`).join('')}</tr>`);
    dizi = [];
  };
  for (const a of yalnizIlk ? b.alanlar.slice(0, 1) : b.alanlar) {
    if (a.genis) { kapat(); satirlar.push(`<tr><td class="a uzun" colspan="6"><div class="et">${k(a.et)}</div><div class="d">${k(dolu(a.deger))}</div></td></tr>`); continue; }
    dizi.push(a); if (dizi.length === 3) kapat();
  }
  kapat();
  return `<table><thead><tr><th class="kb" colspan="6">${ad}</th></tr></thead><tbody>${satirlar.join('')}</tbody></table>`;
}

function belgeHtml(t: BelgeTanim, o: { kapak?: boolean; toc?: [string, number][]; olcum?: number } = {}): string {
  const e = ETIKET[t.dil];
  const logo = gorsel(`uygulamalar/web/public/lgm_yatay_${t.dil}.png`);
  const adTam = `${t.kod ? `${t.kod} — ` : ''}${t.ad}`;
  const kapak = o.kapak ? `<div class="kapak"><img class="lg" src="${logo}" alt=""><img class="si" src="${gorsel('veri/sablon/yat_silet.png')}" alt=""><h1>${k(t.ad)}</h1><div class="bl">${t.kod ? `${k(t.kod)}<br>` : ''}${t.yat ? `${k(t.yat)}<br>` : ''}${k(t.no)} · ${k(t.surum)}<br>${t.dosyaNo ? `${k(t.dosyaNo)}<br>` : ''}${k(t.tarih)}</div></div>` : '';
  const toc = o.toc ? `<div class="toc"><h2>${e.icindekiler}</h2>${o.toc.map(([a, s]) => `<div><span>${k(a)}</span><span>${s}</span></div>`).join('')}</div>` : '';
  const band = `<table class="band"><tr><td><div class="et">${e.belgeNo}</div><b>${k(t.no)}</b></td>${t.dosyaNo ? `<td><div class="et">${e.dosyaNo}</div><b>${k(t.dosyaNo)}</b></td>` : ''}<td><div class="et">${e.tarih}</div><b>${k(t.tarih)}</b></td>${(t.bandEk ?? []).map((x) => `<td><div class="et">${k(x.et)}</div><b>${k(x.deger)}</b></td>`).join('')}<td><div class="et">${e.surum}</div><b>${k(t.surum)}</b></td></tr></table>`;
  const son = o.olcum === undefined ? t.bolumler.length : o.olcum + 1;
  const govde = t.bolumler.slice(0, son).map((b, i) => bolumHtml(t, t.bolumler, b, i === o.olcum)).join('');
  const tamam = o.olcum === undefined;
  const onay = tamam && t.onay ? bolumHtml(t, [], { baslik: e.onay, tur: 'alanlar', numarasiz: true, alanlar: [{ et: e.onaylayan, deger: t.onay.rol }, { et: e.zaman, deger: t.onay.zaman }, { et: e.kanal, deger: t.onay.kanal }, ...(t.onay.kod ? [{ et: e.kod, deger: t.onay.kod, genis: true }] : [])] }) : '';
  return `<!doctype html><html lang="${t.dil}"><head><meta charset="utf-8"><title>${k(adTam)}</title><style>${stil(t, Boolean(o.kapak))}</style></head><body>
${kapak}${toc}<div class="bas"><img src="${logo}" alt=""><div><h1>${k(t.ad)}</h1>${t.kod ? `<div class="kod">${k(t.kod)}</div>` : ''}</div></div>${band}
${t.damga ? `<div style="border:2px solid #b00020;color:#b00020;font-weight:700;text-align:center;padding:4px;margin:6px 0;letter-spacing:.5px">${k(t.damga)}</div>` : ''}${t.icKayit ? `<div class="ic">${e.ic}</div>` : ''}
${(t.matbuBas ?? []).map((m) => `<p class="matbu">${k(m)}</p>`).join('')}${govde}${onay}
${tamam && t.kase ? `<div class="kase"><img src="${gorsel(`veri/sablon/kase_${t.dil}.png`)}" alt="${k(UNVAN)}"></div>` : ''}
${tamam ? (t.matbuSon ?? []).map((m) => `<p class="matbu son">${k(m)}</p>`).join('') : ''}
</body></html>`;
}

let tarayici: Promise<Browser> | null = null;
function tarayiciAl() {
  // Geliştirmede kurulu Edge; üretimde sunucuya kurulan Chromium'un yolu ortam değişkeninden gelir.
  const yol = process.env.YATONET_PDF_TARAYICI;
  tarayici ??= chromium.launch(yol ? { executablePath: yol } : { channel: 'msedge' });
  return tarayici;
}
export async function pdfKapat() { if (tarayici) { const t = tarayici; tarayici = null; await (await t).close(); } }

async function bas(html: string): Promise<Buffer> {
  const s = await (await tarayiciAl()).newPage();
  try {
    await s.setContent(html, { waitUntil: 'load' });
    return await s.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  } finally { await s.close(); }
}

/** YG-1170: görseldeki firma adı, logo ve imza alanları (0–1 oranlı dikdörtgen) siyahla kapatılır; çıktı PNG'dir. */
export async function gorselMaskele(veri: Buffer, mime: string, alanlar: { x: number; y: number; w: number; h: number }[]): Promise<Buffer> {
  const s = await (await tarayiciAl()).newPage();
  try {
    const url = await s.evaluate(async ({ src, alanlar }) => {
      const d = globalThis as unknown as { Image: new () => { src: string; decode(): Promise<void>; naturalWidth: number; naturalHeight: number }; document: { createElement(t: string): { width: number; height: number; getContext(t: string): { drawImage(g: unknown, x: number, y: number): void; fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toDataURL(t: string): string } } };
      const g = new d.Image(); g.src = src; await g.decode();
      const c = d.document.createElement('canvas'); c.width = g.naturalWidth; c.height = g.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(g, 0, 0); x.fillStyle = '#000';
      for (const a of alanlar) x.fillRect(Math.floor(a.x * c.width), Math.floor(a.y * c.height), Math.ceil(a.w * c.width), Math.ceil(a.h * c.height));
      return c.toDataURL('image/png');
    }, { src: `data:${mime};base64,${veri.toString('base64')}`, alanlar });
    return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  } finally { await s.close(); }
}

export const sayfaSayisi = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

/** YG-665…YG-677: ortak A4 şablon. 5 sayfayı aşınca kapak, raporda İçindekiler eklenir; sayfa numaraları ölçülerek yazılır. */
/**
 * DNY-1 (CEO 30.12.2026): belgede dosya numarası yat adıyla gösterilir. Tanımda dosyaNo ve yat varsa kimlik bandındaki ve gövdedeki
 * her yalın dosya numarası "LGM-… (Yat)" olur; belge numarası (no) ve dosya adı değişmez.
 */
export function etiketliTanim(t: BelgeTanim): BelgeTanim {
  const n = t.dosyaNo?.trim(); const y = t.yat?.trim(); if (!n || !y) return t;
  const et = dosyaEtiketi(n, y); const kac = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`${kac(n)}(?![\\w-]| \\()(?: · ${kac(y)})?`, 'g');
  const gez = (x: unknown): unknown => (typeof x === 'string' ? x.replace(re, et) : Array.isArray(x) ? x.map(gez) : x && typeof x === 'object' && !Buffer.isBuffer(x) ? Object.fromEntries(Object.entries(x).map(([a, b]) => [a, gez(b)])) : x);
  return { ...t, dosyaNo: et, bolumler: gez(t.bolumler) as Bolum[], matbuBas: gez(t.matbuBas) as string[] | undefined, matbuSon: gez(t.matbuSon) as string[] | undefined };
}

export async function pdfUret(t0: BelgeTanim): Promise<Buffer> {
  const t = etiketliTanim(t0);
  const ilk = await bas(belgeHtml(t));
  if (sayfaSayisi(ilk) <= 5) return ilk;
  if (!t.rapor) return bas(belgeHtml(t, { kapak: true }));
  const adlar = t.bolumler.map((b) => bolumAdi(t, t.bolumler, b));
  const toc: [string, number][] = adlar.map((a) => [a, 0]);
  for (let i = 0; i < t.bolumler.length; i++) {
    const olcum = await bas(belgeHtml(t, { kapak: true, toc, olcum: i }));
    toc[i]![1] = sayfaSayisi(olcum);
  }
  return bas(belgeHtml(t, { kapak: true, toc }));
}
