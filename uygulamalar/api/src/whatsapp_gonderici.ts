import { readFileSync } from 'node:fs';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

type Db = Pool | PoolClient;

/**
 * YG-1330, YG-1459: WhatsApp Business Platform (Meta Cloud API) göndericisi; LGM kurumsal numarası (WHATSAPP_TELEFON_KIMLIGI) ve erişim jetonu
 * (WHATSAPP_ERISIM_JETONU) yalnız .env.local dosyasındadır. Alıcının son 24 saatte yazdığı oturum penceresinde serbest metin gider; pencere dışında
 * Meta kuralı gereği yalnız onaylı şablon gider: gönderimin BLD koduna (konu) karşılık onaylı şablon, yoksa GENEL şablonu tek parametreyle (metnin tamamı).
 * Onaylı şablon yoksa gönderim başarısız sayılır ve görünür kalır. Her gönderimin sağlayıcı ileti kimliği kaydedilir; teslim ve okundu raporu buna yazılır (YG-513).
 */
export const META_SURUM = 'v21.0';
export interface WhatsappIletisi { telefon: string; metin: string; konu: string; ekler?: { ad: string; yol: string }[] }
export interface WhatsappGonderici { gercekSaglayici: true; gonder(db: Db, i: WhatsappIletisi): Promise<string> }

const numara = (t: string) => t.replace(/\D/g, '').replace(/^00/, '');

/** Gönderimin şablonu: aynı BLD kodu ve dilde onaylı şablon, yoksa GENEL; parametreler metinden doldurulamıyorsa GENEL tek parametreyle metnin tamamını taşır. */
export async function sablonSec(db: Db, konu: string, dil: 'tr' | 'en'): Promise<{ meta_adi: string; parametreler: string[]; genel: boolean } | null> {
  const r = (await db.query(`SELECT meta_adi, parametreler, bld_kodu FROM whatsapp_sablonu WHERE durum = 'Onaylandı' AND dil = $2 AND bld_kodu IN ($1, 'GENEL') ORDER BY (bld_kodu = 'GENEL')`, [konu, dil])).rows[0];
  return r ? { meta_adi: r.meta_adi, parametreler: r.parametreler, genel: r.bld_kodu === 'GENEL' } : null;
}

export async function oturumPenceresiAcik(db: Db, telefon: string, simdi = new Date()): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM gelen_ileti WHERE right(gonderen, 10) = right($1, 10) AND alinma_zamani > $2::timestamptz - interval '24 hours' LIMIT 1`, [numara(telefon), simdi])).rowCount);
}

export function metaWhatsappGondericisi(e: Record<string, string | undefined>, getir: typeof fetch = fetch): WhatsappGonderici | null {
  const tel = e.WHATSAPP_TELEFON_KIMLIGI; const jeton = e.WHATSAPP_ERISIM_JETONU;
  if (!tel || !jeton) return null;
  const api = async (yol: string, govde: object | FormData) => {
    const r = await getir(`https://graph.facebook.com/${META_SURUM}/${tel}/${yol}`, { method: 'POST', headers: { authorization: `Bearer ${jeton}`, ...(govde instanceof FormData ? {} : { 'content-type': 'application/json' }) }, body: govde instanceof FormData ? govde : JSON.stringify(govde) });
    const j = await r.json() as { messages?: { id: string }[]; id?: string; error?: { message?: string } };
    if (!r.ok) throw new Error(`WhatsApp: ${j.error?.message ?? r.status}`);
    return j;
  };
  return {
    gercekSaglayici: true,
    async gonder(db, i) {
      const to = numara(i.telefon);
      let id: string | undefined;
      if (await oturumPenceresiAcik(db, to)) id = (await api('messages', { messaging_product: 'whatsapp', to, type: 'text', text: { body: i.metin.slice(0, 4096) } })).messages?.[0]?.id;
      else {
        const dil = to.startsWith('90') ? 'tr' : 'en'; const s = await sablonSec(db, i.konu, dil);
        if (!s) throw new Error('Oturum penceresi kapalı ve onaylı WhatsApp şablonu yok');
        const parametreler = s.genel ? [i.metin.slice(0, 1024)] : s.parametreler.map((p) => (i.metin.match(new RegExp(`${p}:\\s*([^\\n]+)`))?.[1] ?? '').slice(0, 1024));
        id = (await api('messages', { messaging_product: 'whatsapp', to, type: 'template', template: { name: s.meta_adi, language: { code: dil === 'tr' ? 'tr' : 'en' }, components: [{ type: 'body', parameters: parametreler.map((text) => ({ type: 'text', text })) }] } })).messages?.[0]?.id;
      }
      // YG-1171: belge eki; kapıdan (gizlilik, hasar paylaşımı) kuyruğa alınırken geçmiştir.
      for (const ek of i.ekler ?? []) {
        const f = new FormData(); f.append('messaging_product', 'whatsapp'); f.append('file', new Blob([readFileSync(ek.yol)]), ek.ad);
        const medya = (await api('media', f)).id;
        await api('messages', { messaging_product: 'whatsapp', to, type: 'document', document: { id: medya, filename: ek.ad } });
      }
      if (!id) throw new Error('WhatsApp ileti kimliği dönmedi');
      return id;
    },
  };
}

/** YG-513: Meta durum raporu gönderimin sahibi bildirim modülünde işlenir (YG-1143). */
export { whatsappDurumIsle } from './bildirim.js';

const BIM = 'Bilgi İşlem Müdürü'; const BTFY = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü'; const TUR = 'WhatsApp Şablon Değişikliği';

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
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);

  s.get('/whatsapp-sablonlari', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await roller(o.kullanici);
    if (o.grup !== 'LGM İç Rolü' || !r.some((x) => [BIM, BTFY].includes(x))) return yok(y);
    return { oneriYetkisi: r.includes(BIM), sablonlar: (await b.db.query(`SELECT w.kimlik, w.bld_kodu, w.dil, w.meta_adi, w.parametreler, w.durum, w.gerekce, w.onay_zamani, w.olusturma_zamani, h.ad_soyad oneren FROM whatsapp_sablonu w JOIN kullanici_hesabi h ON h.kimlik = w.oneren_ref ORDER BY w.bld_kodu, w.dil, w.olusturma_zamani DESC`)).rows };
  });

  // YG-1662: Bilgi İşlem Müdürü "Onaya Gönder" ile önerir; Direktör onaylar.
  s.post('/whatsapp-sablonu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { bldKodu?: string; dil?: string; metaAdi?: string; parametreler?: string[]; gerekce?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).includes(BIM)) return yok(y);
    const bld = g.bldKodu?.trim() ?? '';
    if (bld !== 'GENEL' && !(await b.db.query(`SELECT 1 FROM sablon_metni WHERE kod = $1 AND durum = 'Yürürlükte' LIMIT 1`, [bld])).rowCount) return y.code(400).send({ hata: 'Onaylı metin kütüphanesindeki bir BLD kodunu (veya GENEL) seçiniz.' });
    if (!['tr', 'en'].includes(g.dil ?? '') || !/^[a-z0-9_]{1,512}$/.test(g.metaAdi ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Dil, Meta şablon adı (küçük harf, rakam, alt çizgi) ve gerekçe zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query(`INSERT INTO whatsapp_sablonu (bld_kodu, dil, meta_adi, parametreler, gerekce, oneren_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [bld, g.dil, g.metaAdi, (g.parametreler ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 20), g.gerekce.trim(), o.kullanici])).rows[0].kimlik as string;
      const { kartAc } = await import('./is_motoru.js'); const { rolId } = await import('./ihbar.js');
      const kart = await kartAc(c, { tur: TUR, baslik: `WhatsApp Şablonu · ${bld} (${g.dil}) · ${g.metaAdi}`, ozet: g.gerekce.trim().slice(0, 500), hazirlayan: o.kullanici, zincir: [await rolId(c, BTFY)], nesneTuru: 'whatsapp_sablonu', nesneKimligi: id });
      await c.query(`UPDATE whatsapp_sablonu SET is_karti_ref = $2 WHERE kimlik = $1`, [id, kart]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'WhatsApp Şablonu Onaya Gönderildi', nesneTuru: 'whatsapp_sablonu', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id, durum: 'Onay Bekliyor' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/whatsapp-sablonu/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => [BIM, BTFY].includes(x))) return yok(y);
    return (await b.db.query(`SELECT * FROM whatsapp_sablonu WHERE kimlik = $1`, [id])).rows[0] ?? yok(y);
  });
}
