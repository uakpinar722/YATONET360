import type { Depo, Tarayici } from './depo.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { eksikAdimlar } from './adimlar.js';
import { cihazDenetle } from './cihaz.js';
import { COOKIE_ADI, KURAL } from './ayarlar.js';
import { istekBaglami, izYaz } from './denetim.js';
import { coz, ozet, rastgeleBelirtec, sifrele, totpDogrula, totpGizliUret } from './kripto.js';
import { parolaDogrula, parolaKuraliHatasi, parolaOzetle, sahteDogrula } from './parola.js';
import type { EpostaGonderici, SmsGonderici } from './sms.js';
import { islemde } from './vt.js';
import { istanbulBugun } from './yat.js';
import { hatirlananCihazAc, hatirlananCihazGecerli, hatirlananCihazlariIptal } from './kimlik_arayuz.js';
const UUID_DESEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Baglam { db: Pool; sms: SmsGonderici; eposta: EpostaGonderici; anahtar: string; guvenliCerez: boolean; webAdresi: string; depo?: Depo; tarayici?: Tarayici; whatsapp?: import('./whatsapp_gonderici.js').WhatsappGonderici | null }

const UYGULAMA = 'Doğrulama uygulaması (6 haneli kod)';
const HATALI = 'E-posta/telefon veya parola hatalı. 5 hatalı denemede hesap 15 dakika bekletilir.';
const KOD_HATALI = 'Doğrulama kodu hatalı veya süresi dolmuş.';

export interface OturumBilgi {
  oturum: string; kullanici: string; asama: string; ayricalikli: boolean; adSoyad: string | null; grup: string; adres: string;
}

declare module 'fastify' { interface FastifyRequest { oturum?: OturumBilgi } }

/** YG-1155: 5 hatada 15 dakika; her ek 5 hatada iki katı, en çok 24 saat. */
export function beklemeDakikasi(hataSayisi: number): number | null {
  if (hataSayisi === 0 || hataSayisi % KURAL.beklemeDenemeSayisi !== 0) return null;
  const kat = hataSayisi / KURAL.beklemeDenemeSayisi - 1;
  return Math.min(KURAL.ilkBeklemeDk * 2 ** kat, KURAL.azamiBeklemeDk);
}

/** Bireysel müşteri her zaman SMS kullanır. Kurumsal kullanıcı uygulamayı kullanamazsa SMS isteyebilir. LGM personeli ve ayrıcalıklı hesap isteyemez (YG-1006, YG-1150). */
export function smsAcikMi(h: { kullanici_grubu: string; ayricalikli_mi: boolean }) {
  return !h.ayricalikli_mi && h.kullanici_grubu !== 'LGM İç Rolü' && h.kullanici_grubu !== 'Sistem/Hizmet Hesabı';
}

export function kimlikNormalle(k: string): { eposta?: string; telefon?: string } {
  const s = (k ?? '').trim();
  if (s.includes('@')) return { eposta: s.toLocaleLowerCase('en-US') };
  const r = s.replace(/[\s()-]/g, '');
  if (/^0\d{10}$/.test(r)) return { telefon: '+90' + r.slice(1) };
  if (/^\+\d{8,15}$/.test(r)) return { telefon: r };
  return {};
}

/** BH-1 (CEO 14.12.2026): hatırlanan cihaz çerezi; httpOnly, 30 gün. */
export const HATIRLA_COOKIE = 'yatonet_hatirla';
export function cerezYaz(y: FastifyReply, b: Baglam, belirtec: string) {
  y.setCookie(COOKIE_ADI, belirtec, { path: '/', httpOnly: true, sameSite: 'strict', secure: b.guvenliCerez });
}

export const denemeOrtami = () => process.env.YATONET_ORTAM !== 'uretim' && (process.env.DENEME_GIRIS_KODU ?? '').length >= 8;

export async function oturumKapat(b: Baglam, oturum: string, neden: string) {
  await b.db.query(`UPDATE oturum SET bitis_zamani = now(), bitis_nedeni = $2 WHERE kimlik = $1 AND bitis_zamani IS NULL`, [oturum, neden]);
}

/** Oturumu okur, hareketsizlik ve azami süreyi her istekte sunucuda uygular (YG-1113, YG-1153). */
async function oturumCoz(b: Baglam, i: FastifyRequest): Promise<OturumBilgi | null> {
  const belirtec = i.cookies[COOKIE_ADI];
  if (!belirtec) return null;
  const { rows } = await b.db.query(
    `SELECT o.kimlik, o.kullanici_ref, o.asama, o.son_islem_zamani, o.azami_bitis_zamani, k.ayricalikli_mi, k.ad_soyad, k.kullanici_grubu, k.hesap_durumu, k.erisim_bitis
       FROM oturum o JOIN kullanici_hesabi k ON k.kimlik = o.kullanici_ref
      WHERE o.belirtec_ozeti = $1 AND o.bitis_zamani IS NULL`, [ozet(belirtec)]);
  const o = rows[0];
  if (!o) return null;
  const simdi = Date.now();
  const hareketsiz = (o.ayricalikli_mi ? KURAL.ayricalikliHareketsizlikDk : KURAL.hareketsizlikDk) * 60_000;
  let neden: string | null = null;
  if (simdi > new Date(o.azami_bitis_zamani).getTime()) neden = 'Azami süre';
  // CEO 16.12.2026: deneme çalışmalarında (deneme girişi açık, üretim dışı) 30 dakikalık hareketsizlik kapanması uygulanmaz; gerçek programda uygulanır.
  else if (!denemeOrtami() && simdi - new Date(o.son_islem_zamani).getTime() > hareketsiz) neden = 'Hareketsizlik';
  else if (o.hesap_durumu !== 'Aktif') neden = 'Güvenlik sınırlaması';
  if (neden) {
    await oturumKapat(b, o.kimlik, neden);
    await izYaz(b.db, { aktor: o.kullanici_ref, oturum: o.kimlik, eylem: 'Oturum Kapandı', sonuc: 'Başarılı', gerekce: neden, adres: i.ip, iliski: i.id });
    return null;
  }
  await b.db.query(`UPDATE oturum SET son_islem_zamani = now() WHERE kimlik = $1`, [o.kimlik]);
  return { oturum: o.kimlik, kullanici: o.kullanici_ref, asama: o.asama, ayricalikli: o.ayricalikli_mi, adSoyad: o.ad_soyad, grup: o.kullanici_grubu, adres: i.ip };
}

/** adimSerbest: ilk giriş adımları tamamlanmadan da açık olan yollar. Diğer yollar koşullar ve aydınlatma bitmeden çalışmaz (YG-1205, YG-1217). */
export function tamOturumGerekli(b: Baglam, adimSerbest = false) {
  return async (i: FastifyRequest, y: FastifyReply) => {
    const o = await oturumCoz(b, i);
    if (!o || o.asama !== 'Tamam') return y.code(401).send({ hata: 'Oturumunuz sona ermiştir; yeniden giriş yapınız.' });
    i.oturum = o; { const st = istekBaglami.getStore(); if (st) st.aktor = o.kullanici; }
    if (!adimSerbest) {
      const eksik = await eksikAdimlar(b.db, o.kullanici);
      if (eksik.length) return y.code(428).send({ hata: 'Devam etmeden önce ilk giriş adımlarını tamamlayınız.', eksik });
    }
  };
}

/** YG-1157: deneme sınırı aşımı ve hesap bekletmesi güvenlik ekibine (Bilgi İşlem Uzmanı) bildirilir; aynı olay bir kez bildirilir. */
export async function guvenlikEkibineBildir(db: Pool, olay: string, baslik: string, ozet: string) {
  const { bildir } = await import('./bildirim.js');
  const kisiler = await (await import('./makam.js')).rolAlicilari(db, ['Bilgi İşlem Uzmanı']); // DNT-19c: vekil de alır
  if (kisiler.length) await bildir(db, { olay, kullanicilar: kisiler, baslik, ozet, oncelik: 'Yüksek' });
}
/**
 * YG-1157: olağan dışı konum. Konum servisi kullanılmadan, girişin geldiği ağ (IPv4 /24, IPv6 /48) kişinin son 90 gündeki başarılı girişleriyle karşılaştırılır.
 * Daha önce başarılı girişi olan kişi hiç görülmemiş bir ağdan girince güvenlik ekibi ve kişinin kendisi bilgilendirilir; olay denetim izine yazılır.
 * Ayrıcalıklı hesapta yeni cihaz zaten onaya bağlıdır (cihaz.ts). Aynı ağ için bildirim günde bir kez gider.
 */
export const agAnahtari = (ip: string): string => {
  const a = ip.replace(/^::ffff:/i, '').trim();
  if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return a.split('.').slice(0, 3).join('.') + '.0/24';
  const p = a.split(':'); return p.length > 2 ? `${p.slice(0, 3).join(':')}::/48` : a;
};
export async function olaganDisiAgDenetle(db: Pool, kullanici: string, adSoyad: string, ip: string): Promise<boolean> {
  const ag = agAnahtari(ip);
  const onceki = (await db.query(`SELECT DISTINCT kaynak_adres FROM denetim_izi WHERE aktor_ref = $1 AND eylem = 'Giriş' AND sonuc = 'Başarılı' AND kaynak_adres IS NOT NULL AND olusturma_zamani > now() - interval '90 days' AND olusturma_zamani < now() - interval '1 second'`, [kullanici])).rows.map((r) => agAnahtari(r.kaynak_adres as string));
  if (!onceki.length || onceki.includes(ag)) return false;
  await izYaz(db, { aktor: kullanici, eylem: 'Olağan Dışı Ağdan Giriş', sonuc: 'Başarılı', adres: ip, gerekce: `Son 90 günde görülmeyen ağ: ${ag}` });
  const gun = istanbulBugun();
  await guvenlikEkibineBildir(db, `guvenlik-ag:${kullanici}:${ag}:${gun}`, '⚠ Olağan Dışı Ağdan Giriş', `${adSoyad} son 90 günde görülmeyen bir ağdan (${ag}) giriş yaptı. Kullanıcıyla teyit ediniz.`);
  const { bildir } = await import('./bildirim.js');
  await bildir(db, { olay: `kendi-ag:${kullanici}:${ag}:${gun}`, kullanicilar: [kullanici], baslik: 'Hesabınıza yeni bir ağdan giriş yapıldı', ozet: 'Bu giriş size ait değilse parolanızı değiştirip Bilgi İşlem Uzmanına bildirmenizi rica ederiz.', oncelik: 'Yüksek' });
  return true;
}
/**
 * DNT-37 (YG-1155): deneme hakkı parola veya kod denetiminden önce tek sorguda alınır; eşiğe gelen denemede bekletme aynı sorguda konur.
 * Böylece aynı anda gönderilen denemeler beş hata sınırını aşamaz. Parola ve kod denemeleri aynı sayaçtadır. Hesap bekletmedeyse null döner.
 */
type Hak = { n: number; dk: number | null };
async function hakAl(b: Baglam, kullanici: string): Promise<Hak | null> {
  const r = (await b.db.query(`UPDATE kullanici_hesabi SET basarisiz_giris_sayisi = basarisiz_giris_sayisi + 1,
      kilit_bitis_zamani = CASE WHEN (basarisiz_giris_sayisi + 1) % $2::int = 0 THEN now() + make_interval(mins => least($3::int * power(2, (basarisiz_giris_sayisi + 1) / $2::int - 1), $4::int)::int) ELSE kilit_bitis_zamani END
    WHERE kimlik = $1 AND (kilit_bitis_zamani IS NULL OR kilit_bitis_zamani <= now()) RETURNING basarisiz_giris_sayisi n`, [kullanici, KURAL.beklemeDenemeSayisi, KURAL.ilkBeklemeDk, KURAL.azamiBeklemeDk])).rows[0];
  return r ? { n: Number(r.n), dk: beklemeDakikasi(Number(r.n)) } : null;
}
/** Doğru denemede alınan hak iade edilir; bu deneme bekletmeyi başlatmışsa bekletme kalkar. */
async function hakIade(b: Baglam, kullanici: string, hak: Hak) {
  await b.db.query(`UPDATE kullanici_hesabi SET basarisiz_giris_sayisi = greatest(basarisiz_giris_sayisi - 1, 0), kilit_bitis_zamani = CASE WHEN $2 THEN NULL ELSE kilit_bitis_zamani END WHERE kimlik = $1`, [kullanici, hak.dk !== null]);
}
/** Hatalı denemeyi kayda geçirir; bekletme başladıysa güvenlik ekibine bildirir. */
async function hataIsle(b: Baglam, kullanici: string, eylem: string, i: FastifyRequest, hak: Hak) {
  await izYaz(b.db, { aktor: kullanici, eylem, sonuc: 'Başarısız', adres: i.ip, iliski: i.id, gerekce: hak.dk ? `${hak.dk} dakika bekletildi` : undefined });
  if (hak.dk) await guvenlikEkibineBildir(b.db, `guvenlik-kilit:${kullanici}:${hak.n}`, '⚠ Hesap Bekletildi', `${kullanici} hesabı ${hak.n} hatalı denemeden sonra ${hak.dk} dakika bekletildi · Adres: ${i.ip}`);
}
const bekletmeYaniti = async (b: Baglam, y: FastifyReply, kullanici: string) => {
  const k = (await b.db.query(`SELECT kilit_bitis_zamani FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0]?.kilit_bitis_zamani;
  return y.code(423).send({ hata: kalanMetni(new Date(k ?? Date.now() + 60_000)) });
};

function kalanMetni(bitis: Date) {
  const dk = Math.ceil((bitis.getTime() - Date.now()) / 60_000);
  const saat = bitis.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  return `Hesabınız ${dk} dakika bekletilmektedir; saat ${saat} sonrasında yeniden deneyiniz.`;
}

export function kimlikYollari(s: FastifyInstance, b: Baglam) {
  s.post('/kimlik/giris', async (i, y) => {
    const { kimlik, parola } = (i.body ?? {}) as { kimlik?: string; parola?: string };
    if (!kimlik || !parola) return y.code(400).send({ hata: 'Lütfen iki alanı da doldurunuz.' });
    if (await (await import('./guvenlik_izleme.js')).adresSinirli(b.db, i.ip)) { // YG-1193
      await izYaz(b.db, { eylem: 'Sınırlanmış Adresten Giriş', sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(403).send({ hata: `Bu bağlantıdan giriş geçici olarak sınırlandırılmıştır; ${(await (await import('./sirket_bilgisi.js')).kurumsalHatMetni(b.db))} arayınız.` }); // DSH-1
    }
    // YG-1157: aynı adresten hızlı deneme. Tek hesabı kilitlemeden yayılan denemeleri de keser.
    const hiz = await b.db.query(
      `SELECT count(*)::int n FROM denetim_izi WHERE kaynak_adres = $1 AND sonuc = 'Başarısız' AND eylem IN ('Giriş Denemesi', 'Doğrulama Kodu Denemesi') AND olay_zamani > now() - make_interval(mins => $2)`, [i.ip, KURAL.adresDenemePenceresiDk]);
    if (hiz.rows[0].n >= KURAL.adresDenemeSiniri) {
      await izYaz(b.db, { eylem: 'Adres Bazlı Deneme Sınırı', sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      await guvenlikEkibineBildir(b.db, `guvenlik-adres:${i.ip}:${new Date().toISOString().slice(0, 13)}`, '⚠ Adres Bazlı Deneme Sınırı Aşıldı', `${i.ip} adresinden ${hiz.rows[0].n} başarısız deneme; girişler geçici olarak kesildi.`);
      return y.code(429).send({ hata: 'Çok fazla deneme yapıldı; birkaç dakika sonra yeniden deneyiniz.' });
    }
    const n = kimlikNormalle(kimlik);
    const { rows } = n.eposta || n.telefon
      ? await b.db.query(`SELECT * FROM kullanici_hesabi WHERE ${n.eposta ? 'lower(e_posta COLLATE "C") = $1' : 'cep_telefonu = $1'}`, [n.eposta ?? n.telefon])
      : { rows: [] as any[] };
    const h = rows[0];
    if (!h || !h.parola_ozeti) {
      await sahteDogrula(parola);
      await izYaz(b.db, { eylem: 'Giriş Denemesi', sonuc: 'Başarısız', gerekce: 'Bilinmeyen hesap', adres: i.ip, iliski: i.id });
      return y.code(401).send({ hata: HATALI });
    }
    // YG-1000: hizmet hesabıyla etkileşimli (insan) giriş yapılamaz; hesabın varlığı da açığa çıkmaz.
    if (h.kullanici_grubu === 'Sistem/Hizmet Hesabı') {
      await sahteDogrula(parola);
      await izYaz(b.db, { aktor: h.kimlik, eylem: 'Giriş Denemesi', sonuc: 'Başarısız', gerekce: 'Hizmet hesabıyla etkileşimli giriş', adres: i.ip, iliski: i.id });
      return y.code(401).send({ hata: HATALI });
    }
    if (h.kilit_bitis_zamani && new Date(h.kilit_bitis_zamani) > new Date()) {
      await sahteDogrula(parola);
      return y.code(423).send({ hata: kalanMetni(new Date(h.kilit_bitis_zamani)) });
    }
    const hak = await hakAl(b, h.kimlik);
    if (!hak) { await sahteDogrula(parola); return bekletmeYaniti(b, y, h.kimlik); }
    if (!(await parolaDogrula(h.parola_ozeti, parola))) {
      await hataIsle(b, h.kimlik, 'Giriş Denemesi', i, hak);
      return y.code(401).send({ hata: HATALI });
    }
    await hakIade(b, h.kimlik, hak);
    // Hesap durumu yalnız doğru paroladan sonra söylenir; başkası hesabın durumunu öğrenemez.
    const bugun = istanbulBugun();
    const bitti = h.erisim_bitis && String(h.erisim_bitis instanceof Date ? h.erisim_bitis.toISOString().slice(0, 10) : h.erisim_bitis) < bugun;
    if (h.hesap_durumu !== 'Aktif' || bitti) {
      await izYaz(b.db, { aktor: h.kimlik, eylem: 'Giriş Denemesi', sonuc: 'Başarısız', gerekce: `Hesap ${h.hesap_durumu}`, adres: i.ip, iliski: i.id });
      const kh = (await (await import('./sirket_bilgisi.js')).kurumsalHatMetni(b.db)); // DSH-1: rutin hesap uyarısında kurumsal numara
      return y.code(403).send({ hata: h.hesap_durumu === 'Askıda' ? `Hesabınız askıya alınmıştır; açılması için ${kh} arayınız.` : `Hesabınız kapalıdır; ${kh} arayınız.` });
    }
    // BH-1: hatırlanan cihazda doğrulama kodu sorulmaz (ayrıcalıklı hesap hariç); oturum kuralları (YG-1153) aynen geçerlidir.
    const hc = i.cookies[HATIRLA_COOKIE];
    if (!h.ayricalikli_mi && hc && (await hatirlananCihazGecerli(b.db, h.kimlik, ozet(hc)))) {
      const tam = rastgeleBelirtec();
      const c = await b.db.connect();
      try {
        await c.query('BEGIN');
        const ot = (await c.query(`INSERT INTO oturum (kullanici_ref, belirtec_ozeti, asama, azami_bitis_zamani, kaynak_adres) VALUES ($1, $2, 'Tamam', now() + make_interval(hours => $3), $4) RETURNING kimlik`, [h.kimlik, ozet(tam), KURAL.azamiOturumSaat, i.ip.slice(0, 100)])).rows[0].kimlik as string;
        await c.query(`UPDATE kullanici_hesabi SET basarisiz_giris_sayisi = 0, kilit_bitis_zamani = NULL, son_giris_zamani = now() WHERE kimlik = $1`, [h.kimlik]);
        await izYaz(c, { aktor: h.kimlik, oturum: ot, eylem: 'Giriş', sonuc: 'Başarılı', gerekce: 'Hatırlanan cihaz (doğrulama kodu sorulmadı)', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
      } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
      await olaganDisiAgDenetle(b.db, h.kimlik, h.ad_soyad, i.ip).catch(() => false); // YG-1157
      cerezYaz(y, b, tam);
      return { asama: 'tamam' };
    }
    const belirtec = rastgeleBelirtec();
    await b.db.query(
      `INSERT INTO oturum (kullanici_ref, belirtec_ozeti, asama, azami_bitis_zamani, kaynak_adres)
       VALUES ($1, $2, 'Kod Bekliyor', now() + make_interval(mins => $3), $4)`, [h.kimlik, ozet(belirtec), KURAL.kodAsamasiDk, i.ip.slice(0, 100)]);
    cerezYaz(y, b, belirtec);
    return {
      asama: 'kod', hatirlanabilir: !h.ayricalikli_mi, // BH-1
      yontem: h.dogrulama_yontemi === UYGULAMA ? 'uygulama' : 'sms',
      kurulumGerekli: h.dogrulama_yontemi === UYGULAMA && (!h.totp_gizli_sifreli || Number(h.totp_son_adim) === 0), // DNT-41: ilk kod girilmeden kurulum tamamlanmış sayılmaz; karekod yeniden gösterilir
      smsAcik: smsAcikMi(h),
    };
  });

  async function kodAsamasi(i: FastifyRequest, y: FastifyReply) {
    const o = await oturumCoz(b, i);
    if (!o || o.asama !== 'Kod Bekliyor') { y.code(401).send({ hata: 'Giriş süresi doldu; yeniden giriş yapınız.' }); return null; }
    const { rows } = await b.db.query(`SELECT * FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici]);
    return { o, h: rows[0] };
  }

  // Doğrulama uygulaması ilk kurulumu. Kurulu hesapta çalışmaz: faktör değişimi hesap kurtarma sürecindedir (YG-1156).
  s.get('/kimlik/kurulum', async (i, y) => {
    const a = await kodAsamasi(i, y); if (!a) return y; // DNT-99
    if (a.h.dogrulama_yontemi !== UYGULAMA || (a.h.totp_gizli_sifreli && a.h.totp_son_adim > 0)) return y.code(409).send({ hata: 'Doğrulama uygulaması zaten kuruludur.' });
    const gizli = a.h.totp_gizli_sifreli ? coz(a.h.totp_gizli_sifreli, b.anahtar) : totpGizliUret();
    if (!a.h.totp_gizli_sifreli) await b.db.query(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = $2 WHERE kimlik = $1`, [a.h.kimlik, sifrele(gizli, b.anahtar)]);
    const adres = `otpauth://totp/YATONET%20360:${encodeURIComponent(a.h.kullanici_adi)}?secret=${gizli}&issuer=YATONET%20360&digits=6&period=30`;
    return { qr: await QRCode.toDataURL(adres, { margin: 1, width: 220 }), gizli };
  });

  s.post('/kimlik/sms', async (i, y) => {
    const a = await kodAsamasi(i, y); if (!a) return y; // DNT-99
    if (!smsAcikMi(a.h) || !a.h.cep_telefonu) return y.code(403).send({ hata: 'Bu hesapta doğrulama uygulamanızdaki kodu girmenizi rica ederiz.' });
    const son = await b.db.query(`SELECT 1 FROM sms_kodu WHERE oturum_ref = $1 AND gonderim_zamani > now() - make_interval(secs => $2)`, [a.o.oturum, KURAL.smsYenidenGonderimSn]);
    if (son.rowCount) return y.code(429).send({ hata: 'Yeni kod için bir dakika bekleyiniz.' });
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await b.db.query(`INSERT INTO sms_kodu (oturum_ref, kod_ozeti, son_gecerlilik) VALUES ($1, $2, now() + make_interval(mins => $3))`, [a.o.oturum, ozet(a.o.oturum + kod), KURAL.smsKodGecerlilikDk]);
    const ke = await import('./kod_eposta.js'); // KOD-2: SMS gitmezse e-posta kullanıcının üslubuyla (müşteri, çözüm ortağı, iç)
    const kanal = await (await import('./bildirim.js')).girisKoduGonder(b, a.h.cep_telefonu, a.h.e_posta, `YATONET 360 doğrulama kodunuz: ${kod}. LGM kod sormaz; kodu kimseyle paylaşmayınız.`, await ke.kodEpostasi(b.db, { kod, uslup: ke.kodUslubu(a.h.kullanici_grubu), amac: 'giris', ad: a.h.ad_soyad, gecerlilikDk: KURAL.smsKodGecerlilikDk }));
    if (!kanal) { const sb = await import('./sirket_bilgisi.js'); return y.code(503).send({ hata: `SMS şu anda gönderilemiyor. ${sb.cumleBasi(await sb.kurumsalHatMetni(b.db))} aramanızı rica ederiz.` }); } // DSH-1
    await izYaz(b.db, { aktor: a.h.kimlik, oturum: a.o.oturum, eylem: kanal === 'SMS' ? 'SMS Kodu Gönderildi' : 'Giriş Kodu E-postayla Gönderildi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { gonderildi: true, kanal };
  });

  s.post('/kimlik/dogrula', async (i, y) => {
    const a = await kodAsamasi(i, y); if (!a) return y; // DNT-99
    const kod = String(((i.body ?? {}) as { kod?: string }).kod ?? ''); const hatirla = ((i.body ?? {}) as { hatirla?: boolean }).hatirla === true; // BH-1
    if (a.h.kilit_bitis_zamani && new Date(a.h.kilit_bitis_zamani) > new Date()) return y.code(423).send({ hata: kalanMetni(new Date(a.h.kilit_bitis_zamani)) });
    const hak = await hakAl(b, a.h.kimlik);
    if (!hak) return bekletmeYaniti(b, y, a.h.kimlik);
    let gecerli = false;
    if (/^\d{6}$/.test(kod)) {
      const sms = await b.db.query(
        `UPDATE sms_kodu SET kullanildi = true WHERE oturum_ref = $1 AND kod_ozeti = $2 AND kullanildi = false AND son_gecerlilik > now() RETURNING kimlik`, [a.o.oturum, ozet(a.o.oturum + kod)]);
      gecerli = Boolean(sms.rowCount);
      if (!gecerli && a.h.totp_gizli_sifreli) {
        const adim = totpDogrula(coz(a.h.totp_gizli_sifreli, b.anahtar), kod, Number(a.h.totp_son_adim));
        // DNT-37: aynı kod eşzamanlı iki istekte iki kez kabul edilmez; adım yalnız ileri yazılır.
        if (adim) gecerli = Boolean((await b.db.query(`UPDATE kullanici_hesabi SET totp_son_adim = $2 WHERE kimlik = $1 AND totp_son_adim < $2`, [a.h.kimlik, adim])).rowCount);
      }
    }
    if (!gecerli) {
      await hataIsle(b, a.h.kimlik, 'Doğrulama Kodu Denemesi', i, hak);
      return y.code(401).send({ hata: KOD_HATALI });
    }
    if (a.h.ayricalikli_mi) {
      const engel = await cihazDenetle(b.db, i, y, { kimlik: a.h.kimlik, ad_soyad: a.h.ad_soyad }, Number(a.h.totp_son_adim) === 0, b.guvenliCerez);
      if (engel) { await hakIade(b, a.h.kimlik, hak); await oturumKapat(b, a.o.oturum, 'Güvenlik sınırlaması'); return y.code(403).send({ hata: engel }); }
    }
    // YG-1154: oturum belirteci yetki değişiminde yenilenir.
    const belirtec = rastgeleBelirtec();
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE oturum SET belirtec_ozeti = $2, asama = 'Tamam', azami_bitis_zamani = now() + make_interval(hours => $3), son_islem_zamani = now(), yeniden_dogrulama_zamani = now() WHERE kimlik = $1`, [a.o.oturum, ozet(belirtec), KURAL.azamiOturumSaat]);
      await c.query(`UPDATE kullanici_hesabi SET basarisiz_giris_sayisi = 0, kilit_bitis_zamani = NULL, son_giris_zamani = now() WHERE kimlik = $1`, [a.h.kimlik]);
      await izYaz(c, { aktor: a.h.kimlik, oturum: a.o.oturum, eylem: 'Giriş', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    await olaganDisiAgDenetle(b.db, a.h.kimlik, a.h.ad_soyad, i.ip).catch(() => false); // YG-1157
    cerezYaz(y, b, belirtec);
    if (hatirla && !a.h.ayricalikli_mi) { // BH-1: ayrıcalıklı hesapta cihaz hatırlanmaz
      const hb = rastgeleBelirtec(); await hatirlananCihazAc(b.db, a.h.kimlik, ozet(hb), KURAL.hatirlananCihazGun, i.ip);
      y.setCookie(HATIRLA_COOKIE, hb, { path: '/', httpOnly: true, sameSite: 'strict', secure: b.guvenliCerez, maxAge: KURAL.hatirlananCihazGun * 86_400 });
      await izYaz(b.db, { aktor: a.h.kimlik, oturum: a.o.oturum, eylem: 'Cihaz Hatırlandı', sonuc: 'Başarılı', gerekce: `${KURAL.hatirlananCihazGun} gün`, adres: i.ip, iliski: i.id });
    }
    return { asama: 'tamam' };
  });

  // BH-1: Profil'de hatırlanan cihazlar; kullanıcı her an unutturabilir.
  s.get('/kimlik/hatirlanan-cihazlar', { preHandler: tamOturumGerekli(b) }, async (i) => (await b.db.query(`SELECT kimlik, olusturma_zamani, son_kullanim_zamani, son_gecerlilik, kaynak_adres FROM guvenilir_cihaz WHERE kullanici_ref = $1 AND durum = 'Aktif' AND son_gecerlilik > now() ORDER BY olusturma_zamani DESC`, [i.oturum!.kullanici])).rows);
  s.post('/kimlik/hatirlanan-cihazlar/unut', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!; const { kimlik } = (i.body ?? {}) as { kimlik?: string };
    if (kimlik !== undefined && !UUID_DESEN.test(kimlik)) return y.code(400).send({ hata: 'Cihazı listeden seçiniz.' });
    const n = await hatirlananCihazlariIptal(b.db, o.kullanici, 'Kullanıcı İsteği', kimlik);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hatırlanan Cihaz Unutuldu', sonuc: 'Başarılı', gerekce: `${n} cihaz`, adres: i.ip, iliski: i.id });
    if (!kimlik) y.clearCookie(HATIRLA_COOKIE, { path: '/' });
    return { iptal: n };
  });
  s.post('/kimlik/cikis', { preHandler: tamOturumGerekli(b, true) }, async (i, y) => {
    await oturumKapat(b, i.oturum!.oturum, 'Çıkış');
    await (await import('./mobil.js')).oturumCihazIptal(b.db, i.oturum!.oturum); // YG-498
    await izYaz(b.db, { aktor: i.oturum!.kullanici, oturum: i.oturum!.oturum, eylem: 'Çıkış', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    y.clearCookie(COOKIE_ADI, { path: '/' });
    return { tamam: true };
  });

  s.post('/kimlik/parola', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const { eski, yeni } = (i.body ?? {}) as { eski?: string; yeni?: string };
    const o = i.oturum!;
    const { rows } = await b.db.query(`SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici]);
    if (!eski || !(await parolaDogrula(rows[0].parola_ozeti, eski))) {
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Parola Değişikliği', sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(400).send({ hata: 'Mevcut parola hatalıdır.' });
    }
    const kural = parolaKuraliHatasi(yeni ?? '');
    if (kural) return y.code(400).send({ hata: kural });
    const ozet = await parolaOzetle(yeni!);
    await islemde(b.db, async (c) => { // DNT-6: yeni parola ve diğer oturumların kapanışı birlikte
      await c.query(`UPDATE kullanici_hesabi SET parola_ozeti = $2, guncelleme_zamani = now(), surum = surum + 1 WHERE kimlik = $1`, [o.kullanici, ozet]);
      await hatirlananCihazlariIptal(c, o.kullanici, 'Parola Değişikliği'); // BH-1
      await c.query(`UPDATE oturum SET bitis_zamani = now(), bitis_nedeni = 'Güvenlik sınırlaması' WHERE kullanici_ref = $1 AND kimlik <> $2 AND bitis_zamani IS NULL`, [o.kullanici, o.oturum]);
    });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Parola Değişikliği', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
