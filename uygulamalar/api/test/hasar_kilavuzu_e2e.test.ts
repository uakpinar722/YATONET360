// DNT-21 (CEO 24.12.2026): sigortalı hasar dosyası kılavuzunun (hasar_kilavuzu_sade.html, 75 adım, 6 aşama; R01 deneme kişi dağılımı) API üzerinden
// adım adım yürütülmesi. Her onay ve atama adımında kartın kılavuzun yazdığı kişiye düştüğü, Bugün ekranının kart listesinden (GET /api/bugun) doğrulanır;
// Rolü Önizle hesaplarına hiçbir kart ve bildirim düşmez. Kılavuzla programın ayrıldığı yer testi eğmez: SAPMA listesine yazılır ve sonda bilinen
// sapmalar listesiyle (BILINEN_SAPMALAR) karşılaştırılır. Yeni bir sapma da, giderilen bir sapma da testi düşürür; kılavuz sessizce bozulamaz.
// Aşamalar sırayla ve ortak durumla yürür (vitest dosya içinde it bloklarını sırayla çalıştırır).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onizlemeEpostasi, onizlemeHesaplari } from '../araclar/deneme_rol_hesaplari.js';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { ikizPlaniUygula } from '../src/ikiz_gorev.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { pdfKapat } from '../src/pdf.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

// R01 deneme dağılımı: altı LGM kişisi. CEO, TİD ve SPD kurulumun deneme hesaplarıdır (ceo@, bimuduru@, strateji@); GMY, TOD ve HUD kadroyla açılır.
const KADRO = { gmy: 'Genel Müdür Yardımcısı', tod: 'Teknik ve Operasyon Direktörü', hud: 'Hukuk, Risk ve Uyum Direktörü' };
const KISI: Record<string, string> = { gmy: 'gmy', tod: 'tod', tid: 'bimuduru', hud: 'hud', spd: 'strateji', ceo: 'ceo' };
const KISILER = Object.keys(KISI);
const SIGORTA = 'E2E Sigorta 994287'; const FIRMA = 'E2E Firma 994287'; const TEDARIKCI = 'E2E Tedarikçi 994287';
const DENEME_KODU = 'DNT21-DENEME-KODU';

/**
 * Bilinen sapmalar (kılavuz ile program arasındaki, raporlanmış ve henüz karara bağlanmamış farklar). Adım numarası kılavuzdaki sıradır.
 * Biri giderilince listeden çıkarılır; yeni bir sapma listeye ancak raporlanıp karar beklenirken eklenir.
 */
const BILINEN_SAPMALAR: string[] = [
  // Program: rol kuyruğuna (sahip rol) açılan kart, o rolün önizleme hesabının Bugün ekranında da görünür (kartlarim rol eşleşmesi önizlemeyi ayıklamaz). Kılavuz: önizleme hesabına hiçbir iş düşmez.
  '#0 A: önizleme hesabının Bugün ekranında kart var (rol-paydas-yonetimi-uzmani@deneme.yatonet.local: Ana Veri Güncelleme · <dosya> · Liste Dışı Sigorta Şirketi)',
  // Kılavuzda adım yok: Onay aşaması kapısı zorunlu belge ister (YG-1439, V-1147).
  '#36 Onay aşamasına geçilemiyor: Teklif onayına geçmek için eksik belge: Ruhsat / Tonilato veya Tescil Belgesi. (kılavuzda belge yükleme adımı yok)',
  // Program R01 §9 kuralını (makamda hazırlayandan başka kimse yoksa üst makam) uygular; kılavuzun adım 14 ve 42 açıklaması kademenin atlandığını yazar.
  '#42 İş Emri Onayı kartı önce TOD\'a düşüyor (Operasyon Müdürü kademesi atlanmıyor, üst makama çıkıyor: TOD "Onaya Gönder", ardından TİD "Onayla"); kılavuz: kademe geçilir, kart doğrudan TİD\'e gelir',
  // Kılavuzda adım yok: kalite planı gerekliliğine kanıt bağlama ve "Sonrası" fotoğrafı (yalnız adım 54 dikkat notunda engel olarak geçer).
  '#54 teknik kabul verilemiyor: Teknik kabul için kanıta bağlanmamış gerekliliğin tamamlanması bekleniyor. (kılavuzda gerekliliğe kanıt bağlayan adım yok)',
  '#54 teknik kabul verilemiyor: Kabul için iş bölgesinin "Sonrası" fotoğrafı bekleniyor: P1 Geniş Plan, P1 Yakın Plan (Ölçekli). (kılavuzda "Sonrası" fotoğrafını çeken adım yok)',
  // Program: sigortanın dosyada e-posta adresi yoksa (yalnız portal kullanıcısı) kapanış e-postası hazırlanmaz, teyit kartı açılmaz.
  '#67 Kapanış · Sigortaya Gönderim Teyidi: "Sigortaya Gönderim Teyidi" kartı açılmadı (kılavuz: gmy)',
];

let o: Ortam;
const SAPMA: string[] = [];
const K: Record<string, string> = {}; // kişi → kullanıcı kimliği
let onizleme: { e: string; kimlik: string; c: string }[] = [];
let firmaGizli = '';
const ses: Record<string, string> = {};
const S: { talep?: string; talepNo?: string; dosya?: string; dosyaNo?: string; firma?: string; tedarikci?: string; kesifIE?: string; kesif?: string; rapor?: string; cetvel?: string; firmaTeklifi?: string; teklif?: string; onarimIE?: string; kalitePlani?: string; hakedis?: string; proforma?: string; talimat?: string } = {};

const ok = (r: { statusCode: number; body: string }, ad = '') => { expect(r.statusCode, `${ad} ${r.body}`).toBe(200); return JSON.parse(r.body || '{}'); };
/** Kılavuzla programın ayrıldığı yer: test eğilmez, sapma kaydedilir. */
const sapma = (adim: number, metin: string) => { SAPMA.push(`#${adim} ${metin}`); };
const beklenen = (adim: number, kosul: boolean, metin: string) => { if (!kosul) sapma(adim, metin); return kosul; };

const gir = async (k: string) => o.gir(KISI[k] ?? k);
/** Deneme Girişi (kılavuz: "Deneme Erişim Kodu" + kişinin adı); dış taraflar böyle girer. */
const denemeGir = async (eposta: string) => {
  if (ses[eposta]) return ses[eposta]!;
  const r = await o.ist('POST', '/api/deneme/giris', undefined, { kod: DENEME_KODU, eposta });
  expect(r.statusCode, r.body).toBe(200);
  return (ses[eposta] = ana.ckr(r));
};
const firmaGir = async () => {
  if (ses.firma) return ses.firma;
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: 'firma@deneme.yatonet.local', parola: PAROLA } }));
  firmaGizli = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli;
  return (ses.firma = ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(firmaGizli, suankiAdim()) })));
};
/** Firma Onay Kodu: doğrulayıcı uygulamadaki 6 haneli kod (aynı 30 saniyede ikinci kullanım reddedilir; adım sayacı sıfırlanır). */
const firmaKodu = async () => { await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = 'firma@deneme.yatonet.local'`); return totpKodu(firmaGizli, suankiAdim()); };

/** Kişinin Bugün ekranındaki bütün kartlar (Onayınızı Bekleyenler, İşleminizi Bekleyenler, Görevler). */
const bugun = async (c: string) => { const b = (await o.ist('GET', '/api/bugun', c)).json(); return [...(b.onay ?? []), ...(b.islem ?? []), ...(b.gorev ?? [])] as { kimlik: string; tur: string; baslik: string; kategori: string; yukseltme?: boolean }[]; };
/** Kartın Bugün ekranında göründüğü LGM kişileri (yalnız gecikme yükseltmesiyle görünen sayılmaz). */
const kartKimde = async (kart: string) => { const l: string[] = []; for (const k of KISILER) if ((await bugun(await gir(k))).some((x) => x.kimlik === kart && !x.yukseltme)) l.push(k); return l; };
/** Bekleyen son kart (tür ve nesne ile; başlık parçası verilirse onunla da süzülür). */
const kartAl = async (tur: string, nesne?: string, baslik?: string) => (await o.sup.query(`SELECT * FROM is_karti WHERE tur = $1 AND ($2::text IS NULL OR nesne_kimligi = $2) AND ($3::text IS NULL OR baslik LIKE '%' || $3 || '%') AND durum = 'Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [tur, nesne ?? null, baslik ?? null])).rows[0] as { kimlik: string; tur: string; baslik: string; zincir: string[]; kademe: number; sahip_kullanici_ref: string | null; sahip_rol_ref: string | null } | undefined;
/** Kılavuzun "kart X kişisine düşer" ifadesi: kart bekliyor ve Bugün ekranında yalnız beklenen kişilerde görünür. */
const kartDusmeli = async (adim: number, tur: string, nesne: string | undefined, beklenenKisi: string[], ad: string, baslik?: string) => {
  const k = await kartAl(tur, nesne, baslik);
  if (!k) { sapma(adim, `${ad}: "${tur}" kartı açılmadı (kılavuz: ${beklenenKisi.join(', ')})`); return undefined; }
  const kim = await kartKimde(k.kimlik);
  beklenen(adim, JSON.stringify(kim.sort()) === JSON.stringify([...beklenenKisi].sort()), `${ad}: kart ${kim.join(', ') || 'kimsede'} görünüyor (kılavuz: ${beklenenKisi.join(', ')})`);
  return k;
};
/** Onay kartında karar; karar yapılamazsa sapma yazılır ve false döner. */
const karar = async (adim: number, kart: string, kim: string, k: 'Onayla' | 'Onaya Gönder' | 'Gerekçeyle İade Et', ad: string, gerekce?: string) => {
  const r = await o.ist('POST', `/api/is/${kart}/karar`, await gir(kim), { karar: k, gerekce });
  return beklenen(adim, r.statusCode === 200, `${ad}: ${kim.toUpperCase()} "${k}" diyemedi (${r.statusCode} ${r.body.slice(0, 200)})`);
};
/** Dış hesap (sigorta, eksper, tedarikçi): kurulumdaki deneme hesapları gibi ilk giriş adımları tamamlanmış açılır. */
const disHesap = async (k: string, grup: string, rol: string, ad: string) => {
  const oz = (await o.sup.query(`SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $1`, [K.gmy])).rows[0].parola_ozeti;
  const id = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Müşteri/Kurum',$1,$2,$3,$3,$4,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [grup, ad, `${k}@deneme.yatonet.local`, oz])).rows[0].kimlik as string;
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [id, rol]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [id, aydinlatmaKodu(grup)]);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [id]);
  return id;
};
/** Yat sahibinin portaldaki onayı: Onayınızı Bekleyenler → İncele ve Onayla → Kodu E-postayla Gönder → kod → Onaylıyorum (bütün kutular işaretli). */
const portalOnay = async (adim: number, ony: string, ad: string, ek: Record<string, unknown> = {}) => {
  const c = await denemeGir('yatsahibi@deneme.yatonet.local');
  const l = ((await o.ist('GET', '/api/portal/ana', c)).json().onaylar ?? []) as { kimlik: string; ony_kod: string; dosya_no: string }[];
  const t = l.find((x) => x.ony_kod === ony && x.dosya_no === S.dosyaNo);
  if (!beklenen(adim, Boolean(t), `${ad}: yat sahibinin Onayınızı Bekleyenler listesinde ${ony} yok`)) return false;
  const bel = ok(await o.ist('POST', `/api/portal/onay/${t!.kimlik}/ac`, c), ad).belirtec as string;
  await o.sup.query(`UPDATE onay_talebi SET kod_gonderim = NULL WHERE kimlik = $1`, [t!.kimlik]); // bir dakika bekleme kuralı (kod tekrar isteği) bu senaryoda sınanmaz
  const kd = await o.ist('POST', `/api/onay/${bel}/kod`, undefined, { kanal: 'E-posta' });
  if (!beklenen(adim, kd.statusCode === 200, `${ad}: Kodu E-postayla Gönder çalışmadı (${kd.statusCode} ${kd.body.slice(0, 160)})`)) return false;
  const kod = o.posta.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
  const kt = Object.fromEntries((((await o.ist('GET', `/api/onay/${bel}`)).json().kutular ?? []) as { ad: string }[]).map((x) => [x.ad, true]));
  const r = await o.ist('POST', `/api/onay/${bel}/karar`, undefined, { kod, kutular: kt, ...ek });
  return beklenen(adim, r.statusCode === 200, `${ad}: Onaylıyorum reddedildi (${r.statusCode} ${r.body.slice(0, 200)})`);
};
/** Sigortaya Gönderim Teyidi kartı: kart beklenen kişide; Birinci Teyit ve İkinci Teyit aynı kişi tarafından verilir. */
const sigortaTeyit = async (adim: number, kart: { kimlik: string }, kim: string, ad: string) => {
  const n = (await o.sup.query(`SELECT nesne_kimligi FROM is_karti WHERE kimlik = $1`, [kart.kimlik])).rows[0].nesne_kimligi as string;
  for (const a of [1, 2]) { const r = await o.ist('POST', `/api/sigorta-gonderim/${n}/teyit`, await gir(kim), { adim: a }); if (!beklenen(adim, r.statusCode === 200, `${ad}: ${a}. teyit verilemedi (${r.statusCode} ${r.body.slice(0, 160)})`)) return false; }
  return true;
};
const dosyaDurumu = async () => (await o.sup.query(`SELECT statu, asama, kapanma_nedeni FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0] as { statu: string; asama: string; kapanma_nedeni: string | null };
/** Aşama sonu: önizleme hesaplarının Bugün ekranında bu dosyanın kartı ve bildirimi yoktur (kılavuz: hiçbir iş, onay veya atama bunlara düşmez). */
const onizlemeTemiz = async (asama: string) => {
  const ids = onizleme.map((x) => x.kimlik);
  const bil = (await o.sup.query(`SELECT h.e_posta, n.baslik FROM bildirim n JOIN kullanici_hesabi h ON h.kimlik = n.kullanici_ref WHERE n.kullanici_ref = ANY($1) AND n.baslik LIKE '%' || $2 || '%'`, [ids, S.dosyaNo ?? S.talepNo])).rows;
  const yaz = (m0: string) => { const m = S.dosyaNo ? m0.split(S.dosyaNo).join('<dosya>') : m0; if (!SAPMA.some((x) => x.endsWith(m))) sapma(0, `${asama}: ${m}`); }; // aynı kart sonraki aşamalarda yeniden yazılmaz
  for (const b of bil) yaz(`önizleme hesabına bildirim gitti (${b.e_posta}: ${b.baslik})`);
  for (const p of onizleme) for (const k of await bugun(p.c)) if (S.dosyaNo && k.baslik.includes(S.dosyaNo)) yaz(`önizleme hesabının Bugün ekranında kart var (${p.e}: ${k.tur} · ${k.baslik})`);
};

beforeAll(async () => {
  process.env.DENEME_GIRIS_KODU = DENEME_KODU;
  o = await ortamKur('yatonet360_test_hasar_kilavuzu', KADRO);
  K.gmy = o.K.gmy!; K.tod = o.K.tod!; K.hud = o.K.hud!;
  for (const [k, e] of [['tid', 'bimuduru'], ['spd', 'strateji'], ['ceo', 'ceo']] as const) K[k] = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [`${e}@deneme.yatonet.local`])).rows[0].kimlik;
  // Denemede altı LGM kişisi vardır: kurulumun diğer iç deneme hesapları (Bilgi İşlem, Risk, Paydaş Yönetimi) kapalıdır; rolleri ikiz görev planıyla Direktörlere geçer.
  await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = current_date WHERE kullanici_ref IN (SELECT kimlik FROM kullanici_hesabi WHERE e_posta IN ('sistem@deneme.yatonet.local','denetci@deneme.yatonet.local','destek@deneme.yatonet.local','sicil@deneme.yatonet.local'))`);
  await o.sup.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Kapalı' WHERE e_posta IN ('sistem@deneme.yatonet.local','denetci@deneme.yatonet.local','destek@deneme.yatonet.local','sicil@deneme.yatonet.local')`);
  // İKZ-2 planı (R01, CEO 19.12.2026): CEO'nun İkiz Görev ekranındaki Uygula ile aynı yol; 2 vekâlet ve 15 ikiz görev.
  const p = await ikizPlaniUygula(o.sup as never, null);
  expect(p.eksikKisi).toEqual([]);
  // RL-1: her etkin iç rol için tek rollü önizleme hesabı (İkiz Görev).
  expect((await onizlemeHesaplari(o.sup))?.rol).toBeGreaterThan(0);
  await o.sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = (SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $1), izin_adimi_zamani = now() WHERE e_posta LIKE 'rol-%@deneme.yatonet.local'`, [K.gmy]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT kimlik, 'Çalışan', 'KVKK-05', (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = 'KVKK-05' AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web' FROM kullanici_hesabi h WHERE e_posta LIKE 'rol-%@deneme.yatonet.local' AND NOT EXISTS (SELECT 1 FROM aydinlatma_kaydi a WHERE a.ilgili_kisi_ref = h.kimlik)`);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, 'R00', 'Türkçe' FROM kullanici_hesabi h WHERE e_posta LIKE 'rol-%@deneme.yatonet.local' AND NOT EXISTS (SELECT 1 FROM kullanim_kosullari_kabulu a WHERE a.kullanici_ref = h.kimlik)`);
  await o.sup.query(`INSERT INTO akademi_beyan (ders_ref, surum, personel_ref) SELECT d.kimlik, d.surum, h.kimlik FROM akademi_ders d CROSS JOIN kullanici_hesabi h WHERE d.kod IS NOT NULL AND h.e_posta LIKE 'rol-%@deneme.yatonet.local' ON CONFLICT DO NOTHING`);
  // Dağılım kılavuzdaki tabloyla aynıdır: 2 vekâlet, 15 ikiz görev.
  const dag = (await o.sup.query(`SELECT h.kimlik, r.rol_adi, a.atama_turu FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND h.kimlik = ANY($1) AND a.atama_turu IN ('Geçici Vekil', 'İkiz Görev')`, [Object.values(K)])).rows;
  expect(dag.filter((x) => x.atama_turu === 'Geçici Vekil').map((x) => x.rol_adi).sort()).toEqual(['Operasyon Müdürü', 'Teknik Müdür']);
  expect(dag.filter((x) => x.atama_turu === 'İkiz Görev').length).toBe(15);
  // Önizleme hesapları: kılavuzda geçen roller.
  const pr = (await o.sup.query(`SELECT h.kimlik, h.e_posta FROM kullanici_hesabi h WHERE h.e_posta LIKE 'rol-%@deneme.yatonet.local' AND h.hesap_durumu = 'Aktif' ORDER BY 2`)).rows as { kimlik: string; e_posta: string }[];
  onizleme = [];
  for (const x of pr) onizleme.push({ e: x.e_posta, kimlik: x.kimlik, c: await o.gir(x.e_posta.replace('@deneme.yatonet.local', '')) });

  // Dış taraflar: sigorta kullanıcısı (E2E Sigorta 994287), eksper, tedarikçi; firma ve yat sahibi kurulumun deneme hesaplarıdır.
  const sg = await disHesap('sigorta', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı', 'Deneme Sigorta Kullanıcısı');
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,$2)`, [sg, SIGORTA]);
  await disHesap('eksper', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı', 'Deneme Eksper');
  const td = await disHesap('tedarikci', 'Tedarikçi', 'Tedarikçi Kullanıcısı', 'Deneme Tedarikçi Kullanıcısı');
  // Firma ve tedarikçi kuruluşları ağa kabul edilmiş (Paydaş Yönetimi Uzmanı TOD ekler, ağa kabul kart onayı); kullanıcıları bağlı.
  const tc = await gir('tod');
  S.firma = ok(await o.ist('POST', '/api/firma', tc, { unvan: FIRMA, rol: 'Çözüm Ortağı' }), 'firma').kimlik;
  ok(await o.agaKabul(S.firma!, { risk: 'Standart', gerekce: 'Belgeler tamam' }, { yapan: 'strateji' }));
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
  ok(await o.ist('POST', `/api/firma/${S.firma}/kullanici`, await gir('spd'), { kullanici: fk }), 'firma kullanıcısı');
  S.tedarikci = ok(await o.ist('POST', '/api/firma', tc, { unvan: TEDARIKCI, rol: 'Tedarikçi' }), 'tedarikçi').kimlik;
  ok(await o.agaKabul(S.tedarikci!, { risk: 'Standart', gerekce: 'Belgeler tamam' }, { yapan: 'strateji' }));
  ok(await o.ist('POST', `/api/firma/${S.tedarikci}/kullanici`, await gir('spd'), { kullanici: td }), 'tedarikçi kullanıcısı');
  // Firmanın sicil kaydı (ağa kabulde tamamlanmış): teyitli IBAN, SGK ve vergi borcu yoktur yazıları (ödeme talimatı kapısı; kılavuzun kapsamı dışında).
  await o.sup.query(`INSERT INTO banka_hesabi (kurulus_ref, iban, durum, giren_ref) VALUES ($1,'TR330006100519786457841326','Geçerli',$2)`, [S.firma, K.tod]);
  await o.sup.query(`INSERT INTO sicil_belgesi (kurulus_ref, tur, gecerlilik_bitis, kontrol_eden_ref) VALUES ($1,'SGK Borcu Yoktur Yazısı','2099-01-01',$2), ($1,'Vergi Borcu Yoktur Yazısı','2099-01-01',$2)`, [S.firma, K.tod]);
  // Kılavuz: deneme yat sahibi hesabında cep telefonu kayıtlı değildir; onay kodları e-postayla alınır.
  await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = NULL WHERE e_posta = 'yatsahibi@deneme.yatonet.local'`);
  await firmaGir();
}, 240_000);
afterAll(async () => { await pdfKapat(); await o?.kapat(); delete process.env.DENEME_GIRIS_KODU; });

describe('Sigortalı hasar dosyası kılavuzu (DNT-21): ihbardan arşive, R01 deneme dağılımıyla', () => {
  it('A. İhbar ve Dosya Açılışı (adım 1–12)', async () => {
    // 1. Yat sahibi hasarı bildirir.
    const ys = await denemeGir('yatsahibi@deneme.yatonet.local');
    const t = ok(await o.ist('POST', '/api/portal/ihbar', ys, { tur: 'Hasar', yatAdi: 'Mavi Rüzgar', konum: 'Göcek Marina', ozet: 'Bağlama sırasında iskele tarafı borda iskeleye çarptı, jelkotta çatlak var.', sigorta: 'Türkiye\'de Sigortalı', sigortaci: SIGORTA, hasarNo: 'HSR-2026-1001' }), '#1');
    S.talep = t.kimlik; S.talepNo = t.talepNo;
    expect(S.talepNo).toMatch(/^LGM-\d{4}-\d{2}-/);
    // 2. Kart Operasyon Müdürü rolünün asıl sahibine (GMY) düşer; ilk yanıt kaydedilir.
    await kartDusmeli(2, 'İhbar Açılış Kontrolü', S.talep, ['gmy'], 'Mükerrerlik ve Açılış Kontrolü');
    const g = await gir('gmy');
    ok(await o.ist('POST', `/api/ihbar/${S.talep}/ilk-yanit`, g), '#2');
    // 3–4. Mükerrerlik ve yetki doğrulaması.
    ok(await o.ist('POST', `/api/ihbar/${S.talep}/mukerrerlik`, g, { sonuc: 'Mükerrer değil' }), '#3');
    ok(await o.ist('POST', `/api/ihbar/${S.talep}/yetki`, g, { durum: 'Doğrulandı', dayanak: 'Ruhsattaki ad ile ihbar eden aynı; portal hesabından bildirildi' }), '#4');
    beklenen(4, (await o.sup.query(`SELECT statu FROM talep WHERE kimlik = $1`, [S.talep])).rows[0].statu === 'Teknik Ön İnceleme', 'talep Teknik Ön İnceleme durumuna geçmedi');
    // 5. Açılış kararı: Kabul, Sigorta Şirketi, Hasar onarımı, hasar dosya no zorunlu.
    const a = ok(await o.ist('POST', `/api/ihbar/${S.talep}/acilis`, g, { karar: 'Kabul', garantiliEkipman: false, ozet: 'İskele borda çarpma hasarı; sigortalı onarım dosyası açıldı.', musteriTuru: 'Sigorta Şirketi', hizmetTuru: 'Hasar onarımı', sigortaci: SIGORTA, hasarNo: 'H-2026-001' }), '#5');
    S.dosya = a.kimlik; S.dosyaNo = a.dosyaNo;
    beklenen(5, S.dosyaNo === S.talepNo, `dosya numarası talep numarasıyla aynı değil (${S.dosyaNo} / ${S.talepNo})`);
    beklenen(5, (await dosyaDurumu()).statu === 'Açılış Kontrolünde', `dosya durumu ${(await dosyaDurumu()).statu}`);
    await kartDusmeli(5, 'Dosya Ekibi Ataması', S.dosya, ['gmy'], 'Dosya Sorumlusu ve Operasyon Müdürü Ata');
    // 6. Yat sahibi mülkiyet beyanını e-posta koduyla onaylar.
    await portalOnay(6, 'ONY-11', 'Mülkiyet ve Takyidat Beyanı', { form: { mulkiyet: 'Malik', takyidat: ['Yok'] } });
    // 7. GMY yat bilgilerini tamamlar: marka ve model ayrı düğme, teknik bilgiler ayrı düğme.
    const mm = (await o.sup.query(`SELECT kimlik FROM yat_marka_model ORDER BY kimlik LIMIT 1`)).rows[0]?.kimlik as string | undefined;
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/yat-bilgisi`, g, mm ? { markaModelId: mm } : { markaDiger: 'Deneme Marka', modelDiger: 'Deneme Model' }), '#7 marka');
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/yat-bilgisi`, g, { boy: 14.5, govde: 'Fiber', tahrik: 'Çift dizel, şaft', kaynak: 'Ruhsat', genislik: 4.2, derinlik: 1.1 }), '#7 yat bilgisi');
    beklenen(7, (await o.sup.query(`SELECT gecici_kayit FROM yat WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [S.dosya])).rows[0].gecici_kayit === false, 'mükerrerlik kontrolü ve yat kimliği tamamlandığı hâlde Geçici Yat Kaydı kalkmadı (DNT-22a)');
    await kartDusmeli(7, 'Teknik Ekip Ataması', S.dosya, ['tod'], 'Teknik Uzman ve Teknik Müdür Ata');
    // 8. GMY kendini Dosya Sorumlusu atayamaz; kart üst makama (TOD) açılır; TOD Dosya Sorumlusu ve Operasyon Müdürü olarak GMY'yi atar.
    const r8 = await o.ata(S.dosya!, 'gmy', 'Dosya Sorumlusu', 'gmy');
    beklenen(8, r8.statusCode === 409, `GMY kendini atarken ${r8.statusCode} döndü`);
    const k8 = await kartAl('Dosya Ekibi Ataması', S.dosya, 'Üst Makam');
    beklenen(8, Boolean(k8), 'üst makam atama kartı açılmadı');
    if (k8) beklenen(8, JSON.stringify(await kartKimde(k8.kimlik)) === JSON.stringify(['tod']), `üst makam atama kartı ${(await kartKimde(k8.kimlik)).join(', ')} kişisinde`);
    for (const rol of ['Dosya Sorumlusu', 'Operasyon Müdürü']) { const r = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, await gir('tod'), { kullanici: K.gmy, rol }); beklenen(8, r.statusCode === 200, `TOD ${rol} = GMY atayamadı (${r.statusCode} ${r.body.slice(0, 200)})`); }
    await kartDusmeli(8, 'Yat Değeri Görüşü', S.dosya, ['gmy'], 'Yat Değeri Ortak Kararı (GMY)');
    // 9. TOD kendini Teknik Müdür atayamaz; üst makam TOD olduğundan kart GMY'ye açılır; GMY Teknik Müdür ve Teknik Uzman olarak TOD'u atar.
    const r9 = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, await gir('tod'), { kullanici: K.tod, rol: 'Teknik Müdür' });
    beklenen(9, r9.statusCode === 409, `TOD kendini atarken ${r9.statusCode} döndü`);
    const k9 = await kartAl('Teknik Ekip Ataması', S.dosya, 'Üst Makam') ?? await kartAl('Dosya Ekibi Ataması', S.dosya, 'Teknik Müdür Ata');
    beklenen(9, Boolean(k9), 'Teknik Müdür üst makam atama kartı açılmadı');
    if (k9) beklenen(9, JSON.stringify(await kartKimde(k9.kimlik)) === JSON.stringify(['gmy']), `Teknik Müdür üst makam kartı ${(await kartKimde(k9.kimlik)).join(', ')} kişisinde`);
    for (const rol of ['Teknik Müdür', 'Teknik Uzman']) { const r = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, g, { kullanici: K.tod, rol }); beklenen(9, r.statusCode === 200, `GMY ${rol} = TOD atayamadı (${r.statusCode} ${r.body.slice(0, 200)})`); }
    const d9 = await dosyaDurumu();
    beklenen(9, d9.statu === 'Aktif' && d9.asama === 'Keşif', `dosya ${d9.statu} / ${d9.asama} (kılavuz: Aktif / Keşif)`);
    await kartDusmeli(9, 'Keşif Talebi Hazır', S.dosya, ['gmy'], 'Keşif Talebi Hazır');
    await kartDusmeli(9, 'Yat Değeri Görüşü', S.dosya, ['tod'], 'Yat Değeri Ortak Kararı (TOD)', undefined);
    // 10. Yat değeri: GMY ve TOD ayrı ayrı aynı tutarı girer → Kesin.
    for (const k of ['gmy', 'tod']) ok(await o.ist('POST', `/api/dosya/${S.dosya}/yat-degeri`, await gir(k), { deger: 450000, dayanak: 'Benzer yat piyasa değeri' }), `#10 ${k}`);
    beklenen(10, (await o.sup.query(`SELECT durum FROM dosya_yat_degeri WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.durum === 'Kesin', 'yat değeri Kesin olmadı');
    // 11. Hasar dosya numarası girilmiş (açılışta); Dosya Sorumlusu kaydedebilir. Eksik bilgi kartları atamayla Dosya Sorumlusuna geçmiştir.
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/hasar-no`, g, { no: 'H-2026-001' }), '#11');
    for (const x of (await o.sup.query(`SELECT kimlik, tur, baslik FROM is_karti WHERE durum = 'Bekliyor' AND tur IN ('Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi', 'Eksik Bilgi') AND (nesne_kimligi = $1 OR nesne_kimligi = (SELECT yat_ref::text FROM dosya WHERE kimlik::text = $1))`, [S.dosya])).rows) {
      const kim = await kartKimde(x.kimlik); beklenen(11, JSON.stringify(kim) === JSON.stringify(['gmy']), `eksik bilgi kartı "${x.baslik}" ${kim.join(', ') || 'kimsede'} görünüyor (kılavuz: Dosya Sorumlusu GMY)`);
    }
    // 12. Sigorta eksperi dosyaya eklenir; hesabı var, bildirim gider.
    const e = ok(await o.ist('POST', `/api/dosya/${S.dosya}/eksper`, g, { ad: 'Deneme Eksper', eposta: 'eksper@deneme.yatonet.local' }), '#12');
    beklenen(12, e.davet === false, 'eksper için yeni davet açıldı (hesabı vardı)');
    await onizlemeTemiz('A');
  });

  it('B. Keşif (adım 13–30)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const f = await firmaGir();
    // 13. Keşif iş emri: Operasyon Müdürü (GMY), mali limit 0 → onaya gitmez, taslak; Dosya Sorumlusuna "Firmaya Gönder", TİD'e Muhasebe ve Finans Uzmanı Ataması.
    const kn = ok(await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, g, { tur: 'KN', firma: S.firma, secimGerekcesi: 'Bölgede yetkin ve uygun', yer: 'Göcek Marina', kapsam: 'İskele borda çarpma hasarının keşfi', bedel: 0 }), '#13');
    S.kesifIE = kn.kimlik;
    beklenen(13, !(await kartAl('İş Emri', S.kesifIE)), 'mali limiti 0 olan keşif iş emri onaya gitti');
    await kartDusmeli(13, 'Firmaya Gönder', S.kesifIE, ['gmy'], 'Firmaya Gönder');
    // 14. Mali limit 0 olduğundan keşif iş emri onayı yoktur (atlanır).
    // 15. TİD Muhasebe ve Finans Uzmanı olarak HUD'u atar.
    await kartDusmeli(15, 'Muhasebe ve Finans Uzmanı Ataması', S.dosya, ['tid'], 'Muhasebe ve Finans Uzmanı Ataması');
    const ti = await gir('tid');
    beklenen(15, ((await o.ist('GET', '/api/ticari-atama', ti)).json().bekleyenler ?? []).some((x: { kimlik: string }) => x.kimlik === S.dosya), 'dosya Atama Bekleyenler listesinde değil');
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/ticari-sorumlu`, ti, { kullanici: K.hud }), '#15');
    // 16. Dosya Sorumlusu (GMY) keşif iş emrini firmaya gönderir → Kabul Bekliyor.
    ok(await o.ist('POST', `/api/is-emri/${S.kesifIE}/firmaya-gonder`, g, {}), '#16');
    const ieDurum = async (id: string) => (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0].statu as string;
    beklenen(16, (await ieDurum(S.kesifIE!)) === 'Kabul Bekliyor', `keşif iş emri ${await ieDurum(S.kesifIE!)} (kılavuz: Kabul Bekliyor)`);
    // 17. Firma doğrulayıcı koduyla kabul eder → Başlangıç Kontrolünde.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu() }), '#17');
    beklenen(17, (await ieDurum(S.kesifIE!)) === 'Başlangıç Kontrolünde', `keşif iş emri ${await ieDurum(S.kesifIE!)} (kılavuz: Başlangıç Kontrolünde)`);
    // 18. GMY keşfi planlar; Teknik Müdüre (TOD) Keşif Planı Onayı kartı.
    const izinli = (await o.sup.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_KESIF_IZINLI_ISLEM' ORDER BY deger LIMIT 2`)).rows.map((r) => r.deger as string);
    const yarin = new Date(Date.now() + 86_400_000);
    const ks = ok(await o.ist('POST', `/api/dosya/${S.dosya}/kesif`, g, { amac: 'İskele borda çarpma hasarının tespiti, jelkot ve laminasyon kontrolü', izinli, baslangic: yarin.toISOString(), bitis: new Date(+yarin + 3 * 3_600_000).toISOString() }), '#18');
    S.kesif = ks.kimlik;
    await kartDusmeli(18, 'Keşif Planı Onayı', S.kesif, ['tod'], 'Keşif Planı Onayı');
    // 19. Randevu sigortaya iki teyitle bildirilir (iki teyidi aynı kişi, GMY).
    const sg19 = await kartDusmeli(19, 'Sigortaya Gönderim Teyidi', undefined, ['gmy'], 'Keşif · Sigortaya Gönderim Teyidi', S.dosyaNo);
    if (sg19) await sigortaTeyit(19, sg19, 'gmy', 'randevu');
    // 20. TOD (Teknik Müdür) planı onaylar.
    ok(await o.ist('POST', `/api/kesif/${S.kesif}/plan-onay`, t, {}), '#20');
    // 21. TOD (Teknik Uzman) hasar haritası, bulgu, fotoğraf ve ölçüm kaydeder (fotoğraflar uygulama içi kamera kısayoluyla).
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/bolge`, t, { kod: 'P1', gorunus: ['İskele'], isaret: [{ x: 10, y: 20 }, { x: 30, y: 25 }], hat: 'Su hattı', boyuna: '6,5' }), '#21 bölge');
    const lst = async (k: string, haric: string[] = []) => (await o.sup.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = $1 AND NOT deger = ANY($2) ORDER BY sira NULLS LAST, deger LIMIT 1`, [k, haric])).rows[0]?.deger as string;
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/bulgu`, t, { konum: 'İskele borda, su hattı üstü, kıçtan 6,5 m', bolge: 'P1', onem: await lst('LST_HASAR_ONEMI', ['Kritik']), aciklama: 'Jelkotta 40 cm çatlak, laminasyonda ezilme', bilgiTuru: await lst('LST_BILGI_TURU', ['Çelişkili Bilgi']), etiket: await lst('LST_BULGU_ETIKETI'), yonlendirme: await lst('LST_BULGU_YONLENDIRME'), sorumlu: K.tod, hedefTarih: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) }), '#21 bulgu');
    for (const k of ['Genel – Baş', 'Genel – Kıç', 'Genel – Sancak', 'Genel – İskele', 'Genel – Güverte', 'Kimlik – Yat Adı']) ok(await o.ist('POST', `/api/dosya/${S.dosya}/gorsel`, t, { asama: 'Keşif', kalem: k, belge: await o.belge(S.dosya!, 'tod', k, 'jpg') }), `#21 ${k}`);
    for (const k of ['Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)']) { const r = await o.ist('POST', `/api/dosya/${S.dosya}/gorsel`, t, { asama: 'Keşif', kalem: k, bolge: 'P1', olcek: 'Cetvel', belge: await o.belge(S.dosya!, 'tod', k, 'jpg') }); beklenen(21, r.statusCode === 200, `${k} kaydedilemedi (${r.statusCode} ${r.body.slice(0, 160)})`); }
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/olcum`, t, { nokta: 'P1 merkez', buyukluk: 'Nem', birim: '%', yontem: 'Nem ölçer', cihaz: 'Deneme Nem Ölçer', kalibrasyon: 'Geçerli', ham: '12.4', deger: 12.4, gecerlilik: 'Geçerli' }), '#21 ölçüm');
    // 22. Keşif tamamlanır.
    const r22 = await o.ist('POST', `/api/kesif/${S.kesif}/tamamla`, t, { tarih: new Date().toISOString(), incelenen: 'İskele borda, güverte', cikis: 'Hazır', supheli: 'Hayır', kanitSayimi: true });
    beklenen(22, r22.statusCode === 200 && r22.json().durum === 'Tamamlandı', `keşif tamamlanamadı (${r22.statusCode} ${r22.body.slice(0, 200)})`);
    // 23. Firma teknik raporunu gönderir; Teknik Uzmana (TOD) bildirim.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/teknik-rapor`, f, { tarih: new Date().toISOString().slice(0, 10), bulgular: 'Jelkot çatlağı ve laminasyon ezilmesi', oneriler: 'Laminasyon onarımı; jelkot yenileme', sure: 5, degerlendirme: 'Onarım yapılabilir' }), '#23');
    beklenen(23, (await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Firma Teknik Raporu Geldi%'`, [K.tod])).rowCount === 1, 'Teknik Uzmana (TOD) Firma Teknik Raporu Geldi bildirimi gitmedi');
    // 24. TOD teknik raporu yazar ve Teknik Müdür kontrolüne gönderir; onay GMY'ye çıkar.
    const tr = ok(await o.ist('POST', `/api/dosya/${S.dosya}/teknik-rapor`, t, { tur: 'İlk Rapor', kapsam: 'Hasar tespiti', incelenen: 'İskele borda', saha: 'Bağlı, sakin hava', yontem: 'Görsel inceleme, nem ölçümü', bulgular: 'Jelkot çatlağı, laminasyon ezilmesi', acikSorular: 'Yok', analiz: 'Yapısal risk düşük', oneriler: '- Laminasyon onarımı\n- Jelkot yenileme', uzmanlik: 'Gövde onarımı', ekInceleme: 'Hayır', beyanUyum: 'Uyumlu' }), '#24');
    S.rapor = tr.kimlik;
    const k25 = await kartDusmeli(25, 'Teknik Rapor', S.rapor, ['gmy'], 'Teknik Rapor onayı');
    // 25. GMY teknik raporu onaylar.
    if (k25) await karar(25, k25.kimlik, 'gmy', 'Onayla', 'Teknik Rapor');
    beklenen(25, (await o.sup.query(`SELECT durum FROM teknik_rapor WHERE kimlik = $1`, [S.rapor])).rows[0].durum === 'Onaylı', 'teknik rapor Onaylı olmadı');
    // 26. TOD kapsam ve metraj cetvelini hazırlar (toplam firma fiyatı yaklaşık 3.000,00 EUR olacak kartela kalemleri).
    const kt = (await o.sup.query(`SELECT k.kod, k.islem, k.birim, k.maliyet_eur::float8 m FROM kartela_kalemi k WHERE k.surum = (SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1) AND k.maliyet_eur BETWEEN 50 AND 500 AND k.birim IN (SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI') ORDER BY k.kod LIMIT 2`)).rows as { kod: string; islem: string; birim: string; m: number }[];
    expect(kt.length).toBe(2);
    const satirlar = kt.map((x, n) => ({ kartela: x.kod, aciklama: n ? 'Jelkot yenileme' : 'Laminasyon onarımı', olcut: 'Üretici onarım kılavuzuna uygun, yüzey düzgün', nitelik: 'Onarım', bedel: 'İşçilik', tur: 'Ana Kapsam', miktar: Math.max(1, Math.round(1500 / x.m)), birim: x.birim, bolge: 'P1' }));
    const cv = await o.ist('POST', `/api/dosya/${S.dosya}/cetvel`, t, { satirlar });
    if (!beklenen(26, cv.statusCode === 200, `cetvel onaya gönderilemedi (${cv.statusCode} ${cv.body.slice(0, 200)})`)) throw new Error('cetvel');
    S.cetvel = cv.json().kimlik;
    const k27 = await kartDusmeli(27, 'Kapsam Cetveli', S.cetvel, ['gmy'], 'Kapsam ve Metraj Cetveli onayı');
    // 27. GMY cetveli onaylar; dosyanın Muhasebe ve Finans Uzmanına (HUD) Fiyat Teklifi Hazırla kartı.
    if (k27) await karar(27, k27.kimlik, 'gmy', 'Onayla', 'Kapsam Cetveli');
    beklenen(27, (await o.sup.query(`SELECT durum FROM kapsam_cetveli WHERE kimlik = $1`, [S.cetvel])).rows[0].durum === 'Onaylı', 'cetvel Onaylı olmadı');
    await kartDusmeli(27, 'Fiyat Teklifi Hazırla', S.cetvel, ['hud'], 'Fiyat Teklifi Hazırla');
    // 28. Firma her satıra birim fiyat verir (kartela maliyetinde; toplam ~3.000,00 EUR).
    const kap = (await o.ist('GET', `/api/firma-portal/dosya/${S.dosya}/kapsam`, f)).json() as { kimlik: string; kartela_kodu: string }[];
    const ff = ok(await o.ist('POST', `/api/firma-portal/dosya/${S.dosya}/fiyat`, f, { kalemler: kap.map((x) => ({ satir: x.kimlik, fiyat: kt.find((k) => k.kod === x.kartela_kodu)!.m })) }), '#28');
    S.firmaTeklifi = ff.kimlik;
    beklenen(28, ((await kartAl('Fiyat Teklifi Hazırla', S.cetvel)) as unknown as { ozet?: string } | undefined)?.ozet?.includes('Firma fiyatı geldi') === true, 'Fiyat Teklifi Hazırla kartına "Firma fiyatı geldi" notu eklenmedi');
    // 29. Kapsam hazırlık toplantısı: GMY onaylar, karar ekler, toplantı saati gelince tutanakla kapatır.
    const tp = await o.ist('POST', `/api/dosya/${S.dosya}/kapsam-toplantisi`, g, {});
    if (beklenen(29, tp.statusCode === 200, `Kapsam Hazırlık Toplantısı onaylanamadı (${tp.statusCode} ${tp.body.slice(0, 200)})`)) {
      const tid = tp.json().kimlik as string;
      ok(await o.ist('POST', `/api/kapsam-toplantisi/${tid}/karar`, g, { metin: 'Jelkot rengi yat sahibinden teyit edilecek', aktarim: 'Teknik Rapor', hedef: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10) }), '#29 karar');
      await o.sup.query(`UPDATE toplanti SET baslangic = now() - interval '1 hour' WHERE kimlik = $1`, [tid]); // toplantı saati geldi
      ok(await o.ist('POST', `/api/toplanti/${tid}/tutanak`, g, { tutanak: 'Kapsam ve fiyat kalemleri gözden geçirildi.' }), '#29 tutanak');
      ok(await o.ist('POST', `/api/toplanti/${tid}/kapat`, g, {}), '#29 kapat');
      const gk = await kartAl('Kapsam Toplantısı Kararı', undefined, S.dosyaNo);
      if (beklenen(29, Boolean(gk), 'Teknik Rapor hedefli karar Teknik Uzmana görev olarak düşmedi')) {
        beklenen(29, JSON.stringify(await kartKimde(gk!.kimlik)) === JSON.stringify(['tod']), `toplantı kararı görevi ${(await kartKimde(gk!.kimlik)).join(', ')} kişisinde (kılavuz: Teknik Uzman TOD)`);
        await o.ist('POST', `/api/is/${gk!.kimlik}/karar`, t, { karar: 'Tamamlandı' });
      }
    }
    // 30. GMY Teklif aşamasına geçer.
    const r30 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Teklif', gerekce: 'Keşif tamamlandı, rapor ve cetvel onaylı' });
    beklenen(30, r30.statusCode === 200, `Teklif aşamasına geçilemedi (${r30.statusCode} ${r30.body.slice(0, 200)})`);
    await onizlemeTemiz('B');
  });

  it('C. Teklif ve Sigorta Onayı (adım 31–38)', async () => {
    const h = await gir('hud'); const g = await gir('gmy');
    const teklifDurumu = async () => (await o.sup.query(`SELECT statu, karar FROM fiyat_teklifi WHERE kimlik = $1`, [S.teklif])).rows[0] as { statu: string; karar: string | null };
    // 31. HUD (dosyanın Muhasebe ve Finans Uzmanı) firma teklifini seçip fiyat teklifini hazırlar; satış = firma birim × 1,3 × bölge katsayısı; kart kapanır.
    const r31 = await o.ist('POST', `/api/dosya/${S.dosya}/teklif`, h, { firmaTeklifi: S.firmaTeklifi, odemeVadesi: '30 gün', faturaBilgisi: `${SIGORTA} vergi bilgileri` });
    if (!beklenen(31, r31.statusCode === 200, `HUD fiyat teklifini hazırlayamadı (${r31.statusCode} ${r31.body.slice(0, 200)})`)) throw new Error('teklif');
    S.teklif = r31.json().kimlik;
    beklenen(31, (await teklifDurumu()).statu === 'Taslak', `teklif ${(await teklifDurumu()).statu} (kılavuz: Taslak)`);
    beklenen(31, !(await kartAl('Fiyat Teklifi Hazırla', S.cetvel)), 'Fiyat Teklifi Hazırla kartı kapanmadı');
    const kl = (await o.sup.query(`SELECT birim_maliyet_eur::float8 m, birim_satis_fiyati_eur::float8 s, bant_disi FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [S.teklif])).rows as { m: number; s: number; bant_disi: boolean }[];
    for (const k of kl) beklenen(31, Math.abs(k.s - Math.round(k.m * 1.3 * 100) / 100) < 0.011, `satış birim fiyatı firma × 1,3 değil (${k.m} → ${k.s})`);
    beklenen(31, kl.every((k) => !k.bant_disi), 'kartela maliyetindeki firma fiyatı bant dışı işaretlendi');
    // 32. Taslak gözden geçirilir (masraf kalemi ve hariç hususlar isteğe bağlı; bu denemede eklenmez).
    // 33. HUD onaya gönderir → İç Onayda; kart TİD'e düşer (toplam 5.000,00 EUR'nun altında, son makam Ticari İşler Direktörü).
    // DNT-22a: portaldan açılan yat geçici kayıttır; mükerrerlik kontrolü (adım 3) ve kimlik bilgisi (adım 7) tamamlanınca geçici kayıt kalkmıştır.
    const r33 = await o.ist('POST', `/api/teklif/${S.teklif}/onaya-gonder`, h);
    if (!beklenen(33, r33.statusCode === 200, `teklif onaya gönderilemedi (${r33.statusCode} ${r33.body.slice(0, 200)})`)) throw new Error('onaya gönder');
    beklenen(33, r33.json().sonMakam === 'Ticari İşler Direktörü', `teklifin son makamı ${r33.json().sonMakam} (kılavuz: Ticari İşler Direktörü)`);
    beklenen(33, (await teklifDurumu()).statu === 'İç Onayda', `teklif ${(await teklifDurumu()).statu} (kılavuz: İç Onayda)`);
    const k34 = await kartDusmeli(34, 'Fiyat Teklifi', S.teklif, ['tid'], 'Fiyat Teklifi Onayı');
    // 34. TİD onaylar → Onaylı; Dosya Sorumlusuna (GMY) Müşteriye Gönder kartı.
    if (k34) await karar(34, k34.kimlik, 'tid', 'Onayla', 'Fiyat Teklifi');
    beklenen(34, (await teklifDurumu()).statu === 'Onaylı', `teklif ${(await teklifDurumu()).statu} (kılavuz: Onaylı)`);
    await kartDusmeli(34, 'Müşteriye Gönder', S.teklif, ['gmy'], 'Müşteriye Gönder');
    // 35. GMY teklifi gönderir; iki teyidi kendisi verir → Gönderildi.
    const r35 = ok(await o.ist('POST', `/api/teklif/${S.teklif}/gonder`, g), '#35');
    beklenen(35, (await teklifDurumu()).statu === 'Onaylı', `teyitten önce teklif ${(await teklifDurumu()).statu} (kılavuz: Onaylı kalır)`);
    const sg35 = await kartDusmeli(35, 'Sigortaya Gönderim Teyidi', r35.gonderim, ['gmy'], 'Teklif · Sigortaya Gönderim Teyidi');
    if (sg35) await sigortaTeyit(35, sg35, 'gmy', 'teklif');
    beklenen(35, (await teklifDurumu()).statu === 'Gönderildi', `teklif ${(await teklifDurumu()).statu} (kılavuz: Gönderildi)`);
    beklenen(35, !(await kartAl('Müşteriye Gönder', S.teklif)), 'Müşteriye Gönder kartı kapanmadı');
    // 36. GMY Onay aşamasına geçer.
    let r36 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Onay', gerekce: 'Teklif sigortaya gönderildi' });
    if (r36.statusCode === 409 && r36.body.includes('eksik belge')) {
      // Kılavuzda adımı olmayan kapı (YG-1439, V-1147): zorunlu belgeler (ruhsat/tonilato veya tescil, kimlik) yüklenmeden Onay aşamasına geçilmez. Sapma yazılır; Dosya Sorumlusu belgeleri yükler.
      sapma(36, `Onay aşamasına geçilemiyor: ${JSON.parse(r36.body).hata} (kılavuzda belge yükleme adımı yok)`);
      for (const ad of ['Ruhsat']) await o.belge(S.dosya!, 'gmy', ad, 'pdf');
      r36 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Onay', gerekce: 'Teklif sigortaya gönderildi' });
    }
    beklenen(36, r36.statusCode === 200, `Onay aşamasına geçilemedi (${r36.statusCode} ${r36.body.slice(0, 200)})`);
    // 37. Sigorta kullanıcısı portalda tüm kalemleri onaylar → dosya kendiliğinden Uygulama.
    const sc = await o.gir('sigorta');
    beklenen(37, ((await o.ist('GET', '/api/sigorta/ana', sc)).json().dosyalar ?? []).some((x: { kimlik: string }) => x.kimlik === S.dosya), 'sigorta kullanıcısı dosyayı göremiyor');
    const siralar = (await o.sup.query(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [S.teklif])).rows.map((r) => r.sira_no as number);
    const r37 = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, sc, { siralar });
    beklenen(37, r37.statusCode === 200, `sigorta onayı verilemedi (${r37.statusCode} ${r37.body.slice(0, 200)})`);
    beklenen(37, (await teklifDurumu()).karar === 'Tam Onay', `teklif kararı ${(await teklifDurumu()).karar}`);
    beklenen(37, (await dosyaDurumu()).asama === 'Uygulama', `dosya aşaması ${(await dosyaDurumu()).asama} (kılavuz: Uygulama)`);
    // 38. Sigortalı ve 20.000,00 EUR altı: avans alınmaz; avans görevi açılmaz.
    beklenen(38, !(await kartAl('Avans Talebi Hazırla', S.teklif)), 'avans gerekmeyen teklifte Avans Talebi Hazırla kartı açıldı');
    await onizlemeTemiz('C');
  });

  it('D. Onarım (adım 39–55)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const h = await gir('hud'); const f = await firmaGir();
    const ieDurum = async (id: string) => (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0].statu as string;
    // 39. TOD (Teknik Uzman) kalite planını hazırlar (B sınıfı); onay GMY'ye çıkar.
    const kp = await o.ist('POST', `/api/dosya/${S.dosya}/kalite-plani`, t, { sinif: 'B', ozet: 'İskele borda laminasyon ve jelkot onarımı', risk: 'Orta', teknikKaynak: 'Üretici onarım kılavuzu, ISO 12215', gereklilikler: [{ gereklilik: 'Laminasyon katları eksiksiz', dogrulama: 'Katman sayımı fotoğrafı' }] });
    if (!beklenen(39, kp.statusCode === 200, `kalite planı hazırlanamadı (${kp.statusCode} ${kp.body.slice(0, 200)})`)) throw new Error('kalite planı');
    S.kalitePlani = kp.json().kimlik;
    const k40 = await kartDusmeli(40, 'Kalite Planı', S.kalitePlani, ['gmy'], 'Kalite Planı Rev.0 onayı');
    // 40. GMY onaylar; HUD'a Kalite Uzmanı Ata kartı; HUD kendini seçince kart GMY'ye açılır; GMY HUD'u Kalite Uzmanı atar.
    if (k40) await karar(40, k40.kimlik, 'gmy', 'Onayla', 'Kalite Planı');
    beklenen(40, (await o.sup.query(`SELECT durum FROM kalite_plani WHERE kimlik = $1`, [S.kalitePlani])).rows[0].durum === 'Onaylı', 'kalite planı Onaylı olmadı');
    await kartDusmeli(40, 'Kalite Uzmanı Ataması', S.dosya, ['hud'], 'Kalite Uzmanı Ata');
    const r40 = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, h, { kullanici: K.hud, rol: 'Kalite Uzmanı' });
    beklenen(40, r40.statusCode === 409, `HUD kendini Kalite Uzmanı atarken ${r40.statusCode} döndü`);
    const k40b = await kartAl('Kalite Uzmanı Ataması', S.dosya, 'Üst Makam');
    if (beklenen(40, Boolean(k40b), 'Kalite Uzmanı üst makam atama kartı açılmadı')) beklenen(40, JSON.stringify(await kartKimde(k40b!.kimlik)) === JSON.stringify(['gmy']), `Kalite Uzmanı üst makam kartı ${(await kartKimde(k40b!.kimlik)).join(', ')} kişisinde`);
    const a40 = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, g, { kullanici: K.hud, rol: 'Kalite Uzmanı' });
    beklenen(40, a40.statusCode === 200, `GMY HUD'u Kalite Uzmanı atayamadı (${a40.statusCode} ${a40.body.slice(0, 200)})`);
    beklenen(40, !(await kartAl('Kalite Uzmanı Ataması', S.dosya)), 'Kalite Uzmanı atama kartları kapanmadı');
    // 41. GMY (Operasyon Müdürü) onarım iş emrini oluşturur; firma bedeli 5.000,00 EUR altında → İç Onayda.
    const bedel = Number((await o.sup.query(`SELECT toplam_eur FROM firma_fiyat_teklifi WHERE kimlik = $1`, [S.firmaTeklifi])).rows[0].toplam_eur);
    expect(bedel).toBeLessThan(5000);
    const on = ok(await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, g, { tur: 'ON', firma: S.firma, secimGerekcesi: 'Keşfi yapan firma', yer: 'Göcek Marina', kapsam: 'İskele borda laminasyon ve jelkot onarımı', teknikSonuc: 'Borda yüzeyi düzgün, laminasyon sağlam', teklif: S.teklif, bedel }), '#41');
    S.onarimIE = on.kimlik;
    beklenen(41, (await ieDurum(S.onarimIE!)) === 'İç Onayda', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: İç Onayda)`);
    // 42. Kart TİD'e düşer (Operasyon Müdürü kademesi "kendiliğinden geçilir"); TİD onaylar → Kabul Bekliyor.
    const k42 = await kartAl('İş Emri', S.onarimIE);
    if (beklenen(42, Boolean(k42), 'İş Emri Onayı kartı açılmadı')) {
      const kim = await kartKimde(k42!.kimlik);
      if (JSON.stringify(kim) === JSON.stringify(['tod'])) {
        // Program R01 §9 kuralını uygular: hazırlayan (GMY) Operasyon Müdürü makamının tek sahibi; makam atlanmaz, üst makama (TOD) çıkar. Zincir TOD → TİD yürütülür.
        sapma(42, 'İş Emri Onayı kartı önce TOD\'a düşüyor (Operasyon Müdürü kademesi atlanmıyor, üst makama çıkıyor: TOD "Onaya Gönder", ardından TİD "Onayla"); kılavuz: kademe geçilir, kart doğrudan TİD\'e gelir');
        await karar(42, k42!.kimlik, 'tod', 'Onaya Gönder', 'Onarım İş Emri');
        beklenen(42, JSON.stringify(await kartKimde(k42!.kimlik)) === JSON.stringify(['tid']), `TOD'dan sonra kart ${(await kartKimde(k42!.kimlik)).join(', ')} kişisinde (beklenen: tid)`);
      } else beklenen(42, JSON.stringify(kim) === JSON.stringify(['tid']), `İş Emri Onayı kartı ${kim.join(', ') || 'kimsede'} görünüyor (kılavuz: tid)`);
      await karar(42, k42!.kimlik, 'tid', 'Onayla', 'Onarım İş Emri');
    }
    beklenen(42, (await ieDurum(S.onarimIE!)) === 'Kabul Bekliyor', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Kabul Bekliyor)`);
    // 43. Firma kodla kabul eder → Başlangıç Kontrolünde; 5.000,00 EUR altı, tek firma: Saha Koordinatörü kartı açılmaz.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu() }), '#43');
    beklenen(43, (await ieDurum(S.onarimIE!)) === 'Başlangıç Kontrolünde', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Başlangıç Kontrolünde)`);
    beklenen(43, !(await kartAl('Saha Koordinatörü Ataması', S.dosya)), 'Saha Koordinatörü atama kartı açıldı (kılavuz: koşullar yok)');
    // 44. GMY başlangıç toplantısını kaydeder.
    ok(await o.ist('POST', `/api/is-emri/${S.onarimIE}/baslangic-toplantisi`, g, { tarih: new Date().toISOString().slice(0, 10), katilimcilar: 'Firma ekip lideri, Teknik Uzman', konusulanlar: 'İş sırası, güvenlik, çalışma saatleri' }), '#44');
    // 45. TOD işe başlama kontrolü (10 ön koşul) → Aktif; TOD'a Teslim Tarihi · Sigortaya Gönderim Teyidi kartı.
    const ON_KOSUL = ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'];
    const r45 = await o.ist('POST', `/api/is-emri/${S.onarimIE}/baslangic`, t, { sonuc: 'Başlanabilir', onKosul: ON_KOSUL });
    beklenen(45, r45.statusCode === 200, `işe başlama kontrolü yapılamadı (${r45.statusCode} ${r45.body.slice(0, 200)})`);
    beklenen(45, (await ieDurum(S.onarimIE!)) === 'Aktif', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Aktif)`);
    const sg45 = await kartDusmeli(45, 'Sigortaya Gönderim Teyidi', undefined, ['tod'], 'Teslim Tarihi · Sigortaya Gönderim Teyidi', 'Teslim Tarihi');
    if (sg45) await sigortaTeyit(45, sg45, 'tod', 'teslim tarihi');
    // 46. Malzeme tedariği: bu denemede malzemeyi firma sağlar (kılavuz: "gerekiyorsa"); adım yürütülmez.
    // 47. Firma günlük saha kaydı girip günü kapatır (Saha Koordinatörü atanmadığı için Saha Düzeni zorunlu).
    const fb = async (isEmri: string, ad: string, uzanti = 'jpg') => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=Foto&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${isEmri}&kaynak=${encodeURIComponent('Sistem')}&dosya=k.${uzanti}${uzanti === 'jpg' ? '&kamera=1' : ''}`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [(await import('../src/ayarlar.js')).COOKIE_ADI]: f }, payload: uzanti === 'pdf' ? Buffer.from(`%PDF-1.4 ${Math.random()}`) : Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(Math.random()))]) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    const r47 = await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/gunluk`, f, { faaliyet: 'Hasarlı laminasyon söküldü', fotograflar: [await fb(S.onarimIE!, 'Günlük 1')], olcumler: 'Nem %12', engel: 'Yok', sonrakiPlan: 'Laminasyon', sorumlu: 'Firma ekip lideri', sahaDuzeni: 'Uygun', kapat: true });
    beklenen(47, r47.statusCode === 200, `günlük kayıt kapatılamadı (${r47.statusCode} ${r47.body.slice(0, 200)})`);
    // 48. Firma ilerleme kaydeder, TOD doğrular → ilerleme yüzdesi güncellenir.
    const kalemler = (await o.sup.query(`SELECT aciklama, miktar::float8 m FROM is_emri_kalemi WHERE is_emri_ref = $1 ORDER BY aciklama`, [S.onarimIE])).rows as { aciklama: string; m: number }[];
    let yuzde = 0;
    for (const k of kalemler) {
      const il = await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/ilerleme`, f, { kalem: k.aciklama, miktar: k.m, belge: await fb(S.onarimIE!, `İlerleme ${k.aciklama}`) });
      if (!beklenen(48, il.statusCode === 200, `firma ilerleme kaydedemedi (${il.statusCode} ${il.body.slice(0, 200)})`)) continue;
      const dg = await o.ist('POST', `/api/is-emri/${S.onarimIE}/ilerleme/${il.json().kimlik}/dogrula`, t);
      if (beklenen(48, dg.statusCode === 200, `TOD ilerlemeyi doğrulayamadı (${dg.statusCode} ${dg.body.slice(0, 200)})`)) yuzde = dg.json().ilerleme;
    }
    beklenen(48, yuzde === 100, `ilerleme %${yuzde}`);
    // 49. GMY yat sahibine ilerleme özeti gönderir (kart zamanlanmış işle açılır; özet doğrudan gönderilir).
    const r49 = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, g, { sonrakiAdim: 'Laminasyon tamamlandı; jelkot uygulaması bu hafta' });
    beklenen(49, r49.statusCode === 200, `ilerleme özeti gönderilemedi (${r49.statusCode} ${r49.body.slice(0, 200)})`);
    // 50. Sökülen parça eksper incelemesi için bekletilir; eksper randevu ister, GMY planlar.
    const sp = await o.ist('POST', `/api/dosya/${S.dosya}/sokulen-parca`, g, { ad: 'Hasarlı borda laminasyon parçası', isEmri: S.onarimIE });
    if (beklenen(50, sp.statusCode === 200, `sökülen parça eklenemedi (${sp.statusCode} ${sp.body.slice(0, 200)})`)) {
      const sc = await o.ist('POST', `/api/sokulen-parca/${sp.json().kimlik}/secim`, g, { secim: 'Sigorta Eksperi İncelemesi İçin Bekletme' });
      if (beklenen(50, sc.statusCode === 200, `parça seçimi yapılamadı (${sc.statusCode} ${sc.body.slice(0, 200)})`)) {
        const ek = await o.gir('eksper');
        const rv = await o.ist('POST', `/api/eksper/dosya/${S.dosya}/randevu`, ek, { zaman: new Date(Date.now() + 2 * 86_400_000).toISOString() });
        if (beklenen(50, rv.statusCode === 200, `eksper randevu talep edemedi (${rv.statusCode} ${rv.body.slice(0, 200)})`)) {
          const kr = await kartDusmeli(50, 'Eksper İnceleme Randevusu', undefined, ['gmy'], 'Parça İncelemesi Randevusu', S.dosyaNo);
          const rid = (await o.sup.query(`SELECT kimlik FROM eksper_inceleme_randevusu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0].kimlik;
          const pl = await o.ist('POST', `/api/eksper-randevu/${rid}/planla`, g, { zaman: new Date(Date.now() + 2 * 86_400_000).toISOString() });
          beklenen(50, pl.statusCode === 200, `GMY randevuyu kaydedemedi (${pl.statusCode} ${pl.body.slice(0, 200)})`);
          if (kr) beklenen(50, !(await kartAl('Eksper İnceleme Randevusu', kr.kimlik ? undefined : undefined, S.dosyaNo)), 'randevu kartı kapanmadı');
        }
      }
    }
    // 51. Ek hasar çıkmadı (adım yürütülmez).
    // 52. Firma işi bitirir ve hakediş gönderir → Tamamlandı, Doğrulama Bekliyor.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/tamamlandi`, f), '#52 tamamlandı');
    beklenen(52, (await ieDurum(S.onarimIE!)) === 'Tamamlandı', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Tamamlandı)`);
    const hk = async () => ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/hakedis`, f, { brut: bedel, belge: await fb(S.onarimIE!, `Hakediş Kanıtı ${Math.random()}`, 'pdf') }), '#52 hakediş').kimlik as string;
    S.hakedis = await hk();
    const hDurum = async () => (await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].statu as string;
    beklenen(52, (await hDurum()) === 'Doğrulama Bekliyor', `hakediş ${await hDurum()} (kılavuz: Doğrulama Bekliyor)`);
    // 53. Dosya Sorumlusu (GMY; Saha Koordinatörü yok) doğrular: önce gerekçeyle iade, firma yeniden gönderir, sonra Doğrula.
    const k53 = await kartDusmeli(53, 'Hakediş Doğrulama', S.hakedis, ['gmy'], 'Hakediş Doğrulama');
    const iade = await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, g, { karar: 'Reddet', gerekce: 'Kanıt fotoğrafı okunmuyor; yeniden yükleyiniz.' });
    beklenen(53, iade.statusCode === 200, `hakediş gerekçeyle iade edilemedi (${iade.statusCode} ${iade.body.slice(0, 200)})`);
    beklenen(53, (await o.sup.query(`SELECT 1 FROM bildirim n JOIN kullanici_hesabi h ON h.kimlik = n.kullanici_ref WHERE h.e_posta = 'firma@deneme.yatonet.local' AND n.baslik LIKE '%Hakediş İade Edildi%'`)).rowCount === 1, 'firmaya hakediş iade bildirimi gitmedi');
    if (k53) beklenen(53, !(await kartAl('Hakediş Doğrulama', S.hakedis)), 'iade edilen hakedişin doğrulama kartı kapanmadı');
    S.hakedis = await hk(); // firma düzeltip yeniden gönderir
    const k53b = await kartDusmeli(53, 'Hakediş Doğrulama', S.hakedis, ['gmy'], 'Hakediş Doğrulama (yeniden gönderim)');
    ok(await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, g, { karar: 'Doğrula' }), '#53 doğrula');
    beklenen(53, (await hDurum()) === 'Doğrulandı', `hakediş ${await hDurum()} (kılavuz: Doğrulandı)`);
    if (k53b) beklenen(53, !(await kartAl('Hakediş Doğrulama', S.hakedis)), 'Hakediş Doğrulama kartı kapanmadı');
    // 54. TOD teknik kabul verir; GMY iş emrini kapatır.
    let r54 = await o.ist('POST', `/api/is-emri/${S.onarimIE}/teknik-kabul`, t, { sonuc: 'Kabul' });
    for (let n = 0; n < 2 && r54.statusCode === 409; n++) {
    if (r54.statusCode === 409 && /Sonrası/.test(r54.body)) {
      sapma(54, `teknik kabul verilemiyor: ${JSON.parse(r54.body).hata} (kılavuzda "Sonrası" fotoğrafını çeken adım yok)`);
      for (const k of ['Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)']) ok(await o.ist('POST', `/api/dosya/${S.dosya}/gorsel`, t, { asama: 'Sonrası', kalem: k, bolge: 'P1', olcek: 'Cetvel', belge: await o.belge(S.dosya!, 'tod', `Sonrası ${k}`, 'jpg') }), '#54 sonrası');
      r54 = await o.ist('POST', `/api/is-emri/${S.onarimIE}/teknik-kabul`, t, { sonuc: 'Kabul' });
    }
    if (r54.statusCode === 409 && /gereklili/i.test(r54.body)) {
      sapma(54, `teknik kabul verilemiyor: ${JSON.parse(r54.body).hata} (kılavuzda gerekliliğe kanıt bağlayan adım yok)`);
      for (const x of (await o.sup.query(`SELECT s.kimlik FROM gereklilik_satiri s WHERE s.plan_ref = $1`, [S.kalitePlani])).rows) ok(await o.ist('POST', `/api/gereklilik/${x.kimlik}/kanit`, t, { belge: await o.belge(S.dosya!, 'tod', 'Katman sayımı fotoğrafı', 'pdf'), durum: 'Karşılandı' }), '#54 kanıt');
      r54 = await o.ist('POST', `/api/is-emri/${S.onarimIE}/teknik-kabul`, t, { sonuc: 'Kabul' });
    }
    }
    beklenen(54, r54.statusCode === 200, `TOD teknik kabul veremedi (${r54.statusCode} ${r54.body.slice(0, 200)})`);
    const r54b = await o.ist('POST', `/api/is-emri/${S.onarimIE}/kapat`, g, {});
    beklenen(54, r54b.statusCode === 200 && (await ieDurum(S.onarimIE!)) === 'Kapalı', `GMY iş emrini kapatamadı (${r54b.statusCode} ${r54b.body.slice(0, 200)})`);
    // 55. GMY Kontrol aşamasına geçer; keşif iş emri Başlangıç Kontrolünde kalırsa kılavuzun dikkat notu uygulanır (TOD Başlanabilir, firma İş Tamamlandı).
    let r55 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Kontrol', gerekce: 'Onarım tamamlandı' });
    if (r55.statusCode === 409 && (await ieDurum(S.kesifIE!)) === 'Başlangıç Kontrolünde') {
      ok(await o.ist('POST', `/api/is-emri/${S.kesifIE}/baslangic`, t, { sonuc: 'Başlanabilir', onKosul: ON_KOSUL.filter((x) => x !== 'Absorban ve Bariyer Mevcut') }), '#55 keşif başlanabilir');
      ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/tamamlandi`, f), '#55 keşif tamamlandı');
      r55 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Kontrol', gerekce: 'Onarım tamamlandı' });
    }
    beklenen(55, r55.statusCode === 200, `Kontrol aşamasına geçilemedi (${r55.statusCode} ${r55.body.slice(0, 200)})`);
    await onizlemeTemiz('D');
  });

  it('E. Kontrol ve Teslim (adım 56–63)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const h = await gir('hud');
    // 56. Test gerekmiyor (kılavuz: "gerekiyorsa"); açılmaz.
    // 57. TOD kontrol listesini açar ve doldurur; HUD (Kalite Uzmanı) onaylar → Tamamlandı.
    const kl = await o.ist('POST', `/api/dosya/${S.dosya}/kontrol-listesi`, t, { kod: 'KL-TEK-001' });
    if (beklenen(57, kl.statusCode === 200, `kontrol listesi açılamadı (${kl.statusCode} ${kl.body.slice(0, 200)})`)) {
      const { kimlik, maddeler } = kl.json() as { kimlik: string; maddeler: string[] };
      const kanit = await o.belge(S.dosya!, 'tod', 'Kontrol Kanıtı');
      for (const m of maddeler) ok(await o.ist('POST', `/api/kontrol-listesi/${kimlik}/madde`, t, { madde: m, sonuc: 'Evet', kanit }), '#57 madde');
      beklenen(57, (await o.ist('POST', `/api/kontrol-listesi/${kimlik}/tamamla`, t, {})).statusCode !== 200, 'listeyi açan TOD kendi listesini onaylayabildi');
      const r = await o.ist('POST', `/api/kontrol-listesi/${kimlik}/tamamla`, h, {});
      beklenen(57, r.statusCode === 200, `HUD kontrol listesini onaylayamadı (${r.statusCode} ${r.body.slice(0, 200)})`);
    }
    // 58. GMY garanti kararını kaydeder (12 ay).
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/garanti`, g, { tanimli: true, sureAy: 12, kapsam: 'Laminasyon ve jelkot onarımı işçiliği' }), '#58');
    // 59. TOD (Teknik Müdür) nihai kabul verir.
    const r59 = await o.ist('POST', `/api/dosya/${S.dosya}/nihai-kabul`, t, {});
    beklenen(59, r59.statusCode === 200, `nihai kabul verilemedi (${r59.statusCode} ${r59.body.slice(0, 200)})`);
    // 60. GMY Teslim aşamasına geçer.
    const r60 = await o.ist('POST', `/api/dosya/${S.dosya}/asama`, g, { asama: 'Teslim', gerekce: 'Kontroller tamamlandı' });
    beklenen(60, r60.statusCode === 200, `Teslim aşamasına geçilemedi (${r60.statusCode} ${r60.body.slice(0, 200)})`);
    // 61. Teslim süresi değerlendirmesi (Uzama Yok), yetkili alıcı doğrulaması (Portal Hesabı), Teslime Hazır Bildir.
    const r61a = await o.ist('POST', `/api/dosya/${S.dosya}/teslim-sure`, g, { sonuc: 'Uzama Yok' });
    beklenen(61, r61a.statusCode === 200, `teslim süresi değerlendirmesi kaydedilemedi (${r61a.statusCode} ${r61a.body.slice(0, 200)})`);
    const sahibi = (await o.sup.query(`SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [S.dosya])).rows[0].kimlik;
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslim-alici-dogrula`, g, { alici: sahibi, yontem: 'Portal Hesabı' }), '#61 alıcı');
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslime-hazir`, g), '#61 teslime hazır');
    // 62. GMY teslimi başlatır (teslim eden Teknik Uzman TOD) → Onay Bekliyor.
    const r62 = await o.ist('POST', `/api/dosya/${S.dosya}/teslim`, g, {});
    beklenen(62, r62.statusCode === 200, `teslim başlatılamadı (${r62.statusCode} ${r62.body.slice(0, 200)})`);
    const teslim = async () => (await o.sup.query(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0]?.durum as string | undefined;
    beklenen(62, (await teslim()) === 'Onay Bekliyor', `teslim kaydı ${await teslim()} (kılavuz: Onay Bekliyor)`);
    // 63. Yat sahibi teslimi e-posta koduyla onaylar (Teslim Kararı: Kabul) → Teslim Edildi.
    await portalOnay(63, 'ONY-27', 'Teslim Tutanağı', { form: { teslimKarar: 'Kabul' } });
    beklenen(63, (await teslim()) === 'Teslim Edildi', `teslim kaydı ${await teslim()} (kılavuz: Teslim Edildi)`);
    await onizlemeTemiz('E');
  });

  it('F. Kapanış (adım 64–75)', async () => {
    const g = await gir('gmy'); const h = await gir('hud'); const f = await firmaGir();
    const kontrol = { yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, yazismaBeyani: true };
    // Teslimden doğan görevler sahiplerince tamamlanır (açık görevle kapanış kontrolü geçmez).
    for (const x of (await o.sup.query(`SELECT kimlik FROM is_karti WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [S.dosya])).rows) { const kim = await kartKimde(x.kimlik); if (kim[0]) await o.ist('POST', `/api/is/${x.kimlik}/karar`, await gir(kim[0]), { karar: 'Tamamlandı' }); }
    // 64. GMY teknik kapanışı onaya gönderir; Operasyon Müdürü makamı hazırlayan GMY'de olduğu için kart TOD'a çıkar.
    const r64 = await o.ist('POST', `/api/dosya/${S.dosya}/kapanis`, g, { ...kontrol, cikis: 'Teknik Kapalı' });
    if (!beklenen(64, r64.statusCode === 200, `teknik kapanış onaya gönderilemedi (${r64.statusCode} ${r64.body.slice(0, 300)})`)) throw new Error('teknik kapanış');
    const k65 = await kartDusmeli(65, 'Dosya Kapanışı', r64.json().kimlik, ['tod'], 'Teknik Kapalı Onayı');
    // 65. TOD onaylar → Teknik Kapalı.
    if (k65) await karar(65, k65.kimlik, 'tod', 'Onayla', 'Teknik Kapalı');
    beklenen(65, (await dosyaDurumu()).statu === 'Teknik Kapalı', `dosya ${(await dosyaDurumu()).statu} (kılavuz: Teknik Kapalı)`);
    // 66. Zamanlanmış iş Nihai Kapanış Özeti kartını ve Kalite Uzmanının performans görevini açar; özet onayı TOD'a çıkar.
    await (await import('../src/kapanis_ek.js')).kapanisSonrasiIsle(o.db, 'http://x');
    const k66 = await kartDusmeli(66, 'Nihai Kapanış Özeti', S.dosya, ['tod'], 'Nihai Kapanış Özeti');
    if (k66) await karar(66, k66.kimlik, 'tod', 'Onayla', 'Nihai Kapanış Özeti');
    // 67. GMY kapanış e-postasını iki teyitle sigortaya gönderir.
    const sg67 = await kartDusmeli(67, 'Sigortaya Gönderim Teyidi', undefined, ['gmy'], 'Kapanış · Sigortaya Gönderim Teyidi', S.dosyaNo);
    if (sg67) await sigortaTeyit(67, sg67, 'gmy', 'kapanış e-postası');
    // 68. HUD proformayı hazırlar; TİD onaylar; HUD muhasebeye gönderir.
    const p = await o.ist('POST', `/api/teklif/${S.teklif}/proforma`, h);
    if (!beklenen(68, p.statusCode === 200, `proforma hazırlanamadı (${p.statusCode} ${p.body.slice(0, 200)})`)) throw new Error('proforma');
    S.proforma = p.json().kimlik;
    const k68 = await kartDusmeli(68, 'Proforma', S.proforma, ['tid'], 'Proforma Onayı');
    if (k68) await karar(68, k68.kimlik, 'tid', 'Onayla', 'Proforma');
    ok(await o.ist('POST', `/api/fatura/${S.proforma}/muhasebeye`, h), '#68 muhasebeye');
    // 69. HUD muhasebecinin kestiği faturanın bilgisini ve sigortanın havale tahsilatını kaydeder → Tahsil Edildi.
    const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const kur = 38.5;
    const pdf = await o.belge(S.dosya!, 'hud', 'Fatura PDF'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, S.proforma]); // fatura PDF'i Ödeme ve Fatura bölümünden faturaya yüklenir
    ok(await o.ist('POST', `/api/fatura/${S.proforma}/bilgi`, h, { no: 'GIB2026000000001', tarih: bugunT, kur, kurTarihi: new Date(Date.parse(bugunT) - 86_400_000).toISOString().slice(0, 10), pdf }), '#69 fatura');
    const kalan = Number((await o.sup.query(`SELECT toplam_eur - tahsil_edilen_eur k FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma])).rows[0].k);
    const th = ok(await o.ist('POST', '/api/tahsilat', h, { fatura: S.proforma, tarih: bugunT, kanal: 'Havale', tutar: kalan }), '#69 tahsilat');
    beklenen(69, th.durum === 'Tahsil Edildi', `fatura ${th.durum} (kılavuz: Tahsil Edildi)`);
    beklenen(69, (await o.sup.query(`SELECT 1 FROM bildirim n JOIN kullanici_hesabi u ON u.kimlik = n.kullanici_ref WHERE u.e_posta = 'firma@deneme.yatonet.local' AND n.baslik ILIKE '%Fatura Düzenleme%'`)).rowCount! > 0, 'firmaya Fatura Düzenleme Bildirimi gitmedi');
    // DNT-23: firma portalında Sıradaki Adım "Fatura Bilgisi"ni gösterir; iş emri ayrıntısındaki hakedişte bildirimin tarihi ve kuru yazılıdır.
    beklenen(69, ((await o.ist('GET', '/api/firma-portal/bekleyenler', f)).json() as { tur: string; isEmri: string | null }[]).some((x) => x.tur === 'Fatura Bilgisi' && x.isEmri === S.onarimIE), 'firma ana sayfasında Fatura Bilgisi bekleyeni yok');
    { const hk = ((await o.ist('GET', `/api/firma-portal/is-emri/${S.onarimIE}`, f)).json().hakedisler ?? []) as { kimlik: string; faturaBildirimi: { tarih: string; kur: number } | null }[];
      const fb = hk.find((x) => x.kimlik === S.hakedis)?.faturaBildirimi; beklenen(69, fb?.tarih === bugunT && fb.kur === kur, `firma portalında hakedişin bildirim tarihi ve kuru yok (${JSON.stringify(fb)})`); }
    // Firma faturasını bildirimdeki tarihle girer; kur firmadan alınmaz, bildirimdeki kur yazılır (EKSD-10, DNT-22b).
    const ff69 = ok(await o.ist('POST', `/api/firma-portal/hakedis/${S.hakedis}/fatura`, f, { no: 'FRM2026000000001', tarih: bugunT }), '#69 firma faturası');
    beklenen(69, ff69.kur === kur && Number((await o.sup.query(`SELECT firma_fatura_kuru FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].firma_fatura_kuru) === kur, `firma faturasının kuru bildirimdeki kur değil (${ff69.kur})`);
    // 70. GMY (Muhasebe ve Finans Uzmanı) ödeme talimatı hazırlar; TİD onaylar.
    const r70 = await o.ist('POST', `/api/hakedis/${S.hakedis}/odeme-talimati`, g);
    if (!beklenen(70, r70.statusCode === 200, `GMY ödeme talimatı hazırlayamadı (${r70.statusCode} ${r70.body.slice(0, 200)})`)) throw new Error('talimat');
    S.talimat = r70.json().kimlik;
    const k70 = await kartDusmeli(70, 'Firma Ödeme Talimatı', S.talimat, ['tid'], 'Ödeme Talimatı');
    if (k70) await karar(70, k70.kimlik, 'tid', 'Onayla', 'Ödeme Talimatı');
    const tal = async () => (await o.sup.query(`SELECT durum FROM odeme_talimati WHERE kimlik = $1`, [S.talimat])).rows[0].durum as string;
    beklenen(70, (await tal()) === 'Onaylandı', `talimat ${await tal()} (kılavuz: ödemeye hazır)`);
    // 71. Plan tarihi gelmediği için HUD acil istisna ister; TİD Onaya Gönder, GMY Onayla; HUD banka referansıyla Ödendi kaydeder.
    const r71 = await o.ist('POST', `/api/odeme-talimati/${S.talimat}/acil`, h, { gerekce: 'Firma nakit ihtiyacı; deneme' });
    if (beklenen(71, r71.statusCode === 200, `acil istisna istenemedi (${r71.statusCode} ${r71.body.slice(0, 200)})`)) {
      const k71 = await kartDusmeli(71, 'Acil Ödeme İstisnası', S.talimat, ['tid'], 'Acil Ödeme İstisnası (TİD)');
      if (k71 && await karar(71, k71.kimlik, 'tid', 'Onaya Gönder', 'Acil Ödeme İstisnası')) {
        beklenen(71, JSON.stringify(await kartKimde(k71.kimlik)) === JSON.stringify(['gmy']), `acil istisna TİD'den sonra ${(await kartKimde(k71.kimlik)).join(', ')} kişisinde (kılavuz: gmy)`);
        await karar(71, k71.kimlik, 'gmy', 'Onayla', 'Acil Ödeme İstisnası');
      }
    }
    beklenen(71, (await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, g, { referans: 'BNK-DENEME-0' })).statusCode !== 200, 'talimatı hazırlayan GMY ödemeyi kaydedebildi');
    const r71b = await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, h, { referans: 'BNK-DENEME-1' });
    beklenen(71, r71b.statusCode === 200, `HUD ödemeyi kaydedemedi (${r71b.statusCode} ${r71b.body.slice(0, 200)})`);
    beklenen(71, (await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].statu === 'Ödendi', 'hakediş Ödendi olmadı');
    // 72. GMY dosyayı kapatır (Tamamlandı, arşive hazır); TOD onaylar → Kapalı; Garanti İzleme kartı GMY'de.
    const r72 = await o.ist('POST', `/api/dosya/${S.dosya}/kapanis`, g, { ...kontrol, arsiv: true, cikis: 'Kapalı', neden: 'Tamamlandı' });
    if (beklenen(72, r72.statusCode === 200, `kapanış onaya gönderilemedi (${r72.statusCode} ${r72.body.slice(0, 300)})`)) {
      const k72 = await kartDusmeli(72, 'Dosya Kapanışı', r72.json().kimlik, ['tod'], 'Kapalı Onayı');
      if (k72) await karar(72, k72.kimlik, 'tod', 'Onayla', 'Kapalı');
    }
    beklenen(72, (await dosyaDurumu()).statu === 'Kapalı', `dosya ${(await dosyaDurumu()).statu} (kılavuz: Kapalı)`);
    await kartDusmeli(72, 'Garanti İzleme', S.dosya, ['gmy'], 'Garanti İzleme');
    // 73. HUD (Kalite Uzmanı) performans değerlendirmesini gönderir; B sınıfı, kritik uygunsuzluk yok → kendiliğinden onaylanır.
    await kartDusmeli(73, 'Dosya Performans Değerlendirmesi', S.dosya, ['hud'], 'Dosya Performans Değerlendirmesi görevi');
    const r73 = await o.ist('POST', `/api/dosya/${S.dosya}/performans`, h, { sapma: 'Sapma yok', sinif: 'Yok', bulgular: 'Bulgu yok', etki: 'Olumlu' });
    beklenen(73, r73.statusCode === 200, `performans değerlendirmesi gönderilemedi (${r73.statusCode} ${r73.body.slice(0, 200)})`);
    beklenen(73, (await o.sup.query(`SELECT durum FROM dosya_performans WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.durum === 'Onaylandı', 'performans değerlendirmesi kendiliğinden onaylanmadı');
    // 74. Düşük puan yok; SPD'ye memnuniyet görüşmesi görevi düşmez.
    beklenen(74, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE baslik LIKE '%' || $1 || '%' AND baslik LIKE '%Memnuniyet Görüşmesi%'`, [S.dosyaNo])).rowCount, 'düşük puan yokken memnuniyet görüşmesi görevi açıldı');
    // 75. GMY arşive devreder.
    const r75 = await o.ist('POST', `/api/dosya/${S.dosya}/arsivle`, g, { bilgiIadesi: 'Üçüncü Taraf Bilgisi Yok' });
    beklenen(75, r75.statusCode === 200, `arşive devredilemedi (${r75.statusCode} ${r75.body.slice(0, 200)})`);
    await onizlemeTemiz('F');
    // Önizleme hesabı kart üzerinde karar veremez (kılavuz: adımların hiçbiri önizleme hesabıyla yapılmaz).
    const bekleyen = (await o.sup.query(`SELECT k.kimlik, r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.durum = 'Bekliyor' AND k.kategori = 'onay' LIMIT 1`)).rows[0];
    if (bekleyen) { const p = onizleme.find((x) => x.e === onizlemeEpostasi(bekleyen.rol_adi)); if (p) beklenen(0, (await o.ist('POST', `/api/is/${bekleyen.kimlik}/karar`, p.c, { karar: 'Onayla' })).statusCode !== 200, `önizleme hesabı (${p.e}) onay kartında karar verebildi`); }
  });

  it('sapmalar bilinen listeyle aynıdır', () => {
    console.log(`DNT-21 kılavuz sapmaları (${SAPMA.length}):\n${SAPMA.join('\n')}`);
    expect(SAPMA).toEqual(BILINEN_SAPMALAR);
  });
});
