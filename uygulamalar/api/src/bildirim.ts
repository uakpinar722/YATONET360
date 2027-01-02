import { join } from 'node:path';
import { Depo } from './depo.js';
import { izYaz } from './denetim.js';
import type { Pool, PoolClient } from 'pg';
import type { Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';
import { onayMakami, rolAlicilari, rolSahipleri } from './makam.js';
import { dosyaEtiketi } from './metin.js';
import { disAliciKaydet } from './is_gonderim.js';

type Db = Pool | PoolClient;
const TZ_FARK_DK = 180; // Türkiye UTC+3, yaz saati uygulanmaz.
const AZAMI_DENEME = 3;
/** YG-1309: kalıcı hata geçersiz veya engelli hedeftir; diğerleri sağlayıcı veya bağlantı hatasıdır. */
export const kokNeden = (kalici: boolean) => (kalici ? 'Geçersiz veya engelli hedef' : 'Sağlayıcı veya bağlantı hatası');
const SONRAKI_DAKIKA = [1, 5, 30];

function yerel(d: Date) { return new Date(d.getTime() + TZ_FARK_DK * 60_000); }

/** Pazartesi–Cuma 09:00–18:00, Cumartesi 09:00–15:00 (çalışma saatleri). Resmî tatil takvimi eklenince daralır. */
export function mesaiIcinde(d: Date): boolean {
  const y = yerel(d); const g = y.getUTCDay(); const dk = y.getUTCHours() * 60 + y.getUTCMinutes();
  if (g === 0) return false;
  if (g === 6) return dk >= 540 && dk < 900;
  return dk >= 540 && dk < 1080;
}

/** YG-521: mesai dışı toplu gönderim sonraki iş günü 09:00. */
export function sonrakiMesai(d: Date): Date {
  if (mesaiIcinde(d)) return d;
  const y = yerel(d);
  const dk = y.getUTCHours() * 60 + y.getUTCMinutes();
  const gun = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate(), 9, 0));
  if (dk >= 540) gun.setUTCDate(gun.getUTCDate() + 1); // bugünün mesaisi bitti
  while (gun.getUTCDay() === 0) gun.setUTCDate(gun.getUTCDate() + 1);
  return new Date(gun.getTime() - TZ_FARK_DK * 60_000);
}

/** YG-521: ertelenen iletinin planı resmî tatile (tam gün) düşerse bir sonraki iş gününün mesai başlangıcına kayar. */
export async function sonrakiIsMesaisi(db: Db, d: Date): Promise<Date> {
  let p = sonrakiMesai(d);
  const tatil = new Set((await db.query(`SELECT to_char(tarih, 'YYYY-MM-DD') t FROM resmi_tatil WHERE NOT yarim_gun AND tarih >= $1::date - 1 AND tarih <= $1::date + 15`, [p.toISOString().slice(0, 10)])).rows.map((r) => r.t as string));
  for (let n = 0; n < 15 && tatil.has(yerel(p).toISOString().slice(0, 10)); n++) {
    const y = yerel(p); const ertesi = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate() + 1, 0, 0) - TZ_FARK_DK * 60_000);
    p = sonrakiMesai(ertesi);
  }
  return p;
}

export interface Bildirimi {
  olay: string; kullanicilar: string[]; baslik: string; ozet?: string | null; oncelik?: string; isRef?: string | null;
  /** DNT-Ö9: bildirimin hangi rol adına gittiği (rol kimliği). Verilmezse isRef kartının rollerinden kişinin taşıdığı tek rol alınır. */
  rol?: string | null;
  /** Dış kanal. Sistem içi bildirim her zaman yazılır. */
  eposta?: boolean; sms?: boolean; acil?: boolean;
  /**
   * SDE-2 (CEO 01.01.2027, karar 106): aynı iş için art arda giden süre bildirimleri tekilleşir. Verilirse yeni bildirim yazılınca kişinin aynı önekli
   * (ör. "onay-sure:<kart>:") önceki bildirimleri okundu ve gizli olur; listede işin yalnız son durumu kalır. Kayıt silinmez.
   */
  tekil?: string;
}

/**
 * YG-507, YG-509, YG-510: sistem içi bildirim anında; e-posta ve SMS kuyruğa. Aynı olay aynı kişiye iki kez gitmez.
 * YG-521: mesai dışında SMS yalnız Kritik veya acil işaretli olayda anında çıkar; diğerleri sonraki iş günü 09:00.
 */
/** YG-510: sessiz saat aralığındaki plan aralık sonuna kayar (TSİ, UTC+3; gece yarısını aşan aralık desteklenir). */
export function sessizSonu(plan: Date, bas: string, bit: string): Date {
  const dk = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const yerel = new Date(plan.getTime() + 3 * 3_600_000); const m = yerel.getUTCHours() * 60 + yerel.getUTCMinutes();
  const b0 = dk(bas), b1 = dk(bit); const icinde = b0 <= b1 ? m >= b0 && m < b1 : m >= b0 || m < b1;
  if (!icinde) return plan;
  const gun = Date.UTC(yerel.getUTCFullYear(), yerel.getUTCMonth(), yerel.getUTCDate()) + (b0 > b1 && m >= b0 ? 86_400_000 : 0);
  return new Date(gun + b1 * 60_000 - 3 * 3_600_000);
}

/**
 * DNT-Ö9 (CEO 22.12.2026): çok rollü kişide her rolün sessiz saat aralığı ayrı uygulanır; aralıklar en erken başlangıç ve en geç bitişle birleştirilmez.
 * Bildirim kişinin taşıdığı bir role bağlıysa yalnız o rolün aralığına bakılır (o rolde aralık yoksa ertelenmez).
 * Role bağlı değilse kişinin aralıklarından HERHANGİ BİRİNE düşen bildirim ertelenir; erteleme başka bir aralığa düşerse onun sonuna da kayar.
 */
export function sessizPlan(plan: Date, pencereler: { rol: string; bas: string; bit: string }[], rol: string | null): Date {
  const l = rol ? pencereler.filter((p) => p.rol === rol) : pencereler;
  let p = plan;
  for (let n = 0; n <= l.length; n++) { const q = l.reduce((x, w) => sessizSonu(x, w.bas, w.bit), p); if (q.getTime() === p.getTime()) break; p = q; }
  return p;
}

/**
 * DNY-1 (CEO 30.12.2026, kalıcı kural): bildirim, e-posta ve SMS metnindeki her dosya numarasının yanına parantez içinde yat adı eklenir.
 * Saklanan bildirim ve gönderim kaydı değişmez; etiket listeleme ve gönderim anında uygulanır
 * ("LGM-2026-11-0002 (M/Y Enderin)"). Zaten etiketli numara ve yat adı bilinmeyen dosya olduğu gibi kalır; tek sorguda çözülür.
 */
export async function dosyaNoEtiketle(db: Db, ...metinler: (string | null | undefined)[]): Promise<(string | null | undefined)[]> {
  const RE = /LGM-\d{4}-\d{2}-\d{4}(?![\d-]| \()/g;
  const nolar = [...new Set(metinler.flatMap((m) => (m ? [...m.matchAll(RE)].map((x) => x[0]) : [])))];
  if (!nolar.length) return metinler;
  const yat = new Map((await db.query(`SELECT d.dosya_no, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.dosya_no = ANY($1::text[])`, [nolar])).rows.map((r) => [r.dosya_no as string, r.yat_adi as string]));
  // Metin zaten "no · yat" ya da "yat · no" biçimindeyse yat adı iki kez yazılmaz.
  const tekil = (m: string) => { let x = m; for (const [n, y] of yat) for (const ayr of [' · ', ' - ', ', ', ' / ']) x = x.split(`${n}${ayr}${y}`).join(dosyaEtiketi(n, y)).split(`${y}${ayr}${n}`).join(dosyaEtiketi(n, y)); return x; };
  return metinler.map((m) => (m ? tekil(m).replace(RE, (n) => dosyaEtiketi(n, yat.get(n))) : m));
}

export async function bildir(db: Db, b: Bildirimi, simdi = new Date()): Promise<void> {
  const kritik = b.oncelik === 'Kritik' || Boolean(b.acil);
  // ONZ-K1 (CEO 24.12.2026, A): "Rolü Önizle" hesabına bildirim yazılmaz; Bugün ekranına kart düşmediği gibi zil sayacı da boş kalır.
  const alicilar = [...new Set(b.kullanicilar)].filter(Boolean);
  const onizleme = alicilar.length ? new Set((await db.query(`SELECT kimlik FROM kullanici_hesabi WHERE kimlik = ANY($1::text[]) AND NOT ${onizlemeDegil('kimlik')}`, [alicilar])).rows.map((r) => r.kimlik as string)) : new Set<string>();
  for (const k of alicilar.filter((x) => !onizleme.has(x))) {
    const yeni = await db.query(
      `INSERT INTO bildirim (kullanici_ref, baslik, ozet, is_ref, olay_anahtari) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (kullanici_ref, olay_anahtari) WHERE olay_anahtari IS NOT NULL DO NOTHING RETURNING kimlik`,
      [k, b.baslik, b.ozet ?? null, b.isRef ?? null, b.olay]);
    // SDE-2: önek kart kimliğiyle (uuid) kurulur; LIKE özel karakteri içermez.
    if (yeni.rowCount && b.tekil) await db.query(`UPDATE bildirim SET gizlenme_zamani = now(), okunma_zamani = coalesce(okunma_zamani, now()) WHERE kullanici_ref = $1 AND gizlenme_zamani IS NULL AND olay_anahtari LIKE $2 AND olay_anahtari <> $3`, [k, `${b.tekil}%`, b.olay]);
    if (yeni.rowCount) disAliciKaydet(k, b.baslik); // SDL-3: dış kullanıcıya giden iş, işlemi yapanın yanıtında görünür (LGM alıcıları kartla izlenir)
    if (!yeni.rowCount || (!b.eposta && !b.sms)) continue;
    const h = (await db.query(`SELECT e_posta, cep_telefonu, hesap_durumu, kullanici_grubu, bildirim_kanali FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0];
    if (!h || h.hesap_durumu !== 'Aktif') continue;
    let plan = kritik ? simdi : await sonrakiIsMesaisi(db, simdi); // YG-521: resmî tatil atlanır
    const metin = b.ozet ? `${b.baslik}: ${b.ozet}` : b.baslik;
    // YG-510: kullanıcının rollerindeki bildirim kuralı (tekrar ve birleştirmede en kısıtlayıcısı); Kritik bildirim etkilenmez.
    const kr = kritik ? null : (await db.query(`SELECT max(k.tekrar_dakika) tekrar, bool_or(k.birlestir) birlestir
      FROM bildirim_kurali k JOIN ${ETKIN_ROL_ATAMASI} a ON a.rol_ref = k.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows[0];
    // DNT-Ö9: sessiz saat aralıkları rol başına ayrı (sessizPlan).
    const pencereler = kritik ? [] : (await db.query(`SELECT DISTINCT k.rol_ref rol, to_char(k.sessiz_baslangic, 'HH24:MI') bas, to_char(k.sessiz_bitis, 'HH24:MI') bit
      FROM bildirim_kurali k JOIN ${ETKIN_ROL_ATAMASI} a ON a.rol_ref = k.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND k.sessiz_baslangic IS NOT NULL AND k.sessiz_bitis IS NOT NULL`, [k])).rows as { rol: string; bas: string; bit: string }[];
    if (kr?.tekrar && (await db.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2 AND olay_anahtari IS DISTINCT FROM $3 AND zaman > $4::timestamptz - make_interval(mins => $5)`, [k, b.baslik, b.olay, simdi, kr.tekrar])).rowCount) continue;
    if (pencereler.length) plan = sessizPlan(plan, pencereler, await bildirimRolu(db, b, k));
    const ekle = async (kanal: string, hedef: string, konu: string, m: string) => {
      // YG-521: mesai dışında ertelenen iletiler sonraki iş günü 09:00'da kişi ve kanal başına tek toplu iletide gider (Kritik, acil ve toplantı hatırlatması ertelenmez).
      const ertelendi = !kritik && plan.getTime() > simdi.getTime() + 60_000;
      // DNT-176: gönderilmekte olan (kilitli) ya da gönderilmiş satıra eklenmez; satır bulunamazsa yeni ileti ayrı kayıtla kuyruğa girer.
      if ((kr?.birlestir || ertelendi) && (await db.query(`UPDATE gonderim SET metin = metin || E'\n' || $4, konu = CASE WHEN konu LIKE '%(toplu)' THEN konu ELSE konu || ' (toplu)' END WHERE kimlik = (SELECT kimlik FROM gonderim WHERE kullanici_ref = $1 AND kanal = $2 AND hedef = $3 AND durum = 'Bekliyor' AND oncelik <> 'Kritik' AND ($5::timestamptz IS NULL OR plan_zamani = $5) ORDER BY plan_zamani LIMIT 1 FOR UPDATE SKIP LOCKED) AND durum = 'Bekliyor'`, [k, kanal, hedef, m, kr?.birlestir ? null : plan])).rowCount) return;
      await kuyruk(db, b.olay, k, kanal, hedef, konu, m, b.oncelik, plan);
    };
    // YG-519: dış kullanıcı seçtiği kanaldan alır. BLD-K1 (CEO 22.12.2026, A): WhatsApp hattı bağlanana kadar e-posta yedek kanaldır; e-postası yoksa SMS.
    const dis = h.kullanici_grubu !== 'LGM İç Rolü';
    const ana = dis ? h.bildirim_kanali : 'E-posta';
    if (b.eposta && ana === 'E-posta' && h.e_posta) await ekle('E-posta', h.e_posta, b.baslik, metin);
    if (((b.eposta && ana === 'SMS') || b.sms) && h.cep_telefonu) await ekle('SMS', h.cep_telefonu, b.baslik, metin);
    if (b.eposta && ana === 'WhatsApp') {
      if (h.cep_telefonu && whatsappHatti()) await ekle('WhatsApp', h.cep_telefonu, b.baslik, whatsappMetni(b.baslik));
      else if (h.e_posta) await ekle('E-posta', h.e_posta, b.baslik, metin);
      else if (h.cep_telefonu && !b.sms) await ekle('SMS', h.cep_telefonu, b.baslik, metin);
    }
  }
}

/** DNT-Ö9: bildirimin kişi için hangi rol adına olduğu. Açık rol kişinin aktif rolüyse o; yoksa isRef kartının rollerinden (sahip, üst rol, onay zinciri)
 *  kişinin taşıdığı tek rol. Birden çok ya da hiç eşleşme yoksa bildirim role bağlı sayılmaz (null). */
async function bildirimRolu(db: Db, b: Bildirimi, kullanici: string): Promise<string | null> {
  if (!b.rol && !b.isRef) return null;
  const roller = new Set((await db.query(`SELECT a.rol_ref FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows.map((r) => r.rol_ref as string));
  if (b.rol) return roller.has(b.rol) ? b.rol : null;
  const k = (await db.query(`SELECT sahip_rol_ref, ust_rol_ref, zincir FROM is_karti WHERE kimlik::text = $1`, [b.isRef])).rows[0];
  if (!k) return null;
  const es = [...new Set([k.sahip_rol_ref, k.ust_rol_ref, ...(k.zincir ?? [])].filter((x): x is string => !!x && roller.has(x)))];
  return es.length === 1 ? es[0]! : null;
}

/**
 * EKSD-1 (CEO 22.12.2026): işi biten bildirim kendiliğinden "Tamamlandı" olur ve okunmamış sayısından düşer. İş kartı kapandıysa (Tamamlandı, İptal, Onaylandı, Reddedildi)
 * veya onay bağlantısı bildirimindeki onay talebi artık beklemiyorsa (onaylandı, reddedildi, süresi doldu) bildirim tamamlanmış sayılır. Bildirim kaydı değişmez;
 * liste ve sayaç bu kuralla hesaplanır. n: bildirim tablosunun takma adı.
 */
export const BILDIRIM_TAMAMLANDI = (n = 'n') => `(EXISTS (SELECT 1 FROM is_karti ik WHERE ik.kimlik = ${n}.is_ref AND ik.durum NOT IN ('Bekliyor', 'İade Edildi'))
  OR (${n}.olay_anahtari ~ '^onay-bag:[0-9a-f-]{36}$' AND EXISTS (SELECT 1 FROM onay_talebi ot WHERE ot.kimlik = substr(${n}.olay_anahtari, 10)::uuid AND (ot.durum <> 'Bekliyor' OR ot.son_gecerlilik <= now()))))`;

/**
 * K35 (CEO kararı, 02.01.2027): sayaç yalnız okunmamış ve işlem gerektiren bildirimleri sayar. İşlem gerektiren: bağlı iş kartı kişide bekliyor ya da iade edildi,
 * onay bağlantısındaki onay bekliyor, yeni iş emri yanıt bekliyor, keşif paketi iade edildi, fatura düzenleme bildiriminde firma faturası girilmedi, eksper teklif onayı bekliyor,
 * teslime hazır dosyada teslim yapılmadı. Diğerleri bilgi bildirimidir: listede görülünce okunmuş sayılır ve Geçmiş altında kalır. n: bildirim tablosunun takma adı.
 */
export const BILDIRIM_ISLEM_BEKLER = (n = 'n') => `(EXISTS (SELECT 1 FROM is_karti ik WHERE ik.kimlik = ${n}.is_ref AND ik.durum IN ('Bekliyor', 'İade Edildi') AND NOT coalesce(ik.bugun_disi, false) /* U2-040 (K37): Bugün'e düşmeyen kart sayılmaz */)
  OR (${n}.olay_anahtari ~ '^onay-bag:[0-9a-f-]{36}$' AND EXISTS (SELECT 1 FROM onay_talebi ot WHERE ot.kimlik = substr(${n}.olay_anahtari, 10)::uuid AND ot.durum = 'Bekliyor' AND ot.son_gecerlilik > now()))
  OR (${n}.olay_anahtari LIKE 'is-emri:%' AND EXISTS (SELECT 1 FROM is_emri e WHERE e.kimlik::text = split_part(${n}.olay_anahtari, ':', 2) AND e.statu = 'Kabul Bekliyor'))
  OR (${n}.olay_anahtari LIKE 'kesif-paketi-iade:%' AND EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.kimlik::text = split_part(${n}.olay_anahtari, ':', 2) AND p.durum = 'İade Edildi'))
  OR (${n}.olay_anahtari LIKE 'bld80:%' AND EXISTS (SELECT 1 FROM hakedis h WHERE h.is_emri_ref::text = split_part(${n}.olay_anahtari, ':', 3) AND h.statu <> 'Reddedildi' AND h.firma_fatura_no IS NULL))
  OR (${n}.olay_anahtari LIKE 'teklif-eksper:%' AND NOT EXISTS (SELECT 1 FROM sigorta_onayi so WHERE so.teklif_ref::text = split_part(${n}.olay_anahtari, ':', 2)))
  OR (${n}.olay_anahtari LIKE 'teslime-hazir:%' AND EXISTS (SELECT 1 FROM dosya dd WHERE dd.kimlik::text = split_part(${n}.olay_anahtari, ':', 2) AND dd.teslim_tarihi IS NULL)))`;

/** YG-1143: bildirim tablosu yalnız bu modülden yazılır; okuma, gizleme ve saklama süresi sonunda silme buradandır. */
export async function bildirimGizle(db: Db, kimlik: string, kullanici: string): Promise<boolean> {
  return Boolean((await db.query(`UPDATE bildirim SET gizlenme_zamani = now(), okunma_zamani = coalesce(okunma_zamani, now()) WHERE kimlik::text = $1 AND kullanici_ref = $2 AND gizlenme_zamani IS NULL`, [kimlik, kullanici])).rowCount);
}
export async function tumBildirimOkundu(db: Db, kullanici: string): Promise<void> {
  await db.query(`UPDATE bildirim SET okunma_zamani = now() WHERE kullanici_ref = $1 AND okunma_zamani IS NULL`, [kullanici]);
  await gonderimOkundu(db, kullanici); // YG-513
}
export async function eskiBildirimSil(db: Db, sinir: Date): Promise<number> {
  return (await db.query(`DELETE FROM bildirim WHERE zaman < $1`, [sinir])).rowCount ?? 0;
}

/** YG-513: sistem içi bildirim okununca aynı olaya ait gönderilmiş dış iletiler (alternatif kanal dahil) Okundu olarak işlenir. */
export async function gonderimOkundu(db: Db, kullanici: string): Promise<void> {
  await db.query(`UPDATE gonderim g SET durum = 'Okundu' FROM bildirim b WHERE b.kullanici_ref = $1 AND b.okunma_zamani IS NOT NULL AND b.olay_anahtari IS NOT NULL AND g.kullanici_ref = $1
    AND g.olay_anahtari IN (b.olay_anahtari, b.olay_anahtari || ':alternatif') AND g.durum IN ('Gönderildi', 'Teslim Edildi')`, [kullanici]);
}

/** MSJ-3: otomatik WhatsApp iletisinde doğrulama kodu ve fiyat yer almaz; tutar ve kod biçimli sayı ayıklanır. Serbest yazışma bu süzgeçten geçmez. */
export function whatsappMetni(m: string): string {
  return m.replace(/\d[\d.]*(,\d+)?\s*(EUR|TL|€|₺)/gi, '').replace(/(EUR|TL|€|₺)\s*\d[\d.,]*/gi, '').replace(/(?<![\w-])\d{6}(?![\w-])/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([:·,.])/g, '$1').trim();
}

/** YG-1446: SMS en çok 300 karakterdir; aşan metinde ilk cümle ve bağlantı gider, tam metin e-postada kalır. */
export function smsMetni(m: string, sinir = 300): string {
  if (m.length <= sinir) return m;
  const bag = m.match(/https?:\/\/\S+/)?.[0] ?? '';
  const ilk = (m.replace(bag, '').trim().split(/(?<=[.!?])\s/)[0] ?? '').trim();
  const yer = sinir - (bag ? bag.length + 1 : 0);
  return [ilk.length > yer ? `${ilk.slice(0, yer - 1).trimEnd()}…` : ilk, bag].filter(Boolean).join(' ');
}

/**
 * BLD-K4 (CEO 22.12.2026, A; YG-1477, K-208): vefat işaretli dosyada yalnız vefat eden yat sahibinin kendi adreslerine (Yat Sahibi tarafının e-postası
 * ve telefonu, yat sahibinin kullanıcı hesabı) otomatik ileti gitmez. Kaptan, kayıtlı temsilci (DNT-Ö12), sigorta, firma ve diğer taraflara ileti sürer.
 * Denetim gönderim yolunda tek yerdedir (kuyruğa alırken ve gönderim anında); dosya, kaydın dosya bağından ya da olay anahtarı ve metindeki dosya numarasından bulunur.
 */
export const VEFAT_ENGELI = 'Vefat işareti: vefat eden yat sahibine otomatik ileti gitmez';
export async function vefatSahibiHedefi(db: Db, g: { dosya?: string | null; olay: string; konu?: string; metin?: string; kanal: string; hedef: string; kullanici?: string | null }): Promise<boolean> {
  return Boolean((await db.query(`WITH x AS (SELECT coalesce($1::uuid, gonderim_dosyasi($2), (SELECT d.kimlik FROM dosya d WHERE d.dosya_no = substring($3 FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}'))) d)
    SELECT 1 FROM x WHERE EXISTS (SELECT 1 FROM dosya vd JOIN dosya_tarafi vt ON vt.dosya_ref = vd.kimlik AND vt.taraf_rolu = 'Yat Sahibi' LEFT JOIN kullanici_hesabi vh ON vh.kimlik = vt.kullanici_ref
    WHERE vd.kimlik = x.d AND vd.vefat_isareti AND NOT ($4::text = 'E-posta' AND lower($5::text COLLATE "C") = lower(coalesce(vd.vefat_temsilci_eposta, '') COLLATE "C"))
      AND (($4::text = 'E-posta' AND lower($5::text COLLATE "C") IN (lower(vt.eposta COLLATE "C"), lower(vh.e_posta COLLATE "C")))
        OR ($4::text <> 'E-posta' AND right(regexp_replace($5::text, '\\D', '', 'g'), 10) IN (right(regexp_replace(vt.telefon, '\\D', '', 'g'), 10), right(regexp_replace(vh.cep_telefonu, '\\D', '', 'g'), 10)))
        OR ($6::text IS NOT NULL AND vt.kullanici_ref = $6::text)))`, [g.dosya ?? null, g.olay, `${g.konu ?? ''} ${g.metin ?? ''}`, g.kanal, g.hedef, g.kullanici ?? null])).rowCount);
}

/** DNT-194: ek listesi ve dosya bağı iletiyle aynı komutta yazılır; ileti eksiz kuyruğa girip gönderilemez, var olan (gönderilmiş) kaydın eki değişmez.
 *  BLD-K4: vefat eden yat sahibinin adresine ileti kuyruğa alınmaz (false döner). */
async function kuyruk(db: Db, olay: string, k: string | null, kanal: string, hedef: string, konu: string, metin: string, oncelik: string | undefined, plan: Date, ek?: { ekler?: string[] | null; dosya?: string | null }): Promise<boolean> {
  if (await vefatSahibiHedefi(db, { dosya: ek?.dosya, olay, konu, metin, kanal, hedef, kullanici: k })) return false;
  await db.query(
    `INSERT INTO gonderim (olay_anahtari, kullanici_ref, kanal, hedef, konu, metin, oncelik, plan_zamani, ek_surumler, dosya_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (olay_anahtari, kanal, hedef) DO NOTHING`,
    [olay, k, kanal, hedef, konu, metin, oncelik ?? 'Normal', plan, ek?.ekler ?? [], ek?.dosya ?? null]);
  return true;
}

/** YG-260, YG-1508, YG-489: WhatsApp kanalı iletisi dış kuyruğa girer (sağlayıcı bağlanana kadar deneme kutusu); aynı olay aynı numaraya iki kez gitmez. */
/** YG-1171: WhatsApp ile belge yalnız gizlilik kapısından (hassas görsel) ve hasar paylaşım kapısından (dosya tarafı, onaylı paylaşım talebi) geçerse kuyruğa girer. */
export async function whatsappBelgeKuyrugaAl(db: Db, g: { olay: string; telefon: string; dosya: string; konu: string; metin: string; ekler: string[] }, simdi = new Date()): Promise<string | null> {
  const h = await (await import('./gorsel_gizlilik.js')).hassasEkEngeli(db, g.ekler); if (h) { await bildirGizlilikDurdurma(db, g.olay, h, { telefon: g.telefon }); return h; }
  const p = await (await import('./yetki_ek.js')).hasarPaylasimEngeliTelefon(db, g.dosya, g.telefon); if (p) { await bildirGizlilikDurdurma(db, g.olay, p, { telefon: g.telefon }); return p; }
  await kuyruk(db, g.olay, null, 'WhatsApp', g.telefon, g.konu, g.metin, 'Normal', simdi, { ekler: g.ekler, dosya: g.dosya }); // DNT-194
  return null;
}

/** YG-513: Meta durum raporu; teslim edildi ve okundu zamanları yazılır, başarısız teslim kanal doğrulama görevine dönüşür. */
/** NetGSM SMS teslim raporu: iş kimliği ve numarayla gönderim kaydına yazılır (status 1 iletildi, 2 iletilmedi). */
export async function smsRaporIsle(db: Db, satirlar: { jobid?: string; number?: string; status?: number; deliveredDate?: string; errorCode?: number }[]): Promise<number> {
  let n = 0;
  for (const s of satirlar) {
    if (!s.jobid) continue;
    const z = s.deliveredDate ? new Date(`${s.deliveredDate.replace(' ', 'T')}+03:00`) : new Date();
    if (s.status === 1) n += (await db.query(`UPDATE gonderim SET durum = 'Teslim Edildi', teslim_zamani = coalesce(teslim_zamani, $2) WHERE saglayici_kimligi = $1 AND kanal = 'SMS' AND durum = 'Gönderildi' AND right(regexp_replace(hedef, '\D', '', 'g'), 10) = right($3, 10)`, [s.jobid, isNaN(z.getTime()) ? new Date() : z, String(s.number ?? '')])).rowCount ?? 0;
    else if (s.status === 2) n += (await db.query(`UPDATE gonderim SET durum = 'Başarısız', teslim_hatasi = $2 WHERE saglayici_kimligi = $1 AND kanal = 'SMS' AND durum = 'Gönderildi' AND right(regexp_replace(hedef, '\D', '', 'g'), 10) = right($3, 10)`, [s.jobid, `NetGSM hata ${s.errorCode ?? ''}`.trim(), String(s.number ?? '')])).rowCount ?? 0;
  }
  return n;
}

export async function whatsappDurumIsle(db: Db, durumlar: { kimlik: string; durum: string; zaman: Date; hata?: string | null }[]): Promise<number> {
  let n = 0;
  for (const d of durumlar) {
    // Gönderimin durum yaşam döngüsü: Gönderildi → Teslim Edildi → Okundu (İşlem Yapıldı geri gitmez).
    if (d.durum === 'delivered') n += (await db.query(`UPDATE gonderim SET durum = 'Teslim Edildi', teslim_zamani = coalesce(teslim_zamani, $2) WHERE saglayici_kimligi = $1 AND durum = 'Gönderildi'`, [d.kimlik, d.zaman])).rowCount ?? 0;
    else if (d.durum === 'read') n += (await db.query(`UPDATE gonderim SET durum = 'Okundu', teslim_zamani = coalesce(teslim_zamani, $2), okunma_zamani = $2 WHERE saglayici_kimligi = $1 AND durum IN ('Gönderildi', 'Teslim Edildi')`, [d.kimlik, d.zaman])).rowCount ?? 0;
    else if (d.durum === 'failed') {
      const g = (await db.query(`UPDATE gonderim SET durum = 'Başarısız', teslim_hatasi = $2 WHERE saglayici_kimligi = $1 AND durum IN ('Gönderildi', 'Teslim Edildi') RETURNING kimlik, hedef, olay_anahtari, dosya_ref, oncelik`, [d.kimlik, (d.hata ?? 'Teslim edilemedi').slice(0, 300)])).rows[0];
      if (!g) continue; n++;
      await teslimHatasiDosyaEkibine(db, g, 'teslim raporu başarısız', 'wa-teslim-basarisiz');
    }
  }
  return n;
}

export async function whatsappKuyrugaAl(db: Db, g: { olay: string; telefon: string; konu: string; metin: string; oncelik?: string }, simdi = new Date()): Promise<void> {
  await kuyruk(db, g.olay, null, 'WhatsApp', g.telefon, g.konu, g.metin, g.oncelik, simdi);
}

/** Portal hesabı olmayan alıcı (yat sahibi, kaptan, sigorta): kayıttaki iletişim bilgisine kuyruktan gider. Aynı olay aynı adrese iki kez gitmez. */
/** YG-1444: kurumsal WhatsApp hattı tanımlı mı (Meta)? Tanımlı değilse telefon kanalı SMS'tir. */
export const whatsappHatti = () => Boolean(process.env.WHATSAPP_TELEFON_KIMLIGI && process.env.WHATSAPP_ERISIM_JETONU);
/**
 * WA-PZR-1 (CEO 23.12.2026): WhatsApp pazarlama iletisi hiç gönderilmez (BLD-K2'deki "onaylı MARKETING şablonu tanımlanana kadar" kapanışı kalıcıdır).
 * WhatsApp kanalı yalnız işlem (UTILITY) iletileri içindir; pazarlama e-posta ve SMS ile, yalnız mesai içinde (BLD-K2) çıkar.
 */
export const WHATSAPP_PAZARLAMA_YOK = 'Engellendi: pazarlama iletisi WhatsApp kanalından gönderilmez (WA-PZR-1)';
/**
 * elle: BLD-K3 (CEO 22.12.2026, karma): kullanıcının elle başlattığı gönderim (yazılı ihtar, onay bağlantısı, pazarlama, Operasyon Sonuç Bilgilendirmesi, görüşme özeti).
 * Kapı durdurursa çağıran işlemi geri alır ve kullanıcıya nedeni gösterir (409). elle verilmezse gönderim sistemin kendiliğinden ürettiği bildirimdir:
 * akış sürer, dosyanın Dosya Sorumlusuna (yoksa Operasyon Müdürüne) ileti başına bir kez "İleti Gönderilemedi" görevi açılır.
 */
export type DisIleti = { olay: string; telefon?: string | null; eposta?: string | null; konu: string; metin: string; epostaEki?: string; oncelik?: string; acil?: boolean; sigortaTeyitli?: boolean; ekler?: string[]; whatsappKod?: string; smsDe?: boolean; elle?: boolean };
/** Dış ileti kuyruğa alındıysa true; gizlilik kapısı veya vefat engeli durdurduysa false (neden için disGonderSonuc). */
export async function disGonder(db: Db, g: DisIleti, simdi = new Date()): Promise<boolean> {
  return (await disGonderSonuc(db, g, simdi)).gonderildi;
}
export async function disGonderSonuc(db: Db, g: DisIleti, simdi = new Date()): Promise<{ gonderildi: boolean; neden?: string; vefat?: boolean }> {
  if ((await import('./egitim.js')).egitimOrtami()) return { gonderildi: true }; // YG-1398: eğitim ortamında dış ileti teknik olarak üretilmez
  if (await sigortaAdresiMi(db, g.eposta, g.sigortaTeyitli)) throw new Error(SIGORTA_TEYIT);
  const kapi = await disKapilari(db, { ...g, ekler: g.eposta ? g.ekler : undefined }); // ek yalnız e-postayla gider
  if (kapi) { await bildirGizlilikDurdurma(db, g.olay, kapi, g); if (!g.elle) await sistemIletisiDurduGorevi(db, g, kapi); return { gonderildi: false, neden: kapi }; }
  const plan = g.oncelik === 'Kritik' || g.acil ? simdi : await sonrakiIsMesaisi(db, simdi); // YG-521
  // YG-1444: yat tarafı ve tesise WhatsApp + e-posta; WhatsApp hattı tanımlıysa SMS yerine WhatsApp, "Teslime hazır" ve e-postası olmayanda ayrıca SMS.
  const wa = Boolean(g.telefon && g.whatsappKod && whatsappHatti());
  const sonuc: boolean[] = [];
  if (wa) sonuc.push(await kuyruk(db, g.olay, null, 'WhatsApp', g.telefon!, g.whatsappKod!, g.metin, g.oncelik, plan));
  if (g.telefon && (!wa || g.smsDe || !g.eposta)) sonuc.push(await kuyruk(db, g.olay, null, 'SMS', g.telefon, g.konu, g.metin, g.oncelik, plan));
  if (g.eposta) sonuc.push(await kuyruk(db, g.olay, null, 'E-posta', g.eposta, g.konu, g.metin + (g.epostaEki ?? ''), g.oncelik, plan, { ekler: g.ekler })); // YG-692: matbu kapanış yalnız e-postada; DNT-194: ek aynı komutta
  if (sonuc.length && !sonuc.some(Boolean)) { // BLD-K4: tüm hedefler vefat eden yat sahibinin adresi
    await izYaz(db, { eylem: 'Dış İleti Durduruldu', nesneTuru: 'Gönderim', nesneKimligi: g.olay.slice(0, 200), yeni: { olay: g.olay, eposta: g.eposta ?? null, telefon: g.telefon ?? null }, gerekce: VEFAT_ENGELI, sonuc: 'Başarısız' });
    return { gonderildi: false, neden: VEFAT_ENGELI, vefat: true };
  }
  return { gonderildi: Boolean(g.telefon || g.eposta) };
}

/** BLD-K3: sistemin ürettiği dış ileti kapıda durunca dosya sorumlusuna görev (ileti başına bir kez). */
async function sistemIletisiDurduGorevi(db: Db, g: DisIleti, neden: string): Promise<void> {
  if (!(await birKez(db, 'ileti_durdu_gorevi', g.olay.slice(0, 300)))) return;
  const d = (await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = coalesce(gonderim_dosyasi($1), (SELECT x.kimlik FROM dosya x WHERE x.dosya_no = substring($2 FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}')))`, [g.olay, `${g.konu} ${g.metin}`])).rows[0];
  const rol = d?.dosya_sorumlusu_ref ? undefined : (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0]?.kimlik as string | undefined;
  if (!d?.dosya_sorumlusu_ref && !rol) return;
  const { kartAc } = await import('./is_motoru.js');
  await kartAc(db, { tur: 'Dış İleti Gönderilemedi', kategori: 'gorev', baslik: `${d ? `${d.dosya_no} · ` : ''}İleti Gönderilemedi: ${g.konu}`.slice(0, 200),
    ozet: `${neden} Bilgiyi alıcıya uygun yoldan (telefon veya onaylı paylaşım) iletiniz ya da metni düzeltip yeniden gönderiniz.`.slice(0, 1000), oncelik: 'Yüksek',
    sahipKullanici: d?.dosya_sorumlusu_ref ?? undefined, sahipRol: rol, nesneTuru: d ? 'Dosya' : 'Gönderim', nesneKimligi: d?.kimlik ?? g.olay.slice(0, 200) });
}

const SIGORTA_TEYIT = 'Sigorta şirketine gönderim ikili teyit gerektirir.';
/** K-241: sigorta adresine ileti yalnız ikili teyitten geçer; unutulan bir modül burada durur. */
export async function sigortaAdresiMi(db: Db, eposta: string | null | undefined, teyitli?: boolean): Promise<boolean> {
  return Boolean(eposta && !teyitli && (await db.query(`SELECT 1 FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE lower(t.eposta COLLATE "C") = lower($1::text COLLATE "C") LIMIT 1`, [eposta])).rowCount);
}

/**
 * Dış iletinin gizlilik ve paylaşım kapıları (disGonder ve başarısız iletinin yeni hedefe yeniden çalıştırılması, DNT-189). Durduran neden ya da null.
 * YG-1165 hassas görsel; YG-1167, YG-1623 metin gizliliği; YG-1171 dosya belgesi eki dosya tarafı olmayan alıcıya yalnız onaylı hasar paylaşım talebiyle gider.
 */
export async function disKapilari(db: Db, g: { olay: string; telefon?: string | null; eposta?: string | null; konu: string; metin: string; sigortaTeyitli?: boolean; ekler?: string[] | null }): Promise<string | null> {
  if (g.ekler?.length) { const h = await (await import('./gorsel_gizlilik.js')).hassasEkEngeli(db, g.ekler); if (h) return h; }
  const { disMetinEngeli, hasarPaylasimEngeli, hasarPaylasimEngeliTelefon } = await import('./yetki_ek.js');
  const gizlilik = await disMetinEngeli(db, g); if (gizlilik) return gizlilik;
  if (g.ekler?.length && !g.sigortaTeyitli) {
    for (const r of (await db.query(`SELECT DISTINCT e.bag_kimligi FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE s.kimlik = ANY($1::uuid[]) AND e.bag_turu = 'Dosya'`, [g.ekler])).rows) {
      const h = g.eposta ? await hasarPaylasimEngeli(db, 'Dosya', r.bag_kimligi, g.eposta, { olay: g.olay, ekler: g.ekler }) // DNT12-K1
        : g.telefon ? await hasarPaylasimEngeliTelefon(db, r.bag_kimligi, g.telefon) : null;
      if (h) return h;
    }
  }
  return null;
}

/** Kaçak ileti gitmez; Hukuk ve Uyum görür. DNT-187: her durdurma denetim izine de yazılır (olay, neden, kanal; hedef maskeli). */
async function bildirGizlilikDurdurma(db: Db, olay: string, neden: string, h: { telefon?: string | null; eposta?: string | null } = {}) {
  await izYaz(db, { eylem: 'Dış İleti Durduruldu', nesneTuru: 'Gönderim', nesneKimligi: olay.slice(0, 200), kanal: h.eposta ? 'E-posta' : h.telefon ? 'SMS' : undefined, yeni: { olay, eposta: h.eposta ?? null, telefon: h.telefon ?? null }, gerekce: neden, sonuc: 'Başarısız' });
  const r = await rolAlicilari(db, ['Hukuk, Risk ve Uyum Direktörü']); // DNT-19c: rolün yürürlükteki tam vekili de alır
  if (r.length) await bildir(db, { olay: `gizlilik:${olay}`, kullanicilar: r, baslik: '⚠ Dış İleti Durduruldu', ozet: neden, oncelik: 'Yüksek' });
}

/** YG-523: aynı dönem iki kez işlenmez. */
/** ALT-5, YG-1952: tek sağlayıcı kesilince ilgili BT rollerine saatte bir Kritik bildirim. */
export async function smsKesintisiBildir(db: Db): Promise<void> {
  const saat = new Date().toISOString().slice(0, 13);
  if (!(await birKez(db, 'sms_kesinti', saat))) return;
  await bildir(db, { olay: `sms-kesinti:${saat}`, kullanicilar: await rolAlicilari(db, ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü']), baslik: '⚠ SMS Gönderilemiyor', ozet: 'SMS sağlayıcısı hata veriyor; kodlar e-postayla gönderiliyor.', oncelik: 'Kritik', eposta: true });
}

/** V-258: giriş kodu SMS'le gider; SMS hata verirse kayıtlı e-postaya gider. İkisi de yoksa null. */
/** KOD-2 (CEO 02.01.2027): SMS kısa metinle gider; SMS gitmezse e-posta nazik gövdeyle (kod_eposta.ts) ve konuyla gider. epostaIcerik verilmezse SMS metni kullanılır. */
export async function girisKoduGonder(b: Pick<Baglam, 'db' | 'sms' | 'eposta'>, telefon: string, eposta: string | null | undefined, metin: string, epostaIcerik?: { konu: string; metin: string }): Promise<'SMS' | 'E-posta' | null> {
  try { await b.sms.gonder(telefon, metin, 'Doğrulama Kodu'); return 'SMS'; } catch {
    await smsKesintisiBildir(b.db);
    if (!eposta) return null;
    await b.eposta.gonder(eposta, epostaIcerik?.metin ?? metin, undefined, epostaIcerik?.konu); return 'E-posta';
  }
}

export async function birKez(db: Db, ad: string, anahtar: string): Promise<boolean> {
  return Boolean((await db.query(`INSERT INTO zamanlanmis_is (ad, anahtar) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING ad`, [ad, anahtar])).rowCount);
}

/**
 * Kuyruğu işler. YG-513: başarısız gönderim yeniden denenir; denemeler bitince alternatif kanal açılır, o da yoksa kişiye sistem içi görünür kalır.
 * WhatsApp ve dış servisler bağlanana kadar deneme kutusu çalışır; test ortamı gerçek kişiye gönderemez (YG-524).
 */
export async function kuyrukIsle(b: Baglam, simdi = new Date(), limit = 50): Promise<number> {
  const c = await b.db.connect(); let n = 0; const islenen: string[] = [];
  try {
    // DNT-182: her ileti kendi kısa işleminde gönderilir ve "Gönderildi" işareti ile gönderim izi hemen kalıcı olur; kesintide en çok o anki ileti tekrarlanır.
    // Satır FOR UPDATE SKIP LOCKED ile alınır (iki işçi aynı iletiyi almaz). Tur başladıktan sonra kuyruğa giren iletiler (alternatif kanal, görev e-postası) sonraki turda işlenir.
    // DNT-190: tur başı mikro saniye duyarlığıyla metin olarak tutulur; JS Date milisaniyeye kırptığından turdan hemen önce (aynı milisaniyede) kuyruğa giren ileti turdan düşüyordu.
    const bas = (await c.query(`SELECT clock_timestamp()::text t`)).rows[0].t as string;
    while (islenen.length < limit) {
      await c.query('BEGIN');
      // DNT-184: Kritik ileti, mesai başı (09:00) yığınının önünde gider.
      const g = (await c.query(`SELECT * FROM gonderim WHERE durum = 'Bekliyor' AND plan_zamani <= $1 AND olusturma_zamani <= $2::timestamptz AND NOT (kimlik = ANY($3::uuid[]))
        ORDER BY (oncelik <> 'Kritik'), plan_zamani LIMIT 1 FOR UPDATE SKIP LOCKED`, [simdi, bas, islenen])).rows[0];
      if (!g) { await c.query('COMMIT'); break; }
      islenen.push(g.kimlik);
      if (await gonderimIsle(b, c, g, simdi)) n++;
      await c.query('COMMIT');
    }
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  return n;
}

/** DNT-174: görev, eskalasyon ve kesinti iletileri; bunların teslim hatası yeni görev açmaz (hata çığı olmaz). */
const GOREV_ACMAZ = /^(kart-ac|kart-ara|kritik-teslim-hatasi|kanal-kesinti|sms-kesinti):/;
/** DNT-174, YG-1310: kalıcı hata yalnız alıcıya özgü hatadır (geçersiz veya bilinmeyen alıcı, engelli alıcı). Kimlik doğrulama gibi sağlayıcı hataları geçicidir. */
const KALICI_HATA = /geçersiz (alıcı|numara|telefon|adres|e-posta)|invalid (recipient|number|phone|address|mailbox)|unknown (user|number|recipient)|user unknown|no such user|mailbox unavailable|blacklist|kara liste|engellen/i;
export const kaliciHata = (e: unknown) => (e as { kalici?: boolean }).kalici === true || KALICI_HATA.test((e as Error)?.message ?? '');
const hedefAnahtari = (kanal: string, hedef: string) => (kanal === 'E-posta' ? hedef.trim().toLowerCase() : hedef.replace(/\D/g, '').slice(-10));

/** DNT-174: sağlayıcı geneli kesintide kanal başına saatte tek "Kanal Kesintisi" bildirimi (SMS kesintisindeki gibi); düşen kanaldan değil diğerinden gider. */
export async function kanalKesintisiBildir(db: Db, kanal: string, simdi = new Date()): Promise<boolean> {
  const saat = simdi.toISOString().slice(0, 13);
  if (!(await birKez(db, 'kanal_kesinti', `${kanal}:${saat}`))) return false;
  const al = await rolAlicilari(db, ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü']); // DNT-19c
  await bildir(db, { olay: `kanal-kesinti:${kanal}:${saat}`, kullanicilar: al, baslik: `⚠ Kanal Kesintisi: ${kanal}`, ozet: `${kanal} sağlayıcısı veya bağlantısı hata veriyor; Kritik iletiler ulaştırılamıyor. Sağlayıcı durumunu denetleyiniz; başarısız iletiler Başarısız Gönderimler listesindedir.`, oncelik: 'Kritik', eposta: kanal !== 'E-posta', sms: kanal === 'E-posta' }, simdi);
  return true;
}

/** YG-513, DNT-190: hesabı olmayan alıcıya giden ileti düşünce dosyanın Dosya Sorumlusuna (yoksa Operasyon Müdürüne) kanal doğrulama bildirimi. */
async function teslimHatasiDosyaEkibine(db: Db, g: { kimlik: string; hedef: string; olay_anahtari: string; dosya_ref?: string | null; oncelik?: string }, neden: string, onek = 'teslim-basarisiz'): Promise<void> {
  if (!g.dosya_ref && onek === 'teslim-basarisiz') return;
  const ds = g.dosya_ref ? (await db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [g.dosya_ref])).rows[0]?.dosya_sorumlusu_ref : null;
  const al = ds ? [ds] : await rolAlicilari(db, ['Operasyon Müdürü']); // DNT-19c: vekil de alır
  if (al.length) await bildir(db, { olay: `${onek}:${g.kimlik}`, kullanicilar: al, baslik: onek === 'wa-teslim-basarisiz' ? '⚠ WhatsApp İletisi Teslim Edilemedi' : onek === 'ek-durduruldu' ? '⚠ Ekli Dış İleti Durduruldu' : '⚠ Dış İleti Ulaştırılamadı', ozet: `${g.hedef} · ${g.olay_anahtari} · ${neden}; kanalı doğrulayınız veya alternatif kanaldan bildiriniz`, oncelik: g.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek' });
}

/** Pazarlama iletisinin olay anahtarı pazarlama:<ileti>:<kişi>:<kanal>; kişi kimliği döner. */
export function pazarlamaKisisi(olay: string): string | null {
  const p = olay.replace(/:alternatif$/, '').split(':'); return p[0] === 'pazarlama' && p.length >= 4 ? p.slice(2, -1).join(':') : null;
}

/** YG-1446, DNT-177: SMS en çok 300 karakterle gider; NetGSM iş kimliği teslim raporu için kayda yazılır. Her SMS yolu bunu kullanır. */
async function smsIle(b: Baglam, c: PoolClient, g: Record<string, any>): Promise<void> {
  const isk = await b.sms.gonder(g.hedef, smsMetni(g.metin));
  if (typeof isk === 'string' && isk) await c.query(`UPDATE gonderim SET saglayici_kimligi = $2 WHERE kimlik = $1`, [g.kimlik, isk]);
}

/**
 * Gönderim anı denetimi; iletiyi durduran neden ya da null.
 * DNT-177 (YG-559): pazarlama iletisi yalnız onay verilen kanaldan çıkar, başka kanala geçmez. WA-PZR-1: WhatsApp kanalındaki pazarlama iletisi her durumda durdurulur.
 * DNT-179 (YG-484, YG-559): ticari ileti onayı (kanal başına; ret bağlantısı, profil veya İYS ile geri alma dahil) ve hesap durumu gönderim anında yeniden okunur.
 */
async function gonderimAniEngeli(c: PoolClient, g: Record<string, any>): Promise<string | null> {
  // DNT-193: ek, gönderimden hemen önce yeniden denetlenir (bekleme sırasında imha, iptal, karantina, yerine geçme, hassas işaret ya da kritik depo); düşen ek sessizce çıkarılmaz, ileti durur.
  if (g.ek_surumler?.length) {
    const r = (await c.query(`SELECT e.ad, e.imha_zamani IS NOT NULL imha, s.durum, s.depo_anahtari LIKE 'kritik/%' kritik FROM unnest($1::uuid[]) x(k) LEFT JOIN belge_surum s ON s.kimlik = x.k LEFT JOIN belge e ON e.kimlik = s.belge_ref
      WHERE s.kimlik IS NULL OR e.imha_zamani IS NOT NULL OR s.durum IN ('İptal', 'Karantina', 'Yerine Geçti') OR s.depo_anahtari LIKE 'kritik/%' LIMIT 1`, [g.ek_surumler])).rows[0];
    if (r) return `Ek gönderilemez (${r.ad ?? 'belge bulunamadı'}: ${r.imha ? 'imha edildi' : r.kritik ? 'kritik sınıf' : r.durum ?? 'kayıt yok'})`;
    const h = await (await import('./gorsel_gizlilik.js')).hassasEkEngeli(c, g.ek_surumler); if (h) return `Ek gönderilemez: ${h}`;
  }
  // BLD-K4: kuyruktaki ileti gönderim anında da vefat engeline bakar (işaret kuyruğa alındıktan sonra girilmiş olabilir).
  if (await vefatSahibiHedefi(c, { dosya: g.dosya_ref, olay: g.olay_anahtari, konu: g.konu, metin: g.metin, kanal: g.kanal, hedef: g.hedef, kullanici: g.kullanici_ref })) return VEFAT_ENGELI;
  const kisi = pazarlamaKisisi(g.olay_anahtari);
  if (kisi && (await c.query(`SELECT 1 FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kullanici_ref = $1 AND t.taraf_rolu = 'Yat Sahibi' AND d.vefat_isareti LIMIT 1`, [kisi])).rowCount) return VEFAT_ENGELI;
  if (kisi) {
    const onayKanali = g.olay_anahtari.replace(/:alternatif$/, '').split(':').at(-1);
    if (g.kanal === 'WhatsApp') return WHATSAPP_PAZARLAMA_YOK; // WA-PZR-1: kuyrukta kalmış eski WhatsApp pazarlama satırı da çıkmaz
    if (onayKanali !== g.kanal) return 'Engellendi: bu kanalda ticari ileti onayı yok';
    const izin = (await c.query(`SELECT 1 FROM kullanici_hesabi h WHERE h.kimlik = $1 AND h.hesap_durumu = 'Aktif' AND EXISTS (SELECT 1 FROM acik_riza r WHERE r.ilgili_kisi_ref = h.kimlik
      AND r.riza_turu = 'Ticari elektronik ileti onayı' AND r.kanal = $2 AND r.durum = 'Verildi' AND NOT coalesce(r.gonderim_engeli, false) AND r.imha_zamani IS NULL)`, [kisi, g.kanal])).rowCount;
    if (!izin) return 'İzin geri alındı: ticari ileti onayı gönderim anında geçerli değil';
  }
  return null;
}

/** Gönderim anında durdurulan ileti kayıtla kapanır (Başarısız, neden) ve denetim izine yazılır; başka kanala geçmez. */
async function gonderimDurdur(c: PoolClient, g: Record<string, any>, neden: string): Promise<void> {
  await c.query(`UPDATE gonderim SET durum = 'Başarısız', son_hata = $2, kok_neden = 'Diğer' WHERE kimlik = $1`, [g.kimlik, neden.slice(0, 200)]);
  await izYaz(c, { eylem: 'Dış İleti Durduruldu', nesneTuru: 'Gönderim', nesneKimligi: g.kimlik, kanal: g.kanal, yeni: { olay: g.olay_anahtari, hedef: '***' }, gerekce: neden, sonuc: 'Başarısız' });
  if (neden.startsWith('Ek gönderilemez')) await teslimHatasiDosyaEkibine(c, g as { kimlik: string; hedef: string; olay_anahtari: string }, neden, 'ek-durduruldu'); // DNT-193: Dosya Sorumlusu bilgilenir
}

/** Tek iletinin gönderimi; çağıran işlem açıktır ve satır kilitlidir. Gönderildiyse true. */
async function gonderimIsle(b: Baglam, c: PoolClient, g0: Record<string, any>, simdi: Date): Promise<boolean> {
  // DNY-1: kayıt yalın kalır; iletinin konusu ve metni gönderim anında dosya numarası + yat adıyla çıkar.
  const [kn, mt] = await dosyaNoEtiketle(c, g0.konu, g0.metin); const g: Record<string, any> = { ...g0, konu: kn ?? g0.konu, metin: mt ?? g0.metin };
  const izYazC = (k: Parameters<typeof izYaz>[1]) => izYaz(c, k);
  const dk = await import('./dis_koruma.js');
  const waHazir = Boolean(b.whatsapp) && (dk.uretimOrtami() || dk.testAlicisiMi(g.hedef)); // YG-1330, YG-1459: Meta resmî API; üretim dışında yalnız test alıcısı
  const engel = await gonderimAniEngeli(c, g);
  if (engel) { await gonderimDurdur(c, g, engel); return false; }
  // BLD-K2 (CEO 22.12.2026, A): pazarlama iletisi her kanalda yalnız mesai içinde çıkar; mesai dışında kalan kayıt sonraki iş günü mesai başına kayar.
  if (pazarlamaKisisi(g.olay_anahtari)) { const p = await sonrakiIsMesaisi(c, simdi); if (p.getTime() > simdi.getTime()) { await c.query(`UPDATE gonderim SET plan_zamani = $2 WHERE kimlik = $1`, [g.kimlik, p]); return false; } }
  try {
    if (g.kanal === 'E-posta') {
      const ek = g.ek_surumler?.length ? (await c.query(`SELECT dosya_adi, depo_anahtari FROM belge_surum WHERE kimlik = ANY($1)`, [g.ek_surumler])).rows.map((r) => ({ ad: r.dosya_adi as string, yol: join((b.depo ?? new Depo()).kok, r.depo_anahtari as string) })) : undefined;
      await b.eposta.gonder(g.hedef, g.metin, ek, g.konu);
    }
    else if (g.kanal === 'SMS') { // YG-1446
      await smsIle(b, c, g);
      if (g.metin.length > 300 && g.kullanici_ref && !(await c.query(`SELECT 1 FROM gonderim WHERE olay_anahtari = $1 AND kanal = 'E-posta'`, [g.olay_anahtari])).rowCount) {
        const ep = (await c.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici_ref])).rows[0]?.e_posta as string | undefined;
        if (ep) await kuyruk(c, g.olay_anahtari, g.kullanici_ref, 'E-posta', ep, g.konu, g.metin, g.oncelik, simdi);
      }
    }
    else if (waHazir && b.whatsapp) {
      const ek = g.ek_surumler?.length ? (await c.query(`SELECT dosya_adi, depo_anahtari FROM belge_surum WHERE kimlik = ANY($1)`, [g.ek_surumler])).rows.map((r) => ({ ad: r.dosya_adi as string, yol: join((b.depo ?? new Depo()).kok, r.depo_anahtari as string) })) : undefined;
      // DNT-185: şablon dili alıcının tercih dilinden (hesap) ya da dosyanın yazışma dilinden; DNT-183: metin önceki denemede gittiyse yalnız ek gider.
      const dil = (await c.query(`SELECT coalesce((SELECT CASE WHEN tercih_dili = 'İngilizce' THEN 'en' ELSE 'tr' END FROM kullanici_hesabi WHERE kimlik = $1),
        (SELECT CASE WHEN yazisma_dili = 'İngilizce' THEN 'en' ELSE 'tr' END FROM dosya WHERE kimlik = $2)) dil`, [g.kullanici_ref ?? pazarlamaKisisi(g.olay_anahtari), g.dosya_ref])).rows[0]?.dil as 'tr' | 'en' | null;
      const kimlik = await b.whatsapp.gonder(c, { telefon: g.hedef, metin: g.metin, konu: g.konu, ekler: ek, dil: dil ?? undefined, metinKimligi: g.saglayici_kimligi });
      await c.query(`UPDATE gonderim SET saglayici_kimligi = $2 WHERE kimlik = $1`, [g.kimlik, kimlik]); // YG-513: teslim raporu bu kimliğe yazılır
    }
    else { // WhatsApp hattı bağlı değil (pazarlama buraya gelmez, DNT-177)
      // BLD-K1 (CEO 22.12.2026, A): hesabı olan alıcıya ileti e-postayla gider; e-postası yoksa SMS (300 karakter sınırı ve sağlayıcı kimliği, DNT-177).
      const ep = g.kullanici_ref ? (await c.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici_ref])).rows[0]?.e_posta as string | undefined : undefined;
      if (ep && (await c.query(`SELECT 1 FROM gonderim WHERE olay_anahtari = $1 AND kanal = 'E-posta' AND hedef = $2`, [g.olay_anahtari, ep])).rowCount) { await gonderimDurdur(c, g, 'WhatsApp hattı bağlı değil; aynı ileti e-postayla ayrıca gönderilmiştir'); return false; }
      if (ep) {
        await c.query(`UPDATE gonderim SET kanal = 'E-posta', hedef = $2 WHERE kimlik = $1`, [g.kimlik, ep]);
        Object.assign(g, { kanal: 'E-posta', hedef: ep });
        await b.eposta.gonder(ep, g.metin, undefined, g.konu);
      } else await smsIle(b, c, g);
    }
    await c.query(`UPDATE gonderim SET durum = 'Gönderildi', gonderim_zamani = $2, deneme = deneme + 1 WHERE kimlik = $1`, [g.kimlik, simdi]);
    await izYazC({ eylem: 'Entegrasyon Çağrısı', nesneTuru: 'Gönderim', nesneKimligi: g.kimlik, kanal: g.kanal, sonuc: 'Başarılı' }); // YG-1184; DNT-182: iz iletiyle aynı işlemde
    return true;
  } catch (e) {
    // DNT-183: WhatsApp metni gitti, belge iletisi düştü; metnin kimliği yazılır, yeniden denemede metin tekrar gönderilmez.
    const mk = (e as { metinKimligi?: string }).metinKimligi; if (mk) await c.query(`UPDATE gonderim SET saglayici_kimligi = $2 WHERE kimlik = $1`, [g.kimlik, mk]);
    // YG-1310: kalıcı hata (geçersiz numara veya adres, engelli alıcı) yeniden denenmez; geçici hata bekleme aralığıyla yeniden denenir.
    await izYazC({ eylem: 'Entegrasyon Çağrısı', nesneTuru: 'Gönderim', nesneKimligi: g.kimlik, kanal: g.kanal, sonuc: 'Başarısız', gerekce: (e as Error).message.slice(0, 200) }); // YG-1184
    const kalici = kaliciHata(e);
    const d = kalici ? AZAMI_DENEME : g.deneme + 1;
    if (d >= AZAMI_DENEME) {
      await c.query(`UPDATE gonderim SET durum = 'Başarısız', deneme = $2, son_hata = $3, kok_neden = $4 WHERE kimlik = $1`, [g.kimlik, g.deneme + 1, `${kalici ? 'Kalıcı hata: ' : ''}${(e as Error).message}`.slice(0, 200), kokNeden(kalici)]);
      // DNT-175: alternatif kanal bir kez açılır; alternatif de düşerse zincir durur ve kişiye "İletişim Bilginizi Kontrol Ediniz" bir kez yazılır.
      // DNT-177: pazarlama iletisi başka kanala geçmez (onay kanal başınadır).
      const kok = g.olay_anahtari.replace(/:alternatif$/, ''); const zincir = kok !== g.olay_anahtari;
      const h = g.kullanici_ref && !zincir && !pazarlamaKisisi(kok) ? (await c.query(`SELECT e_posta, cep_telefonu FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici_ref])).rows[0] : null;
      const alt = g.kanal === 'E-posta' ? (h?.cep_telefonu ? ['SMS', h.cep_telefonu] : null) : (h?.e_posta ? ['E-posta', h.e_posta] : null);
      if (alt) await kuyruk(c, g.olay_anahtari + ':alternatif', g.kullanici_ref, alt[0], alt[1], g.konu, g.metin, g.oncelik, simdi);
      else if (g.kullanici_ref) await c.query(`INSERT INTO bildirim (kullanici_ref, baslik, ozet, olay_anahtari) VALUES ($1,$2,$3,$4) ON CONFLICT (kullanici_ref, olay_anahtari) WHERE olay_anahtari IS NOT NULL DO NOTHING`, [g.kullanici_ref, 'İletişim Bilginizi Kontrol Ediniz', `"${g.konu}" bildirimi ulaştırılamadı.`, `iletisim-kontrol:${kok}`]);
      // DNT-190, YG-513: portal hesabı olmayan alıcıya (yat sahibi, kaptan, sigorta) giden ileti düşerse dosya ekibi WhatsApp teslim hatasındaki gibi haberdar olur.
      else await teslimHatasiDosyaEkibine(c, g as { kimlik: string; hedef: string; olay_anahtari: string }, `${g.kanal} iletisi gönderilemedi`);
      // YG-513: Kritik iletinin teslim edilememesi görünür kalır: Bilgi İşlem Uzmanına kanal doğrulama görevi ve eskalasyon.
      // DNT-174: görev ve eskalasyon iletilerinin kendi teslim hatası yeni görev açmaz; aynı alıcı ve kanal için saatte en çok bir görev açılır;
      // sağlayıcı veya bağlantı hatası (alıcıya özgü olmayan) tek "Kanal Kesintisi" bildirimiyle görünür olur.
      if (g.oncelik === 'Kritik' && !GOREV_ACMAZ.test(g.olay_anahtari)) {
        const saat = simdi.toISOString().slice(0, 13);
        if (!kalici) await kanalKesintisiBildir(c, g.kanal, simdi);
        else if (await birKez(c, 'kritik_teslim_gorevi', `${g.kanal}:${hedefAnahtari(g.kanal, g.hedef)}:${saat}`)) {
          const { kartAc } = await import('./is_motoru.js');
          const rol = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Bilgi İşlem Uzmanı'`)).rows[0]?.kimlik as string | undefined;
          const alici = g.kullanici_ref ? (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici_ref])).rows[0]?.ad_soyad : null;
          const ozet = `${g.kanal} · ${alici ?? g.hedef} · "${g.konu}" · ${alt ? `${alt[0]} kanalından yeniden gönderiliyor` : 'alternatif kanal yok'}. Alıcının iletişim bilgisini doğrulayınız; gerekirse telefonla ulaşınız.`;
          if (rol) await kartAc(c, { tur: 'Kritik Bildirim Teslim Hatası', kategori: 'gorev', baslik: `Kritik Bildirim Ulaştırılamadı · ${g.konu}`.slice(0, 200), ozet, oncelik: 'Kritik', sahipRol: rol, nesneTuru: 'Gönderim', nesneKimligi: g.kimlik, simdi });
          const bim = rol ? await rolSahipleri(c, rol) : [];
          await bildir(c, { olay: `kritik-teslim-hatasi:${g.kimlik}`, kullanicilar: bim, baslik: `Eskalasyon: Kritik Bildirim Ulaştırılamadı · ${g.konu}`.slice(0, 200), ozet, oncelik: 'Kritik' }, simdi);
        }
      }
    } else await c.query(`UPDATE gonderim SET deneme = $2, son_hata = $3, plan_zamani = $4 WHERE kimlik = $1`, [g.kimlik, d, (e as Error).message.slice(0, 200), new Date(simdi.getTime() + SONRAKI_DAKIKA[d - 1]! * 60_000)]);
  }
  return false;
}

/**
 * YG-527: süre dolunca onaylayana hatırlatma ve bir üst kademeye bilgi; sürenin iki katında üst kademeye SMS.
 * YG-1635 sayaçları bu tarihlere dayanır. Olağanüstü Olay Dönemi'nde süreler askıda olduğundan çalışmaz (YG-1629).
 */
export async function onayHatirlat(db: Pool, simdi = new Date()): Promise<number> {
  if ((await db.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL UNION ALL SELECT 1 FROM kesinti WHERE tur = 'Kesinti' AND durum = 'Açık' LIMIT 1`)).rowCount) return 0; // YG-1629; TZ-1: sistem kesintisinde süreler durur
  const { rows } = await db.query(
    `SELECT kimlik, baslik, ozet, oncelik, olusturma_zamani, son_zaman, zincir[kademe + 1] AS makam, kademe FROM is_karti WHERE durum = 'Bekliyor' AND kategori = 'onay' AND son_zaman IS NOT NULL AND son_zaman < $1`, [simdi]);
  let n = 0;
  for (const k of rows) {
    const sure = new Date(k.son_zaman).getTime() - new Date(k.olusturma_zamani).getTime();
    const sahipler = await rolSahipleri(db, k.makam);
    const ust = await rolSahipleri(db, await onayMakami(db, k.makam));
    if (await birKez(db, 'onay_suresi_doldu', `${k.kimlik}:${k.kademe}`)) {
      await bildir(db, { olay: `onay-sure:${k.kimlik}:${k.kademe}`, kullanicilar: sahipler, baslik: `Onay Süresi Doldu: ${k.baslik}`, ozet: k.ozet, isRef: k.kimlik, oncelik: k.oncelik, eposta: true }, simdi);
      await bildir(db, { olay: `onay-sure-ust:${k.kimlik}:${k.kademe}`, kullanicilar: ust, baslik: `Bekleyen Onay: ${k.baslik}`, ozet: k.ozet, isRef: k.kimlik, oncelik: k.oncelik, eposta: true }, simdi);
      n++;
    }
    if (sure > 0 && simdi.getTime() >= new Date(k.olusturma_zamani).getTime() + 2 * sure && await birKez(db, 'onay_suresi_iki_kat', `${k.kimlik}:${k.kademe}`)) {
      await bildir(db, { olay: `onay-iki-kat:${k.kimlik}:${k.kademe}`, kullanicilar: ust, baslik: `Bekleyen Onay Uyarısı: ${k.baslik}`, isRef: k.kimlik, oncelik: k.oncelik, sms: true }, simdi);
      n++;
    }
  }
  return n;
}
