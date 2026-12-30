import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeUret, dosyaBilgi } from './belge_uret.js';
import { disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, metinGetir, type Dil } from './metin.js';
import type { BelgeTanim, Bolum } from './pdf.js';
import { altNumara } from './sure.js';
import { UUID } from './yat.js';

type Db = Pool | PoolClient;
/** YG-644: Kurtarma, Çekme ve Dalgıçlık Hizmet Sağlayıcı Sözleşmesi Ek-2; tüm sözleşmelerde aynı 27 satır. */
export const SATIRLAR = ['Operasyon Dosya No / Ek-1 Sürümü', 'Yat / Bayrak / Sicil / Gövde No', 'Hizmet Sağlayıcı / Araç / Personel', 'Hizmet Türü', 'Talep / İşe Başlama / İşin Bitişi Tarih-Saati', 'Başlangıç Yeri / Bitiş Yeri / Son Koordinat', 'Operasyon Özeti / Fiilen Yapılan İş', 'Kurtarma: Tehlike / Müdahale / Sonuç / Korunan Çevre', 'Çekme: Rota / Süre / Bağlantı / Seyir / Durum', 'Dalış: Plan / Dalgıçlar / Derinlik / Süre / Kayıt No', 'Kaptan / Operasyon Sorumlusu / Dalış Amiri', 'Hava / Deniz / Görüş / Akıntı / Ölçümler', 'Sapma / Değişiklik / Talimat / Onay Kaydı', 'Durdurma / Gecikme / Yeniden Başlama Nedeni', 'Olay / Yaralanma / Hasar / Kirlilik / Resmî Bildirim', 'Yatın İlk Durumu ve Son Durumu', 'Önceden Mevcut Hasar / Operasyon Sırasında Tespit Edilen Hasar', 'Fotoğraf / Video / Seyir / VHF / Dalış Kaydı', 'Kullanılan Araç / Ekipman / Arıza / Test Kaydı', 'Tamamlanmayan İş / Açık Risk / Geçici Tedbir', 'Süre / Ölçüm / Bekleme Kaydı', 'Ek Masraflar / Makbuzlar', 'Teslim Yeri / Tarihi / Saati', 'Teslim Eden / Sıfatı / Yetki Belgesi', 'Teslim Alan / Sıfatı / Yetki Belgesi', 'Teslim Edilen Anahtar / Evrak / Eşya / Numune', 'Ekler / Fotoğraf Listesi / Rapor Sürümü'];
const KART = 'Kurtarma Sonuç Kontrolü';
/** DNT-Ö7 (CEO 22.12.2026): vefat işaretli dosyada üretilen ama gönderilmeyen yat sahibi nüshası için Dosya Sorumlusu görevi. */
export const GONDERIM_KARTI = 'Operasyon Sonuç Bilgilendirmesi Gönderimi';

/* YG-2086 KLN-2 (CEO 21.12.2026): yat sahibi nüshası "Operasyon Sonuç Bilgilendirmesi" (yat sahibi sözleşmesi Ek-2). Satırlar sağlayıcı nüshasıyla aynı sırada;
   satır 3 "Hizmet Koordinasyonu: LİMİT GLOBAL MARINE" (KLN2-S1), satır 22 yerine Dosya Sorumlusunun yazdığı "Ek Hizmet / Ek Süre Kaydı" (KLN2-S2).
   Satır 1 etiketinde ek kodu yazılmaz (EKS-5). Uygulanmaz yazılı hizmet satırları (8–10) gösterilmez. */
export const EK_HIZMET = 'Ek Hizmet / Ek Süre Kaydı';
const YS_TR = SATIRLAR.map((a, n) => (n === 0 ? 'Operasyon Dosya No / Kapsam Onayı Sürümü' : n === 2 ? 'Hizmet Koordinasyonu' : n === 21 ? EK_HIZMET : a));
/** KLN-2 (CEO 21.12.2026): İngilizce etiketler yat sahibi sözleşmesi İngilizce Ek-2 ile birebir; satır 1'de ek kodu yerine Kapsam Onayı (EKS-5). */
const YS_EN = ['Operation File No. / Scope Approval Version', 'Yacht / Flag / Registry / Hull No.', 'Service Coordination', 'Type of Service', 'Request / Commencement / Completion Date and Time', 'Start Location / End Location / Last Position', 'Operation Summary / Work Actually Performed', 'Salvage: Danger / Intervention / Result / Environment Protected', 'Towage: Route / Duration / Connection / Passage / Condition', 'Diving: Plan / Divers / Depth / Duration / Log No.', 'Master / Operation Manager / Diving Supervisor', 'Weather / Sea / Visibility / Current / Measurements', 'Deviation / Change / Instruction / Approval Record', 'Reason for Suspension / Delay / Resumption', 'Incident / Injury / Damage / Pollution / Official Notification', 'Initial and Final Condition of the Yacht', 'Pre-existing Damage / Damage Identified During the Operation', 'Photographs / Video / Navigation / VHF / Dive Log', 'Craft / Equipment Used / Failure / Test Record', 'Incomplete Work / Open Risk / Temporary Measure', 'Duration / Measurement / Waiting Record', 'Additional Service / Additional Time Record', 'Place / Date / Time of Delivery', 'Delivered by / Capacity / Instrument of Authority', 'Received by / Capacity / Instrument of Authority', 'Keys / Documents / Items / Samples Delivered', 'Attachments / Photograph List / Report Version'];
const YS_BOLUM: [string, string, number[]][] = [['Operasyon Bilgileri', 'Operation Details', [0, 1, 2, 3, 4, 5]], ['Yapılan İş', 'Work Performed', [6, 7, 8, 9]], ['Ekip ve Koşullar', 'Team and Conditions', [10, 11]], ['Değişiklik, Durdurma ve Olaylar', 'Changes, Suspensions and Incidents', [12, 13, 14]], ['Yatın Durumu', 'Condition of the Yacht', [15, 16]], ['Kayıtlar ve Ekipman', 'Records and Equipment', [17, 18]], ['Açık Konular ve Süreler', 'Open Items and Durations', [19, 20, 21]], ['Teslim Bilgileri', 'Delivery Details', [22, 23, 24, 25]], ['Ekler', 'Attachments', [26]]];
const KOORDINASYON = 'LİMİT GLOBAL MARINE';
const UYGULANMAZ = /^\s*(uygulanmaz|not applicable)\s*\.?\s*$/i;
/** KLN2-S2: rakamla birlikte para birimi adı veya simgesi tutar sayılır. */
const TUTAR = /(\d[\d.,]*\s*(tl|try|eur|euro|avro|usd|dolar|dollar|gbp|sterlin|lira|€|\$|₺|£))(?![\p{L}])|((€|\$|₺|£|\b(tl|try|eur|usd|gbp))\s*\d)/iu;
/** KLN2-S4: fiyat, tutar ve sigorta kapsamı ifadeleri (sağlayıcının serbest metni; teminat konusu yat sahibine yazılmaz). */
const TICARI = /(?<![\p{L}])(bedel|fiyat|ücret|maliyet|fatura|teminat|muafiyet|poliçe|sigorta kapsam|sigortaca karşılan)|(?<![\p{L}])(tutar|tutarı|tutarları|price|prices|cost|costs|invoice|invoiced|fee|fees|coverage|deductible|policy)(?![\p{L}])/iu;
const YARALANMA = /(?<![\p{L}])(yaral|injur)/iu;
/** "Yaralanma yok" gibi olumsuz kayıt yaralanma sayılmaz. */
const OLUMSUZ = /(?<![\p{L}])(yok|olmadı|olmamıştır|yaşanmadı|yaşanmamıştır|bulunmamaktadır|none|no)(?![\p{L}])/iu;
const parcala = (m: string) => m.split(/(?<=[.;\n])\s*/).map((x) => x.trim()).filter(Boolean);
/** KLN2-S6: sağlık bilgisi taşıyan bölüm yat sahibi nüshasına yazılmaz. */
const SAGLIK = /(yaral|injur|hastane|hospital|ambulans|ambulance|tedavi|treatment|tıbbi|medical|sağlık|health|kırık|fracture|bilinç|conscious|ilk yardım|first aid)/iu;
export const tutarVar = (s: string) => TUTAR.test(s);
/** KLN2-K3 (CEO 21.12.2026): yaralanmada resmî tutanak numarası zorunludur; boş, "Yok", "Yok." ve "-" gibi değerler numara sayılmaz. */
export const tutanakNoGecersiz = (s: string | null | undefined) => /^\s*(yok\.?|[-–—.]+)?\s*$/iu.test(s ?? '');
export const yaralanmaVar = (v: Record<string, string>) => parcala(v[SATIRLAR[14]!] ?? '').some((x) => YARALANMA.test(x) && !OLUMSUZ.test(x));

/** DNT-171: sağlayıcı unvanı ve hukuki ekleri çıkarılmış kısa adı (ör. "Deniz Kurtarma Ltd. Şti." → "Deniz Kurtarma"); 4 harften kısa ad aranmaz. */
const saglayiciAdlari = (unvan: string | null | undefined): string[] => {
  const t = (unvan ?? '').trim(); if (!t) return [];
  const kisa = t.replace(/[\s,]+(ltd|şti|a\.?ş|san|tic|ve|limited|inc|llc|co|gmbh|srl|s\.?a)(\.|\s|,|$).*$/iu, '').trim();
  return [...new Set([t, kisa])].filter((x) => x.length >= 4).map((x) => x.toLocaleLowerCase('tr-TR'));
};
/** KLN2-S4: önizleme uyarıları; Dosya Sorumlusu metni düzeltemez, gerekçeyle iade eder. DNT-171 (KLN2-S1): sağlayıcının adı serbest metinde de yat sahibi nüshasına yazılmaz. */
export function nushaUyarilari(v: Record<string, string>, saglayici?: string | null): string[] {
  const u: string[] = []; const adlar = saglayiciAdlari(saglayici);
  for (const [n, a] of SATIRLAR.entries()) {
    if (n === 21) continue; const m = v[a] ?? '';
    if (TUTAR.test(m)) u.push(`${a}: tutar veya para birimi`); else if (TICARI.test(m)) u.push(`${a}: fiyat, tutar veya sigorta kapsamı ifadesi`);
    if (n !== 2 && adlar.some((x) => m.toLocaleLowerCase('tr-TR').includes(x))) u.push(`${a}: hizmet sağlayıcının adı`); // satır 3 nüshada "Hizmet Koordinasyonu" olur
  }
  return u;
}

/** Yat sahibi nüshasının bölümleri (önizleme ve PDF aynı kaynaktan). */
export function yatSahibiBolumleri(v: Record<string, string>, ek: { ekHizmet: string | null; resmiBildirim: string | null }, dil: Dil): { baslik: string; satirlar: [string, string][] }[] {
  const en = dil === 'en'; const et = en ? YS_EN : YS_TR;
  const deger = (n: number): string | null => {
    if (n === 2) return KOORDINASYON;
    if (n === 21) return ek.ekHizmet ?? '';
    const m = v[SATIRLAR[n]!] ?? '';
    if (n >= 7 && n <= 9 && UYGULANMAZ.test(m)) return null;
    if (n === 14 && yaralanmaVar(v)) {
      const kalan = parcala(m).filter((x) => !SAGLIK.test(x));
      const rb = ek.resmiBildirim?.trim() || (en ? 'None' : 'Yok');
      return [...kalan, en ? `An injury occurred; health details are not included in this copy. Official notification: ${rb}.` : `Yaralanma olayı yaşanmıştır; sağlık bilgisi bu nüshada yer almaz. Resmî bildirim: ${rb}.`].join(' ');
    }
    return m;
  };
  return YS_BOLUM.map(([tr, e, l]) => ({ baslik: en ? e : tr, satirlar: l.map((n) => [et[n]!, deger(n)] as [string, string | null]).filter((x): x is [string, string] => x[1] !== null) })).filter((b) => b.satirlar.length);
}

const GIRIS = {
  tr: 'Bu bilgilendirme yalnız operasyon kaydını yat sahibine/yetkili kişiye YATONET 360 üzerinden iletir ve yat sahibine imzalatılmaz; yatın teslimi Yat Teslim Tutanağı (FR-OPS-010) ile yapılır. Bu bilgilendirme, açıkça ayrıca yazılmadıkça teknik kabul, kusur ikrarı, ödeme feragati, sulh veya ibra oluşturmaz.',
  en: 'To be completed upon completion of the Operation. Fields that are not relevant shall be marked “Not applicable”. This Notice only conveys the operation record to the yacht owner/authorised person via YATONET 360 and is not signed by the yacht owner; the Yacht is delivered under the Yacht Delivery Record (FR-OPS-010). Unless expressly and separately stated, this Notice does not constitute technical acceptance, admission of fault, waiver of payment, settlement or release.',
};
const saat = (z: Date | string) => `${gunAy(z)} ${new Date(z).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}`;

/** YG-2086 KLN-2: FR-OPS-013 yat sahibi nüshası; aynı KS numarası "Yat Sahibi Nüshası" ibaresiyle (KLN2-S5), kapanışta imza alınmaz. */
export async function yatSahibiNushasiTanim(db: Db, id: string) {
  const k = (await db.query(`SELECT o.dosya_ref, s.veriler, s.kontrol_zamani, s.belge_no, s.ek_hizmet_kaydi, s.yaralanma_bildirimi FROM kurtarma_operasyonu o JOIN kurtarma_sonuc s ON s.operasyon_ref = o.kimlik WHERE o.kimlik = $1 AND s.durum = 'Onaylandı'`, [id])).rows[0];
  if (!k?.belge_no) throw new Error('Onaylı sonuç tutanağı bulunamadı.');
  const b = await dosyaBilgi(db, k.dosya_ref, ''); const dil = b.dil; const en = dil === 'en';
  const bolumler: Bolum[] = yatSahibiBolumleri(k.veriler, { ekHizmet: k.ek_hizmet_kaydi, resmiBildirim: k.yaralanma_bildirimi }, dil).map((x) => ({ baslik: x.baslik, tur: 'tablo', sutunlar: [{ ad: en ? 'Field' : 'Alan' }, { ad: en ? 'Information / Record' : 'Bilgi / Kayıt' }], satirlar: x.satirlar }));
  const z = saat(k.kontrol_zamani);
  bolumler.push({ baslik: en ? 'Closing' : 'Kapanış', tur: 'tablo', sutunlar: [{ ad: KOORDINASYON }, { ad: en ? 'Yacht Owner / Authorised Person' : 'Yat Sahibi / Yetkili Kişi' }],
    satirlar: [[en ? `Coordination of the Service · File Manager · YATONET 360 approval · ${z}` : `Hizmetin Koordinasyonu · Dosya Sorumlusu · YATONET 360 onayı · ${z}`, en ? `Notification via YATONET 360 (no signature obtained) · ${z}` : `YATONET 360 üzerinden bilgilendirme (imza alınmaz) · ${z}`]] });
  const t: BelgeTanim = { ad: en ? 'Operation Outcome Notice' : 'Operasyon Sonuç Bilgilendirmesi', kod: 'FR-OPS-013', no: k.belge_no, dosyaNo: b.d.dosya_no, tarih: gunAy(k.kontrol_zamani), surum: 'Rev.1', dil, yat: b.d.yat_adi,
    bandEk: [{ et: en ? 'Copy' : 'Nüsha', deger: en ? "Yacht Owner's Copy" : 'Yat Sahibi Nüshası' }], matbuBas: [GIRIS[dil]], bolumler };
  return { dosyaAdi: `${k.belge_no}-YS.pdf`, sinif: 'Gizli', t };
}

const HIZMET_EN: Record<string, string> = { Kurtarma: 'salvage', 'Çekme / Refakat': 'towage / escort', Dalgıçlık: 'diving', 'Birden Fazla': 'combined' };
/** YG-2086 KLN-2: onayla aynı işlemde yat sahibi nüshası üretilir ve BLD-111 ile e-postayla (PDF ekli) gider; BLD-91 (YNT-2) düzeni.
 *  Kurumsal müşteride Ek-2 muhatabına gider; e-posta yoksa Dosya Sorumlusuna görev. Sigorta şirketine gitmez (KLN2-S3).
 *  DNT-Ö7 (CEO 22.12.2026): vefat işaretli dosyada nüsha üretilir ama gönderilmez; Dosya Sorumlusuna görev kartı açılır, mirasçı veya temsilci
 *  kaydedilince (vefat askısı kalkar, YG-1521) Dosya Sorumlusu "Gönder" ile iletir. */
async function yatSahibiNushasiGonder(c: PoolClient, op: string, dosya: string, hizmet: string, web: string): Promise<void> {
  const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, d.musteri_turu, d.dosya_sorumlusu_ref, y.yat_adi, t.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d) return;
  if (d.vefat_isareti) {
    await belgeUret(c, { tur: 'Operasyon Sonuç Bilgilendirmesi', nesne: op, dosya });
    if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: GONDERIM_KARTI, kategori: 'gorev', baslik: `${d.dosya_no} · Operasyon Sonuç Bilgilendirmesi Bekletiliyor`, ozet: 'Vefat işaretli dosya; bilgilendirme üretildi, gönderilmedi. Mirasçı veya temsilci kaydedilince Operasyon Sonuç Tutanağı bölümünden Gönder ile iletiniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Kurtarma', nesneKimligi: op });
    return;
  }
  const eposta = d.musteri_turu === 'Kurumsal Müşteri' ? await (await import('./memnuniyet.js')).kurumsalMuhatap(c, dosya) : (d.eposta as string | null);
  const dil = dilKod(d.yazisma_dili); const en = dil === 'en';
  const metin = await metinGetir(c, 'BLD-111', dil, { Yat: d.yat_adi, Yacht: d.yat_adi, 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'hizmet türü': hizmet, 'service type': HIZMET_EN[hizmet] ?? hizmet, bağlantı: web, link: web });
  await belgeUret(c, { tur: 'Operasyon Sonuç Bilgilendirmesi', nesne: op, dosya, gonder: eposta ? { olay: `bld111:${op}`, eposta, konu: en ? `${d.dosya_no} Operation Outcome Notice` : `${d.dosya_no} Operasyon Sonuç Bilgilendirmesi`, metin } : undefined });
  if (!eposta && d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Operasyon Sonuç Bilgilendirmesi İletimi', kategori: 'gorev', baslik: `${d.dosya_no} · Operasyon Sonuç Bilgilendirmesi`, ozet: 'Yat sahibinin e-postası kayıtlı değil; bilgilendirmeyi dosya belgelerinden alıp iletiniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

async function onDoldur(db: Db, id: string) {
  const k = (await db.query(`SELECT k.hizmet_turu, d.dosya_no, y.yat_adi, y.bayrak, u.ticari_unvan FROM kurtarma_operasyonu k JOIN dosya d ON d.kimlik = k.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref JOIN kurulus u ON u.kimlik = k.saglayici_ref WHERE k.kimlik = $1`, [id])).rows[0];
  const t = (await db.query(`SELECT metin, to_char(zaman AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') z FROM kurtarma_talimat WHERE operasyon_ref = $1 ORDER BY zaman`, [id])).rows;
  const ek1 = await (await import('./kurtarma_ek1.js')).ek1Surumu(db, id); // YG-645
  return { [SATIRLAR[0]!]: ek1 ? `${k.dosya_no} / Rev.${ek1}` : k.dosya_no, [SATIRLAR[1]!]: [k.yat_adi, k.bayrak].filter(Boolean).join(' / '), [SATIRLAR[2]!]: k.ticari_unvan, [SATIRLAR[3]!]: k.hizmet_turu, [SATIRLAR[12]!]: t.map((x) => `${x.z} ${x.metin}`).join('; ') } as Record<string, string>;
}

export function kurtarmaSonucYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const firmam = async (k: string, id: string) => (await b.db.query(`SELECT o.kimlik, o.dosya_ref, o.baslama_zamani, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM kurtarma_operasyonu o JOIN dosya d ON d.kimlik = o.dosya_ref JOIN kurulus_kullanici x ON x.kurulus_ref = o.saglayici_ref WHERE o.kimlik = $1 AND x.kullanici_ref = $2`, [id, k])).rows[0];

  s.get('/firma-portal/kurtarma/:id/sonuc', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await firmam(i.oturum!.kullanici, id))) return yok(y);
    const r = (await b.db.query(`SELECT veriler, durum, iade_gerekcesi FROM kurtarma_sonuc WHERE operasyon_ref = $1`, [id])).rows[0];
    return { satirlar: SATIRLAR, degerler: { ...(await onDoldur(b.db, id)), ...(r?.veriler ?? {}) }, durum: r?.durum ?? null, iade: r?.iade_gerekcesi ?? null };
  });

  // YG-275: Sahil Güvenlik veya liman talimatı hızlı kaydedilir, Sapma / Talimat satırına geçer.
  s.post('/firma-portal/kurtarma/:id/talimat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { metin?: string };
    if (!UUID.test(id) || !(await firmam(o.kullanici, id))) return yok(y);
    if (!g.metin?.trim()) return y.code(400).send({ hata: 'Talimat metni zorunludur.' });
    await b.db.query(`INSERT INTO kurtarma_talimat (operasyon_ref, metin, giren_ref) VALUES ($1,$2,$3)`, [id, g.metin.trim(), o.kullanici]);
    return { tamam: true };
  });

  s.post('/firma-portal/kurtarma/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { degerler?: Record<string, string> };
    if (!UUID.test(id)) return yok(y);
    const k = await firmam(o.kullanici, id); if (!k) return yok(y);
    if (!k.baslama_zamani) return y.code(409).send({ hata: 'Sonuç tutanağı, operasyon başladıktan sonra girilebilir.' });
    const eksik = SATIRLAR.filter((a) => !g.degerler?.[a]?.trim());
    if (eksik.length) return y.code(400).send({ hata: 'Tüm satırları doldurunuz; ilgili olmayan satıra "Yok" veya "Uygulanmaz" yazınız.', eksik });
    const veriler = Object.fromEntries(SATIRLAR.map((a) => [a, g.degerler![a]!.trim()]));
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await c.query(`INSERT INTO kurtarma_sonuc (operasyon_ref, veriler, giren_ref) VALUES ($1,$2,$3) ON CONFLICT (operasyon_ref) DO UPDATE SET veriler = $2, giren_ref = $3, durum = 'Kontrolde', iade_gerekcesi = NULL WHERE kurtarma_sonuc.durum = 'İade' RETURNING operasyon_ref`, [id, JSON.stringify(veriler), o.kullanici]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Sonuç tutanağı girilmiştir.' }); }
      await kartAc(c, { tur: KART, kategori: 'gorev', baslik: `${k.dosya_no} · Kurtarma Sonuç Kontrolü`, sahipKullanici: k.dosya_sorumlusu_ref, nesneTuru: 'Kurtarma', nesneKimligi: id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });

  s.get('/dosya/:id/kurtarma-sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    // YK-1: kontrol kararını dosyanın Dosya Sorumlusu verir (kayıt ucuyla aynı denetim).
    const l = (await b.db.query(`SELECT k.kimlik, k.hizmet_turu, s.veriler, s.durum, s.ek_hizmet_kaydi, s.yaralanma_bildirimi, d.dosya_sorumlusu_ref = $2 AS kontrol_eder, (SELECT u.ticari_unvan FROM kurulus u WHERE u.kimlik = k.saglayici_ref) AS saglayici FROM kurtarma_operasyonu k JOIN kurtarma_sonuc s ON s.operasyon_ref = k.kimlik JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.dosya_ref = $1 ORDER BY s.zaman DESC`, [id, o.kullanici])).rows;
    // YG-2086 KLN-2: yat sahibi nüshasının önizlemesi ve KLN2-S4 uyarıları.
    // DNT-Ö7: vefat nedeniyle bekletilen nüsha; temsilci kaydedilince (vefat askısı kalkınca) Dosya Sorumlusu gönderir.
    const vefat = (await b.db.query(`SELECT vefat_isareti, vefat_temsilci, vefat_temsilci_eposta FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    const bekleyen = new Set((await b.db.query(`SELECT nesne_kimligi FROM is_karti WHERE tur = $1 AND durum = 'Bekliyor' AND nesne_kimligi = ANY($2::text[])`, [GONDERIM_KARTI, l.map((x) => String(x.kimlik))])).rows.map((r) => r.nesne_kimligi as string));
    return l.map(({ ek_hizmet_kaydi: ek, yaralanma_bildirimi: rb, saglayici, ...x }) => ({ ...x, ysGonderimBekliyor: bekleyen.has(String(x.kimlik)), ysGonderilebilir: bekleyen.has(String(x.kimlik)) && !!x.kontrol_eder && !vefat?.vefat_isareti && !!vefat?.vefat_temsilci && !!vefat?.vefat_temsilci_eposta, yatSahibiNushasi: yatSahibiBolumleri(x.veriler, { ekHizmet: ek, resmiBildirim: rb }, 'tr'), uyarilar: nushaUyarilari(x.veriler, saglayici), yaralanma: yaralanmaVar(x.veriler) }));
  });
  s.post('/kurtarma/:id/sonuc-kontrol', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string; ekHizmet?: string; resmiBildirim?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT o.dosya_ref, o.hizmet_turu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, s.veriler, (SELECT u.ticari_unvan FROM kurulus u WHERE u.kimlik = o.saglayici_ref) AS saglayici FROM kurtarma_operasyonu o JOIN dosya d ON d.kimlik = o.dosya_ref LEFT JOIN kurtarma_sonuc s ON s.operasyon_ref = o.kimlik WHERE o.kimlik = $1`, [id])).rows[0];
    if (!k || k.dosya_sorumlusu_ref !== o.kullanici) return yok(y);
    if (!['Onayla', 'İade'].includes(g.karar ?? '') || (g.karar === 'İade' && !g.gerekce?.trim())) return y.code(400).send({ hata: 'Karar geçersizdir; iadede gerekçe zorunludur.' });
    // YG-2086 KLN-2: yat sahibi nüshası onayla birlikte üretilir; S2 Ek Hizmet / Ek Süre Kaydı zorunlu ve tutarsız, S4 uyarısı varsa onay yerine iade, S6 yaralanmada resmî bildirim.
    const ekHizmet = g.ekHizmet?.trim() ?? ''; const resmi = g.resmiBildirim?.trim() || null;
    if (g.karar === 'Onayla') {
      if (!ekHizmet) return y.code(400).send({ hata: `${EK_HIZMET} alanını doldurunuz; ek hizmet veya ek süre yoksa "Yok" yazınız.` });
      if (tutarVar(ekHizmet)) return y.code(400).send({ hata: `${EK_HIZMET} alanına tutar yazılamaz; yalnız hizmeti ve süreyi yazınız.` });
      const v = (k.veriler ?? {}) as Record<string, string>;
      if (nushaUyarilari(v, k.saglayici).length) return y.code(409).send({ hata: 'Tutanakta yat sahibi nüshasına yazılamayan fiyat, tutar, sigorta kapsamı ifadesi ya da hizmet sağlayıcının adı vardır; metni düzeltemezsiniz, tutanağı gerekçeyle hizmet sağlayıcıya iade ediniz.' });
      if (yaralanmaVar(v) && tutanakNoGecersiz(resmi)) return y.code(400).send({ hata: 'Tutanakta yaralanma kaydı vardır; resmî tutanak numarasını yazınız. Boş değer, "Yok" veya "-" kabul edilmez.' }); // KLN2-K3
    }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await c.query(`UPDATE kurtarma_sonuc SET durum = $2, iade_gerekcesi = $3, kontrol_eden_ref = $4, kontrol_zamani = now() WHERE operasyon_ref = $1 AND durum = 'Kontrolde' RETURNING operasyon_ref`, [id, g.karar === 'Onayla' ? 'Onaylandı' : 'İade', g.gerekce?.trim() || null, o.kullanici]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu tutanak kontrol aşamasında değildir.' }); }
      await kartKapat(c, KART, id);
      if (g.karar === 'Onayla') {
        // KLN2-S5: iki nüsha aynı KS numarasını taşır.
        await c.query(`UPDATE kurtarma_sonuc SET belge_no = coalesce(belge_no, $2), ek_hizmet_kaydi = $3, yaralanma_bildirimi = $4 WHERE operasyon_ref = $1`, [id, await altNumara(c, k.dosya_no, 'KS'), ekHizmet, resmi]);
        await belgeUret(c, { tur: 'Kurtarma Sonuç Tutanağı', nesne: id, dosya: k.dosya_ref });
        await yatSahibiNushasiGonder(c, id, k.dosya_ref, k.hizmet_turu, b.webAdresi);
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurtarma Sonuç Kontrolü', nesneTuru: 'Kurtarma', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });

  // DNT-Ö7 (CEO 22.12.2026): vefat nedeniyle bekletilen yat sahibi nüshasını Dosya Sorumlusu, mirasçı veya temsilci kaydedildikten sonra gönderir.
  // Gönderim üretilmiş sürümle yapılır (belge yeniden üretilmez); temsilci kaydından sonraki ilk iletiye KVKK-01 bağlantısı eklenir (YG-1477).
  s.post('/kurtarma/:id/yat-sahibi-nushasi/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT o.dosya_ref, o.hizmet_turu, d.dosya_no, d.yazisma_dili, d.dosya_sorumlusu_ref, d.vefat_isareti, d.vefat_temsilci, d.vefat_temsilci_eposta, y.yat_adi FROM kurtarma_operasyonu o JOIN dosya d ON d.kimlik = o.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE o.kimlik = $1`, [id])).rows[0];
    if (!k || k.dosya_sorumlusu_ref !== o.kullanici) return yok(y);
    if (k.vefat_isareti || !k.vefat_temsilci) return y.code(409).send({ hata: 'Mirasçı veya temsilci kaydedilmeden bilgilendirme gönderilmez.' });
    // DNT-Ö12 (CEO 22.12.2026): alıcı temsilcinin e-postasıdır; vefat eden yat sahibinin adresine geri dönülmez.
    if (!k.vefat_temsilci_eposta?.trim()) return y.code(409).send({ hata: 'Temsilcinin e-posta adresi kayıtlı değildir; Hukuk, Risk ve Uyum Direktörü temsilci kaydına e-postayı ekledikten sonra gönderiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (hata: string) => { await c.query('ROLLBACK'); return y.code(409).send({ hata }); };
      if (!(await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' FOR UPDATE`, [GONDERIM_KARTI, id])).rowCount) return dur('Gönderilmeyi bekleyen bilgilendirme bulunmamaktadır.');
      const u = (await c.query(`SELECT surum_ref FROM belge_uretim WHERE tur = 'Operasyon Sonuç Bilgilendirmesi' AND nesne = $1 AND durum = 'Üretildi'`, [id])).rows[0];
      if (!u?.surum_ref) return dur('Bilgilendirme belgesi henüz üretilmemiştir; kısa süre sonra yeniden deneyiniz.');
      const eposta = k.vefat_temsilci_eposta as string;
      const dil = dilKod(k.yazisma_dili); const en = dil === 'en';
      const metin = await metinGetir(c, 'BLD-111', dil, { Yat: k.yat_adi, Yacht: k.yat_adi, 'Dosya No': k.dosya_no, 'File No': k.dosya_no, 'hizmet türü': k.hizmet_turu, 'service type': HIZMET_EN[k.hizmet_turu] ?? k.hizmet_turu, bağlantı: b.webAdresi, link: b.webAdresi })
        + await (await import('./aydinlatma_acik.js')).mirasciAydinlatmaEki(c, k.dosya_no, dil === 'en' ? 'en' : 'tr');
      // DNT12-K3 (CEO 22.12.2026): gizlilik veya paylaşım denetimi iletiyi durdurursa kuyruğa girmez; işlem geri alınır, görev kartı açık kalır.
      if (!(await disGonder(c, { elle: true, olay: `bld111:${id}`, eposta, konu: en ? `${k.dosya_no} Operation Outcome Notice` : `${k.dosya_no} Operasyon Sonuç Bilgilendirmesi`, metin, ekler: [u.surum_ref] })))
        return dur('Bilgilendirme gönderilemedi; gizlilik denetimi iletiyi durdurdu. Hukuk, Risk ve Uyum Direktörüyle temsilcinin e-posta adresini ve bilgilendirme belgesini kontrol edip yeniden gönderiniz.');
      await kartKapat(c, GONDERIM_KARTI, id);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Operasyon Sonuç Bilgilendirmesi Gönderildi', nesneTuru: 'Kurtarma', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
