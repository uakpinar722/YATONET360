import Anthropic from '@anthropic-ai/sdk';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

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
export const YZ_MODEL = 'claude-opus-5-5';
export type YzUretici = (sistem: string, metin: string) => Promise<string>;
let uretici: YzUretici | null | undefined;
/** Testte sahte üretici bağlamak için; null bağlantıyı kapatır, undefined ortam anahtarına döner. */
export function yzUreticiAyarla(u: YzUretici | null | undefined): void { uretici = u; }
function anahtarliUretici(): YzUretici | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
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
async function dosyaAdlari(c: Db, dosya: string): Promise<{ adlar: string[]; firmalar: string[] }> {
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
  [ISLEM_KODU]: 'Sen bir yat onarım şirketinin hizmet kataloğu (013) yardımcısısın. Verilen keşif notuna uygun işlemleri yalnız "Aday işlemler" listesinden seç. Her satıra bir işlem, "KOD - ad" biçiminde, en fazla 15 satır yaz. Listede olmayan kod yazma; uygun işlem yoksa boş döndür. ' + ORTAK,
} as const;
export type YzGorev = keyof typeof YZ_GOREVLER;

/** Maskeli kaynakla sağlayıcıdan öneri ister ve öneri kaydı açar. Sağlayıcı yoksa null döner. */
export async function yzOneriUret(c: Db, g: { gorev: YzGorev; kaynak: string; dosya: string; bagliTur: string; bagliKayit: string; olusturan: string; ekBaglam?: string; sonIsle?: (icerik: string) => string }): Promise<string | null> {
  const u = yzUretici(); if (!u) return null;
  // Ek bağlam (ör. katalog listesi) kişisel veri içermez; maskelenmeden kaynağın ardına eklenir.
  const maskeli = maskele(g.kaynak, await dosyaAdlari(c, g.dosya)) + (g.ekBaglam ? `\n\n${g.ekBaglam}` : '');
  const ham = await u(YZ_GOREVLER[g.gorev], maskeli); const icerik = g.sonIsle ? g.sonIsle(ham) : ham;
  return oneriKaydet(c, { olusturan: g.olusturan, bagliTur: g.bagliTur, bagliKayit: g.bagliKayit, dosya: g.dosya, konu: g.gorev, icerik, kaynak: maskeli, saglayici: `anthropic:${YZ_MODEL}` });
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
  const yetkili = async (o: { kullanici: string; grup: string }, x: { dosya_ref: string | null; oneri_konusu: string }) => {
    if (o.grup !== 'LGM İç Rolü' || !x.dosya_ref || !(await dosyaErisimi(b.db, o.kullanici, x.dosya_ref))) return false;
    if (x.oneri_konusu !== RAPOR_TASLAGI) return true;
    return Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [x.dosya_ref, o.kullanici])).rowCount);
  };

  const bagliDegil = (y: FastifyReply) => y.code(503).send({ hata: 'Yapay zekâ sağlayıcısı bağlı değildir; taslağı elle hazırlayınız.' });
  const teknikUzman = async (k: string, dosya: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [dosya, k])).rowCount);
  s.get('/yz/durum', oturumlu, async (i, y) => (i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : { bagli: yzUretici() !== null, model: YZ_MODEL }));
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
