import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { birKez, bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { rolSahipleri } from './makam.js';
import { dosyaErisimi } from './dosya.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { performansOlayIsle } from './karne.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID, istanbulBugun, istanbulYil, istanbulAy } from './yat.js';
import { isoGunMu } from './metin.js';
import { gozdenGecirmeTarihleriniKur, SIMDI, isEmriGuncelle } from './firma_arayuz.js';
import { acikKonuEkleSahaKayit, acikKonuEkleSahaKayit2 } from './dosya_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const KABUL = ['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret'];
const SAPMA_TUR = ['Kapsam', 'Yöntem', 'Süre', 'Maliyet', 'Kalite', 'Güvenlik', 'Belge'];
const SAPMA_KARAR = ['İşi Durdur', 'Sınırlı Devam', 'Düzeltme', 'Değişiklik Talebi'];
const SAHA_ROLLERI = ['Saha Koordinatörü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür', 'Kalite Uzmanı'];
const PARCA_ROLLERI = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Kalite Uzmanı', 'Tedarik Uzmanı'];
const DENETIM_ROLLERI = ['Kalite Uzmanı', 'Paydaş Yönetimi Uzmanı'];
/** T3-102: onarım zarfı genişleyen sapmanın ek iş emri henüz onaylanmamış (iş emri $1). Ek iş emri sapmaya bağlıdır ya da sapmadan sonra bu iş emrine bağlı açılmıştır; Taslak, İç Onayda ve İptal sayılmaz. */
const ZARF_ACIK_SQL = `SELECT s.kimlik, s.dosya_ref, EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref = s.dosya_ref AND f.teklif_turu = 'Ek Fiyat Teklifi' AND f.statu = 'Karar' AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü') AND f.olusturma_zamani >= s.olusturma_zamani) ek_teklif_onayli,
  (SELECT x.statu FROM is_emri x WHERE x.is_emri_turu = 'EK' AND x.statu NOT IN ('İptal', 'Yerine Geçti') AND (x.kimlik = s.ek_is_emri_ref OR (s.ek_is_emri_ref IS NULL AND x.ana_is_emri_ref = s.is_emri_ref AND x.olusturma_zamani >= s.olusturma_zamani)) ORDER BY x.olusturma_zamani DESC LIMIT 1) ek_statu
  FROM sapma_kaydi s WHERE s.is_emri_ref = $1 AND s.zarf_genisledi AND NOT EXISTS (SELECT 1 FROM is_emri x WHERE x.is_emri_turu = 'EK' AND x.statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') AND (x.kimlik = s.ek_is_emri_ref OR (s.ek_is_emri_ref IS NULL AND x.ana_is_emri_ref = s.is_emri_ref AND x.olusturma_zamani >= s.olusturma_zamani))) ORDER BY s.olusturma_zamani LIMIT 1`;

/** İZL-6 (29.12.2026), CI düzeltmesi: iptal edilmiş ve yerine geçmiş iş emrinde, keşif paketiyle (KOD-2 ortak onay) tamamlanmış keşif iş emrinde saha denetimi yapılmaz.
 *  Kapalı iş emrinde karne ve denetim kayıtları (sapma, İSG, teşhisi belirsiz; Ek I §7.5) yapılabilir; paketsiz (eski akış) keşif iş emri eski davranışını korur. */
export async function sonDurumEngeli(db: Pool | PoolClient, e: { kimlik: string; is_emri_turu: string; statu: string }): Promise<string | null> {
  if (['İptal', 'Yerine Geçti'].includes(e.statu)) return 'İş emri iptal edilmiş veya yerine yenisi açılmıştır; bu işlem yapılmaz.';
  if (e.is_emri_turu === 'KN' && ['Tamamlandı', 'Kapalı'].includes(e.statu) && (await db.query(`SELECT 1 FROM kesif_paketi WHERE is_emri_ref = $1 LIMIT 1`, [e.kimlik])).rowCount) return 'Keşif iş emri ortak onayla tamamlanmıştır; bu işlem yapılmaz. Ek iş için Teknik Durum ve Ek İş → Ek Keşif İş Emri Ver yolunu kullanınız.';
  return null;
}
export const EMNIYET_ALICILAR = ['Teknik Müdür', 'Operasyon Müdürü', 'Teknik ve Operasyon Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Risk Uzmanı', 'Hukuk, Risk ve Uyum Direktörü'];
type Db = Pool | PoolClient;

/** YG-1437: işi durdurma ayrı olaydır, DS, TU ve OY'ye sistem içi ve e-posta. YG-262: emniyet durdurmasında üst alıcılara SMS ile. */
export async function isDurduBildir(c: Db, e: { kimlik: string; is_emri_no: string; dosya_ref: string }, neden: string, emniyet: boolean, kaliteMudurune = false, firmaya = true): Promise<void> {
  const ekip = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Operasyon Müdürü')`, [e.dosya_ref])).rows.map((r) => r.kullanici_ref as string);
  const al = [...ekip]; if (emniyet) for (const r of EMNIYET_ALICILAR) al.push(...await rolSahipleri(c, await rolId(c, r)));
  if (kaliteMudurune) al.push(...await rolSahipleri(c, await rolId(c, 'Kalite Uzmanı'))); // A42-S1: Kalite Uzmanının durdurması Kalite Uzmanına de gider
  await bildir(c, { olay: `is-emri-durdu:${e.kimlik}:${Date.now()}`, kullanicilar: [...new Set(al)], baslik: `${emniyet ? 'Emniyet Olayı · ' : ''}İş Durduruldu: ${e.is_emri_no}`, ozet: neden.slice(0, 200), oncelik: emniyet ? 'Kritik' : 'Yüksek', eposta: true, sms: emniyet, acil: true });
  // YG-1505: işi LGM durdurduysa firmaya BLD-79 (portal + SMS); sonraki adım doğan görevle Dosya Sorumlusuna.
  if (firmaya) {
    const f = (await c.query(`SELECT k.kullanici_ref FROM is_emri x JOIN kurulus_kullanici k ON k.kurulus_ref = x.kurulus_ref WHERE x.kimlik = $1`, [e.kimlik])).rows.map((r) => r.kullanici_ref as string);
    const z = new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
    if (f.length) { const olay = `bld79:${e.kimlik}:${Date.now()}`; await bildir(c, { olay, kullanicilar: f, baslik: `${e.is_emri_no} · İş Durdurma`, ozet: await (await import('./metin.js')).metinGetir(c, 'BLD-79', 'tr', { 'İş Emri No': e.is_emri_no, 'tarih saat': z }), oncelik: 'Yüksek', sms: true });
      const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0]?.dosya_no; if (no) await (await import('./ihbar.js')).doganGorevAc(c, 'BLD-79', no, olay); }
  }
}

/** YG-1445: ek bulguyla durdurulan işte BLD-04 yat sahibine ve sigortalı dosyada sigorta şirketine (teyitli e-posta) gider; iş başına bir kez. */
export async function ekBulguBildir(c: Db, dosya: string, isEmri: string): Promise<void> {
  if (!(await birKez(c, 'bld04', isEmri))) return;
  const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, d.dosya_niteligi, d.vefat_isareti, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  const { dilKod, yatTarafinaYaz } = await import('./ihbar.js'); const { metinGetir } = await import('./metin.js');
  const alan = { Yat: d.yat_adi, Yacht: d.yat_adi, 'bağlantı': '', link: '' }; const dil = dilKod(d.yazisma_dili);
  const t = d.vefat_isareti ? null : (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [dosya])).rows[0];
  if (t) await yatTarafinaYaz(c, { olay: `bld04:${isEmri}`, kod: 'BLD-04', dil, konu: `${d.dosya_no} Ek Bulgu`, telefon: t.telefon, eposta: t.eposta, alanlar: alan });
  if (d.dosya_niteligi === 'Sigorta bağlantılı') {
    const sg = (await c.query(`SELECT coalesce(s.onay_yetkilisi_eposta, p.eposta) eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1 LIMIT 1`, [dosya])).rows[0];
    if (sg) await (await import('./sigorta_gonderim.js')).sigortayaHazirla(c, { dosya, tur: 'BLD-04', nesne: isEmri, alici: sg.eposta ?? null, konu: `${d.dosya_no} Ek Bulgu – İş Durduruldu`, metin: await metinGetir(c, 'BLD-04', dil, alan), acil: true });
  }
}

/**
 * K4-K2 (CEO 28.12.2026): başlangıç toplantısı (TPL-07) rutin değildir, yalnız gerekli olması durumunda yapılır; hiçbir iş türünde işe başlamayı, zorunlu formu
 * veya kapanışı beklemez. Önceki YG-580 engeli (her mobilizasyonda TPL-07) kalktı; işlev geriye dönük uyumluluk için kalır ve her zaman engelsiz döner.
 */
export async function baslangicToplantiEngeli(_db: Db, _isEmri: string, _tur: string): Promise<string | null> {
  return null;
}

/** YG-417: Teslim Talebi 24 saatte sonuçlanmazsa uyuşmazlık sayılır ve Operasyon Müdürüne yükselir. YG-350: firma yeniden değerlendirme görevi ve karne özeti. */
export async function sahaSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const { rows } = await db.query(`SELECT kimlik, baslik, nesne_kimligi FROM is_karti WHERE tur = 'Teslim Talebi' AND durum = 'Bekliyor' AND olusturma_zamani <= $1::timestamptz - interval '24 hours'`, [simdi]);
  for (const k of rows) {
    if (!(await birKez(db, 'Teslim Uyuşmazlığı', k.kimlik))) continue;
    await kartAc(db, { tur: 'Teslim Uyuşmazlığı', kategori: 'islem', baslik: k.baslik.replace(/ · .*$/, ' · Teslim Uyuşmazlığı'), ozet: 'Teslim talebi 24 saat içinde sonuçlanmadı.', oncelik: 'Yüksek', sahipRol: await rolId(db, 'Operasyon Müdürü'), nesneTuru: 'Dosya', nesneKimligi: k.nesne_kimligi });
    n++;
  }
  // Yeniden değerlendirme tarihi: Koşullu Onaylı 3 ay, diğer onaylı ve aktif firma 12 ay; kabul kararından başlar.
  await gozdenGecirmeTarihleriniKur(db);
  // YG-535: vadeye 30, 14, 7 gün ve 1 gün (24 saat) kala Paydaş Yönetimi Uzmanına kademeli hatırlatma; her kademe bir kez.
  for (const f of (await db.query(`SELECT kimlik, ticari_unvan, sonraki_gozden_gecirme_tarihi::text t, to_char(sonraki_gozden_gecirme_tarihi, 'DD.MM.YYYY') g, sonraki_gozden_gecirme_tarihi - ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date kalan FROM kurulus
      WHERE sonraki_gozden_gecirme_tarihi - ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date BETWEEN 1 AND 30 AND kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND ag_statusu = 'Aktif'`, [simdi])).rows) {
    const kademe = [1, 7, 14, 30].find((x) => Number(f.kalan) <= x)!;
    if (!(await birKez(db, 'Firma Gözden Geçirme Hatırlatma', `${f.kimlik}:${f.t}:${kademe}`))) continue;
    await bildir(db, { olay: `firma-gg:${f.kimlik}:${f.t}:${kademe}`, kullanicilar: await rolSahipleri(db, await rolId(db, 'Paydaş Yönetimi Uzmanı')), baslik: `${f.ticari_unvan} · Gözden Geçirme ${kademe === 1 ? 'Yarın' : `${kademe} Gün İçinde`}`, ozet: `Firmanın gözden geçirme tarihi ${f.g}.` }, simdi);
  }
  const vade = (await db.query(`SELECT kimlik, ticari_unvan, sonraki_gozden_gecirme_tarihi::text t FROM kurulus WHERE sonraki_gozden_gecirme_tarihi <= $1::date AND kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND ag_statusu = 'Aktif'`, [istanbulBugun(simdi)])).rows;
  for (const f of vade) {
    if (!(await birKez(db, 'Firma Yeniden Değerlendirme', `${f.kimlik}:${f.t}`))) continue;
    await kartAc(db, { tur: 'Firma Yeniden Değerlendirme', kategori: 'gorev', baslik: `${f.ticari_unvan} · Yeniden Değerlendirme`, ozet: 'Karneyi inceleyip statü kararını vermenizi rica ederiz.', sahipRol: await rolId(db, 'Paydaş Yönetimi Uzmanı'), nesneTuru: 'Kuruluş', nesneKimligi: f.kimlik });
    n++;
  }
  // YG-357: 12 aydır iş emri almamış ve en az 12 aydır onaylı Aktif Çözüm Ortağı için Pasif önerisi görevi (yılda bir); Pasif yaptırım değildir.
  for (const f of (await db.query(`SELECT k.kimlik, k.ticari_unvan FROM kurulus k WHERE 'Çözüm Ortağı' = ANY(k.kayit_rolleri) AND k.ag_statusu = 'Aktif' AND coalesce(k.kabul_karar_zamani, k.olusturma_zamani) < $1::timestamptz - interval '12 months'
      AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.kurulus_ref = k.kimlik AND e.olusturma_zamani > $1::timestamptz - interval '12 months')`, [simdi])).rows) {
    if (!(await birKez(db, 'Pasif Önerisi', `${f.kimlik}:${istanbulYil(simdi)}`))) continue;
    await kartAc(db, { tur: 'Pasif Önerisi', kategori: 'gorev', baslik: `${f.ticari_unvan} · 12 Aydır İş Almadı`, ozet: 'Firma hareketsizlik nedeniyle Pasif statüsüne alınabilir; karar gerekçeyle verilir.', sahipRol: await rolId(db, 'Paydaş Yönetimi Uzmanı'), nesneTuru: 'Kuruluş', nesneKimligi: f.kimlik });
    n++;
  }
  const ceyrek = `${istanbulYil(simdi)}-Q${Math.floor(istanbulAy(simdi) / 3) + 1}`;
  if (await birKez(db, 'Karne Üç Aylık Özet', ceyrek)) {
    const o = (await db.query(`SELECT count(DISTINCT kurulus_ref)::int firma, count(DISTINCT kurulus_ref) FILTER (WHERE risk_derecesi_onerisi = 'Yakın İzleme')::int izleme FROM performans_donem_puani WHERE guncelleme_zamani > $1::timestamptz - interval '3 months'`, [simdi])).rows[0];
    await bildir(db, { olay: `karne-ozet:${ceyrek}`, kullanicilar: await rolSahipleri(db, await rolId(db, 'Paydaş Yönetimi Uzmanı')), baslik: `Karne Üç Aylık Özeti: ${ceyrek}`, ozet: `${o.firma} firma puanlandı; ${o.izleme} firma için Yakın İzleme önerildi.` }, simdi);
  }
  return n;
}

/** YG-500: saha günlüğündeki konum 1 yıl saklanır; süresi dolan kaydın konumu silinir, günlük kaydın kendisi kalır. */
export const gunlukKonumTemizle = async (db: Pool | PoolClient) => (await db.query(`UPDATE firma_gunluk_kaydi SET konum_enlem = NULL, konum_boylam = NULL WHERE konum_enlem IS NOT NULL AND tarih < current_date - 365`)).rowCount ?? 0;

/**
 * BKD-1 A (CEO 31.12.2026): durdurulmuş iş emrinin durdurmasını kaldırır ve durdurmadan önceki statüye döndürür (0701 durdurma_onceki_statu; boşsa Aktif).
 * İş Durduruldu kartları kapanır, bekleyen durdurma gönderimi iptal edilir (T3-143). Başlangıç Kontrolüne dönen işte Teknik Müdüre (yoksa yapan kişiye) açık değilse "İşe Başlama Kontrolü" kartı açılır. Yeni statüyü döner; iş durdurulmuş değilse null.
 */
export async function durdurmayiKaldir(c: Db, isEmri: string, yapan: string | null): Promise<string | null> {
  const r = (await c.query(`UPDATE is_emri e SET statu = coalesce(e.durdurma_onceki_statu, 'Aktif'), durdurma_onceki_statu = NULL, durdurma_nedeni = NULL, guncelleme_zamani = now() FROM dosya d WHERE e.kimlik = $1 AND e.statu = 'Durduruldu' AND d.kimlik = e.dosya_ref RETURNING e.statu, e.is_emri_no, e.dosya_ref, d.dosya_no`, [isEmri])).rows[0];
  if (!r) return null;
  // T3-143: durdurma kalkınca İş Durduruldu kartları kapanır; henüz teyit edilmemiş "Ek Bulgu – İş Durduruldu" sigorta gönderimi iptal edilir (bayat bilgi gitmez).
  await kartlariKapat(c, { tur: 'İş Durduruldu', nesne: isEmri, durum: ['Bekliyor', 'İade Edildi'] }, 'Tamamlandı');
  await (await import('./sigorta_gonderim.js')).bekleyenGonderimiIptalEt(c, 'BLD-04', isEmri, 'İş yeniden başlatıldı; durdurma bildirimi güncelliğini yitirdi.');
  if (r.statu === 'Başlangıç Kontrolünde' && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'İşe Başlama Kontrolü' AND nesne_kimligi = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [isEmri])).rowCount) {
    const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [r.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
    const sahip = tm ?? yapan;
    if (sahip) await kartAc(c, { tur: 'İşe Başlama Kontrolü', kategori: 'islem', baslik: `${r.is_emri_no} · İşe Başlama Kontrolü`, ozet: 'İş başlangıç kontrolünde durdurulmuştu; durdurma kaldırıldı. Ön koşulları kontrol edip Başlanabilir veya gerekçeyle Koşullu Başlanabilir seçiniz.', sahipKullanici: sahip, nesneTuru: 'İş Emri', nesneKimligi: isEmri });
  }
  return r.statu as string;
}

export function sahaKayitYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const firmaIsi = async (id: string, k: string) => (UUID.test(id) ? (await b.db.query(`SELECT e.* FROM is_emri e JOIN kurulus_kullanici x ON x.kurulus_ref = e.kurulus_ref WHERE e.kimlik = $1 AND x.kullanici_ref = $2`, [id, k])).rows[0] : undefined);
  const lgmIsi = async (id: string, k: string) => { if (!UUID.test(id)) return undefined; const e = (await b.db.query(`SELECT * FROM is_emri WHERE kimlik = $1`, [id])).rows[0]; return e && await dosyaErisimi(b.db, k, e.dosya_ref) ? e : undefined; };
  const rolVar = async (k: string, l: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, l])).rowCount);
  const isBelgesi = async (belge: unknown, isEmri: string) => (await import('./belge.js')).isEmriBelgesiMi(b.db, belge, isEmri); // DNT-11: ortak kural

  // YG-420: firma, aktif iş emrinde öngördüğü gecikmeyi nedeni ve yeni tahmini bitiş tarihiyle bildirir; Dosya ve Saha Koordinatörüne gider.
  s.post('/firma-portal/is-emri/:id/gecikme', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsi((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { neden?: string; yeniTarih?: string };
    if (!e) return yok(y);
    if (!['Başlangıç Kontrolünde', 'Aktif', 'Çekinceli'].includes(e.statu)) return y.code(409).send({ hata: 'Gecikme bildirimi açık iş emrine yapılır.' });
    if (!g.neden?.trim() || !g.yeniTarih || !/^\d{4}-\d{2}-\d{2}$/.test(g.yeniTarih)) return y.code(400).send({ hata: 'Gecikme nedenini ve yeni tahmini bitiş tarihini yazmanızı rica ederiz.' });
    const r = (await b.db.query(`INSERT INTO firma_gecikme_bildirimi (is_emri_ref, kurulus_ref, neden, yeni_tarih, giren_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [e.kimlik, e.kurulus_ref, g.neden.trim(), g.yeniTarih, o.kullanici])).rows[0];
    const al = (await b.db.query(`SELECT dosya_sorumlusu_ref k FROM dosya WHERE kimlik = $1 UNION SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [e.dosya_ref])).rows.map((x) => x.k as string).filter(Boolean);
    await bildir(b.db, { olay: `gecikme:${r.kimlik}`, kullanicilar: al, baslik: `${e.is_emri_no} · Firmadan Gecikme Bildirimi`, ozet: `${g.neden.trim()} · Yeni tahmini bitiş: ${g.yeniTarih.split('-').reverse().join('.')}`, oncelik: 'Yüksek' });
    return { tamam: true };
  });
  // DMO-8 (CEO 29.12.2026): firma iş emrinin İlerleme ve Fotoğraf adımında tek "Teknik Durum ve Ek İş" bölümü (Başlangıç Kontrolünde ve Aktif).
  // Teknik durum notu iş emrinin bugünkü günlük kaydına eklenir (gün kapatılmışsa reddedilir). "İşte Ek İş Çıktı" açıklama ve fotoğrafla gelir; Dosya Sorumlusuna
  // "Firma Ek İş Bildirdi" kartı açılır, kartın tek düğmesi Ek Keşif İş Emri Ver (F6-K2 akışı: ek keşif paketi → Ek Teknik Rapor ve Ek Fiyat Teklifi). Firma fiyat yazmaz.
  s.post('/firma-portal/is-emri/:id/teknik-durum', oturumlu, async (i, y) => {
    const o = i.oturum!; const id = (i.params as { id: string }).id; const g = (i.body ?? {}) as { not?: string; ekIs?: { aciklama?: string; fotograf?: string; fotograflar?: string[] } };
    const e = await firmaIsi(id, o.kullanici); if (!e) return yok(y);
    if (!['Başlangıç Kontrolünde', 'Aktif'].includes(e.statu)) return y.code(409).send({ hata: 'Teknik durum ve ek iş, başlangıç kontrolündeki veya aktif iş emrine girilir.' });
    const not = g.not?.trim() ?? ''; const ek = g.ekIs ? { aciklama: g.ekIs.aciklama?.trim() ?? '', fotograf: g.ekIs.fotograf ?? g.ekIs.fotograflar?.[0] ?? '', fotograflar: [...new Set([...(Array.isArray(g.ekIs.fotograflar) ? g.ekIs.fotograflar : []), ...(g.ekIs.fotograf ? [g.ekIs.fotograf] : [])].filter((x) => typeof x === 'string'))].slice(0, 20) } : null; // FOT-1: birden çok fotoğraf
    if (!not && !ek) return y.code(400).send({ hata: 'Teknik durum notunu yazınız veya ek işi bildiriniz.' });
    if (ek && ek.aciklama.length < 10) return y.code(400).send({ hata: 'Ek işi en az 10 karakterle açıklayınız.' });
    if (ek && (!ek.fotograflar.length || !(await Promise.all(ek.fotograflar.map(async (f) => UUID.test(f) && (await isBelgesi(f, e.kimlik))))).every(Boolean))) return y.code(400).send({ hata: 'Ek işin fotoğrafını yükleyiniz.' });
    const metin = [not && `Teknik durum: ${not}`, ek && `Ek iş çıktı: ${ek.aciklama}`].filter(Boolean).join(' · ');
    const gun = (await b.db.query(`INSERT INTO firma_gunluk_kaydi (is_emri_ref, kurulus_ref, tarih, faaliyet, fotograflar, durum, giren_ref) VALUES ($1,$2,(now() AT TIME ZONE 'Europe/Istanbul')::date,$3,$4,'Açık',$5)
      ON CONFLICT (is_emri_ref, tarih) DO UPDATE SET faaliyet = concat_ws(' · ', nullif(firma_gunluk_kaydi.faaliyet, ''), EXCLUDED.faaliyet), fotograflar = (SELECT array_agg(DISTINCT x) FROM unnest(firma_gunluk_kaydi.fotograflar || EXCLUDED.fotograflar) x)
      WHERE firma_gunluk_kaydi.durum <> 'Kapatıldı' RETURNING kimlik`, [e.kimlik, e.kurulus_ref, metin, ek ? ek.fotograflar : [], o.kullanici])).rows[0];
    if (!gun) return y.code(409).send({ hata: 'Bugünün günlük kaydı kapatılmıştır; notu yarınki kayda yazınız.' });
    if (ek) {
      const d = (await b.db.query(`SELECT kimlik, dosya_no, dosya_sorumlusu_ref, oncelik FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
      // İSE-1 (CEO 29.12.2026): ek keşif iş emrini Teknik Müdür verir; kart dosyanın Teknik Müdürüne düşer (yoksa Dosya Sorumlusuna).
      const tmK = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
      if (tmK ?? d?.dosya_sorumlusu_ref) await kartAc(b.db, { tur: 'Firma Ek İş Bildirdi', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma Ek İş Bildirdi`, ozet: `${ek.aciklama.slice(0, 160)} · Ek kapsam için firmaya Ek Keşif İş Emri veriniz; ek keşif paketiyle Ek Teknik Rapor ve Ek Fiyat Teklifi kendiliğinden oluşur.`, oncelik: d.oncelik, sahipKullanici: tmK ?? d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: d.kimlik, ayrik: [gun.kimlik, ek.fotograf] });
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: ek ? 'Firma Ek İş Bildirdi' : 'Teknik Durum Notu', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { not: not || undefined, ekIs: ek?.aciklama }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
    return { tamam: true, ekIs: Boolean(ek) };
  });
  // YG-1574, YG-381: gün başına bir kayıt; zorunlu alanlar dolmadan gün kapanmaz; aynı görsel başka kayıtta kanıt olmaz.
  s.post('/firma-portal/is-emri/:id/gunluk', oturumlu, async (i, y) => {
    const o = i.oturum!; const id = (i.params as { id: string }).id;
    // YG-1609: dosyanın Saha Koordinatörü da saha günlüğünü tutar ve günü kapatır.
    const e = (await firmaIsi(id, o.kullanici)) ?? (UUID.test(id) ? (await b.db.query(`SELECT e.* FROM is_emri e JOIN dosya_ekibi_atamasi a ON a.dosya_ref = e.dosya_ref WHERE e.kimlik = $1 AND a.kullanici_ref = $2 AND a.rol = 'Saha Koordinatörü' AND a.bitis_zamani IS NULL`, [id, o.kullanici])).rows[0] : undefined); const g = (i.body ?? {}) as { tarih?: string; faaliyet?: string; fotograflar?: string[]; olcumler?: string; engel?: string; sonrakiPlan?: string; sorumlu?: string; kapat?: boolean; sahaDuzeni?: string; enlem?: number; boylam?: number };
    if (!e) return yok(y);
    // T3-133: önceki günden açık kalan kayıt kendi tarihiyle tamamlanıp kapatılır; geçmiş güne yeni kayıt açılmaz, gelecek güne kayıt girilmez.
    const bugun = istanbulBugun(); const gun = g.tarih ?? bugun;
    if (!isoGunMu(gun) || gun > bugun) return y.code(400).send({ hata: 'Günlük kayıt bugüne veya açık kalan geçmiş güne girilir.' });
    if (gun < bugun) {
      const eski = (await b.db.query(`SELECT durum FROM firma_gunluk_kaydi WHERE is_emri_ref = $1 AND tarih = $2::date`, [e.kimlik, gun])).rows[0];
      if (!eski || eski.durum !== 'Açık') return y.code(409).send({ hata: 'Geçmiş güne yeni kayıt açılmaz; yalnız açık kalan günlük kayıt tamamlanıp kapatılır.' });
    } else if (e.statu !== 'Aktif') return y.code(409).send({ hata: 'Günlük kayıt aktif iş emrine girilir.' });
    // YG-493: konum kayda eklenir (cihaz izni varsa); geçersiz koordinat reddedilir.
    const konum: [number, number] | [null, null] = typeof g.enlem === 'number' && typeof g.boylam === 'number' ? [g.enlem, g.boylam] : [null, null];
    if (konum[0] !== null && (Math.abs(konum[0]) > 90 || Math.abs(konum[1]) > 180)) return y.code(400).send({ hata: 'Konumu kontrol etmenizi rica ederiz.' });
    const fot = g.fotograflar ?? [];
    for (const x of fot) if (!(await isBelgesi(x, e.kimlik))) return y.code(400).send({ hata: 'Fotoğrafı bu iş emrine yüklemenizi rica ederiz.' });
    const onceki = await b.db.query(`SELECT 1 FROM firma_gunluk_kaydi WHERE fotograflar && $1::uuid[] AND NOT (is_emri_ref = $2 AND tarih = $3::date) UNION ALL SELECT 1 FROM is_emri_ilerleme WHERE belge_ref = ANY($1::uuid[]) AND iade_zamani IS NULL LIMIT 1`, [fot, e.kimlik, gun]); // Statik 31: ilerleme kanıtı da sayılır
    if (onceki.rowCount) return y.code(409).send({ hata: 'Aynı fotoğraf başka bir kayıtta kanıt olarak kullanılmıştır.' });
    // YG-504: ölçüm ve engel de zorunludur; yoksa "Yok" yazılır.
    if (g.kapat) { // ZOR-1: yalnız eksik alanlar adıyla
      const eksik = [!g.faaliyet?.trim() && 'Yapılan Faaliyet', !fot.length && 'Fotoğraf', !g.olcumler?.trim() && 'Ölçümler', !g.engel?.trim() && 'Engel', !g.sonrakiPlan?.trim() && 'Sonraki Plan', !g.sorumlu?.trim() && 'Sorumlu'].filter((x): x is string => Boolean(x));
      if (eksik.length) return y.code(400).send({ hata: `Günü kapatmak için eksik: ${eksik.join(', ')}. Ölçüm veya engel yoksa "Yok" yazınız.`, eksik });
    }
    // YG-053: Saha Koordinatörü atanmamışsa günlük saha düzeninden Firma Yetkilisi sorumludur; gün, saha düzeni beyanı olmadan kapanmaz.
    const sahaSorumlusu = Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL LIMIT 1`, [e.dosya_ref])).rowCount);
    if (g.kapat && !sahaSorumlusu && !g.sahaDuzeni?.trim()) return y.code(400).send({ hata: 'Bu işte Saha Koordinatörü atanmamıştır; günlük saha düzeninden firma yetkilisi sorumludur. Eksik: Saha Düzeni (düzenliyse "Uygun" yazınız).', eksik: ['Saha Düzeni'] });
    const r = (await b.db.query(`INSERT INTO firma_gunluk_kaydi (is_emri_ref, kurulus_ref, tarih, faaliyet, fotograflar, olcumler, engel, sonraki_plan, sorumlu, durum, giren_ref, kapanis_zamani, saha_duzeni) VALUES ($1,$2,$13::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (is_emri_ref, tarih) DO UPDATE SET faaliyet = EXCLUDED.faaliyet, fotograflar = EXCLUDED.fotograflar, olcumler = EXCLUDED.olcumler, engel = EXCLUDED.engel, sonraki_plan = EXCLUDED.sonraki_plan, sorumlu = EXCLUDED.sorumlu, durum = EXCLUDED.durum, kapanis_zamani = EXCLUDED.kapanis_zamani, saha_duzeni = EXCLUDED.saha_duzeni WHERE firma_gunluk_kaydi.durum = 'Açık' RETURNING kimlik, durum`,
    [e.kimlik, e.kurulus_ref, g.faaliyet?.trim() || null, fot, g.olcumler?.trim() || null, g.engel?.trim() || null, g.sonrakiPlan?.trim() || null, g.sorumlu?.trim() || null, g.kapat ? 'Kapatıldı' : 'Açık', o.kullanici, g.kapat ? new Date() : null, g.sahaDuzeni?.trim() || null, gun])).rows[0];
    if (!r) return y.code(409).send({ hata: gun < bugun ? 'Bu günün kaydı kapatılmıştır.' : 'Bugünün kaydı kapatılmıştır.' });
    if (konum[0] !== null) await b.db.query(`UPDATE firma_gunluk_kaydi SET konum_enlem = $2, konum_boylam = $3 WHERE is_emri_ref = $1 AND tarih = $4::date`, [e.kimlik, konum[0], konum[1], gun]);
    // YG-504: kapanan gündeki engel açık konu günlüğüne Dosya Sorumlusu sahipliğinde aktarılır.
    if (g.kapat && g.engel?.trim() && !/^(yok|none|-+)$/i.test(g.engel.trim())) {
      const d = (await b.db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = $1`, [e.dosya_ref])).rows[0];
      if (d?.dosya_sorumlusu_ref) await acikKonuEkleSahaKayit(b.db, [await (await import('./sure.js')).altNumara(b.db, d.dosya_no, 'AK'), d.kimlik, `${e.is_emri_no}: ${g.engel.trim()}`.slice(0, 500), d.dosya_sorumlusu_ref, o.kullanici]);
    }
    // YG-053: Dosya Sorumlusu gözetir; uygun olmayan saha düzeni açık konu olarak Dosya Sorumlusuna düşer.
    if (g.kapat && !sahaSorumlusu && !/^(uygun|düzenli|ok)$/i.test(g.sahaDuzeni!.trim())) {
      const d = (await b.db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = $1`, [e.dosya_ref])).rows[0];
      if (d?.dosya_sorumlusu_ref) await acikKonuEkleSahaKayit2(b.db, [await (await import('./sure.js')).altNumara(b.db, d.dosya_no, 'AK'), d.kimlik, `${e.is_emri_no}: ${g.sahaDuzeni!.trim()}`.slice(0, 500), d.dosya_sorumlusu_ref, o.kullanici]);
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.kapat ? 'Günü Kapat' : 'Günlük Kayıt', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: gun < bugun ? { tarih: gun } : undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
    return { durum: r.durum };
  });

  s.get('/firma-portal/gunluk', oturumlu, async (i, y) => {
    const f = (await b.db.query(`SELECT x.kurulus_ref FROM kurulus_kullanici x WHERE x.kullanici_ref = $1 LIMIT 1`, [i.oturum!.kullanici])).rows[0]?.kurulus_ref;
    if (!f) return yok(y);
    const acik = (await b.db.query(`SELECT g.kimlik, g.tarih::text, e.kimlik AS is_emri, e.is_emri_no, g.faaliyet, g.fotograflar, g.olcumler, g.engel, g.sonraki_plan, g.sorumlu, g.saha_duzeni FROM firma_gunluk_kaydi g JOIN is_emri e ON e.kimlik = g.is_emri_ref WHERE g.kurulus_ref = $1 AND g.durum = 'Açık' ORDER BY g.tarih`, [f])).rows;
    const aktif = (await b.db.query(`SELECT e.kimlik, e.is_emri_no, (SELECT g.durum FROM firma_gunluk_kaydi g WHERE g.is_emri_ref = e.kimlik AND g.tarih = (now() AT TIME ZONE 'Europe/Istanbul')::date) AS bugun FROM is_emri e WHERE e.kurulus_ref = $1 AND e.statu = 'Aktif' ORDER BY e.is_emri_no`, [f])).rows;
    // S2-044 (K27): ana ekrandaki İşlerim ile tutarlılık; henüz başlamamış açık iş emirleri de listelenir (günlük kayıt iş başlayınca girilir).
    const baslamamis = (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.statu FROM is_emri e WHERE e.kurulus_ref = $1 AND e.statu IN ('Kabul Bekliyor', 'Çekinceli', 'Başlangıç Kontrolünde', 'Durduruldu') ORDER BY e.is_emri_no`, [f])).rows;
    return { acik, aktif, baslamamis };
  });

  // YG-1430, YG-404: firma tedariki parça lot ve belgeyle girilir; kabulü firma veremez (YG-386).
  s.post('/firma-portal/is-emri/:id/parca', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsi((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { urun?: string; parcaNo?: string; miktar?: number; birim?: string; lot?: string; belge?: string };
    if (!e) return yok(y);
    if (e.statu !== 'Aktif') return y.code(409).send({ hata: 'Parça girişi aktif iş emrine yapılır.' });
    if (!g.urun?.trim() || !g.parcaNo?.trim() || !(Number(g.miktar) > 0) || !g.birim?.trim()) return y.code(400).send({ hata: 'Ürün, parça no, miktar ve birimi girmenizi rica ederiz.' });
    if (!g.lot?.trim()) return y.code(400).send({ hata: 'Kaynağı izlenebilmesi için lot numarasını girmenizi rica ederiz.' });
    if (!(await isBelgesi(g.belge, e.kimlik))) return y.code(400).send({ hata: 'İrsaliye veya sertifikayı yüklemenizi rica ederiz.' });
    const r = (await b.db.query(`INSERT INTO firma_parca_girisi (is_emri_ref, kurulus_ref, urun_tanimi, parca_no, miktar, birim, lot_no, belge_ref, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kimlik`, [e.kimlik, e.kurulus_ref, g.urun.trim(), g.parcaNo.trim(), g.miktar, g.birim.trim(), g.lot.trim(), g.belge, o.kullanici])).rows[0];
    const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref r, dosya_no FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
    if (ds.r) await kartAc(b.db, { tur: 'Parça Girişi Kontrolü', kategori: 'gorev', baslik: `${e.is_emri_no} · Parça Girişi`, ozet: `${g.urun.trim()} · ${g.parcaNo.trim()}`.slice(0, 200), sahipKullanici: ds.r, nesneTuru: 'Parça Girişi', nesneKimligi: r.kimlik });
    return { kimlik: r.kimlik, durum: 'Kontrol Bekliyor' };
  });
  s.get('/firma-portal/is-emri/:id/parca', oturumlu, async (i, y) => {
    const e = await firmaIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    return (await b.db.query(`SELECT kimlik, urun_tanimi, parca_no, miktar, birim, lot_no, kabul_karari FROM firma_parca_girisi WHERE is_emri_ref = $1 ORDER BY olusturma_zamani DESC`, [e.kimlik])).rows;
  });

  // YG-417: Teslim Talebi; kararı Dosya Sorumlusu verir. Firma engelin nedenini görmez, yalnız onay durumunu görür.
  s.post('/firma-portal/is-emri/:id/teslim-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsi((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    const d = (await b.db.query(`SELECT dosya_sorumlusu_ref r, dosya_no FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
    if (!d.r) return y.code(409).send({ hata: 'Dosya Sorumlusu ataması bekleniyor.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Teslim Talebi' AND nesne_kimligi = $1 AND durum = 'Bekliyor' AND baslik LIKE '%Firmadan%' LIMIT 1`, [e.dosya_ref])).rowCount) return y.code(409).send({ hata: 'Teslim talebiniz iletilmiştir.' });
    await kartAc(b.db, { tur: 'Teslim Talebi', kategori: 'islem', baslik: `${d.dosya_no} · Firmadan Teslim Talebi`, sahipKullanici: d.r, nesneTuru: 'Dosya', nesneKimligi: e.dosya_ref });
    return { durum: 'İletildi' };
  });
  s.get('/firma-portal/is-emri/:id/teslim-durumu', oturumlu, async (i, y) => {
    const e = await firmaIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    const t = (await b.db.query(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Teslim Edildi' LIMIT 1`, [e.dosya_ref])).rowCount;
    return { teslimOnayi: Boolean(t) };
  });

  // LGM tarafı: günlükleri, parçaları, sapma ve denetim kayıtlarını görür.
  s.get('/is-emri/:id/saha-kayitlari', oturumlu, async (i, y) => {
    const e = await lgmIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    const q = async (sql: string) => (await b.db.query(sql, [e.kimlik])).rows;
    // YK-1: düğme ve formlar kayıt uçlarının rol denetimleriyle gösterilir; sapmayı kaydeden kendi sapmasını kapatamaz (kişi kimliği gönderilmez).
    const k = i.oturum!.kullanici; const ds = (await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND $2 IN (dosya_sorumlusu_ref, yedek_sorumlu_ref)`, [e.dosya_ref, k])).rowCount === 1;
    const sapmaKapatir = await rolVar(k, [...SAHA_ROLLERI, 'Dosya Sorumlusu']);
    return {
      yetki: { parcaKarar: await rolVar(k, PARCA_ROLLERI), yenidenBaslat: await rolVar(k, ['Teknik Müdür']), toplanti: ds, sapma: await rolVar(k, SAHA_ROLLERI), teshis: await rolVar(k, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür']), denetim: await rolVar(k, DENETIM_ROLLERI) },
      zarfAcik: Boolean((await b.db.query(ZARF_ACIK_SQL, [e.kimlik])).rowCount), // TST2-22: yeniden başlatma ek teklif ve ek iş emrini bekler
      teshisiBelirsiz: e.teshisi_belirsiz, statu: e.statu, toplanti: (await b.db.query(`SELECT tarih::text, kisa_form, katilimcilar FROM baslangic_toplantisi WHERE is_emri_ref = $1`, [e.kimlik])).rows[0] ?? null,
      gunlukler: await q(`SELECT kimlik, tarih::text, faaliyet, engel, sonraki_plan, sorumlu, durum, saha_duzeni FROM firma_gunluk_kaydi WHERE is_emri_ref = $1 ORDER BY tarih DESC LIMIT 30`),
      // YG-053: Saha Koordinatörü yoksa saha düzeninden Firma Yetkilisi sorumlu, Dosya Sorumlusu gözetimde.
      sahaDuzeniSorumlusu: (await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL LIMIT 1`, [e.dosya_ref])).rowCount ? 'Saha Koordinatörü' : 'Firma Yetkilisi (Gözetim: Dosya Sorumlusu)',
      parcalar: await q(`SELECT kimlik, urun_tanimi, parca_no, miktar, birim, lot_no, belge_ref, kabul_karari FROM firma_parca_girisi WHERE is_emri_ref = $1 ORDER BY olusturma_zamani DESC`),
      sapmalar: (await q(`SELECT kimlik, tur, aciklama, karar, durum, hedef_tarih::text, firma_kaynakli, isg_ihlali, onaysiz_ek_is, olusturma_zamani, giren_ref FROM sapma_kaydi WHERE is_emri_ref = $1 ORDER BY olusturma_zamani DESC`)).map(({ giren_ref, ...x }) => ({ ...x, kapatir: sapmaKapatir && giren_ref !== k })),
      bulgular: await q(`SELECT kimlik, sinif, aciklama, hedef_tarih::text FROM firma_denetim_bulgusu WHERE is_emri_ref = $1 ORDER BY olusturma_zamani DESC`),
      testler: (await b.db.query(`SELECT kimlik, test_no, test_grubu, sonuc FROM test_kaydi WHERE dosya_ref = $1 ORDER BY test_no`, [e.dosya_ref])).rows, // YG-394
      dosyaBulgulari: (await b.db.query(`SELECT kimlik, bulgu_no, aciklama FROM bulgu WHERE dosya_ref = $1 ORDER BY bulgu_no`, [e.dosya_ref])).rows, // YG-407
    };
  });

  s.post('/parca-girisi/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { karar } = (i.body ?? {}) as { karar?: string };
    if (!UUID.test(id)) return yok(y);
    const p = (await b.db.query(`SELECT * FROM firma_parca_girisi WHERE kimlik = $1`, [id])).rows[0];
    if (!p || !(await lgmIsi(p.is_emri_ref, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, PARCA_ROLLERI))) return y.code(403).send({ hata: 'Parça kabulünü Teknik Uzman, Kalite Uzmanı veya Tedarik Uzmanı verir.' });
    if (!KABUL.includes(karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (p.kabul_karari) return y.code(409).send({ hata: 'Bu parça için karar verilmiştir.' });
    // DNT-56: karar yalnız kararsız kayda yazılır; eşzamanlı ikinci karar ilkinin üzerine yazılmaz.
    if (!(await b.db.query(`UPDATE firma_parca_girisi SET kabul_karari = $2, karar_veren_ref = $3, karar_zamani = now() WHERE kimlik = $1 AND kabul_karari IS NULL`, [id, karar, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Bu parça için karar verilmiştir.' });
    await kartlariKapat(b.db, { tur: 'Parça Girişi Kontrolü', nesne: id, durumDisi: ['Tamamlandı'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Parça Girişi Kararı', nesneTuru: 'İş Emri', nesneKimligi: p.is_emri_ref, yeni: { karar }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { karar };
  });

  // YG-379, YG-380: sapma türü ve kararı yetkili rolde; kayıt silinmez; düzeltme Dosya Sorumlusuna görev açar; karneye yansır.
  s.post('/is-emri/:id/sapma', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsi((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { tur?: string; aciklama?: string; karar?: string; firmaKaynakli?: boolean; isgIhlali?: boolean; onaysizEkIs?: boolean; hedef?: string; ekTest?: string; zarfGenisledi?: boolean; bulgu?: string };
    if (!e) return yok(y);
    if (!(await rolVar(o.kullanici, SAHA_ROLLERI))) return y.code(403).send({ hata: 'Sapmayı Saha Koordinatörü, Teknik Uzman veya Kalite Uzmanı kaydeder.' });
    { const se = await sonDurumEngeli(b.db, e); if (se) return y.code(409).send({ hata: se }); } // İZL-6
    if (!SAPMA_TUR.includes(g.tur ?? '') || !SAPMA_KARAR.includes(g.karar ?? '') || !g.aciklama?.trim()) return y.code(400).send({ hata: 'Tür, açıklama ve kararı girmenizi rica ederiz.' });
    if ((g.karar === 'Düzeltme' || g.karar === 'Sınırlı Devam') && !/^\d{4}-\d{2}-\d{2}$/.test(g.hedef ?? '')) return y.code(400).send({ hata: 'Düzeltme için hedef tarih girmenizi rica ederiz.' });
    // YG-407: onarım zarfı genişlediyse gizli hasar bulgusu seçilir ve iş Ek İş iş emrine bağlanır. F6-K2: paketli dosyada kart, ek kapsamın firmanın ek keşif paketiyle (Ek Teknik Rapor ve Ek Fiyat Teklifi kendiliğinden) geleceğini yazar.
    if (g.zarfGenisledi && (g.tur !== 'Kapsam' || !['Değişiklik Talebi', 'İşi Durdur'].includes(g.karar ?? ''))) return y.code(400).send({ hata: 'Zarf genişlemesi Kapsam sapmasında Değişiklik Talebi veya İşi Durdur kararıyla kaydedilir.' });
    if (g.zarfGenisledi && (!g.bulgu || !UUID.test(g.bulgu) || !(await b.db.query(`SELECT 1 FROM bulgu WHERE kimlik = $1 AND dosya_ref = $2`, [g.bulgu, e.dosya_ref])).rowCount)) return y.code(400).send({ hata: 'Zarf genişlemesinde gizli hasar bulgusunu seçiniz; dosyada bulgu yoksa önce Dosya sayfasındaki Bulgular bölümünden ekleyiniz.' }); // T3-123
    // YG-394: ek test gerektiren sapmada test sonucu girilmeden yalnız İşi Durdur kararı verilebilir.
    if (g.ekTest !== undefined) {
      const et = UUID.test(g.ekTest) ? (await b.db.query(`SELECT sonuc FROM test_kaydi WHERE kimlik = $1 AND dosya_ref = $2`, [g.ekTest, e.dosya_ref])).rows[0] : undefined;
      if (!et) return y.code(400).send({ hata: 'Ek test bu dosyanın test kayıtları arasından seçilmelidir.' });
      if (!et.sonuc && g.karar !== 'İşi Durdur') return y.code(409).send({ hata: 'Ek test sonucunu girdikten sonra sapma kararı verebilirsiniz; gerekirse işi durdurunuz.' });
    }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = (await c.query(`INSERT INTO sapma_kaydi (is_emri_ref, dosya_ref, tur, aciklama, karar, firma_kaynakli, isg_ihlali, onaysiz_ek_is, giren_ref, hedef_tarih, sorumlu_ref, ek_test_ref, zarf_genisledi, bulgu_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING kimlik`, [e.kimlik, e.dosya_ref, g.tur, g.aciklama.trim(), g.karar, g.firmaKaynakli !== false, Boolean(g.isgIhlali), Boolean(g.onaysizEkIs), o.kullanici, g.hedef || null, (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0].r, g.ekTest ?? null, Boolean(g.zarfGenisledi), g.zarfGenisledi ? g.bulgu : null])).rows[0];
      if (g.karar === 'İşi Durdur' && ['Aktif', 'Başlangıç Kontrolünde'].includes(e.statu)) { // T3-119: Başlangıç Kontrolündeki iş de durur; firma kabulden sonra başlayamaz
      await isEmriGuncelle(c, { kimlik: e.kimlik }, { statu: 'Durduruldu', durdurma_nedeni: g.aciklama.trim(), durdurma_onceki_statu: e.statu /* BKD-1 */, guncelleme_zamani: SIMDI }); await isDurduBildir(c, e, g.aciklama.trim(), g.tur === 'Güvenlik' || Boolean(g.isgIhlali), await rolVar(o.kullanici, ['Kalite Uzmanı'])); if (g.bulgu) await ekBulguBildir(c, e.dosya_ref, e.kimlik); }
      const ds = (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0].r;
      if (ds) await kartAc(c, { tur: 'Sapma Kaydı', kategori: 'gorev', baslik: `${e.is_emri_no} · ${g.tur} Sapması · ${g.karar}`, ozet: g.aciklama.trim().slice(0, 200), oncelik: g.karar === 'İşi Durdur' || g.isgIhlali ? 'Yüksek' : 'Normal', sahipKullanici: ds, sonZaman: g.hedef ? new Date(`${g.hedef}T18:00:00+03:00`) : undefined, nesneTuru: 'Sapma', nesneKimligi: r.kimlik });
      if (g.zarfGenisledi) { const oy = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0]?.kullanici_ref ?? ds; /* İSE-1: ek iş iş emrini Teknik Müdür çıkarır */ if (oy) await kartAc(c, { tur: 'Ek İş İş Emri Gerekli', kategori: 'gorev', baslik: `${e.is_emri_no} · Onarım Zarfı Genişledi`, ozet: (await (await import('./teklif_kesif.js')).paketliAkis(c, e.dosya_ref)) ? `${g.aciklama.trim().slice(0, 110)} · Ek kapsam için firmaya keşif iş emri veriniz. Ek teklif onaylanınca Ek İş iş emri kendiliğinden onaya gider.` : g.aciklama.trim().slice(0, 200), oncelik: 'Yüksek', sahipKullanici: oy, nesneTuru: 'Sapma', nesneKimligi: r.kimlik }); }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sapma Kaydı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { tur: g.tur, karar: g.karar }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await performansOlayIsle(c, e.kimlik, 'Sapma kaydı');
      await c.query('COMMIT');
      return { kimlik: r.kimlik };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });

  // YG-380: kapanış kanıtla olur; kayıt silinmez. Girenden başka bir yetkili kapatır.
  s.post('/sapma/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { belge } = (i.body ?? {}) as { belge?: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT * FROM sapma_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!r || !(await lgmIsi(r.is_emri_ref, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, [...SAHA_ROLLERI, 'Dosya Sorumlusu']))) return y.code(403).send({ hata: 'Sapmayı Saha Koordinatörü, Teknik Uzman, Kalite Uzmanı veya Dosya Sorumlusu kapatır.' });
    if (r.durum === 'Kapalı') return y.code(409).send({ hata: 'Bu sapma kapatılmıştır.' });
    if (r.giren_ref === o.kullanici) return y.code(403).send({ hata: 'Sapmayı kaydeden kişi dışında bir yetkilinin kapatmasını rica ederiz.' });
    if (!(await isBelgesi(belge, r.is_emri_ref))) return y.code(400).send({ hata: 'Kapanış kanıtını yüklemenizi rica ederiz.' });
    await b.db.query(`UPDATE sapma_kaydi SET durum = 'Kapalı', kapanis_kaniti_ref = $2, kapatan_ref = $3, kapanis_zamani = now() WHERE kimlik = $1`, [id, belge, o.kullanici]);
    await kartlariKapat(b.db, { tur: 'Sapma Kaydı', nesne: id, durumDisi: ['Tamamlandı'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sapma Kapatıldı', nesneTuru: 'İş Emri', nesneKimligi: r.is_emri_ref, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Kapalı' };
  });

  // YG-262, YG-1588: durdurulan iş emrini yalnız Teknik Müdür, güvenli koşul doğrulamasıyla yeniden başlatır; işi durduran açık uygunsuzluk varken başlatılmaz.
  s.post('/is-emri/:id/yeniden-baslat', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsi((i.params as { id: string }).id, o.kullanici); const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!e) return yok(y);
    if (!(await rolVar(o.kullanici, ['Teknik Müdür']))) return y.code(403).send({ hata: 'Yeniden başlatma izni Teknik Müdürdedir.' });
    if (e.statu !== 'Durduruldu') return y.code(409).send({ hata: 'İş emri durdurulmuş değildir.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Güvenli koşul doğrulamasını yazmanızı rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM uygunsuzluk WHERE is_emri_ref = $1 AND is_durduruldu AND statu NOT IN ('Kapalı', 'Geçersiz') LIMIT 1`, [e.kimlik])).rowCount) return y.code(409).send({ hata: 'İşi durduran uygunsuzluk açıktır; kapanması bekleniyor.' });
    // TST-05, T3-102: onarım zarfı genişleyen sapmada ek iş emri onaylanmadan iş yeniden başlatılmaz (ek teklif onayı tek başına yetmez; ek iş emri teklif onaylanınca kendiliğinden onaya gider).
    { const z = (await b.db.query(ZARF_ACIK_SQL, [e.kimlik])).rows[0] as { ek_teklif_onayli: boolean; ek_statu: string | null } | undefined;
      if (z) return y.code(409).send({ hata: `Onarım zarfı genişledi: ek iş emri onaylanmadan iş yeniden başlatılamaz. ${z.ek_statu ? `Ek iş emri ${z.ek_statu === 'İç Onayda' ? 'onay zincirinde' : 'taslakta'}; onaylanınca yeniden başlatabilirsiniz.` : z.ek_teklif_onayli ? 'Ek Fiyat Teklifi onaylandı ancak ek iş emri açılamadı; Bugün ekranındaki "Ek İş İş Emri Gerekli" görevinden nedeni görüp Ek İş iş emrini açınız.' : 'Ek kapsam için firmaya ek keşif iş emri veriniz; ek teklif onaylanınca ek iş emri kendiliğinden onaya gider.'}` }); }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // BKD-1 A (CEO 31.12.2026, T3-119 devamı): Başlangıç Kontrolünde durdurulan iş yeniden başlatılınca Aktif'e geçmez, Başlangıç Kontrolüne döner (0701).
      const hedef = await durdurmayiKaldir(c, e.kimlik, o.kullanici); const basladiMi = hedef === 'Aktif';
      if (!hedef) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'İş emri bu arada yeniden başlatıldı; sayfayı yenileyiniz.' }); } // T3-155 (f): koşullu güncelleme; çift basışta ikinci bildirim gitmez
      const kisiler = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
      const ekip = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Operasyon Müdürü')`, [e.dosya_ref])).rows.map((r) => r.kullanici_ref as string);
      await bildir(c, { olay: `is-emri-basladi:${e.kimlik}:${Date.now()}`, kullanicilar: [...new Set([...kisiler, ...ekip])], baslik: basladiMi ? `İş Yeniden Başlatıldı: ${e.is_emri_no}` : `Durdurma Kaldırıldı, Başlangıç Kontrolü Bekleniyor: ${e.is_emri_no}`, oncelik: 'Yüksek', eposta: true, acil: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İş Emri Yeniden Başlatıldı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { statu: hedef }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await (await import('./ihbar.js')).doganGorevEsitle(c, e.dosya_ref); // TST2-02: "Durdurulan İş İçin Firmaya Talimat Ver" görevi iş yeniden başlayınca kapanır
      await c.query('COMMIT');
      return { statu: hedef };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });

  // YG-329, YG-425: TPL-07 kaydını Dosya Sorumlusu girer; firma görür. K4-K2: toplantı yalnız gerekli olması durumunda yapılır; kayıt isteğe bağlıdır, hiçbir şeyi beklemez.
  s.post('/is-emri/:id/baslangic-toplantisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsi((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { tarih?: string; kisaForm?: boolean; katilimcilar?: string; konusulanlar?: string };
    if (!e) return yok(y);
    const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
    if (d.dosya_sorumlusu_ref !== o.kullanici && d.yedek_sorumlu_ref !== o.kullanici) return y.code(403).send({ hata: 'Başlangıç toplantısını Dosya Sorumlusu kaydeder.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !g.katilimcilar?.trim() || !g.konusulanlar?.trim()) return y.code(400).send({ hata: 'Tarih, katılımcılar ve konuşulanları girmenizi rica ederiz.' });
    const r = await b.db.query(`INSERT INTO baslangic_toplantisi (is_emri_ref, tarih, kisa_form, katilimcilar, konusulanlar, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (is_emri_ref) DO NOTHING RETURNING kimlik`, [e.kimlik, g.tarih, Boolean(g.kisaForm), g.katilimcilar.trim(), g.konusulanlar.trim(), o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu iş emrinin başlangıç toplantısı kayıtlıdır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Başlangıç Toplantısı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.rows[0].kimlik };
  });
  s.get('/firma-portal/is-emri/:id/baslangic-toplantisi', oturumlu, async (i, y) => {
    const e = await firmaIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    return (await b.db.query(`SELECT tarih::text, kisa_form, katilimcilar, konusulanlar FROM baslangic_toplantisi WHERE is_emri_ref = $1`, [e.kimlik])).rows[0] ?? null;
  });

  // YG-380: tekrar eden sapmalar firma ve tür bazında izlenir.
  s.get('/firma/:id/sapma-ozeti', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await rolVar(i.oturum!.kullanici, DENETIM_ROLLERI))) return yok(y);
    return (await b.db.query(`SELECT s.tur, count(*)::int adet, count(*) FILTER (WHERE s.durum = 'Açık')::int acik FROM sapma_kaydi s JOIN is_emri e ON e.kimlik = s.is_emri_ref WHERE e.kurulus_ref = $1 AND s.firma_kaynakli AND s.olusturma_zamani > now() - interval '12 months' GROUP BY s.tur ORDER BY adet DESC`, [id])).rows;
  });

  // YG-786: denetim bulgusu sınıf, kanıt ve hedef tarihle; firma karnesine işlenir.
  s.post('/is-emri/:id/denetim-bulgusu', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsi((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { sinif?: string; aciklama?: string; belge?: string; hedef?: string };
    if (!e) return yok(y);
    if (!(await rolVar(o.kullanici, DENETIM_ROLLERI))) return y.code(403).send({ hata: 'Denetim bulgusunu Kalite Uzmanı veya Paydaş Yönetimi Uzmanı kaydeder.' });
    if (!['Majör', 'Minör'].includes(g.sinif ?? '') || !g.aciklama?.trim()) return y.code(400).send({ hata: 'Sınıf ve açıklamayı girmenizi rica ederiz.' });
    if (!(await isBelgesi(g.belge, e.kimlik))) return y.code(400).send({ hata: 'Kanıt belgesini yüklemenizi rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = (await c.query(`INSERT INTO firma_denetim_bulgusu (is_emri_ref, kurulus_ref, sinif, aciklama, kanit_belge_ref, hedef_tarih, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [e.kimlik, e.kurulus_ref, g.sinif, g.aciklama.trim(), g.belge, g.hedef || null, o.kullanici])).rows[0];
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Denetim Bulgusu', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { sinif: g.sinif }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await performansOlayIsle(c, e.kimlik, 'Denetim bulgusu');
      await c.query('COMMIT');
      return { kimlik: r.kimlik };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });

  // Ek I §7.5: gizli hasar ve arıza tespiti gibi işlerde +%5 tolerans; işareti Teknik Uzman koyar.
  s.post('/is-emri/:id/teshisi-belirsiz', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsi((i.params as { id: string }).id, o.kullanici); const { deger } = (i.body ?? {}) as { deger?: boolean };
    if (!e) return yok(y);
    if (!(await rolVar(o.kullanici, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür']))) return y.code(403).send({ hata: 'İşareti Teknik Uzman veya Teknik Müdür koyar.' });
    { const se = await sonDurumEngeli(b.db, e); if (se) return y.code(409).send({ hata: se }); } // İZL-6
    await isEmriGuncelle(b.db, { kimlik: e.kimlik }, { teshisi_belirsiz: Boolean(deger), guncelleme_zamani: SIMDI });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teşhisi Belirsiz İşareti', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { deger: Boolean(deger) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    await performansOlayIsle(b.db, e.kimlik, 'Teşhisi belirsiz işareti');
    return { teshisiBelirsiz: Boolean(deger) };
  });
}
