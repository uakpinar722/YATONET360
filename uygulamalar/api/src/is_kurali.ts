import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { MESLEKI, sureAdimi } from './onay_sure.js';
import { kullaniciNiteligi, makamLimiti, PARASAL_SIRA } from './onay_yetkisi.js';
import { anahtarla } from './yat.js';

type Db = Pool | PoolClient;

/**
 * YG-1366: iş kuralları katmanı. Her kayıt türünün durum geçişleri, Beklemede işareti, onay limitleri, süre sayaçları ve üst kademeye geçiş
 * kuralları buradan okunur; uç noktalar ve ekranlar kuralı kendileri yeniden yazmaz. Kaynaklar: Durum Sözlüğü (durum_sozlugu), bekleme nedeni
 * değer listesi (LST_BEKLEME_NEDENI), onay yetkisi (onay_yetkisi.ts) ve onay süre parametreleri (onay_sure.ts). Bağlayıcı kural sunucudadır;
 * ekran yalnız önceden bilgi vermek için /is-kurali/denetle çağırır.
 */

/** Kural ihlali: uç noktada 409 olarak döner, işlem geri alınır. */
export class KuralHatasi extends Error {
  statusCode = 409;
  constructor(mesaj: string) { super(mesaj); this.name = 'KuralHatasi'; }
}

export interface GecisSonucu { izinli: boolean; hatalar: string[]; uyarilar: string[]; sureDurur: boolean; bildirim: string | null; yetkiliRol: string | null }

/** Durum Sözlüğü'ne göre geçiş denetimi: izinli geçiş, zorunlu açıklama, yetkili rol (uyarı), süre durması ve otomatik bildirim. */
export async function gecisDenetle(db: Db, g: { kayitTuru: string; eski: string; yeni: string; aciklama?: string | null; kullanici?: string | null }): Promise<GecisSonucu> {
  const s: GecisSonucu = { izinli: true, hatalar: [], uyarilar: [], sureDurur: false, bildirim: null, yetkiliRol: null };
  if (g.eski === g.yeni) return s;
  const satir = (await db.query(`SELECT durum, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, yetkili_rol FROM durum_sozlugu WHERE kayit_turu = $1 AND durum = ANY($2::text[])`, [g.kayitTuru, [g.eski, g.yeni]])).rows;
  const eski = satir.find((x) => x.durum === g.eski); const yeni = satir.find((x) => x.durum === g.yeni);
  if (!eski) s.uyarilar.push(`"${g.eski}" durumu ${g.kayitTuru} için Durum Sözlüğü'nde tanımlı değildir; geçiş denetlenemedi.`);
  else if (!(eski.izinli_gecisler as string[] ?? []).includes(g.yeni)) s.hatalar.push(`"${g.eski}" durumundan "${g.yeni}" durumuna geçiş Durum Sözlüğü'nde izinli değildir. İzinli geçişler: ${(eski.izinli_gecisler as string[] ?? []).join(', ') || 'yok'}.`);
  if (yeni) {
    if (yeni.zorunlu_aciklama && !g.aciklama?.trim()) s.hatalar.push(`"${g.yeni}" durumuna geçişte açıklama zorunludur.`);
    s.sureDurur = Boolean(yeni.sure_durur); s.bildirim = yeni.otomatik_bildirim ?? null; s.yetkiliRol = yeni.yetkili_rol ?? null;
    if (g.kullanici && yeni.yetkili_rol && yeni.yetkili_rol !== 'Sistem'
      && !(await db.query(`SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2 LIMIT 1`, [g.kullanici, yeni.yetkili_rol])).rowCount)
      s.uyarilar.push(`Durum Sözlüğü'ne göre "${g.yeni}" durumu için yetkili rol: ${yeni.yetkili_rol}.`);
  }
  s.izinli = s.hatalar.length === 0;
  return s;
}

/** Geçiş izinli değilse KuralHatasi fırlatır; durum değiştiren sunucu işlevleri kaydı yazmadan önce bunu çağırır. */
export async function gecisZorla(db: Db, g: Parameters<typeof gecisDenetle>[1]): Promise<GecisSonucu> {
  const s = await gecisDenetle(db, g);
  if (!s.izinli) throw new KuralHatasi(s.hatalar.join(' '));
  return s;
}

/** YG-046, YG-068: Beklemede işaretinin LGM süre sayacını durdurup durdurmadığı. İş emrine konan işaret dosya sayacını etkilemez; Parça nedeni yalnız tedarikçi kaynaklı gecikmede durdurur. */
export function beklemedeSayacDurur(g: { neden: string; nedenAciklamasi: string; isEmri?: boolean; tedarikciKaynakli?: boolean }): boolean {
  if (g.isEmri) return false;
  if (g.nedenAciklamasi.includes('sayaç işler')) return false;
  return g.neden === 'Parça' ? Boolean(g.tedarikciKaynakli) : true;
}

export async function beklemedeKurallari(db: Db) {
  return (await db.query(`SELECT deger, aciklama FROM deger_listesi WHERE liste_kodu = 'LST_BEKLEME_NEDENI' ORDER BY sira NULLS LAST, deger`)).rows.map((r) => ({
    neden: r.deger as string,
    sayac: r.deger === 'Parça' ? 'Yalnız tedarikçi kaynaklı gecikmede durur' : beklemedeSayacDurur({ neden: r.deger, nedenAciklamasi: r.aciklama }) ? 'Durur' : 'İşler',
    kosul: 'Kanıt belgesi, dosya ekibinden sorumlu ve bugünden sonraki hedef tarih zorunlu',
    sayaciDurduran: 'Dosya Sorumlusu, dosyanın Operasyon Yöneticisi veya Operasyon Müdürü',
  }));
}

/** YAP-2: tutarı onaylayabilecek ilk makam; kullanıcının kendi limiti yetiyorsa kendisi. */
export async function limitDenetle(db: Db, kullanici: string, tutarEur: number) {
  const nit = await kullaniciNiteligi(db, kullanici);
  const kendi = nit.filter((n) => n.kaynak !== 'Parasal Yetki Yok').map((n) => ({ rol: n.rol, limit: n.kaynak === 'Limitsiz' ? Infinity : n.limitEur ?? 0 })).sort((a, b) => b.limit - a.limit)[0];
  if (kendi && kendi.limit >= tutarEur) return { yeterli: true, rol: kendi.rol, limitEur: Number.isFinite(kendi.limit) ? kendi.limit : null, makam: kendi.rol };
  let makam: string = 'CEO';
  for (const r of PARASAL_SIRA) { const l = await makamLimiti(db, r); if (l === null || l >= tutarEur) { makam = r; break; } }
  return { yeterli: false, rol: kendi?.rol ?? null, limitEur: kendi && Number.isFinite(kendi.limit) ? kendi.limit : null, makam };
}

const ONCELIK: Record<string, string> = { Kritik: 'onay_sure_dk_kritik', Yüksek: 'onay_sure_dk_yuksek', Normal: 'onay_sure_dk_normal', Planlı: 'onay_sure_dk_planli' };

/** YG-172: önceliğe göre onay süresi ve adımları; adım dakikaları sureAdimi ile aynı kuraldan türetilir. */
export async function eskalasyonPlani(db: Db) {
  const par = new Map((await db.query(`SELECT kod, deger FROM sistem_parametresi WHERE kod = ANY($1::text[])`, [Object.values(ONCELIK)])).rows.map((r) => [r.kod as string, Number(r.deger)]));
  return Object.entries(ONCELIK).filter(([, k]) => par.has(k)).map(([oncelik, k]) => {
    const sure = par.get(k)!; const adimlar: { adim: string; dakika: number }[] = [];
    for (let dk = 0; dk <= sure + 60; dk++) { const a = sureAdimi(oncelik, dk, sure); if (a && !adimlar.some((x) => x.adim === a)) adimlar.push({ adim: a, dakika: dk }); }
    return { oncelik, onaySuresiDk: sure, adimlar };
  });
}

/**
 * YG-537: bir iş türünün hedef süresi, duraklama nedenleri, uyarı, eskalasyon ve vekâlet kuralı tek kuralda. Onay işinde süre makam başına
 * işler (YG-172), görevde hedef zamandan sonra sorumluya ve eskalasyon süresi sonunda karar merciine gider (YG-1361). Türe özgü eşik
 * Görev Türü Eşikleri'nden, yoksa öncelik parametresinden gelir; değer uydurulmaz.
 */
export async function isTuruKurali(db: Db, tur: string, oncelik = 'Normal') {
  const e = (await db.query(`SELECT onay_sure_dk, uyari_once_dk, eskalasyon_saat, gerekce FROM gorev_turu_esigi WHERE tur = $1`, [tur])).rows[0];
  const par = anahtarla(ONCELIK, oncelik) ? (await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [anahtarla(ONCELIK, oncelik)])).rows[0]?.deger : undefined;
  const sureDk = e?.onay_sure_dk ?? (par !== undefined ? Number(par) : null);
  const uyariOnceDk = e?.uyari_once_dk ?? (oncelik === 'Kritik' ? 10 : 30);
  const mesleki = MESLEKI.has(tur);
  return {
    tur, oncelik, kaynak: e ? 'Görev Türü Eşiği' : 'Öncelik Parametresi', esikGerekcesi: e?.gerekce ?? null,
    onay: {
      hedefSureDk: sureDk, uyariOnceDk,
      adimlar: sureDk === null ? [] : [
        { adim: 'Uyarı', dakika: Math.max(0, sureDk - uyariOnceDk), alici: 'Makam' },
        { adim: 'Süre Doldu', dakika: sureDk, alici: 'Makam; üst makama bilgi' },
        { adim: mesleki ? 'Yeniden Uyarı' : 'Üst Kademeye Geçti', dakika: sureDk + 60, alici: mesleki ? 'Makam (mesleki karar üst kademeye geçmez)' : 'Üst makam' },
      ],
    },
    gorev: { eskalasyonSaat: Number(e?.eskalasyon_saat ?? 24), adimlar: [{ adim: 'Süre Doldu', saat: 0, alici: 'Görev sorumlusu' }, { adim: 'Karar Merciine Bildirim', saat: Number(e?.eskalasyon_saat ?? 24), alici: 'Sorumlu rolün onay makamı' }] },
    duraklama: { nedenler: await beklemedeKurallari(db), olaganustu: 'Olağanüstü Olay Döneminde tüm süreler askıdadır.' },
    iade: 'Makam gerekçeyle iade eder: iş önceki bir onay kademesine ya da hazırlayana döner; yeniden gönderilince zincir baştan başlar ve makam süresi yeniden işler.',
    vekalet: 'Rolün asıl sahibi vekâletteyse iş ve süre bildirimleri vekile gider; yalnız hazırlık vekâletinde karar GMY’de, GMY yoksa CEO’dadır.',
  };
}

export function isKuraliYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  s.get('/is-kurali/is-turu/:tur', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const { tur } = i.params as { tur: string }; const { oncelik } = i.query as { oncelik?: string };
    if (oncelik && !anahtarla(ONCELIK, oncelik)) return y.code(400).send({ hata: 'Öncelik Kritik, Yüksek, Normal veya Planlı olmalıdır.' });
    return isTuruKurali(b.db, tur, oncelik ?? 'Normal');
  });
  s.get('/is-kurali/:kayitTuru', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const { kayitTuru } = i.params as { kayitTuru: string };
    const durumlar = (await b.db.query(`SELECT durum, is_anlami, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, yetkili_rol FROM durum_sozlugu WHERE kayit_turu = $1 ORDER BY durum`, [kayitTuru])).rows
      .map((r) => ({ durum: r.durum, anlam: r.is_anlami, izinliGecisler: r.izinli_gecisler ?? [], zorunluAciklama: r.zorunlu_aciklama, sureDurur: r.sure_durur, bildirim: r.otomatik_bildirim, yetkiliRol: r.yetkili_rol }));
    if (!durumlar.length) return y.code(404).send({ hata: 'Bu kayıt türü için Durum Sözlüğü tanımı yoktur.' });
    const limitler = []; for (const r of PARASAL_SIRA) limitler.push({ makam: r, limitEur: await makamLimiti(b.db, r) });
    return { kayitTuru, durumlar, beklemede: kayitTuru === 'dosya' ? await beklemedeKurallari(b.db) : [], limitler, eskalasyon: await eskalasyonPlani(b.db) };
  });
  // Ekran kaydetmeden önce sorar; aynı denetim kayıtta sunucuda yeniden yapılır.
  s.post('/is-kurali/denetle', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kayitTuru?: string; eski?: string; yeni?: string; aciklama?: string; tutarEur?: number; tutar?: number; paraBirimi?: string; tarih?: string };
    if (o.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!g.kayitTuru || !g.eski || !g.yeni) return y.code(400).send({ hata: 'Kayıt türü, mevcut durum ve yeni durum zorunludur.' });
    const gecis = await gecisDenetle(b.db, { kayitTuru: g.kayitTuru, eski: g.eski, yeni: g.yeni, aciklama: g.aciklama, kullanici: o.kullanici });
    // YG-825: limitler EUR ve KDV hariçtir; başka para birimindeki tutar işlem tarihindeki TCMB satış kuruyla (TL üzerinden çapraz) EUR'ya çevrilir.
    let tutarEur = typeof g.tutarEur === 'number' ? g.tutarEur : null; let cevrim: { tutar: number; paraBirimi: string; eur: number; kurTarihi: string } | null = null;
    if (typeof g.tutar === 'number' && g.tutar > 0 && g.paraBirimi && g.paraBirimi !== 'EUR') {
      if (!['TL', 'USD', 'GBP'].includes(g.paraBirimi)) return y.code(400).send({ hata: 'Para birimi EUR, TL, USD veya GBP olmalıdır.' });
      const { eurCevir, kurGetir } = await import('./doviz.js'); const tarih = g.tarih && /^\d{4}-\d{2}-\d{2}$/.test(g.tarih) ? g.tarih : new Date().toISOString().slice(0, 10);
      const eur = await eurCevir(b.db, g.tutar, g.paraBirimi, tarih);
      if (eur === null) return y.code(409).send({ hata: 'Bu tarih için TCMB kuru bulunamadı; tutar EUR karşılığına çevrilemedi.' });
      tutarEur = eur; cevrim = { tutar: g.tutar, paraBirimi: g.paraBirimi, eur, kurTarihi: (await kurGetir(b.db, 'EUR', tarih))!.tarih };
    } else if (typeof g.tutar === 'number' && g.tutar > 0) tutarEur = g.tutar;
    const limit = tutarEur !== null && tutarEur > 0 ? await limitDenetle(b.db, o.kullanici, tutarEur) : null;
    return { ...gecis, limit, cevrim };
  });
}
