import Anthropic from '@anthropic-ai/sdk';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { OPERASYON_EKIBI } from './birim.js';

/**
 * Yapay Zekâ Öneri Kaydı (Alan Sözlüğü yz_oneri_kaydi; Cilt VIII ¶328). Yapay zekâ yalnız öneri üretir; her öneri bu kayda düşer ve insan kararı olmadan kullanılmaz.
 * Sağlayıcı bağlantısı (YG-1089–YG-1091) ayrı bir iştir; bağlantı hangi sağlayıcıyla kurulursa kurulsun öneri oneriKaydet ile girer ve aşağıdaki kurallar uygulanır:
 * YG-1092 kabul/ret karar veren, zaman ve gerekçeyle; YG-1099 düzeltmeler ayrı kayıtta, rapor taslağını yalnız dosyanın Teknik Uzmanı kendi adıyla kabul eder;
 * YG-1100 kaynakta olmayan ölçüm/sayı ya da teminat ve sorumluluk yorumu içeren metin kabul edilemez; YG-1101 taslak iç kayıttır, giden PDF'e girmez;
 * YG-1226 dosyaya bağlı öneri dosyanın saklama süresince tutulur ve dosyayla imha edilir (kvkk.ts).
 */
type Db = Pool | PoolClient;
export const RAPOR_TASLAGI = 'RP-RAP-002 Değerlendirme Taslağı';
export const ISLEM_KODU = 'İşlem Kodu Önerisi'; // YG-1104
export const BELGE_SINIF = 'Belge Sınıflandırma'; export const MUKERRER = 'Mükerrer Aday Tespiti'; export const EKSIK_KONTROL = 'Eksik Kanıt ve Alan Kontrolü'; export const SENARYO = 'Sentetik Eğitim Senaryosu'; // YG-1103, YG-1106, YG-1107, YG-1108

/** YG-1089: sağlayıcıya gitmeden önce kişisel veri, firma adı, tutar ve kimlik numaraları maskelenir. Bilinen adlar (taraf, firma) ayrıca verilir. */
export function maskele(metin: string, bilinen: { adlar?: string[]; firmalar?: string[] } = {}): string {
  let m = metin;
  for (const [liste, et] of [[bilinen.firmalar ?? [], '[FİRMA]'], [bilinen.adlar ?? [], '[KİŞİ]']] as const)
    for (const a of [...liste].filter((x) => x && x.trim().length > 2).sort((x, y) => y.length - x.length)) m = m.split(a).join(et);
  return m
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[E-POSTA]')
    .replace(/\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, '[IBAN]')
    .replace(/(?:\+90|0)\s?\(?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g, '[TELEFON]')
    .replace(/\b[1-9]\d{10}\b/g, '[KİMLİK NO]')
    .replace(/\b\d{2}\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,4}\b/g, '[PLAKA]')
    .replace(/\b\d{1,3}(?:\.\d{3})*(?:,\d{2})?\s?(?:EUR|TL|USD|GBP|€|₺)\b/gi, '[TUTAR]');
}

const sayilar = (m: string) => new Set([...m.matchAll(/\d+(?:[.,]\d+)?/g)].map((x) => x[0].replace(',', '.')).filter((x) => x.includes('.') || x.length >= 2));
const YORUM = /teminat|muafiyet|sigorta kapsam|kusur|sorumlulu[ğk]|tazminat|kaçınılmaz|ihmal/i;
/** YG-1100: taslaktaki her ölçüm ve sayı kaynak kayıtta bulunmalı; teminat, sorumluluk ve kusur yorumu bulunmamalı. Boş dizi denetimden geçtiği anlamına gelir. */
export function taslakDenetle(taslak: string, kaynak: string): string[] {
  const k = sayilar(kaynak); const b: string[] = [];
  const yok = [...sayilar(taslak)].filter((x) => !k.has(x));
  if (yok.length) b.push(`Kaynak kayıtta bulunmayan ölçüm veya sayı: ${yok.join(', ')}`);
  const y = YORUM.exec(taslak); if (y) b.push(`Teminat, sorumluluk veya kusur yorumu içeriyor: "${y[0]}"`);
  return b;
}

/**
 * YG-1089, YG-1091: sağlayıcı bağlantısı (Anthropic Claude API, yurt dışı). Anahtar yalnız .env.local içindeki ANTHROPIC_API_KEY'den okunur; anahtar yoksa
 * yapay zekâ işlevleri "bağlı değil" yanıtı verir, sistemin geri kalanı etkilenmez. Sağlayıcıya yalnız maskelenmiş metin gider; fotoğraf gönderilmez.
 * Yanıt öneri olarak kaydedilir ve insan kararı olmadan hiçbir kayda yazılmaz. Sağlayıcının güvenlik sınıflandırıcısı reddederse istek sunucu tarafında
 * önerilen yedek modelle yeniden denenir (fallbacks: default); yine reddedilirse öneri açılmaz.
 */
export const YZ_MODEL = 'claude-sonnet-5-5'; // YZ-3a (CEO 10.12.2026): maliyet için Sonnet
export type YzUretici = (sistem: string, metin: string) => Promise<string>;
let uretici: YzUretici | null | undefined;
/** Testte sahte üretici bağlamak için; null bağlantıyı kapatır, undefined ortam anahtarına döner. */
export function yzUreticiAyarla(u: YzUretici | null | undefined): void { uretici = u; }
/**
 * YG-1090: sağlayıcıya giden veri model eğitiminde kullanılmamalıdır. Bilgi İşlem, sağlayıcı sözleşmesinde ve hesap ayarında bunun teyidini
 * yapıp teyit tarihini YZ_EGITIM_DISI_TEYIT (YYYY-AA-GG) olarak .env.local dosyasına yazmadıkça sağlayıcı açılmaz. İsteğe kişi veya oturum
 * kimliği eklenmez; sağlayıcıya yalnız maskelenmiş metin gider.
 */
export function egitimDisiTeyit(e: Record<string, string | undefined> = process.env): string | null {
  const t = e.YZ_EGITIM_DISI_TEYIT?.trim(); return t && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)) ? t : null;
}
function anahtarliUretici(): YzUretici | null {
  if (!process.env.ANTHROPIC_API_KEY || !egitimDisiTeyit()) return null;
  const client = new Anthropic();
  return async (sistem, metin) => {
    const r = await client.beta.messages.create({ model: YZ_MODEL, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' }, system: sistem, messages: [{ role: 'user', content: metin }] });
    if (r.stop_reason === 'refusal') throw Object.assign(new Error('Yapay zekâ sağlayıcısı bu isteği yanıtlamadı; taslağı elle hazırlayınız.'), { statusCode: 409 });
    const s = r.content.flatMap((x) => (x.type === 'text' ? [x.text] : [])).join('').trim();
    if (!s) throw Object.assign(new Error('Yapay zekâ sağlayıcısı boş yanıt döndürdü.'), { statusCode: 502 });
    return s;
  };
}
export const yzUretici = (): YzUretici | null => (uretici !== undefined ? uretici : anahtarliUretici());

/** Dosyadaki kişi, firma ve yat adları maskeleme listesine girer (YG-1089). */
async function dosyaAdlari(c: Db, dosya: string | null): Promise<{ adlar: string[]; firmalar: string[] }> {
  if (!dosya) return { adlar: [], firmalar: [] };
  const t = (await c.query(`SELECT kisi_adi_soyadi, kurulus_unvani FROM dosya_tarafi WHERE dosya_ref = $1`, [dosya])).rows;
  const f = (await c.query(`SELECT k.ticari_unvan FROM kurulus k WHERE k.kimlik IN (SELECT kurulus_ref FROM is_emri WHERE dosya_ref = $1 UNION SELECT kurulus_ref FROM firma_teknik_raporu WHERE dosya_ref = $1)`, [dosya])).rows;
  const y = (await c.query(`SELECT y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows;
  return { adlar: [...t.map((x) => x.kisi_adi_soyadi), ...y.map((x) => x.yat_adi)].filter(Boolean), firmalar: [...t.map((x) => x.kurulus_unvani), ...f.map((x) => x.ticari_unvan)].filter(Boolean) };
}

const ORTAK = 'Maskeli işaretleri ([KİŞİ], [FİRMA], [TUTAR] vb.) olduğu gibi bırak. Kaynakta olmayan ölçüm, sayı, bulgu veya sonuç ekleme. Teminat, muafiyet, sigorta kapsamı, kusur veya sorumluluk yorumu yazma. Yalnız istenen metni döndür; başlık, açıklama veya not ekleme.';
export const YZ_GOREVLER = {
  [RAPOR_TASLAGI]: 'Sen bir yat onarım şirketinin teknik rapor yazım yardımcısısın. Verilen firma değerlendirmesini, LGM Teknik Raporunun değerlendirme alanı için teknik dil ve anlatım bakımından genişletilmiş, düzgün Türkçe bir taslağa dönüştür. ' + ORTAK,
  'Rapor Özeti': 'Verilen teknik rapor metnini Türkçe, en fazla sekiz cümleyle özetle. ' + ORTAK,
  'Çeviri (EN)': 'Translate the given Turkish text into clear professional English for a yacht repair company. Keep placeholders such as [KİŞİ] and [FİRMA] unchanged. Do not add measurements, findings, coverage or liability comments that are not in the source. Return only the translation.',
  'Çeviri (TR)': 'Verilen İngilizce metni yat onarım şirketi için açık ve resmî Türkçeye çevir. ' + ORTAK,
  [BELGE_SINIF]: 'Verilen belge bilgisine (ad, dosya adı, uzantı, bağlı kayıt, açıklama) göre belge türünü ve bilgi sınıfını yalnız verilen listelerden öner. Tam olarak iki satır yaz: "Tür: <listeden>" ve "Bilgi sınıfı: <listeden>". Emin değilsen uygun satırı yazma. ' + ORTAK,
  [MUKERRER]: 'Yeni ihbar ile aday kayıtları karşılaştır; aynı olayı bildiren olası mükerrer kayıtları seç. Her satıra yalnız bir aday kayıt numarası ve kısa gerekçe yaz ("<kayıt no> - <gerekçe>"); listede olmayan numara yazma; mükerrer aday yoksa boş döndür. ' + ORTAK,
  [EKSIK_KONTROL]: 'Verilen dosya kayıtlarını incele; eksik kanıtları (fotoğraf, ölçüm, form, imza, belge) ve boş veya tutarsız zorunlu alanları madde madde listele. Yalnız kayıtlarda görülen eksikleri yaz; tahmin veya öneri cümlesi ekleme. ' + ORTAK,
  [SENARYO]: 'Yat onarım şirketinin personel eğitimi için tamamen kurgusal bir senaryo üret; gerçek kişi, firma, yat veya dosya bilgisi kullanma, tutar yazma. Yanıtı yalnız şu JSON biçiminde ver: {"ad": "...", "ozet": "...", "dosya": {"yat": "Eğitim Yatı ...", "olay": "..."}, "adimlar": [{"rol": "<verilen rol>", "durum": "...", "soru": "...", "puan": 20, "aciklama": "...", "secenekler": [{"metin": "...", "dogru": true}, {"metin": "...", "durdurur": "<sistemin durdurma gerekçesi>"}, {"metin": "..."}]}]}. Üç ile beş adım; her adımda tam bir doğru seçenek. ' + ORTAK,
  [ISLEM_KODU]: 'Sen bir yat onarım şirketinin hizmet kataloğu (013) yardımcısısın. Verilen keşif notuna uygun işlemleri yalnız "Aday işlemler" listesinden seç. Her satıra bir işlem, "KOD - ad" biçiminde, en fazla 15 satır yaz. Listede olmayan kod yazma; uygun işlem yoksa boş döndür. ' + ORTAK,
} as const;
export type YzGorev = keyof typeof YZ_GOREVLER;

/** Maskeli kaynakla sağlayıcıdan öneri ister ve öneri kaydı açar. Sağlayıcı yoksa null döner. */
export async function yzOneriUret(c: Db, g: { gorev: YzGorev; kaynak: string; dosya: string | null; bagliTur: string; bagliKayit: string; olusturan: string; ekBaglam?: string; sonIsle?: (icerik: string) => string }): Promise<string | null> {
  const u = yzUretici(); if (!u) return null;
  // Ek bağlam (ör. katalog listesi) kişisel veri içermez; maskelenmeden kaynağın ardına eklenir.
  const maskeli = maskele(g.kaynak, await dosyaAdlari(c, g.dosya)) + (g.ekBaglam ? `\n\n${g.ekBaglam}` : '');
  const ham = await u(YZ_GOREVLER[g.gorev], maskeli); const icerik = g.sonIsle ? g.sonIsle(ham) : ham;
  return oneriKaydet(c, { olusturan: g.olusturan, bagliTur: g.bagliTur, bagliKayit: g.bagliKayit, dosya: g.dosya, konu: g.gorev, icerik, kaynak: maskeli, saglayici: `anthropic:${YZ_MODEL}` });
}

/** YG-1103: öneriden yalnız listedeki tür ve bilgi sınıfı kalır. */
export function siniflandirmaSuz(icerik: string, turler: string[], siniflar: string[]): string {
  const tur = /T[üu]r\s*:\s*(.+)/i.exec(icerik)?.[1]?.trim(); const sinif = /Bilgi s[ıi]n[ıi]f[ıi]\s*:\s*(.+)/i.exec(icerik)?.[1]?.trim();
  return [tur && turler.includes(tur) ? `Tür: ${tur}` : '', sinif && siniflar.includes(sinif) ? `Bilgi sınıfı: ${sinif}` : ''].filter(Boolean).join('\n');
}

/** YG-1106: öneride yalnız aday listesindeki kayıt numaraları kalır. */
export function adaySuz(icerik: string, adaylar: string[]): string {
  const k = new Set(adaylar); const g = new Set<string>();
  return icerik.split(/\r?\n/).map((s) => s.trim().replace(/^[-*•]\s*/, '')).filter((s) => { const no = (s.split(/\s+[-–:]\s+|\s/)[0] ?? '').replace(/[:.,;]+$/, ''); if (!k.has(no) || g.has(no)) return false; g.add(no); return true; }).join('\n');
}

/** YG-1108: üretilen senaryo JSON'u eğitim senaryosu biçimine uyuyorsa normalleştirilmiş JSON, değilse boş metin döner. */
export function senaryoDenetle(icerik: string, rol: string): string {
  try {
    const bas = icerik.indexOf('{'); const son = icerik.lastIndexOf('}'); if (bas < 0 || son <= bas) return '';
    const s = JSON.parse(icerik.slice(bas, son + 1)) as { ad?: unknown; ozet?: unknown; dosya?: { yat?: unknown; olay?: unknown }; adimlar?: { rol?: unknown; durum?: unknown; soru?: unknown; puan?: unknown; aciklama?: unknown; secenekler?: { metin?: unknown; dogru?: unknown; durdurur?: unknown }[] }[] };
    const m = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 600) : null);
    if (!m(s.ad) || !m(s.ozet) || !Array.isArray(s.adimlar) || s.adimlar.length < 3 || s.adimlar.length > 5) return '';
    const adimlar = s.adimlar.map((a) => {
      const sec = (a.secenekler ?? []).map((x) => ({ metin: m(x.metin), ...(x.dogru === true ? { dogru: true } : {}), ...(m(x.durdurur) ? { durdurur: m(x.durdurur) } : {}) }));
      if (!m(a.durum) || !m(a.soru) || !m(a.aciklama) || sec.length < 2 || sec.some((x) => !x.metin) || sec.filter((x) => 'dogru' in x).length !== 1) return null;
      return { rol, durum: m(a.durum), soru: m(a.soru), puan: Math.min(50, Math.max(5, Math.round(Number(a.puan) || 20))), aciklama: m(a.aciklama), secenekler: sec };
    });
    if (adimlar.some((x) => !x)) return '';
    return JSON.stringify({ ad: m(s.ad), ozet: m(s.ozet), dosya: { yat: m(s.dosya?.yat) ?? 'Eğitim Yatı', olay: m(s.dosya?.olay) ?? m(s.ozet) }, adimlar }, null, 2);
  } catch { return ''; }
}

/** YG-1104: keşif notundaki sözcüklerle eşleşen yürürlükteki işlem kodları (en çok eşleşen önce, en fazla 60). */
export async function islemAdaylari(c: Db, not: string): Promise<{ kod: string; ad: string }[]> {
  const sozcukler = [...new Set((not.toLocaleLowerCase('tr-TR').match(/\p{L}{4,}/gu) ?? []).map((x) => x.slice(0, 6)))].slice(0, 40);
  if (!sozcukler.length) return [];
  return (await c.query(`SELECT b.kod, b.ad FROM brans_kodu b CROSS JOIN LATERAL (SELECT count(*) n FROM unnest($1::text[]) s WHERE tr_norm(b.ad) LIKE '%' || tr_norm(s) || '%') m
    WHERE b.duzey = 'İşlem' AND b.durum = 'Yürürlükte' AND m.n > 0 ORDER BY m.n DESC, b.kod LIMIT 60`, [sozcukler])).rows;
}

/** YG-1104: öneride yalnız aday listesindeki kodlar kalır; sağlayıcının uydurduğu kod öneriye girmez. */
export function islemKoduSuz(icerik: string, adaylar: { kod: string; ad: string }[]): string {
  const ad = new Map(adaylar.map((x) => [x.kod, x.ad]));
  const kodlar = [...new Set(icerik.split(/\r?\n/).map((s) => s.trim().split(/\s+[-–]\s+|\s/)[0]!.replace(/[^\w.-]/g, '')).filter((k) => ad.has(k)))];
  return kodlar.map((k) => `${k} - ${ad.get(k)}`).join('\n');
}

export async function oneriKaydet(c: Db, g: { olusturan: string; bagliTur: string; bagliKayit: string; dosya?: string | null; konu: string; icerik: string; kaynak: string; saglayici?: string }): Promise<string> {
  return (await c.query(`INSERT INTO yz_oneri_kaydi (olusturan, bagli_tur, bagli_kayit, dosya_ref, oneri_konusu, oneri_icerigi, kaynak_metni, saglayici) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`,
    [g.olusturan, g.bagliTur, g.bagliKayit, g.dosya ?? null, g.konu, g.icerik, g.kaynak, g.saglayici ?? null])).rows[0].kimlik as string;
}

/** YG-1226: dosya imhasında dosyaya bağlı öneriler, maskelenmiş kaynak ve düzeltme metinleri imha metniyle değiştirilir; teknik rapordaki taslak silinir. */
export async function dosyaOnerileriniImhaEt(c: Db, dosya: string, imhaMetni: string): Promise<void> {
  await c.query(`UPDATE yz_oneri_duzeltme SET onceki = $2, yeni = $2 WHERE oneri_ref IN (SELECT kimlik FROM yz_oneri_kaydi WHERE dosya_ref = $1)`, [dosya, imhaMetni]);
  await c.query(`UPDATE yz_oneri_kaydi SET oneri_icerigi = $2, kaynak_metni = '', duzeltilmis_icerik = NULL, imha_zamani = now() WHERE dosya_ref = $1 AND imha_zamani IS NULL`, [dosya, imhaMetni]);
  await (await import('./rapor.js')).raporTaslaginiImhaEt(c, dosya); // teknik_rapor rapor modülünündür (YG-1143)
}

/** Rapor oluşturulurken kabul edilmiş taslak bağlanır; yalnız kararı veren Teknik Uzmanın kendi kabul ettiği, aynı dosyanın taslağı kullanılabilir (YG-1099). */
export async function kabulEdilenTaslak(c: Db, oneri: string, kullanici: string, dosya: string): Promise<string | null> {
  if (!UUID.test(oneri)) return null;
  const r = (await c.query(`SELECT coalesce(duzeltilmis_icerik, oneri_icerigi) metin FROM yz_oneri_kaydi WHERE kimlik = $1 AND dosya_ref = $2 AND oneri_konusu = $3 AND karar = 'Kabul' AND karar_veren_ref = $4 AND imha_zamani IS NULL`, [oneri, dosya, RAPOR_TASLAGI, kullanici])).rows[0];
  return (r?.metin as string | undefined) ?? null;
}

export function yapayZekaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const oneri = async (id: string) => (UUID.test(id) ? (await b.db.query(`SELECT * FROM yz_oneri_kaydi WHERE kimlik = $1 AND imha_zamani IS NULL`, [id])).rows[0] : undefined);
  /** Rapor taslağında karar ve düzeltme dosyanın Teknik Uzmanınındır; diğer önerilerde dosyaya erişen LGM personeli. */
  const opBirimi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, OPERASYON_EKIBI])).rowCount);
  const yetkili = async (o: { kullanici: string; grup: string }, x: { dosya_ref: string | null; oneri_konusu: string }) => {
    if (o.grup !== 'LGM İç Rolü') return false;
    if (!x.dosya_ref) return x.oneri_konusu === MUKERRER && (await opBirimi(o.kullanici)); // YG-1106: ihbar aşamasında dosya yoktur; karar Operasyon ekibindedir (ORG-B1)
    if (!(await dosyaErisimi(b.db, o.kullanici, x.dosya_ref))) return false;
    if (x.oneri_konusu !== RAPOR_TASLAGI) return true;
    return Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [x.dosya_ref, o.kullanici])).rowCount);
  };

  const bagliDegil = (y: FastifyReply) => y.code(503).send({ hata: 'Yapay zekâ sağlayıcısı bağlı değildir; taslağı elle hazırlayınız.' });
  const teknikUzman = async (k: string, dosya: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [dosya, k])).rowCount);
  s.get('/yz/durum', oturumlu, async (i, y) => (i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : { bagli: yzUretici() !== null, model: YZ_MODEL, egitimDisiTeyit: egitimDisiTeyit(), anahtar: Boolean(process.env.ANTHROPIC_API_KEY) }));
  // YG-1098: LGM Teknik Raporunun değerlendirme alanı, firmanın Firma Teknik Raporundaki değerlendirmeden genişletilen taslakla başlar; taslağı dosyanın Teknik Uzmanı ister.
  s.post('/dosya/:id/yz/rapor-taslagi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await teknikUzman(o.kullanici, id))) return yok(y);
    const f = (await b.db.query(`SELECT kimlik, bulgular, onerilen_islemler, firma_degerlendirmesi FROM firma_teknik_raporu WHERE dosya_ref = $1 ORDER BY firma_onayi DESC NULLS LAST LIMIT 1`, [id])).rows[0];
    if (!f) return y.code(409).send({ hata: 'Dosyada firma teknik raporu bulunmamaktadır.' });
    const kaynak = [f.firma_degerlendirmesi && `Firma değerlendirmesi: ${f.firma_degerlendirmesi}`, f.bulgular && `Bulgular: ${f.bulgular}`, f.onerilen_islemler && `Önerilen işlemler: ${f.onerilen_islemler}`].filter(Boolean).join('\n');
    const k = await yzOneriUret(b.db, { gorev: RAPOR_TASLAGI, kaynak, dosya: id, bagliTur: 'Firma Teknik Raporu', bagliKayit: f.kimlik, olusturan: o.kullanici });
    return k ? { kimlik: k } : bagliDegil(y);
  });
  // YG-1105: son teknik raporun özeti öneri olarak.
  s.post('/dosya/:id/yz/rapor-ozeti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const r = (await b.db.query(`SELECT kimlik, bulgular, analiz_risk, oneriler FROM teknik_rapor WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    if (!r) return y.code(409).send({ hata: 'Dosyada teknik rapor bulunmamaktadır.' });
    const k = await yzOneriUret(b.db, { gorev: 'Rapor Özeti', kaynak: [r.bulgular, r.analiz_risk, r.oneriler].filter(Boolean).join('\n'), dosya: id, bagliTur: 'Teknik Rapor', bagliKayit: r.kimlik, olusturan: o.kullanici });
    return k ? { kimlik: k } : bagliDegil(y);
  });
  // CEO 11.12.2026: dosyaya bağlı olmayan metin (duyuru) çevirisi; maskeli gider, öneri olarak kaydedilir, çeviri formda kişinin kontrolüne açılır (YG-1094).
  s.post('/yz/ceviri', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { metin?: string; hedef?: string; baglam?: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    if (!g.metin?.trim() || (g.hedef !== 'EN' && g.hedef !== 'TR')) return y.code(400).send({ hata: 'Çevrilecek metni ve hedef dili (EN veya TR) belirtiniz.' });
    const u = yzUretici(); if (!u) return bagliDegil(y);
    const maskeli = maskele(g.metin.trim().slice(0, 5000));
    const icerik = (await u(YZ_GOREVLER[g.hedef === 'EN' ? 'Çeviri (EN)' : 'Çeviri (TR)'], maskeli)).trim();
    await oneriKaydet(b.db, { olusturan: o.kullanici, bagliTur: 'Serbest Metin', bagliKayit: (g.baglam ?? 'duyuru').slice(0, 40), konu: g.hedef === 'EN' ? 'Çeviri (EN)' : 'Çeviri (TR)', icerik, kaynak: maskeli, saglayici: `anthropic:${YZ_MODEL}` });
    return { ceviri: icerik };
  });
  // YG-1094: serbest metnin maskeli çevirisi; kişi kontrol edip kabul etmeden kullanılmaz.
  s.post('/dosya/:id/yz/ceviri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { metin?: string; hedef?: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.metin?.trim() || (g.hedef !== 'EN' && g.hedef !== 'TR')) return y.code(400).send({ hata: 'Çevrilecek metni ve hedef dili (EN veya TR) belirtiniz.' });
    const k = await yzOneriUret(b.db, { gorev: g.hedef === 'EN' ? 'Çeviri (EN)' : 'Çeviri (TR)', kaynak: g.metin.trim().slice(0, 20_000), dosya: id, bagliTur: 'Serbest Metin', bagliKayit: id, olusturan: o.kullanici });
    return k ? { kimlik: k } : bagliDegil(y);
  });

  // YG-1104: keşif notundan hizmet kataloğu (013) işlem kodu önerisi; öneri kişi kabul etmeden kullanılmaz.
  s.post('/dosya/:id/yz/islem-kodu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const k = (await b.db.query(`SELECT kimlik, incelenen_alanlar, yapilan_islemler, supheli_malzeme, teknik_sorular FROM kesif WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    const metin = (x: unknown) => (Array.isArray(x) ? x.join(', ') : typeof x === 'string' ? x : x ? JSON.stringify(x) : '');
    const not = k ? [k.incelenen_alanlar && `İncelenen alanlar: ${metin(k.incelenen_alanlar)}`, k.yapilan_islemler && `Yapılan işlemler: ${metin(k.yapilan_islemler)}`, k.supheli_malzeme && `Şüpheli malzeme: ${metin(k.supheli_malzeme)}`, k.teknik_sorular && `Teknik sorular: ${metin(k.teknik_sorular)}`].filter(Boolean).join('\n') : '';
    if (!not.trim()) return y.code(409).send({ hata: 'Dosyada keşif notu bulunmamaktadır.' });
    const adaylar = await islemAdaylari(b.db, not);
    if (!adaylar.length) return y.code(409).send({ hata: 'Keşif notuyla eşleşen katalog işlemi bulunamadı; kodu katalogdan elle seçiniz.' });
    const r = await yzOneriUret(b.db, { gorev: ISLEM_KODU, kaynak: `Keşif notu:\n${not}`, ekBaglam: `Aday işlemler:\n${adaylar.map((x) => `${x.kod} - ${x.ad}`).join('\n')}`, sonIsle: (ham) => islemKoduSuz(ham, adaylar), dosya: id, bagliTur: 'Keşif', bagliKayit: k.kimlik, olusturan: o.kullanici });
    return r ? { kimlik: r, aday: adaylar.length } : bagliDegil(y);
  });

  // YG-1103: belge için tür ve bilgi sınıfı önerisi; sağlayıcıya yalnız belge bilgisi (ad, dosya adı, uzantı, açıklama) gider, içerik ve fotoğraf gönderilmez.
  s.post('/belge/:id/yz/siniflandir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.kimlik, e.ad, e.belge_turu, e.bag_turu, e.bag_kimligi, s.dosya_adi, s.uzanti FROM belge e LEFT JOIN LATERAL (SELECT dosya_adi, uzanti FROM belge_surum WHERE belge_ref = e.kimlik ORDER BY surum_no DESC LIMIT 1) s ON true WHERE e.kimlik = $1 AND e.imha_zamani IS NULL`, [id])).rows[0];
    if (!e || e.bag_turu !== 'Dosya' || !(await dosyaErisimi(b.db, o.kullanici, e.bag_kimligi))) return yok(y);
    const turler = (await b.db.query(`SELECT DISTINCT belge_turu FROM belge_turu_kurali WHERE belge_turu IS NOT NULL UNION SELECT DISTINCT belge_turu FROM belge WHERE belge_turu IS NOT NULL ORDER BY 1 LIMIT 300`)).rows.map((r) => r.belge_turu as string);
    const siniflar = ['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik'];
    const r = await yzOneriUret(b.db, { gorev: BELGE_SINIF, kaynak: `Belge adı: ${e.ad}\nDosya adı: ${e.dosya_adi ?? ''}\nUzantı: ${e.uzanti ?? ''}\nMevcut tür: ${e.belge_turu ?? ''}`, ekBaglam: `Belge türleri:\n${turler.join('\n')}\n\nBilgi sınıfları:\n${siniflar.join('\n')}`, sonIsle: (h) => siniflandirmaSuz(h, turler, siniflar), dosya: e.bag_kimligi, bagliTur: 'Belge', bagliKayit: e.kimlik, olusturan: o.kullanici });
    return r ? { kimlik: r } : bagliDegil(y);
  });
  s.get('/dosya/:id/yz/belgeler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT kimlik, ad, belge_turu FROM belge WHERE bag_turu = 'Dosya' AND bag_kimligi = $1 AND imha_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 100`, [id])).rows;
  });
  // YG-1106: kural tabanlı adaylara ek olarak yapay zekâ olası mükerrer kayıtları gerekçesiyle önerir; karar mükerrerlik kontrolündedir.
  s.post('/ihbar/:id/yz/mukerrer', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT t.kimlik, t.talep_no, t.yat_ref, t.ihtiyac_tanimi, t.yat_mevcut_konumu, t.bildirim_alinma_zamani, t.talep_sahibi_telefon, y.yat_adi FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [o.kullanici, OPERASYON_EKIBI])).rowCount) return yok(y);
    const ad = (await b.db.query(`SELECT x.talep_no, x.ihtiyac_tanimi, x.yat_mevcut_konumu, x.bildirim_alinma_zamani, z.yat_adi FROM talep x JOIN yat z ON z.kimlik = x.yat_ref WHERE x.kimlik <> $1 AND x.bildirim_alinma_zamani > $2::timestamptz - interval '60 days'
        AND (x.yat_ref = $3 OR tr_norm(z.yat_adi) = tr_norm($4) OR (x.talep_sahibi_telefon IS NOT NULL AND right(regexp_replace(x.talep_sahibi_telefon, '\\D', '', 'g'), 10) = right(regexp_replace(coalesce($5, ''), '\\D', '', 'g'), 10)) OR tr_norm(coalesce(x.yat_mevcut_konumu, '')) = tr_norm(coalesce($6, '-')))
        ORDER BY x.bildirim_alinma_zamani DESC LIMIT 30`, [id, t.bildirim_alinma_zamani, t.yat_ref, t.yat_adi, t.talep_sahibi_telefon, t.yat_mevcut_konumu])).rows;
    if (!ad.length) return y.code(409).send({ hata: 'Karşılaştırılacak aday kayıt bulunmamaktadır.' });
    // Yat adı sağlayıcıya gitmez; aynı ad aynı takma adı alır (Yat-A, Yat-B …).
    const takma = new Map<string, string>(); const yatTakma = (a: string) => { const k = a.toLocaleLowerCase('tr-TR').trim(); if (!takma.has(k)) takma.set(k, `Yat-${String.fromCharCode(65 + (takma.size % 26))}${takma.size >= 26 ? Math.floor(takma.size / 26) : ''}`); return takma.get(k)!; };
    const satir = (x: { talep_no: string; yat_adi: string; yat_mevcut_konumu: string | null; bildirim_alinma_zamani: Date; ihtiyac_tanimi: string | null }) => `${x.talep_no} | ${yatTakma(x.yat_adi)} | ${x.yat_mevcut_konumu ?? ''} | ${new Date(x.bildirim_alinma_zamani).toISOString().slice(0, 10)} | ${(x.ihtiyac_tanimi ?? '').slice(0, 300)}`;
    const r = await yzOneriUret(b.db, { gorev: MUKERRER, kaynak: `Yeni ihbar: ${satir(t)}\n\nAday kayıtlar:\n${ad.map(satir).join('\n')}`, sonIsle: (h) => adaySuz(h, ad.map((x) => x.talep_no as string)), dosya: null, bagliTur: 'İhbar', bagliKayit: t.kimlik, olusturan: o.kullanici });
    return r ? { kimlik: r, aday: ad.length } : bagliDegil(y);
  });
  // YG-1107: kural tabanlı yapılacaklar listesine ek olarak dosya kayıtlarından eksik kanıt ve alan önerisi.
  s.post('/dosya/:id/yz/eksik-kontrol', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT kimlik, statu, asama, oncelik, dosya_niteligi FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    const kural = await (await import('./dosya.js')).yapilacaklar(b.db, d);
    const r = (await b.db.query(`SELECT bulgular, analiz_risk, oneriler FROM teknik_rapor WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    const k = (await b.db.query(`SELECT incelenen_alanlar, yapilan_islemler, kanit_sayimi FROM kesif WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    const belgeler = (await b.db.query(`SELECT belge_turu, count(*)::int n FROM belge WHERE bag_turu = 'Dosya' AND bag_kimligi = $1 AND imha_zamani IS NULL GROUP BY 1 ORDER BY 1`, [id])).rows;
    const metin = (x: unknown) => (x == null ? '' : typeof x === 'string' ? x : JSON.stringify(x));
    const kaynak = [`Dosya: ${d.statu} / ${d.asama ?? ''} / ${d.oncelik} / ${d.dosya_niteligi}`, `Kural tabanlı yapılacaklar: ${metin(kural)}`, `Dosyadaki belge türleri: ${belgeler.map((x) => `${x.belge_turu} (${x.n})`).join(', ') || 'yok'}`,
      r && `Teknik rapor bulguları: ${metin(r.bulgular)}\nAnaliz: ${metin(r.analiz_risk)}\nÖneriler: ${metin(r.oneriler)}`, k && `Keşif: incelenen ${metin(k.incelenen_alanlar)}; yapılan ${metin(k.yapilan_islemler)}; kanıt sayımı ${metin(k.kanit_sayimi)}`].filter(Boolean).join('\n').slice(0, 20_000);
    const x = await yzOneriUret(b.db, { gorev: EKSIK_KONTROL, kaynak, dosya: id, bagliTur: 'Dosya', bagliKayit: id, olusturan: o.kullanici });
    return x ? { kimlik: x } : bagliDegil(y);
  });
  // YG-1108: eğitim için kurgusal senaryo; İnsan Kaynakları Uzmanı ister, kabul edilen öneri pasif senaryo taslağı olarak eklenir.
  const ikMuduru = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'İnsan Kaynakları Uzmanı' LIMIT 1`, [k])).rowCount);
  s.post('/egitim/yz/senaryo', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { konu?: string; rol?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await ikMuduru(o.kullanici))) return yok(y);
    if (!g.konu?.trim() || !g.rol || !(await b.db.query(`SELECT 1 FROM rol WHERE rol_adi = $1 AND rol_sahibi_birim <> 'Dış Kullanıcı'`, [g.rol])).rowCount) return y.code(400).send({ hata: 'Senaryo konusunu ve personel rolünü seçiniz.' });
    const r = await yzOneriUret(b.db, { gorev: SENARYO, kaynak: `Konu: ${g.konu.trim().slice(0, 500)}\nRol: ${g.rol}`, sonIsle: (h) => senaryoDenetle(h, g.rol!), dosya: null, bagliTur: 'Eğitim Senaryosu', bagliKayit: o.kullanici, olusturan: o.kullanici });
    return r ? { kimlik: r } : bagliDegil(y);
  });
  s.get('/egitim/yz/senaryolar', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü' || !(await ikMuduru(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT kimlik, oneri_icerigi, karar, olusturma_zamani FROM yz_oneri_kaydi WHERE oneri_konusu = $1 AND imha_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 50`, [SENARYO])).rows;
  });
  s.post('/egitim/yz/senaryo/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await ikMuduru(o.kullanici))) return yok(y);
    const x = (await b.db.query(`SELECT * FROM yz_oneri_kaydi WHERE kimlik = $1 AND oneri_konusu = $2 AND karar IS NULL AND imha_zamani IS NULL`, [id, SENARYO])).rows[0];
    if (!x) return yok(y);
    if (!['Kabul', 'Ret'].includes(g.karar ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Kararı ve gerekçeyi yazınız.' });
    if (g.karar === 'Kabul' && !x.oneri_icerigi.trim()) return y.code(409).send({ hata: 'Öneri senaryo biçimine uymuyor; kabul edilemez.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE yz_oneri_kaydi SET karar = $2, karar_gerekcesi = $3, karar_veren_ref = $4, karar_zamani = now() WHERE kimlik = $1`, [id, g.karar, g.gerekce.trim(), o.kullanici]);
      const kod = g.karar === 'Kabul' ? await (await import('./egitim.js')).senaryoTaslagiEkle(c, JSON.parse(x.oneri_icerigi)) : null;
      await c.query('COMMIT');
      return { karar: g.karar, senaryo: kod };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1106: ihbara bağlı mükerrer aday önerileri (dosya açılmadan).
  s.get('/ihbar/:id/yz-oneriler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await opBirimi(o.kullanici))) return yok(y);
    return (await b.db.query(`SELECT x.kimlik, x.oneri_konusu, x.oneri_icerigi, x.duzeltilmis_icerik, x.karar, x.karar_gerekcesi, x.karar_zamani, h.ad_soyad karar_veren, x.olusturma_zamani FROM yz_oneri_kaydi x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.karar_veren_ref
      WHERE x.bagli_tur = 'İhbar' AND x.bagli_kayit = $1 AND x.imha_zamani IS NULL ORDER BY x.olusturma_zamani DESC`, [id])).rows.map((x) => ({ ...x, denetim: [] }));
  });

  s.get('/dosya/:id/yz-oneriler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const l = (await b.db.query(`SELECT x.kimlik, x.oneri_konusu, x.oneri_icerigi, x.duzeltilmis_icerik, x.kaynak_metni, x.karar, x.karar_gerekcesi, x.karar_zamani, h.ad_soyad karar_veren, x.olusturma_zamani,
        (SELECT count(*)::int FROM yz_oneri_duzeltme z WHERE z.oneri_ref = x.kimlik) duzeltme_sayisi FROM yz_oneri_kaydi x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.karar_veren_ref
        WHERE x.dosya_ref = $1 AND x.imha_zamani IS NULL ORDER BY x.olusturma_zamani DESC`, [id])).rows;
    return l.map(({ kaynak_metni, ...x }) => ({ ...x, denetim: taslakDenetle(x.duzeltilmis_icerik ?? x.oneri_icerigi, kaynak_metni) }));
  });

  s.post('/yz-oneri/:id/duzelt', oturumlu, async (i, y) => {
    const o = i.oturum!; const x = await oneri((i.params as { id: string }).id); if (!x || !(await yetkili(o, x))) return yok(y);
    if (x.karar) return y.code(409).send({ hata: 'Karar verilmiş öneri düzeltilemez.' });
    const yeni = String((i.body as { icerik?: unknown } | undefined)?.icerik ?? '').trim();
    if (!yeni) return y.code(400).send({ hata: 'Düzeltilmiş metni yazınız.' });
    const onceki = x.duzeltilmis_icerik ?? x.oneri_icerigi;
    if (yeni === onceki) return { tamam: true, denetim: taslakDenetle(yeni, x.kaynak_metni) };
    await b.db.query(`INSERT INTO yz_oneri_duzeltme (oneri_ref, onceki, yeni, yapan_ref) VALUES ($1,$2,$3,$4)`, [x.kimlik, onceki, yeni, o.kullanici]);
    await b.db.query(`UPDATE yz_oneri_kaydi SET duzeltilmis_icerik = $2, surum = surum + 1, guncelleme_zamani = now() WHERE kimlik = $1`, [x.kimlik, yeni]);
    return { tamam: true, denetim: taslakDenetle(yeni, x.kaynak_metni) };
  });

  s.post('/yz-oneri/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const x = await oneri((i.params as { id: string }).id); if (!x || !(await yetkili(o, x))) return yok(y);
    const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (x.karar) return y.code(409).send({ hata: 'Bu öneri için karar verilmiştir.' });
    if (g.karar !== 'Kabul' && g.karar !== 'Ret') return y.code(400).send({ hata: 'Kararı seçiniz: Kabul veya Ret.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Kararın gerekçesini yazınız.' });
    if (g.karar === 'Kabul') {
      const d = taslakDenetle(x.duzeltilmis_icerik ?? x.oneri_icerigi, x.kaynak_metni);
      if (d.length) return y.code(409).send({ hata: `Taslak kabul edilemez; önce düzeltiniz. ${d.join(' ')}`, denetim: d });
    }
    await b.db.query(`UPDATE yz_oneri_kaydi SET karar = $2, karar_veren_ref = $3, karar_zamani = now(), karar_gerekcesi = $4, guncelleme_zamani = now(), surum = surum + 1 WHERE kimlik = $1`, [x.kimlik, g.karar, o.kullanici, g.gerekce.trim()]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Yapay Zekâ Önerisi ${g.karar === 'Kabul' ? 'Kabul Edildi' : 'Reddedildi'}`, nesneTuru: 'Yapay Zekâ Önerisi', nesneKimligi: x.kimlik, sonuc: 'Başarılı', gerekce: g.gerekce.trim(), adres: i.ip, iliski: i.id });
    return { karar: g.karar };
  });
}
