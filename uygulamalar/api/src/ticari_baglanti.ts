import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { izYaz } from './denetim.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { tutar } from './metin.js';
import { jsonSablonDoldur, saglayiciyaGonder, type Getirici } from './sms.js';
import { webhookIsleyicisiEkle } from './webhook.js';
import { UUID } from './yat.js';
import { R2 } from './para.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const TICARI = 'Muhasebe ve Finans Uzmanı';
const GELEN_KART = 'Muhasebeden Fatura Geldi';
const ODEME_KART = 'Ödeme Bağlantısı Tahsilatı';
let getirici: Getirici = fetch as unknown as Getirici;
/** Test için sağlayıcı isteği değiştirilebilir. */
export function getiriciAyarla(g: Getirici | null): void { getirici = g ?? (fetch as unknown as Getirici); }
const hata = (m: string, kod = 409) => Object.assign(new Error(m), { statusCode: kod });
const httpsMi = (a: string) => /^https:\/\//.test(a) || process.env.YATONET_ORTAM !== 'uretim';

/**
 * YG-1318, YG-884: proforma muhasebe programına aktarılır (MUHASEBE_AKTARIM_ADRESI, isteğe bağlı MUHASEBE_ANAHTARI Authorization başlığı ve
 * MUHASEBE_PROFORMA_SABLONU). Bağlantı tanımlı değilse kayıt "Bağlantı Tanımsız" olur ve proforma PDF'i muhasebeye eskisi gibi iletilir; aktarım hatası işlemi durdurmaz.
 */
export const PROFORMA_VARSAYILAN = '{"proformaNo":"{{proformaNo}}","dosyaNo":"{{dosyaNo}}","muhatap":"{{muhatap}}","unvan":"{{unvan}}","vergiNo":"{{vergiNo}}","kdvHaricEur":"{{kdvHaric}}","kdvEur":"{{kdv}}","toplamEur":"{{toplam}}","kdvDurumu":"{{kdvDurumu}}","kdvOrani":"{{kdvOrani}}","tevkifatOrani":"{{tevkifatOrani}}","tevkifatEur":"{{tevkifat}}"}';
export async function proformaGovdesi(db: Db, fatura: string): Promise<Record<string, string>> {
  const f = (await db.query(`SELECT m.proforma_no, m.muhatap, m.kdv_haric_eur, m.kdv_eur, m.toplam_eur, m.kdv_durumu, m.kdv_orani, m.tevkifat_orani, m.tevkifat_eur, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.kimlik dosya,
      (SELECT coalesce(t.kurulus_unvani, t.kisi_adi_soyadi) FROM dosya_tarafi t WHERE t.dosya_ref = d.kimlik AND t.aktif AND t.taraf_rolu = m.muhatap LIMIT 1) unvan,
      (SELECT k.vergi_no FROM dosya_tarafi t JOIN kurulus k ON k.kimlik = t.taraf_ref WHERE t.dosya_ref = d.kimlik AND t.aktif AND t.taraf_rolu = m.muhatap LIMIT 1) vergi_no
    FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kimlik = $1`, [fatura])).rows[0];
  const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  return { proformaNo: f.proforma_no, dosyaNo: f.dosya_no, muhatap: f.muhatap, unvan: s(f.unvan), vergiNo: s(f.vergi_no), kdvHaric: s(f.kdv_haric_eur), kdv: s(f.kdv_eur), toplam: s(f.toplam_eur), kdvDurumu: s(f.kdv_durumu), kdvOrani: s(f.kdv_orani), tevkifatOrani: s(f.tevkifat_orani), tevkifat: s(f.tevkifat_eur) };
}
async function muhasebeyeGonder(db: Db, tur: 'Proforma' | 'Bordro', nesne: string, govde: () => string, adresAnahtari: string, aktor: string | null): Promise<'Gönderildi' | 'Hata' | 'Bağlantı Tanımsız'> {
  const e = ortamOku(); const adres = e[adresAnahtari];
  let sonuc: 'Gönderildi' | 'Hata' | 'Bağlantı Tanımsız' = 'Bağlantı Tanımsız'; let h: string | null = null;
  if (adres) {
    try { if (!httpsMi(adres)) throw new Error(`${adresAnahtari} HTTPS olmalıdır.`); await saglayiciyaGonder(getirici, adres, e.MUHASEBE_ANAHTARI, govde(), 'Muhasebe'); sonuc = 'Gönderildi'; }
    catch (x) { sonuc = 'Hata'; h = String((x as Error).message ?? x).slice(0, 300); }
  }
  await db.query(`INSERT INTO muhasebe_aktarimi (tur, nesne, sonuc, hata, aktaran_ref) VALUES ($1,$2,$3,$4,$5)`, [tur, nesne, sonuc, h, aktor]);
  return sonuc;
}
export async function proformaAktar(db: Db, fatura: string, aktor: string | null): Promise<string> { // aktor null: SDL H17 kendiliğinden gönderim
  const g = await proformaGovdesi(db, fatura);
  return muhasebeyeGonder(db, 'Proforma', g.proformaNo!, () => jsonSablonDoldur(ortamOku().MUHASEBE_PROFORMA_SABLONU || PROFORMA_VARSAYILAN, g), 'MUHASEBE_AKTARIM_ADRESI', aktor);
}
/** YG-1492: aylık fazla çalışma ve harcırah bordro için muhasebe programına (MUHASEBE_BORDRO_ADRESI) JSON olarak aktarılır; bordro ve ödeme muhasebe hizmetindedir. */
export async function bordroAktar(db: Db, ay: string, satirlar: unknown[], aktor: string): Promise<string> {
  return muhasebeyeGonder(db, 'Bordro', ay, () => JSON.stringify({ ay, satirlar }), 'MUHASEBE_BORDRO_ADRESI', aktor);
}

/**
 * YG-1318, YG-1320, YG-1321, YG-884: muhasebe programı (webhook kaynağı "muhasebe") veya e-fatura/e-arşiv entegratörü ("efatura") düzenlenen faturayı
 * imzalı olay olarak gönderir (olay_turu "fatura"; veri: proformaNo, faturaNo, faturaTarihi YYYY-AA-GG, isteğe bağlı ettn ve pdf base64). PDF faturaya bağlı
 * belge olarak kaydedilir, bilgiler Muhasebe ve Finans Uzmanının onayına hazır bekler; fatura bilgisi yine /fatura/:id/bilgi ile (kur ve vade hesabıyla) işlenir (K-193).
 */
const PDF_AZAMI = 10 * 1024 * 1024;
async function gelenFatura(c: PoolClient, kaynak: 'Muhasebe Programı' | 'e-Fatura Entegratörü', veri: unknown): Promise<void> {
  const v = (veri ?? {}) as { proformaNo?: unknown; faturaNo?: unknown; faturaTarihi?: unknown; ettn?: unknown; pdf?: unknown };
  const no = typeof v.faturaNo === 'string' ? v.faturaNo.trim() : ''; const tarih = typeof v.faturaTarihi === 'string' ? v.faturaTarihi : '';
  if (typeof v.proformaNo !== 'string' || !no || no.length > 40 || !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error('proformaNo, faturaNo ve faturaTarihi (YYYY-AA-GG) zorunludur.');
  const ettn = typeof v.ettn === 'string' && /^[0-9a-fA-F-]{36}$/.test(v.ettn) ? v.ettn.toLowerCase() : null;
  const f = (await c.query(`SELECT m.kimlik, m.durum, m.hazirlayan_ref, m.proforma_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.proforma_no = $1`, [v.proformaNo.trim()])).rows[0];
  if (!f) throw new Error('Proforma bulunamadı.');
  if (f.durum !== 'Muhasebeye İletildi') throw new Error(`Proforma ${f.durum} durumundadır; fatura bilgisi beklenmiyor.`);
  let belge: string | null = null;
  if (typeof v.pdf === 'string' && v.pdf) {
    const b = Buffer.from(v.pdf, 'base64');
    if (b.length > PDF_AZAMI || b.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('Fatura PDF dosyası geçersiz veya 10 MB üzerindedir.');
    const { Depo } = await import('./depo.js'); const depo = new Depo(); const al = await depo.al(Readable.from(b), PDF_AZAMI + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
    belge = (await (await import('./belge_arayuz.js')).sistemBelgesiKaydet(c, { ad: `Fatura ${no}`, tur: 'Müşteri Faturası', bagTuru: 'Müşteri Faturası', bagKimligi: f.kimlik, olusturan: null, dosyaAdi: `fatura-${no.replace(/[^\w-]/g, '')}.pdf`, uzanti: 'pdf', boyut: al.boyut, ozet: al.ozet, anahtar })).belge;
  }
  await c.query(`DELETE FROM muhasebe_gelen_fatura WHERE fatura_ref = $1 AND islenme_zamani IS NULL`, [f.kimlik]); // düzeltilmiş gönderim öncekinin yerine geçer
  await c.query(`INSERT INTO muhasebe_gelen_fatura (fatura_ref, kaynak, fatura_no, fatura_tarihi, ettn, belge_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [f.kimlik, kaynak, no, tarih, ettn, belge]);
  await kartKapat(c, GELEN_KART, f.kimlik);
  await kartAc(c, { tur: GELEN_KART, kategori: 'gorev', baslik: `${f.dosya_no} · ${f.proforma_no} · Fatura Bilgisi Geldi`, ozet: `${kaynak}: fatura ${no}, ${tarih.split('-').reverse().join('.')}${belge ? ', PDF ekli' : ', PDF yok'}. Bilgiyi kontrol edip işleyiniz.`, sahipKullanici: f.hazirlayan_ref, nesneTuru: 'Fatura', nesneKimligi: f.kimlik });
}
/** Fatura bilgisi işlenince gelen kayıt kapanır. */
export async function gelenFaturaIslendi(db: Db, fatura: string): Promise<void> {
  await db.query(`UPDATE muhasebe_gelen_fatura SET islenme_zamani = now() WHERE fatura_ref = $1 AND islenme_zamani IS NULL`, [fatura]);
  await kartKapat(db, GELEN_KART, fatura);
}
export async function gelenFaturaBilgisi(db: Db, fatura: string) {
  return (await db.query(`SELECT kaynak, fatura_no "no", fatura_tarihi::text tarih, ettn, belge_ref pdf, gelis_zamani gelis FROM muhasebe_gelen_fatura WHERE fatura_ref = $1 AND islenme_zamani IS NULL`, [fatura])).rows[0] ?? null;
}

/**
 * YG-903, YG-1323, K-225: ödeme bağlantısı (sanal POS, 3D Secure zorunlu, yabancı kart kabul). Ödeme kuruluşu seçilip pos_odeme_baglantisi_acik = 1 yapılana ve
 * ODEME_BAGLANTI_ADRESI tanımlanana kadar kapalıdır (yalnız havale). Sağlayıcıya ODEME_BAGLANTI_SABLONU ({{tutar}}, {{paraBirimi}}, {{referans}}, {{alici}},
 * {{eposta}}, {{telefon}}, {{dil}}, {{donusAdresi}}) gider; yanıttaki bağlantı ODEME_BAGLANTI_URL_ALANI (varsayılan "url") alanından okunur. Kart verisi YATONET 360'a gelmez.
 * Ödeme sonucu imzalı webhook'la ("odeme", olay_turu "odeme-sonucu"; veri: referans, durum Başarılı/Başarısız, tutar, komisyon, islemNo, ucDGuvenli) gelir.
 */
export const ODEME_VARSAYILAN = '{"tutar":"{{tutar}}","paraBirimi":"{{paraBirimi}}","siparisNo":"{{referans}}","musteri":"{{alici}}","eposta":"{{eposta}}","telefon":"{{telefon}}","dil":"{{dil}}","donusAdresi":"{{donusAdresi}}","guvenlik":"3D"}';
export async function odemeBaglantisiAcikMi(db: Db): Promise<boolean> {
  return Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'pos_odeme_baglantisi_acik'`)).rows[0]?.deger ?? 0) === 1 && Boolean(ortamOku().ODEME_BAGLANTI_ADRESI);
}
async function odemeSonucu(c: PoolClient, veri: unknown): Promise<void> {
  const v = (veri ?? {}) as { referans?: unknown; durum?: unknown; tutar?: unknown; komisyon?: unknown; islemNo?: unknown; ucDGuvenli?: unknown };
  if (typeof v.referans !== 'string' || !UUID.test(v.referans) || (v.durum !== 'Başarılı' && v.durum !== 'Başarısız')) throw new Error('referans ve durum (Başarılı/Başarısız) zorunludur.');
  const ob = (await c.query(`SELECT o.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM odeme_baglantisi o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.kimlik = $1 FOR UPDATE OF o`, [v.referans])).rows[0];
  if (!ob) throw new Error('Ödeme bağlantısı bulunamadı.');
  if (ob.durum !== 'Oluşturuldu') throw new Error(`Ödeme bağlantısı ${ob.durum} durumundadır.`);
  if (v.durum === 'Başarısız') { await c.query(`UPDATE odeme_baglantisi SET durum = 'Başarısız', sonuc_zamani = now() WHERE kimlik = $1`, [ob.kimlik]); return; }
  if (v.ucDGuvenli !== true) throw new Error('3D Secure doğrulaması olmayan ödeme kabul edilmez.');
  const t = R2(Number(v.tutar)); const k = v.komisyon === undefined || v.komisyon === null ? null : R2(Number(v.komisyon));
  if (!(t > 0) || t > Number(ob.tutar_eur) || (k !== null && !(k >= 0))) throw new Error('Ödenen tutar veya komisyon geçersizdir.');
  await c.query(`UPDATE odeme_baglantisi SET durum = 'Ödendi', odenen_eur = $2, komisyon_eur = $3, islem_no = $4, sonuc_zamani = now() WHERE kimlik = $1`, [ob.kimlik, t, k, typeof v.islemNo === 'string' ? v.islemNo.slice(0, 100) : null]);
  await kartAc(c, { tur: ODEME_KART, kategori: 'gorev', baslik: `${ob.dosya_no} · Ödeme Bağlantısıyla Ödeme Alındı`, ozet: `${tutar(t)} EUR${k !== null ? ` (kart komisyonu ${tutar(k)} EUR, müşteriye yansıtılmaz)` : ''}. Tahsilatı ödeme bağlantısını seçerek kaydediniz.`, sahipKullanici: ob.olusturan_ref, nesneTuru: 'Ödeme Bağlantısı', nesneKimligi: ob.kimlik });
}
/** /tahsilat ödeme bağlantısını seçerse: bağlantı ödenmiş ve aynı fatura/ödeme talebine ait olmalıdır; tutar ve komisyon bağlantıdan gelir. */
export async function odemeBaglantisiTahsilati(db: Db, kimlik: string, nesne: string): Promise<{ tutar: number; komisyon: number | null; islemNo: string | null }> {
  if (!UUID.test(kimlik)) throw hata('Ödeme bağlantısı bulunamadı.', 404);
  const ob = (await db.query(`SELECT durum, odenen_eur, komisyon_eur, islem_no FROM odeme_baglantisi WHERE kimlik = $1 AND (fatura_ref::text = $2 OR odeme_talebi_ref::text = $2)`, [kimlik, nesne])).rows[0];
  if (!ob) throw hata('Ödeme bağlantısı bu kayda ait değildir.', 404);
  if (ob.durum !== 'Ödendi') throw hata(ob.durum === 'Tahsilata İşlendi' ? 'Bu ödeme tahsilata işlenmiştir.' : 'Ödeme bağlantısıyla ödeme alınmamıştır.');
  return { tutar: Number(ob.odenen_eur), komisyon: ob.komisyon_eur === null ? null : Number(ob.komisyon_eur), islemNo: ob.islem_no };
}
export async function odemeBaglantisiIslendi(db: Db, kimlik: string, tahsilatNesnesi: string): Promise<void> {
  await db.query(`UPDATE tahsilat SET kanal = 'Ödeme Bağlantısı', odeme_baglantisi_ref = o.kimlik, kart_komisyonu_eur = o.komisyon_eur FROM odeme_baglantisi o WHERE o.kimlik = $1 AND tahsilat.kimlik = (SELECT kimlik FROM tahsilat WHERE fatura_ref::text = $2 OR odeme_talebi_ref::text = $2 ORDER BY olusturma_zamani DESC LIMIT 1)`, [kimlik, tahsilatNesnesi]);
  await db.query(`UPDATE odeme_baglantisi SET durum = 'Tahsilata İşlendi' WHERE kimlik = $1`, [kimlik]);
  await kartKapat(db, ODEME_KART, kimlik);
}

/**
 * YG-766: kur farkı faturası. Muhasebe hizmeti düzenler; muhasebe programından imzalı bildirimle ("muhasebe", olay_turu "kur-farki-faturasi"; veri: faturaNo
 * (asıl fatura), kurFarkiFaturaNo, faturaTarihi, tutarTl, isteğe bağlı tutarEur ve pdf base64) gelir veya Muhasebe ve Finans Uzmanı girer. RP-TIC-001'de satırına yazılır.
 */
/** KFF-1 (K-132, E-070, TM-1): kur farkı faturası hiçbir müşteriye kesilmez; fatura TL tutarı nihaidir. YG-766 akışı kapalıdır (kod arşivde korunur). */
export const KUR_FARKI_FATURASI_KAPALI = true;
export const KUR_FARKI_KAPALI_METNI = 'Kur farkı faturası düzenlenmez; fatura TL tutarı nihaidir.';
export async function kurFarkiKaydet(c: Db, g: { fatura: string; no: string; tarih: string; tutarTl: number; tutarEur: number | null; belge: string | null; kaynak: 'Muhasebe Programı' | 'Elle'; giren: string | null }): Promise<string> {
  if (KUR_FARKI_FATURASI_KAPALI) throw hata(KUR_FARKI_KAPALI_METNI, 410);
  if (!g.no.trim() || g.no.length > 40 || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih) || !Number.isFinite(g.tutarTl) || g.tutarTl === 0 || (g.tutarEur !== null && !Number.isFinite(g.tutarEur))) throw hata('Kur farkı faturası no, tarih ve TL tutarı zorunludur.', 400);
  if ((await c.query(`SELECT 1 FROM kur_farki_faturasi WHERE fatura_no = $1`, [g.no.trim()])).rowCount) throw hata('Bu kur farkı faturası kayıtlıdır.');
  return (await c.query(`INSERT INTO kur_farki_faturasi (fatura_ref, fatura_no, fatura_tarihi, tutar_tl, tutar_eur, belge_ref, kaynak, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [g.fatura, g.no.trim(), g.tarih, R2(g.tutarTl), g.tutarEur === null ? null : R2(g.tutarEur), g.belge, g.kaynak, g.giren])).rows[0].kimlik as string;
}
webhookIsleyicisiEkle('muhasebe', 'kur-farki-faturasi', async (c, o) => {
  if (KUR_FARKI_FATURASI_KAPALI) throw new Error(KUR_FARKI_KAPALI_METNI); // KFF-1
  const v = (o.veri ?? {}) as { faturaNo?: unknown; kurFarkiFaturaNo?: unknown; faturaTarihi?: unknown; tutarTl?: unknown; tutarEur?: unknown; pdf?: unknown };
  const f = typeof v.faturaNo === 'string' ? (await c.query(`SELECT kimlik FROM musteri_faturasi WHERE fatura_no = $1`, [v.faturaNo.trim()])).rows[0] : undefined;
  if (!f) throw new Error('Asıl fatura bulunamadı.');
  let belge: string | null = null;
  if (typeof v.pdf === 'string' && v.pdf) {
    const b = Buffer.from(v.pdf, 'base64'); if (b.length > PDF_AZAMI || b.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('Kur farkı faturası PDF dosyası geçersiz.');
    const { Depo } = await import('./depo.js'); const depo = new Depo(); const al = await depo.al(Readable.from(b), PDF_AZAMI + 1);
    belge = (await (await import('./belge_arayuz.js')).sistemBelgesiKaydet(c, { ad: `Kur Farkı Faturası ${String(v.kurFarkiFaturaNo)}`.slice(0, 200), tur: 'Müşteri Faturası', bagTuru: 'Müşteri Faturası', bagKimligi: f.kimlik, olusturan: null, dosyaAdi: 'kur-farki.pdf', uzanti: 'pdf', boyut: al.boyut, ozet: al.ozet, anahtar: depo.yerlestir(al.yol, al.ozet) })).belge;
  }
  await kurFarkiKaydet(c, { fatura: f.kimlik, no: String(v.kurFarkiFaturaNo ?? ''), tarih: String(v.faturaTarihi ?? ''), tutarTl: Number(v.tutarTl), tutarEur: v.tutarEur === undefined || v.tutarEur === null ? null : Number(v.tutarEur), belge, kaynak: 'Muhasebe Programı', giren: null });
});
webhookIsleyicisiEkle('muhasebe', 'fatura', (c, o) => gelenFatura(c, 'Muhasebe Programı', o.veri));
webhookIsleyicisiEkle('efatura', 'fatura', (c, o) => gelenFatura(c, 'e-Fatura Entegratörü', o.veri));
webhookIsleyicisiEkle('odeme', 'odeme-sonucu', (c, o) => odemeSonucu(c, o.veri));

export function ticariBaglantiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ticariMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [k, TICARI])).rowCount);

  s.get('/odeme-baglantisi/durum', oturumlu, async (i, y) => (await ticariMi(i.oturum!.kullanici) ? { acik: await odemeBaglantisiAcikMi(b.db) } : yok(y)));
  s.get('/odeme-baglantisi', oturumlu, async (i, y) => {
    if (!(await ticariMi(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT o.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, coalesce(f.proforma_no, t.tur) nesne_no, o.fatura_ref, o.odeme_talebi_ref, o.tutar_eur, o.alici, o.baglanti, o.durum, o.odenen_eur, o.komisyon_eur, o.islem_no, o.olusturma_zamani
      FROM odeme_baglantisi o JOIN dosya d ON d.kimlik = o.dosya_ref LEFT JOIN musteri_faturasi f ON f.kimlik = o.fatura_ref LEFT JOIN odeme_talebi t ON t.kimlik = o.odeme_talebi_ref ORDER BY o.olusturma_zamani DESC LIMIT 100`)).rows;
  });
  s.post('/odeme-baglantisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { fatura?: string; odemeTalebi?: string };
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Ödeme bağlantısını Muhasebe ve Finans Uzmanı oluşturur.' });
    if (!(await odemeBaglantisiAcikMi(b.db))) return y.code(409).send({ hata: 'Ödeme bağlantısı banka/ödeme kuruluşu seçimi tamamlanana kadar kapalıdır; havale (IBAN) bilgisini kullanınız.' });
    const id = g.fatura ?? g.odemeTalebi; if (!id || !UUID.test(id) || (g.fatura && g.odemeTalebi)) return y.code(400).send({ hata: 'Fatura veya ödeme talebini seçiniz.' });
    const k = g.fatura ? (await b.db.query(`SELECT f.dosya_ref, f.muhatap, (f.acik_eur)::float8 kalan, f.durum FROM musteri_faturasi f WHERE f.kimlik = $1`, [id])).rows[0]
      : (await b.db.query(`SELECT t.dosya_ref, t.muhatap, (t.tutar_eur - coalesce((SELECT sum(x.tutar_eur) FROM tahsilat x WHERE x.odeme_talebi_ref = t.kimlik), 0))::float8 kalan, t.durum FROM odeme_talebi t WHERE t.kimlik = $1`, [id])).rows[0];
    if (!k || !(await (await import('./dosya.js')).dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (g.fatura ? !['Faturalandı', 'Kısmi Tahsil'].includes(k.durum) : k.durum !== 'Gönderildi') return y.code(409).send({ hata: 'Ödeme bağlantısı açık fatura veya gönderilmiş ödeme talebi için oluşturulur.' });
    const kalan = R2(Number(k.kalan)); if (!(kalan > 0)) return y.code(409).send({ hata: 'Kalan bakiye yoktur.' });
    if (kalan > 20000) return y.code(409).send({ hata: '20.000,00 EUR karşılığı üzerindeki tahsilat havaleyle alınır.' });
    // YG-903: bağlantı yalnız sözleşmedeki müşteri (muhatap taraf) adına oluşturulur.
    const t = (await b.db.query(`SELECT coalesce(t.kurulus_unvani, t.kisi_adi_soyadi) ad, t.eposta, t.telefon, d.yazisma_dili FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.dosya_ref = $1 AND t.aktif AND t.taraf_rolu = $2 LIMIT 1`, [k.dosya_ref, k.muhatap])).rows[0];
    if (!t?.ad) return y.code(409).send({ hata: 'Sözleşmedeki müşteri (muhatap) kaydı bulunamadı.' });
    if (k.muhatap === 'Sigorta Şirketi') return y.code(409).send({ hata: 'Sigorta şirketi tahsilatı havaleyle alınır.' });
    const e = ortamOku(); const adres = e.ODEME_BAGLANTI_ADRESI!;
    if (!httpsMi(adres)) return y.code(409).send({ hata: 'Ödeme kuruluşunun bağlantı adresi güvenli değildir; Bilgi İşlem Uzmanına bildiriniz.' });
    const r = (await b.db.query(`INSERT INTO odeme_baglantisi (fatura_ref, odeme_talebi_ref, dosya_ref, tutar_eur, alici, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [g.fatura ?? null, g.odemeTalebi ?? null, k.dosya_ref, kalan, t.ad, o.kullanici])).rows[0].kimlik as string;
    let baglanti: string | undefined;
    try {
      const yanit = await saglayiciyaGonder(getirici, adres, e.ODEME_ANAHTARI, jsonSablonDoldur(e.ODEME_BAGLANTI_SABLONU || ODEME_VARSAYILAN, { tutar: kalan.toFixed(2), paraBirimi: 'EUR', referans: r, alici: t.ad, eposta: t.eposta ?? '', telefon: String(t.telefon ?? '').replace(/[^\d+]/g, ''), dil: t.yazisma_dili === 'İngilizce' ? 'en' : 'tr', donusAdresi: b.webAdresi }), 'Ödeme');
      baglanti = String((e.ODEME_BAGLANTI_URL_ALANI || 'url').split('.').reduce<unknown>((a, x) => (a as Record<string, unknown> | undefined)?.[x], JSON.parse(yanit)) ?? '');
      if (!/^https?:\/\//.test(baglanti)) throw new Error('Yanıtta ödeme bağlantısı yok.');
    } catch (x) {
      await b.db.query(`UPDATE odeme_baglantisi SET durum = 'Başarısız', sonuc_zamani = now() WHERE kimlik = $1`, [r]);
      i.log.warn({ hata: String((x as Error).message).slice(0, 300), iliski: i.id }, 'Ödeme bağlantısı oluşturulamadı'); return y.code(502).send({ hata: 'Ödeme kuruluşu bağlantıyı oluşturamadı; bir süre sonra yeniden deneyiniz. Sorun sürerse Bilgi İşlem Uzmanına bildiriniz.', iliski: i.id }); // EKS-5: sağlayıcının ham yanıtı günlükte
    }
    await b.db.query(`UPDATE odeme_baglantisi SET baglanti = $2 WHERE kimlik = $1`, [r, baglanti]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ödeme Bağlantısı Oluşturuldu', nesneTuru: 'Ödeme Bağlantısı', nesneKimligi: r, yeni: { tutar: kalan }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r, baglanti, tutar: kalan, alici: t.ad };
  });
  s.post('/fatura/:id/kur-farki-faturasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { no?: string; tarih?: string; tutarTl?: number; tutarEur?: number; pdf?: string };
    if (KUR_FARKI_FATURASI_KAPALI) return y.code(410).send({ hata: KUR_FARKI_KAPALI_METNI }); // KFF-1
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Kur farkı faturasını Muhasebe ve Finans Uzmanı girer.' });
    if (!UUID.test(id) || !(await b.db.query(`SELECT 1 FROM musteri_faturasi WHERE kimlik = $1 AND fatura_no IS NOT NULL`, [id])).rowCount) return yok(y);
    if (g.pdf && (!UUID.test(g.pdf) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Müşteri Faturası' AND bag_kimligi = $2`, [g.pdf, id])).rowCount)) return y.code(400).send({ hata: 'PDF dosyası bu faturaya bağlı olmalıdır.' });
    const k = await kurFarkiKaydet(b.db, { fatura: id, no: g.no ?? '', tarih: g.tarih ?? '', tutarTl: Number(g.tutarTl), tutarEur: g.tutarEur === undefined ? null : Number(g.tutarEur), belge: g.pdf ?? null, kaynak: 'Elle', giren: o.kullanici });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kur Farkı Faturası', nesneTuru: 'Fatura', nesneKimligi: id, yeni: { no: g.no }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: k };
  });
  s.get('/fatura/:id/kur-farki-faturalari', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id) || !(await ticariMi(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT fatura_no, fatura_tarihi::text tarih, tutar_tl, tutar_eur, kaynak, belge_ref FROM kur_farki_faturasi WHERE fatura_ref = $1 ORDER BY fatura_tarihi`, [id])).rows;
  });
  s.get('/muhasebe/aktarimlar', oturumlu, async (i, y) => {
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[])`, [i.oturum!.kullanici, [TICARI, 'Muhasebe ve Finans Uzmanı', 'İnsan Kaynakları Uzmanı']])).rowCount) return yok(y);
    return (await b.db.query(`SELECT tur, nesne, sonuc, hata, zaman FROM muhasebe_aktarimi ORDER BY zaman DESC LIMIT 100`)).rows;
  });
}
