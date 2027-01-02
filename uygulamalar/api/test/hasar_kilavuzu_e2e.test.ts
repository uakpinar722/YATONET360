// DNT-21 (CEO 24.12.2026), SDL hedef akışı (CEO 31.12.2026, SDL-K1…K16; SDL belgesi H1–H21): sigortalı hasar dosyası kılavuzunun (R01 deneme kişi dağılımı) API üzerinden
// adım adım yürütülmesi. Her onay ve atama adımında kartın kılavuzun yazdığı kişiye düştüğü, Bugün ekranının kart listesinden (GET /api/bugun) doğrulanır;
// Rolü Önizle hesaplarına hiçbir kart ve bildirim düşmez. Kılavuzla programın ayrıldığı yer testi eğmez: SAPMA listesine yazılır ve sonda bilinen
// sapmalar listesiyle (BILINEN_SAPMALAR) karşılaştırılır. Yeni bir sapma da, giderilen bir sapma da testi düşürür; kılavuz sessizce bozulamaz.
// Aşamalar sırayla ve ortak durumla yürür (vitest dosya içinde it bloklarını sırayla çalıştırır). Adım numaraları SDL belgesindeki H numaralarıdır.
// Sadelik koruması (SDL-K17, SDL-M3): ihbardan firma ödemesine LGM içi insan eylemi 6 (Dosyayı Aç, Paketi Onayla, Hakediş Doğrula, Teknik Kabul Ver, Fatura ve Tahsilatı Kaydet, Ödendi Olarak Kaydet).
// K32 (CEO 01.01.2027, U1 denetimi: ekranda 34 eylem ve 9 açık kart çıktı): test ekranın gerçek yolunu yürür. Eksper e-postası boş bırakılır; sigorta adresi, şirketin kurumsal adresi kayıtlı olmadığından formun istediği gibi bir kez girilir;
// keşif firması ekranın aday listesinden seçilir; her adımdan sonra LGM kişilerinin Bugün listesindeki (GET /api/bugun, ekranı besleyen sorgu) bu dosyaya ait açık kartlar o adımda
// beklenen tek karta eşit olmalıdır (hasar dosyası kart izin listesi, is_motoru.ts HASAR_IZINLI). Zamanlayıcıyla açılan kartlar için ilgili işler de her ölçümde çalıştırılır.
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
/** Y-01 (K38): K38_TESLIM=onaysiz ile aynı zincir teslim onayı yerine Dosya Sorumlusunun onaysız teslim istisnasıyla (YG-1435) yürür (k38_teslim_onaysiz_e2e.test.ts). */
const ONAYSIZ = ['onaysiz', 'onarim'].includes(process.env.K38_TESLIM ?? '');
/** Y-01 (K38): K38_TESLIM=onarim, K37 ile takılı kalan demo dosyalarının durumunu kurar (teslim belgesi kuyrukta yok; onaysız teslim akışı ilerletmemiş) ve zamanlanmış onarımın düzelttiğini sınar. */
const ONARIM = process.env.K38_TESLIM === 'onarim';
const SIGORTA_EP = 'hasar@e2e-sigorta-994287.com.tr'; // K32 (U1-048): E2E Sigorta şirket listesinde kurumsal adresiyle kayıtlı değil; Dosyayı Aç formu adresi bir kez ister (kayıtlı olsaydı boş bırakılırdı)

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

/**
 * Sadelik koruması (SDL, CEO 31.12.2026): ihbardan tahsilata LGM içi insan eylemi sayılır. Her eylem tek ekrandaki tek düğmedir (aynı ekrandaki veri girişleri dahil);
 * sayım açıkken eylem dışında yapılan LGM içi istek (GET dışı) DISI listesine yazılır ve testi düşürür.
 */
const EYLEMLER: string[] = []; const DISI: string[] = []; const LGM_OTURUM = new Set<string>();
let say = false; let aktifEylem: string | null = null;
const eylem = async <T>(ad: string, f: () => Promise<T>): Promise<T> => { EYLEMLER.push(ad); aktifEylem = ad; try { return await f(); } finally { aktifEylem = null; } };
const gir = async (k: string) => { const c = await o.gir(KISI[k] ?? k); if (KISILER.includes(k)) LGM_OTURUM.add(c); return c; };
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
  // Y-01 (K38): onaya sunulan belgeler onay ekranı açıldığında hazırdır (düğme beklemede kalmaz); teslimde tutanak ve garanti belgesi onaydan önce üretilir.
  const eb = ((await o.ist('GET', `/api/onay/${bel}`)).json().belgeler ?? []) as { ad: string; hazir: boolean; hazirlaniyor?: boolean }[];
  beklenen(adim, eb.every((x) => x.hazir) && (ony !== 'ONY-27' || eb.some((x) => x.ad === 'Teslim Tutanağı')), `${ad}: onay ekranında belge hazır değil (${JSON.stringify(eb)})`);
  await o.sup.query(`UPDATE onay_talebi SET kod_gonderim = NULL WHERE kimlik = $1`, [t!.kimlik]); // bir dakika bekleme kuralı (kod tekrar isteği) bu senaryoda sınanmaz
  const kd = await o.ist('POST', `/api/onay/${bel}/kod`, undefined, { kanal: 'E-posta' });
  if (!beklenen(adim, kd.statusCode === 200, `${ad}: Kodu E-postayla Gönder çalışmadı (${kd.statusCode} ${kd.body.slice(0, 160)})`)) return false;
  const kod = o.posta.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
  const kt = Object.fromEntries((((await o.ist('GET', `/api/onay/${bel}`)).json().kutular ?? []) as { ad: string }[]).map((x) => [x.ad, true]));
  const r = await o.ist('POST', `/api/onay/${bel}/karar`, undefined, { kod, kutular: kt, ...ek });
  return beklenen(adim, r.statusCode === 200, `${ad}: Onaylıyorum reddedildi (${r.statusCode} ${r.body.slice(0, 200)})`);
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

/**
 * K32: ekran ölçümü. Zamanlayıcının açtığı kartlar (zorluk katsayısı, saha koordinatörü) gerçek ortamdaki gibi önce işlenir; ardından altı LGM kişisinin Bugün listesinde
 * bu dosyaya ait kartlar (yükseltme hariç) toplanır. Beklenen tür listesiyle aynı değilse sapma yazılır. Her ölçüm ACIK_OLCUM'e de yazılır (sonda rapor).
 */
const ACIK_OLCUM: string[] = [];
const lgmAcik = async (adim: number, ad: string, beklenenTurler: string[]) => {
  const { zorlukGoreviIsle } = await import('../src/zorluk.js'); const { sahaSorumlusuIhtiyacIsle } = await import('../src/dosya.js');
  await zorlukGoreviIsle(o.db); await sahaSorumlusuIhtiyacIsle(o.db);
  const no = S.dosyaNo ?? S.talepNo!; const gorulen = new Map<string, { tur: string; kisi: string[] }>();
  for (const k of KISILER) {
    const b = (await o.ist('GET', '/api/bugun', await gir(k))).json();
    for (const x of [...(b.onay ?? []), ...(b.islem ?? []), ...(b.gorev ?? [])] as { kimlik: string; tur: string; baslik: string; dosya_no?: string | null; yukseltme?: boolean }[]) {
      if (x.yukseltme || !(x.baslik.includes(no) || x.dosya_no === no)) continue;
      const v = gorulen.get(x.kimlik) ?? { tur: x.tur, kisi: [] }; if (!v.kisi.includes(k)) v.kisi.push(k); gorulen.set(x.kimlik, v);
    }
  }
  const turler = [...gorulen.values()].map((x) => x.tur).sort();
  ACIK_OLCUM.push(`#${adim} ${ad}: ${[...gorulen.values()].map((x) => `${x.tur} (${x.kisi.join(', ')})`).join('; ') || 'açık LGM kartı yok'}`);
  beklenen(adim, JSON.stringify(turler) === JSON.stringify([...beklenenTurler].sort()), `${ad}: LGM Bugün listesinde [${turler.join(', ')}] var (beklenen: [${beklenenTurler.join(', ')}])`);
  return gorulen;
};

beforeAll(async () => {
  process.env.DENEME_GIRIS_KODU = DENEME_KODU;
  o = await ortamKur(ONAYSIZ ? `yatonet360_test_hasar_kilavuzu_${process.env.K38_TESLIM}` : 'yatonet360_test_hasar_kilavuzu', KADRO);
  { const ham = o.ist; o.ist = async (m, url, c, govde) => { if (say && m !== 'GET' && c && LGM_OTURUM.has(c) && !aktifEylem) DISI.push(`${m} ${url}`); return ham(m, url, c, govde); }; }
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

describe('Sigortalı hasar dosyası kılavuzu (SDL hedef akışı): ihbardan arşive, R01 deneme dağılımıyla', () => {
  it('A. İhbar ve Dosya Açılışı (H1–H2)', async () => {
    say = true;
    // H1. Yat sahibi hasarı bildirir; mülkiyet ve takyidat beyanı aynı formdadır (SDL-K7, Bildir ve Onayla).
    const ys = await denemeGir('yatsahibi@deneme.yatonet.local');
    const t = ok(await o.ist('POST', '/api/portal/ihbar', ys, { tur: 'Hasar', yatAdi: 'Mavi Rüzgar', konum: 'Göcek Marina', ozet: 'Bağlama sırasında iskele tarafı borda iskeleye çarptı, jelkotta çatlak var.', sigorta: 'Türkiye\'de Sigortalı', sigortaci: SIGORTA, hasarNo: 'HSR-2026-1001', beyan: { mulkiyet: 'Malik', takyidat: ['Yok'] } }), 'H1');
    S.talep = t.kimlik; S.talepNo = t.talepNo;
    expect(S.talepNo).toMatch(/^LGM-\d{4}-\d{2}-/);
    await kartDusmeli(2, 'İhbar Açılış Kontrolü', S.talep, ['gmy'], 'Mükerrerlik ve Açılış Kontrolü');
    await lgmAcik(1, 'İhbar sonrası', ['İhbar Açılış Kontrolü']);
    const g = await gir('gmy');
    const iv = ok(await o.ist('GET', `/api/ihbar/${S.talep}`, g), 'H2 ihbar');
    beklenen(2, iv.adaylar.length === 0 && iv.mukerrerKendiliginden === true, 'benzer dosya yokken mükerrerlik kendiliğinden tamamlanmıyor');
    // SDL-K17: Dosyayı Aç formu dört rol için kapasitesi en uygun kişiyi önerir ve keşif firması adaylarını listeler (okuma, eylem değil).
    const eo = ok(await o.ist('GET', `/api/ihbar/${S.talep}/ekip-oneri?rol=${encodeURIComponent('Teknik Müdür')}`, g), 'H2 ekip önerisi') as { kimlik: string }[];
    beklenen(2, eo.some((x) => x.kimlik === K.tod), 'Dosyayı Aç formunda Teknik Müdür önerisi gelmedi');
    const ka = ok(await o.ist('GET', `/api/ihbar/${S.talep}/kesif-adaylari`, g), 'H2 keşif adayları') as { firmalar: { kimlik: string }[] };
    beklenen(2, ka.firmalar.some((x) => x.kimlik === S.firma), 'K32 (U1-010): kılavuzun keşif firması Dosyayı Aç formunun aday listesinde yok');
    beklenen(2, ok(await o.ist('GET', `/api/sigorta-genel-eposta?ad=${encodeURIComponent(SIGORTA)}`, g), 'H2 kayıtlı adres').kayitli === false, 'K32 (U1-048): kurumsal adresi olmayan şirkette form adresi istemiyor');
    // H2 (1. eylem, SDL-K17 tek düğme). Operasyon Müdürü (GMY) ihbarı tek formda açar: yetki dayanağı, açılış kararı, hasar dosya numarası, sigorta e-postası, yat bilgileri,
    // eksper ve aynı formda Dosya Ekibi, Yat Değeri ve Keşif Firması. SDL-K2: kendini seçtiği roller doğrudan kesinleşir (onay kartı yok); yat değeri önce kaydedilir,
    // ekip atanır ve keşif iş emri Teknik Müdür (TOD) adına kendiliğinden firmaya gider (SDL-K10).
    const mm = (await o.sup.query(`SELECT kimlik FROM yat_marka_model ORDER BY kimlik LIMIT 1`)).rows[0]?.kimlik as string | undefined;
    const a = await eylem('Dosyayı Aç', async () => ok(await o.ist('POST', `/api/ihbar/${S.talep}/acilis`, g, { karar: 'Kabul', garantiliEkipman: false, ozet: 'İskele borda çarpma hasarı; sigortalı onarım dosyası açıldı.', musteriTuru: 'Sigorta Şirketi', hizmetTuru: 'Hasar onarımı', sigortaci: SIGORTA, hasarNo: 'H-2026-001',
      dayanak: 'Ruhsattaki ad ile ihbar eden aynı; portal hesabından bildirildi', sigortaEposta: SIGORTA_EP,
      yat: { ...(mm ? { markaModelId: mm } : { markaDiger: 'Deneme Marka', modelDiger: 'Deneme Model' }), boy: 14.5, govde: 'Fiber', tahrik: 'Çift dizel, şaft', kaynak: 'Ruhsat' },
      ekip: { atamalar: { 'Dosya Sorumlusu': K.gmy, 'Operasyon Müdürü': K.gmy, 'Teknik Müdür': K.tod, 'Teknik Uzman': K.tod }, yatDegeri: { deger: 450000, dayanak: 'Benzer yat piyasa değeri' }, kesifFirma: S.firma } }), 'H2 Dosyayı Aç'));
    S.dosya = a.kimlik; S.dosyaNo = a.dosyaNo;
    const tp = (await o.sup.query(`SELECT mukerrerlik_sonucu, ihbar_yetki_durumu FROM talep WHERE kimlik = $1`, [S.talep])).rows[0];
    beklenen(2, tp.mukerrerlik_sonucu === 'Mükerrer değil' && tp.ihbar_yetki_durumu === 'Doğrulandı', `mükerrerlik ${tp.mukerrerlik_sonucu}, yetki ${tp.ihbar_yetki_durumu}`);
    beklenen(2, S.dosyaNo === S.talepNo, `dosya numarası talep numarasıyla aynı değil (${S.dosyaNo} / ${S.talepNo})`);
    beklenen(2, (await o.sup.query(`SELECT gecici_kayit FROM yat WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [S.dosya])).rows[0].gecici_kayit === false, 'yat kimliği tamamlandığı hâlde Geçici Yat Kaydı kalkmadı (DNT-22a)');
    beklenen(2, !(await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-11'`, [S.dosya])).rowCount, 'SDL-K7: mülkiyet beyanı ihbar formunda verildiği hâlde ayrı ONY-11 onayı açıldı');
    beklenen(2, (await o.sup.query(`SELECT count(*)::int n FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif`, [S.dosya])).rows[0].n === 0, 'eksper e-postası boş bırakıldığı hâlde eksper eklendi');
    beklenen(2, (await o.sup.query(`SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [S.dosya])).rows[0]?.eposta === SIGORTA_EP, 'sigorta adresi dosyaya yazılmadı');
    beklenen(2, !(await kartAl('Dosya Ekibi Ataması', S.dosya)), 'SDL-K17: ekip açılış formunda atandığı hâlde Dosya Ekibini Ata kartı açıldı');
    beklenen(2, a.ekip === 'Atandı', `ekip ${a.ekip} (SDL-K2: doğrudan Atandı)`);
    beklenen(2, !(await kartAl('Dosya Ekibi Onayı', S.dosya)), 'SDL-K2: Dosya Ekibi Onayı kartı açıldı');
    const ekip = (await o.sup.query(`SELECT rol, kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [S.dosya])).rows as { rol: string; kullanici_ref: string }[];
    const kimde = (rol: string) => ekip.find((x) => x.rol === rol)?.kullanici_ref;
    beklenen(2, kimde('Dosya Sorumlusu') === K.gmy && kimde('Operasyon Müdürü') === K.gmy && kimde('Teknik Müdür') === K.tod && kimde('Teknik Uzman') === K.tod, `ekip ataması kılavuzla aynı değil (${JSON.stringify(ekip)})`);
    beklenen(2, (await o.sup.query(`SELECT durum FROM dosya_yat_degeri WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.durum === 'Kesin', 'yat değeri aynı formda kesinleşmedi');
    beklenen(2, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Yat Değeri Görüşü' AND nesne_kimligi = $1`, [S.dosya])).rowCount, 'yat değeri formda girildiği hâlde Yat Değeri görevi açıldı');
    const d2 = await dosyaDurumu();
    beklenen(2, d2.statu === 'Aktif' && d2.asama === 'Keşif', `dosya ${d2.statu} / ${d2.asama} (kılavuz: Aktif / Keşif)`);
    // H3 kendiliğinden (SDL-K10): keşif iş emri onaysız (mali limit 0) firmaya gitti; Keşif Talebi Hazır görevi açılmadı, Teknik Müdüre yalnız bilgi.
    const kn = (await o.sup.query(`SELECT kimlik, statu, kurulus_ref, hazirlayan_ref FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [S.dosya])).rows;
    if (!beklenen(3, kn.length === 1 && kn[0].statu === 'Kabul Bekliyor' && kn[0].kurulus_ref === S.firma && kn[0].hazirlayan_ref === K.tod, `SDL-K10: keşif iş emri kendiliğinden çıkmadı (${JSON.stringify(kn)}; görev: ${(await kartAl('Keşif Talebi Hazır', S.dosya) as unknown as { ozet?: string } | undefined)?.ozet ?? '—'})`)) throw new Error('keşif iş emri');
    S.kesifIE = kn[0].kimlik;
    beklenen(3, !(await kartAl('Keşif Talebi Hazır', S.dosya)) && !(await kartAl('İş Emri', S.kesifIE)), 'keşif iş emri için görev ya da onay kartı açıldı');
    beklenen(3, Boolean((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Bilgi: Keşif İş Emri%'`, [K.tod])).rowCount), 'Teknik Müdüre (TOD) keşif iş emri bilgisi gitmedi');
    // Muhasebe ve Finans Uzmanı görevdeki uzmanlardan kendiliğinden atanır (AÇ-3; R01 dağılımında GMY ve HUD ikiz görevle uzmandır).
    const ts = (await o.sup.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].ticari_sorumlu_ref as string | null;
    if (!beklenen(2, Boolean(ts) && [K.gmy, K.hud].includes(ts!), `Muhasebe ve Finans Uzmanı kendiliğinden atanmadı (${ts})`)) throw new Error('ticari sorumlu');
    S.ticari = ts === K.gmy ? 'gmy' : 'hud';
    await lgmAcik(3, 'Dosyayı Aç ve keşif iş emri sonrası (firmanın sırası)', []);
    await onizlemeTemiz('A');
  });

  it('B. Keşif ve Teklif (H4–H8)', async () => {
    const t = await gir('tod'); const f = await firmaGir();
    // H4. Firma doğrulayıcı koduyla kabul eder ve keşif tarihini girer; randevu sigortaya ve eksperine kendiliğinden gider (SDL-K1).
    const yarin = new Date(Date.now() + 86_400_000); yarin.setUTCSeconds(0, 0);
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: yarin.toISOString() }), 'H4');
    beklenen(4, !(await kartAl('Dış Gönderim Teyidi', undefined, S.dosyaNo)), 'SDL-K1: keşif randevusu için Dış Gönderim Teyidi kartı açıldı');
    await lgmAcik(4, 'Firma keşfi kabul etti', []);
    // H5. Firma Çözüm Ortağı Teknik Raporu ve Fiyat Teklifini tek pakette gönderir (kartela kalemleri, kartela maliyetinde; toplam 5.000,00 EUR altı).
    const kt = (await o.sup.query(`SELECT k.kod, k.maliyet_eur::float8 m FROM kartela_kalemi k WHERE k.surum = (SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1) AND k.maliyet_eur BETWEEN 50 AND 500 AND k.birim IN (SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI') ORDER BY k.kod LIMIT 2`)).rows as { kod: string; m: number }[];
    expect(kt.length).toBe(2);
    const p = await o.ist('POST', `/api/firma-portal/is-emri/${S.kesifIE}/kesif-paketi`, f, { tarih: new Date().toISOString().slice(0, 10), bulgular: 'Jelkot çatlağı ve laminasyon ezilmesi', sure: 5, degerlendirme: 'Yerinde onarılabilir', kalemler: kt.map((x) => ({ kartela: x.kod, miktar: Math.max(1, Math.round(1000 / x.m)), fiyat: x.m })) });
    if (!beklenen(5, p.statusCode === 200, `firma keşif paketini gönderemedi (${p.statusCode} ${p.body.slice(0, 200)})`)) throw new Error('paket');
    await kartDusmeli(6, 'Keşif Paketi Kontrolü', undefined, ['tod'], 'Keşif Paketi · LGM Kontrolü ve Onay', S.dosyaNo); // SDL-K11: yalnız Teknik Müdür
    await lgmAcik(5, 'Firma keşif paketini gönderdi', ['Keşif Paketi Kontrolü']);
    // H6 (2. eylem). Teknik Müdür (TOD) aynı ekranda kabul ölçütlerini ve kalite sınıfını yazar, Onayla der. SDL-K12: bant dışı kalem yok ve toplam eşiğin altında;
    // teklif parasal onaysız onaylanır ve sigortaya kendiliğinden gider (SDL-K1).
    // K32 (tıklama azaltma): kabul ölçütleri ve kalite kabul sınıfı önerilerle dolu gelir; Teknik Müdür gözden geçirip yalnız Onayla der.
    const pv = ok(await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, t), 'H6 paket') as { paket: { kabulSinifi: string | null; satirlar: { kabul_olcutu: string | null }[] } };
    beklenen(6, Boolean(pv.paket.kabulSinifi) && pv.paket.satirlar.every((x) => x.kabul_olcutu?.trim()), 'K32: kabul ölçütü ya da kalite kabul sınıfı önerisi gelmedi');
    const on = await eylem('Paketi Onayla', async () => ok(await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, t, {}), 'H6 onay'));
    S.teklif = on.teklif?.kimlik;
    if (!beklenen(6, Boolean(S.teklif), 'paket onayıyla LGM fiyat teklifi oluşmadı')) throw new Error('teklif');
    const teklifDurumu = async () => (await o.sup.query(`SELECT statu, karar FROM fiyat_teklifi WHERE kimlik = $1`, [S.teklif])).rows[0] as { statu: string; karar: string | null };
    beklenen(7, !(await kartAl('Fiyat Teklifi', S.teklif)), 'SDL-K12: eşik altı teklifte parasal onay kartı açıldı');
    beklenen(7, !(await kartAl('Teklifi Tamamla', S.teklif)), 'Teklifi Tamamla görevi açıldı (vade ve fatura bilgisi varsayılanla gelmeli)');
    beklenen(7, (await teklifDurumu()).statu === 'Gönderildi', `teklif ${(await teklifDurumu()).statu} (SDL-K1/K12: kendiliğinden Gönderildi)`);
    beklenen(7, !(await kartAl('Müşteriye Gönder', S.teklif)) && !(await kartAl('Dış Gönderim Teyidi', undefined, S.dosyaNo)), 'teklif için gönderim görevi ya da teyit kartı açıldı');
    beklenen(7, (await dosyaDurumu()).asama === 'Onay', `dosya ${(await dosyaDurumu()).asama} aşamasında (beklenen: Onay)`);
    beklenen(6, (await o.sup.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Kalite Uzmanı' AND bitis_zamani IS NULL`, [S.dosya])).rows[0]?.kullanici_ref === K.hud, 'SDL-K3: Kalite Uzmanı (HUD) kendiliğinden atanmadı');
    await lgmAcik(6, 'Paket onaylandı, teklif sigortada', []);
    // H8. Sigorta kullanıcısı portalda tüm kalemleri onaylar → Uygulama; onarım iş emri onaylı kalemlerle kurulur ve onaysız firmaya gider (SDL-K4).
    const sc = await o.gir('sigorta');
    const siralar = (await o.sup.query(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [S.teklif])).rows.map((r) => r.sira_no as number);
    const r8 = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, sc, { siralar });
    beklenen(8, r8.statusCode === 200, `sigorta onayı verilemedi (${r8.statusCode} ${r8.body.slice(0, 200)})`);
    beklenen(8, (await teklifDurumu()).karar === 'Tam Onay' && (await dosyaDurumu()).asama === 'Uygulama', `teklif ${(await teklifDurumu()).karar}, dosya ${(await dosyaDurumu()).asama}`);
    const onl = (await o.sup.query(`SELECT kimlik, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [S.dosya])).rows;
    if (!beklenen(8, onl.length === 1 && onl[0].statu === 'Kabul Bekliyor', `SDL-K4: onarım iş emri kendiliğinden firmaya gitmedi (${JSON.stringify(onl)})`)) throw new Error('onarım iş emri');
    S.onarimIE = onl[0].kimlik;
    beklenen(8, !(await kartAl('İş Emri', S.onarimIE)), 'SDL-K4: teklif içindeki onarım iş emri için onay kartı açıldı');
    await lgmAcik(8, 'Sigorta teklifi onayladı (firmanın sırası)', []);
    await onizlemeTemiz('B');
  });

  it('C. Onarım ve Teknik Kabul (H9–H14)', async () => {
    const g = await gir('gmy'); const t = await gir('tod'); const f = await firmaGir();
    const ieDurum = async (id: string) => (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0].statu as string;
    // H9. Firma "Tüm ön koşullar sağlandı" diyerek kabul eder (ÖNK-1; ekran tam listeyi gönderir) → iş kendiliğinden başlar.
    const ON_KOSUL = ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'];
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/yanit`, f, { yanit: 'Kabul', kod: await firmaKodu(), onKosul: ON_KOSUL }), 'H9');
    beklenen(9, (await ieDurum(S.onarimIE!)) === 'Aktif', `onarım iş emri ${await ieDurum(S.onarimIE!)} (beklenen: kendiliğinden Aktif)`);
    beklenen(9, !(await kartAl('İşe Başlama Kontrolü', S.onarimIE)) && !(await kartAl('Saha Koordinatörü Ataması', S.dosya)), 'ön koşullar tamamken başlama kontrolü ya da Saha Koordinatörü kartı açıldı');
    // Firma günlük saha kaydını kapatır ve ilerlemeyi girer; SDL-K13: ayrı ilerleme doğrulaması yoktur, yüzde "Firma Beyanı"dır.
    const fb = async (isEmri: string, ad: string, uzanti = 'jpg') => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=Foto&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${isEmri}&kaynak=${encodeURIComponent('Sistem')}&dosya=k.${uzanti}${uzanti === 'jpg' ? '&kamera=1' : ''}`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [(await import('../src/ayarlar.js')).COOKIE_ADI]: f }, payload: uzanti === 'pdf' ? Buffer.from(`%PDF-1.4 ${Math.random()}`) : Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(Math.random()))]) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/gunluk`, f, { faaliyet: 'Hasarlı laminasyon söküldü', fotograflar: [await fb(S.onarimIE!, 'Günlük 1')], olcumler: 'Nem %12', engel: 'Yok', sonrakiPlan: 'Laminasyon', sorumlu: 'Firma ekip lideri', sahaDuzeni: 'Uygun', kapat: true }), 'günlük kayıt');
    for (const k of (await o.sup.query(`SELECT aciklama, miktar::float8 m FROM is_emri_kalemi WHERE is_emri_ref = $1 ORDER BY aciklama`, [S.onarimIE])).rows as { aciklama: string; m: number }[])
      ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/ilerleme`, f, { kalem: k.aciklama, miktar: k.m, belge: await fb(S.onarimIE!, `İlerleme ${k.aciklama}`) }), 'ilerleme');
    const { ilerlemeGorunumu } = await import('../src/ilerleme_hesap.js');
    beklenen(10, (await ilerlemeGorunumu(o.db, { isEmri: S.onarimIE! })).durum === 'Firma Beyanı', 'SDL-K13: ilerleme Firma Beyanı olarak görünmüyor');
    // H12. Firma işi bitirir ve hakediş gönderir.
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/tamamlandi`, f), 'H12 tamamlandı');
    const bedel = Number((await o.sup.query(`SELECT firma_bedeli_eur FROM is_emri WHERE kimlik = $1`, [S.onarimIE])).rows[0].firma_bedeli_eur);
    S.hakedis = ok(await o.ist('POST', `/api/firma-portal/is-emri/${S.onarimIE}/hakedis`, f, { brut: bedel, belge: await fb(S.onarimIE!, 'Hakediş Kanıtı', 'pdf') }), 'H12 hakediş').kimlik;
    await kartDusmeli(13, 'Hakediş Doğrulama', S.hakedis, ['gmy'], 'Hakediş Doğrulama');
    await lgmAcik(12, 'Firma işi bitirdi ve hakediş gönderdi', ['Hakediş Doğrulama']);
    // H13 (3. eylem). Dosya Sorumlusu (GMY; Saha Koordinatörü yok) hakedişi doğrular; ilerleme de bununla doğrulanır (SDL-K13).
    await eylem('Hakediş Doğrula', async () => ok(await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, g, { karar: 'Doğrula' }), 'H13'));
    beklenen(13, (await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis])).rows[0].statu === 'Doğrulandı', 'hakediş Doğrulandı olmadı');
    beklenen(13, (await ilerlemeGorunumu(o.db, { isEmri: S.onarimIE! })).durum === 'Doğrulandı', 'SDL-K13: hakediş doğrulanınca ilerleme Doğrulandı olmadı');
    await kartDusmeli(14, 'Teknik Kabul', S.onarimIE, ['tod'], 'K32 (U1-062): Teknik Kabul');
    await lgmAcik(13, 'Hakediş doğrulandı', ['Teknik Kabul']);
    // H14 (4. eylem). Teknik Uzman (TOD) Teknik Kabul ekranında kalite planı kanıtlarını bağlar, kontrol listesini doldurur ve Teknik Kabul Ver der.
    // SDL-K5: riskli olmayan dosyada ikinci imza yoktur; iş emri kapanır, garanti ve nihai kabul kesinleşir, dosya Teslim aşamasına geçer.
    await eylem('Teknik Kabul Ver', async () => {
      for (const [n, x] of (await o.sup.query(`SELECT g.kimlik FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1`, [S.dosya])).rows.entries())
        ok(await o.ist('POST', `/api/gereklilik/${x.kimlik}/kanit`, t, { belge: await o.belge(S.dosya!, 'tod', `Gereklilik kanıtı ${n + 1}`, 'pdf'), durum: 'Karşılandı' }), 'H14 kanıt');
      const kl = ok(await o.ist('POST', `/api/dosya/${S.dosya}/kontrol-listesi`, t, { kod: 'KL-TEK-001' }), 'H14 kontrol listesi') as { kimlik: string; maddeler: string[] };
      const kanit = await o.belge(S.dosya!, 'tod', 'Kontrol Kanıtı');
      for (const m of kl.maddeler) ok(await o.ist('POST', `/api/kontrol-listesi/${kl.kimlik}/madde`, t, { madde: m, sonuc: 'Evet', kanit }), 'H14 madde');
      return ok(await o.ist('POST', `/api/is-emri/${S.onarimIE}/teknik-kabul`, t, { sonuc: 'Kabul' }), 'H14 teknik kabul');
    });
    beklenen(14, (await ieDurum(S.onarimIE!)) === 'Kapalı', `teknik kabulden sonra iş emri ${await ieDurum(S.onarimIE!)} (beklenen: Kapalı)`);
    beklenen(14, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Teknik Kabul Onayı' AND nesne_kimligi = $1`, [S.dosya])).rowCount, 'SDL-K5: riskli olmayan dosyada Teknik Kabul Onayı kartı açıldı');
    const gr = (await o.sup.query(`SELECT garanti_tanimli, garanti_suresi_ay, asama FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0];
    beklenen(14, gr.garanti_tanimli === true && gr.garanti_suresi_ay === 12 && gr.asama === 'Teslim', `garanti ya da aşama beklenen gibi değil (${JSON.stringify(gr)})`);
    beklenen(14, Boolean((await o.sup.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' AND garanti_baslangic IS NOT NULL`, [S.dosya])).rowCount), 'nihai kabul kaydedilmedi');
    await lgmAcik(14, 'Teknik kabul verildi (yat sahibinin sırası)', []);
    await onizlemeTemiz('C');
  });

  it('D. Teslim, Kapanış ve Proforma (H15–H17, kendiliğinden)', async () => {
    // H15 kendiliğinden (SDL-K15): süre değerlendirmesi, alıcı doğrulama ve Teslime Hazır program tarafından; teslim tutanağı yat sahibine gider.
    const teslim = async () => (await o.sup.query(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0]?.durum as string | undefined;
    beklenen(15, (await teslim()) === 'Onay Bekliyor' && !(await kartAl('Teslimi Başlat', S.dosya)), `SDL-K15: teslim kendiliğinden başlamadı (teslim kaydı ${await teslim()})`);
    // Y-01 (K38): tutanak ve garanti belgesi onaydan önce kuyruğa girer (onay bekleyen sürüm).
    const tk = (await o.sup.query(`SELECT kimlik FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0]?.kimlik as string;
    beklenen(15, (await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE nesne = $1 AND tur IN ('Teslim Tutanağı', 'Garanti Belgesi')`, [tk])).rows[0].n === 2, 'Y-01: teslim belgeleri onaydan önce kuyruğa girmedi');
    if (ONARIM) {
      // (1) K37 dönemindeki durum: onay bekleyen teslimin belgesi kuyruğa hiç girmemiş. Zamanlanmış onarım belgeleri kuyruğa alır.
      await o.sup.query(`UPDATE belge_uretim SET nesne = nesne || ':k37', durum = 'Başarısız' WHERE nesne = $1`, [tk]);
      const { teslimOnayOnarimi } = await import('../src/teslim_ek.js');
      await teslimOnayOnarimi(o.db);
      beklenen(15, (await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE nesne = $1 AND durum = 'Bekliyor'`, [tk])).rows[0].n === 2, 'Y-01 onarım: takılı teslimin belgeleri kuyruğa alınmadı');
      // (2) K37'nin onaysız teslim kaydı (yalnız teslim kaydı değişmiş; onay açık, belge ve kapanış yok). Zamanlanmış onarım akışı ilerletir.
      say = false; ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslim-hatirlat`, await gir('gmy')), 'tutanak hatırlat'); say = true;
      await o.sup.query(`UPDATE teslim_kaydi SET durum = 'Teslim Edildi - Onay Verilmedi', teslim_alan = 'Deneme Yat Sahibi', alici_turu = 'Yat Sahibi', teslim_zamani = now() WHERE kimlik = $1`, [tk]);
      await o.sup.query(`UPDATE belge_uretim SET nesne = nesne || ':k37b', durum = 'Başarısız' WHERE nesne = $1`, [tk]);
      await teslimOnayOnarimi(o.db);
      beklenen(16, (await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE nesne = $1`, [tk])).rows[0].n === 2, 'Y-01 onarım: onaysız teslimin belgeleri üretilmedi');
      beklenen(16, !(await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' AND durum = 'Bekliyor'`, [S.dosya])).rowCount, 'Y-01 onarım: yat sahibinin teslim onayı açık kaldı');
      await teslimOnayOnarimi(o.db); // ikinci çağrı bir şey yapmaz
    } else if (ONAYSIZ) {
      // Y-01 (K38) istisna yolu: yat sahibi onay vermez; Dosya Sorumlusu (GMY) tek hatırlatmadan sonra onaysız teslimi kaydeder. Olağan akışın eylemi değildir (sayım dışı).
      say = false; const g = await gir('gmy');
      ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslim-hatirlat`, g), 'tutanak hatırlat');
      ok(await o.ist('POST', `/api/dosya/${S.dosya}/teslim-onaysiz`, g, { aliciTuru: 'Yat Sahibi', alici: 'Deneme Yat Sahibi', belge: await o.belge(S.dosya!, 'gmy', 'Teslim fotoğrafı', 'jpg') }), 'onaysız teslim');
      say = true;
      beklenen(16, (await teslim()) === 'Teslim Edildi - Onay Verilmedi', `teslim kaydı ${await teslim()} (beklenen: Teslim Edildi - Onay Verilmedi)`);
      beklenen(16, !(await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' AND durum = 'Bekliyor'`, [S.dosya])).rowCount, 'Y-01: onaysız teslimden sonra yat sahibinin teslim onayı açık kaldı');
    } else {
      // H16. Yat sahibi teslimi e-posta koduyla onaylar → Teslim Edildi.
      await portalOnay(16, 'ONY-27', 'Teslim Tutanağı', { form: { teslimKarar: 'Kabul' } });
      beklenen(16, (await teslim()) === 'Teslim Edildi', `teslim kaydı ${await teslim()} (kılavuz: Teslim Edildi)`);
      // Y-01 (K38): onay, ekranda görülen tutanak sürümüne bağlanır; onaylı sürüm için tutanak yeniden kuyruğa girer.
      beklenen(16, Boolean((await o.sup.query(`SELECT 1 FROM yatonet_onay_kaydi r JOIN onay_talebi t ON t.kimlik = r.onay_talebi_ref WHERE t.dosya_ref = $1 AND t.ony_kod = 'ONY-27' AND r.onaylanan_belge_surum_ref IS NOT NULL`, [S.dosya])).rowCount), 'Y-01: teslim onayı belge sürümüne bağlanmadı');
      beklenen(16, (await o.sup.query(`SELECT durum FROM belge_uretim WHERE nesne = $1 AND tur = 'Teslim Tutanağı'`, [tk])).rows[0]?.durum === 'Bekliyor', 'Y-01: onaylı tutanak sürümü kuyruğa girmedi');
    }
    // H17 kendiliğinden (SDL-K15, SDL-K6): kontroller yeşil; Kapanış Özeti program tarafından onaysız işlenir → Teknik Kapalı; kapanış e-postası sigortaya kendiliğinden.
    const ko = (await o.sup.query(`SELECT kimlik, durum, tek_onay FROM kapanis_kontrolu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0];
    beklenen(17, ko?.tek_onay === true && ko.durum === 'Onaylandı', `SDL-K15: Kapanış Özeti kendiliğinden hazırlanmadı (${JSON.stringify(ko)}; görev: ${(await kartAl('Kapanış Eksiği', S.dosya) as unknown as { ozet?: string } | undefined)?.ozet ?? '—'})`);
    beklenen(17, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE tur IN ('Dosya Kapanışı', 'Kapanış Eksiği') AND (nesne_kimligi = $1 OR nesne_kimligi = $2)`, [S.dosya, ko?.kimlik ?? S.dosya])).rowCount, 'SDL-K6: kontroller yeşilken kapanış kartı ya da görevi açıldı');
    beklenen(17, (await dosyaDurumu()).statu === 'Teknik Kapalı', `dosya ${(await dosyaDurumu()).statu} (beklenen: Teknik Kapalı)`);
    beklenen(17, (await o.sup.query(`SELECT 1 FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1 AND durum = 'Gönderildi' AND otomatik`, [S.dosya])).rowCount === 1, 'SDL-K1: kapanış e-postası sigortaya kendiliğinden gitmedi');
    // SDL H17: proforma onaylı teklifle aynı tutarda; program hazırlayıp muhasebeciye gönderir, dosyanın Muhasebe ve Finans Uzmanına yalnız bilgi düşer.
    const pfl = (await o.sup.query(`SELECT kimlik, durum FROM musteri_faturasi WHERE teklif_ref = $1 AND durum <> 'Reddedildi'`, [S.teklif])).rows;
    if (!beklenen(17, pfl.length === 1 && pfl[0].durum === 'Muhasebeye İletildi', `proforma kendiliğinden muhasebeciye gitmedi (${JSON.stringify(pfl)})`)) throw new Error('proforma');
    S.proforma = pfl[0].kimlik;
    beklenen(17, !(await kartAl('Proforma', S.proforma)), 'aynı tutardaki proforma onaya gitti');
    beklenen(17, Boolean((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Muhasebeciye Gönderildi'`, [K[S.ticari!]])).rowCount), 'Muhasebe ve Finans Uzmanına proforma bilgisi düşmedi');
    await kartDusmeli(18, 'Fatura ve Tahsilat', S.proforma, [S.ticari!], 'K32 (U1-077): Fatura ve Tahsilat');
    // UYM-1 (CEO 02.01.2027, karar 118): teslimdeki fatura süresi kontrolü (MUM-009) ayrı Uyum Görevi kartı açmaz; Fatura ve Tahsilat kartında yasal son günle izlenir.
    beklenen(18, (await o.sup.query(`SELECT count(*)::int n FROM uyum_gorevi WHERE nesne_turu = 'Dosya' AND nesne = $1 AND mum_no = 'MUM-009' AND durum = 'Açık'`, [S.dosya])).rows[0].n === 1, 'UYM-1: MUM-009 uyum görevi kaydı açılmadı');
    beklenen(18, !(await o.sup.query(`SELECT 1 FROM is_karti k JOIN uyum_gorevi u ON u.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Uyum Görevi' AND u.nesne = $1 AND u.mum_no = 'MUM-009'`, [S.dosya])).rowCount, 'UYM-1: ayrı Uyum Görevi · Fatura kartı açıldı');
    beklenen(18, String((await o.sup.query(`SELECT ozet FROM is_karti WHERE tur = 'Fatura ve Tahsilat' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [S.proforma])).rows[0]?.ozet ?? '').includes('Yasal fatura düzenleme süresi'), 'UYM-1: Fatura ve Tahsilat kartı yasal süreyi yazmıyor');
    await lgmAcik(16, 'Yat sahibi teslimi onayladı; dosya Teknik Kapalı, proforma muhasebecide', ['Fatura ve Tahsilat']);
    await onizlemeTemiz('D');
  });

  it('E. Fatura, Tahsilat ve Firma Ödemesi (H18–H21)', async () => {
    const m = await gir(S.ticari!); const f = await firmaGir();
    const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const kur = 38.5;
    // H18 (5. eylem). Muhasebe ve Finans Uzmanı muhasebecinin kestiği faturanın bilgisini ve sigortanın havale tahsilatını kaydeder (faturayı muhasebeci keser).
    const th = await eylem('Fatura ve Tahsilatı Kaydet', async () => {
      const pdf = await o.belge(S.dosya!, S.ticari!, 'Fatura PDF'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, S.proforma]);
      ok(await o.ist('POST', `/api/fatura/${S.proforma}/bilgi`, m, { no: 'GIB2026000000001', tarih: bugunT, kur, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: new Date(Date.parse(bugunT) - 86_400_000).toISOString().slice(0, 10), pdf }), 'H18 fatura');
      const kalan = Number((await o.sup.query(`SELECT toplam_eur - tahsil_edilen_eur k FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma])).rows[0].k);
      return ok(await o.ist('POST', '/api/tahsilat', m, { fatura: S.proforma, tarih: bugunT, kanal: 'Havale', tutar: kalan }), 'H18 tahsilat');
    });
    beklenen(18, th.durum === 'Tahsil Edildi', `fatura ${th.durum} (kılavuz: Tahsil Edildi)`);
    beklenen(18, (await o.sup.query(`SELECT durum FROM uyum_gorevi WHERE nesne_turu = 'Dosya' AND nesne = $1 AND mum_no = 'MUM-009'`, [S.dosya])).rows[0]?.durum === 'Kapalı', 'UYM-1: süresinde kaydedilen fatura MUM-009 görevini kapatmadı');
    { // UYM-2 (K40, karar 121): MUM-011 KDV/tevkifat görevi ve izleme kartı fatura kaydıyla kendiliğinden kapanır; kontrol (görev kaydı ve iz) durur, kart başlığında dosya numarası yazar
      const u = (await o.sup.query(`SELECT kimlik, durum, kanit_belge_ref FROM uyum_gorevi WHERE nesne_turu = 'Fatura No' AND nesne = 'GIB2026000000001' AND mum_no = 'MUM-011'`)).rows[0];
      beklenen(18, u?.durum === 'Kapalı' && Boolean(u?.kanit_belge_ref), 'UYM-2: MUM-011 görevi fatura kaydıyla kapanmadı');
      const k = (await o.sup.query(`SELECT durum, baslik FROM is_karti WHERE tur = 'Uyum Görevi' AND nesne_kimligi = $1`, [u?.kimlik])).rows[0];
      const no = (await o.sup.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].dosya_no as string;
      beklenen(18, k?.durum === 'Tamamlandı' && String(k?.baslik).includes(no), 'UYM-2: izleme kartı kapanmadı ya da başlıkta dosya numarası yok');
    }
    await lgmAcik(18, 'Fatura ve tahsilat kaydedildi (firmanın sırası)', []);
    // H19. Firma faturasını bildirimdeki tarihle girer; ödeme talimatı dosyanın Muhasebe ve Finans Uzmanı adına kendiliğinden hazırlanır, eşik altında TİD onayı yoktur (SDL-K16).
    // FTR-Ö1 (karar 124): PDF olmadan gönderilmez; PDF ile gönderilir
    { const r = await o.ist('POST', `/api/firma-portal/hakedis/${S.hakedis}/fatura`, f, { no: 'FRM2026000000001', tarih: bugunT }); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('PDF dosyasını eklemenizi rica ederiz'); }
    const ff = ok(await o.ist('POST', `/api/firma-portal/hakedis/${S.hakedis}/fatura`, f, { no: 'FRM2026000000001', tarih: bugunT, belge: await o.belge(S.dosya!, S.ticari!, 'Firma Faturası PDF') }), 'H19 firma faturası');
    S.talimat = ff.talimat as string | undefined;
    if (!beklenen(19, Boolean(S.talimat), 'ödeme talimatı kendiliğinden hazırlanmadı')) throw new Error('talimat');
    const hazirlayan = (await o.sup.query(`SELECT hazirlayan_ref, durum FROM odeme_talimati WHERE kimlik = $1`, [S.talimat])).rows[0];
    beklenen(20, hazirlayan.hazirlayan_ref === K[S.ticari!] && hazirlayan.durum === 'Onaylandı' && !(await kartAl('Firma Ödeme Talimatı', S.talimat)), `SDL-K16: eşik altı talimat ${hazirlayan.durum}`);
    // SDL-M3: onaylı talimat ödeme listesindedir; liste ayrıca onaylanmaz, Ödeme Listesi kartı açılmaz. Deneme gününde firma ödeme planı (tahsilattan sonraki
    // firma_odeme_gun) gelmediğinden tahsilat tarihi plan süresi kadar geriye alınır (vadenin geldiği gün); acil istisna yalnız "Gerekirse" yoludur.
    await o.sup.query(`UPDATE tahsilat SET tarih = tarih - (SELECT (deger::int + 1) FROM sistem_parametresi WHERE kod = 'firma_odeme_gun') WHERE dosya_ref = $1`, [S.dosya]);
    const hk = S.ticari === 'gmy' ? 'gmy' : 'hud'; const odeyen = hk === 'gmy' ? 'hud' : 'gmy';
    await kartDusmeli(21, 'Firma Ödemesi', S.talimat, [odeyen], 'K32 (U1-084): Firma Ödemesi');
    await lgmAcik(19, 'Firma faturası girildi, talimat onaylı', ['Firma Ödemesi']);
    say = false; // görev ayrılığı denetimi (insan adımı değil): talimatı hazırlayan ödemeyi kaydedemez
    beklenen(21, (await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await gir(hk), { referans: 'BNK-DENEME-0' })).statusCode !== 200, 'talimatı hazırlayan ödemeyi kaydedebildi');
    say = true;
    // H21 (6. eylem). Talimatı hazırlayan dışındaki Muhasebe ve Finans Uzmanı bankada öder ve Ödendi Olarak Kaydet der.
    const od = await eylem('Ödendi Olarak Kaydet', async () => o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await gir(odeyen), { referans: 'BNK-DENEME-1' }));
    say = false;
    beklenen(21, od.statusCode === 200, `${odeyen.toUpperCase()} ödemeyi kaydedemedi (${od.statusCode} ${od.body.slice(0, 200)})`);
    beklenen(21, !(await o.sup.query(`SELECT 1 FROM is_karti WHERE tur IN ('Ödeme Listesi', 'Acil Ödeme İstisnası') AND nesne_kimligi = $1`, [S.talimat])).rowCount, 'SDL-M3: ödeme listesi ya da acil istisna kartı açıldı');
    // Tahsilat ve firma ödemesi tamamlanınca dosya kendiliğinden Kapalı olur ve arşive devredilir; performans kendiliğinden.
    beklenen(21, (await dosyaDurumu()).statu === 'Kapalı', `dosya ${(await dosyaDurumu()).statu} (beklenen: kendiliğinden Kapalı)`);
    const ar = (await o.sup.query(`SELECT bilgi_iadesi, saklama_grubu FROM dosya_arsiv_devri WHERE dosya_ref = $1`, [S.dosya])).rows[0];
    beklenen(21, ar?.bilgi_iadesi === 'Üçüncü Taraf Bilgisi Yok' && ar.saklama_grubu === 'OPS-5', `arşive devir kendiliğinden yapılmadı (${JSON.stringify(ar)})`);
    const pf = (await o.sup.query(`SELECT durum, kendiliginden FROM dosya_performans WHERE dosya_ref = $1`, [S.dosya])).rows[0];
    beklenen(21, pf?.durum === 'Onaylandı' && pf.kendiliginden === true, `performans değerlendirmesi kendiliğinden yapılmadı (${JSON.stringify(pf)})`);
    await lgmAcik(21, 'Ödendi kaydedildi, dosya kapandı', []);
    await onizlemeTemiz('E');
    // Önizleme hesabı kart üzerinde karar veremez.
    const bekleyen = (await o.sup.query(`SELECT k.kimlik, r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.durum = 'Bekliyor' AND k.kategori = 'onay' LIMIT 1`)).rows[0];
    if (bekleyen) { const p = onizleme.find((x) => x.e === onizlemeEpostasi(bekleyen.rol_adi)); if (p) beklenen(0, (await o.ist('POST', `/api/is/${bekleyen.kimlik}/karar`, p.c, { karar: 'Onayla' })).statusCode !== 200, `önizleme hesabı (${p.e}) onay kartında karar verebildi`); }
  });

  it('sadelik koruması: ihbardan firma ödemesine LGM içi insan eylemi 6', () => {
    // Sayım kapsamındaki her LGM içi istek (GET dışı) bir eyleme bağlıdır; eylem dışı istek, yeni bir insan adımı demektir.
    expect(DISI).toEqual([]);
    expect(EYLEMLER).toEqual(['Dosyayı Aç', 'Paketi Onayla', 'Hakediş Doğrula', 'Teknik Kabul Ver', 'Fatura ve Tahsilatı Kaydet', 'Ödendi Olarak Kaydet']);
    expect(EYLEMLER.length).toBe(6);
  });

  it('K32: ekran ölçümü, dosya kapanınca açık LGM kartı yok', async () => {
    const gizli = (await o.sup.query(`SELECT tur, durum FROM is_karti WHERE bugun_disi AND baslik LIKE $1 || '%' ORDER BY olusturma_zamani`, [S.dosyaNo])).rows.map((r) => `${r.tur} (${r.durum})`);
    console.log(`LGM Bugün ölçümü (${ACIK_OLCUM.length}):\n${ACIK_OLCUM.join('\n')}\nİzin listesi dışı, Bugün'e düşmeyen kartlar (${gizli.length}): ${gizli.join(', ') || 'yok'}`);
    expect(ACIK_OLCUM.at(-1)).toMatch(/açık LGM kartı yok$/);
  });

  it('sapmalar bilinen listeyle aynıdır', () => {
    console.log(`Kılavuz sapmaları (${SAPMA.length}):\n${SAPMA.join('\n')}`);
    expect(SAPMA).toEqual(BILINEN_SAPMALAR);
  });
});
