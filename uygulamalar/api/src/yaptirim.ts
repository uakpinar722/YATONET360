import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { BUGUN, tarafGuncelle } from './yat_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1294: otomatik yaptırım taraması. Liste Hukuk, Risk ve Uyum Direktörünce yüklenir (sistem liste içeriği üretmez); müşteri ana kayıtları listeye karşı
 * ad benzerliğiyle taranır. Olası eşleşme taramayı "İnceleme"ye çeker ve Hukuk, Risk ve Uyum Direktörüne görev açar; "Temiz"e yalnız önceki sonuç boş veya
 * Temiz ise dönülür (elle verilmiş İnceleme ve Ret korunur). Tarama listeye yüklemede tümüyle, günlük işte 30 günü dolan kayıtlar için tekrarlanır.
 */
type Db = Pool | PoolClient;
const HUD = 'Hukuk, Risk ve Uyum Direktörü';
const EK = new Set(['as', 'aş', 'ltd', 'sti', 'şti', 'inc', 'llc', 'limited', 'company', 'co', 've', 'and', 'sanayi', 'ticaret', 'san', 'tic', 'anonim', 'sirketi', 'şirketi', 'ltdsti']);

/** Büyük/küçük harf, Türkçe karakter, noktalama ve şirket türü eklerinden arındırılmış sözcükler. */
export function adSozcukleri(ad: string): string[] {
  return ad.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x.length > 1 && !EK.has(x));
}
export const adSade = (ad: string) => adSozcukleri(ad).sort().join(' ');

/** Eşleşme: sözcük kümesi aynı (sıra farkı önemsiz) veya listedeki en az iki sözcüklü adın tüm sözcükleri tarafın adında (ya da tersi). */
export function adEslesir(taraf: string, liste: string): 'Tam' | 'Kısmi' | null {
  const a = adSozcukleri(taraf); const b = adSozcukleri(liste);
  if (!a.length || !b.length) return null;
  if (a.slice().sort().join(' ') === b.slice().sort().join(' ')) return 'Tam';
  const kapsar = (x: string[], y: string[]) => y.length >= 2 && y.every((s) => x.includes(s));
  return kapsar(a, b) || kapsar(b, a) ? 'Kısmi' : null;
}

export async function tarafTara(db: Db, taraf: { kimlik: string; unvan_ad_soyad: string; tarama_sonucu: string | null }, kaynak: 'Otomatik' | 'Liste Yüklemesi'): Promise<'Eşleşme Yok' | 'Olası Eşleşme'> {
  const s = adSozcukleri(taraf.unvan_ad_soyad);
  const adaylar = s.length ? (await db.query(`SELECT kimlik, liste, ad FROM yaptirim_listesi_kaydi WHERE ad_sade ~ $1 LIMIT 200`, [s.map((x) => `(^| )${x.replace(/[^a-z0-9]/g, '')}( |$)`).join('|')])).rows : [];
  const bulunan = adaylar.map((x) => ({ x, t: adEslesir(taraf.unvan_ad_soyad, x.ad) })).find((y) => y.t);
  const sonuc = bulunan ? 'Olası Eşleşme' : 'Eşleşme Yok';
  await db.query(`INSERT INTO yaptirim_taramasi (taraf_ref, sonuc, eslesen_kayit_ref, eslesme_turu, kaynak) VALUES ($1,$2,$3,$4,$5)`, [taraf.kimlik, sonuc, bulunan?.x.kimlik ?? null, bulunan?.t ?? null, kaynak]);
  if (bulunan) {
    if (taraf.tarama_sonucu !== 'Ret') await tarafGuncelle(db, { kimlik: taraf.kimlik }, { tarama_sonucu: 'İnceleme', tarama_tarihi: BUGUN });
    if (await birKez(db, 'yaptirim-eslesme', `${taraf.kimlik}:${bulunan.x.kimlik}`))
      await kartAc(db, { tur: 'Yaptırım Olası Eşleşme', kategori: 'gorev', baslik: `Yaptırım Taraması · ${taraf.unvan_ad_soyad}`.slice(0, 200), ozet: `${bulunan.x.liste} listesindeki "${bulunan.x.ad}" kaydıyla ${bulunan.t === 'Tam' ? 'tam' : 'kısmi'} ad eşleşmesi. Kimlik bilgileriyle doğrulayıp sonucu (Temiz / Ret) giriniz.`, oncelik: 'Yüksek', sahipRol: await rolId(db, HUD), nesneTuru: 'Taraf', nesneKimligi: taraf.kimlik });
  } else if (!taraf.tarama_sonucu || taraf.tarama_sonucu === 'Temiz') await tarafGuncelle(db, { kimlik: taraf.kimlik }, { tarama_sonucu: 'Temiz', tarama_tarihi: BUGUN });
  return sonuc;
}

/** Günlük: hiç taranmamış veya son taraması 30 günü geçen kayıtlar (liste yüklenmişse). */
export async function yaptirimTaramaIsle(db: Pool, limit = 500): Promise<number> {
  if (!(await db.query(`SELECT 1 FROM yaptirim_listesi_kaydi LIMIT 1`)).rowCount) return 0;
  const l = (await db.query(`SELECT kimlik, unvan_ad_soyad, tarama_sonucu FROM taraf t WHERE NOT coalesce(t.pasif, false) AND (t.tarama_tarihi IS NULL OR t.tarama_tarihi < current_date - 30)
    AND NOT EXISTS (SELECT 1 FROM yaptirim_taramasi y WHERE y.taraf_ref = t.kimlik AND y.zaman > now() - interval '30 days') ORDER BY t.tarama_tarihi NULLS FIRST LIMIT $1`, [limit])).rows;
  for (const t of l) await tarafTara(db, t, 'Otomatik');
  return l.length;
}

export function yaptirimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const hud = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, HUD])).rowCount);
  const yok = { hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' };

  /** Liste yükleme: başlık satırında Ad (veya Name) sütunu; isteğe bağlı Ülke. Yükleme sonrası tüm aktif kayıtlar taranır. */
  s.post('/yaptirim/liste', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await hud(o.kullanici))) return y.code(404).send(yok);
    const g = (i.body ?? {}) as { liste?: string; dosyaAdi?: string; icerik?: string };
    if (!g.liste?.trim() || !g.icerik?.trim()) return y.code(400).send({ hata: 'Liste adı ve liste dosyası zorunludur.' });
    const satir = g.icerik.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim());
    const ayrac = [';', '\t', ','].map((a) => [a, satir[0]!.split(a).length] as const).sort((x, z) => z[1] - x[1])[0]![0];
    const bas = satir[0]!.split(ayrac).map((x) => adSade(x));
    const iAd = bas.findIndex((x) => ['ad', 'name', 'adi', 'ad soyad', 'unvan', 'full name'].includes(x)); const iUlke = bas.findIndex((x) => ['ulke', 'country'].includes(x));
    if (iAd < 0) return y.code(400).send({ hata: 'Başlık satırında Ad (Name) sütunu bulunamadı.' });
    const kayitlar = satir.slice(1).map((x) => x.split(ayrac).map((z) => z.replace(/^"|"$/g, '').trim())).filter((h) => h[iAd]).map((h) => ({ ad: h[iAd]!.slice(0, 300), ulke: iUlke >= 0 ? h[iUlke]?.slice(0, 100) || null : null }));
    if (!kayitlar.length) return y.code(400).send({ hata: 'Listede kayıt bulunamadı.' });
    const ozet = createHash('sha256').update(g.icerik).digest('hex');
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const u = (await c.query(`INSERT INTO yaptirim_listesi_yukleme (liste, dosya_adi, ozet_sha256, kayit_sayisi, yukleyen_ref) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (ozet_sha256) DO NOTHING RETURNING kimlik`, [g.liste.trim().slice(0, 100), (g.dosyaAdi ?? 'liste.csv').slice(0, 200), ozet, kayitlar.length, o.kullanici])).rows[0];
      if (!u) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu liste dosyası daha önce yüklenmiştir.' }); }
      for (const k of kayitlar) await c.query(`INSERT INTO yaptirim_listesi_kaydi (yukleme_ref, liste, ad, ad_sade, ulke) VALUES ($1,$2,$3,$4,$5)`, [u.kimlik, g.liste.trim(), k.ad, adSade(k.ad), k.ulke]);
      let eslesen = 0;
      for (const t of (await c.query(`SELECT kimlik, unvan_ad_soyad, tarama_sonucu FROM taraf WHERE NOT coalesce(pasif, false)`)).rows) if ((await tarafTara(c, t, 'Liste Yüklemesi')) === 'Olası Eşleşme') eslesen++;
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yaptırım Listesi Yüklendi', nesneTuru: 'Yaptırım Listesi', nesneKimligi: u.kimlik, yeni: { liste: g.liste.trim(), kayit: kayitlar.length, eslesen }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kayit: kayitlar.length, olasiEslesme: eslesen };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  });

  s.get('/yaptirim/durum', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await hud(o.kullanici))) return y.code(404).send(yok);
    return {
      listeler: (await b.db.query(`SELECT liste, dosya_adi, kayit_sayisi, zaman FROM yaptirim_listesi_yukleme ORDER BY zaman DESC LIMIT 20`)).rows,
      eslesmeler: (await b.db.query(`SELECT DISTINCT ON (y.taraf_ref) t.taraf_no, t.unvan_ad_soyad, t.tarama_sonucu, k.liste, k.ad liste_adi, y.eslesme_turu, y.zaman FROM yaptirim_taramasi y JOIN taraf t ON t.kimlik = y.taraf_ref JOIN yaptirim_listesi_kaydi k ON k.kimlik = y.eslesen_kayit_ref
        WHERE y.sonuc = 'Olası Eşleşme' ORDER BY y.taraf_ref, y.zaman DESC`)).rows,
    };
  });
}
