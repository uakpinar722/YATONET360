import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import { Readable } from 'node:stream';
import { gorselMaskele } from './pdf.js';
import type { Pool, PoolClient } from 'pg';
import { birKez, disGonder } from './bildirim.js';
import { gonderimIsleyici } from './sigorta_gonderim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, doganGorevAc, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartKapat, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, tutar } from './metin.js';
import { onayFormKaydet, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { UUID, istanbulBugun } from './yat.js';
import { hizaEngeli } from './firma_ek.js';
import { Depo } from './depo.js';
import { SIMDI, dosyaAlanYaz, dosyaTarafiEkle, dosyaTarafiGuncelle } from './dosya_arayuz.js';
import { sistemBelgesiKaydet } from './belge_arayuz.js';
import { onayTalebiGuncelle } from './onay_arayuz.js';
import { R2 } from './para.js';
import { telefonBicimi } from './ana_veri.js';
import { yabanciBayrakliMi } from './bayrak.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const SECIMLER = ['İade', 'Montaj', 'Süreli Bekletme', 'Hurda-Bertaraf', 'Sigorta Eksperi İncelemesi İçin Bekletme'];
const ONAYLAR = ['ONY-03', 'ONY-06', 'ONY-07', 'ONY-08', 'ONY-09', 'ONY-09Y', 'ONY-10']; // YG-1864: ONY-09Y yer değiştirme
const TESLIM_GUN = 7; const PARCA_GUN = 30;

/** YG-475, YG-414: teslim kararı Kabul veya Koşullu Kabul (çekinceli); çekincede metin zorunlu. */
onayFormKaydet('Teslim Kararı', async (_db, _t, f) => (f?.teslimKarar === 'Koşullu Kabul' && !String(f?.cekince ?? '').trim() ? 'Çekincenizi yazmanızı rica ederiz.' : null));

/** YG-1500: yabancı sigortacılı yatta ONY-03 onayıyla Dosya Sorumlusuna belge desteği görevi. */
onaySonucKaydet('ONY-03', async (c, t, karar) => {
  if (karar !== 'Onaylandı' || !t.dosya_ref) return;
  const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
  if (d?.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Sigorta Belge Desteği', kategori: 'islem', baslik: `${d.dosya_no} · Sigorta Belge Desteği`, ozet: 'Sigorta şirketinin isteyebileceği rapor ve belgeler için destek.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
});

/** YG-1086: teslim öncesinde yetki yeniden kontrol edilir. */
export async function teslimYetkiEngeli(db: Db, dosya: string): Promise<string | null> {
  const t = (await db.query(`SELECT t.ihbar_yetki_durumu FROM dosya d JOIN talep t ON t.kimlik = d.talep_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (t && t.ihbar_yetki_durumu !== 'Doğrulandı') return 'Yetki doğrulanmadan teslim yapılamaz; yetki belgesi bekleniyor.';
  // YG-1086: yat sahibi tarafındaki kişinin yetki kaydı süresi dolmuş veya geçersizse teslim durur.
  if ((await db.query(`SELECT 1 FROM yetki_kaydi y JOIN dosya_tarafi t ON t.kimlik = y.dosya_tarafi_ref WHERE y.dosya_ref = $1 AND t.aktif AND t.taraf_rolu = 'Yat Sahibi' AND (y.yetki_durumu <> 'Geçerli' OR y.gecerlilik_bitisi < current_date) AND NOT EXISTS (SELECT 1 FROM yetki_kaydi z WHERE z.dosya_tarafi_ref = y.dosya_tarafi_ref AND z.yetki_durumu = 'Geçerli' AND (z.gecerlilik_bitisi IS NULL OR z.gecerlilik_bitisi >= current_date)) LIMIT 1`, [dosya])).rowCount) return 'Teslim alacak kişinin yetki kaydının süresi dolmuştur; yenilenmesi bekleniyor.';
  return null;
}

/**
 * YG-1434, FR-OPS-010: yatı teslim eden sırası Teknik Uzman, yoksa Saha Koordinatörü, o da yoksa Çözüm Ortağı ekip lideri (LGM adına görevli; teslimi
 * Dosya Sorumlusu uzaktan başlatır ve onaylar). "Yoksa" dosyada atanmış olmamaktır. Adaylar yalnız sıradaki ilk dolu gruptan gelir.
 */
export async function teslimEdenAdaylari(db: Db, dosya: string): Promise<{ rol: 'Teknik Uzman' | 'Saha Koordinatörü' | 'Çözüm Ortağı Ekip Lideri'; kisiler: { kullanici: string; ad: string }[] } | null> {
  const ekip = async (roller: string[]) => (await db.query(`SELECT DISTINCT ON (a.kullanici_ref) a.kullanici_ref kullanici, h.ad_soyad ad, a.olusturma_zamani FROM dosya_ekibi_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
      WHERE a.dosya_ref = $1 AND a.rol = ANY($2) AND a.bitis_zamani IS NULL ORDER BY a.kullanici_ref, a.olusturma_zamani`, [dosya, roller])).rows.sort((x, y) => +x.olusturma_zamani - +y.olusturma_zamani).map(({ kullanici, ad }) => ({ kullanici, ad }));
  const tu = await ekip(['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)']); if (tu.length) return { rol: 'Teknik Uzman', kisiler: tu };
  const ss = await ekip(['Saha Koordinatörü']); if (ss.length) return { rol: 'Saha Koordinatörü', kisiler: ss };
  const fr = (await db.query(`SELECT DISTINCT h.kimlik kullanici, h.ad_soyad ad FROM is_emri e JOIN kurulus_kullanici k ON k.kurulus_ref = e.kurulus_ref JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref
      WHERE e.dosya_ref = $1 AND e.is_emri_turu IN ('ON', 'EK', 'GR', 'AC') AND e.statu NOT IN ('İptal', 'Yerine Geçti', 'Taslak', 'İç Onayda') ORDER BY h.ad_soyad`, [dosya])).rows;
  return fr.length ? { rol: 'Çözüm Ortağı Ekip Lideri', kisiler: fr } : null;
}

/** YG-473: yetkisi doğrulanmamış ihbar edenin (kaptan) sözlü onayıyla ilave iş başlamaz; dosya yetki belgesi gelene kadar bekler. */
export async function ilaveIsYetkiEngeli(db: Db, dosya: string, tur: string): Promise<string | null> {
  if (tur !== 'EK' && tur !== 'ON') return null; // YG-1086: kapsam, ilave iş ve iş emrinde yeniden kontrol
  const t = (await db.query(`SELECT t.ihbar_yetki_durumu FROM dosya d JOIN talep t ON t.kimlik = d.talep_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  return t && t.ihbar_yetki_durumu !== 'Doğrulandı' ? (tur === 'EK' ? 'Yetki belgesi gelmeden ilave iş başlatılamaz; dosyayı Beklemede işaretlemenizi rica ederiz.' : 'Yetki doğrulanmadan onarım iş emri açılamaz; dosyayı Beklemede işaretlemenizi rica ederiz.') : null;
}

/** YG-099: yabancı bayraklı yatta belge ve kalış süresi işi kapsamalı. */
export async function yabanciBayrakEngeli(db: Db, dosya: string, hedefBitis?: string | null): Promise<string | null> {
  const y = (await db.query(`SELECT y.bayrak, y.yabanci_yat_belge_gecerlilik g, y.gecici_ithalat_bitis i, y.turkiye_kalis_bitis k FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!yabanciBayrakliMi(y?.bayrak)) return null;
  const bugun = istanbulBugun(); const s = (v: Date | string | null) => (v ? (typeof v === 'string' ? v.slice(0, 10) : v.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })) : null); // tarih alanı İstanbul günüyle (UTC kayması yok)
  // MTN-3 (CEO 26.11.2026): belge türü ve son tarihi; süresi dolmuşsa BLD-102S, geçerliyse dosya başına bir kez BLD-102.
  const belge = s(y.g) ? { tr: 'Yabancı Yat Belgesi', en: 'foreign yacht certificate', son: s(y.g)! } : s(y.i) ? { tr: 'Geçici İthalat İzni', en: 'temporary import permit', son: s(y.i)! } : null;
  if ((s(y.g) && s(y.g)! < bugun) || (s(y.i) && s(y.i)! < bugun)) {
    const dolan = s(y.g) && s(y.g)! < bugun ? { tr: 'Yabancı Yat Belgesi', en: 'foreign yacht certificate', son: s(y.g)! } : { tr: 'Geçici İthalat İzni', en: 'temporary import permit', son: s(y.i)! };
    await yabanciBilgilendir(db, dosya, 'BLD-102S', dolan, s(y.k));
    return 'Yabancı yat belgesinin süresi dolmuştur; iş emri planlanamaz.';
  }
  if (hedefBitis && s(y.k) && s(y.k)! < hedefBitis && !(await kalisBildir(db, dosya, hedefBitis, y.k))) return 'Planlanan bitiş Türkiye’de kalış süresini aşıyor; önce yat sahibine bildirim yapılmalıdır.';
  if (belge && s(y.k)) await yabanciBilgilendir(db, dosya, 'BLD-102', belge, s(y.k));
  await yabanciUnsurIsleri(db, dosya, belge);
  return null;
}

/**
 * YG-099: yabancı bayraklı yatta iş ilk kez planlanırken (dosya başına bir kez) yabancı unsur hukuk kontrolü otomatik geçer;
 * teklif ve sözleşmedeki hukuk ve yetkili mahkeme maddeleri onaylı şablondan gelir ve kullanıcı tarafından değiştirilemez.
 * Dosya Sorumlusuna gümrük müşaviri görevlendirme görevi açılır.
 */
async function yabanciUnsurIsleri(db: Db, dosya: string, belge: { tr: string; son: string } | null): Promise<void> {
  if (!(await birKez(db, 'yabanci_unsur', dosya))) return;
  const d = (await db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, y.bayrak FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d) return;
  await izYaz(db, { eylem: 'Yabancı Unsur Hukuk Kontrolü Otomatik Geçti', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { bayrak: d.bayrak, dayanak: 'Hukuk ve yetkili mahkeme maddeleri onaylı şablondan; değişiklik yok' }, sonuc: 'Başarılı' });
  if (d.dosya_sorumlusu_ref) await kartAc(db, { tur: 'Gümrük Müşaviri Görevlendirme', kategori: 'gorev', baslik: `${d.dosya_no} · Gümrük Müşavirini Görevlendiriniz`, ozet: `Bayrak: ${d.bayrak}${belge ? ` · ${belge.tr} son tarih ${gunAy(belge.son)}` : ''}`, sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/** MTN-3 (YG-099): yabancı bayraklı yatta belge ve kalış bilgilendirmesi (BLD-102) veya belge süresi dolmuş bildirimi (BLD-102S); dosya ve kod başına bir kez. */
async function yabanciBilgilendir(db: Db, dosya: string, kod: 'BLD-102' | 'BLD-102S', belge: { tr: string; en: string; son: string }, kalis: string | null): Promise<void> {
  const olay = `${kod.toLowerCase()}:${dosya}:${belge.son}`;
  if ((await db.query(`SELECT 1 FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`${olay}%`])).rowCount) return;
  const r = (await db.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, y.yat_adi, t.telefon, t.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 ORDER BY (t.telefon IS NOT NULL) DESC LIMIT 1`, [dosya])).rows[0];
  if (!r || r.vefat_isareti || (!r.telefon && !r.eposta)) return;
  const bs = gunAy(belge.son); const ks = kalis ? gunAy(kalis) : '';
  await yatTarafinaYaz(db, { olay, kod, dil: dilKod(r.yazisma_dili), konu: `${r.dosya_no} Belge ve Kalış Süresi`, telefon: r.telefon, eposta: r.eposta, alanlar: { Yat: r.yat_adi, Yacht: r.yat_adi, 'Belge türü': belge.tr, 'Document type': belge.en, 'belge sonu': bs, 'document end': bs, 'kalış sonu': ks, 'stay end': ks } });
}

/** YG-1446 (D-063): kalış süresi aşımında yat sahibine BLD-53 kendiliğinden gider (doğan görev: Dosya Sorumlusu arar); gitmişse veya gönderildiyse true. */
async function kalisBildir(db: Db, dosya: string, hedefBitis: string, kalis: Date | string): Promise<boolean> {
  const olay = `bld53:${dosya}:${hedefBitis}`;
  if ((await db.query(`SELECT 1 FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`${olay}%`])).rowCount) return true;
  const r = (await db.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, y.yat_adi, t.telefon, t.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 ORDER BY (t.telefon IS NOT NULL OR t.eposta IS NOT NULL) DESC LIMIT 1`, [dosya])).rows[0];
  if (!r || r.vefat_isareti || (!r.telefon && !r.eposta)) return false;
  const tarih = [gunAy(hedefBitis), gunAy(kalis)];
  // YG-099: kalış süresi aşımı bildirimi gidince Dosya Sorumlusuna yat sahibiyle iletişim görevi açılır.
  const ds = (await db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.dosya_sorumlusu_ref as string | undefined;
  if (ds) await kartAc(db, { tur: 'Kalış Süresi İletişimi', kategori: 'gorev', baslik: `${r.dosya_no} · Kalış Süresi Aşımı: Yat Sahibiyle Görüşünüz`, ozet: `Planlanan bitiş ${gunAy(hedefBitis)}, Türkiye'de kalış bitişi ${gunAy(kalis)}.`, sahipKullanici: ds, nesneTuru: 'Dosya', nesneKimligi: dosya });
  await yatTarafinaYaz(db, { olay, kod: 'BLD-53', dil: dilKod(r.yazisma_dili), konu: `${r.dosya_no} Türkiye’de Kalış Süresi`, telefon: r.telefon, eposta: r.eposta, alanlar: { Yat: r.yat_adi, Yacht: r.yat_adi, tarih, date: tarih, 'Dosya No': r.dosya_no, 'File No': r.dosya_no } });
  return true;
}

/**
 * Y-01 (K38): teslim onaysız (YG-1435 istisnası) kaydedildikten sonra akış onaylı teslimdeki gibi ilerler: bekleyen ONY-27 onayı iptal olur, Teslim Tutanağı ve Garanti
 * Belgesi üretilir, kapanış kendiliğinden denenir (kontroller yeşilse Teknik Kapalı, proforma muhasebeciye ve Fatura ve Tahsilat kartı; eksikse Dosya Sorumlusuna tek görev).
 */
export async function onaysizTeslimIlerlet(c: PoolClient, id: string, teslimKaydi: string): Promise<void> {
  await onayTalebiGuncelle(c, { dosya_ref: id, ony_kod: 'ONY-27', durum: 'Bekliyor' }, { durum: 'İptal' });
  await kartKapat(c, 'Teslimi Yeniden Başlat', id);
  const { belgeUret } = await import('./belge_uret.js');
  await belgeUret(c, { tur: 'Teslim Tutanağı', nesne: teslimKaydi, dosya: id });
  await belgeUret(c, { tur: 'Garanti Belgesi', nesne: teslimKaydi, dosya: id });
  await (await import('./kapanis_ozeti.js')).kapanisKendiliginden(c, id, 'Teslim, yat sahibinin onayı olmadan kaydedildi');
}

/**
 * Y-01 (K38): teslim onayında takılı kalan dosyaların kendiliğinden düzelmesi (zamanlanmış iş, dakikada bir; tekrar çağrılması güvenlidir).
 * (1) Onay bekleyen ONY-27 talebinin Teslim Tutanağı ve Garanti Belgesi hiç kuyruğa girmemişse (K37 öncesi başlatılan teslimler) kuyruğa alınır; yat sahibi belgeyi görüp onay verebilir.
 * (2) Teslim onaysız kaydedilmiş ama belgeleri üretilmemiş (akışı ilerlememiş) dosyada onaysizTeslimIlerlet bir kez çalışır.
 */
export async function teslimOnayOnarimi(db: Pool): Promise<number> {
  let n = 0;
  for (const r of (await db.query(`SELECT DISTINCT o.dosya_ref FROM onay_talebi o JOIN teslim_kaydi k ON k.dosya_ref = o.dosya_ref AND k.durum = 'Onay Bekliyor'
      WHERE o.ony_kod = 'ONY-27' AND o.durum = 'Bekliyor' AND o.son_gecerlilik > now() AND NOT EXISTS (SELECT 1 FROM belge_uretim u WHERE u.tur = 'Teslim Tutanağı' AND u.nesne = k.kimlik::text)`)).rows)
    if (await (await import('./ticari.js')).teslimBelgeleriniHazirla(db, r.dosya_ref)) n++;
  for (const r of (await db.query(`SELECT k.kimlik, k.dosya_ref FROM teslim_kaydi k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.durum = 'Teslim Edildi - Onay Verilmedi' AND d.statu = 'Aktif'
      AND NOT EXISTS (SELECT 1 FROM belge_uretim u WHERE u.tur = 'Teslim Tutanağı' AND u.nesne = k.kimlik::text)`)).rows) {
    const c = await db.connect();
    try { await c.query('BEGIN'); await onaysizTeslimIlerlet(c, r.dosya_ref, r.kimlik); await c.query('COMMIT'); n++; } catch (e) { await c.query('ROLLBACK').catch(() => {}); await izYaz(db, { aktor: null, eylem: 'Onaysız Teslim Akışı İlerletilemedi', nesneTuru: 'Dosya', nesneKimligi: r.dosya_ref, gerekce: (e as Error).message.slice(0, 300), sonuc: 'Başarısız', kanal: 'Sistem' }); } finally { c.release(); }
  }
  return n;
}

/** YG-1498, YG-481: yasal bekleme bitişi; hazır bildiriminden 7 gün sonra teslim alınmayan yat. */
export async function teslimIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const r of (await db.query(`SELECT k.teklif_ref, k.dosya_ref, k.cayma_bitis, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.dosya_sorumlusu_ref, d.vefat_isareti, t.telefon, t.eposta FROM on_bilgilendirme_cayma_kaydi k JOIN dosya d ON d.kimlik = k.dosya_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE k.cayma_bitis <= $1::timestamptz AND NOT k.erken_ifa_onayi AND k.cayma_zamani IS NULL`, [simdi])).rows) {
    if (!(await birKez(db, 'yasal_bekleme', r.teklif_ref))) continue;
    const tr = gunAy(simdi);
    if ((r.telefon || r.eposta) && !r.vefat_isareti) await yatTarafinaYaz(db, { olay: `bld50:${r.teklif_ref}`, kod: 'BLD-50', dil: dilKod(r.yazisma_dili), konu: `${r.dosya_no} Çalışmalara Başlama`, telefon: r.telefon, eposta: r.eposta, alanlar: { 'Dosya No': r.dosya_no, 'File No': r.dosya_no, tarih: tr, date: tr } });
    if (r.dosya_sorumlusu_ref) await kartAc(db, { tur: 'Çalışmayı Başlat', kategori: 'islem', baslik: `${r.dosya_no} · Çalışmaları Başlatınız`, ozet: 'Yasal bekleme süresi sona erdi.', sonZaman: simdi, sahipKullanici: r.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: r.dosya_ref });
    n++;
  }
  // K28: teslim süresi, BLD-14, barınma kartı ve 30/90. gün görevleri yalnız Teslim aşamasındaki dosyada çalışır; aşaması geri alınan dosyada (ör. BLG-3) eski teslime_hazir_zamani yok sayılır.
  for (const d of (await db.query(`SELECT d.kimlik, d.dosya_no, d.yazisma_dili, d.teslime_hazir_zamani, d.teslim_son_tarihi, d.vefat_isareti, y.yat_adi, t.telefon, t.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.teslim_son_tarihi < $1::date AND d.asama = 'Teslim' AND NOT EXISTS (SELECT 1 FROM teslim_kaydi k WHERE k.dosya_ref = d.kimlik AND k.durum LIKE 'Teslim Edildi%')`, [istanbulBugun(simdi)])).rows) {
    if (!(await birKez(db, 'teslim_alinmadi', d.kimlik))) continue;
    const tr = gunAy(d.teslim_son_tarihi);
    if ((d.telefon || d.eposta) && !d.vefat_isareti) await yatTarafinaYaz(db, { olay: `bld14:${d.kimlik}`, kod: 'BLD-14', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Teslim Daveti`, telefon: d.telefon, eposta: d.eposta, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, tarih: tr, date: tr, 'bağlantı': '', link: '' } });
    await kartAc(db, { tur: 'Barınma Gideri', kategori: 'islem', baslik: `${d.dosya_no} · Teslim Alınmayan Yat`, ozet: `${tr} sonrası barınma ve çekek gideri yat sahibine aittir.`, sahipRol: await rolId(db, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'Dosya', nesneKimligi: d.kimlik }); n++;
  }
  // YG-550: hazır bildiriminden 30. gün yazılı ihtar görevi ve risk geçişi kaydı; 90. gün tevdi veya satış değerlendirmesi (Hukuk, Risk ve Uyum Direktörü, Dosya Sorumlusuna bilgi).
  for (const [gun, anahtar] of [[30, 'teslim_30'], [90, 'teslim_90']] as const) {
    for (const d of (await db.query(`SELECT d.kimlik, d.dosya_no, d.dosya_sorumlusu_ref, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.teslime_hazir_zamani <= $1::timestamptz - make_interval(days => $2) AND d.asama = 'Teslim' AND NOT EXISTS (SELECT 1 FROM teslim_kaydi k WHERE k.dosya_ref = d.kimlik AND k.durum LIKE 'Teslim Edildi%')`, [simdi, gun])).rows) {
      if (!(await birKez(db, anahtar, d.kimlik))) continue;
      const hud = await rolId(db, 'Hukuk, Risk ve Uyum Direktörü');
      if (gun === 30) {
        await dosyaAlanYaz(db, d.kimlik, { teslim_risk_gecis_zamani: simdi }, { kosul: { teslim_risk_gecis_zamani: null } });
        await kartAc(db, { tur: 'Teslim Alınmayan Yat İhtarı', kategori: 'gorev', baslik: `${d.dosya_no} · 30. Gün Yazılı İhtar`, ozet: `${d.yat_adi} hazır bildiriminden 30 gün sonra teslim alınmadı; yazılı ihtar hazırlanır, risk geçişi kaydedildi.`, oncelik: 'Yüksek', sahipRol: hud, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      } else await kartAc(db, { tur: 'Tevdi veya Satış Değerlendirmesi', kategori: 'gorev', baslik: `${d.dosya_no} · 90. Gün Tevdi veya Satış Değerlendirmesi`, ozet: `${d.yat_adi} hazır bildiriminden 90 gün sonra teslim alınmadı; tevdi veya satış yolu değerlendirilir.`, oncelik: 'Yüksek', sahipRol: hud, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      if (d.dosya_sorumlusu_ref) await (await import('./bildirim.js')).bildir(db, { olay: `${anahtar}:${d.kimlik}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Teslim Alınmayan Yat (${gun}. gün)`, ozet: gun === 30 ? 'Yazılı ihtar görevi Hukuk, Risk ve Uyum Direktörüne açıldı.' : 'Tevdi veya satış değerlendirmesi Hukuk, Risk ve Uyum Direktörüne açıldı.' });
      n++;
    }
  }
  return n;
}

/** YG-555, YG-787: RP-RAP-006 Müşteri İlerleme Özeti PDF'i; firma adı, fiyat, maliyet ve iç not içermez. Dosya belgesi olarak saklanır, sürüm kimliği döner. */
/**
 * F4 (CEO 26.12.2026, ADM-3 A): haftalık İlerleme Özeti sigortalı dosyada sigorta şirketine ve dosyanın eksperine de gider. Eski MT-6 kuralı ("sigortaya e-postayla gitmez")
 * bu kararla değişti. Gönderim hemen yapılmaz: K-241 gereği Dosya Sorumlusunun Dış Gönderim Teyidi kartına (Birinci Teyit: İçeriği Gördüm, İkinci Teyit: Gönder) düşer.
 * Ek, yat sahibine giden PDF'in aynısıdır (firma adı, fiyat, maliyet ve iç not yok; fotoğraflar gizlilik denetiminden geçmiştir). Alıcı yoksa null döner.
 */
export const ILERLEME_OZETI = 'İlerleme Özeti';
/** ADM45-K2 (CEO 27.12.2026): ilerleme özetini isteyebilen taraf rolleri (ihbarda "Sigorta Brokeri / Acentesi" dosyaya "Sigorta Brokeri" olarak yazılır). */
export const ACENTE_ROLLERI = ['Sigorta Brokeri', 'Sigorta Acentesi', 'Sigorta Brokeri / Acentesi'];
/** Kart başlığındaki alıcı adı: rol, sıfat veya kuruluş adında geçiyorsa Acente ya da Broker; ayırt edilemiyorsa "Acente / Broker". */
function acenteEtiketi(r: { taraf_rolu: string; sifat: string | null; kurulus_unvani: string | null }): string {
  const m = `${r.taraf_rolu === 'Sigorta Brokeri' ? '' : r.taraf_rolu} ${r.sifat ?? ''} ${r.kurulus_unvani ?? ''}`;
  const a = /acente/i.test(m); const k = /broker/i.test(m);
  return a && !k ? 'Acente' : k && !a ? 'Broker' : 'Acente / Broker';
}
/**
 * İlerleme Özetinin çift teyitli dış alıcıları: sigortalı dosyada sigorta şirketi ve eksper(ler) (ADM-3 A); her dosyada "İlerleme özetini almak istiyor"
 * işaretli, e-postası olan Sigorta Brokeri / Acentesi tarafı (ADM45-K2 A).
 */
export async function ilerlemeDisAlicilari(db: Db, dosya: string): Promise<{ sigortali: boolean; hasarNo: string | null; sigorta: string | null; eksper: string[]; acente: { eposta: string; etiket: string }[] }> {
  const s = (await db.query(`SELECT d.dosya_niteligi, k.sigorta_hasar_dosya_no, p.eposta FROM dosya d LEFT JOIN dosya_sigorta_kaydi k ON k.dosya_ref = d.kimlik LEFT JOIN dosya_tarafi p ON p.kimlik = k.sigorta_taraf_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  const sigortali = s?.dosya_niteligi === 'Sigorta bağlantılı';
  const eksper = sigortali ? (await db.query(`SELECT eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif AND eposta IS NOT NULL ORDER BY olusturma_zamani`, [dosya])).rows.map((r) => r.eposta as string) : [];
  const acente = (await db.query(`SELECT eposta, taraf_rolu, sifat, kurulus_unvani FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = ANY($2::text[]) AND aktif AND ilerleme_ozeti_ister AND eposta IS NOT NULL ORDER BY olusturma_zamani`, [dosya, ACENTE_ROLLERI])).rows.map((r) => ({ eposta: r.eposta as string, etiket: acenteEtiketi(r) }));
  return { sigortali, hasarNo: sigortali ? (s?.sigorta_hasar_dosya_no ?? null) : null, sigorta: sigortali ? ((s?.eposta as string | null) ?? null) : null, eksper, acente };
}
async function ilerlemeOzetiDisAlicilara(db: Db, dosya: string, d: { dosya_no: string; yat_adi: string }, ek: string, sorumlu: string, v: { tarih: string; oran: string; teslim: string; sonraki: string; teslimHam?: string | null }): Promise<string | null> {
  const a = await ilerlemeDisAlicilari(db, dosya);
  const tum = [...new Set([...(a.sigorta ? [a.sigorta] : []), ...a.eksper, ...a.acente.map((x) => x.eposta)])];
  const alici = tum[0] ?? null;
  if (!alici) return null;
  // ADM-4 A (CEO 27.12.2026): iş başlayınca sigortaya ayrı teslim tarihi gönderimi yoktur. Öngörülen teslim tarihi sigortaya henüz bu tarihle bir İlerleme Özetinde
  // gitmemişse (iş başladıktan sonraki ilk özet) "Tahmini teslim" satırı yerine "Öngörülen teslim tarihi: GG.AA.YYYY" yazılır; özetin çift teyidinde birlikte gider.
  const ongorulen = a.sigortali && Boolean(v.teslimHam) && !(await db.query(`SELECT 1 FROM sigorta_gonderim WHERE dosya_ref = $1 AND tur = $2 AND durum <> 'İptal' AND veri->>'ongorulenTeslim' = $3 LIMIT 1`, [dosya, ILERLEME_OZETI, v.teslimHam])).rowCount;
  const metin = [`Dosya No: ${d.dosya_no}${a.hasarNo ? ` · Hasar Dosya No: ${a.hasarNo}` : ''}`, `Yat: ${d.yat_adi}`, `Tarih: ${v.tarih}`, `Fiziksel ilerleme: %${v.oran}`, `Sonraki adım: ${v.sonraki}`, ongorulen ? `Öngörülen teslim tarihi: ${v.teslim}` : `Tahmini teslim: ${v.teslim}`, 'Ayrıntılar ekteki Müşteri İlerleme Özetindedir.'].join('\n');
  const alicilar = [...(a.sigorta ? ['Sigorta'] : []), ...(a.eksper.length ? ['Eksper'] : []), ...new Set(a.acente.map((x) => x.etiket))];
  const { sigortayaHazirla } = await import('./sigorta_gonderim.js');
  return sigortayaHazirla(db, { dosya, tur: ILERLEME_OZETI, nesne: ek, alici, konu: `${d.dosya_no} İlerleme Özeti`, metin, sorumlu, veri: { ek, ekAlicilar: tum.slice(1), alicilar, aliciSigorta: Boolean(a.sigorta), ...(ongorulen ? { ongorulenTeslim: v.teslimHam } : {}) } });
}

// İkinci teyitte özet PDF ekiyle sigortaya ve eksper(ler)e gider (sigortaTeyitli; K-241).
gonderimIsleyici(ILERLEME_OZETI, async (c, r) => {
  const v = (r.veri ?? {}) as { ek?: string; ekAlicilar?: string[] };
  for (const eposta of [r.alici, ...(v.ekAlicilar ?? [])].filter((x): x is string => Boolean(x))) await disGonder(c, { olay: `ilerleme-sigorta:${r.kimlik}:${eposta}`, eposta, konu: r.konu, metin: r.metin ?? '', sigortaTeyitli: true, ekler: v.ek ? [v.ek] : undefined });
  return { metin: r.metin ?? undefined, ekli: true };
});

async function ilerlemeOzetiPdf(b: Baglam, yapan: string, id: string, d: { dosya_no: string; yat_adi: string; yazisma_dili: string | null }, v: { tarih: string; oran: string; teslim: string; sonraki: string; fotolar: { gorsel_no: string; cekim_kalemi: string; bolge_kodu: string | null; depo_anahtari: string; uzanti: string }[] }): Promise<string> {
  const { pdfUret } = await import('./pdf.js'); const dil = dilKod(d.yazisma_dili ?? 'Türkçe') === 'en' ? 'en' : 'tr'; const en = dil === 'en';
  const depo = b.depo ?? new Depo();
  const bolumler: import('./pdf.js').Bolum[] = [{ baslik: en ? 'Progress' : 'İlerleme', tur: 'alanlar', alanlar: [
    { et: en ? 'Yacht' : 'Yat', deger: d.yat_adi }, { et: en ? 'File No' : 'Dosya No', deger: d.dosya_no }, { et: en ? 'Date' : 'Tarih', deger: v.tarih },
    { et: en ? 'Physical Progress' : 'Fiziksel İlerleme', deger: `%${v.oran}` }, { et: en ? 'Estimated Delivery' : 'Tahmini Teslim', deger: v.teslim }, { et: en ? 'Next Step' : 'Sonraki Adım', deger: v.sonraki, genis: true }] }];
  for (const f of v.fotolar) {
    try {
      const parca: Buffer[] = []; for await (const x of depo.bagla(f.depo_anahtari)) parca.push(x as Buffer);
      bolumler.push({ baslik: `${f.gorsel_no} · ${f.cekim_kalemi}${f.bolge_kodu ? ` · ${f.bolge_kodu}` : ''}`, tur: 'gorsel', src: `data:image/${String(f.uzanti).toLowerCase() === 'png' ? 'png' : 'jpeg'};base64,${Buffer.concat(parca).toString('base64')}` });
    } catch { /* depoda bulunmayan görsel PDF'e eklenmez */ }
  }
  const tanim = { ad: en ? 'Customer Progress Summary' : 'Müşteri İlerleme Özeti', kod: 'RP-RAP-006', no: `${d.dosya_no}-RAP006-${istanbulBugun().replace(/-/g, '')}`, dosyaNo: d.dosya_no, yat: d.yat_adi, tarih: v.tarih, surum: 'Rev.1', dil, kase: true, bolumler } as import('./pdf.js').BelgeTanim;
  const pdf = await pdfUret(tanim); const al = await depo.al(Readable.from(pdf), pdf.length + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
  return (await sistemBelgesiKaydet(b.db, { ad: `${tanim.ad} ${tanim.no}`, tur: 'Müşteri İlerleme Özeti', bagTuru: 'Dosya', bagKimligi: id, olusturan: yapan, dosyaAdi: `${tanim.no}.pdf`, uzanti: 'pdf', boyut: pdf.length, ozet: al.ozet, anahtar })).surum;
}

/**
 * YG-099 (CEO 30.11.2026, öneri kabul): gümrük müşaviri görevlendirme talimatı (BLD-109) onaylı metin kütüphanesinden üretilir; alanlar dosyadan doldurulur
 * (yat, bayrak, belge türü ve son tarihi, Türkiye'de kalış sonu, yatın bulunduğu yer, iş emirlerinin planlanan başlangıç ve bitişi, Dosya Sorumlusunun iletişimi).
 */
export async function gumrukTalimati(db: Db, dosya: string, musavir: string, dil: 'tr' | 'en'): Promise<{ metin: string; alanlar: Record<string, string>; dosyaNo: string } | null> {
  const d = (await db.query(`SELECT d.dosya_no, y.yat_adi, y.bayrak, y.yabanci_yat_belge_gecerlilik g, y.gecici_ithalat_bitis i, y.turkiye_kalis_bitis k, h.cep_telefonu, h.e_posta,
      coalesce(ft.ad || coalesce(', ' || ft.il, ''), t.yat_mevcut_konumu) yer,
      (SELECT min(e.baslangic_tarihi) FROM is_emri e WHERE e.dosya_ref = d.kimlik) bas, (SELECT max(e.hedef_bitis_tarihi) FROM is_emri e WHERE e.dosya_ref = d.kimlik) bit
    FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref JOIN talep t ON t.kimlik = d.talep_ref LEFT JOIN firma_tesisi ft ON ft.kimlik = d.bulundugu_tesis_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!yabanciBayrakliMi(d?.bayrak)) return null;
  const t = (v: unknown) => (v ? gunAy(v as string) : '—');
  const belgeTr = d.g ? 'Yabancı Yat Belgesi' : d.i ? 'Geçici İthalat İzni' : 'Yat belgesi'; const belgeEn = d.g ? 'foreign yacht certificate' : d.i ? 'temporary import permit' : 'yacht document';
  const iletisim = [d.cep_telefonu, d.e_posta].filter(Boolean).join(' / ') || '—';
  const alanlar: Record<string, string> = dil === 'en'
    ? { 'Customs Broker': musavir, 'File No': d.dosya_no, Flag: d.bayrak, Yacht: d.yat_adi, 'Document type': belgeEn, 'document end': t(d.g ?? d.i), 'stay end': t(d.k), location: d.yer ?? '—', 'planned start': t(d.bas), 'planned end': t(d.bit), contact: iletisim }
    : { 'Gümrük Müşaviri': musavir, 'Dosya No': d.dosya_no, Bayrak: d.bayrak, Yat: d.yat_adi, 'Belge türü': belgeTr, 'belge sonu': t(d.g ?? d.i), 'kalış sonu': t(d.k), 'bulunduğu yer': d.yer ?? '—', 'planlanan başlangıç': t(d.bas), 'planlanan bitiş': t(d.bit), iletişim: iletisim };
  const { metinGetir } = await import('./metin.js');
  return { metin: await metinGetir(db, 'BLD-109', dil, alanlar), alanlar, dosyaNo: d.dosya_no };
}

/** YG-481, YG-480: Teslime Hazır bildiriminin kaydı (açık işlem içinde): hazır zamanı ve son teslim tarihi yazılır; portal hesabına bildirim ve yat sahibine BLD-12 gider. */
export async function teslimeHazirYaz(c: PoolClient, id: string, webAdresi: string): Promise<string> {
  const d = (await c.query(`SELECT d.*, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
  const t = (await c.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
  const son = new Date(Date.now() + TESLIM_GUN * 86_400_000); const gs = istanbulBugun(son); const tr = gunAy(gs); // T3-237: İstanbul günü
  await dosyaAlanYaz(c, id, { teslime_hazir_zamani: SIMDI, teslim_son_tarihi: gs });
  const pk = (await c.query(`SELECT DISTINCT kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND kullanici_ref IS NOT NULL AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci')`, [id])).rows.map((r) => r.kullanici_ref as string);
  if (pk.length && !d.vefat_isareti) await (await import('./bildirim.js')).bildir(c, { olay: `teslime-hazir:${id}`, kullanicilar: pk, baslik: `${d.yat_adi} Teslime Hazır`, ozet: `Son teslim tarihi: ${tr}` });
  if (t && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld12:${id}`, kod: 'BLD-12', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Teslime Hazır`, telefon: t.telefon, eposta: t.eposta, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, tarih: tr, date: tr, 'bağlantı': webAdresi, link: webAdresi } });
  return gs;
}

/** SDL-K14: zamanlayıcının çağırdığı kendiliğinden İlerleme Özeti gönderimi (yollar kaydedilince bağlanır). */
export let ilerlemeOzetiKendiliginden: ((dosya: string, kullanici: string) => Promise<{ kod: number; govde: Record<string, any> }>) | null = null;

export function teslimEkYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // DNT-113: teslim adımları (alıcı doğrulama, teslime hazır, hatırlatma, ıslak imzalı/onaysız/kurumsal e-postalı teslim) Dosya Sorumlusu veya Yedek Sorumludadır.
  const dsDegil = async (dosya: string, k: string) => { const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; return !(d?.dosya_sorumlusu_ref === k || d?.yedek_sorumlu_ref === k); };
  const DS_HATA = 'Teslim işlemini dosyanın Dosya Sorumlusu veya Yedek Sorumlusu yapar.';
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const dosyaBelgesi = async (belge: string | undefined, dosya: string) => Boolean(belge && UUID.test(belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi::text = $2`, [belge, dosya])).rowCount);
  const dosya = async (id: string) => (await b.db.query(`SELECT d.*, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];

  // YG-099: talimatın önizlemesi ve gönderimi; Dosya Sorumlusu (veya dosya ekibinde yetkili LGM personeli) gönderir; dosya başına kayıt tutulur, görev kapanır.
  s.post('/dosya/:id/gumruk-musaviri/onizleme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ad?: string; dil?: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const t = await gumrukTalimati(b.db, id, g.ad?.trim() || (g.dil === 'en' ? '[Customs Broker]' : '[Gümrük Müşaviri]'), g.dil === 'en' ? 'en' : 'tr');
    return t ? { metin: t.metin } : { metin: null, neden: 'Gümrük müşaviri talimatı yalnız yabancı bayraklı yatta hazırlanır.' }; // TST-45: Türk bayraklı yatta hata değil, boş önizleme (bölüm gizlenir)
  });
  s.post('/dosya/:id/gumruk-musaviri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ad?: string; eposta?: string; dil?: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.ad?.trim() || !g.eposta || !epostaGecerli(g.eposta.trim())) return y.code(400).send({ hata: 'Gümrük müşavirinin adını ve e-posta adresini giriniz.' });
    const dil = g.dil === 'en' ? 'en' : 'tr';
    const t = await gumrukTalimati(b.db, id, g.ad.trim(), dil); if (!t) return y.code(409).send({ hata: 'Gümrük müşaviri talimatı yalnız yabancı bayraklı yatta hazırlanır.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO gumruk_musaviri_talimati (dosya_ref, musavir_adi, eposta, dil, metin, gonderen_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [id, g.ad!.trim(), g.eposta!.trim().toLowerCase(), dil, t.metin, o.kullanici])).rows[0];
      const { disGonder } = await import('./bildirim.js'); const { epostaKapanisi } = await import('./metin.js');
      await disGonder(c, { olay: `bld109:${r.kimlik}`, eposta: g.eposta!.trim(), konu: dil === 'en' ? `${t.dosyaNo} Customs Brokerage Appointment` : `${t.dosyaNo} Gümrük Müşavirliği Görevlendirmesi`, metin: t.metin, epostaEki: await epostaKapanisi(c, 'BLD-109', dil, t.metin, {}) });
      await kartKapat(c, 'Gümrük Müşaviri Görevlendirme', id);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gümrük Müşaviri Talimatı Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { musavir: g.ad!.trim(), dil }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: r.kimlik };
    });
  });
  s.get('/dosya/:id/gumruk-musaviri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.musavir_adi, t.eposta, t.dil, t.zaman, h.ad_soyad gonderen FROM gumruk_musaviri_talimati t JOIN kullanici_hesabi h ON h.kimlik = t.gonderen_ref WHERE t.dosya_ref = $1 ORDER BY t.zaman DESC`, [id])).rows;
  });
  const sahip = async (id: string) => (await b.db.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
  // DNT-165: müşteri tarafı yalnız yat sahibi ve onun adına hareket eden roller; Lehtar, Eksper veya broker tarafı garanti/iptal talebi açamaz, fotoğraf indiremez.
  const musteriMi = async (dosyaRef: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.kullanici_ref = $2 AND t.aktif AND t.taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci', 'Kaptan', 'İşletmeci', 'Yat Yönetim Şirketi') LIMIT 1`, [dosyaRef, k])).rowCount);

  // YG-471, YG-474, YG-1500: ONY-03, 06, 07, 08, 09, 10; onay PDF'i onay akışından e-postayla gider.
  s.post('/dosya/:id/onay-iste', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ony?: string; parca?: string; tutar?: number; zaman?: string; mevcutYer?: string; yeniYer?: string; kayitNo?: string; teklifNo?: string; yapilmayanIs?: string; teknikEtki?: string; kullanimSiniri?: string; onerilenKontrol?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!ONAYLAR.includes(g.ony ?? '')) return y.code(400).send({ hata: 'Onay türünü seçmenizi rica ederiz.' });
    if (['ONY-07', 'ONY-08'].includes(g.ony!) && !g.parca?.trim()) return y.code(400).send({ hata: 'Parça adını yazmanızı rica ederiz.' });
    if (g.ony === 'ONY-08' && !(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Parça bedelini yazmanızı rica ederiz.' });
    if (g.ony === 'ONY-09' && !g.zaman) return y.code(400).send({ hata: 'Deneme tarih ve saatini yazmanızı rica ederiz.' });
    if (g.ony === 'ONY-09Y' && (!g.zaman || !g.mevcutYer?.trim() || !g.yeniYer?.trim())) return y.code(400).send({ hata: 'Taşıma tarih ve saatini, mevcut ve yeni yeri yazmanızı rica ederiz.' }); // YG-1864
    if (g.ony === 'ONY-10' && !g.kayitNo?.trim()) return y.code(400).send({ hata: 'Garanti kayıt numarasını yazmanızı rica ederiz.' });
    if (g.ony === 'ONY-06' && !g.teklifNo?.trim()) return y.code(400).send({ hata: 'Teklif numarasını yazmanızı rica ederiz.' });
    // YG-726: kullanım sınırı bildirimi alanları (yapılmayan iş, olası teknik etki, kullanım sınırı, önerilen kontrol).
    if (g.ony === 'ONY-06' && (!g.yapilmayanIs?.trim() || !g.teknikEtki?.trim() || !g.kullanimSiniri?.trim() || !g.onerilenKontrol?.trim())) { const eksik = [!g.yapilmayanIs?.trim() && 'Yapılmayan İş', !g.teknikEtki?.trim() && 'Olası Teknik Etki', !g.kullanimSiniri?.trim() && 'Kullanım Sınırı', !g.onerilenKontrol?.trim() && 'Önerilen Kontrol'].filter((x): x is string => Boolean(x)); return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // İZL-7 taraması: web formu bu alanları göndermiyordu; ZOR-1
    if (g.ony === 'ONY-09') { const he = await hizaEngeli(b.db, id); if (he) return y.code(409).send({ hata: he }); } // YG-409
    const d = await dosya(id); const t = await sahip(id);
    if (!t) return y.code(409).send({ hata: 'Yat sahibi kaydı bulunamadı.' });
    const dil = dilKod(d.yazisma_dili); const web = b.webAdresi; const ts = tutar(Number(g.tutar ?? 0), dil);
    const zm = g.zaman ? new Date(g.zaman).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }) : '';
    const alanlar = { 'mevcut yer': g.mevcutYer?.trim() ?? '', 'current place': g.mevcutYer?.trim() ?? '', 'yeni yer': g.yeniYer?.trim() ?? '', 'new place': g.yeniYer?.trim() ?? '', 'Dosya No': d.dosya_no, 'File No': d.dosya_no, Yat: d.yat_adi, Yacht: d.yat_adi, 'bağlantı': web, link: web, 'Parça adı': g.parca ?? '', 'Part name': g.parca ?? '', '0.000,00': ts, '0,000.00': ts, 'tarih saat': zm, 'date time': zm, 'Kayıt No': g.kayitNo ?? '', 'Record No': g.kayitNo ?? '', 'Teklif No / Sürüm': g.teklifNo ?? '', 'Quotation No / Version': g.teklifNo ?? '' };
    return islem(async (c) => {
      const on = await onayTalebiAc(c, { dosya: id, ony: g.ony!, dil, alanlar, baslikAlanlari: alanlar, tutar: g.ony === 'ONY-08' ? g.tutar : null, taraf: t.kimlik, kullanici: t.kullanici_ref, aliciAd: t.kisi_adi_soyadi, telefon: t.telefon, eposta: t.eposta, nesneTuru: 'Dosya', nesneKimligi: id, hazirlayan: o.kullanici, webAdresi: web, konu: `${d.dosya_no} Onayınız Bekleniyor` });
      if (g.ony === 'ONY-06') await c.query(`INSERT INTO ek_is_reddi (dosya_ref, onay_talebi_ref, teklif_no, yapilmayan_is, teknik_etki, kullanim_siniri, onerilen_kontrol, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, on.kimlik, g.teklifNo!.trim(), g.yapilmayanIs!.trim(), g.teknikEtki!.trim(), g.kullanimSiniri!.trim(), g.onerilenKontrol!.trim(), o.kullanici]); // YG-726
      return { kimlik: on.kimlik };
    });
  });
  // YG-472: bireysel ve sigortasız dosyada Acil İlk Tedbir talebi; sigortalıda varyant yoktur. Firma adı yazılmaz.
  s.post('/acil/:dosya/ilk-tedbir-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { dosya: id } = i.params as { dosya: string }; const rol = ((i.body ?? {}) as { alici?: string }).alici === 'Kaptan' ? 'Kaptan' : 'Yat Sahibi';
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = await dosya(id);
    if (rol !== 'Kaptan' && d.dosya_niteligi === 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Sigortalı dosyada tedbir hemen uygulanmaktadır; onay ekranı gönderilmesine gerek yoktur.' }); // YG-472: kaptan izni (ONY-31) her dosyada
    const t = (await b.db.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = $2 AND aktif LIMIT 1`, [id, rol])).rows[0];
    if (!t) return y.code(409).send({ hata: `${rol} kaydı bulunamadı.` });
    return islem(async (c) => {
      const on = await onayTalebiAc(c, { dosya: id, ony: rol === 'Kaptan' ? 'ONY-31' : 'ONY-28', dil: dilKod(d.yazisma_dili), alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, 'Dosya No': d.dosya_no, 'File No': d.dosya_no }, /* YG-472: kaptana bedelsiz ONY-31 */ taraf: t.kimlik, kullanici: t.kullanici_ref, aliciAd: t.kisi_adi_soyadi, telefon: t.telefon, eposta: t.eposta, nesneTuru: 'Dosya', nesneKimligi: id, hazirlayan: o.kullanici, webAdresi: b.webAdresi, konu: `${d.dosya_no} Acil İlk Tedbir` });
      return { kimlik: on.kimlik };
    });
  });

  // YK-2 (CEO 15.12.2026): yat sahibi veya yetkili temsilci dosyaya elle taraf olarak eklenir; dosyanın Dosya Sorumlusu veya Operasyon Müdürü ve üstü ekler.
  const TARAF_EKLER = ['Operasyon Müdürü', 'Teknik ve Operasyon Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];
  const tarafEkler = async (k: string, dosya: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $2 AND dosya_sorumlusu_ref = $1 UNION ALL SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($3) LIMIT 1`, [k, dosya, TARAF_EKLER])).rowCount);
  s.get('/dosya/:id/taraf-ekleme', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return { ekler: await tarafEkler(i.oturum!.kullanici, id) };
  });
  s.post('/dosya/:id/taraf-ekle', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { rol?: string; adSoyad?: string; telefon?: string; eposta?: string; kurulusUnvani?: string; sifat?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await tarafEkler(o.kullanici, id))) return y.code(403).send({ hata: 'Tarafı dosyanın Dosya Sorumlusu veya Operasyon Müdürü ekler.' });
    if (!['Yat Sahibi', 'Yetkili Temsilci'].includes(g.rol ?? '')) return y.code(400).send({ hata: 'Taraf rolünü seçiniz.' });
    const ad = (g.adSoyad ?? '').trim(); if (ad.length < 3) return y.code(400).send({ hata: 'Ad soyadı yazınız.' });
    const tel = g.telefon?.trim() ? telefonBicimi(g.telefon) : null; if (g.telefon?.trim() && !tel) return y.code(400).send({ hata: 'Telefon numarasını kontrol etmenizi rica ederiz.' });
    const ep = g.eposta?.trim() || null; if (ep && !epostaGecerli(ep)) return y.code(400).send({ hata: 'E-posta adresini kontrol etmenizi rica ederiz.' });
    if (!tel && !ep) return y.code(400).send({ hata: 'Telefon veya e-postadan en az birini yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND taraf_rolu = $2 AND lower(kisi_adi_soyadi) = lower($3)`, [id, g.rol, ad])).rowCount) return y.code(409).send({ hata: 'Bu kişi dosyada aynı rolle zaten kayıtlıdır.' });
    const r = await dosyaTarafiEkle(b.db, { dosya_ref: id, taraf_rolu: g.rol!, kisi_adi_soyadi: ad, kurulus_unvani: g.kurulusUnvani?.trim() || null, sifat: g.sifat?.trim() || null, telefon: tel, eposta: ep, olusturan_ref: o.kullanici }); // modül sınırı: dosya modülünün işlevi
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosyaya Taraf Eklendi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { rol: g.rol, adSoyad: ad }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });

  // YG-415: teslim bildiriminden önce yetkili alıcı (aktif Yat Sahibi veya yetki kaydı olan Yetkili Temsilci) ayrı adımda doğrulanır.
  s.get('/dosya/:id/teslim-alicilari', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.taraf_rolu, t.kisi_adi_soyadi, EXISTS (SELECT 1 FROM yetki_kaydi k WHERE k.dosya_tarafi_ref = t.kimlik) yetki_kaydi, (SELECT json_build_object('yontem', d.yontem, 'zaman', d.zaman) FROM teslim_alici_dogrulama d WHERE d.dosya_tarafi_ref = t.kimlik ORDER BY d.zaman DESC LIMIT 1) dogrulama FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.aktif AND t.taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci') ORDER BY t.taraf_rolu DESC, t.kisi_adi_soyadi`, [id])).rows;
  });
  s.post('/dosya/:id/teslim-alici-dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { alici?: string; yontem?: string; aciklama?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    const t = UUID.test(g.alici ?? '') ? (await b.db.query(`SELECT kimlik, taraf_rolu, kisi_adi_soyadi, EXISTS (SELECT 1 FROM yetki_kaydi k WHERE k.dosya_tarafi_ref = dosya_tarafi.kimlik) yetkili FROM dosya_tarafi WHERE kimlik = $1 AND dosya_ref = $2 AND aktif AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci')`, [g.alici, id])).rows[0] : undefined;
    if (!t) return y.code(400).send({ hata: 'Teslim alacak kişiyi dosyadaki yat sahibi veya yetkili temsilciler arasından seçiniz.' });
    if (!['Kimlik Belgesi', 'Yetki Belgesi', 'Portal Hesabı', 'Kayıtlı Telefonla Geri Arama'].includes(g.yontem ?? '')) return y.code(400).send({ hata: 'Doğrulama yöntemini seçiniz.' });
    if (t.taraf_rolu === 'Yetkili Temsilci' && !t.yetkili) return y.code(409).send({ hata: 'Teslim alıcısı onayı için önce yetkili temsilcinin yetki kaydının doğrulanmasını rica ederiz.' });
    await b.db.query(`INSERT INTO teslim_alici_dogrulama (dosya_ref, dosya_tarafi_ref, yontem, aciklama, dogrulayan_ref) VALUES ($1,$2,$3,$4,$5)`, [id, t.kimlik, g.yontem, g.aciklama?.trim() || null, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslim Alıcısı Doğrulandı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { alici: t.kisi_adi_soyadi, rol: t.taraf_rolu, yontem: g.yontem }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-481: hazır bildirimi BLD-12; 7 takvim günü sayılır.
  // YG-1867: teslim alınmayan yatın barınma gideri tutarını Muhasebe ve Finans Uzmanı elle girer; Barınma Gideri görevi kapanır.
  s.post('/dosya/:id/barinma-gideri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tutar?: number };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Muhasebe ve Finans Uzmanı'`, [o.kullanici])).rowCount) return y.code(403).send({ hata: 'Barınma giderini Muhasebe ve Finans Uzmanı girer.' });
    if (!(Number(g.tutar) >= 0) || g.tutar === undefined || g.tutar === null) return y.code(400).send({ hata: 'Barınma gideri tutarını giriniz.' });
    if (!(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND teslim_son_tarihi IS NOT NULL AND teslim_son_tarihi < current_date`, [id])).rowCount) return y.code(409).send({ hata: 'Barınma gideri, teslim için verilen sürenin dolmasından sonra girilir.' });
    await dosyaAlanYaz(b.db, id, { barinma_gideri_eur: Number(g.tutar), barinma_gideri_giren_ref: o.kullanici, barinma_gideri_zamani: SIMDI });
    await kartKapat(b.db, 'Barınma Gideri', id);
    return { tamam: true };
  });
  // YG-551: Bilgi ve Belge Talebi (BLD-17) ve Ulaşılamama (BLD-18); Dosya Sorumlusu gönderir. Belge adresi operasyon kutusudur (CEO 18.11.2026); BLD-18 telefonu kurumsal hat bildirilene kadar Dosya Sorumlusunun telefonudur.
  const OPERASYON_EPOSTA = 'operasyon@limitglobalmarine.com.tr';
  s.post('/dosya/:id/belge-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belgeler?: string[]; ulasilamadi?: boolean; eksikler?: boolean; sonTarih?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.ulasilamadi && (!/^\d{4}-\d{2}-\d{2}$/.test(g.sonTarih ?? '') || g.sonTarih! < istanbulBugun())) return y.code(400).send({ hata: 'Belgelerin iletilmesi için son tarihi (bugün veya sonrası) seçiniz.' }); // MTN-5
    const d = (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti, h.e_posta, h.cep_telefonu FROM dosya d JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.kimlik = $1 AND d.dosya_sorumlusu_ref = $2`, [id, o.kullanici])).rows[0];
    if (!d) return y.code(403).send({ hata: 'Belge talebini Dosya Sorumlusu gönderir.' });
    if (d.vefat_isareti) return y.code(409).send({ hata: 'Vefat işaretli dosyada otomatik ileti gönderilmemektedir.' });
    const t = await sahip(id); if (!t || (!t.telefon && !t.eposta)) return y.code(409).send({ hata: 'Yat sahibinin iletişim bilgisi bulunamadı.' });
    const gun = new Date().toISOString().slice(0, 16);
    if (g.ulasilamadi) {
      if (!d.cep_telefonu) return y.code(409).send({ hata: 'Telefon numaranız hesabınızda kayıtlı değildir.' });
      await yatTarafinaYaz(b.db, { olay: `bld18:${id}:${gun}`, kod: 'BLD-18', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Bilgilendirme`, telefon: t.telefon, eposta: t.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, telefon: d.cep_telefonu, phone: d.cep_telefonu } });
    } else {
      // YG-1439: "Eksik Belgeleri İste" sistemin belge listesindeki eksik zorunlu belgeleri tek mesajda ister.
      const l = g.eksikler ? (await (await import('./portal.js')).belgeListesi(b.db, id)).filter((x) => x.zorunlu && x.durum === 'Eksik').map((x) => x.belge) : (g.belgeler ?? []).map((x) => String(x).trim()).filter(Boolean);
      if (!l.length) return y.code(g.eksikler ? 409 : 400).send({ hata: g.eksikler ? 'Eksik zorunlu belge bulunmamaktadır.' : 'İstenen belgeleri yazınız.' });
      await yatTarafinaYaz(b.db, { olay: `${g.eksikler ? 'bld17e' : 'bld17'}:${id}:${gun}`, kod: 'BLD-17', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Belge Talebi`, telefon: t.telefon, eposta: t.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, liste: l.join(', '), list: l.join(', '), 'e-posta': OPERASYON_EPOSTA, 'e-mail': OPERASYON_EPOSTA, 'son tarih': g.sonTarih!.split('-').reverse().join('.'), deadline: g.sonTarih!.split('-').reverse().join('.') } });
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.ulasilamadi ? 'Ulaşılamama Bildirimi' : 'Belge Talebi Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  /** T3-127: İlerleme Özetine eklenebilecek firma fotoğrafları: teknik ekibin doğruladığı ilerleme kaydının kanıtı ve kapatılmış günlük kaydın fotoğrafları (yalnız görsel; en yeni 30). */
  const firmaFotolari = async (db: typeof b.db, dosya: string) => (await db.query(`SELECT x.belge, x.ad, s.kimlik surum, s.depo_anahtari, s.uzanti FROM (
      SELECT i.belge_ref belge, 'İlerleme · ' || i.aciklama || ' · ' || to_char(i.zaman AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY') ad, i.zaman z FROM is_emri_ilerleme i JOIN is_emri e ON e.kimlik = i.is_emri_ref WHERE e.dosya_ref = $1 AND i.dogrulandi AND i.belge_ref IS NOT NULL
      UNION SELECT f.b, 'Günlük Kayıt · ' || to_char(g.tarih, 'DD.MM.YYYY'), g.tarih::timestamptz FROM firma_gunluk_kaydi g JOIN is_emri e ON e.kimlik = g.is_emri_ref CROSS JOIN LATERAL unnest(g.fotograflar) f(b) WHERE e.dosya_ref = $1 AND g.durum = 'Kapatıldı') x
    JOIN LATERAL (SELECT * FROM belge_surum WHERE belge_ref = x.belge ORDER BY surum_no DESC LIMIT 1) s ON true WHERE lower(coalesce(s.uzanti, '')) IN ('jpg', 'jpeg', 'png', 'webp', 'heic', '.jpg', '.jpeg', '.png', '.webp', '.heic') ORDER BY x.z DESC LIMIT 30`, [dosya])).rows
    .map((r) => ({ anahtar: `B:${r.belge}`, ad: r.ad as string, surum: r.surum as string, depo_anahtari: r.depo_anahtari as string, uzanti: r.uzanti as string }));
  // YG-555, YG-787 (BLD-93, CEO 17.11.2026): Müşteri İlerleme Özeti; yalnız fiziksel ilerleme; firma, fiyat ve finansal oran yazılmaz. Sigortaya, eksperine
  // ve isteyen acente/brokere çift teyitle gider (ADM-3 A, ADM45-K2 A; eski MT-6 kuralı değişti).
  const ozetGonder = async (i: any, y: FastifyReply) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonrakiAdim?: string; gorseller?: string[] };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    // T3-136: Dosya Sorumlusu izindeyken özeti dosyanın Yedek Sorumlusu da gönderir (iç ilerleme raporundaki yetkiyle aynı).
    if (!(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2 UNION ALL SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Yedek Sorumlu' AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'İlerleme Özetini Dosya Sorumlusu veya Yedek Sorumlu gönderir.' });
    if (!g.sonrakiAdim?.trim()) return y.code(400).send({ hata: 'Sonraki adımı yazınız.' });
    // YG-555: seçili fotoğraflar (en çok 6) dosyanın görsel kanıtlarından; gizlilik denetiminden geçmeyen fotoğraf eklenmez.
    const secili = [...new Set((g.gorseller ?? []).filter((x) => typeof x === 'string'))];
    if (secili.length > 6) return y.code(400).send({ hata: 'En çok 6 fotoğraf seçiniz.' });
    // T3-127: firmanın doğrulanmış ilerleme ve kapatılmış günlük kayıt fotoğrafları da seçilebilir (anahtar "B:<belge>"); gizlilik denetimi aynıdır.
    const gorselSecili = secili.filter((x) => !x.startsWith('B:')); const firmaSecili = secili.filter((x) => x.startsWith('B:'));
    const fotolar = gorselSecili.length ? (await b.db.query(`SELECT k.gorsel_no, k.cekim_kalemi, k.bolge_kodu, s.kimlik surum, s.depo_anahtari, s.uzanti FROM gorsel_kanit k JOIN LATERAL (SELECT * FROM belge_surum WHERE belge_ref = k.belge_ref ORDER BY surum_no DESC LIMIT 1) s ON true WHERE k.dosya_ref = $1 AND k.gorsel_no = ANY($2) ORDER BY k.gorsel_no`, [id, gorselSecili])).rows : [];
    if (firmaSecili.length) { const ff = new Map((await firmaFotolari(b.db, id)).map((f) => [f.anahtar, f]));
      for (const a of firmaSecili) { const f = ff.get(a); if (!f) continue; fotolar.push({ gorsel_no: 'Firma', cekim_kalemi: f.ad, bolge_kodu: null, surum: f.surum, depo_anahtari: f.depo_anahtari, uzanti: f.uzanti }); } }
    if (fotolar.length !== secili.length) return y.code(400).send({ hata: 'Fotoğraflar bu dosyanın görsel kayıtlarından seçilir.' });
    if (fotolar.length) { const h = await (await import('./gorsel_gizlilik.js')).hassasEkEngeli(b.db, fotolar.map((f) => f.surum)); if (h) return y.code(409).send({ hata: h }); }
    const d = (await b.db.query(`SELECT d.dosya_no, d.hizmet_turu, d.ilerleme_yuzdesi, d.tahmini_teslim_tarihi::text teslim, d.yazisma_dili, d.vefat_isareti, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
    if (/kurtarma/i.test(d.hizmet_turu ?? '')) return y.code(409).send({ hata: 'Kurtarma dosyasında İlerleme Özeti gönderilmesi öngörülmemektedir.' });
    // ADM45-K1 A (CEO 27.12.2026): yat sahibinin iletişim bilgisi yoksa özet yat sahibine gönderilmez; çift teyitli dış alıcı (sigorta, eksper, isteyen acente/broker)
    // varsa yalnız onlara gider. Hiç alıcı yoksa önceki gibi gönderilemez.
    const t = await sahip(id); const yatSahibine = Boolean(t && (t.telefon || t.eposta));
    if (!yatSahibine) { const a = await ilerlemeDisAlicilari(b.db, id); if (!a.sigorta && !a.eksper.length && !a.acente.length) return y.code(409).send({ hata: 'Yat sahibinin iletişim bilgisi bulunamadı.' }); }
    if (d.vefat_isareti) return y.code(409).send({ hata: 'Vefat işaretli dosyada otomatik ileti gönderilmemektedir.' });
    const tr = gunAy(new Date()); const oran = String(Math.floor(Number(d.ilerleme_yuzdesi ?? 0))); const tes = d.teslim ? gunAy(d.teslim) : '-';
    const ek = await ilerlemeOzetiPdf(b, o.kullanici, id, d, { tarih: tr, oran, teslim: tes, sonraki: g.sonrakiAdim.trim(), fotolar }); // YG-555: RP-RAP-006
    // T3-145: aynı gün ikinci özet düzeltme özetidir; olay anahtarı sıra ekiyle ayrılır ("bld93:<dosya>:<gün>:2"), konu "(Düzeltilmiş)" olur. Önceden ikinci
    // gönderim olay anahtarına takılıp "Bu kayıt zaten vardır." diyordu.
    const gun = `bld93:${id}:${istanbulBugun()}`;
    const onceki = Number((await b.db.query(`SELECT count(DISTINCT x) n FROM (SELECT anahtar x FROM zamanlanmis_is WHERE ad = 'ilerleme_ozeti' AND (anahtar = $1 OR anahtar LIKE $1 || ':%') UNION SELECT olay_anahtari FROM gonderim WHERE olay_anahtari = $1 OR olay_anahtari LIKE $1 || ':%') u`, [gun])).rows[0].n);
    const olay = onceki ? `${gun}:${onceki + 1}` : gun; const konuEki = onceki ? ' (Düzeltilmiş)' : '';
    // T3-120: kart kapatma, yat sahibi iletisi (kuyruğa yazılır), doğan görev, iz kaydı ve sigorta gönderimi tek işlemde; biri hata verirse hiçbiri kalmaz.
    const sonraki = g.sonrakiAdim.trim();
    const gonderim = await islem(async (c) => {
    if (!(await birKez(c, 'ilerleme_ozeti', olay))) throw Object.assign(new Error('Bu özet az önce gönderildi; sayfayı yenileyiniz.'), { statusCode: 409 });
    await kartKapat(c, 'İlerleme Özetini Gönder', id); // F5a-B1: önce kapanır; BLD-93 ile açılan sonraki özet görevi tek kart kalır
    if (yatSahibine) await yatTarafinaYaz(c, { olay, kod: 'BLD-93', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Müşteri İlerleme Özeti${konuEki}`, telefon: t.telefon, eposta: t.eposta, ekler: [ek],
      alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, tarih: tr, date: tr, oran, rate: oran, 'sonraki adım': sonraki, 'next step': sonraki, 'teslim tarihi': tes, 'delivery date': tes, 'bağlantı': b.webAdresi, link: b.webAdresi } });
    else await doganGorevAc(c, 'BLD-93', d.dosya_no, olay); // ADM45-K1: yat sahibine ileti gitmese de özet gönderilmiş sayılır (doğan görev akışı aynı)
    await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Müşteri İlerleme Özeti Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { yatSahibine, duzeltme: Boolean(onceki) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    // F4 (CEO 26.12.2026, ADM-3 A): sigortalı dosyada aynı özet (aynı PDF; firma adı, fiyat ve fotoğrafta firma adı/logosu yok) sigortaya ve dosyanın eksperine de gider;
    // ADM45-K2 A: işaretli acente/broker de (sigortalı olsun olmasın) aynı gönderime eklenir. Her dış ileti K-241 gereği Dosya Sorumlusunun çift teyidiyle
    // (Birinci Teyit: İçeriği Gördüm, İkinci Teyit: Gönder) çıkar.
    return ilerlemeOzetiDisAlicilara(c, id, d, ek, o.kullanici, { tarih: tr, oran, teslim: tes, sonraki: sonraki, teslimHam: d.teslim });
    });
    return { tamam: true, belgeSurumu: ek, gonderim, yatSahibine, duzeltme: Boolean(onceki) };
  };
  s.post('/dosya/:id/ilerleme-ozeti', oturumlu, ozetGonder);
  // ADM45-K2 A (CEO 27.12.2026): dosyadaki Sigorta Brokeri / Acentesi tarafı istemesi halinde ilerleme özetini e-postayla alır. İşareti Dosya Sorumlusu veya dosyanın
  // Operasyon Müdürü koyar/kaldırır; iz kaydı yazılır. İşaretli ve e-postası olan taraf, özetin sigorta/eksper gönderimiyle aynı çift teyitte alıcılara eklenir.
  s.post('/dosya-tarafi/:id/ilerleme-ozeti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { ister } = (i.body ?? {}) as { ister?: boolean };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT t.dosya_ref, t.taraf_rolu, t.ilerleme_ozeti_ister, d.dosya_sorumlusu_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1 AND t.aktif`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    const om = Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [t.dosya_ref, o.kullanici])).rowCount);
    if (t.dosya_sorumlusu_ref !== o.kullanici && !om) return y.code(403).send({ hata: 'Bu işareti Dosya Sorumlusu veya dosyanın Operasyon Müdürü koyar.' });
    if (!ACENTE_ROLLERI.includes(t.taraf_rolu)) return y.code(409).send({ hata: 'İlerleme özeti isteği yalnız sigorta acentesi veya brokeri için işaretlenir.' });
    if (typeof ister !== 'boolean') return y.code(400).send({ hata: 'İşaret bilgisi eksiktir.' });
    if (t.ilerleme_ozeti_ister === ister) return { ister };
    await dosyaTarafiGuncelle(b.db, { kimlik: id }, { ilerleme_ozeti_ister: ister, guncelleme_zamani: SIMDI }); // YAP-1: dosya tablosu sahibi modülün işleviyle
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: ister ? 'Acente İlerleme Özeti İsteği İşaretlendi' : 'Acente İlerleme Özeti İsteği Kaldırıldı', nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref, eski: { taraf: id, ister: t.ilerleme_ozeti_ister }, yeni: { taraf: id, ister }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { ister };
  });
  // F4 (ADM-3 A): haftalık İlerleme Özeti taslağını program yazar (Dosya Sorumlusu düzeltip gönderir): iş emri kalemlerinin gerçekleşen ilerlemesinden sonraki adım.
  const ozetTaslagi = async (i: any, y: FastifyReply) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT d.ilerleme_yuzdesi, d.tahmini_teslim_tarihi::text teslim, d.dosya_niteligi FROM dosya d WHERE d.kimlik = $1`, [id])).rows[0];
    const kalan = (await b.db.query(`SELECT k.aciklama FROM is_emri_kalemi k JOIN is_emri e ON e.kimlik = k.is_emri_ref WHERE e.dosya_ref = $1 AND e.is_emri_turu IN ('ON', 'EK') AND e.statu IN ('Aktif', 'Durduruldu', 'Başlangıç Kontrolünde') AND coalesce(k.gerceklesen_miktar, 0) < k.miktar ORDER BY k.aciklama LIMIT 6`, [id])).rows.map((r) => r.aciklama as string);
    const aktif = (await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu IN ('Aktif', 'Durduruldu', 'Başlangıç Kontrolünde') LIMIT 1`, [id])).rowCount;
    const oran = Math.floor(Number(d?.ilerleme_yuzdesi ?? 0));
    const sonrakiAdim = !aktif ? (oran >= 100 ? 'Onarım işleri tamamlandı; teknik kabul ve teslim hazırlığı yapılıyor.' : 'Onarım işinin başlaması planlanıyor.') : kalan.length ? `Onarım sürüyor (%${oran}). Sıradaki işler: ${kalan.join(', ')}.` : `Onarım işleri tamamlanmak üzere (%${oran}); kontroller yapılıyor.`;
    // ADM45-K1/K2: formdaki kısa açıklama için yat sahibinin iletişim bilgisi ve isteyen acente/broker bilgisi de döner.
    const a = await ilerlemeDisAlicilari(b.db, id); const t = await sahip(id);
    const firma = (await firmaFotolari(b.db, id)).map((f) => ({ anahtar: f.anahtar, ad: f.ad })); // T3-127
    return { firmaFotolari: firma, sonrakiAdim, oran, teslim: d?.teslim ?? null, sigortaya: d?.dosya_niteligi === 'Sigorta bağlantılı', eksper: a.eksper.length > 0, acente: a.acente.length > 0, yatSahibiIletisimYok: !(t && (t.telefon || t.eposta)) };
  };
  s.get('/dosya/:id/ilerleme-ozeti/taslak', oturumlu, ozetTaslagi);
  // SDL-K14 (CEO 31.12.2026): haftalık İlerleme Özetini program yazar ve gönderir (K1 deseni: dış alıcılara kendiliğinden gider, gönderen 60 dakika içinde Geri Çek der).
  // Zamanlayıcı (hatirlatma_ek.ilerlemeOzetiIsle) Dosya Sorumlusu adına taslağı alır ve aynı gönderim işlevini çağırır; "İlerleme Özetini Gönder" kartı açılmaz.
  ilerlemeOzetiKendiliginden = async (dosya: string, kullanici: string) => {
    let kod = 200; const sahte = { code(n: number) { kod = n; return { send: (x: unknown) => ({ __sahte: true, x }) }; } } as unknown as FastifyReply;
    const cagir = async (f: (i: any, y: FastifyReply) => Promise<unknown>, govde?: unknown) => { kod = 200; const r = await f({ oturum: { kullanici, oturum: null, grup: 'LGM İç Rolü' }, params: { id: dosya }, body: govde, ip: null, id: undefined }, sahte) as { __sahte?: boolean; x?: unknown }; return r && r.__sahte ? { kod, govde: r.x as Record<string, any> } : { kod: 200, govde: r as Record<string, any> }; };
    try {
      const t = await cagir(ozetTaslagi); if (t.kod !== 200) return t;
      return await cagir(ozetGonder, { sonrakiAdim: t.govde.sonrakiAdim });
    } catch (x) { return { kod: (x as { statusCode?: number }).statusCode ?? 500, govde: { hata: (x as Error).message } }; }
  };
  s.post('/dosya/:id/teslime-hazir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    const d = await dosya(id); const t = await sahip(id);
    if (d.teslime_hazir_zamani) return y.code(409).send({ hata: 'Hazır bildirimi yapılmıştır.' });
    // YG-1867: Teslime Hazır bildirimi dosyanın Dosya Sorumlusundadır; DNT-113 ile Yedek Sorumlu da yapar (yukarıdaki dsDegil denetimi).
    if (!(await b.db.query(`SELECT 1 FROM teslim_alici_dogrulama WHERE dosya_ref = $1`, [id])).rowCount) return y.code(409).send({ hata: 'Teslim bildiriminden önce yetkili alıcıyı doğrulayınız.', islem: 'Alıcıyı Doğrula', hedef: 'ta-a' }); // YG-1386 // YG-415
    // T3-203: bildirim geri alınamaz sayaçları başlattığı için sunucu da aşamayı denetler: teknik kabul onayı verilmiş ve dosya Teslim aşamasında olmalıdır.
    if (d.asama !== 'Teslim') return y.code(409).send({ hata: `Teslime Hazır bildirimi teknik kabul onayından sonra, dosya Teslim aşamasındayken yapılır; dosya şu an ${d.asama ?? 'başka'} aşamasındadır.` });
    { const ac = (await b.db.query(`SELECT string_agg(is_emri_no, ', ') n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu <> 'KN' AND statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Durduruldu', 'Çekinceli', 'Tamamlandı') AND teknik_kabul_sonucu IS DISTINCT FROM 'Kabul' AND teknik_kabul_sonucu IS DISTINCT FROM 'Koşullu Kabul'`, [id])).rows[0]?.n as string | null;
      if (ac) return y.code(409).send({ hata: `Teknik kabulü tamamlanmamış iş emri var: ${ac}. Teslime Hazır bildirimi teknik kabulden sonra yapılır.` }); }
    void t;
    return islem(async (c) => ({ sonTarih: await teslimeHazirYaz(c, id, b.webAdresi) }));
  });

  // T3-203: yanlışlıkla gönderilen Teslime Hazır bildirimi, teslim başlamadan gerekçeyle geri alınır; barınma ve ihtar kartları geri çekilir, yat sahibine bildirilir.
  s.post('/dosya/:id/teslime-hazir-geri-al', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const gerekce = String(((i.body ?? {}) as { gerekce?: string }).gerekce ?? '').trim();
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    if (gerekce.length < 10) return y.code(400).send({ hata: 'Geri Alma Gerekçesi alanına nedenini yazınız (en az 10 karakter).', eksik: ['Geri Alma Gerekçesi'] });
    const d = await dosya(id);
    if (!d.teslime_hazir_zamani) return y.code(409).send({ hata: 'Bu dosyada Teslime Hazır bildirimi yapılmamıştır.' });
    if ((await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum <> 'İptal' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Teslim başlatılmıştır; Teslime Hazır bildirimi artık geri alınamaz.' });
    await islem(async (c) => {
      await dosyaAlanYaz(c, id, { teslime_hazir_zamani: null, teslim_son_tarihi: null });
      await kartlariKapat(c, { tur: ['Barınma Gideri', 'Teslim Alınmayan Yat İhtarı', 'Tevdi veya Satış Değerlendirmesi'], nesne: id }, 'Geri Çekildi');
      const pk = (await c.query(`SELECT DISTINCT kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND kullanici_ref IS NOT NULL AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci')`, [id])).rows.map((r) => r.kullanici_ref as string);
      if (pk.length && !d.vefat_isareti) await (await import('./bildirim.js')).bildir(c, { olay: `teslime-hazir-geri:${id}:${Date.now()}`, kullanicilar: pk, baslik: `${d.yat_adi} Teslime Hazır Bildirimi Geri Alındı`, ozet: 'Yatınız henüz teslime hazır değildir; önceki bildirimimizi dikkate almamanızı rica ederiz. Hazır olduğunda sizi yeniden bilgilendireceğiz, anlayışınız için teşekkür ederiz.' /* DSY-1 üslup */, oncelik: 'Yüksek' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslime Hazır Bildirimi Geri Alındı', nesneTuru: 'Dosya', nesneKimligi: id, eski: { zaman: d.teslime_hazir_zamani, sonTarih: d.teslim_son_tarihi }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    });
    return { tamam: true };
  });

  // YG-1435: tek hatırlatma; onay gelmezse "Teslim edildi - onay verilmedi". Yat sahibi yoksa temsilci veya tesis, fotoğraf zorunlu.
  s.post('/dosya/:id/teslim-hatirlat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    const d = await dosya(id); const t = await sahip(id);
    const k = (await b.db.query(`SELECT kimlik, hatirlatma_zamani FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' LIMIT 1`, [id])).rows[0];
    if (!k) return y.code(409).send({ hata: 'Onay bekleyen teslim kaydı yoktur.' });
    if ((await b.db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' LIMIT 1`, [id])).rowCount && !(await b.db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' AND durum = 'Bekliyor' AND son_gecerlilik > now() LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Yat sahibine gönderilen onay bağlantısının süresi dolmuştur; Teslimi Başlat ile teslimi yeniden başlatınız (yeni bağlantı gider).' }); // T3-227
    if (k.hatirlatma_zamani) return y.code(409).send({ hata: 'Hatırlatma yapılmıştır; tek hatırlatma gönderilir.' });
    await islem(async (c) => {
      await c.query(`UPDATE teslim_kaydi SET hatirlatma_zamani = now() WHERE kimlik = $1`, [k.kimlik]);
      if (t && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld48:${k.kimlik}`, kod: 'BLD-48', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Teslim Tutanağı`, telefon: t.telefon, eposta: t.eposta, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, 'bağlantı': b.webAdresi, link: b.webAdresi } });
    });
    return { tamam: true };
  });
  // YG-1433: teslim alan YATONET 360 onayı veremiyorsa (sistem erişimi yok) ıslak imzalı tutanak taranıp yüklenir; teslim onaylı sayılır, kayıt belge sürümüyle tutulur.
  /**
   * YG-443: sigortalı dosyada teslim onayı sigorta şirketinin Ek-2/Ek-3 onay yetkilisinin kurumsal e-postasıyla verilebilir.
   * E-posta önce dosyaya aktarılmış olmalı (gelen e-posta belgesi kanıttır); gönderen adres onay yetkilileri listesinde aranır.
   */
  s.post('/dosya/:id/teslim-kurumsal-eposta', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { eposta?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    if (!(await b.db.query(`SELECT 1 FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Kurumsal e-postayla teslim onayı yalnız sigortalı dosyada verilir.' });
    const e = g.eposta && UUID.test(g.eposta) ? (await b.db.query(`SELECT kimlik, gonderen, alinma_zamani FROM gelen_eposta WHERE kimlik = $1 AND dosya_ref = $2 AND durum = 'Dosyaya Aktarıldı'`, [g.eposta, id])).rows[0] : null;
    if (!e) return y.code(400).send({ hata: 'Önce kurumsal e-postayı bu dosyaya aktarıp seçiniz.' });
    const yetkili = (await (await import('./sigorta_ek2.js')).onayYetkilileri(b.db, id)).find((x) => x.eposta?.trim().toLowerCase() === String(e.gonderen).toLowerCase());
    if (!yetkili) return y.code(409).send({ hata: 'Gönderen adres Ek-2/Ek-3 onay yetkilileri listesinde değildir.' });
    const k = (await b.db.query(`SELECT kimlik FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' LIMIT 1`, [id])).rows[0];
    if (!k) return y.code(409).send({ hata: 'Onay bekleyen teslim kaydı yoktur.' });
    return islem(async (c) => {
      // T3-228: yalnız onay bekleyen kayıt güncellenir (portal onayıyla aynı anda ikinci tutanak üretilmez); karar Kabul yazılır.
      if (!(await c.query(`UPDATE teslim_kaydi SET durum = 'Teslim Edildi', karar = 'Kabul', teslim_alan = $2, alici_turu = 'Sigorta Şirketi', kurumsal_eposta_ref = $3, teslim_zamani = now() WHERE kimlik = $1 AND durum = 'Onay Bekliyor'`, [k.kimlik, `${yetkili.ad}${yetkili.gorev ? ` (${yetkili.gorev})` : ''}`.slice(0, 200), e.kimlik])).rowCount) throw Object.assign(new Error('Teslim bu arada sonuçlanmıştır; sayfayı yenileyiniz.'), { statusCode: 409 });
      await onayTalebiGuncelle(c, { dosya_ref: id, ony_kod: 'ONY-27', durum: 'Bekliyor' }, { durum: 'İptal' });
      const { belgeUret } = await import('./belge_uret.js');
      await belgeUret(c, { tur: 'Teslim Tutanağı', nesne: k.kimlik, dosya: id });
      await belgeUret(c, { tur: 'Garanti Belgesi', nesne: k.kimlik, dosya: id });
      await (await import('./portallar.js')).tesisSerbestBirak(c, id, yetkili.ad);
      await (await import('./kapanis_ozeti.js')).kapanisKendiliginden(c, id, 'Teslim, sigorta şirketinin kurumsal e-postasıyla onaylandı'); // Y-01 (K38): onaylı teslimdeki gibi kapanış ve Fatura ve Tahsilat kartı
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslim – Kurumsal E-posta Onayı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { yetkili: yetkili.ad, eposta: e.kimlik }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Teslim Edildi' };
    });
  });
  s.post('/dosya/:id/teslim-islak-imza', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { aliciTuru?: string; alici?: string; belge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    if (!['Yat Sahibi', 'Yetkili Temsilci'].includes(g.aliciTuru ?? '') || !g.alici?.trim()) return y.code(400).send({ hata: 'Teslim alanı girmenizi rica ederiz.' });
    if (!(await dosyaBelgesi(g.belge, id))) return y.code(400).send({ hata: 'Islak imzalı taranmış teslim tutanağını yükleyip seçiniz.' });
    if (await (await import('./belge_kural.js')).bilgiBelgesiMi(b.db, g.belge!)) return y.code(409).send({ hata: (await import('./belge_kural.js')).BILGI_HATA }); // YG-622
    if (g.aliciTuru === 'Yetkili Temsilci' && !(await b.db.query(`SELECT 1 FROM yetki_kaydi y JOIN dosya_tarafi x ON x.kimlik = y.dosya_tarafi_ref WHERE y.dosya_ref = $1 AND lower(x.kisi_adi_soyadi) = lower($2) AND y.yetki_durumu = 'Geçerli' AND (y.gecerlilik_bitisi IS NULL OR y.gecerlilik_bitisi >= current_date)`, [id, g.alici.trim()])).rowCount) return y.code(409).send({ hata: 'Yetkili temsilcinin geçerli yetki kaydı bulunmamaktadır.' }); // YG-414
    const k = (await b.db.query(`SELECT kimlik FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' LIMIT 1`, [id])).rows[0];
    if (!k) return y.code(409).send({ hata: 'Onay bekleyen teslim kaydı yoktur.' });
    return islem(async (c) => {
      await c.query(`UPDATE teslim_kaydi SET durum = 'Teslim Edildi', teslim_alan = $2, alici_turu = $3, islak_imzali_belge_ref = $4, teslim_zamani = now() WHERE kimlik = $1`, [k.kimlik, g.alici!.trim(), g.aliciTuru, g.belge]);
      await onayTalebiGuncelle(c, { dosya_ref: id, ony_kod: 'ONY-27', durum: 'Bekliyor' }, { durum: 'İptal' });
      const { belgeUret } = await import('./belge_uret.js');
      await belgeUret(c, { tur: 'Teslim Tutanağı', nesne: k.kimlik, dosya: id });
      await belgeUret(c, { tur: 'Garanti Belgesi', nesne: k.kimlik, dosya: id });
      await (await import('./portallar.js')).tesisSerbestBirak(c, id, g.alici!.trim()); // YG-554
      await (await import('./kapanis_ozeti.js')).kapanisKendiliginden(c, id, 'Teslim, ıslak imzalı tutanakla kaydedildi'); // Y-01 (K38)
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslim – Islak İmzalı Tutanak', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { alici: g.alici, tur: g.aliciTuru, belge: g.belge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Teslim Edildi' };
    });
  });
  s.post('/dosya/:id/teslim-onaysiz', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { aliciTuru?: string; alici?: string; belge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (await dsDegil(id, o.kullanici)) return y.code(403).send({ hata: DS_HATA });
    if (!['Yat Sahibi', 'Yetkili Temsilci', 'Marina veya Tersane'].includes(g.aliciTuru ?? '') || !g.alici?.trim()) return y.code(400).send({ hata: 'Teslim alanı girmenizi rica ederiz.' });
    { const hb = (await import('./tutanak_ek.js')).hassasBilgi(g.alici); if (hb) return y.code(400).send({ hata: hb }); }
    if (!(await dosyaBelgesi(g.belge, id))) return y.code(400).send({ hata: 'Teslim fotoğrafını eklemenizi rica ederiz.' });
    const d = await dosya(id); const t = await sahip(id);
    // YG-414: temsilciye teslimde geçerli yetki kaydı aranır; sözlü veya e-posta teyidi yerine geçmez.
    if (g.aliciTuru === 'Yetkili Temsilci' && !(await b.db.query(`SELECT 1 FROM yetki_kaydi y JOIN dosya_tarafi x ON x.kimlik = y.dosya_tarafi_ref WHERE y.dosya_ref = $1 AND lower(x.kisi_adi_soyadi) = lower($3) AND y.yetki_durumu = 'Geçerli' AND (y.gecerlilik_bitisi IS NULL OR y.gecerlilik_bitisi >= current_date) UNION ALL SELECT 1 FROM yat_yetkilisi_kaydi k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.sahip_telefon = $2 AND lower(h.ad_soyad) = lower($3) AND k.belge_durumu = 'Geçerli' AND k.bitis_tarihi >= current_date LIMIT 1`, [id, t?.telefon ?? '', g.alici!.trim()])).rowCount) return y.code(409).send({ hata: 'Teslim alan kişi adına geçerli yetki kaydı bekleniyor.' });
    const k = (await b.db.query(`SELECT kimlik, hatirlatma_zamani FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' LIMIT 1`, [id])).rows[0];
    if (!k) return y.code(409).send({ hata: 'Onay bekleyen teslim kaydı yoktur.' });
    if (!k.hatirlatma_zamani) return y.code(409).send({ hata: 'Önce tek hatırlatma gönderilmelidir.' });
    return islem(async (c) => {
      await c.query(`UPDATE teslim_kaydi SET durum = 'Teslim Edildi - Onay Verilmedi', teslim_alan = $2, alici_turu = $3, foto_belge_ref = $4, teslim_zamani = now() WHERE kimlik = $1`, [k.kimlik, g.alici!.trim(), g.aliciTuru, g.belge]);
      await (await import('./portallar.js')).tesisSerbestBirak(c, id, g.alici!.trim()); // DNT-123: yat tesisten ayrıldı; tesis kaydı onaylı teslimdeki gibi serbest kalır
      const zm = new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
      if (t && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld49:${k.kimlik}`, kod: 'BLD-49', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Teslim`, telefon: t.telefon, eposta: t.eposta, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi, 'tarih saat': zm, 'date time': zm, 'bağlantı': b.webAdresi, link: b.webAdresi } });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslim Edildi - Onay Verilmedi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { alici: g.alici, tur: g.aliciTuru }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await onaysizTeslimIlerlet(c, id, k.kimlik); // Y-01 (K38): onaylı teslimdeki gibi belgeler, kapanış, proforma ve Fatura ve Tahsilat kartı
      return { durum: 'Teslim Edildi - Onay Verilmedi' };
    });
  });

  // YG-088: yat LGM'ye veya görevli firmaya teslim edildiğinde kabul tutanağı.
  s.post('/dosya/:id/yat-kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { teslimAlan?: string; firma?: string; envanter?: string; anahtarlar?: string; sayaclar?: string; yakit?: string; belge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!['LGM', 'Görevli Firma'].includes(g.teslimAlan ?? '') || !g.envanter?.trim() || !g.anahtarlar?.trim() || !g.sayaclar?.trim() || !g.yakit?.trim()) return y.code(400).send({ hata: 'Teslim alan, envanter, anahtarlar, sayaçlar ve yakıt seviyesini girmenizi rica ederiz.' });
    // YG-089: görevli firmaya teslimde firma, dosyada iş emri olan firmalar arasından zorunlu; şifre gibi hassas bilgi yazılmaz.
    if (g.teslimAlan === 'Görevli Firma' && (!g.firma || !UUID.test(g.firma) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND kurulus_ref = $2 AND statu <> 'İptal' LIMIT 1`, [id, g.firma])).rowCount)) return y.code(400).send({ hata: 'Yatı teslim alan görevli firmayı seçiniz.' });
    const hb = (await import('./tutanak_ek.js')).hassasBilgi(g.envanter, g.anahtarlar, g.sayaclar, g.yakit); if (hb) return y.code(400).send({ hata: hb });
    if (!(await dosyaBelgesi(g.belge, id))) return y.code(400).send({ hata: 'Fotoğrafları eklemenizi rica ederiz.' });
    const r = await b.db.query(`INSERT INTO yat_kabul_tutanagi (dosya_ref, teslim_alan, envanter, anahtarlar, sayaclar, yakit_seviyesi, foto_belge_ref, kaydeden_ref, kurulus_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kimlik`, [id, g.teslimAlan, g.envanter.trim(), g.anahtarlar.trim(), g.sayaclar.trim(), g.yakit.trim(), g.belge, o.kullanici, g.teslimAlan === 'Görevli Firma' ? g.firma : null]);
    return { kimlik: r.rows[0].kimlik };
  });

  // YG-482: sökülen parça listesi; sigortalıda seçim önce sigorta talimatıyla (30 gün).
  s.post('/dosya/:id/sokulen-parca', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ad?: string; konum?: string; ekipman?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.ad?.trim()) return y.code(400).send({ hata: 'Parça adını yazmanızı rica ederiz.' });
    if (!(await (await import('./yat_ekipman.js')).ekipmanYataAit(b.db, id, g.ekipman))) return y.code(400).send({ hata: 'Ekipman bu yatta kayıtlı değildir.' }); // YG-001
    if (!(await (await import('./is_emri_bag.js')).isEmriGecerli(b.db, id, ((i.body ?? {}) as { isEmri?: string }).isEmri))) return y.code(400).send({ hata: 'İş emri bu dosyada bulunamadı veya geçerli değildir.' }); // YG-384
    if (!((i.body ?? {}) as { isEmri?: string }).isEmri) { const ke = await (await import('./saha.js')).kesifIzinEngeli(b.db, id, 'Söküm'); if (ke) return y.code(409).send({ hata: ke }); } // YG-056
    const r = await b.db.query(`INSERT INTO sokulen_parca (dosya_ref, parca_adi, konum, son_tarih, giren_ref) VALUES ($1,$2,$3,(now() AT TIME ZONE 'Europe/Istanbul')::date + $4::int,$5) RETURNING kimlik`, [id, g.ad.trim(), g.konum?.trim() || null, PARCA_GUN, o.kullanici]);
    if (g.ekipman) await b.db.query(`UPDATE sokulen_parca SET ekipman_ref = $2 WHERE kimlik = $1`, [r.rows[0].kimlik, g.ekipman]); // YG-001
    await (await import('./is_emri_bag.js')).isEmriBagla(b.db, 'sokulen_parca', r.rows[0].kimlik, id, ((i.body ?? {}) as { isEmri?: string }).isEmri); // YG-384
    return { kimlik: r.rows[0].kimlik };
  });
  s.get('/dosya/:id/sokulen-parca', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; const k = i.oturum!.kullanici;
    if (!UUID.test(id) || !((await dosyaErisimi(b.db, k, id)) || (await musteriMi(id, k)))) return yok(y);
    return (await b.db.query(`SELECT kimlik, parca_adi, konum, secim, son_tarih::text, sonuc, sonuc_zamani FROM sokulen_parca WHERE dosya_ref = $1 ORDER BY olusturma_zamani`, [id])).rows;
  });
  // YG-730: teslim veya imha fotoğrafla kayda alınır, imza alınmaz; sigortalı dosyada imha sigorta şirketinin onay belgesiyle yapılır.
  s.post('/sokulen-parca/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { foto?: string; sigortaOnay?: string; akibet?: string };
    if (!UUID.test(id)) return yok(y);
    const p = (await b.db.query(`SELECT p.*, d.dosya_niteligi FROM sokulen_parca p JOIN dosya d ON d.kimlik = p.dosya_ref WHERE p.kimlik = $1`, [id])).rows[0];
    if (!p || !(await dosyaErisimi(b.db, o.kullanici, p.dosya_ref))) return yok(y);
    if (p.sonuc) return y.code(409).send({ hata: 'Parçanın sonucu kayıtlıdır.' });
    if (!p.secim) return y.code(409).send({ hata: 'Önce parçanın seçimi yapılmalıdır.' });
    // YG-406: akıbet altı değerden biridir; Hurda ve Çevresel Bertaraf imhadır.
    const AKIBET = ['Yeniden Kullanım', 'İnceleme-Delil', 'Müşteriye İade', 'Garanti İadesi', 'Hurda', 'Çevresel Bertaraf'];
    const akibet = g.akibet ?? (p.secim === 'İade' ? 'Müşteriye İade' : p.secim === 'Hurda-Bertaraf' ? 'Hurda' : '');
    if (!AKIBET.includes(akibet)) return y.code(400).send({ hata: `Akıbeti seçiniz: ${AKIBET.join(', ')}.` });
    const dosyaBelgesi = async (x?: string) => Boolean(x && UUID.test(x) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2::text`, [x, p.dosya_ref])).rowCount);
    if (!(await dosyaBelgesi(g.foto))) return y.code(400).send({ hata: 'Teslim veya imha fotoğrafını dosyaya yükleyip seçiniz.' });
    const imha = akibet === 'Hurda' || akibet === 'Çevresel Bertaraf';
    if (imha && p.dosya_niteligi === 'Sigorta bağlantılı' && !(await dosyaBelgesi(g.sigortaOnay))) return y.code(409).send({ hata: 'Sigortalı dosyada imha için sigorta şirketinin onay belgesini seçiniz.' });
    await b.db.query(`UPDATE sokulen_parca SET sonuc = $2, sonuc_foto_ref = $3, sigorta_onay_ref = $4, sonuc_kaydeden_ref = $5, sonuc_zamani = now() WHERE kimlik = $1`, [id, akibet, g.foto, imha ? g.sigortaOnay ?? null : null, o.kullanici]);
    await kartKapat(b.db, 'Talimatsız Parça İadesi', id); // T3-155 (e): parçanın sonucu kaydedilince talimatsız iade kartı kapanır
    return { sonuc: akibet };
  });
  s.post('/sokulen-parca/:id/secim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const secim = ((i.body ?? {}) as { secim?: string }).secim;
    if (!UUID.test(id)) return yok(y);
    const p = (await b.db.query(`SELECT p.*, d.dosya_niteligi FROM sokulen_parca p JOIN dosya d ON d.kimlik = p.dosya_ref WHERE p.kimlik = $1`, [id])).rows[0];
    if (!p) return yok(y);
    const lgm = await dosyaErisimi(b.db, o.kullanici, p.dosya_ref); const mus = !lgm && await musteriMi(p.dosya_ref, o.kullanici);
    if (!lgm && !mus) return yok(y);
    if (!SECIMLER.includes(secim ?? '')) return y.code(400).send({ hata: 'Seçiminizi yapmanızı rica ederiz.' });
    if (mus && p.dosya_niteligi === 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Sigortalı dosyada parça için önce sigorta şirketinin talimatı bekleniyor.' });
    // T3-116: sonuç (iade, teslim veya imha) kaydedildikten sonra seçim kilitlenir; yat sahibi LGM'nin yaptığı seçimi değiştiremez.
    if (p.sonuc) return y.code(409).send({ hata: 'Parçanın sonucu kaydedildiği için seçim değiştirilemez.' });
    if (mus && p.secim && p.secen_ref && p.secen_ref !== o.kullanici) return y.code(409).send({ hata: 'Bu parça için seçim Dosya Sorumlusu tarafından yapılmıştır; değişiklik için Dosya Sorumlusuyla iletişime geçiniz.' });
    if (!(await b.db.query(`UPDATE sokulen_parca SET secim = $2, secen_ref = $3, secim_zamani = now() WHERE kimlik = $1 AND sonuc IS NULL`, [id, secim, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Parçanın sonucu kaydedildiği için seçim değiştirilemez.' });
    return { secim };
  });

  // YG-458: portaldan garanti talebi; kayıt Dosya Sorumlusu tarafından açılır.
  /** YG-1079: teslim sonrası arıza bildirimi; bildiren taraf özete yazılır, Dosya Sorumlusuna Garanti Talebi görevi açılır. */
  const arizaBildir = async (id: string, belirti: string, bildiren: string, o: { kullanici: string; oturum: string }, ip: string, iliski: string) => {
    const d = (await b.db.query(`SELECT dosya_no, dosya_sorumlusu_ref, teslim_tarihi FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (!d) return { kod: 404, hata: 'Dosya bulunamadı; dosya bilgisini kontrol etmenizi rica ederiz.' };
    if (!d.teslim_tarihi) return { kod: 409, hata: 'Arıza bildirimi teslimden sonra açılır; devam eden işler için Dosya Sorumlusuyla iletişime geçiniz.' };
    await kartAc(b.db, { tur: 'Garanti Talebi', kategori: 'islem', baslik: `${d.dosya_no} · ${bildiren} Arıza Bildirimi`, ozet: belirti, oncelik: 'Yüksek', ...(d.dosya_sorumlusu_ref ? { sahipKullanici: d.dosya_sorumlusu_ref } : { sahipRol: await rolId(b.db, 'Operasyon Müdürü') }), nesneTuru: 'Dosya', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Arıza Bildirimi', nesneTuru: 'Dosya', nesneKimligi: id, gerekce: belirti, sonuc: 'Başarılı', adres: ip, iliski, kanal: 'Portal' });
    return null;
  };
  s.post('/sigorta/dosya/:id/ariza-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const belirti = ((i.body ?? {}) as { belirti?: string }).belirti?.trim();
    const sir = (await b.db.query(`SELECT sigortaci_adi FROM sigorta_kullanici WHERE kullanici_ref = $1`, [o.kullanici])).rows[0]?.sigortaci_adi as string | undefined;
    if (!UUID.test(id) || (!sir && !o.grup.startsWith('Sigorta'))) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM dosya d LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik WHERE d.kimlik = $3 AND (lower(s.sigortaci_adi) = lower($1) OR EXISTS (SELECT 1 FROM dosya_tarafi e WHERE e.dosya_ref = d.kimlik AND e.taraf_rolu = 'Eksper' AND e.kullanici_ref = $2 AND e.aktif))`, [sir ?? '', o.kullanici, id])).rowCount) return yok(y);
    if (!belirti) return y.code(400).send({ hata: 'Arızayı kısaca yazmanızı rica ederiz.' });
    const h = await arizaBildir(id, belirti, 'Sigorta Şirketinden', o, i.ip, i.id); if (h) return y.code(h.kod).send({ hata: h.hata });
    return { durum: 'İletildi' };
  });
  s.post('/broker/dosya/:id/ariza-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const belirti = ((i.body ?? {}) as { belirti?: string }).belirti?.trim();
    // Broker/acente yalnız geçerli yetki kaydı olan dosyada bildirir.
    if (!UUID.test(id) || !(await b.db.query(`SELECT 1 FROM dosya_tarafi t JOIN yetki_kaydi k ON k.dosya_tarafi_ref = t.kimlik WHERE t.dosya_ref = $1 AND t.kullanici_ref = $2 AND t.aktif AND k.yetki_durumu = 'Geçerli' AND (k.gecerlilik_bitisi IS NULL OR k.gecerlilik_bitisi >= current_date)`, [id, o.kullanici])).rowCount) return yok(y);
    if (!belirti) return y.code(400).send({ hata: 'Arızayı kısaca yazmanızı rica ederiz.' });
    const h = await arizaBildir(id, belirti, 'Broker/Acenteden', o, i.ip, i.id); if (h) return y.code(h.kod).send({ hata: h.hata });
    return { durum: 'İletildi' };
  });
  s.post('/portal/dosya/:id/garanti-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const belirti = ((i.body ?? {}) as { belirti?: string }).belirti?.trim();
    if (!UUID.test(id) || !(await musteriMi(id, o.kullanici))) return yok(y);
    if (!belirti) return y.code(400).send({ hata: 'Sorunu kısaca yazmanızı rica ederiz.' });
    const d = await dosya(id);
    if (!d.dosya_sorumlusu_ref) return yok(y);
    await kartAc(b.db, { tur: 'Garanti Talebi', kategori: 'islem', baslik: `${d.dosya_no} · Portaldan Garanti Talebi`, ozet: belirti, oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
    return { durum: 'İletildi' };
  });

  // YG-108: yat sahibi portaldan iptal veya devir talebi iletir; talep Dosya Sorumlusuna görev olarak düşer, İptal/Devir tutanağı iç akışla (Operasyon Müdürü onayı) hazırlanır.
  // YG-1449, ONY-16: Bilgi Paylaşım İzni; yalnız yat sahibi verir, seçilen taraflarla sınırlıdır ve her zaman güncellenir.
  const PAYLASIM = ['Sörveyör', 'Broker', 'Lehtar', 'Klas Kuruluşu'];
  const yatSahibiMi = async (dosyaRef: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [dosyaRef, k])).rowCount);
  s.get('/portal/dosya/:id/bilgi-paylasim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await yatSahibiMi(id, o.kullanici))) return yok(y);
    const dil = dilKod((await b.db.query(`SELECT yazisma_dili FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.yazisma_dili);
    const s0 = (await b.db.query(`SELECT baslik, metin, dugme FROM sablon_metni WHERE kod = 'ONY-16' AND dil = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [dil])).rows[0];
    const v = (await b.db.query(`SELECT taraflar, zaman FROM bilgi_paylasim_izni WHERE dosya_ref = $1`, [id])).rows[0];
    return { baslik: s0?.baslik ?? 'Bilgi Paylaşım İzni', metin: s0?.metin ?? '', dugme: s0?.dugme ?? 'Paylaşıma İzin Veriyorum', secenekler: PAYLASIM, secili: v?.taraflar ?? [], zaman: v?.zaman ?? null };
  });
  s.post('/portal/dosya/:id/bilgi-paylasim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { taraflar?: string[] };
    if (!UUID.test(id) || !(await yatSahibiMi(id, o.kullanici))) return yok(y);
    const l = [...new Set(g.taraflar ?? [])];
    if (l.some((x) => !PAYLASIM.includes(x))) return y.code(400).send({ hata: 'Paylaşım taraflarını listeden seçiniz.' });
    await b.db.query(`INSERT INTO bilgi_paylasim_izni (dosya_ref, taraflar, veren_ref) VALUES ($1,$2,$3) ON CONFLICT (dosya_ref) DO UPDATE SET taraflar = EXCLUDED.taraflar, veren_ref = EXCLUDED.veren_ref, zaman = now()`, [id, l, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bilgi Paylaşım İzni', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { taraflar: l }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { taraflar: l };
  });

  s.post('/portal/dosya/:id/iptal-devir-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; gerekce?: string; devralan?: string };
    if (!UUID.test(id) || !(await musteriMi(id, o.kullanici))) return yok(y);
    if (!['İptal', 'Devir'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'Talep türünü seçiniz.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Talebinizin gerekçesini kısaca yazmanızı rica ederiz.' });
    if (g.tur === 'Devir' && !g.devralan?.trim()) return y.code(400).send({ hata: 'Dosyanın devredileceği tarafı yazmanızı rica ederiz.' });
    const d = await dosya(id);
    if (!d.dosya_sorumlusu_ref || d.statu === 'Kapalı') return y.code(409).send({ hata: 'Bu dosya için talep alınamamaktadır.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Müşteri İptal/Devir Talebi' AND nesne_kimligi = $1 AND durum NOT IN ('Tamamlandı', 'İptal')`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosya için iletilmiş bir talebiniz bulunmaktadır.' });
    await kartAc(b.db, { tur: 'Müşteri İptal/Devir Talebi', kategori: 'gorev', baslik: `${d.dosya_no} · Portaldan ${g.tur} Talebi`, ozet: `${g.gerekce.trim()}${g.devralan?.trim() ? ` · Devralan: ${g.devralan.trim()}` : ''}`.slice(0, 400), oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Portal ${g.tur} Talebi`, nesneTuru: 'Dosya', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
    return { durum: 'İletildi' };
  });

  // YG-458: ilerleme fotoğrafını Dosya Sorumlusu veya dosyadaki teknik ekip onaylayıp portala açar; fotoğraf dosyaya ya da dosyanın iş emrine bağlı olmalıdır.
  // YG-462: fotoğraf, video ve PDF kanıtı yayımlanır. YG-1170: firma adı, logosu ve imzası fotoğrafta alan kapatılarak gizlenir; PDF ve videoda (alan kapatılamaz) yayımlayan görünmediğini teyit eder.
  const FOTO = /\.(jpe?g|png|webp|heic|mp4|mov|pdf)$/i; const MASKELENIR = /\.(jpe?g|png|webp)$/i;
  const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const fotoYetkili = async (dosyaRef: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya d WHERE d.kimlik = $1 AND d.dosya_sorumlusu_ref = $2 UNION SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = $1 AND a.kullanici_ref = $2 AND a.bitis_zamani IS NULL AND a.rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü') LIMIT 1`, [dosyaRef, k])).rowCount);
  s.post('/dosya/:id/ilerleme-fotografi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string; aciklama?: string; maske?: { x: number; y: number; w: number; h: number }[]; teyit?: boolean };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await fotoYetkili(id, o.kullanici))) return y.code(403).send({ hata: 'Fotoğrafı Dosya Sorumlusu veya dosyadaki teknik ekip onaylar.' });
    const oran = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1;
    const alanlar = Array.isArray(g.maske) ? g.maske.filter((a) => a && oran(a.x) && oran(a.y) && oran(a.w) && oran(a.h) && a.w > 0 && a.h > 0 && a.x + a.w <= 1.0001 && a.y + a.h <= 1.0001) : [];
    if ((g.maske !== undefined && (!Array.isArray(g.maske) || alanlar.length !== g.maske.length)) || alanlar.length > 30) return y.code(400).send({ hata: 'Kapatılacak alanlar geçersizdir.' });
    if (!g.belge || !UUID.test(g.belge) || !g.aciklama?.trim()) return y.code(400).send({ hata: 'Fotoğraf ve açıklama zorunludur.' });
    const s0 = (await b.db.query(`SELECT s.kimlik, s.dosya_adi, s.depo_anahtari FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik AND s.durum NOT IN ('İptal', 'Yerine Geçti', 'Arşiv') WHERE e.kimlik = $1 AND e.imha_zamani IS NULL AND e.bilgi_sinifi <> 'Kritik' AND ((e.bag_turu = 'Dosya' AND e.bag_kimligi = $2::text) OR (e.bag_turu = 'İş Emri' AND e.bag_kimligi IN (SELECT kimlik::text FROM is_emri WHERE dosya_ref = $3))) ORDER BY s.surum_no DESC LIMIT 1`, [g.belge, id, id])).rows[0];
    if (!s0) return y.code(404).send({ hata: 'Fotoğraf bu dosyada bulunamadı.' });
    if (!FOTO.test(s0.dosya_adi)) return y.code(400).send({ hata: 'Yalnız fotoğraf, video veya PDF paylaşılabilir.' });
    if (alanlar.length && !MASKELENIR.test(s0.dosya_adi)) return y.code(400).send({ hata: 'Alan kapatma yalnız fotoğrafta yapılır; PDF ve videoda firma adı, logosu ve imzası kapatılmış sürümü yükleyip teyit ediniz.' });
    if (!alanlar.length && g.teyit !== true) return y.code(400).send({ hata: 'Firma adı, logosu veya imzası görünüyorsa alanları kapatınız; görünmüyorsa teyit ediniz.' });
    let maskeli: string | null = null;
    if (alanlar.length) {
      const depo = b.depo ?? new Depo(); const parca: Buffer[] = [];
      for await (const x of depo.bagla(s0.depo_anahtari) as AsyncIterable<Buffer>) parca.push(x);
      let cikti: Buffer;
      try { cikti = await gorselMaskele(Buffer.concat(parca), MIME[(s0.dosya_adi as string).split('.').pop()!.toLowerCase()]!, alanlar); } catch { return y.code(400).send({ hata: 'Görsel okunamadı; alanları kapatılmış sürümü yükleyiniz.' }); }
      const al = await depo.al(Readable.from([cikti]), 100 * 1024 * 1024); maskeli = depo.yerlestir(al.yol, al.ozet);
    }
    const r = await b.db.query(`INSERT INTO portal_ilerleme_fotografi (dosya_ref, surum_ref, aciklama, onaylayan_ref, maske, maskeli_anahtar, maske_teyidi) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (dosya_ref, surum_ref) DO UPDATE SET aciklama = EXCLUDED.aciklama, onaylayan_ref = EXCLUDED.onaylayan_ref, onay_zamani = now(), kaldiran_ref = NULL, kaldirma_zamani = NULL, maske = EXCLUDED.maske, maskeli_anahtar = EXCLUDED.maskeli_anahtar, maske_teyidi = EXCLUDED.maske_teyidi RETURNING kimlik`, [id, s0.kimlik, g.aciklama.trim(), o.kullanici, alanlar.length ? JSON.stringify(alanlar) : null, maskeli, !alanlar.length]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İlerleme Fotoğrafı Paylaşıldı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { surum: s0.kimlik, kapatilanAlan: alanlar.length, teyit: !alanlar.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.rows[0].kimlik };
  });
  s.post('/ilerleme-fotografi/:id/kaldir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT dosya_ref FROM portal_ilerleme_fotografi WHERE kimlik = $1 AND kaldirma_zamani IS NULL`, [id])).rows[0];
    if (!f || !(await fotoYetkili(f.dosya_ref, o.kullanici))) return yok(y);
    await b.db.query(`UPDATE portal_ilerleme_fotografi SET kaldiran_ref = $2, kaldirma_zamani = now() WHERE kimlik = $1`, [id, o.kullanici]);
    return { tamam: true };
  });
  // Portal yalnız onaylı fotoğrafı verir; dosya adı yerine sıra numarası kullanılır (firma adı sızmaz).
  s.get('/portal/fotograf/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT f.dosya_ref, s.dosya_adi, s.depo_anahtari, f.maskeli_anahtar FROM portal_ilerleme_fotografi f JOIN belge_surum s ON s.kimlik = f.surum_ref JOIN belge e ON e.kimlik = s.belge_ref WHERE f.kimlik = $1 AND f.kaldirma_zamani IS NULL AND e.imha_zamani IS NULL`, [id])).rows[0];
    // YG-460: dosyanın sigorta şirketinin kullanıcısı veya dosyadaki eksper de görür.
    const sigortaGorur = async () => Boolean((await b.db.query(`SELECT 1 FROM dosya_sigorta_kaydi s JOIN sigorta_kullanici u ON lower(u.sigortaci_adi) = lower(s.sigortaci_adi) WHERE s.dosya_ref = $1 AND u.kullanici_ref = $2 UNION SELECT 1 FROM dosya_tarafi e WHERE e.dosya_ref = $1 AND e.taraf_rolu = 'Eksper' AND e.kullanici_ref = $2 AND e.aktif`, [f?.dosya_ref, o.kullanici])).rowCount);
    if (!f || !((await musteriMi(f.dosya_ref, o.kullanici)) || (await sigortaGorur()))) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge İndirildi', nesneTuru: 'İlerleme Fotoğrafı', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
    // YG-1170: alanı kapatılmış görselde yalnız kapatılmış kopya verilir.
    const uz = f.maskeli_anahtar ? 'png' : (f.dosya_adi as string).match(FOTO)![1]!.toLowerCase();
    return y.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; filename="ilerleme-${id.slice(0, 8)}.${uz}"`).header('x-content-type-options', 'nosniff').send((b.depo ?? new Depo()).bagla(f.maskeli_anahtar ?? f.depo_anahtari));
  });

  // YG-079: tam ziyada onarım teslimi olmaz; yat, teslim alan kişi ve kapanış hesabı görülerek ayrı adımla bırakılır.
  s.post('/dosya/:id/tam-ziya-teslim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { teslimAlan?: string; aciklama?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, statu FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Tam ziya teslimini Dosya Sorumlusu kaydeder.' });
    if (d.statu === 'Kapalı') return y.code(409).send({ hata: 'Dosya kapalıdır.' });
    if (!g.teslimAlan?.trim()) return y.code(400).send({ hata: 'Yatı teslim alan kişi ve sıfatı zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Teslim kaydı zaten vardır.' });
    return islem(async (c) => {
      const k = (await c.query(`INSERT INTO teslim_kaydi (dosya_ref, durum, teslim_eden_ref, teslim_alan, istisna_gerekcesi, teslim_zamani) VALUES ($1,'Teslim Edildi',$2,$3,$4,now()) RETURNING kimlik`, [id, o.kullanici, g.teslimAlan!.trim(), `Tam Ziya${g.aciklama?.trim() ? `: ${g.aciklama.trim()}` : ''}`])).rows[0];
      await c.query(`UPDATE teslim_kaydi SET durum = 'İptal' WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor'`, [id]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Tam Ziya Teslimi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { teslimAlan: g.teslimAlan!.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: k.kimlik };
    });
  });

  // YG-079: kapanış hesabı (tam ziya dahil): onaylı, faturalı, tahsil edilen ve firma alacağı.
  s.get('/dosya/:id/kapanis-hesabi', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    const t = async (q: string) => Number((await b.db.query(q, [id])).rows[0].t);
    const onayli = await t(`SELECT coalesce(sum(k.tutar_eur), 0) t FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi f ON f.kimlik = k.teklif_ref WHERE f.dosya_ref = $1 AND k.onay_durumu = 'Onaylandı'`);
    const fatura = await t(`SELECT coalesce(sum(toplam_eur), 0) t FROM musteri_faturasi WHERE dosya_ref = $1 AND fatura_no IS NOT NULL`);
    const tahsil = await t(`SELECT coalesce(sum(tutar_eur), 0) t FROM tahsilat WHERE dosya_ref = $1`);
    const hakedis = await t(`SELECT coalesce(sum(net), 0) t FROM hakedis WHERE dosya_ref = $1 AND statu <> 'Reddedildi'`);
    const odenen = await t(`SELECT coalesce(sum(x.tutar_eur + x.mahsup_eur), 0) t FROM odeme_talimati x JOIN hakedis h ON h.kimlik = x.hakedis_ref WHERE h.dosya_ref = $1 AND x.durum = 'Ödendi'`);
    return { onayliKdvHaric: onayli, faturali: fatura, tahsil, acikAlacak: R2(fatura - tahsil), firmaHakedis: hakedis, firmayaOdenen: odenen, firmaBorcu: R2(hakedis - odenen) };
  });
}
