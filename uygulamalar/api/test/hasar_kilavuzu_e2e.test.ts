// DNT-21 (CEO 24.12.2026): sigortalı hasar dosyası kılavuzunun (hasar_kilavuzu_sade.html, 77 adım, 6 aşama; R01 deneme kişi dağılımı) API üzerinden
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
  // 24.12.2026: #0 (ONZ-K1) ve #67 (KAP-K1) program tarafında, #36, #42 ve #54 kılavuzun 77 adımlık sürümüyle (ruhsat yükleme, Sonrası fotoğrafı ve kanıt bağlama, TOD → TİD) giderildi.
];

let o: Ortam;
const SAPMA: string[] = [];
const K: Record<string, string> = {}; // kişi → kullanıcı kimliği
let onizleme: { e: string; kimlik: string; c: string }[] = [];
let firmaGizli = '';
const ses: Record<string, string> = {};
const S: { ticari?: string; talep?: string; talepNo?: string; dosya?: string; dosyaNo?: string; firma?: string; tedarikci?: string; kesifIE?: string; kesif?: string; rapor?: string; cetvel?: string; firmaTeklifi?: string; teklif?: string; onarimIE?: string; kalitePlani?: string; hakedis?: string; proforma?: string; talimat?: string } = {};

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
/** Dış Gönderim Teyidi kartı: kart beklenen kişide; Birinci Teyit ve İkinci Teyit aynı kişi tarafından verilir. */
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
    // 3–5, 7, 12 (F3, CEO 26.12.2026): ihbar tek ekranda kontrol edilip açılır. Benzer dosya olmadığından mükerrerlik sorulmaz (program kendiliğinden "Mükerrer değil" yazar);
    // yetki doğrulamasının dayanağı, açılış kararı, sigorta hasar dosya numarası, yat bilgileri ve sigorta eksperi aynı formda, tek "Dosyayı Aç" düğmesiyle.
    const iv = ok(await o.ist('GET', `/api/ihbar/${S.talep}`, g), '#3');
    beklenen(3, iv.adaylar.length === 0 && iv.mukerrerKendiliginden === true, 'benzer dosya yokken mükerrerlik kendiliğinden tamamlanmıyor');
    const mm = (await o.sup.query(`SELECT kimlik FROM yat_marka_model ORDER BY kimlik LIMIT 1`)).rows[0]?.kimlik as string | undefined;
    const a = ok(await o.ist('POST', `/api/ihbar/${S.talep}/acilis`, g, { karar: 'Kabul', garantiliEkipman: false, ozet: 'İskele borda çarpma hasarı; sigortalı onarım dosyası açıldı.', musteriTuru: 'Sigorta Şirketi', hizmetTuru: 'Hasar onarımı', sigortaci: SIGORTA, hasarNo: 'H-2026-001',
      dayanak: 'Ruhsattaki ad ile ihbar eden aynı; portal hesabından bildirildi',
      yat: { ...(mm ? { markaModelId: mm } : { markaDiger: 'Deneme Marka', modelDiger: 'Deneme Model' }), boy: 14.5, govde: 'Fiber', tahrik: 'Çift dizel, şaft', kaynak: 'Ruhsat' },
      eksper: { ad: 'Deneme Eksper', eposta: 'eksper@deneme.yatonet.local' } }), '#5');
    S.dosya = a.kimlik; S.dosyaNo = a.dosyaNo;
    const tp = (await o.sup.query(`SELECT statu, mukerrerlik_sonucu, ihbar_yetki_durumu FROM talep WHERE kimlik = $1`, [S.talep])).rows[0];
    beklenen(3, tp.mukerrerlik_sonucu === 'Mükerrer değil', `mükerrerlik sonucu ${tp.mukerrerlik_sonucu}`);
    beklenen(3, Boolean((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Mükerrerlik Kontrolü' AND nesne_kimligi = $1 AND gerekce = 'Kendiliğinden: benzer dosya yok'`, [S.talep])).rowCount), 'mükerrerlik iz kaydında "Kendiliğinden: benzer dosya yok" yok');
    beklenen(4, tp.ihbar_yetki_durumu === 'Doğrulandı', `yetki durumu ${tp.ihbar_yetki_durumu}`);
    beklenen(5, S.dosyaNo === S.talepNo, `dosya numarası talep numarasıyla aynı değil (${S.dosyaNo} / ${S.talepNo})`);
    beklenen(5, (await dosyaDurumu()).statu === 'Açılış Kontrolünde', `dosya durumu ${(await dosyaDurumu()).statu}`);
    beklenen(7, (await o.sup.query(`SELECT gecici_kayit FROM yat WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [S.dosya])).rows[0].gecici_kayit === false, 'mükerrerlik kontrolü ve yat kimliği tamamlandığı hâlde Geçici Yat Kaydı kalkmadı (DNT-22a)');
    // Kalıp ölçüleri (GMO tarifeli kalemler için; kılavuzun açılış adımı değildir) Dosya sayfasından girilir.
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/yat-bilgisi`, g, { genislik: 4.2, derinlik: 1.1 }), '#7 kalıp ölçüleri');
    // 12. Sigorta eksperi açılışta eklendi; hesabı vardı, davet açılmadı, görevlendirme bildirimi gitti.
    const ek = (await o.sup.query(`SELECT t.kullanici_ref, h.e_posta FROM dosya_tarafi t JOIN kullanici_hesabi h ON h.kimlik = t.kullanici_ref WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Eksper' AND t.aktif`, [S.dosya])).rows;
    beklenen(12, ek.length === 1 && ek[0].e_posta === 'eksper@deneme.yatonet.local', 'açılışta girilen eksper dosyaya eklenmedi');
    beklenen(12, !(await o.sup.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = 'eksper@deneme.yatonet.local' AND kimlik <> $1`, [ek[0]?.kullanici_ref ?? ''])).rowCount, 'eksper için yeni hesap açıldı (hesabı vardı)');
    // F3: tek "Dosya Ekibini Ata" kartı Operasyon Müdürü rolünün asıl sahibine (GMY) düşer; ayrı teknik atama kartı açılmaz.
    await kartDusmeli(5, 'Dosya Ekibi Ataması', S.dosya, ['gmy'], 'Dosya Ekibini Ata');
    beklenen(5, !(await kartAl('Teknik Ekip Ataması', S.dosya)), 'F3: ayrı "Teknik Uzman ve Teknik Müdür Ata" kartı açıldı');
    // 6. Yat sahibi mülkiyet beyanını e-posta koduyla onaylar.
    await portalOnay(6, 'ONY-11', 'Mülkiyet ve Takyidat Beyanı', { form: { mulkiyet: 'Malik', takyidat: ['Yok'] } });
    // 8–9 (F3): dosya ekibi tek formda seçilir: Dosya Sorumlusu ve Operasyon Müdürü = GMY, Teknik Müdür ve Teknik Uzman = TOD. GMY kendini atayamaz; TOD'un teknik
    // atamasını GMY üst makam sıfatıyla doğrudan yapar (R01 §9). Kendini seçtiği iki rol için öneri tek onayla TOD'a gider; TOD onaylayınca dört atama birlikte kesinleşir.
    const tf = ok(await o.ist('POST', `/api/dosya/${S.dosya}/ekip-toplu`, g, { atamalar: { 'Dosya Sorumlusu': K.gmy, 'Operasyon Müdürü': K.gmy, 'Teknik Müdür': K.tod, 'Teknik Uzman': K.tod } }), '#8');
    beklenen(8, tf.durum === 'Onaya Gönderildi' && tf.makam === 'Teknik ve Operasyon Direktörü', `ekip önerisi ${tf.durum} / ${tf.makam} (beklenen: Teknik ve Operasyon Direktörü onayı)`);
    const k8 = await kartDusmeli(8, 'Dosya Ekibi Onayı', S.dosya, ['tod'], 'Dosya Ekibi Onayı');
    if (k8) await karar(9, k8.kimlik, 'tod', 'Onayla', 'Dosya Ekibi Onayı');
    const ekip = (await o.sup.query(`SELECT rol, kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [S.dosya])).rows as { rol: string; kullanici_ref: string }[];
    const kimde = (rol: string) => ekip.find((x) => x.rol === rol)?.kullanici_ref;
    beklenen(9, kimde('Dosya Sorumlusu') === K.gmy && kimde('Operasyon Müdürü') === K.gmy && kimde('Teknik Müdür') === K.tod && kimde('Teknik Uzman') === K.tod, `ekip ataması kılavuzla aynı değil (${JSON.stringify(ekip)})`);
    const d9 = await dosyaDurumu();
    beklenen(9, d9.statu === 'Aktif' && d9.asama === 'Keşif', `dosya ${d9.statu} / ${d9.asama} (kılavuz: Aktif / Keşif)`);
    await kartDusmeli(9, 'Keşif Talebi Hazır', S.dosya, ['tod'], 'Keşif Talebi Hazır'); // İSE-1: keşif iş emrini Teknik Müdür (TOD) verir
    for (const x of (await o.sup.query(`SELECT kimlik, sahip_kullanici_ref FROM is_karti WHERE tur = 'Yat Değeri Görüşü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [S.dosya])).rows) {
      const kim = await kartKimde(x.kimlik);
      beklenen(9, JSON.stringify(kim) === JSON.stringify(['gmy']), `Yat Değeri kartı ${kim.join(', ') || 'kimsede'} görünüyor (YDG-2: yalnız Operasyon Müdürü GMY)`);
    }
    beklenen(9, (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Yat Değeri Görüşü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [S.dosya])).rows[0].n === 1, 'Yat Değeri kartı yalnız Operasyon Müdürü (GMY) için açılmadı (YDG-2)');
    // 10. Yat değeri (YDG-2, CEO 29.12.2026): yalnız Operasyon Müdürü (GMY) dayanağıyla girer → hemen Kesin; Teknik Müdür (TOD) giremez.
    beklenen(10, (await o.ist('POST', `/api/dosya/${S.dosya}/yat-degeri`, await gir('tod'), { deger: 450000, dayanak: 'Benzer yat piyasa değeri' })).statusCode === 403, 'Teknik Müdür yat değeri girebildi (YDG-2)');
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/yat-degeri`, await gir('gmy'), { deger: 450000, dayanak: 'Benzer yat piyasa değeri' }), '#10 gmy');
    beklenen(10, (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Yat Değeri Görüşü' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [S.dosya])).rows[0].n === 0, 'Yat Değeri kartı kesinleşince kapanmadı');
    beklenen(10, (await o.sup.query(`SELECT durum FROM dosya_yat_degeri WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.durum === 'Kesin', 'yat değeri Kesin olmadı');
    // 11. Hasar dosya numarası girilmiş (açılışta); Dosya Sorumlusu kaydedebilir. Eksik bilgi kartları (varsa) atamayla Dosya Sorumlusuna geçmiştir.
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/hasar-no`, g, { no: 'H-2026-001' }), '#11');
    for (const x of (await o.sup.query(`SELECT kimlik, tur, baslik FROM is_karti WHERE durum = 'Bekliyor' AND tur IN ('Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi', 'Eksik Bilgi') AND (nesne_kimligi = $1 OR nesne_kimligi = (SELECT yat_ref::text FROM dosya WHERE kimlik::text = $1))`, [S.dosya])).rows) {
      const kim = await kartKimde(x.kimlik); beklenen(11, JSON.stringify(kim) === JSON.stringify(['gmy']), `eksik bilgi kartı "${x.baslik}" ${kim.join(', ') || 'kimsede'} görünüyor (kılavuz: Dosya Sorumlusu GMY)`);
    }
    // F3: açılışta yat bilgileri girildiğinden dosya sayfasında "Eksik yat bilgisi" satırı yoktur.
    beklenen(11, ((await o.ist('GET', `/api/dosya/${S.dosya}`, g)).json().eksikYat ?? []).length === 0, 'yat bilgileri girildiği hâlde dosya sayfasında eksik yat bilgisi satırı var');
    await onizlemeTemiz('A');
  });

  it('B. Keşif (adım 13–30)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const f = await firmaGir();
    // 13. Keşif iş emri: İSE-1 (CEO 29.12.2026) Teknik Müdür (TOD), mali limit 0 → onaya gitmez. F2b (CEO 26.12.2026): iş emri firmaya kendiliğinden gider (Firmaya Gönder görevi yoktur).
    beklenen(13, (await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, g, { tur: 'KN', firma: S.firma, yer: 'Göcek Marina', kapsam: 'Keşif', bedel: 0 })).statusCode === 403, 'İSE-1: Operasyon Müdürü (GMY) iş emri çıkarabildi');
    const kn = ok(await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, t, { tur: 'KN', firma: S.firma, secimGerekcesi: 'Bölgede yetkin ve uygun', yer: 'Göcek Marina', kapsam: 'İskele borda çarpma hasarının keşfi', bedel: 0 }), '#13');
    S.kesifIE = kn.kimlik;
    beklenen(13, !(await kartAl('İş Emri', S.kesifIE)), 'mali limiti 0 olan keşif iş emri onaya gitti');
    beklenen(13, !(await kartAl('Firmaya Gönder', S.kesifIE)), 'F2b: Firmaya Gönder görevi açıldı (iş emri firmaya kendiliğinden gitmeli)');
    const ieDurum = async (id: string) => (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0].statu as string;
    beklenen(13, (await ieDurum(S.kesifIE!)) === 'Kabul Bekliyor', `keşif iş emri ${await ieDurum(S.kesifIE!)} (F2b: Kabul Bekliyor)`);
    // 14. Mali limit 0 olduğundan keşif iş emri onayı yoktur (atlanır).
    // 15. Muhasebe ve Finans Uzmanı: program görevdeki uzmanlardan en az açık dosyalıyı atar (F2b, AÇ-3); uygun uzman yoksa TİD Atama Bekleyenler listesinden HUD'u atar.
    const ts15 = (await o.sup.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].ticari_sorumlu_ref as string | null;
    // AÇ-3 (CEO 26.12.2026): R01 deneme dağılımında GMY ve HUD ikiz görevle uzmandır; ikisinin de açık dosyası yokken eşitlikte ad sırası belirler (kılavuzun HUD'u elle
    // ataması yerine program atar). Atanan kişi sonraki ticari adımların (27. Fiyat Teklifi Hazırla) kart sahibidir.
    if (ts15) { beklenen(15, [K.gmy, K.hud].includes(ts15), 'Muhasebe ve Finans Uzmanı kendiliğinden atandı ama görevdeki uzmanlardan biri değil'); S.ticari = ts15 === K.gmy ? 'gmy' : 'hud';
      beklenen(15, Boolean((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Muhasebe ve Finans Uzmanı Kendiliğinden Atandı' AND nesne_kimligi = $1 AND gerekce LIKE 'Kendiliğinden (en az açık dosya)%'`, [S.dosya])).rowCount), 'kendiliğinden atama iz kaydında gerekçe yok'); }
    else {
      await kartDusmeli(15, 'Muhasebe ve Finans Uzmanı Ataması', S.dosya, ['tid'], 'Muhasebe ve Finans Uzmanı Ataması');
      const ti = await gir('tid');
      beklenen(15, ((await o.ist('GET', '/api/ticari-atama', ti)).json().bekleyenler ?? []).some((x: { kimlik: string }) => x.kimlik === S.dosya), 'dosya Atama Bekleyenler listesinde değil');
      ok(await o.ist('POST', `/api/dosya/${S.dosya}/ticari-sorumlu`, ti, { kullanici: K.hud }), '#15'); S.ticari = 'hud';
    }
    // 16. F2b: Dosya Sorumlusunun "Keşif iş emrini firmaya gönder" adımı akıştan çıktı (13. adımda gönderildi).
    // 17. Firma doğrulayıcı koduyla kabul eder ve keşif tarihini aynı ekranda girer → Başlangıç Kontrolünde.
    const yarin = new Date(Date.now() + 86_400_000); yarin.setUTCSeconds(0, 0);
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: yarin.toISOString() }), '#17');
    beklenen(17, (await ieDurum(S.kesifIE!)) === 'Başlangıç Kontrolünde', `keşif iş emri ${await ieDurum(S.kesifIE!)} (kılavuz: Başlangıç Kontrolünde)`);
    // 18. F2b: "Keşfi planla" firma kabulüne birleşti; plan firmanın girdiği tarihle kurulur, Teknik Müdür onayı adımı yoktur.
    const ks = (await o.sup.query(`SELECT kimlik, plan_onay_zamani, planlanan_baslangic FROM kesif WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0];
    if (!beklenen(18, Boolean(ks), 'F2b: firmanın girdiği keşif tarihiyle keşif planı kurulmadı')) throw new Error('keşif planı');
    S.kesif = ks.kimlik;
    beklenen(18, new Date(ks.planlanan_baslangic).getTime() === yarin.getTime(), 'keşif planının tarihi firmanın girdiği tarih değil');
    beklenen(18, !(await kartAl('Keşif Planı Onayı', S.kesif)), 'F2b: Keşif Planı Onayı kartı açıldı');
    // 19. Randevu sigortaya iki teyitle bildirilir (iki teyidi aynı kişi, GMY); F2b bu adıma dokunmaz, randevu firmanın girdiği tarihten gelir.
    const sg19 = await kartDusmeli(19, 'Dış Gönderim Teyidi', undefined, ['gmy'], 'Keşif · Dış Gönderim Teyidi', S.dosyaNo);
    if (sg19) await sigortaTeyit(19, sg19, 'gmy', 'randevu');
    // 20. F2b: Teknik Müdürün "Keşif planını onayla" adımı kalktı; plan onaylı kurulur.
    beklenen(20, Boolean(ks.plan_onay_zamani), 'F2b: keşif planı onaylı kurulmadı');
    // 21. TOD (Teknik Uzman) isteğe bağlı olarak hasar haritası, bulgu, fotoğraf ve ölçüm kaydeder (fotoğraflar uygulama içi kamera kısayoluyla).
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
    await kartDusmeli(27, 'Fiyat Teklifi Hazırla', S.cetvel, [S.ticari ?? 'hud'], 'Fiyat Teklifi Hazırla'); // AÇ-3: dosyanın Muhasebe ve Finans Uzmanı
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

  it('C. Teklif ve Sigorta Onayı (adım 31–39)', async () => {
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
    const sg35 = await kartDusmeli(35, 'Dış Gönderim Teyidi', r35.gonderim, ['gmy'], 'Teklif · Dış Gönderim Teyidi');
    if (sg35) await sigortaTeyit(35, sg35, 'gmy', 'teklif');
    beklenen(35, (await teklifDurumu()).statu === 'Gönderildi', `teklif ${(await teklifDurumu()).statu} (kılavuz: Gönderildi)`);
    beklenen(35, !(await kartAl('Müşteriye Gönder', S.teklif)), 'Müşteriye Gönder kartı kapanmadı');
    // 36. F2b: gönderim tamamlanınca dosya kendiliğinden Onay aşamasına geçer; ruhsat ve kimlik eksikliği geçişi engellemez (RK2-A: kart değil, dosya sayfasında Eksik belge satırı).
    beklenen(36, (await dosyaDurumu()).asama === 'Onay', `F2b: teklif gönderilince dosya ${(await dosyaDurumu()).asama} aşamasında kaldı (beklenen: Onay; kapı: ${((await kartAl('Aşama Kapısı Eksiği', S.dosya)) as unknown as { ozet?: string } | undefined)?.ozet ?? '—'})`);
    // 37. GMY (Dosya Sorumlusu) dosya sayfasındaki "Eksik belge" satırından (Belgelere Git) yatın Ruhsat / Tonilato belgesini yükler (YG-1439, RK2-A); elle aşama geçişi yoktur.
    await o.belge(S.dosya!, 'gmy', 'Ruhsat', 'pdf');
    // 38. Sigorta kullanıcısı portalda tüm kalemleri onaylar → dosya kendiliğinden Uygulama.
    const sc = await o.gir('sigorta');
    beklenen(38, ((await o.ist('GET', '/api/sigorta/ana', sc)).json().dosyalar ?? []).some((x: { kimlik: string }) => x.kimlik === S.dosya), 'sigorta kullanıcısı dosyayı göremiyor');
    const siralar = (await o.sup.query(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [S.teklif])).rows.map((r) => r.sira_no as number);
    const r37 = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, sc, { siralar });
    beklenen(38, r37.statusCode === 200, `sigorta onayı verilemedi (${r37.statusCode} ${r37.body.slice(0, 200)})`);
    beklenen(38, (await teklifDurumu()).karar === 'Tam Onay', `teklif kararı ${(await teklifDurumu()).karar}`);
    beklenen(38, (await dosyaDurumu()).asama === 'Uygulama', `dosya aşaması ${(await dosyaDurumu()).asama} (kılavuz: Uygulama)`);
    // 39. Sigortalı ve 20.000,00 EUR altı: avans alınmaz; avans görevi açılmaz.
    beklenen(39, !(await kartAl('Avans Talebi Hazırla', S.teklif)), 'avans gerekmeyen teklifte Avans Talebi Hazırla kartı açıldı');
    await onizlemeTemiz('C');
  });

  it('D. Onarım (adım 40–56)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const h = await gir('hud'); const f = await firmaGir();
    const ieDurum = async (id: string) => (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0].statu as string;
    // 40. TOD (Teknik Uzman) kalite planını hazırlar (B sınıfı); onay GMY'ye çıkar.
    const kp = await o.ist('POST', `/api/dosya/${S.dosya}/kalite-plani`, t, { sinif: 'B', ozet: 'İskele borda laminasyon ve jelkot onarımı', risk: 'Orta', teknikKaynak: 'Üretici onarım kılavuzu, ISO 12215', gereklilikler: [{ gereklilik: 'Laminasyon katları eksiksiz', dogrulama: 'Katman sayımı fotoğrafı' }] });
    if (!beklenen(40, kp.statusCode === 200, `kalite planı hazırlanamadı (${kp.statusCode} ${kp.body.slice(0, 200)})`)) throw new Error('kalite planı');
    S.kalitePlani = kp.json().kimlik;
    const k40 = await kartDusmeli(41, 'Kalite Planı', S.kalitePlani, ['gmy'], 'Kalite Planı Rev.0 onayı');
    // 41. GMY onaylar; HUD'a Kalite Uzmanı Ata kartı; HUD kendini seçince kart GMY'ye açılır; GMY HUD'u Kalite Uzmanı atar.
    if (k40) await karar(41, k40.kimlik, 'gmy', 'Onayla', 'Kalite Planı');
    beklenen(41, (await o.sup.query(`SELECT durum FROM kalite_plani WHERE kimlik = $1`, [S.kalitePlani])).rows[0].durum === 'Onaylı', 'kalite planı Onaylı olmadı');
    await kartDusmeli(41, 'Kalite Uzmanı Ataması', S.dosya, ['hud'], 'Kalite Uzmanı Ata');
    const r40 = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, h, { kullanici: K.hud, rol: 'Kalite Uzmanı' });
    beklenen(41, r40.statusCode === 409, `HUD kendini Kalite Uzmanı atarken ${r40.statusCode} döndü`);
    const k40b = await kartAl('Kalite Uzmanı Ataması', S.dosya, 'Üst Makam');
    if (beklenen(41, Boolean(k40b), 'Kalite Uzmanı üst makam atama kartı açılmadı')) beklenen(41, JSON.stringify(await kartKimde(k40b!.kimlik)) === JSON.stringify(['gmy']), `Kalite Uzmanı üst makam kartı ${(await kartKimde(k40b!.kimlik)).join(', ')} kişisinde`);
    const a40 = await o.ist('POST', `/api/dosya/${S.dosya}/ekip`, g, { kullanici: K.hud, rol: 'Kalite Uzmanı' });
    beklenen(41, a40.statusCode === 200, `GMY HUD'u Kalite Uzmanı atayamadı (${a40.statusCode} ${a40.body.slice(0, 200)})`);
    beklenen(41, !(await kartAl('Kalite Uzmanı Ataması', S.dosya)), 'Kalite Uzmanı atama kartları kapanmadı');
    // 42. İSE-1: TOD (Teknik Müdür) onarım iş emrini oluşturur (paketsiz dosya; paketli dosyada iş emri onaylı tekliften kendiliğinden oluşup onaya gider, F4); bedel 5.000,00 EUR altı → İç Onayda.
    const bedel = Number((await o.sup.query(`SELECT toplam_eur FROM firma_fiyat_teklifi WHERE kimlik = $1`, [S.firmaTeklifi])).rows[0].toplam_eur);
    expect(bedel).toBeLessThan(5000);
    const on = ok(await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, await gir('tod'), { tur: 'ON', firma: S.firma, secimGerekcesi: 'Keşfi yapan firma', yer: 'Göcek Marina', kapsam: 'İskele borda laminasyon ve jelkot onarımı', teknikSonuc: 'Borda yüzeyi düzgün, laminasyon sağlam', teklif: S.teklif, bedel }), '#42');
    S.onarimIE = on.kimlik;
    beklenen(42, (await ieDurum(S.onarimIE!)) === 'İç Onayda', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: İç Onayda)`);
    // 43. Tek onay kartı (İSE-1): hazırlayan TOD; ONZ-1 A (CEO 31.12.2026): zincir TOD Onaya Gönder → TİD Onayla (son makam limite göre). Hazırlayan TOD kendi iş emrini onaya gönderemediğinden kademe görev ayrılığıyla üst makama geçer; kart önce GMY'ye
    // düşer ("Onaya Gönder"), aynı kartta TİD "Onayla" → Kabul Bekliyor. Hazırlayan kendi iş emrini onaylamaz: TOD zincirde olsaydı makam bir üst kademeye çıkardı (zinciriDuzelt).
    const k43 = await kartDusmeli(43, 'İş Emri', S.onarimIE, ['gmy'], 'İş Emri Onayı (Operasyon Müdürü GMY)');
    if (k43 && await karar(43, k43.kimlik, 'gmy', 'Onaya Gönder', 'Onarım İş Emri')) {
      beklenen(43, JSON.stringify(await kartKimde(k43.kimlik)) === JSON.stringify(['tid']), `GMY'den sonra kart ${(await kartKimde(k43.kimlik)).join(', ') || 'kimsede'} kişisinde (kılavuz: tid)`);
      await karar(43, k43.kimlik, 'tid', 'Onayla', 'Onarım İş Emri');
    }
    beklenen(43, (await ieDurum(S.onarimIE!)) === 'Kabul Bekliyor', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Kabul Bekliyor)`);
    // 44. F4: firma kodla kabul ederken 10 işe başlama ön koşulunun hepsini işaretler → iş kendiliğinden başlar (Aktif). Başlangıç toplantısı isteğe bağlıdır (kaydedilmez);
    // Teknik Uzmanın ayrı başlama kontrolü yoktur. 5.000,00 EUR altı, tek firma: Saha Koordinatörü kartı açılmaz.
    const ON_KOSUL = ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'];
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu(), onKosul: ON_KOSUL }), '#44');
    beklenen(44, (await ieDurum(S.onarimIE!)) === 'Aktif', `onarım iş emri ${await ieDurum(S.onarimIE!)} (F4: ön koşullar tamam, iş kendiliğinden Aktif)`);
    beklenen(44, !(await kartAl('İşe Başlama Kontrolü', S.onarimIE)), 'F4: ön koşullar tamamken İşe Başlama Kontrolü kartı açıldı');
    beklenen(44, !(await kartAl('Saha Koordinatörü Ataması', S.dosya)), 'Saha Koordinatörü atama kartı açıldı (kılavuz: koşullar yok)');
    // 45. ADM-4 A (CEO 27.12.2026): iş başlayınca sigortaya ayrı teslim tarihi gönderimi yoktur; tarih ilk İlerleme Özetinin sigorta metninde (adım 50) aynı çift teyitle gider.
    beklenen(45, !(await kartAl('Dış Gönderim Teyidi', undefined, 'Teslim Tarihi')), 'ADM-4: iş başlayınca ayrı teslim tarihi Dış Gönderim Teyidi kartı açıldı');
    // 47. Malzeme tedariği: bu denemede malzemeyi firma sağlar (kılavuz: "gerekiyorsa"); adım yürütülmez.
    // 48. Firma günlük saha kaydı girip günü kapatır (Saha Koordinatörü atanmadığı için Saha Düzeni zorunlu).
    const fb = async (isEmri: string, ad: string, uzanti = 'jpg') => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=Foto&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${isEmri}&kaynak=${encodeURIComponent('Sistem')}&dosya=k.${uzanti}${uzanti === 'jpg' ? '&kamera=1' : ''}`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [(await import('../src/ayarlar.js')).COOKIE_ADI]: f }, payload: uzanti === 'pdf' ? Buffer.from(`%PDF-1.4 ${Math.random()}`) : Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(Math.random()))]) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    const r47 = await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/gunluk`, f, { faaliyet: 'Hasarlı laminasyon söküldü', fotograflar: [await fb(S.onarimIE!, 'Günlük 1')], olcumler: 'Nem %12', engel: 'Yok', sonrakiPlan: 'Laminasyon', sorumlu: 'Firma ekip lideri', sahaDuzeni: 'Uygun', kapat: true });
    beklenen(48, r47.statusCode === 200, `günlük kayıt kapatılamadı (${r47.statusCode} ${r47.body.slice(0, 200)})`);
    // 49. Firma ilerleme kaydeder, TOD doğrular → ilerleme yüzdesi güncellenir.
    const kalemler = (await o.sup.query(`SELECT aciklama, miktar::float8 m FROM is_emri_kalemi WHERE is_emri_ref = $1 ORDER BY aciklama`, [S.onarimIE])).rows as { aciklama: string; m: number }[];
    let yuzde = 0;
    for (const k of kalemler) {
      const il = await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/ilerleme`, f, { kalem: k.aciklama, miktar: k.m, belge: await fb(S.onarimIE!, `İlerleme ${k.aciklama}`) });
      if (!beklenen(49, il.statusCode === 200, `firma ilerleme kaydedemedi (${il.statusCode} ${il.body.slice(0, 200)})`)) continue;
      const dg = await o.ist('POST', `/api/is-emri/${S.onarimIE}/ilerleme/${il.json().kimlik}/dogrula`, t);
      if (beklenen(49, dg.statusCode === 200, `TOD ilerlemeyi doğrulayamadı (${dg.statusCode} ${dg.body.slice(0, 200)})`)) yuzde = dg.json().ilerleme;
    }
    beklenen(49, yuzde === 100, `ilerleme %${yuzde}`);
    // 50. F4 (ADM-3 A): GMY İlerleme Özetini gönderir; sonraki adım taslağını program yazar. Özet yat sahibine gider; sigortalı dosyada aynı özet sigortaya ve eksperine
    // GMY'nin iki teyidiyle (Dış Gönderim Teyidi) gider.
    const tas = (await o.ist('GET', `/api/dosya/${S.dosya}/ilerleme-ozeti/taslak`, g)).json();
    beklenen(50, typeof tas.sonrakiAdim === 'string' && tas.sonrakiAdim.length > 0, 'F4: İlerleme Özeti taslağı yazılmadı');
    const r49 = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, g, { sonrakiAdim: tas.sonrakiAdim });
    beklenen(50, r49.statusCode === 200, `ilerleme özeti gönderilemedi (${r49.statusCode} ${r49.body.slice(0, 200)})`);
    if (beklenen(50, r49.statusCode === 200 && Boolean(r49.json().gonderim), 'F4: İlerleme Özeti sigortaya ve eksperine gönderime hazırlanmadı')) {
      const sg50 = await kartDusmeli(50, 'Dış Gönderim Teyidi', r49.json().gonderim, ['gmy'], 'İlerleme Özeti · Dış Gönderim Teyidi');
      const m50 = (await o.sup.query(`SELECT metin FROM sigorta_gonderim WHERE kimlik = $1`, [r49.json().gonderim])).rows[0]?.metin as string | undefined;
      beklenen(50, /Öngörülen teslim tarihi: \d{2}\.\d{2}\.\d{4}/.test(m50 ?? ''), 'ADM-4: ilk İlerleme Özetinin sigorta metninde öngörülen teslim tarihi yok');
      if (sg50) await sigortaTeyit(50, sg50, 'gmy', 'ilerleme özeti');
    }
    // 51. Sökülen parça eksper incelemesi için bekletilir; eksper randevu ister, GMY planlar.
    const sp = await o.ist('POST', `/api/dosya/${S.dosya}/sokulen-parca`, g, { ad: 'Hasarlı borda laminasyon parçası', isEmri: S.onarimIE });
    if (beklenen(51, sp.statusCode === 200, `sökülen parça eklenemedi (${sp.statusCode} ${sp.body.slice(0, 200)})`)) {
      const sc = await o.ist('POST', `/api/sokulen-parca/${sp.json().kimlik}/secim`, g, { secim: 'Sigorta Eksperi İncelemesi İçin Bekletme' });
      if (beklenen(51, sc.statusCode === 200, `parça seçimi yapılamadı (${sc.statusCode} ${sc.body.slice(0, 200)})`)) {
        const ek = await o.gir('eksper');
        const rv = await o.ist('POST', `/api/eksper/dosya/${S.dosya}/randevu`, ek, { zaman: new Date(Date.now() + 2 * 86_400_000).toISOString() });
        if (beklenen(51, rv.statusCode === 200, `eksper randevu talep edemedi (${rv.statusCode} ${rv.body.slice(0, 200)})`)) {
          const kr = await kartDusmeli(51, 'Eksper İnceleme Randevusu', undefined, ['gmy'], 'Parça İncelemesi Randevusu', S.dosyaNo);
          const rid = (await o.sup.query(`SELECT kimlik FROM eksper_inceleme_randevusu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0].kimlik;
          const pl = await o.ist('POST', `/api/eksper-randevu/${rid}/planla`, g, { zaman: new Date(Date.now() + 2 * 86_400_000).toISOString() });
          beklenen(51, pl.statusCode === 200, `GMY randevuyu kaydedemedi (${pl.statusCode} ${pl.body.slice(0, 200)})`);
          if (kr) beklenen(51, !(await kartAl('Eksper İnceleme Randevusu', kr.kimlik ? undefined : undefined, S.dosyaNo)), 'randevu kartı kapanmadı');
        }
      }
    }
    // 52. Ek hasar çıkmadı (adım yürütülmez).
    // 53. Firma işi bitirir ve hakediş gönderir → Tamamlandı, Doğrulama Bekliyor.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/tamamlandi`, f), '#53 tamamlandı');
    beklenen(53, (await ieDurum(S.onarimIE!)) === 'Tamamlandı', `onarım iş emri ${await ieDurum(S.onarimIE!)} (kılavuz: Tamamlandı)`);
    const hk = async () => ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/hakedis`, f, { brut: bedel, belge: await fb(S.onarimIE!, `Hakediş Kanıtı ${Math.random()}`, 'pdf') }), '#53 hakediş').kimlik as string;
    S.hakedis = await hk();
    const hDurum = async () => (await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].statu as string;
    beklenen(53, (await hDurum()) === 'Doğrulama Bekliyor', `hakediş ${await hDurum()} (kılavuz: Doğrulama Bekliyor)`);
    // 54. Dosya Sorumlusu (GMY; Saha Koordinatörü yok) doğrular: önce gerekçeyle iade, firma yeniden gönderir, sonra Doğrula.
    const k53 = await kartDusmeli(54, 'Hakediş Doğrulama', S.hakedis, ['gmy'], 'Hakediş Doğrulama');
    const iade = await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, g, { karar: 'Reddet', gerekce: 'Kanıt fotoğrafı okunmuyor; yeniden yükleyiniz.' });
    beklenen(54, iade.statusCode === 200, `hakediş gerekçeyle iade edilemedi (${iade.statusCode} ${iade.body.slice(0, 200)})`);
    beklenen(54, (await o.sup.query(`SELECT 1 FROM bildirim n JOIN kullanici_hesabi h ON h.kimlik = n.kullanici_ref WHERE h.e_posta = 'firma@deneme.yatonet.local' AND n.baslik LIKE '%Hakediş İade Edildi%'`)).rowCount === 1, 'firmaya hakediş iade bildirimi gitmedi');
    if (k53) beklenen(54, !(await kartAl('Hakediş Doğrulama', S.hakedis)), 'iade edilen hakedişin doğrulama kartı kapanmadı');
    S.hakedis = await hk(); // firma düzeltip yeniden gönderir
    const k53b = await kartDusmeli(54, 'Hakediş Doğrulama', S.hakedis, ['gmy'], 'Hakediş Doğrulama (yeniden gönderim)');
    ok(await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, g, { karar: 'Doğrula' }), '#54 doğrula');
    beklenen(54, (await hDurum()) === 'Doğrulandı', `hakediş ${await hDurum()} (kılavuz: Doğrulandı)`);
    if (k53b) beklenen(54, !(await kartAl('Hakediş Doğrulama', S.hakedis)), 'Hakediş Doğrulama kartı kapanmadı');
    // 55. TOD (Teknik Uzman) Yönlendirmeli Fotoğraf → Aşama = Sonrası: hasar bölgesinin geniş ve yakın planı (ölçek referanslı).
    for (const k of ['Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)']) ok(await o.ist('POST', `/api/dosya/${S.dosya}/gorsel`, t, { asama: 'Sonrası', kalem: k, bolge: 'P1', olcek: 'Cetvel', belge: await o.belge(S.dosya!, 'tod', `Sonrası ${k}`, 'jpg') }), '#55 sonrası');
    // TOD Kalite Planı → gereklilik satırında kanıt belgesini seçer → Karşılandı.
    for (const x of (await o.sup.query(`SELECT s.kimlik FROM gereklilik_satiri s WHERE s.plan_ref = $1`, [S.kalitePlani])).rows) ok(await o.ist('POST', `/api/gereklilik/${x.kimlik}/kanit`, t, { belge: await o.belge(S.dosya!, 'tod', 'Katman sayımı fotoğrafı', 'pdf'), durum: 'Karşılandı' }), '#55 kanıt');
    // Kılavuzun dikkat notu: paketsiz keşif iş emri Başlangıç Kontrolünde kaldıysa Kontrol aşaması kapısı açılmaz; TOD Başlanabilir, firma İş Tamamlandı der.
    if ((await ieDurum(S.kesifIE!)) === 'Başlangıç Kontrolünde') {
      ok(await o.ist('POST', `/api/is-emri/${S.kesifIE}/baslangic`, t, { sonuc: 'Başlanabilir', onKosul: ON_KOSUL.filter((x) => x !== 'Absorban ve Bariyer Mevcut') }), '#55 keşif başlanabilir');
      ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/tamamlandi`, f), '#55 keşif tamamlandı');
    }
    // 56. F4: Teknik Kabul ekranı. TOD kontrol listesini açıp maddeleri doldurur ve Teknik Kabul Ver der → iş emri kendiliğinden Kapalı, dosya kendiliğinden Kontrol aşamasında.
    const kl = await o.ist('POST', `/api/dosya/${S.dosya}/kontrol-listesi`, t, { kod: 'KL-TEK-001' });
    if (beklenen(56, kl.statusCode === 200, `kontrol listesi açılamadı (${kl.statusCode} ${kl.body.slice(0, 200)})`)) {
      const { kimlik, maddeler } = kl.json() as { kimlik: string; maddeler: string[] };
      const kanit = await o.belge(S.dosya!, 'tod', 'Kontrol Kanıtı');
      for (const m of maddeler) ok(await o.ist('POST', `/api/kontrol-listesi/${kimlik}/madde`, t, { madde: m, sonuc: 'Evet', kanit }), '#56 madde');
    }
    const r54 = await o.ist('POST', `/api/is-emri/${S.onarimIE}/teknik-kabul`, t, { sonuc: 'Kabul' });
    beklenen(56, r54.statusCode === 200, `TOD teknik kabul veremedi (${r54.statusCode} ${r54.body.slice(0, 200)})`);
    beklenen(56, (await ieDurum(S.onarimIE!)) === 'Kapalı', `F4: teknik kabulden sonra iş emri ${await ieDurum(S.onarimIE!)} (beklenen: kendiliğinden Kapalı)`);
    beklenen(56, (await dosyaDurumu()).asama === 'Kontrol', `F4: teknik kabulden sonra dosya ${(await dosyaDurumu()).asama} aşamasında (beklenen: kendiliğinden Kontrol; kapı: ${((await kartAl('Aşama Kapısı Eksiği', S.dosya)) as unknown as { ozet?: string } | undefined)?.ozet ?? '—'})`);
    await onizlemeTemiz('D');
  });

  it('E. Kontrol ve Teslim (adım 57–64)', async () => {
    const g = await gir('gmy'); const h = await gir('hud');
    // 57. Test gerekmiyor (kılavuz: "gerekiyorsa"); açılmaz.
    // 58–61. F4: tek "Teknik Kabul Onayı" kartı. Listeyi dolduran TOD dosyanın Teknik Müdürü de olduğundan görev ayrılığı gereği kart Hukuk, Risk ve Uyum Direktörüne (HUD) düşer.
    // HUD tek Onayla ile kontrol listesini onaylar, garanti kararı yoksa önerilen 12 ay kendiliğinden tanımlanır, nihai kabul kaydedilir; dosya Teslim aşamasına kendiliğinden geçer.
    const k58 = await kartDusmeli(58, 'Teknik Kabul Onayı', S.dosya, ['hud'], 'Teknik Kabul Onayı');
    beklenen(58, (await o.ist('POST', `/api/dosya/${S.dosya}/teknik-kabul-onayi`, await gir('tod'), {})).statusCode !== 200, 'listeyi dolduran TOD teknik kabul onayını verebildi');
    const r58 = await o.ist('POST', `/api/dosya/${S.dosya}/teknik-kabul-onayi`, h, {});
    beklenen(58, r58.statusCode === 200, `HUD teknik kabul onayını veremedi (${r58.statusCode} ${r58.body.slice(0, 200)})`);
    if (k58) beklenen(58, !(await kartAl('Teknik Kabul Onayı', S.dosya)), 'Teknik Kabul Onayı kartı kapanmadı');
    beklenen(58, (await o.sup.query(`SELECT count(*)::int n FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Tamamlandı' AND onaylayan_ref = $2`, [S.dosya, K.hud])).rows[0].n === 1, 'kontrol listesi HUD onayıyla Tamamlandı olmadı');
    const gr = (await o.sup.query(`SELECT garanti_tanimli, garanti_suresi_ay FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0];
    beklenen(59, gr.garanti_tanimli === true && gr.garanti_suresi_ay === 12, `F4: garanti kendiliğinden tanımlanmadı (${JSON.stringify(gr)})`);
    beklenen(60, Boolean((await o.sup.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' AND garanti_baslangic IS NOT NULL`, [S.dosya])).rowCount), 'nihai kabul ve garanti başlangıcı kaydedilmedi');
    beklenen(61, (await dosyaDurumu()).asama === 'Teslim', `F4: dosya ${(await dosyaDurumu()).asama} aşamasında (beklenen: kendiliğinden Teslim)`);
    // 62. Teslim süresi değerlendirmesi (Uzama Yok), yetkili alıcı doğrulaması (Portal Hesabı), Teslime Hazır Bildir.
    const r61a = await o.ist('POST', `/api/dosya/${S.dosya}/teslim-sure`, g, { sonuc: 'Uzama Yok' });
    beklenen(62, r61a.statusCode === 200, `teslim süresi değerlendirmesi kaydedilemedi (${r61a.statusCode} ${r61a.body.slice(0, 200)})`);
    const sahibi = (await o.sup.query(`SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [S.dosya])).rows[0].kimlik;
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslim-alici-dogrula`, g, { alici: sahibi, yontem: 'Portal Hesabı' }), '#62 alıcı');
    ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslime-hazir`, g), '#62 teslime hazır');
    // 63. GMY teslimi başlatır (teslim eden Teknik Uzman TOD) → Onay Bekliyor.
    const r62 = await o.ist('POST', `/api/dosya/${S.dosya}/teslim`, g, {});
    beklenen(63, r62.statusCode === 200, `teslim başlatılamadı (${r62.statusCode} ${r62.body.slice(0, 200)})`);
    const teslim = async () => (await o.sup.query(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0]?.durum as string | undefined;
    beklenen(63, (await teslim()) === 'Onay Bekliyor', `teslim kaydı ${await teslim()} (kılavuz: Onay Bekliyor)`);
    // 64. Yat sahibi teslimi e-posta koduyla onaylar (Teslim Kararı: Kabul) → Teslim Edildi.
    await portalOnay(64, 'ONY-27', 'Teslim Tutanağı', { form: { teslimKarar: 'Kabul' } });
    beklenen(64, (await teslim()) === 'Teslim Edildi', `teslim kaydı ${await teslim()} (kılavuz: Teslim Edildi)`);
    await onizlemeTemiz('E');
  });

  it('F. Kapanış (adım 65–77)', async () => {
    const g = await gir('gmy'); const h = await gir('hud'); const f = await firmaGir();
    // DGV-1 (CEO 24.12.2026): doğan görevler elle kapatılmaz; kaynak işi kılavuzda yapılmış görevler kendiliğinden kapanır.
    // 65. F4: GMY (Dosya Sorumlusu) Kapanış Özeti ekranında özeti kontrol eder, program önerisiyle işaretli gelen kontrol maddelerini ve "üçüncü taraftan alınan bilgi"
    // sorusunu işaretler, Onaya Gönder der. Operasyon Müdürü makamı hazırlayan GMY'de olduğu için tek onay kartı TOD'a çıkar.
    const ko = (await o.ist('GET', `/api/dosya/${S.dosya}/kapanis-ozeti`, g)).json();
    beklenen(65, ko.durum === 'Hazırlanacak' && (ko.eksikler ?? []).length === 0, `Kapanış Özeti hazır değil (${ko.durum}; eksikler: ${(ko.eksikler ?? []).join(', ')})`);
    const kontrol = Object.fromEntries(((ko.kontroller ?? []) as { kod: string }[]).map((k) => [k.kod, true]));
    const r64 = await o.ist('POST', `/api/dosya/${S.dosya}/kapanis-ozeti`, g, { ...kontrol, neden: 'Tamamlandı', bilgiIadesi: 'Üçüncü Taraf Bilgisi Yok' });
    if (!beklenen(65, r64.statusCode === 200, `Kapanış Özeti onaya gönderilemedi (${r64.statusCode} ${r64.body.slice(0, 300)})`)) throw new Error('kapanış özeti');
    const k65 = await kartDusmeli(66, 'Dosya Kapanışı', r64.json().kimlik, ['tod'], 'Kapanış Özeti Onayı');
    // 66. TOD tek onay verir → Teknik Kapalı; Nihai Kapanış Özeti onaylı; performans değerlendirmesi kendiliğinden (sapma yoksa).
    if (k65) await karar(66, k65.kimlik, 'tod', 'Onayla', 'Kapanış Özeti');
    beklenen(66, (await dosyaDurumu()).statu === 'Teknik Kapalı', `dosya ${(await dosyaDurumu()).statu} (beklenen: Teknik Kapalı; tahsilat ve firma ödemesi bekleniyor)`);
    beklenen(66, (await o.sup.query(`SELECT durum FROM nihai_kapanis_ozeti WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.durum === 'Onaylandı', 'F4: Nihai Kapanış Özeti tek onayla onaylanmadı');
    // 67. Zamanlanmış iş ikinci özet onayı açmaz (F4: tek onay).
    await (await import('../src/kapanis_ek.js')).kapanisSonrasiIsle(o.db, 'http://x');
    beklenen(67, !(await kartAl('Nihai Kapanış Özeti', S.dosya)), 'F4: ayrı Nihai Kapanış Özeti onay kartı açıldı');
    // 68. GMY kapanış e-postasını aynı ekranda iki teyitle sigortaya gönderir.
    const sg67 = await kartDusmeli(68, 'Dış Gönderim Teyidi', undefined, ['gmy'], 'Kapanış · Dış Gönderim Teyidi', `${S.dosyaNo} Dosya Kapanışı`);
    if (sg67) await sigortaTeyit(68, sg67, 'gmy', 'kapanış e-postası');
    // 69. HUD proformayı hazırlar; ADM-2 A: onaylı teklifle aynı tutarda olduğundan TİD onayı istenmez; HUD muhasebeye gönderir.
    const p = await o.ist('POST', `/api/teklif/${S.teklif}/proforma`, h);
    if (!beklenen(69, p.statusCode === 200, `proforma hazırlanamadı (${p.statusCode} ${p.body.slice(0, 200)})`)) throw new Error('proforma');
    S.proforma = p.json().kimlik;
    beklenen(69, p.json().onay === 'Gerekmedi' && !(await kartAl('Proforma', S.proforma)), `ADM-2 A: aynı tutardaki proforma onaya gitti (${p.json().onay})`);
    ok(await o.ist('POST', `/api/fatura/${S.proforma}/muhasebeye`, h), '#69 muhasebeye');
    // 70. HUD muhasebecinin kestiği faturanın bilgisini ve sigortanın havale tahsilatını kaydeder → Tahsil Edildi.
    const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const kur = 38.5;
    const pdf = await o.belge(S.dosya!, 'hud', 'Fatura PDF'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, S.proforma]); // fatura PDF'i Ödeme ve Fatura bölümünden faturaya yüklenir
    ok(await o.ist('POST', `/api/fatura/${S.proforma}/bilgi`, h, { no: 'GIB2026000000001', tarih: bugunT, kur, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: new Date(Date.parse(bugunT) - 86_400_000).toISOString().slice(0, 10), pdf }), '#70 fatura');
    const kalan = Number((await o.sup.query(`SELECT toplam_eur - tahsil_edilen_eur k FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma])).rows[0].k);
    const th = ok(await o.ist('POST', '/api/tahsilat', h, { fatura: S.proforma, tarih: bugunT, kanal: 'Havale', tutar: kalan }), '#70 tahsilat');
    beklenen(70, th.durum === 'Tahsil Edildi', `fatura ${th.durum} (kılavuz: Tahsil Edildi)`);
    beklenen(70, (await o.sup.query(`SELECT 1 FROM bildirim n JOIN kullanici_hesabi u ON u.kimlik = n.kullanici_ref WHERE u.e_posta = 'firma@deneme.yatonet.local' AND n.baslik ILIKE '%Fatura Düzenleme%'`)).rowCount! > 0, 'firmaya Fatura Düzenleme Bildirimi gitmedi');
    // DNT-23: firma portalında Sıradaki Adım "Fatura Bilgisi"ni gösterir; iş emri ayrıntısındaki hakedişte bildirimin tarihi ve kuru yazılıdır.
    beklenen(71, ((await o.ist('GET', '/api/firma-portal/bekleyenler', f)).json() as { tur: string; isEmri: string | null }[]).some((x) => x.tur === 'Fatura Bilgisi' && x.isEmri === S.onarimIE), 'firma ana sayfasında Fatura Bilgisi bekleyeni yok');
    { const hk = ((await o.ist('GET', `/api/firma-portal/is-emri/${S.onarimIE}`, f)).json().hakedisler ?? []) as { kimlik: string; faturaBildirimi: { tarih: string; kur: number } | null }[];
      const fb = hk.find((x) => x.kimlik === S.hakedis)?.faturaBildirimi; beklenen(71, fb?.tarih === bugunT && fb.kur === kur, `firma portalında hakedişin bildirim tarihi ve kuru yok (${JSON.stringify(fb)})`); }
    // 71. Firma faturasını bildirimdeki tarihle girer; kur firmadan alınmaz, bildirimdeki kur yazılır (EKSD-10, DNT-22b).
    const ff69 = ok(await o.ist('POST', `/api/firma-portal/hakedis/${S.hakedis}/fatura`, f, { no: 'FRM2026000000001', tarih: bugunT }), '#71 firma faturası');
    beklenen(71, ff69.kur === kur && Number((await o.sup.query(`SELECT firma_fatura_kuru FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].firma_fatura_kuru) === kur, `firma faturasının kuru bildirimdeki kur değil (${ff69.kur})`);
    // 72. F4: doğrulanmış hakediş ve girilmiş firma faturasıyla ödeme talimatı dosyanın Muhasebe ve Finans Uzmanı adına kendiliğinden hazırlanır; TİD yalnız onaylar.
    S.talimat = ff69.talimat as string | undefined;
    if (!beklenen(72, Boolean(S.talimat), 'F4: ödeme talimatı kendiliğinden hazırlanmadı')) throw new Error('talimat');
    const hazirlayan = (await o.sup.query(`SELECT hazirlayan_ref FROM odeme_talimati WHERE kimlik = $1`, [S.talimat])).rows[0].hazirlayan_ref as string;
    beklenen(72, hazirlayan === K[S.ticari ?? 'hud'], 'ödeme talimatını dosyanın Muhasebe ve Finans Uzmanı hazırlamadı');
    const k70 = await kartDusmeli(72, 'Firma Ödeme Talimatı', S.talimat, ['tid'], 'Ödeme Talimatı');
    if (k70) await karar(72, k70.kimlik, 'tid', 'Onayla', 'Ödeme Talimatı');
    const tal = async () => (await o.sup.query(`SELECT durum FROM odeme_talimati WHERE kimlik = $1`, [S.talimat])).rows[0].durum as string;
    beklenen(72, (await tal()) === 'Onaylandı', `talimat ${await tal()} (kılavuz: ödemeye hazır)`);
    // 73. Plan tarihi gelmediği için HUD acil istisna ister (koşullu); TİD Onaya Gönder, GMY Onayla. Talimatı hazırlayan ödemeyi kaydedemez; diğer uzman banka referansıyla Ödendi kaydeder.
    const r71 = await o.ist('POST', `/api/odeme-talimati/${S.talimat}/acil`, h, { gerekce: 'Firma nakit ihtiyacı; deneme' });
    if (beklenen(73, r71.statusCode === 200, `acil istisna istenemedi (${r71.statusCode} ${r71.body.slice(0, 200)})`)) {
      const k71 = await kartDusmeli(73, 'Acil Ödeme İstisnası', S.talimat, ['tid'], 'Acil Ödeme İstisnası (TİD)');
      if (k71 && await karar(73, k71.kimlik, 'tid', 'Onaya Gönder', 'Acil Ödeme İstisnası')) {
        beklenen(73, JSON.stringify(await kartKimde(k71.kimlik)) === JSON.stringify(['gmy']), `acil istisna TİD'den sonra ${(await kartKimde(k71.kimlik)).join(', ')} kişisinde (kılavuz: gmy)`);
        await karar(73, k71.kimlik, 'gmy', 'Onayla', 'Acil Ödeme İstisnası');
      }
    }
    const hazirlayanKisi = hazirlayan === K.gmy ? 'gmy' : 'hud'; const odeyen = hazirlayanKisi === 'gmy' ? 'hud' : 'gmy';
    beklenen(73, (await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await gir(hazirlayanKisi), { referans: 'BNK-DENEME-0' })).statusCode !== 200, 'talimatı hazırlayan ödemeyi kaydedebildi');
    const r71b = await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await gir(odeyen), { referans: 'BNK-DENEME-1' });
    beklenen(73, r71b.statusCode === 200, `${odeyen.toUpperCase()} ödemeyi kaydedemedi (${r71b.statusCode} ${r71b.body.slice(0, 200)})`);
    beklenen(73, (await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].statu === 'Ödendi', 'hakediş Ödendi olmadı');
    // 74. F4: tahsilat ve firma ödemesi tamamlanınca dosya kendiliğinden Kapalı olur (ikinci kapanış onayı yok); Garanti İzleme kartı GMY'de.
    beklenen(74, (await dosyaDurumu()).statu === 'Kapalı', `dosya ${(await dosyaDurumu()).statu} (F4: kendiliğinden Kapalı)`);
    await kartDusmeli(74, 'Garanti İzleme', S.dosya, ['gmy'], 'Garanti İzleme');
    // 75. F4: performans değerlendirmesi kendiliğinden yapıldı (sapma ve kritik bulgu yok); sapma çıktıysa Kalite Uzmanı (HUD) değerlendirir.
    const pf = (await o.sup.query(`SELECT durum, kendiliginden FROM dosya_performans WHERE dosya_ref = $1`, [S.dosya])).rows[0];
    if (pf) beklenen(75, pf.durum === 'Onaylandı' && pf.kendiliginden === true, `F4: performans değerlendirmesi ${JSON.stringify(pf)} (beklenen: kendiliğinden Onaylandı)`);
    else {
      await kartDusmeli(75, 'Dosya Performans Değerlendirmesi', S.dosya, ['hud'], 'Dosya Performans Değerlendirmesi görevi');
      beklenen(75, (await o.ist('POST', `/api/dosya/${S.dosya}/performans`, h, { sapma: 'Süre sapması', sinif: 'Yok', bulgular: 'Bulgu yok', etki: 'Olumlu' })).statusCode === 200, 'performans değerlendirmesi gönderilemedi');
    }
    // 76. Düşük puan yok; SPD'ye memnuniyet görüşmesi görevi düşmez.
    beklenen(76, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE baslik LIKE '%' || $1 || '%' AND baslik LIKE '%Memnuniyet Görüşmesi%'`, [S.dosyaNo])).rowCount, 'düşük puan yokken memnuniyet görüşmesi görevi açıldı');
    // 77. F4: arşive devir dosya Kapalı olunca kendiliğinden yapıldı (üçüncü taraf bilgisi cevabı Kapanış Özetinden; 5 yıl saklama).
    const ar = (await o.sup.query(`SELECT bilgi_iadesi, saklama_grubu FROM dosya_arsiv_devri WHERE dosya_ref = $1`, [S.dosya])).rows[0];
    beklenen(77, ar?.bilgi_iadesi === 'Üçüncü Taraf Bilgisi Yok' && ar.saklama_grubu === 'OPS-5', `F4: arşive devir kendiliğinden yapılmadı (${JSON.stringify(ar)})`);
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
