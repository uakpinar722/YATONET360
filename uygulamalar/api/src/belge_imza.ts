import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { jsonSablonDoldur, saglayiciyaGonder, type Getirici } from './sms.js';
import { webhookIsleyicisiEkle } from './webhook.js';
import { UUID } from './yat.js';

/**
 * YG-1334, YG-1335: güvenli elektronik imza (yurt içi e-imza/mobil imza sağlayıcısı) bağlantısı. KEP kısmı CEO kararıyla kapsam dışıdır (KEP donduruldu, 07.12.2026).
 * İmzalama: belge sağlayıcıya E_IMZA_IMZALAMA_ADRESI üzerinden gider (E_IMZA_ANAHTARI, E_IMZA_IMZALAMA_SABLONU: {{belge}} base64, {{dosyaAdi}}, {{referans}},
 * {{imzaci}}, {{donusAdresi}}); imzacı imzayı kendi aracında atar; imzalı PDF imzalı webhook'la ("eimza", olay_turu "imza-sonucu"; veri: referans, durum
 * İmzalandı/Reddedildi, pdf base64) döner ve aynı kayda "İmzalı" belge olarak bağlanır.
 * Doğrulama: E_IMZA_DOGRULAMA_ADRESI'ne belge gönderilir; yanıtta gecerli (true/false), imzaci, zaman alanları (E_IMZA_SONUC_ALANLARI ile değiştirilebilir) okunur
 * ve sonuç kaydedilir. Değişiklik protokolü e-imza kanalıyla kaydedilirken doğrulama tanımlıysa geçersiz imzalı belge kabul edilmez.
 */
type Db = Pool | PoolClient;
let getirici: Getirici = fetch as unknown as Getirici;
export function eImzaGetiriciAyarla(g: Getirici | null): void { getirici = g ?? (fetch as unknown as Getirici); }
const AZAMI = 20 * 1024 * 1024;
export const IMZALAMA_VARSAYILAN = '{"belge":"{{belge}}","dosyaAdi":"{{dosyaAdi}}","referans":"{{referans}}","imzaci":"{{imzaci}}","donusAdresi":"{{donusAdresi}}"}';
export const DOGRULAMA_VARSAYILAN = '{"belge":"{{belge}}","dosyaAdi":"{{dosyaAdi}}"}';

async function belgeIcerigi(db: Db, belge: string): Promise<{ ad: string; dosyaAdi: string; icerik: Buffer; bagTuru: string; bagKimligi: string } | null> {
  const r = (await db.query(`SELECT e.ad, e.bag_turu, e.bag_kimligi, s.dosya_adi, s.depo_anahtari FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik WHERE e.kimlik = $1 AND e.imha_zamani IS NULL AND s.durum NOT IN ('Karantina', 'İptal', 'Yerine Geçti') ORDER BY s.surum_no DESC LIMIT 1`, [belge])).rows[0];
  if (!r) return null;
  const { Depo } = await import('./depo.js'); const p: Buffer[] = []; let n = 0;
  for await (const x of new Depo().bagla(r.depo_anahtari) as AsyncIterable<Buffer>) { n += x.length; if (n > AZAMI) throw Object.assign(new Error('Belge e-imza için 20 MB üzerindedir.'), { statusCode: 409 }); p.push(x); }
  return { ad: r.ad, dosyaAdi: r.dosya_adi, icerik: Buffer.concat(p), bagTuru: r.bag_turu, bagKimligi: r.bag_kimligi };
}
const yolOku = (o: unknown, yol: string) => yol.split('.').reduce<unknown>((a, x) => (a as Record<string, unknown> | undefined)?.[x], o);

/** Belgedeki e-imzayı doğrular; doğrulama bağlantısı tanımlı değilse null döner (elle kontrol). */
export async function eImzaDogrula(db: Db, belge: string, aktor: string | null): Promise<{ sonuc: 'Geçerli' | 'Geçersiz' | 'Doğrulanamadı'; imzaci: string | null; zaman: string | null } | null> {
  const e = ortamOku(); if (!e.E_IMZA_DOGRULAMA_ADRESI) return null;
  const b = await belgeIcerigi(db, belge); if (!b) throw Object.assign(new Error('Belge bulunamadı.'), { statusCode: 404 });
  const [gAl, iAl, zAl] = (e.E_IMZA_SONUC_ALANLARI || 'gecerli;imzaci;zaman').split(';');
  let sonuc: 'Geçerli' | 'Geçersiz' | 'Doğrulanamadı' = 'Doğrulanamadı'; let imzaci: string | null = null; let zaman: string | null = null; let ayrinti: string | null = null;
  try {
    const y = JSON.parse(await saglayiciyaGonder(getirici, e.E_IMZA_DOGRULAMA_ADRESI, e.E_IMZA_ANAHTARI, jsonSablonDoldur(e.E_IMZA_DOGRULAMA_SABLONU || DOGRULAMA_VARSAYILAN, { belge: b.icerik.toString('base64'), dosyaAdi: b.dosyaAdi }), 'E-imza'));
    const g = yolOku(y, gAl!); sonuc = g === true ? 'Geçerli' : g === false ? 'Geçersiz' : 'Doğrulanamadı';
    const i = yolOku(y, iAl!); imzaci = typeof i === 'string' ? i.slice(0, 200) : null;
    const z = yolOku(y, zAl!); zaman = typeof z === 'string' && !Number.isNaN(Date.parse(z)) ? new Date(z).toISOString() : null;
  } catch (x) { ayrinti = String((x as Error).message ?? x).slice(0, 300); }
  await db.query(`INSERT INTO belge_imza_dogrulama (belge_ref, sonuc, imzaci, imza_zamani, ayrinti, isteyen_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [belge, sonuc, imzaci, zaman, ayrinti, aktor]);
  return { sonuc, imzaci, zaman };
}

async function imzaSonucu(c: PoolClient, veri: unknown): Promise<void> {
  const v = (veri ?? {}) as { referans?: unknown; durum?: unknown; pdf?: unknown };
  if (typeof v.referans !== 'string' || !UUID.test(v.referans) || (v.durum !== 'İmzalandı' && v.durum !== 'Reddedildi')) throw new Error('referans ve durum (İmzalandı/Reddedildi) zorunludur.');
  const t = (await c.query(`SELECT t.kimlik, t.belge_ref, t.durum, e.ad, e.bag_turu, e.bag_kimligi, e.imha_zamani, t.isteyen_ref FROM belge_imza_talebi t JOIN belge e ON e.kimlik = t.belge_ref WHERE t.kimlik = $1 FOR UPDATE OF t`, [v.referans])).rows[0];
  if (!t) throw new Error('İmza talebi bulunamadı.');
  if (t.durum !== 'Bekliyor') throw new Error(`İmza talebi ${t.durum} durumundadır.`);
  // DNT-45: talepten sonra imha edilen belgenin içeriği imzalı kopya olarak kayda geri bağlanmaz; talep kapanır.
  if (v.durum === 'Reddedildi' || t.imha_zamani) { await c.query(`UPDATE belge_imza_talebi SET durum = 'Reddedildi', sonuc_zamani = now() WHERE kimlik = $1`, [t.kimlik]); return; }
  const b = typeof v.pdf === 'string' ? Buffer.from(v.pdf, 'base64') : Buffer.alloc(0);
  if (!b.length || b.length > AZAMI || b.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('İmzalı PDF geçersiz.');
  const { Depo } = await import('./depo.js'); const depo = new Depo(); const al = await depo.al(Readable.from(b), AZAMI + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
  const yeni = (await (await import('./belge_arayuz.js')).sistemBelgesiKaydet(c, { ad: `İmzalı: ${t.ad}`.slice(0, 200), tur: 'E-imzalı Belge', bagTuru: t.bag_turu, bagKimligi: t.bag_kimligi, olusturan: t.isteyen_ref, dosyaAdi: `imzali-${t.kimlik}.pdf`, uzanti: 'pdf', boyut: al.boyut, ozet: al.ozet, anahtar })).belge;
  await c.query(`UPDATE belge_imza_talebi SET durum = 'İmzalandı', imzali_belge_ref = $2, sonuc_zamani = now() WHERE kimlik = $1`, [t.kimlik, yeni]);
}
webhookIsleyicisiEkle('eimza', 'imza-sonucu', (c, o) => imzaSonucu(c, o.veri));

export function belgeImzaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const erisir = async (k: string, grup: string, belge: string) => {
    if (grup !== 'LGM İç Rolü' || !UUID.test(belge)) return false;
    const r = await (await import('./belge.js')).belgeErisimi(b.db, k, grup, belge); // DNT-4: sözleşme, personel ve firma belgeleri de bağlı kaydın yetkisiyle
    return Boolean(r && !r.e.imha_zamani);
  };

  s.get('/e-imza/durum', oturumlu, async (i, y) => { if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y); const e = ortamOku(); return { imzalama: Boolean(e.E_IMZA_IMZALAMA_ADRESI), dogrulama: Boolean(e.E_IMZA_DOGRULAMA_ADRESI) }; });
  s.post('/belge/:id/e-imza', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    const e = ortamOku(); if (!e.E_IMZA_IMZALAMA_ADRESI) return y.code(409).send({ hata: 'E-imza bağlantısı tanımlı değildir.' });
    if ((await b.db.query(`SELECT 1 FROM belge_imza_talebi WHERE belge_ref = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu belge için bekleyen imza talebi vardır.' });
    const bi = await belgeIcerigi(b.db, id); if (!bi) return yok(y);
    if (bi.icerik.subarray(0, 5).toString('latin1') !== '%PDF-') return y.code(409).send({ hata: 'E-imza yalnız PDF belgede kullanılır.' });
    const imzaci = (await b.db.query(`SELECT kullanici_adi FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0].kullanici_adi as string;
    const k = (await b.db.query(`INSERT INTO belge_imza_talebi (belge_ref, isteyen_ref) VALUES ($1,$2) RETURNING kimlik`, [id, o.kullanici])).rows[0].kimlik as string;
    try { await saglayiciyaGonder(getirici, e.E_IMZA_IMZALAMA_ADRESI, e.E_IMZA_ANAHTARI, jsonSablonDoldur(e.E_IMZA_IMZALAMA_SABLONU || IMZALAMA_VARSAYILAN, { belge: bi.icerik.toString('base64'), dosyaAdi: bi.dosyaAdi, referans: k, imzaci, donusAdresi: b.webAdresi }), 'E-imza'); }
    catch (x) { await b.db.query(`UPDATE belge_imza_talebi SET durum = 'Reddedildi', sonuc_zamani = now() WHERE kimlik = $1`, [k]); i.log.warn({ hata: String((x as Error).message).slice(0, 300), iliski: i.id }, 'E-imza talebi gönderilemedi'); return y.code(502).send({ hata: 'E-imza sağlayıcısı talebi almadı; bir süre sonra yeniden deneyiniz. Sorun sürerse Bilgi İşlem Uzmanına bildiriniz.', iliski: i.id }); } // EKS-5: sağlayıcının ham yanıtı günlükte
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-imza Talebi', nesneTuru: 'belge', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: k, durum: 'Bekliyor' };
  });
  s.post('/belge/:id/e-imza-dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    const r = await eImzaDogrula(b.db, id, o.kullanici);
    if (!r) return y.code(409).send({ hata: 'E-imza doğrulama bağlantısı tanımlı değildir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-imza Doğrulama', nesneTuru: 'belge', nesneKimligi: id, yeni: r, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return r;
  });
  s.get('/belge/:id/e-imza', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    return {
      talepler: (await b.db.query(`SELECT kimlik, durum, imzali_belge_ref, olusturma_zamani, sonuc_zamani FROM belge_imza_talebi WHERE belge_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 20`, [id])).rows,
      dogrulamalar: (await b.db.query(`SELECT sonuc, imzaci, imza_zamani, zaman FROM belge_imza_dogrulama WHERE belge_ref = $1 ORDER BY zaman DESC LIMIT 20`, [id])).rows,
    };
  });
}
