import { createHmac, timingSafeEqual } from 'node:crypto';
import { sayac } from './sure.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez, mesaiIcinde } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { OLAY_IZLEYEN } from './guvenlik.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartGuncelle, kartKapat, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { coz, totpDogrula } from './kripto.js';
import { rolSahipleri, rolSahibiMi } from './makam.js';
import { metinGetir, gunAy } from './metin.js';
import { onaySonucKaydet, onayTalebiAc } from './onay.js';
import { sigortayaHazirla } from './sigorta_gonderim.js';
import { parametre } from './teklif.js';
import { UUID, anahtarla } from './yat.js';
import { kurtarmaBelgeEngeli } from './firma_ek.js';
import { SIMDI, kurulusGuncelle, isEmriGuncelle } from './firma_arayuz.js';
import { hesapGuncelle } from './kimlik_arayuz.js';
import { esit, olayKaydiKayitEkle, olayKaydiKayitGuncelle } from './guvenlik_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const OPM = 'Operasyon Müdürü'; const GMY = 'Genel Müdür Yardımcısı'; const TOD = 'Teknik ve Operasyon Direktörü';
const LGM = 'LGM İç Rolü';
/** NBT-1 (CEO 24.12.2026): nöbette yalnız Nöbetçi Dosya Sorumlusu (Operasyon hattı) ve Nöbetçi Teknik Uzman (Teknik hat) vardır; 15 dakikada dönülmeyen çağrı
 * önce Teknik ve Operasyon Direktörüne (NBT-2), sonra Genel Müdür Yardımcısına, ona da 15 dakikada ulaşılamazsa CEO'ya çıkar. Operasyon Müdürü ve Teknik Müdür nöbet zincirinde yer almaz. */
const NOBET_ZINCIR: Record<string, string[]> = { Operasyon: ['Dosya Sorumlusu', TOD, GMY, 'CEO'], Teknik: ['Teknik Uzman', TOD, GMY, 'CEO'] }; // NBT-2 (CEO 24.12.2026): nöbetçiden sonra ilk kademe Teknik ve Operasyon Direktörü
/** YG-261, Cilt II §7.9 olay komutası tablosu. */
const KOMUTA: Record<string, { ilk: string | null; yonetici: string[]; bilgi: string[] }> = {
  'Saha veya Deniz Acili': { ilk: 'Dosya Sorumlusu', yonetici: [OPM], bilgi: ['Teknik Müdür', TOD, GMY, 'CEO'] },
  'İş Kazası': { ilk: 'Saha Koordinatörü', yonetici: ['Risk Uzmanı', OPM], bilgi: ['Hukuk, Risk ve Uyum Direktörü', GMY] },
  'BT Kesintisi veya Veri İhlali': { ilk: 'Bilgi İşlem Uzmanı', yonetici: ['Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü'], bilgi: [GMY, 'CEO'] }, // R01: eski Bilgi İşlem Müdürünün olay yöneticiliği (karar) bağlı Direktöre geçer; Uzman ilk müdahaleyi yapar
  'Kurumsal Kriz': { ilk: null, yonetici: [GMY], bilgi: ['CEO'] },
};
/** YG-1282, Cilt VIII §9.3: BT kesintisinde olay komuta rolleri ve kurtarma sırası (kritik iş sonucuna göre). */
const BT_KOMUTA: [string, string][] = [['Teknik Kurtarma Lideri', 'Bilgi İşlem Uzmanı'], ['Süreç Sahibi', OPM], ['Bilgi Güvenliği', 'Ticari İşler Direktörü'], ['Kullanıcı İletişimi', 'Müşteri ve Paydaş Gelişim Uzmanı'], ['Yönetim', GMY]];
export const KURTARMA_SIRASI = ['Kimlik', 'Ağ', 'Veri', 'Uygulama', 'Belge', 'Rapor', 'Entegrasyon'];
const TEMAS = ['112 Arandı', 'Marina Teması', 'Operasyon Müdürü Arandı', 'Refakatli Giriş', 'Sahil Güvenlik', 'Liman Başkanlığı', 'İl Çevre Müdürlüğü'];
const DALIS = ['Dalgıçlık', 'Birden Fazla'];
const rolVarsa = async (db: Db, ad: string) => (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0]?.kimlik as string | undefined;
const sahipleri = async (db: Db, ad: string) => { const r = await rolVarsa(db, ad); return r ? rolSahipleri(db, r) : []; };

/** Onaylı metinlerdeki 7/24 Destek Hattı şirket bilgisidir; tanımlı değilse metin eksik gönderilmez. */
export const destekHatti = async (db: Db) => (await db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = 'destek_hatti'`)).rows[0]?.deger as string | undefined;

/** D-046, YG-258: BLD-54; hat tanımlı değilse Dosya Sorumlusuna görev düşer. */
export async function acilEkipBildirimi(c: Db, dosya: string, _webAdresi: string) {
  const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, d.dosya_sorumlusu_ref, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d || d.vefat_isareti) return;
  const t = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu IN ('Yat Sahibi', 'Kaptan') AND aktif ORDER BY taraf_rolu = 'Yat Sahibi' DESC LIMIT 1`, [dosya])).rows[0];
  const hat = await destekHatti(c);
  if (t && hat) await yatTarafinaYaz(c, { olay: `bld54:${dosya}`, kod: 'BLD-54', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Acil Müdahale`, telefon: t.telefon, eposta: t.eposta, acil: true, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, telefon: hat, phone: hat, 'Dosya No': d.dosya_no, 'File No': d.dosya_no } });
  if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Acil Gelişme Bildirimi', kategori: 'islem', baslik: `${d.dosya_no} · Gelişmeleri Bildirme`, ozet: hat ? 'Gelişmeleri yat sahibine bildirmenizi, tedbir bitince kaydı kapatmanızı rica ederiz.' : '7/24 Destek Hattı tanımlı olmadığından ilk mesaj gönderilemedi; yat sahibini aramanızı rica ederiz.', oncelik: 'Kritik', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/** YG-1481, D-027: mesai dışında can riski, tutar aşımı veya sağlayıcı yokluğunda Operasyon Müdürü hemen aranır. */
export async function omAramaGorevi(c: Db, dosya: string, dosyaNo: string, neden: string) {
  if (!(await birKez(c, 'om_arama', `${dosya}:${neden}`))) return;
  await kartAc(c, { tur: 'Operasyon Müdürü Araması', kategori: 'islem', baslik: `${dosyaNo} · Operasyon Müdürünü Hemen Arayınız`, ozet: neden, oncelik: 'Kritik', sahipRol: await rolId(c, OPM), nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/** YG-1506: tedbir kapanınca doğan görevler. */
export async function tedbirSonrasiGorevler(c: Db, dosya: string, dosyaNo: string, ds: string | null, son12: Date) {
  if (ds) await kartAc(c, { tur: 'Tedbir Sonrası Arama', kategori: 'islem', baslik: `${dosyaNo} · Yat Sahibi Araması`, ozet: 'İlk iş günü 12:00’ye kadar', sonZaman: son12, sahipKullanici: ds, nesneTuru: 'Dosya', nesneKimligi: dosya });
  await kartAc(c, { tur: 'Acil Tedbir Fiyat Teklifi', kategori: 'islem', baslik: `${dosyaNo} · Acil Tedbir Fiyat Teklifi`, ozet: 'Gerçekleşen tutar girilince Acil Tedbir Fiyat Teklifini hazırlayınız.', sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/**
 * NBT-K1 A (CEO 24.12.2026): mesai dışında kurtarma koordinatör onayını Teknik ve Operasyon Direktörü verir; nöbet dönüş süresi (nobet_donus_dk, 15 dakika)
 * içinde onay gelmezse onay makamı Genel Müdür Yardımcısına çıkar. Mesai içinde onay Direktörde kalır. Açılışta son zaman yazılır; yükseltme nöbet çağrısı işiyle yapılır.
 */
export async function kurtarmaKoordinatorSuresi(c: Db, kurtarma: string, simdi = new Date()): Promise<Date | null> {
  if (mesaiIcinde(simdi)) return null;
  const son = new Date(simdi.getTime() + (await parametre(c, 'nobet_donus_dk')) * 60_000);
  await c.query(`UPDATE kurtarma_operasyonu SET koordinator_son_zaman = $2 WHERE kimlik = $1`, [kurtarma, son]);
  return son;
}

export async function kurtarmaKoordinatorYukselt(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const gmy = await rolVarsa(db, GMY); if (!gmy) return 0;
  for (const k of (await db.query(`SELECT k.kimlik, k.acil, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, k.hizmet_turu FROM kurtarma_operasyonu k JOIN dosya d ON d.kimlik = k.dosya_ref
      WHERE k.koordinator_onay_zamani IS NULL AND k.koordinator_makam = $1 AND k.koordinator_son_zaman <= $2::timestamptz`, [TOD, simdi])).rows) {
    const u = await db.query(`UPDATE kurtarma_operasyonu SET koordinator_makam = $2 WHERE kimlik = $1 AND koordinator_makam = $3 AND koordinator_onay_zamani IS NULL`, [k.kimlik, GMY, TOD]);
    if (!u.rowCount) continue;
    await kartGuncelle(db, { tur: 'Kurtarma Koordinatör Onayı', nesne: k.kimlik, acik: true }, { sahipRol: gmy, oncelik: 'Kritik' });
    await bildir(db, { olay: `kurtarma-koordinator-gmy:${k.kimlik}`, kullanicilar: await rolSahipleri(db, gmy), baslik: `${k.dosya_no} · Kurtarma Koordinatör Onayı Size Çıktı`, ozet: `Teknik ve Operasyon Direktörüne 15 dakikada ulaşılamadı; ${k.hizmet_turu} için koordinatör onayını vermeniz rica olunur.`, oncelik: 'Kritik', sms: true, acil: true }, simdi);
    await izYaz(db, { aktor: null, eylem: 'Kurtarma Koordinatör Onayı GMY’ye Çıktı', nesneTuru: 'Kurtarma', nesneKimligi: k.kimlik, eski: { makam: TOD }, yeni: { makam: GMY }, gerekce: 'NBT-K1: mesai dışında Direktöre 15 dakikada ulaşılamadı', sonuc: 'Başarılı' });
    n++;
  }
  return n;
}

/** YG-243: 15 dakikada dönülmeyen çağrı bir üst katmana çıkar. */
export async function nobetCagriIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const dk = await parametre(db, 'nobet_donus_dk');
  for (const k of (await db.query(`SELECT * FROM nobet_cagrisi WHERE donus_zamani IS NULL AND son_zaman <= $1::timestamptz`, [simdi])).rows) {
    const z = NOBET_ZINCIR[k.hat]!; const yeni = Math.min(k.kademe + 1, z.length - 1);
    const al = await sahipleri(db, z[yeni]!); // NBT-1 (CEO 24.12.2026): üst kademe (GMY, CEO) nöbet tutmaz; makamın sahiplerine gider
    await db.query(`UPDATE nobet_cagrisi SET kademe = $2, sorumlu_rol = $3, sorumlu_ref = NULL, son_zaman = $4 WHERE kimlik = $1`, [k.kimlik, yeni, z[yeni], new Date(simdi.getTime() + dk * 60_000)]);
    await bildir(db, { olay: `nobet-cagri:${k.kimlik}:${yeni}:${simdi.getTime()}`, kullanicilar: al, baslik: `Yanıtsız Nöbet Çağrısı: ${k.arayan}`, ozet: k.ozet, oncelik: 'Kritik', sms: true, acil: true }, simdi); n++;
  }
  n += await kurtarmaKoordinatorYukselt(db, simdi);
  // YG-1483: firma iş emrini süresinde kabul etmezse Dosya Sorumlusuna Firma Değiştir görevi.
  for (const e of (await db.query(`SELECT e.kimlik, e.is_emri_no, d.dosya_sorumlusu_ref FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.statu = 'Kabul Bekliyor' AND e.yanit_son <= $1::timestamptz`, [simdi])).rows) {
    if (e.dosya_sorumlusu_ref && await birKez(db, 'firma_degistir', e.kimlik)) { await kartAc(db, { tur: 'Firma Değiştir', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma Yanıt Vermedi`, ozet: 'Kabul süresi doldu; firmayı değiştirmenizi rica ederiz.', oncelik: 'Yüksek', sahipKullanici: e.dosya_sorumlusu_ref, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik }); n++; }
  }
  return n;
}

/** YG-1489: aciliyet sırası can > çevre > batma, su alma, yangın > sürüklenme > hasar büyümesi > diğer; eşitlikte ihbar saati. */
export const ACILIYET = `CASE m.olay_turu WHEN 'Can Güvenliği' THEN 1 WHEN 'Kirlilik' THEN 2 WHEN 'Su Alma veya Batma' THEN 3 WHEN 'Yangın' THEN 3 WHEN 'Sürüklenme veya Bağlama Tehlikesi' THEN 4 ELSE CASE WHEN m.kimlik IS NULL THEN 6 ELSE 5 END END`;

async function donemIlan(c: Db, g: { bolge: string; olay: string; ilanEden: string; oneren: string }, webAdresi: string) {
  const d = (await c.query(`INSERT INTO olaganustu_donem (ilan_eden, sebep, bolge, olay) VALUES ($1,$2,$3,$4) RETURNING kimlik, baslangic`, [g.ilanEden, `${g.bolge} · ${g.olay}`, g.bolge, g.olay])).rows[0];
  await donemBildir(c, d.kimlik, g.bolge, { olay: g.olay, tarih: gunAy(d.baslangic) }, 'bas', g.oneren, webAdresi);
  // YG-1542: web sitesi duyuru şeridi GMY onayıyla Ticari İşler Direktörlüğünce yayımlanır.
  const serit = await metinGetir(c, 'BLD-98', 'tr', { 'Bölge': g.bolge, Region: g.bolge, telefon: (await destekHatti(c)) ?? '[telefon]', phone: (await destekHatti(c)) ?? '[phone]' }); // MTN-2, CEO 18.11.2026
  await (await import('./serit.js')).seritTalebiAc(c, { tur: 'Olağanüstü Olay', metinTr: serit, baslangic: d.baslangic, talepEden: g.oneren, olaganustu: d.kimlik }); // YG-1542: GMY onayı ve yayın kaydı
  return d.kimlik as string;
}
async function donemBildir(c: Db, donem: string, bolge: string, a: { olay?: string; tarih?: string; bas?: string; bit?: string }, tur: 'bas' | 'son', sorumlu: string, _web: string) {
  const hat = await destekHatti(c);
  const yatKod = tur === 'bas' ? 'BLD-60' : 'BLD-61';
  for (const t of (await c.query(`SELECT DISTINCT ON (t.telefon, t.eposta) t.telefon, t.eposta, d.yazisma_dili FROM dosya d JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.statu = 'Aktif' AND NOT d.vefat_isareti`)).rows) {
    if (tur === 'bas' && !hat) break;
    await yatTarafinaYaz(c, { olay: `${yatKod}:${donem}:${t.telefon ?? t.eposta}`, kod: yatKod, dil: dilKod(t.yazisma_dili), konu: 'Olağanüstü Olay Dönemi', telefon: t.telefon, eposta: t.eposta, acil: true, alanlar: { Bölge: bolge, Region: bolge, telefon: hat ?? '', phone: hat ?? '' } });
  }
  const kod = tur === 'bas' ? 'BLD-33' : 'BLD-34';
  for (const s of (await c.query(`SELECT DISTINCT t.eposta, x.sigortaci_adi FROM dosya_sigorta_kaydi x JOIN dosya_tarafi t ON t.kimlik = x.sigorta_taraf_ref JOIN dosya d ON d.kimlik = x.dosya_ref WHERE d.statu = 'Aktif' AND t.eposta IS NOT NULL`)).rows) {
    await sigortayaHazirla(c, { tur: kod, nesne: `${donem}:${s.eposta}`, alici: s.eposta, konu: `${bolge} Olağanüstü Olay Dönemi`, sorumlu, metin: await metinGetir(c, kod, 'tr', { Bölge: bolge, Kurum: s.sigortaci_adi ?? '', olay: a.olay ?? '', tarih: a.tarih ?? '', 'başlangıç tarihi': a.bas ?? '', 'bitiş tarihi': a.bit ?? '' }) });
  }
}
let webAdresiKapanis = '';
kapanisKaydet('Olağanüstü Dönem İlanı', async (c, k, karar, yapan) => {
  if (karar === 'Onayla') {
    const o = (await c.query(`UPDATE olaganustu_onerisi SET durum = 'İlan Edildi' WHERE kimlik = $1::uuid AND durum = 'Görüşte' RETURNING bolge, olay, oneren_ref`, [k.nesne_kimligi])).rows[0];
    if (o) await donemIlan(c, { bolge: o.bolge, olay: o.olay, ilanEden: yapan, oneren: o.oneren_ref }, webAdresiKapanis);
  } else if (karar === 'Reddet') await c.query(`UPDATE olaganustu_onerisi SET durum = 'Reddedildi' WHERE kimlik = $1::uuid`, [k.nesne_kimligi]);
});
onaySonucKaydet('ONY-30', async (c, t, karar) => {
  if (karar === 'Onaylandı') await c.query(`UPDATE kurtarma_operasyonu SET yat_sahibi_onay_zamani = now() WHERE onay_talebi_ref = $1`, [t.kimlik]);
});

/** YG-557: açık dosyadaki yabancı bayraklı yatın geçici ithalat süresinin bitmesine 30 gün kala Dosya Sorumlusuna bir kez bildirim. */
export async function geciciIthalatHatirlat(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const r of (await db.query(`SELECT d.kimlik, d.dosya_no, d.dosya_sorumlusu_ref, y.yat_adi, to_char(y.gecici_ithalat_bitis, 'DD.MM.YYYY') bitis, y.gecici_ithalat_bitis::text b FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref
    WHERE d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND d.dosya_sorumlusu_ref IS NOT NULL AND y.gecici_ithalat_bitis BETWEEN ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date AND ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date + 30`, [simdi])).rows) {
    if (!(await birKez(db, 'gecici_ithalat_30', `${r.kimlik}:${r.b}`))) continue;
    await bildir(db, { olay: `gecici-ithalat:${r.kimlik}:${r.b}`, kullanicilar: [r.dosya_sorumlusu_ref], baslik: `${r.dosya_no} · Geçici İthalat ${r.bitis} Tarihinde Bitiyor`, ozet: `${r.yat_adi} için geçici ithalat süresinin bitmesine 30 günden az kaldı; teslim planını ve gümrük işlemlerini gözden geçiriniz.`, oncelik: 'Yüksek', eposta: true }, simdi); n++;
  }
  return n;
}

/** YG-327: acil hizmet veren firma müsaitliğini 7 gündür güncellemediyse firma kullanıcılarına haftada bir hatırlatma gider. */
export async function musaitlikHatirlat(db: Pool, simdi = new Date()): Promise<number> {
  const hafta = Math.floor(simdi.getTime() / (7 * 86_400_000)); let n = 0;
  for (const f of (await db.query(`SELECT k.kimlik, k.ticari_unvan FROM kurulus k WHERE 'Çözüm Ortağı' = ANY(k.kayit_rolleri) AND k.acil_hizmet_verir AND k.ag_statusu = 'Aktif' AND coalesce(k.acil_musaitlik_zamani, k.olusturma_zamani) < $1::timestamptz - interval '7 days'`, [simdi])).rows) {
    if (!(await birKez(db, 'acil_musaitlik_hatirlat', `${f.kimlik}:${hafta}`))) continue;
    const kisiler = (await db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [f.kimlik])).rows.map((r) => r.kullanici_ref as string);
    if (kisiler.length) { await bildir(db, { olay: `acil-musaitlik:${f.kimlik}:${hafta}`, kullanicilar: kisiler, baslik: 'Acil Müsaitlik Güncellemesi', ozet: 'Acil müdahale müsaitliğinizi 7 gündür güncellemediniz; portaldan güncellemenizi rica ederiz.', oncelik: 'Normal', eposta: true }, simdi); n++; }
  }
  return n;
}

export function acilEkYollari(s: FastifyInstance, b: Baglam) {
  webAdresiKapanis = b.webAdresi;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const kodDogru = async (k: string, kod?: string) => {
    const h = (await b.db.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0];
    const adim = h?.totp_gizli_sifreli && /^\d{6}$/.test(kod ?? '') ? totpDogrula(coz(h.totp_gizli_sifreli, b.anahtar), kod!, Number(h.totp_son_adim)) : null;
    if (adim) await hesapGuncelle(b.db, { kimlik: k }, { totp_son_adim: adim });
    return Boolean(adim);
  };
  const firmam = async (k: string) => (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 LIMIT 1`, [k])).rows[0]?.kurulus_ref as string | undefined;

  // YG-243: gelen çağrıyı nöbetçi kaydeder; santral bağlantısı olmadığından çağrı elle girilir.
  s.post('/nobet/cagri', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { hat?: string; arayan?: string; telefon?: string; ozet?: string };
    if (o.grup !== LGM) return yok(y);
    if (!anahtarla(NOBET_ZINCIR, g.hat) || !g.arayan?.trim() || !g.ozet?.trim()) return y.code(400).send({ hata: 'Hat, arayan ve özeti girmenizi rica ederiz.' });
    const rol = NOBET_ZINCIR[g.hat!]![0]!; const son = new Date(Date.now() + (await parametre(b.db, 'nobet_donus_dk')) * 60_000);
    const sorumlu = (await (await import('./acil.js')).nobetci(b.db, rol as 'Dosya Sorumlusu' | 'Teknik Uzman')) ?? undefined;
    const r = (await b.db.query(`INSERT INTO nobet_cagrisi (hat, arayan, telefon, ozet, sorumlu_rol, sorumlu_ref, son_zaman, acan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [g.hat, g.arayan.trim(), g.telefon?.trim() || null, g.ozet.trim(), rol, sorumlu ?? null, son, o.kullanici])).rows[0];
    const gb = (await import('./toplanti.js')).gorusmeBaglantisiUret(process.env); // YG-1585: branş nöbeti çağrı kartında görüntülü değerlendirme bağlantısı
    await bildir(b.db, { olay: `nobet-cagri:${r.kimlik}:0`, kullanicilar: sorumlu ? [sorumlu] : await sahipleri(b.db, rol), baslik: `Nöbet Çağrısı: ${g.arayan.trim()}`, ozet: `${g.ozet.trim()}${gb ? ` · Görüntülü değerlendirme: ${gb}` : ''}`, oncelik: 'Kritik', sms: true, acil: true });
    return { kimlik: r.kimlik, sonZaman: son.toISOString() };
  });
  // YG-1582, YG-1586, YG-1587: üst katmana yükselen ve dönülmemiş çağrılar, o katmanın rolündeki kullanıcıya kart olarak görünür.
  s.get('/nobet/yukselen-cagrilarim', oturumlu, async (i) => {
    const o = i.oturum!; if (o.grup !== LGM) return [];
    return (await b.db.query(`SELECT c.kimlik, c.hat, c.arayan, c.telefon, c.ozet, c.sorumlu_rol, c.kademe, c.son_zaman FROM nobet_cagrisi c WHERE c.donus_zamani IS NULL AND c.kademe > 0
      AND c.sorumlu_rol IN (SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif') ORDER BY c.son_zaman`, [o.kullanici])).rows;
  });
  s.get('/nobet/cagrilar', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== LGM) return yok(y);
    return (await b.db.query(`SELECT kimlik, hat, arayan, telefon, ozet, sorumlu_rol, son_zaman, son_zaman < now() AS gecikti FROM nobet_cagrisi WHERE donus_zamani IS NULL ORDER BY son_zaman`)).rows;
  });
  s.post('/nobet/cagri/:id/donus', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const not = ((i.body ?? {}) as { not?: string }).not?.trim();
    if (!UUID.test(id) || o.grup !== LGM) return yok(y);
    if (!not) return y.code(400).send({ hata: 'Görüşme notunu yazmanızı rica ederiz.' });
    const r = await b.db.query(`UPDATE nobet_cagrisi SET donus_zamani = now(), donus_notu = $2, donen_ref = $3 WHERE kimlik = $1 AND donus_zamani IS NULL`, [id, not, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu çağrıya dönülmüştür.' });
    return { tamam: true };
  });

  // YG-1584: açık olaylarda olay yöneticisi rolündeki kullanıcıya "Olay Yöneticisi: Siz" kartı ve bilgilendirilecek makamlar.
  s.get('/olay/yoneticisi-oldugum', oturumlu, async (i) => {
    const o = i.oturum!; if (o.grup !== LGM) return [];
    const r = (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rows.map((z) => z.rol_adi as string);
    const turler = Object.entries(KOMUTA).filter(([, k]) => k.yonetici.some((x) => r.includes(x))).map(([t]) => t); if (!turler.length) return [];
    const l = (await b.db.query(`SELECT k.kimlik, k.olay_no, k.olay_turu, k.ozet, k.olusturma_zamani, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, k.olay_yoneticisi_ref = $2 AS ben, h.ad_soyad AS yonetici, k.sureklilik_seviyesi FROM olay_kaydi k LEFT JOIN dosya d ON d.kimlik = k.dosya_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = k.olay_yoneticisi_ref WHERE k.durum = 'Açık' AND k.ana_olay_ref IS NULL AND k.olay_turu = ANY($1::text[]) ORDER BY k.olusturma_zamani DESC LIMIT 20`, [turler, o.kullanici])).rows;
    const seviyeler = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_SUREKLILIK_SEVIYESI' ORDER BY sira`)).rows.map((x) => x.deger as string);
    return l.map((x) => ({ ...x, bilgilendir: KOMUTA[x.olay_turu]?.bilgi ?? [], seviyeler }));
  });
  // YG-264: olay yöneticisi rolündeki kişi olayı devralır; süreklilik seviyesini yalnız devralan kaydeder. İlk müdahale eden ve bilgilendirilecekler haberdar edilir.
  const olayHaber = async (db: Db, x: { kimlik: string; olay_turu: string; olay_no: string }, anahtar: string, baslik: string, ozet: string) => {
    const k = KOMUTA[x.olay_turu]!; const al: string[] = []; for (const r of [...(k.ilk ? [k.ilk] : []), ...k.bilgi]) al.push(...await sahipleri(db, r));
    await bildir(db, { olay: `olay:${x.kimlik}:${anahtar}`, kullanicilar: [...new Set(al)], baslik, ozet, oncelik: 'Yüksek' });
  };
  s.post('/olay/:id/devral', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== LGM || !UUID.test(id)) return yok(y);
    const x = (await b.db.query(`SELECT kimlik, olay_turu, olay_no, olay_yoneticisi_ref FROM olay_kaydi WHERE kimlik = $1 AND durum = 'Açık'`, [id])).rows[0];
    if (!x) return yok(y);
    let yetkili = false; for (const r of (KOMUTA[x.olay_turu]?.yonetici ?? []) as string[]) if (((await sahipleri(b.db, r)) as string[]).includes(o.kullanici)) yetkili = true;
    if (!yetkili) return y.code(403).send({ hata: 'Olayı bu olay türünün Olay Yöneticisi rolü devralır.' });
    if (x.olay_yoneticisi_ref === o.kullanici) return y.code(409).send({ hata: 'Olayı zaten yönetiyorsunuz.' });
    await olayKaydiKayitGuncelle(b.db, { kimlik: esit(id) }, { olay_yoneticisi_ref: o.kullanici, devralma_zamani: SIMDI });
    const ad = (await b.db.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.ad_soyad ?? '';
    await olayHaber(b.db, x, `devral:${Date.now()}`, `Olay Yöneticisi Devraldı: ${x.olay_no}`, `${x.olay_turu} olayını ${ad} devraldı.`);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Olay Yöneticisi Devraldı', nesneTuru: 'Olay', nesneKimligi: id, eski: { yonetici: x.olay_yoneticisi_ref }, yeni: { yonetici: o.kullanici }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/olay/:id/sureklilik', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { seviye } = (i.body ?? {}) as { seviye?: string };
    if (o.grup !== LGM || !UUID.test(id)) return yok(y);
    const x = (await b.db.query(`SELECT kimlik, olay_turu, olay_no, olay_yoneticisi_ref, sureklilik_seviyesi FROM olay_kaydi WHERE kimlik = $1 AND durum = 'Açık'`, [id])).rows[0];
    if (!x) return yok(y);
    if (x.olay_yoneticisi_ref !== o.kullanici) return y.code(403).send({ hata: 'Süreklilik seviyesini olayı devralan Olay Yöneticisi kaydeder.' });
    if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_SUREKLILIK_SEVIYESI' AND deger = $1`, [seviye ?? ''])).rowCount) return y.code(400).send({ hata: 'Süreklilik seviyesini seçiniz.' });
    if (x.sureklilik_seviyesi === seviye) return { tamam: true };
    await olayKaydiKayitGuncelle(b.db, { kimlik: esit(id) }, { sureklilik_seviyesi: seviye, seviye_zamani: SIMDI });
    await olayHaber(b.db, x, `seviye:${Date.now()}`, `Süreklilik Seviyesi: ${x.olay_no}`, `${x.olay_turu}: süreklilik seviyesi ${x.sureklilik_seviyesi ? `${x.sureklilik_seviyesi} → ` : ''}${seviye}.`);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Süreklilik Seviyesi', nesneTuru: 'Olay', nesneKimligi: id, eski: { seviye: x.sureklilik_seviyesi }, yeni: { seviye }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-261: olay türüne göre ilk müdahale eden, olay yöneticisi ve bilgilendirilecekler.
  s.post('/olay-komutasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; ozet?: string; dosya?: string };
    if (o.grup !== LGM) return yok(y);
    const k = anahtarla(KOMUTA, g.tur); if (!k || !g.ozet?.trim()) return y.code(400).send({ hata: 'Olay türü ve özeti girmenizi rica ederiz.' });
    if (g.dosya && (!UUID.test(g.dosya) || !(await dosyaErisimi(b.db, o.kullanici, g.dosya)))) return yok(y);
    return islem(async (c) => {
      const r = (await olayKaydiKayitEkle(c, { olay_turu: g.tur, ozet: g.ozet!.trim(), dosya_ref: g.dosya ?? null, acan_ref: o.kullanici, olay_no: `LGM-OL-${String(await sayac(c, 'olay-kaydi')).padStart(5, '0')}` }, ['kimlik'])).rows[0];
      // Kurumsal krizde ilk müdahale olayı açan ilgili Direktördür.
      const ilk = k.ilk ? await sahipleri(c, k.ilk) : [o.kullanici]; const yon: string[] = []; for (const x of k.yonetici) yon.push(...await sahipleri(c, x)); const bil: string[] = []; for (const x of k.bilgi) bil.push(...await sahipleri(c, x));
      await bildir(c, { olay: `olay:${r.kimlik}:ilk`, kullanicilar: ilk, baslik: `İlk Müdahale: ${g.tur}`, ozet: g.ozet!.trim(), oncelik: 'Kritik', sms: true, acil: true });
      await bildir(c, { olay: `olay:${r.kimlik}:yon`, kullanicilar: yon, baslik: `Olay Yöneticisi: ${g.tur}`, ozet: g.ozet!.trim(), oncelik: 'Kritik', sms: true, acil: true });
      await bildir(c, { olay: `olay:${r.kimlik}:bil`, kullanicilar: bil, baslik: `Bilgi: ${g.tur}`, ozet: g.ozet!.trim(), oncelik: 'Yüksek' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Olay Komutası', nesneTuru: 'Olay', nesneKimligi: r.kimlik, yeni: { tur: g.tur }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      if (g.tur === 'BT Kesintisi veya Veri İhlali') { // YG-1282
        for (const [gorev, rol] of BT_KOMUTA) { const kisi = await sahipleri(c, rol); if (kisi.length) await bildir(c, { olay: `olay-komuta:${r.kimlik}:${gorev}`, kullanicilar: kisi, baslik: `${gorev}: ${g.tur}`, ozet: `${g.ozet!.trim()} · Kurtarma sırası: ${KURTARMA_SIRASI.join(' → ')}`, oncelik: 'Kritik', acil: true }); }
        return { kimlik: r.kimlik, ilkMudahale: k.ilk ?? 'İlgili Direktör', olayYoneticisi: k.yonetici, bilgilendirilen: k.bilgi, komuta: Object.fromEntries([...BT_KOMUTA, ['Tedarikçi', 'Barındırma sağlayıcısı (sözleşmedeki irtibat)']]), kurtarmaSirasi: KURTARMA_SIRASI };
      }
      return { kimlik: r.kimlik, ilkMudahale: k.ilk ?? 'İlgili Direktör', olayYoneticisi: k.yonetici, bilgilendirilen: k.bilgi };
    });
  });

  // YG-1282: kurtarma adımları sırayla işlenir; önceki hizmet açılmadan sonraki açılmaz, başarısız adımda geri dönüş kaydedilir. Adımı Teknik Kurtarma Lideri (Bilgi İşlem Uzmanı) veya Bilgi İşlem Uzmanı girer.
  s.get('/olay/:id/kurtarma', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (i.oturum!.grup !== LGM || !UUID.test(id)) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [i.oturum!.kullanici, OLAY_IZLEYEN])).rowCount) return yok(y); // DNT-92
    const adimlar =(await b.db.query(`SELECT sira, hizmet, sonuc, aciklama, zaman FROM olay_kurtarma_adimi WHERE olay_ref = $1 ORDER BY zaman`, [id])).rows;
    const acilan = new Set(adimlar.filter((x) => x.sonuc === 'Açıldı').map((x) => x.hizmet as string));
    return { sira: KURTARMA_SIRASI, adimlar, siradaki: KURTARMA_SIRASI.find((h) => !acilan.has(h)) ?? null };
  });
  s.post('/olay/:id/kurtarma-adimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { hizmet?: string; sonuc?: string; aciklama?: string };
    if (o.grup !== LGM || !UUID.test(id)) return yok(y);
    const ol = (await b.db.query(`SELECT olay_turu FROM olay_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!ol || ol.olay_turu !== 'BT Kesintisi veya Veri İhlali') return yok(y);
    const yetkili = [...await sahipleri(b.db, 'Bilgi İşlem Uzmanı'), ...await sahipleri(b.db, 'Bilgi İşlem Uzmanı')];
    if (!yetkili.includes(o.kullanici)) return y.code(403).send({ hata: 'Kurtarma adımını Teknik Kurtarma Lideri veya Bilgi İşlem Uzmanı girer.' });
    const sira = KURTARMA_SIRASI.indexOf(g.hizmet ?? '');
    if (sira < 0 || !['Açıldı', 'Başarısız – Geri Dönüldü'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Hizmet ve sonuç seçiniz.' });
    if (g.sonuc !== 'Açıldı' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Başarısız adımda geri dönüş açıklaması zorunludur.' });
    const acilan = new Set((await b.db.query(`SELECT hizmet FROM olay_kurtarma_adimi WHERE olay_ref = $1 AND sonuc = 'Açıldı'`, [id])).rows.map((x) => x.hizmet as string));
    if (acilan.has(g.hizmet!)) return y.code(409).send({ hata: 'Bu hizmet açılmıştır.' });
    const eksik = KURTARMA_SIRASI.slice(0, sira).find((h) => !acilan.has(h));
    if (eksik) return y.code(409).send({ hata: `Kurtarma sırası gereği önce ${eksik} hizmeti açılmalıdır.` });
    await b.db.query(`INSERT INTO olay_kurtarma_adimi (olay_ref, sira, hizmet, sonuc, aciklama, yapan_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [id, sira + 1, g.hizmet, g.sonuc, g.aciklama?.trim() || null, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurtarma Adımı', nesneTuru: 'Olay', nesneKimligi: id, yeni: { hizmet: g.hizmet, sonuc: g.sonuc }, gerekce: g.aciklama?.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YK-1: öneri ve kapatma düğmeleri kayıt uçlarıyla aynı denetimle gösterilir.
  // NBT-1 (CEO 24.12.2026): Operasyon Müdürü nöbet tutmaz; öneri makamı Operasyon Müdürüdür (makam zinciri değişmez).
  const olaganustuOnerir = (k: string) => rolVar(k, [OPM]);
  const olaganustuBitirir = (k: string) => rolVar(k, [OPM, GMY, 'CEO']);
  s.get('/olaganustu/yetki', oturumlu, async (i, y) => i.oturum!.grup !== LGM ? yok(y) : { oneriVerir: await olaganustuOnerir(i.oturum!.kullanici), bitirir: await olaganustuBitirir(i.oturum!.kullanici) });
  // YG-1489, D-028: Operasyon Müdürü önerir, GMY görüş, CEO ilan eder; ulaşılamazsa GMY.
  s.post('/olaganustu/oneri', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { bolge?: string; olay?: string };
    if (!(await olaganustuOnerir(o.kullanici))) return y.code(403).send({ hata: 'Öneriyi Operasyon Müdürü yapar.' });
    if (!g.bolge?.trim() || !g.olay?.trim()) return y.code(400).send({ hata: 'Bölge ve olayı girmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL LIMIT 1`)).rowCount) return y.code(409).send({ hata: 'Açık bir Olağanüstü Olay Dönemi bulunmaktadır.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO olaganustu_onerisi (bolge, olay, oneren_ref) VALUES ($1,$2,$3) RETURNING kimlik`, [g.bolge!.trim(), g.olay!.trim(), o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Olağanüstü Dönem İlanı', baslik: `${g.bolge!.trim()} · Olağanüstü Olay Dönemi`, ozet: g.olay!.trim(), oncelik: 'Kritik', hazirlayan: o.kullanici, zincir: [await rolId(c, GMY), await rolId(c, 'CEO')], nesneTuru: 'Olağanüstü Öneri', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik };
    });
  });
  s.post('/olaganustu/oneri/:id/gmy-ilan', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const gerekce = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!UUID.test(id) || !(await rolVar(o.kullanici, [GMY]))) return yok(y);
    if (!gerekce) return y.code(400).send({ hata: 'CEO’ya ulaşılamadığını belirten gerekçeyi yazmanızı rica ederiz.' });
    return islem(async (c) => {
      const u = (await c.query(`UPDATE olaganustu_onerisi SET durum = 'İlan Edildi' WHERE kimlik = $1 AND durum = 'Görüşte' RETURNING bolge, olay, oneren_ref`, [id])).rows[0];
      if (!u) throw Object.assign(new Error('Öneri sonuçlanmıştır.'), { statusCode: 409 });
      await kartlariKapat(c, { tur: 'Olağanüstü Dönem İlanı', nesne: id }, 'Onaylandı');
      const donem = await donemIlan(c, { bolge: u.bolge, olay: u.olay, ilanEden: o.kullanici, oneren: u.oneren_ref }, b.webAdresi);
      await bildir(c, { olay: `ood-gmy:${donem}`, kullanicilar: await sahipleri(c, 'CEO'), baslik: 'Olağanüstü Olay Dönemi GMY Tarafından İlan Edildi', ozet: gerekce, oncelik: 'Kritik', sms: true, acil: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Olağanüstü Dönem İlanı (GMY)', nesneTuru: 'Olağanüstü Dönem', nesneKimligi: donem, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { donem };
    });
  });
  s.post('/olaganustu/bitir', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (!(await olaganustuBitirir(o.kullanici))) return y.code(403).send({ hata: 'Dönemi Operasyon Müdürü, Genel Müdür Yardımcısı veya CEO kapatır.' });
    return islem(async (c) => {
      const d = (await c.query(`UPDATE olaganustu_donem SET bitis = now() WHERE bitis IS NULL RETURNING kimlik, bolge, baslangic, bitis`)).rows[0];
      if (!d) throw Object.assign(new Error('Açık Olağanüstü Olay Dönemi bulunmamaktadır.'), { statusCode: 409 });
      await donemBildir(c, d.kimlik, d.bolge ?? '', { bas: gunAy(d.baslangic), bit: gunAy(d.bitis) }, 'son', o.kullanici, b.webAdresi);
      await kartAc(c, { tur: 'Duyuru Şeridi', kategori: 'gorev', baslik: `Web Sitesi Duyuru Şeridini Kaldır · ${d.bolge ?? ''}`, ozet: 'Olağanüstü Olay Dönemi sona erdi; şeridin kaldırılmasını Ticari İşler Direktörlüğüne yaptırınız.', oncelik: 'Yüksek', sahipRol: await rolId(c, 'Genel Müdür Yardımcısı'), nesneTuru: 'Olağanüstü Dönem', nesneKimligi: d.kimlik }); // YG-1542
      await (await import('./serit.js')).donemSeridiniKaldirt(c, d.kimlik);
      return { tamam: true };
    });
  });
  s.get('/olaganustu/sira', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== LGM) return yok(y);
    return (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.olusturma_zamani, y.yat_adi, m.olay_turu, ${ACILIYET} AS sira FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN acil_mudahale m ON m.dosya_ref = d.kimlik AND m.durum <> 'Kapalı' WHERE d.statu = 'Aktif' ORDER BY sira, d.olusturma_zamani LIMIT 200`)).rows;
  });

  // YG-1481, YG-277: 112, marina, Operasyon Müdürü ve resmî muhatap temas kayıtları; refakatli girişte BLD-56 ve görev.
  s.post('/acil/:dosya/temas', oturumlu, async (i, y) => {
    const o = i.oturum!; const { dosya } = i.params as { dosya: string }; const g = (i.body ?? {}) as { tur?: string; ozet?: string };
    if (!UUID.test(dosya) || !(await dosyaErisimi(b.db, o.kullanici, dosya))) return yok(y);
    if (!TEMAS.includes(g.tur ?? '') || !g.ozet?.trim()) return y.code(400).send({ hata: 'Muhatap ve özeti girmenizi rica ederiz.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO acil_temas_kaydi (dosya_ref, tur, ozet, kaydeden_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [dosya, g.tur, g.ozet!.trim(), o.kullanici])).rows[0];
      if (g.tur === 'Refakatli Giriş') {
        const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
        const t = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [dosya])).rows[0]; const hat = await destekHatti(c);
        const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
        if (t && hat && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld56:${r.kimlik}`, kod: 'BLD-56', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Yata Giriş`, telefon: t.telefon, eposta: t.eposta, acil: true, alanlar: { saat, time: saat, 'bağlantı': b.webAdresi, link: b.webAdresi, telefon: hat, phone: hat } });
        if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Refakatli Giriş Araması', kategori: 'islem', baslik: `${d.dosya_no} · Bilgilendirme Araması`, ozet: 'İlk iş günü bilgilendirme araması', oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
      }
      return { kimlik: r.kimlik };
    });
  });
  s.get('/acil/:dosya/temas', oturumlu, async (i, y) => {
    const { dosya } = i.params as { dosya: string };
    if (!UUID.test(dosya) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, dosya))) return yok(y);
    return (await b.db.query(`SELECT tur, ozet, zaman FROM acil_temas_kaydi WHERE dosya_ref = $1 ORDER BY zaman DESC`, [dosya])).rows;
  });

  // YG-277, TZ-3 (CEO 26.11.2026): çevresel olayda resmî bildirim süreleri; değer girilmeden "süre parametresi bekleniyor" görünür. Değeri Hukuk, Risk ve Uyum Direktörü girer.
  s.get('/acil/resmi-bildirim-sureleri', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const l = (await b.db.query(`SELECT muhatap, sure_saat, dayanak FROM resmi_bildirim_suresi ORDER BY muhatap`)).rows;
    const hud = (await rolSahibiMi(b.db, await rolId(b.db, 'Hukuk, Risk ve Uyum Direktörü'), i.oturum!.kullanici));
    return { duzenler: hud, sureler: l };
  });
  s.post('/acil/resmi-bildirim-suresi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { muhatap?: string; saat?: number; dayanak?: string };
    if (!(await rolSahibiMi(b.db, await rolId(b.db, 'Hukuk, Risk ve Uyum Direktörü'), o.kullanici))) return y.code(403).send({ hata: 'Resmî bildirim süresini Hukuk, Risk ve Uyum Direktörü girer.' });
    if (!(Number(g.saat) > 0) || !g.dayanak?.trim()) return y.code(400).send({ hata: 'Süre (saat) ve mevzuat dayanağı zorunludur.' });
    const r = await b.db.query(`UPDATE resmi_bildirim_suresi SET sure_saat = $2, dayanak = $3, giren_ref = $4, guncelleme_zamani = now() WHERE muhatap = $1`, [g.muhatap, Number(g.saat), g.dayanak.trim(), o.kullanici]);
    if (!r.rowCount) return y.code(400).send({ hata: 'Muhatap geçersizdir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Resmî Bildirim Süresi', nesneTuru: 'Parametre', nesneKimligi: g.muhatap, yeni: { saat: Number(g.saat), dayanak: g.dayanak.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-273: arama sırası ve hizmet verme sicilde; müsaitlik ve beyan edilen yanıt süresi firma tarafından güncel tutulur.
  s.post('/firma/:id/acil-bilgi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { hizmetVerir?: boolean; aramaSirasi?: number };
    if (!UUID.test(id)) return yok(y);
    if (!(await rolVar(o.kullanici, ['Paydaş Yönetimi Uzmanı']))) return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    if (typeof g.hizmetVerir !== 'boolean' || !(Number(g.aramaSirasi) > 0)) return y.code(400).send({ hata: 'Acil hizmet durumu ve arama sırasını girmenizi rica ederiz.' });
    const r = await kurulusGuncelle(b.db, { kimlik: id }, { acil_hizmet_verir: g.hizmetVerir, acil_arama_sirasi: g.aramaSirasi });
    return r.rowCount ? { tamam: true } : yok(y);
  });
  // EKSD-8 (CEO 22.12.2026): kutu firmanın kayıtlı müsaitliği ve yanıt süresiyle dolu açılır.
  s.get('/firma-portal/acil-musaitlik', oturumlu, async (i, y) => {
    const f = await firmam(i.oturum!.kullanici); if (!f) return yok(y);
    const r = (await b.db.query(`SELECT acil_musaitlik, acil_yanit_dk FROM kurulus WHERE kimlik = $1`, [f])).rows[0];
    return { musait: r?.acil_musaitlik ?? null, yanitDk: r?.acil_yanit_dk ?? null };
  });
  s.post('/firma-portal/acil-musaitlik', oturumlu, async (i, y) => {
    const f = await firmam(i.oturum!.kullanici); const g = (i.body ?? {}) as { musait?: boolean; yanitDk?: number };
    if (!f) return yok(y);
    // EKSD-8 (CEO 22.12.2026): müsait değilken süre alanı gizlidir; süre gelmezse kayıtlı süre korunur.
    if (typeof g.musait !== 'boolean' || (g.musait && !(Number(g.yanitDk) > 0)) || (g.yanitDk !== undefined && g.yanitDk !== null && !(Number(g.yanitDk) > 0))) return y.code(400).send({ hata: 'Müsaitlik ve yanıt süresini girmenizi rica ederiz.' });
    await kurulusGuncelle(b.db, { kimlik: f }, { acil_musaitlik: g.musait, ...(Number(g.yanitDk) > 0 ? { acil_yanit_dk: Number(g.yanitDk) } : {}), acil_musaitlik_zamani: SIMDI }); // YG-327
    return { tamam: true };
  });

  // YG-210, K-216: firma, yat sahibi ve koordinatör kodlu onayı; acilde iş beklemez, acil olmayanda başlamadan tamamlanır.
  s.post('/dosya/:id/kurtarma', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { hizmet?: string; saglayici?: string; acil?: boolean };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!['Kurtarma', 'Çekme / Refakat', 'Dalgıçlık', 'Birden Fazla'].includes(g.hizmet ?? '') || !g.saglayici || !UUID.test(g.saglayici)) return y.code(400).send({ hata: 'Hizmet türü ve sağlayıcıyı seçmenizi rica ederiz.' });
    const d = (await b.db.query(`SELECT d.dosya_no, d.yazisma_dili, d.dosya_niteligi, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
    const yt = (await b.db.query(`SELECT t.kimlik, t.kisi_adi_soyadi, t.telefon, t.eposta, t.kullanici_ref FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif LIMIT 1`, [id])).rows[0];
    if (!yt) return y.code(409).send({ hata: 'Yat sahibi kaydı bulunamadı.' });
    if (!(await b.db.query(`SELECT 1 FROM kurulus WHERE kimlik = $1`, [g.saglayici])).rowCount) return yok(y);
    { const kb = await kurtarmaBelgeEngeli(b.db, g.saglayici, g.hizmet!); if (kb) return y.code(409).send({ hata: kb }); } // YG-337
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO kurtarma_operasyonu (dosya_ref, hizmet_turu, saglayici_ref, acil, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [id, g.hizmet, g.saglayici, Boolean(g.acil), o.kullanici])).rows[0];
      const on = await onayTalebiAc(c, { dosya: id, ony: 'ONY-30', dil: dilKod(d.yazisma_dili), alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'bağlantı': b.webAdresi, link: b.webAdresi }, aliciAd: yt.kisi_adi_soyadi, telefon: yt.telefon, eposta: yt.eposta, kullanici: yt.kullanici_ref, nesneTuru: 'Kurtarma', nesneKimligi: r.kimlik, hazirlayan: o.kullanici, webAdresi: b.webAdresi, konu: `${d.dosya_no} Kurtarma Sözleşmesi` });
      await c.query(`UPDATE kurtarma_operasyonu SET onay_talebi_ref = $2 WHERE kimlik = $1`, [r.kimlik, on.kimlik]);
      await (await import('./belge_uret.js')).belgeUret(c, { tur: 'Kurtarma Sözleşmesi', nesne: r.kimlik, dosya: id }); // YG-590
      const firma = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [g.saglayici])).rows.map((x) => x.kullanici_ref as string);
      await bildir(c, { olay: `kurtarma:${r.kimlik}:firma`, kullanicilar: firma, baslik: `${d.dosya_no} · Kurtarma Sözleşmesi Onayı`, ozet: `Onay için: ${b.webAdresi}`, oncelik: g.acil ? 'Kritik' : 'Yüksek', sms: true, acil: Boolean(g.acil) });
      await kartAc(c, { tur: 'Kurtarma Koordinatör Onayı', kategori: 'islem', baslik: `${d.dosya_no} · Kurtarma Koordinatör Onayı`, ozet: g.hizmet, oncelik: g.acil ? 'Kritik' : 'Yüksek', sahipRol: await rolId(c, TOD), nesneTuru: 'Kurtarma', nesneKimligi: r.kimlik });
      await kurtarmaKoordinatorSuresi(c, r.kimlik); // NBT-K1: mesai dışında 15 dakikada onay gelmezse GMY'ye çıkar
      return { kimlik: r.kimlik };
    });
  });
  // YK-1: koordinatör onayını Teknik ve Operasyon Direktörü verir (NBT-1, CEO 24.12.2026: nöbette Operasyon Müdürü katmanı yoktur; makam değişmez); ekrandaki onay alanı da bu denetimle gösterilir.
  // NBT-K1 A (CEO 24.12.2026): mesai dışında Direktöre 15 dakikada ulaşılamayıp makam GMY'ye çıktıysa GMY de onaylar; Direktörün onay yetkisi sürer.
  const koordinatorOnaylar = async (k: string, makam?: string) => (await rolVar(k, [TOD])) || (makam === GMY && (await rolVar(k, [GMY])));
  s.get('/dosya/:id/kurtarma', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    const tod = await koordinatorOnaylar(i.oturum!.kullanici); const gmy = !tod && (await koordinatorOnaylar(i.oturum!.kullanici, GMY));
    return (await b.db.query(`SELECT k.kimlik, k.hizmet_turu, k.acil, k.yat_sahibi_onay_zamani, k.firma_onay_zamani, k.koordinator_onay_zamani, k.koordinator_makam, k.baslama_zamani, u.ticari_unvan FROM kurtarma_operasyonu k JOIN kurulus u ON u.kimlik = k.saglayici_ref WHERE k.dosya_ref = $1 ORDER BY k.olusturma_zamani DESC`, [id])).rows.map((r) => ({ ...r, koordinatorOnaylar: tod || (gmy && r.koordinator_makam === GMY) }));
  });
  s.post('/kurtarma/:id/koordinator-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { kod } = (i.body ?? {}) as { kod?: string };
    if (!UUID.test(id)) return yok(y);
    const makam = (await b.db.query(`SELECT koordinator_makam FROM kurtarma_operasyonu WHERE kimlik = $1`, [id])).rows[0]?.koordinator_makam as string | undefined;
    if (!(await koordinatorOnaylar(o.kullanici, makam))) return y.code(403).send({ hata: 'Koordinatör onayını Teknik ve Operasyon Direktörü verir; mesai dışında 15 dakikada ulaşılamazsa Genel Müdür Yardımcısı verir.' });
    if (!(await kodDogru(o.kullanici, kod))) return y.code(401).send({ hata: 'Onay kodu hatalıdır.' });
    const r = await b.db.query(`UPDATE kurtarma_operasyonu SET koordinator_onay_zamani = now(), koordinator_ref = $2 WHERE kimlik = $1 AND koordinator_onay_zamani IS NULL`, [id, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Onay verilmiştir.' });
    await kartKapat(b.db, 'Kurtarma Koordinatör Onayı', id);
    return { tamam: true };
  });
  s.get('/firma-portal/kurtarma', oturumlu, async (i, y) => {
    const f = await firmam(i.oturum!.kullanici);
    if (!f) return yok(y);
    return (await b.db.query(`SELECT k.kimlik, k.hizmet_turu, k.acil, k.firma_onay_zamani, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM kurtarma_operasyonu k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.saglayici_ref = $1 ORDER BY k.olusturma_zamani DESC`, [f])).rows;
  });
  s.post('/firma-portal/kurtarma/:id/onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { kod } = (i.body ?? {}) as { kod?: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT firma_onay_zamani FROM kurtarma_operasyonu WHERE kimlik = $1 AND saglayici_ref = $2`, [id, f])).rows[0];
    if (!k) return yok(y);
    if (k.firma_onay_zamani) return y.code(409).send({ hata: 'Onay verilmiştir.' });
    if (!(await kodDogru(o.kullanici, kod))) return y.code(401).send({ hata: 'Onay kodu hatalıdır.' });
    if (!(await b.db.query(`UPDATE kurtarma_operasyonu SET firma_onay_zamani = now(), firma_onaylayan_ref = $2 WHERE kimlik = $1 AND firma_onay_zamani IS NULL`, [id, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Onay verilmiştir.' }); // DNT-76
    return { tamam: true };
  });
  // YG-276: liman izni, dalış planı ve enerji izolasyonu olmadan dalış başlamaz; acil olmayanda üçlü onay başlamadan tamamlanır.
  s.post('/kurtarma/:id/baslat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { limanIzni?: string; dalisPlani?: string; enerjiIzolasyonu?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT * FROM kurtarma_operasyonu WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.baslama_zamani) return y.code(409).send({ hata: 'Operasyon başlamıştır.' });
    if (!k.acil && (!k.yat_sahibi_onay_zamani || !k.firma_onay_zamani || !k.koordinator_onay_zamani)) return y.code(409).send({ hata: 'Üç tarafın kodlu onayı tamamlandığında iş başlayacaktır.' });
    if (DALIS.includes(k.hizmet_turu)) {
      const ok = [g.limanIzni, g.dalisPlani, g.enerjiIzolasyonu].every((x) => x && UUID.test(x));
      if (!ok) return y.code(409).send({ hata: 'Liman izni, dalış planı ve enerji izolasyonu kaydı tamamlandığında güvenliğiniz için dalış görevi başlatılabilir.' });
    }
    if (!(await b.db.query(`UPDATE kurtarma_operasyonu SET baslama_zamani = now(), liman_izni_belge = $2, dalis_plani_belge = $3, enerji_izolasyon_belge = $4 WHERE kimlik = $1 AND baslama_zamani IS NULL`, [id, g.limanIzni ?? null, g.dalisPlani ?? null, g.enerjiIzolasyonu ?? null])).rowCount) return y.code(409).send({ hata: 'Operasyon başlamıştır.' }); // DNT-76
    return { tamam: true };
  });
  s.post('/kurtarma/:id/saglayici-gorunur', oturumlu, async (i, y) => { // YG-486
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT dosya_ref FROM kurtarma_operasyonu WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    await b.db.query(`UPDATE kurtarma_operasyonu SET saglayici_aciklama_onayi = true WHERE kimlik = $1`, [id]);
    return { tamam: true };
  });

  // YG-1658: konum 10 dakikada bir; izin yoksa yatın kayıtlı konumu; nöbetçi ve kullanıcı durdurabilir; firma varınca kendiliğinden durur.
  s.post('/portal/acil/:talep/konum', oturumlu, async (i, y) => {
    const o = i.oturum!; const { talep } = i.params as { talep: string }; const g = (i.body ?? {}) as { enlem?: number; boylam?: number };
    if (!UUID.test(talep)) return yok(y);
    const a = (await b.db.query(`SELECT aktif FROM acil_konum WHERE talep_ref = $1 AND kullanici_ref = $2`, [talep, o.kullanici])).rows[0];
    if (!a) return yok(y);
    if (!a.aktif) return { durdu: true };
    if (typeof g.enlem === 'number' && typeof g.boylam === 'number') {
      if (Math.abs(g.enlem) > 90 || Math.abs(g.boylam) > 180) return y.code(400).send({ hata: 'Konumu kontrol etmenizi rica ederiz.' });
      await b.db.query(`INSERT INTO konum_kaydi (talep_ref, enlem, boylam, kaynak) VALUES ($1,$2,$3,'Cihaz')`, [talep, g.enlem, g.boylam]);
    } else await b.db.query(`INSERT INTO konum_kaydi (talep_ref, kaynak, metin) SELECT t.kimlik, 'Kayıtlı Konum', t.yat_mevcut_konumu FROM talep t WHERE t.kimlik = $1`, [talep]);
    return { durdu: false };
  });
  // YG-1658: ekran kapalıyken mobil uygulama konumu arka planda 10 dakikada bir gönderir. Uygulamaya talebe ve kullanıcıya bağlı, 48 saat geçerli imzalı belirteç verilir;
  // arka plan gönderimi oturum çerezi taşımaz, belirteçle yazar. Gönderim durdurulmuşsa (nöbetçi, kullanıcı, sahaya varış) yanıt durdu döner ve uygulama gönderimi keser.
  const konumImzasi = (talep: string, kullanici: string, son: number) => createHmac('sha256', b.anahtar).update(`acil-konum:${talep}:${kullanici}:${son}`).digest('hex').slice(0, 40);
  s.post('/portal/acil/:talep/konum-belirteci', oturumlu, async (i, y) => {
    const o = i.oturum!; const { talep } = i.params as { talep: string };
    if (!UUID.test(talep) || !(await b.db.query(`SELECT 1 FROM acil_konum WHERE talep_ref = $1 AND kullanici_ref = $2 AND aktif`, [talep, o.kullanici])).rowCount) return yok(y);
    const son = Date.now() + 48 * 3_600_000;
    return { belirtec: `${talep}.${o.kullanici}.${son}.${konumImzasi(talep, o.kullanici, son)}` };
  });
  s.post('/portal/acil-konum-arka', async (i, y) => {
    const g = (i.body ?? {}) as { belirtec?: string; enlem?: number; boylam?: number };
    const [talep, kullanici, son, imza] = String(g.belirtec ?? '').split('.');
    const dogru = Boolean(talep && kullanici && son && imza && UUID.test(talep) && Number(son) > Date.now() && imza.length === 40
      && timingSafeEqual(Buffer.from(imza), Buffer.from(konumImzasi(talep, kullanici, Number(son)))));
    if (!dogru) return y.code(401).send({ hata: 'Belirteç geçersiz veya süresi dolmuş.' });
    const a = (await b.db.query(`SELECT aktif FROM acil_konum WHERE talep_ref = $1 AND kullanici_ref = $2`, [talep, kullanici])).rows[0];
    if (!a?.aktif) return { durdu: true };
    if (typeof g.enlem !== 'number' || typeof g.boylam !== 'number' || Math.abs(g.enlem) > 90 || Math.abs(g.boylam) > 180) return y.code(400).send({ hata: 'Konumu kontrol etmenizi rica ederiz.' });
    await b.db.query(`INSERT INTO konum_kaydi (talep_ref, enlem, boylam, kaynak) VALUES ($1,$2,$3,'Cihaz')`, [talep, g.enlem, g.boylam]);
    return { durdu: false };
  });
  s.post('/portal/acil/:talep/konum-durdur', oturumlu, async (i, y) => {
    const o = i.oturum!; const { talep } = i.params as { talep: string };
    if (!UUID.test(talep)) return yok(y);
    const r = await b.db.query(`UPDATE acil_konum SET aktif = false, durduran = 'Kullanıcı', durma_zamani = now() WHERE talep_ref = $1 AND kullanici_ref = $2 AND aktif`, [talep, o.kullanici]);
    return r.rowCount ? { tamam: true } : yok(y);
  });
  // DNT-Ö1 (CEO 15.12.2026): canlı konum kişisel veridir. Görür: o an nöbette olan iki nöbetçi (Dosya Sorumlusu, Teknik Uzman; NBT-1), talebin ilk sorumlusu ve dosyanın Dosya Sorumlusu,
  // Operasyon Müdürü ve üst kademesi. Durdurur: nöbetçi Dosya Sorumlusu, talebin ilk sorumlusu, dosyanın Dosya Sorumlusu ve (CEO 15.12.2026) Operasyon Müdürü ve üst kademesi. Her görüntüleme ve durdurma iz kaydına yazılır.
  const KONUM_UST = ['Operasyon Müdürü', 'Teknik ve Operasyon Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];
  const konumYetkisi = async (k: string) => {
    const { nobetci, NOBETCI_ROLLERI } = await import('./acil.js');
    const katman = new Set<string>(); for (const x of NOBETCI_ROLLERI) if ((await nobetci(b.db, x)) === k) katman.add(x);
    const ust = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, KONUM_UST])).rowCount);
    return { gorurHepsi: katman.size > 0 || ust, durdururHepsi: katman.has('Dosya Sorumlusu') || ust }; // CEO 15.12.2026: Operasyon Müdürü ve üst kademesi de durdurur
  };
  const KONUM_SORUMLU = `(t.ilk_sorumlu_ref = $1 OR d.dosya_sorumlusu_ref = $1)`;
  s.get('/acil-konum', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== LGM) return yok(y);
    const yt = await konumYetkisi(o.kullanici);
    const l = (await b.db.query(`SELECT a.talep_ref, t.talep_no, k.enlem, k.boylam, k.kaynak, k.metin, k.zaman, (${KONUM_SORUMLU} OR $2) durdurabilir FROM acil_konum a JOIN talep t ON t.kimlik = a.talep_ref LEFT JOIN dosya d ON d.kimlik = t.dosya_ref
      LEFT JOIN LATERAL (SELECT * FROM konum_kaydi x WHERE x.talep_ref = a.talep_ref ORDER BY x.zaman DESC LIMIT 1) k ON true WHERE a.aktif AND ($3 OR ${KONUM_SORUMLU}) ORDER BY a.olusturma_zamani DESC`, [o.kullanici, yt.durdururHepsi, yt.gorurHepsi])).rows;
    if (l.length) await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Acil Konum Görüntülendi', nesneTuru: 'Talep', nesneKimligi: l.map((x) => x.talep_no).join(', ').slice(0, 200), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return l;
  });
  s.post('/acil-konum/:talep/durdur', oturumlu, async (i, y) => {
    const o = i.oturum!; const { talep } = i.params as { talep: string };
    if (!UUID.test(talep) || o.grup !== LGM) return yok(y);
    const yt = await konumYetkisi(o.kullanici);
    const sorumlu = Boolean((await b.db.query(`SELECT 1 FROM talep t LEFT JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $2 AND ${KONUM_SORUMLU}`, [o.kullanici, talep])).rowCount);
    if (!yt.durdururHepsi && !sorumlu) return y.code(403).send({ hata: 'Konum gönderimini nöbetçi Dosya Sorumlusu, dosyanın Dosya Sorumlusu veya Operasyon Müdürü ve üst kademesi durdurur.' });
    const r = await b.db.query(`UPDATE acil_konum SET aktif = false, durduran = 'Nöbetçi', durma_zamani = now() WHERE talep_ref = $1 AND aktif`, [talep]);
    if (r.rowCount) await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Acil Konum Gönderimi Durduruldu', nesneTuru: 'Talep', nesneKimligi: talep, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/firma-portal/is-emri/:id/varis', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT dosya_ref, is_emri_turu FROM is_emri WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0];
    if (!e) return yok(y);
    await b.db.query(`UPDATE acil_konum a SET aktif = false, durduran = 'Sahaya Varış', durma_zamani = now() FROM dosya d WHERE d.kimlik = $1 AND d.talep_ref = a.talep_ref AND a.aktif`, [e.dosya_ref]);
    await isEmriGuncelle(b.db, { kimlik: id, acil_varis_zamani: null }, { acil_varis_zamani: SIMDI }); // YG-802
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sahaya Varış', nesneTuru: 'İş Emri', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
    return { tamam: true };
  });

  // YG-274: sağlayıcı AC iş emrinin sonuç kaydını portaldan girer (işlem, kaynak, risk, devam önerisi, öncesi/sonrası fotoğraf, tanıklı erişim). Kayıt bir kez girilir;
  // Dosya Sorumlusuna kontrol görevi düşer; devam / kapat kararını nöbetçi acil kapanışta verir.
  s.post('/firma-portal/is-emri/:id/acil-sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.dosya_ref, e.is_emri_no, e.statu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1 AND e.kurulus_ref = $2 AND e.is_emri_turu = 'AC'`, [id, f])).rows[0];
    if (!e) return yok(y);
    const g = (i.body ?? {}) as { yapilanIslem?: string; kaynak?: string; risk?: string; oneri?: string; once?: string[]; sonra?: string[]; erisimSekli?: string; tanikAdi?: string; tanikGorevi?: string; giris?: string; cikis?: string };
    const bos = [['Yapılan işlem', g.yapilanIslem], ['Kullanılan kaynak', g.kaynak], ['Riskin son durumu', g.risk], ['Tanık adı', g.tanikAdi], ['Tanığın görevi', g.tanikGorevi]].filter(([, v]) => !String(v ?? '').trim()).map(([a]) => a);
    if (bos.length) return y.code(400).send({ hata: `Eksik alan: ${bos.join(', ')}.` });
    if (!['Esas Onarıma Devam', 'Kapatılabilir'].includes(g.oneri ?? '')) return y.code(400).send({ hata: 'Devam önerisini seçiniz.' });
    if (!['Kaptan Gözetiminde', 'Yat Sahibi Gözetiminde', 'Yetkili Temsilci Gözetiminde', 'Marina Refakatinde'].includes(g.erisimSekli ?? '')) return y.code(400).send({ hata: 'Yata erişim şeklini seçiniz; kaptan yoksa marina refakati kaydedilir.' });
    const giris = new Date(g.giris ?? ''); const cikis = new Date(g.cikis ?? '');
    if (Number.isNaN(+giris) || Number.isNaN(+cikis) || cikis < giris || +cikis > Date.now() + 300_000) return y.code(400).send({ hata: 'Yata giriş ve çıkış saatini geçerli giriniz; çıkış girişten sonra olmalıdır.' });
    const once = [...new Set(g.once ?? [])]; const sonra = [...new Set(g.sonra ?? [])];
    if (!once.length || !sonra.length) return y.code(400).send({ hata: 'Müdahale öncesi ve sonrası en az birer fotoğraf yükleyiniz.' });
    if ([...once, ...sonra].some((x) => !UUID.test(x)) || (await b.db.query(`SELECT count(*)::int n FROM belge WHERE kimlik = ANY($1::uuid[]) AND bag_turu = 'İş Emri' AND bag_kimligi = $2`, [[...once, ...sonra], id])).rows[0].n !== new Set([...once, ...sonra]).size)
      return y.code(400).send({ hata: 'Fotoğraflar bu iş emrine yüklenmiş olmalıdır.' });
    return islem(async (c) => {
      const r = await c.query(`INSERT INTO acil_saglayici_kaydi (is_emri_ref, dosya_ref, yapilan_islem, kullanilan_kaynak, risk_son_durum, devam_onerisi, once_fotograflar, sonra_fotograflar, erisim_sekli, tanik_adi, tanik_gorevi, giris_zamani, cikis_zamani, giren_ref)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (is_emri_ref) DO NOTHING RETURNING kimlik`,
        [id, e.dosya_ref, g.yapilanIslem!.trim(), g.kaynak!.trim(), g.risk!.trim(), g.oneri, once, sonra, g.erisimSekli, g.tanikAdi!.trim(), g.tanikGorevi!.trim(), giris, cikis, o.kullanici]);
      if (!r.rowCount) throw Object.assign(new Error('Bu iş emri için sonuç kaydı girilmiştir.'), { statusCode: 409 });
      if (e.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Acil Sonuç Kaydı Kontrolü', kategori: 'gorev', baslik: `${e.dosya_no} · Sağlayıcı Acil Sonuç Kaydı`, ozet: `${e.is_emri_no}: ${g.oneri}. Riskin son durumu: ${g.risk!.trim().slice(0, 150)}. Acil kapanışta devam / kapat kararını veriniz.`, oncelik: 'Yüksek', sahipKullanici: e.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: e.dosya_ref });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Acil Sonuç Kaydı', nesneTuru: 'İş Emri', nesneKimligi: id, yeni: { oneri: g.oneri, erisim: g.erisimSekli, once: once.length, sonra: sonra.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      return { kimlik: r.rows[0].kimlik };
    });
  });
  s.get('/firma-portal/is-emri/:id/acil-sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND kurulus_ref = $2 AND is_emri_turu = 'AC'`, [id, f])).rowCount) return yok(y);
    return { kayit: (await b.db.query(`SELECT yapilan_islem, kullanilan_kaynak, risk_son_durum, devam_onerisi, cardinality(once_fotograflar) once, cardinality(sonra_fotograflar) sonra, erisim_sekli, tanik_adi, tanik_gorevi, giris_zamani, cikis_zamani, zaman FROM acil_saglayici_kaydi WHERE is_emri_ref = $1`, [id])).rows[0] ?? null };
  });
  /** LGM tarafı: dosyanın sağlayıcı acil sonuç kayıtları (acil kapanış kararına girdi). */
  s.get('/acil/:dosya/saglayici-sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { dosya } = i.params as { dosya: string };
    if (!UUID.test(dosya) || !(await dosyaErisimi(b.db, o.kullanici, dosya))) return yok(y);
    return { kayitlar: (await b.db.query(`SELECT k.kimlik, e.is_emri_no, u.ticari_unvan firma, k.yapilan_islem, k.kullanilan_kaynak, k.risk_son_durum, k.devam_onerisi, k.once_fotograflar, k.sonra_fotograflar, k.erisim_sekli, k.tanik_adi, k.tanik_gorevi, k.giris_zamani, k.cikis_zamani, k.zaman
      FROM acil_saglayici_kaydi k JOIN is_emri e ON e.kimlik = k.is_emri_ref JOIN kurulus u ON u.kimlik = e.kurulus_ref WHERE k.dosya_ref = $1 ORDER BY k.zaman`, [dosya])).rows };
  });
}
