import { createHmac, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { izYaz } from './denetim.js';
import { Depo } from './depo.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { jsonSablonDoldur, saglayiciyaGonder, type Getirici } from './sms.js';
import { webhookReddiYaz } from './webhook.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YG-1509, YG-1510, YG-1665, YG-263, YG-1686: bulut santral bağlantısı (kurumsal kayıtlı hat).
 * Santral olayları LGM webhook sözleşmesiyle gelir: POST /webhook/santral, gövde { olay: 'Başladı' | 'Bitti', cagriKimligi, yon, numara, dahili?, referans?, zaman?, sureSn?, kayitAdresi? },
 * başlık x-santral-imza = HMAC-SHA256(SANTRAL_WEBHOOK_SIRRI, ham gövde) onaltılık. 'Başladı' yanıtı santrale anons ve kayıt kararını verir.
 * Dosyadan arama SANTRAL_ARAMA_ADRESI'ne (SANTRAL_ARAMA_SABLONU, SANTRAL_ANAHTARI), itirazla kaydı durdurma SANTRAL_DURDUR_ADRESI'ne gider. Sağlayıcı seçilince yalnız ortam dosyası doldurulur.
 */
export const ANONS_METNI = 'Hizmet kalitesi ve işlemlerinizin kaydı amacıyla görüşmemiz kayıt altına alınmaktadır.'; // BLD-86 (tr) yedeği; çalışırken onaylı kütüphaneden okunur
/** YG-1510, YG-1446: kayıt anonsu onaylı BLD-86 metnidir (K-216; TR ve EN kütüphaneden). */
export async function kayitAnonsu(db: Db, dil: 'tr' | 'en'): Promise<string> {
  try { return await (await import('./metin.js')).metinGetir(db, 'BLD-86', dil); } catch { return dil === 'tr' ? ANONS_METNI : ANONS_METNI_EN; }
}
/**
 * Gelen arama akışı (V-1297, metinler CEO onayına sunuldu): Türkçe karşılama → "For English, please press 9." → 9 tuşlanırsa İngilizce, tuşlanmazsa
 * Türkçe devam; kayıt anonsu seçilen dilde bir kez çalar. Firma ve sigorta numarasında karşılama ve dil seçimi çalar, kayıt anonsu çalmaz.
 */
export const KARSILAMA = { tr: "LİMİT GLOBAL MARINE'e hoş geldiniz.", en: 'Welcome to LİMİT GLOBAL MARINE.' };
export const DIL_MENUSU = { metin: 'For English, please press 9.', tus: '9', bekleme_sn: 4 };
export const ANONS_METNI_EN = 'This call is being recorded for service quality purposes and to keep a record of your transactions.'; // BLD-86 (en) yedeği
export const ARAMA_VARSAYILAN_GOVDE = '{"dahili":"{{dahili}}","numara":"{{numara}}","referans":"{{referans}}","kayit":"{{kayit}}"}';
export const DURDUR_VARSAYILAN_GOVDE = '{"cagriKimligi":"{{cagriKimligi}}"}';
const KAPALI = `('Kapalı', 'Teknik Kapalı')`;
const son10 = (alan: string) => `right(regexp_replace(coalesce(${alan}, ''), '\\D', '', 'g'), 10)`;
const s10 = (n: string) => n.replace(/\D/g, '').slice(-10);
const KAYIT_AZAMI = 200 * 1024 * 1024;

export function santralImzaDogrula(sir: string, imza: string | undefined, govde: string): boolean {
  if (!imza) return false;
  const beklenen = Buffer.from(createHmac('sha256', sir).update(govde).digest('hex')); const gelen = Buffer.from(imza);
  return beklenen.length === gelen.length && timingSafeEqual(beklenen, gelen);
}

/** Sicilde kayıtlı firma (kurumsal telefon, firma personeli) ve sigorta (sigorta kullanıcısı, dosyadaki sigorta tarafı) numaralarında anons çalmaz, kayıt alınmaz. */
export async function numaraIstisnasi(db: Db, numara: string): Promise<'Firma Numarası' | 'Sigorta Numarası' | null> {
  const n = s10(numara); if (n.length < 10) return null;
  if ((await db.query(`SELECT 1 FROM kurulus WHERE ${son10('kurumsal_telefon')} = $1 UNION ALL SELECT 1 FROM firma_personeli WHERE ${son10('telefon')} = $1 LIMIT 1`, [n])).rowCount) return 'Firma Numarası';
  if ((await db.query(`SELECT 1 FROM sigorta_kullanici s JOIN kullanici_hesabi h ON h.kimlik = s.kullanici_ref WHERE ${son10('h.cep_telefonu')} = $1 UNION ALL SELECT 1 FROM dosya_tarafi WHERE taraf_rolu = 'Sigorta Şirketi' AND ${son10('telefon')} = $1 LIMIT 1`, [n])).rowCount) return 'Sigorta Numarası';
  return null;
}

/** Numara tek bir açık dosyanın (sigorta dışı) tarafıysa o dosya ve rol döner; birden çok dosyada çıkarsa Dosya Sorumlusu bağlar. */
export async function dosyaEslestir(db: Db, numara: string): Promise<{ dosya: string; rol: string } | null> {
  const r = (await db.query(`SELECT DISTINCT t.dosya_ref, t.taraf_rolu FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.aktif AND t.taraf_rolu <> 'Sigorta Şirketi' AND ${son10('t.telefon')} = $1 AND d.statu NOT IN ${KAPALI}`, [s10(numara)])).rows;
  return new Set(r.map((x) => x.dosya_ref)).size === 1 ? { dosya: r[0].dosya_ref, rol: r[0].taraf_rolu } : null;
}

type Olay = { olay?: string; cagriKimligi?: string; yon?: string; numara?: string; dahili?: string; referans?: string; zaman?: string; sureSn?: number; kayitAdresi?: string };
export type SantralYaniti = { kayit: boolean; anons: boolean; anonsMetni: string | null; karsilama?: typeof KARSILAMA; dilMenusu?: typeof DIL_MENUSU; anonsMetniEn?: string | null };

/** Kayıt dosyasını santralden indirip dosyaya Görüşme Ses Kaydı olarak bağlar. */
export async function kaydiBagla(db: Pool, cagri: string, getir: Getirici = fetch as unknown as Getirici, depo = new Depo()): Promise<string | null> {
  const c = (await db.query(`SELECT * FROM santral_cagri WHERE kimlik = $1`, [cagri])).rows[0];
  if (!c || !c.kayit_alinir || !c.dosya_ref || !c.kayit_adresi || c.ses_kaydi_ref) return null;
  const e = ortamOku();
  const r = await (getir as unknown as (a: string, s: object) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>)(c.kayit_adresi, { method: 'GET', headers: e.SANTRAL_ANAHTARI ? { authorization: e.SANTRAL_ANAHTARI } : {}, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Santral kaydı indirilemedi (${r.status})`);
  const al = await depo.al(Readable.from(Buffer.from(await r.arrayBuffer())), KAYIT_AZAMI); const anahtar = depo.yerlestir(al.yol, al.ozet);
  const uz = (/\.(mp3|wav|ogg|m4a)(?:\?|$)/i.exec(c.kayit_adresi)?.[1] ?? 'mp3').toLowerCase();
  const olusturan = c.kullanici_ref ?? (await db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [c.dosya_ref])).rows[0]?.dosya_sorumlusu_ref;
  if (!olusturan) return null;
  const { sistemBelgesiKaydet } = await import('./belge_arayuz.js'); const { sesKaydiEkle } = await import('./ses_kaydi.js');
  const zaman = new Date(c.baslangic);
  const { belge } = await sistemBelgesiKaydet(db, { ad: `Görüşme Ses Kaydı · ${zaman.toISOString().slice(0, 16).replace('T', ' ')}`, tur: 'Görüşme Ses Kaydı', bagTuru: 'Dosya', bagKimligi: c.dosya_ref, olusturan, dosyaAdi: `gorusme.${uz}`, uzanti: uz, boyut: al.boyut, ozet: al.ozet, anahtar });
  const sk = await sesKaydiEkle(db, { dosya: c.dosya_ref, belge, yon: c.yon, karsiTarafRolu: c.karsi_taraf_rolu ?? 'Belirsiz', zaman, anons: c.yon === 'Gelen', durduruldu: c.kayit_durduruldu, durdurmaZamani: c.kayit_durdurma_zamani, durduran: c.durduran_ref, olusturan });
  await db.query(`UPDATE santral_cagri SET ses_kaydi_ref = $2 WHERE kimlik = $1`, [cagri, sk]);
  return sk;
}

export async function santralOlayIsle(db: Pool, g: Olay, getir?: Getirici, depo?: Depo): Promise<SantralYaniti | { tamam: true }> {
  const yon = g.yon === 'Giden' ? 'Giden' : 'Gelen'; const numara = (g.numara ?? '').replace(/[^\d+]/g, '');
  if (g.olay === 'Başladı') {
    if (g.referans && UUID.test(g.referans)) {
      const c = (await db.query(`UPDATE santral_cagri SET cagri_kimligi = $2 WHERE kimlik = $1 AND cagri_kimligi IS NULL RETURNING kayit_alinir`, [g.referans, g.cagriKimligi ?? null])).rows[0];
      if (c) return { kayit: c.kayit_alinir, anons: false, anonsMetni: null };
    }
    const istisna = await numaraIstisnasi(db, numara); const es = istisna ? null : await dosyaEslestir(db, numara);
    const k = g.dahili ? (await db.query(`SELECT kullanici_ref FROM santral_dahili WHERE dahili = $1`, [g.dahili])).rows[0]?.kullanici_ref ?? null : null;
    await db.query(`INSERT INTO santral_cagri (cagri_kimligi, yon, numara, dahili, kullanici_ref, dosya_ref, karsi_taraf_rolu, kayit_alinir, istisna_nedeni, baslangic) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10::timestamptz, now())) ON CONFLICT (cagri_kimligi) DO NOTHING`,
      [g.cagriKimligi ?? null, yon, numara, g.dahili ?? null, k, es?.dosya ?? null, es?.rol ?? null, !istisna, istisna, g.zaman ?? null]);
    const anons = !istisna && yon === 'Gelen';
    return { kayit: !istisna, anons, anonsMetni: anons ? await kayitAnonsu(db, 'tr') : null, ...(yon === 'Gelen' ? { karsilama: KARSILAMA, dilMenusu: DIL_MENUSU, anonsMetniEn: anons ? await kayitAnonsu(db, 'en') : null } : {}) };
  }
  if (g.olay === 'Bitti' && g.cagriKimligi) {
    const c = (await db.query(`UPDATE santral_cagri SET bitis = coalesce($2::timestamptz, now()), sure_sn = $3, kayit_adresi = CASE WHEN kayit_alinir AND $4::text ~ '^https://' THEN $4 ELSE NULL END WHERE cagri_kimligi = $1 RETURNING kimlik`,
      [g.cagriKimligi, g.zaman ?? null, Number.isFinite(Number(g.sureSn)) ? Math.round(Number(g.sureSn)) : null, g.kayitAdresi ?? ''])).rows[0];
    if (c) await kaydiBagla(db, c.kimlik, getir, depo);
  }
  return { tamam: true };
}

/**
 * YG-525, YG-529: Kritik talep ve veri ihlali şüphesinde ilgilinin kurumsal telefonu santralin sesli arama (metin okuma) servisiyle aranır.
 * SANTRAL_SESLI_ARAMA_ADRESI ve SANTRAL_SESLI_ARAMA_SABLONU ({{numara}}, {{metin}}, {{referans}}) tanımlı değilse arama "Bağlantı Tanımsız" kaydedilir;
 * SMS ve sistem içi bildirim her durumda ayrıca gider. Aynı olayda aynı kişi bir kez aranır.
 */
export const SESLI_ARAMA_VARSAYILAN_GOVDE = '{"numara":"{{numara}}","metin":"{{metin}}","referans":"{{referans}}"}';
export async function sesliArama(db: Db, g: { olay: string; kullanicilar: string[]; metin: string }, getir: Getirici = fetch as unknown as Getirici): Promise<number> {
  const e = ortamOku(); let n = 0;
  for (const k of [...new Set(g.kullanicilar)]) {
    const h = (await db.query(`SELECT cep_telefonu FROM kullanici_hesabi WHERE kimlik = $1 AND hesap_durumu = 'Aktif'`, [k])).rows[0];
    if (!h?.cep_telefonu || (await db.query(`SELECT 1 FROM sesli_arama WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [g.olay, k])).rowCount) continue;
    let sonuc = 'Bağlantı Tanımsız'; let hata: string | null = null;
    if (e.SANTRAL_SESLI_ARAMA_ADRESI) {
      try { await saglayiciyaGonder(getir, e.SANTRAL_SESLI_ARAMA_ADRESI, e.SANTRAL_ANAHTARI, jsonSablonDoldur(e.SANTRAL_SESLI_ARAMA_SABLONU || SESLI_ARAMA_VARSAYILAN_GOVDE, { numara: String(h.cep_telefonu).replace(/[^\d+]/g, ''), metin: g.metin.slice(0, 300), referans: g.olay }), 'Santral'); sonuc = 'Arandı'; n++; }
      catch (x) { sonuc = 'Hata'; hata = (x as Error).message.slice(0, 300); }
    }
    await db.query(`INSERT INTO sesli_arama (olay_anahtari, kullanici_ref, numara, metin, sonuc, hata) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [g.olay, k, h.cep_telefonu, g.metin.slice(0, 300), sonuc, hata]);
  }
  return n;
}

export function santralYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  const BT = ['Bilgi İşlem Uzmanı'];

  s.register(async (w) => {
    w.addContentTypeParser('application/json', { parseAs: 'string' }, (_i, govde, bitti) => bitti(null, govde));
    w.post('/webhook/santral', async (i, y) => {
      const sir = ortamOku().SANTRAL_WEBHOOK_SIRRI; const govde = typeof i.body === 'string' ? i.body : '';
      if (!sir) return y.code(404).send({ hata: 'Kaynak tanımlı değil.' });
      const imza = i.headers['x-santral-imza'];
      if (!santralImzaDogrula(sir, Array.isArray(imza) ? imza[0] : imza, govde)) { await webhookReddiYaz(b.db, 'santral', 'İmza geçersiz', i.ip); return y.code(401).send({ hata: 'İmza geçersiz' }); }
      let g: Olay; try { g = JSON.parse(govde) as Olay; } catch { return y.code(400).send({ hata: 'Gövde geçersiz' }); }
      return santralOlayIsle(b.db, g, undefined, b.depo);
    });
  });

  /**
   * Netsantral Custom API modülü (NetGSM): IVR'da karşılama ve "For English, please press 9." çaldıktan sonra santral bu adresi çağırır
   * (arayan_no, santral_no, aranan_no, arama_id, tus_bilgisi ve paneldeki sabit değişken anahtar). Yanıt: result "1" kayıtlı akış (data: seçilen dilde kayıt anonsu),
   * result "2" firma veya sigorta numarası (kayıt anonsu yok, kayıtsız akış). Panelde 1 ve 2 dalı buna göre kurulur (V-1298).
   */
  const ivr = async (g: Record<string, string | undefined>, ip: string) => {
    const k = ortamOku().NETSANTRAL_IVR_ANAHTARI;
    if (!k || g.anahtar !== k) { await webhookReddiYaz(b.db, 'netsantral', 'Anahtar geçersiz', ip); return null; }
    const numara = String(g.arayan_no ?? '').replace(/\D/g, ''); if (!numara || !g.arama_id) return { status: 'success', result: '1', data: await kayitAnonsu(b.db, 'tr') };
    const y = await santralOlayIsle(b.db, { olay: 'Başladı', cagriKimligi: `netsantral:${g.arama_id}`, yon: 'Gelen', numara: numara.startsWith('0') ? `+90${numara.slice(1)}` : numara }) as SantralYaniti;
    if (!y.kayit) return { status: 'success', result: '2', data: '' };
    return { status: 'success', result: '1', data: await kayitAnonsu(b.db, g.tus_bilgisi === '9' ? 'en' : 'tr') };
  };
  s.get('/webhook/netsantral-ivr', async (i, y) => { const r = await ivr(i.query as Record<string, string>, i.ip); return r ?? y.code(401).send({ status: 'error' }); });
  s.post('/webhook/netsantral-ivr', async (i, y) => { const r = await ivr({ ...(i.query as Record<string, string>), ...((i.body ?? {}) as Record<string, string>) }, i.ip); return r ?? y.code(401).send({ status: 'error' }); });

  // YG-263: Acil Çağrı Aç ekranı son 30 dakikadaki gelen aramanın numarasını ve saatini alır.
  s.get('/santral/son-gelen-aramalar', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    return (await b.db.query(`SELECT c.kimlik, c.numara, c.baslangic, c.bitis, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM santral_cagri c LEFT JOIN dosya d ON d.kimlik = c.dosya_ref WHERE c.yon = 'Gelen' AND c.baslangic > now() - interval '30 minutes' ORDER BY c.baslangic DESC LIMIT 10`)).rows;
  });
  // Kullanıcının süren ve son görüşmeleri; dosyası belirsiz kayıtlı görüşmeler Dosya Sorumlusunca bağlanır.
  s.get('/santral/gorusmelerim', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    return (await b.db.query(`SELECT c.kimlik, c.yon, c.numara, c.baslangic, c.bitis, c.kayit_alinir, c.istisna_nedeni, c.kayit_durduruldu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, c.ses_kaydi_ref IS NOT NULL kayit_bagli FROM santral_cagri c LEFT JOIN dosya d ON d.kimlik = c.dosya_ref
      WHERE c.kullanici_ref = $1 AND c.baslangic > now() - interval '7 days' ORDER BY c.baslangic DESC LIMIT 30`, [o.kullanici])).rows;
  });

  // YG-1510, YG-1520: karşı taraf itiraz ederse görüşme sürerken kayıt santralde durdurulur; görüşme sürer, kayda "durduruldu (itiraz)" işlenir.
  s.post('/santral/cagri/:id/kaydi-durdur', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const c = (await b.db.query(`SELECT kimlik, cagri_kimligi, kullanici_ref, kayit_alinir, kayit_durduruldu, bitis FROM santral_cagri WHERE kimlik = $1`, [id])).rows[0];
    const nobetci = await (await import('./acil.js')).nobetci(b.db, 'Dosya Sorumlusu');
    if (!c || (c.kullanici_ref !== o.kullanici && nobetci !== o.kullanici)) return yok(y);
    if (!c.kayit_alinir || c.kayit_durduruldu) return y.code(409).send({ hata: 'Bu görüşmede süren kayıt yoktur.' });
    if (c.bitis) return y.code(409).send({ hata: 'Görüşme bitmiştir.' });
    const e = ortamOku();
    if (e.SANTRAL_DURDUR_ADRESI && c.cagri_kimligi) await saglayiciyaGonder(fetch as unknown as Getirici, e.SANTRAL_DURDUR_ADRESI, e.SANTRAL_ANAHTARI, jsonSablonDoldur(e.SANTRAL_DURDUR_SABLONU || DURDUR_VARSAYILAN_GOVDE, { cagriKimligi: c.cagri_kimligi }), 'Santral');
    await b.db.query(`UPDATE santral_cagri SET kayit_durduruldu = true, kayit_durdurma_zamani = now(), durduran_ref = $2 WHERE kimlik = $1`, [id, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kayıt durduruldu (itiraz)', nesneTuru: 'santral_cagri', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Kayıt durduruldu (itiraz)' };
  });

  // YG-1665, YG-1686: dosyadaki kişiyi kurumsal santralden arama; dosyaya atanmış rol (Kalite Uzmanı dahil) arar, görüşme ve kayıt dosyaya bağlanır.
  s.post('/dosya/:id/santral-cagri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { taraf } = (i.body ?? {}) as { taraf?: string };
    if (!UUID.test(id) || !taraf || !UUID.test(taraf) || o.grup !== 'LGM İç Rolü' || !(await (await import('./dosya.js')).dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const t = (await b.db.query(`SELECT telefon, taraf_rolu FROM dosya_tarafi WHERE kimlik = $1 AND dosya_ref = $2 AND aktif`, [taraf, id])).rows[0];
    if (!t?.telefon) return y.code(400).send({ hata: 'Kişinin telefon numarası kayıtlı değildir.' });
    const e = ortamOku(); if (!e.SANTRAL_ARAMA_ADRESI) return y.code(409).send({ hata: 'Kurumsal santral bağlantısı tanımlı değildir; aramayı kurumsal hattan yapınız.' });
    const dahili = (await b.db.query(`SELECT dahili FROM santral_dahili WHERE kullanici_ref = $1`, [o.kullanici])).rows[0]?.dahili as string | undefined;
    if (!dahili) return y.code(409).send({ hata: 'Santral dahili numaranız tanımlı değildir; Ticari İşler Direktörlüğüne başvurunuz.' });
    const istisna = await numaraIstisnasi(b.db, t.telefon);
    const c = (await b.db.query(`INSERT INTO santral_cagri (yon, numara, dahili, kullanici_ref, dosya_ref, karsi_taraf_rolu, kayit_alinir, istisna_nedeni) VALUES ('Giden',$1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`,
      [String(t.telefon).replace(/[^\d+]/g, ''), dahili, o.kullanici, id, t.taraf_rolu, !istisna, istisna])).rows[0].kimlik as string;
    await saglayiciyaGonder(fetch as unknown as Getirici, e.SANTRAL_ARAMA_ADRESI, e.SANTRAL_ANAHTARI, jsonSablonDoldur(e.SANTRAL_ARAMA_SABLONU || ARAMA_VARSAYILAN_GOVDE, { dahili, numara: String(t.telefon).replace(/[^\d+]/g, ''), referans: c, kayit: istisna ? 'hayir' : 'evet' }), 'Santral');
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Santral Araması', nesneTuru: 'santral_cagri', nesneKimligi: c, yeni: { dosya: id, rol: t.taraf_rolu }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: c, kayit: !istisna };
  });

  // Dosyası belirsiz kayıtlı görüşmeyi Dosya Sorumlusu kendi dosyasına bağlar; kayıt dosyaya eklenir.
  s.post('/santral/cagri/:id/dosya', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { dosyaNo } = (i.body ?? {}) as { dosyaNo?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const d = (await b.db.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1 AND dosya_sorumlusu_ref = $2`, [dosyaNo?.trim() ?? '', o.kullanici])).rows[0];
    if (!d) return y.code(400).send({ hata: 'Sorumlusu olduğunuz dosyanın numarasını yazınız.' });
    const r = await b.db.query(`UPDATE santral_cagri SET dosya_ref = $2, karsi_taraf_rolu = coalesce(karsi_taraf_rolu, 'Belirsiz') WHERE kimlik = $1 AND dosya_ref IS NULL AND kayit_alinir AND (kullanici_ref = $3 OR kullanici_ref IS NULL) RETURNING kimlik`, [id, d.kimlik, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Görüşme dosyaya bağlanmıştır veya bağlanamaz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Görüşme Dosyaya Bağlandı', nesneTuru: 'santral_cagri', nesneKimligi: id, yeni: { dosya: d.kimlik }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sesKaydi: await kaydiBagla(b.db, id, undefined, b.depo) };
  });
  s.get('/santral/dosyasiz-gorusmeler', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    return (await b.db.query(`SELECT kimlik, yon, numara, baslangic, sure_sn FROM santral_cagri WHERE dosya_ref IS NULL AND kayit_alinir AND bitis IS NOT NULL AND baslangic > now() - interval '7 days' AND (kullanici_ref = $1 OR kullanici_ref IS NULL) ORDER BY baslangic DESC LIMIT 50`, [i.oturum!.kullanici])).rows;
  });

  // YG-1553: kayıtsız numaradan gelen telefon görüşmesinden tek adımda Gelen Talep; hasar içerikliyse doğrudan Operasyona (mesai dışında nöbetçi Dosya Sorumlusuna da).
  s.post('/santral/cagri/:id/gelen-talep', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { adSoyad?: string; ozet?: string; hasar?: boolean };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const c = (await b.db.query(`SELECT kimlik, numara, dosya_ref, yon FROM santral_cagri WHERE kimlik = $1 AND (kullanici_ref = $2 OR kullanici_ref IS NULL)`, [id, o.kullanici])).rows[0];
    if (!c || c.dosya_ref || c.yon !== 'Gelen') return yok(y);
    if ((g.ozet?.trim().length ?? 0) < 5) return y.code(400).send({ hata: 'Görüşmenin özetini yazınız.' });
    const t = await (await import('./gelen_talep.js')).kanaldanGelenTalep(b.db, { kanal: 'Telefon', telefon: c.numara, adSoyad: g.adSoyad?.trim() || c.numara, mesaj: g.ozet!.trim(), hasar: Boolean(g.hasar) });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Telefon Görüşmesinden Gelen Talep', nesneTuru: 'santral_cagri', nesneKimligi: id, yeni: t, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return t;
  });

  // Dahili numaralar Bilgi İşlem rollerince tanımlanır.
  s.get('/santral/dahililer', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, BT))) return yok(y);
    return { dahililer: (await b.db.query(`SELECT d.kullanici_ref, h.ad_soyad, d.dahili FROM santral_dahili d JOIN kullanici_hesabi h ON h.kimlik = d.kullanici_ref ORDER BY d.dahili`)).rows,
      kisiler: (await b.db.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif' AND ${onizlemeDegil('kimlik')} ORDER BY ad_soyad`)).rows };
  });
  s.post('/santral/dahili', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kullanici?: string; dahili?: string };
    if (!(await rolVar(o.kullanici, BT))) return yok(y);
    if (!g.kullanici || !/^\d{2,8}$/.test(g.dahili ?? '')) return y.code(400).send({ hata: 'Kişi ve 2-8 haneli dahili numara zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM santral_dahili WHERE dahili = $1 AND kullanici_ref <> $2`, [g.dahili, g.kullanici])).rowCount) return y.code(409).send({ hata: 'Bu dahili başka kişiye tanımlıdır.' });
    await b.db.query(`INSERT INTO santral_dahili (kullanici_ref, dahili, giren_ref) VALUES ($1,$2,$3) ON CONFLICT (kullanici_ref) DO UPDATE SET dahili = EXCLUDED.dahili, giren_ref = EXCLUDED.giren_ref, zaman = now()`, [g.kullanici, g.dahili, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Santral Dahilisi', nesneTuru: 'santral_dahili', nesneKimligi: g.kullanici, yeni: { dahili: g.dahili }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
