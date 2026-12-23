import { readFileSync } from 'node:fs';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { telefonE164 } from './sms.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YG-1330, YG-1459: WhatsApp Business Platform (Meta Cloud API) göndericisi; LGM kurumsal numarası (WHATSAPP_TELEFON_KIMLIGI) ve erişim jetonu
 * (WHATSAPP_ERISIM_JETONU) yalnız .env.local dosyasındadır. Alıcının son 24 saatte yazdığı oturum penceresinde serbest metin gider; pencere dışında
 * Meta kuralı gereği yalnız onaylı şablon gider: gönderimin BLD koduna (konu) karşılık onaylı şablon, yoksa GENEL şablonu tek parametreyle (metnin tamamı).
 * Onaylı şablon yoksa gönderim başarısız sayılır ve görünür kalır. Her gönderimin sağlayıcı ileti kimliği kaydedilir; teslim ve okundu raporu buna yazılır (YG-513).
 */
export const META_SURUM = 'v21.0';
/** dil: alıcının yazışma veya tercih dili (DNT-185); verilmezse numara önekinden. metinKimligi: metin önceki denemede gittiyse sağlayıcı kimliği; yalnız ekler gider (DNT-183). */
/** pazarlama: BLD-K2, pencere dışında yalnız MARKETING kategorili pazarlama şablonuyla (WHATSAPP_PAZARLAMA_SABLONU) gider; GENEL işlem şablonu kullanılmaz. */
export interface WhatsappIletisi { telefon: string; metin: string; konu: string; ekler?: { ad: string; yol: string }[]; dil?: 'tr' | 'en'; metinKimligi?: string | null; pazarlama?: boolean }
export interface WhatsappGonderici { gercekSaglayici: true; gonder(db: Db, i: WhatsappIletisi): Promise<string> }

const numara = (t: string) => t.replace(/\D/g, '').replace(/^00/, '');
/** DNT-185: Meta alıcısı E.164 biçimindedir ("0532…" → "+90532…"); SMS ile aynı yardımcı. */
export const whatsappAlici = (t: string) => telefonE164(t);

/** Gönderimin şablonu: aynı BLD kodu ve dilde onaylı şablon, yoksa GENEL; parametreler metinden doldurulamıyorsa GENEL tek parametreyle metnin tamamını taşır. */
export async function sablonSec(db: Db, konu: string, dil: 'tr' | 'en'): Promise<{ meta_adi: string; parametreler: string[]; genel: boolean } | null> {
  const r = (await db.query(`SELECT meta_adi, parametreler, bld_kodu FROM whatsapp_sablonu WHERE durum = 'Onaylandı' AND dil = $2 AND bld_kodu IN ($1, 'GENEL')
    AND coalesce(meta_inceleme, 'Meta Onayladı') IN ('Meta Onayladı', 'Gönderilmedi') ORDER BY (bld_kodu = 'GENEL')`, [konu, dil])).rows[0];
  return r ? { meta_adi: r.meta_adi, parametreler: r.parametreler, genel: r.bld_kodu === 'GENEL' } : null;
}

/**
 * YG-571: Meta şablon gövdesi onaylı BLD metninden üretilir; [Alan] yer tutucuları sırayla {{1}}, {{2}}… olur.
 * Gönderimde değerler, işlenmiş metnin onaylı metinle ters eşleştirilmesinden çıkarılır (metin değişmeden şablona taşınır).
 */
export function metaGovdesi(metin: string): { govde: string; parametreler: string[] } {
  const parametreler: string[] = [];
  const govde = metin.replace(/\[([^\]]{1,60})\]/g, (_, a: string) => { parametreler.push(a.trim()); return `{{${parametreler.length}}}`; });
  return { govde, parametreler };
}
export function parametreCikar(onayli: string, islenmis: string): string[] | null {
  const kalip = onayli.split(/\[[^\]]{1,60}\]/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = new RegExp(`^${kalip.join('([\\s\\S]*?)')}$`).exec(islenmis.trim());
  return m ? m.slice(1).map((x) => x.trim()) : null;
}

/**
 * YG-571: WhatsApp iletisi doğrulama kodu, fiyat, teknik bulgu ve kişisel veri taşımaz. Değişken değerinden tutar, 6 haneli kod, e-posta,
 * T.C. kimlik no, IBAN ve telefon ayıklanır; teknik bulgu içeren değer (bulgu, hasar tespiti, arıza, ölçüm) "ayrıntılar YATONET 360'ta" ile değiştirilir.
 */
export const WA_YASAK_PARAMETRE = /(tutar|fiyat|bedel|ücret|kod|şifre|parola|bulgu|tespit|arıza|ölçüm|teşhis|kimlik|iban|adres|doğum|sağlık)/i;
export function whatsappDegeri(v: string, dil: 'tr' | 'en'): string {
  if (/\b(bulgu|tespit edil|arıza|ölçüm|korozyon|çatlak|finding|defect|corrosion|crack)/i.test(v)) return dil === 'tr' ? "ayrıntılar YATONET 360'ta" : 'details on YATONET 360';
  return v.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '').replace(/\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, '').replace(/(?<!\d)\d{11}(?!\d)/g, '').replace(/(?:\+?90|0)?\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}/g, '')
    .replace(/\d[\d.]*(,\d+)?\s*(EUR|TL|€|₺)/gi, '').replace(/(EUR|TL|€|₺)\s*\d[\d.,]*/gi, '').replace(/(?<![\w-])\d{6}(?![\w-])/g, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * YG-571: iç onaylı şablon Meta'ya gönderilir ve inceleme sonucu izlenir (WhatsApp Business hesap kimliği WHATSAPP_ISLETME_HESABI_KIMLIGI).
 * Kategori UTILITY (işlem bildirimi; pazarlama değildir). Meta reddederse gerekçe kaydedilir ve Bilgi İşlem Uzmanına bildirilir.
 */
export async function metaSablonIsle(db: Pool, e: Record<string, string | undefined>, getir: typeof fetch = fetch): Promise<{ gonderilen: number; sonuclanan: number }> {
  const s = { gonderilen: 0, sonuclanan: 0 }; const waba = e.WHATSAPP_ISLETME_HESABI_KIMLIGI; const jeton = e.WHATSAPP_ERISIM_JETONU;
  if (!waba || !jeton) return s;
  const kok = `https://graph.facebook.com/${META_SURUM}/${waba}/message_templates`; const h = { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' };
  for (const r of (await db.query(`SELECT kimlik, meta_adi, dil, govde FROM whatsapp_sablonu WHERE durum = 'Onaylandı' AND meta_inceleme = 'Gönderilmedi' AND govde IS NOT NULL LIMIT 20`)).rows) {
    const n = (r.govde.match(/\{\{\d+\}\}/g) ?? []).length;
    const y = await getir(kok, { method: 'POST', headers: h, body: JSON.stringify({ name: r.meta_adi, language: r.dil, category: 'UTILITY', components: [{ type: 'BODY', text: r.govde, ...(n ? { example: { body_text: [Array.from({ length: n }, (_, i) => `ornek${i + 1}`)] } } : {}) }] }), signal: AbortSignal.timeout(15_000) }); // DNT-149
    const j = await y.json() as { id?: string; status?: string; error?: { message?: string } };
    if (!y.ok || !j.id) { await db.query(`UPDATE whatsapp_sablonu SET meta_inceleme = 'Meta Reddetti', meta_red_nedeni = $2, meta_gonderim_zamani = now() WHERE kimlik = $1`, [r.kimlik, (j.error?.message ?? String(y.status)).slice(0, 500)]); s.sonuclanan++; continue; }
    await db.query(`UPDATE whatsapp_sablonu SET meta_inceleme = $2, meta_kimligi = $3, meta_gonderim_zamani = now() WHERE kimlik = $1`, [r.kimlik, j.status === 'APPROVED' ? 'Meta Onayladı' : 'Meta İncelemesinde', j.id]); s.gonderilen++;
  }
  const bekleyen = (await db.query(`SELECT kimlik, meta_adi, dil FROM whatsapp_sablonu WHERE meta_inceleme = 'Meta İncelemesinde'`)).rows;
  if (bekleyen.length) {
    const y = await getir(`${kok}?fields=name,language,status,rejected_reason&limit=200`, { headers: h, signal: AbortSignal.timeout(15_000) });
    const l = ((await y.json()) as { data?: { name: string; language: string; status: string; rejected_reason?: string }[] }).data ?? [];
    for (const r of bekleyen) {
      const m = l.find((x) => x.name === r.meta_adi && x.language.startsWith(r.dil)); if (!m || !['APPROVED', 'REJECTED'].includes(m.status)) continue;
      await db.query(`UPDATE whatsapp_sablonu SET meta_inceleme = $2, meta_red_nedeni = $3 WHERE kimlik = $1`, [r.kimlik, m.status === 'APPROVED' ? 'Meta Onayladı' : 'Meta Reddetti', m.status === 'REJECTED' ? (m.rejected_reason ?? 'Gerekçe bildirilmedi') : null]); s.sonuclanan++;
      if (m.status === 'REJECTED') { const { bildir } = await import('./bildirim.js'); const { rolSahipleri } = await import('./makam.js'); const { rolId } = await import('./ihbar.js');
        await bildir(db, { olay: `meta-red:${r.kimlik}`, kullanicilar: await rolSahipleri(db, await rolId(db, BIM)), baslik: `Meta WhatsApp şablonunu reddetti: ${r.meta_adi}`, ozet: m.rejected_reason ?? undefined }); }
    }
  }
  return s;
}

export async function oturumPenceresiAcik(db: Db, telefon: string, simdi = new Date()): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM gelen_ileti WHERE right(gonderen, 10) = right($1, 10) AND alinma_zamani > $2::timestamptz - interval '24 hours' LIMIT 1`, [numara(telefon), simdi])).rowCount);
}

export function metaWhatsappGondericisi(e: Record<string, string | undefined>, getir: typeof fetch = fetch): WhatsappGonderici | null {
  const tel = e.WHATSAPP_TELEFON_KIMLIGI; const jeton = e.WHATSAPP_ERISIM_JETONU;
  if (!tel || !jeton) return null;
  const api = async (yol: string, govde: object | FormData) => {
    const r = await getir(`https://graph.facebook.com/${META_SURUM}/${tel}/${yol}`, { method: 'POST', headers: { authorization: `Bearer ${jeton}`, ...(govde instanceof FormData ? {} : { 'content-type': 'application/json' }) }, body: govde instanceof FormData ? govde : JSON.stringify(govde), signal: AbortSignal.timeout(60_000) }); // DNT-149: medya yüklemesi dahil
    const j = await r.json() as { messages?: { id: string }[]; id?: string; error?: { message?: string } };
    if (!r.ok) throw new Error(`WhatsApp: ${j.error?.message ?? r.status}`);
    return j;
  };
  return {
    gercekSaglayici: true,
    async gonder(db, i) {
      const to = whatsappAlici(i.telefon);
      const dil: 'tr' | 'en' = i.dil ?? (to.startsWith('+90') ? 'tr' : 'en'); // DNT-185: şablon dili alıcının yazışma veya tercih dilinden
      // DNT-183: ekler önce yüklenir (yükleme hatasında alıcıya henüz bir şey gitmemiştir); metin önceki denemede gittiyse yeniden gönderilmez.
      const medyalar: { id: string; ad: string }[] = [];
      for (const ek of i.ekler ?? []) { const f = new FormData(); f.append('messaging_product', 'whatsapp'); f.append('file', new Blob([readFileSync(ek.yol)]), ek.ad); medyalar.push({ id: String((await api('media', f)).id), ad: ek.ad }); }
      let id: string | undefined = i.metinKimligi ?? undefined;
      // DNT-186 (YG-571, MSJ-3): oturum penceresindeki serbest metin de şablon değişkeniyle aynı süzgeçten (tutar, kod, kişisel veri) geçer.
      if (!id && await oturumPenceresiAcik(db, to)) id = (await api('messages', { messaging_product: 'whatsapp', to, type: 'text', text: { body: (whatsappDegeri(i.metin, dil) || '-').slice(0, 4096) } })).messages?.[0]?.id;
      else if (!id && i.pazarlama) { // BLD-K2
        const ad = e.WHATSAPP_PAZARLAMA_SABLONU?.trim();
        if (!ad) throw Object.assign(new Error('WhatsApp pazarlama şablonu (MARKETING) tanımlı değil; pazarlama iletisi işlem şablonuyla gönderilmez'), { kalici: true });
        id = (await api('messages', { messaging_product: 'whatsapp', to, type: 'template', template: { name: ad, language: { code: dil }, components: [{ type: 'body', parameters: [{ type: 'text', text: (whatsappDegeri(i.metin, dil) || '-').slice(0, 1024) }] }] } })).messages?.[0]?.id;
      }
      else if (!id) {
        const s = await sablonSec(db, i.konu, dil);
        if (!s) throw new Error('Oturum penceresi kapalı ve onaylı WhatsApp şablonu yok');
        const onayli = s.genel ? null : (await db.query(`SELECT metin FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [i.konu, dil])).rows[0]?.metin as string | undefined;
        const cikan = onayli ? parametreCikar(onayli, i.metin) : null;
        const parametreler = (s.genel || !cikan ? [whatsappDegeri(i.metin, dil)] : cikan.map((x) => whatsappDegeri(x, dil))).map((x) => x.slice(0, 1024) || '-');
        if (!s.genel && !cikan) throw new Error('İleti onaylı metinle eşleşmedi; WhatsApp şablonuyla gönderilemez');
        id = (await api('messages', { messaging_product: 'whatsapp', to, type: 'template', template: { name: s.meta_adi, language: { code: dil === 'tr' ? 'tr' : 'en' }, components: [{ type: 'body', parameters: parametreler.map((text) => ({ type: 'text', text })) }] } })).messages?.[0]?.id;
      }
      if (!id) throw new Error('WhatsApp ileti kimliği dönmedi');
      // YG-1171: belge eki; kapıdan (gizlilik, hasar paylaşımı) kuyruğa alınırken ve gönderim anında geçmiştir. DNT-183: belge iletisi düşerse metnin kimliği hatayla döner.
      for (const m of medyalar) {
        try { await api('messages', { messaging_product: 'whatsapp', to, type: 'document', document: { id: m.id, filename: m.ad } }); } catch (h) { throw Object.assign(h as Error, { metinKimligi: id }); }
      }
      return id;
    },
  };
}

/** YG-513: Meta durum raporu gönderimin sahibi bildirim modülünde işlenir (YG-1143). */
export { whatsappDurumIsle } from './bildirim.js';

const BIM = 'Bilgi İşlem Uzmanı'; const BTFY = 'Ticari İşler Direktörü'; const TUR = 'WhatsApp Şablon Değişikliği';

/** YG-1662: Direktör onaylayınca şablon geçerli olur, aynı BLD ve dildeki önceki onaylı şablon Pasif olur; iade edilen öneri kapanır. */
kapanisKaydet(TUR, async (c, k, karar, yapan) => {
  if (!k.nesne_kimligi) return;
  if (karar === 'Onayla') {
    const s = (await c.query(`SELECT bld_kodu, dil FROM whatsapp_sablonu WHERE kimlik = $1::uuid AND durum = 'Onay Bekliyor'`, [k.nesne_kimligi])).rows[0]; if (!s) return;
    await c.query(`UPDATE whatsapp_sablonu SET durum = 'Pasif' WHERE bld_kodu = $1 AND dil = $2 AND durum = 'Onaylandı'`, [s.bld_kodu, s.dil]);
    await c.query(`UPDATE whatsapp_sablonu SET durum = 'Onaylandı', onay_zamani = now(), onaylayan_ref = $2 WHERE kimlik = $1::uuid`, [k.nesne_kimligi, yapan]);
  } else if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') await c.query(`UPDATE whatsapp_sablonu SET durum = 'İade Edildi' WHERE kimlik = $1::uuid AND durum = 'Onay Bekliyor'`, [k.nesne_kimligi]);
});

export function whatsappSablonYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);

  s.get('/whatsapp-sablonlari', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await roller(o.kullanici);
    if (o.grup !== 'LGM İç Rolü' || !r.some((x) => [BIM, BTFY].includes(x))) return yok(y);
    return { oneriYetkisi: r.includes(BIM), sablonlar: (await b.db.query(`SELECT w.kimlik, w.bld_kodu, w.dil, w.meta_adi, w.parametreler, w.durum, w.gerekce, w.onay_zamani, w.olusturma_zamani, w.meta_inceleme, w.meta_red_nedeni, h.ad_soyad oneren FROM whatsapp_sablonu w JOIN kullanici_hesabi h ON h.kimlik = w.oneren_ref ORDER BY w.bld_kodu, w.dil, w.olusturma_zamani DESC`)).rows };
  });

  // YG-1662: Bilgi İşlem Uzmanı "Onaya Gönder" ile önerir; Direktör onaylar.
  s.post('/whatsapp-sablonu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { bldKodu?: string; dil?: string; metaAdi?: string; parametreler?: string[]; gerekce?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).includes(BIM)) return yok(y);
    const bld = g.bldKodu?.trim() ?? '';
    if (bld !== 'GENEL' && !(await b.db.query(`SELECT 1 FROM sablon_metni WHERE kod = $1 AND durum = 'Yürürlükte' LIMIT 1`, [bld])).rowCount) return y.code(400).send({ hata: 'Onaylı metin kütüphanesindeki bir BLD kodunu (veya GENEL) seçiniz.' });
    if (!g.metaAdi && bld && ['tr', 'en'].includes(g.dil ?? '')) g.metaAdi = `lgm_${bld.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${g.dil}`;
    if (!['tr', 'en'].includes(g.dil ?? '') || !/^[a-z0-9_]{1,512}$/.test(g.metaAdi ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Dil, Meta şablon adı (küçük harf, rakam, alt çizgi) ve gerekçe zorunludur.' });
    const kaynak = bld === 'GENEL' ? null : (await b.db.query(`SELECT metin FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [bld, g.dil])).rows[0]?.metin as string | undefined;
    if (bld !== 'GENEL' && !kaynak) return y.code(400).send({ hata: 'Bu BLD kodunun seçilen dilde onaylı metni yoktur.' });
    const mg = kaynak ? metaGovdesi(kaynak) : { govde: g.dil === 'tr' ? 'LİMİT GLOBAL MARINE: {{1}}' : 'LİMİT GLOBAL MARINE: {{1}}', parametreler: ['Metin'] };
    g.parametreler = mg.parametreler;
    if (mg.parametreler.some((x) => WA_YASAK_PARAMETRE.test(x))) return y.code(400).send({ hata: `Bu metin WhatsApp'a uygun değildir; değişkenlerden biri kod, tutar, teknik bulgu veya kişisel veri taşıyor: ${mg.parametreler.filter((x) => WA_YASAK_PARAMETRE.test(x)).join(', ')}` });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query(`INSERT INTO whatsapp_sablonu (bld_kodu, dil, meta_adi, parametreler, gerekce, oneren_ref, govde, meta_inceleme) VALUES ($1,$2,$3,$4,$5,$6,$7,'Gönderilmedi') RETURNING kimlik`, [bld, g.dil, g.metaAdi, (g.parametreler ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 20), g.gerekce.trim(), o.kullanici, mg.govde])).rows[0].kimlik as string;
      const { kartAc } = await import('./is_motoru.js'); const { rolId } = await import('./ihbar.js');
      const kart = await kartAc(c, { tur: TUR, baslik: `WhatsApp Şablonu · ${bld} (${g.dil}) · ${g.metaAdi}`, ozet: g.gerekce.trim().slice(0, 500), hazirlayan: o.kullanici, zincir: [await rolId(c, BTFY)], nesneTuru: 'whatsapp_sablonu', nesneKimligi: id });
      await c.query(`UPDATE whatsapp_sablonu SET is_karti_ref = $2 WHERE kimlik = $1`, [id, kart]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'WhatsApp Şablonu Onaya Gönderildi', nesneTuru: 'whatsapp_sablonu', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id, durum: 'Onay Bekliyor' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/whatsapp-sablonu-adaylari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => [BIM, BTFY].includes(x))) return yok(y);
    const l = (await b.db.query(`SELECT DISTINCT ON (m.kod, m.dil) m.kod, m.dil, m.baslik, m.metin, (SELECT w.durum || coalesce(' · ' || w.meta_inceleme, '') FROM whatsapp_sablonu w WHERE w.bld_kodu = m.kod AND w.dil = m.dil AND w.durum IN ('Onay Bekliyor', 'Onaylandı') ORDER BY w.olusturma_zamani DESC LIMIT 1) sablon
      FROM sablon_metni m WHERE m.kod LIKE 'BLD-%' AND m.durum = 'Yürürlükte' AND m.dil IN ('tr', 'en') ORDER BY m.kod, m.dil, m.surum DESC`)).rows as { kod: string; dil: string; baslik: string; metin: string; sablon: string | null }[];
    return l.map((x) => { const mg = metaGovdesi(x.metin); const yasak = mg.parametreler.filter((p) => WA_YASAK_PARAMETRE.test(p)); return { kod: x.kod, dil: x.dil, baslik: x.baslik, govde: mg.govde, parametreler: mg.parametreler, uygun: !yasak.length, engel: yasak, sablon: x.sablon }; });
  });

  s.get('/whatsapp-sablonu/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => [BIM, BTFY].includes(x))) return yok(y);
    return (await b.db.query(`SELECT * FROM whatsapp_sablonu WHERE kimlik = $1`, [id])).rows[0] ?? yok(y);
  });
}
