import { beklemedeSayacDurur, gecisZorla } from './is_kurali.js';
import { digerDenetle } from './metin.js';
import { epostaGecerli } from './eposta.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { ACILIS_KARTI, ONCELIK_SIRA, dilKod, ihbarciVeyaKartSahibi, mukerrerAdaylari, rolId, yatTarafinaYaz } from './ihbar.js';
import { BUGUNE_DUSMEZ, kartAc, kartKapat, kartGuncelle, kartlariKapat, kartDevret } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { atamaUstMakamlari, rolAlicilari, rolSahipleri } from './makam.js';
import { DURAK_SN, altNumara, sureBaslat, sureBitir, sureRengi } from './sure.js';
import { surumCakismasi } from './surum.js';
import { UUID, maskeTckn, anahtarla, istanbulBugun } from './yat.js';
import { etkinRoller, izinGerekli, kullaniciIzinleri } from './yetki.js';
import { DOSYA_TABLOSU } from './karar_kontrol.js';
import { belgeGuncelle, belgeIncelemeYaz, dosyaPaylasimlariniIptalEt } from './belge_arayuz.js';
import { hesapOlustur } from './kimlik_arayuz.js';
import { rolAta } from './erisim_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/** DNT-43: YYYY-AA-GG biçiminde ve takvimde var olan tarih (Date.parse 2026-02-31'i kabul eder; veri tabanı reddeder ve genel biçim uyarısı döner, bu denetim alana özgü ileti verir). */
export const takvimTarihi = (t: unknown): t is string => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`)) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t;
import { tarafGuncelle, yatKayitGuncelle, yatGuncelleTamBoyM, yatGeciciKaydiKaldir } from './yat_arayuz.js';
import { SIMDI, esit, koru, talepKayitGuncelle } from './ihbar_arayuz.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';

type Db = Pool | PoolClient;
const AKTIF_STATU = ['Açılış Kontrolünde', 'Aktif', 'Kontrollü Askıda'];
const ASAMALAR = ['Keşif', 'Teklif', 'Onay', 'Uygulama', 'Kontrol', 'Teslim'];

/** Atanacak ekip rolü → kişinin taşıması gereken rol ve atama izni (YG-047, YG-048, YG-050). */
const EKIP: Record<string, { rol: string; izin: string; tekil: boolean }> = {
  'Dosya Sorumlusu': { rol: 'Dosya Sorumlusu', izin: 'dosya.ata.operasyon', tekil: true },
  'Yedek Sorumlu': { rol: 'Dosya Sorumlusu', izin: 'dosya.ata.operasyon', tekil: true },
  'Operasyon Müdürü': { rol: 'Operasyon Müdürü', izin: 'dosya.ata.operasyon', tekil: true },
  'Teknik Uzman': { rol: 'Teknik Uzman', izin: 'dosya.ata.teknik', tekil: false },
  'Sorumlu Teknik Uzman (Koordinatör)': { rol: 'Teknik Uzman', izin: 'dosya.ata.teknik', tekil: true },
  'Teknik Müdür': { rol: 'Teknik Müdür', izin: 'dosya.ata.teknik', tekil: true },
  'Saha Koordinatörü': { rol: 'Saha Koordinatörü', izin: 'dosya.ata.teknik', tekil: true },
  'Kalite Uzmanı': { rol: 'Kalite Uzmanı', izin: 'dosya.ata.kalite', tekil: true },
  'Yedek Kalite Uzmanı': { rol: 'Kalite Uzmanı', izin: 'dosya.ata.kalite', tekil: true }, // YG-1687
  'Tedarik Uzmanı': { rol: 'Tedarik Uzmanı', izin: 'dosya.ata.tedarik', tekil: true },
};
/** YG-146, YG-958: kapasite eşikleri; Saha Koordinatöründe dosya sayısı, diğerlerinde zorluk katsayıları toplamı. */
export const KAPASITE: Record<string, number> = { 'Dosya Sorumlusu': 25, 'Teknik Uzman': 15, 'Sorumlu Teknik Uzman (Koordinatör)': 15, 'Saha Koordinatörü': 3 };
/** KPS-1 (K35): sınır sistem_parametresi'nden okunur (kapasite_ds, kapasite_tu, kapasite_saha; ekranda listelenmez). Satır yoksa KAPASITE'deki değer geçerlidir. */
const KAPASITE_PARAM: Record<string, string> = { 'Dosya Sorumlusu': 'kapasite_ds', 'Teknik Uzman': 'kapasite_tu', 'Sorumlu Teknik Uzman (Koordinatör)': 'kapasite_tu', 'Saha Koordinatörü': 'kapasite_saha' };
export const KAPASITE_PARAMETRELERI = ['kapasite_ds', 'kapasite_tu', 'kapasite_saha'];
export async function kapasiteSiniri(db: Db, rol: string): Promise<number | undefined> {
  const v = KAPASITE[rol]; const kod = KAPASITE_PARAM[rol]; if (v === undefined || !kod) return v;
  const d = (await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [kod])).rows[0]?.deger;
  const n = d == null ? NaN : Number(d); return n > 0 ? n : v;
}
const KAPASITE_GRUP: Record<string, string[]> = { 'Dosya Sorumlusu': ['Dosya Sorumlusu'], 'Teknik Uzman': ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'], 'Sorumlu Teknik Uzman (Koordinatör)': ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'], 'Saha Koordinatörü': ['Saha Koordinatörü'] };

/** DNT-20b: üst makama çıkan atamada görevin açıldığı kart türü (mevcut atama kartları; kart, atama yapılınca kapanır). */
const ATAMA_KARTI: Record<string, string> = {
  'Dosya Sorumlusu': 'Dosya Ekibi Ataması', 'Yedek Sorumlu': 'Dosya Ekibi Ataması', 'Operasyon Müdürü': 'Dosya Ekibi Ataması', 'Tedarik Uzmanı': 'Dosya Ekibi Ataması',
  'Teknik Uzman': 'Teknik Ekip Ataması', 'Sorumlu Teknik Uzman (Koordinatör)': 'Teknik Ekip Ataması', 'Teknik Müdür': 'Teknik Ekip Ataması',
  'Saha Koordinatörü': 'Saha Koordinatörü Ataması', 'Kalite Uzmanı': 'Kalite Uzmanı Ataması', 'Yedek Kalite Uzmanı': 'Kalite Uzmanı Ataması',
};

/**
 * DNT-20b (R01 §9): kişinin, atama izni olmadan üst makam sıfatıyla yapabildiği dosya ekibi atamaları. Atama izninin sahibi rolün gerçek tek sahibi
 * atanacak kişiyse (kimse kendini atayamaz) atama hakkı üst makama çıkar (makam.ts atamaUstMakamlari). Atanan verilirse yalnız o kişi için, verilmezse
 * rolün tek gerçek sahibi için bakılır. Dönen değer izin kodlarıdır (dosya.ata.*).
 */
export async function ustMakamAtamaIzinleri(db: Db, kullanici: string, atanan?: string): Promise<string[]> {
  const benim = (await etkinRoller(db, kullanici, true)).map((r) => r.kimlik);
  const sonuc: string[] = [];
  for (const izin of [...new Set(Object.values(EKIP).map((x) => x.izin))]) {
    const kisiler = atanan ? [atanan] : await atamaTekSahipleri(db, izin);
    for (const k of kisiler) if (k !== kullanici && (await atamaUstMakamlari(db, izin, k)).some((e) => benim.includes(e)) && !sonuc.includes(izin)) sonuc.push(izin);
  }
  return sonuc;
}
/** İzni taşıyan rollerin, makamda tek gerçek sahip olan kişileri (önizleme hesabı ve vekâlet vermiş asıl sayılmaz). */
async function atamaTekSahipleri(db: Db, izin: string): Promise<string[]> {
  const roller = (await db.query(`SELECT DISTINCT r.kimlik FROM rol_izni z JOIN rol r ON r.kimlik = z.rol_ref WHERE z.izin = $1 AND r.rol_durumu = 'Aktif' AND (z.gecerlilik_bitis IS NULL OR z.gecerlilik_bitis >= current_date)`, [izin])).rows.map((r) => r.kimlik as string);
  const l: string[] = [];
  for (const r of roller) {
    const yokta = (await db.query(`SELECT asil_ref FROM vekalet WHERE rol_ref = $1 AND durum = 'Aktif' AND NOT yalniz_hazirlik AND baslangic_tarihi <= current_date AND bitis_tarihi >= current_date`, [r])).rows.map((x) => x.asil_ref as string);
    const s = (await rolSahipleri(db, r)).filter((k) => !yokta.includes(k));
    if (s.length === 1 && !l.includes(s[0]!)) l.push(s[0]!);
  }
  return l;
}

export async function kapasiteYuku(db: Db, kullanici: string, rol: string): Promise<number> {
  const grup = KAPASITE_GRUP[rol]; if (!grup) return 0;
  const { rows } = await db.query(
    rol === 'Saha Koordinatörü'
      ? `SELECT count(DISTINCT d.kimlik)::numeric y FROM dosya_ekibi_atamasi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kullanici_ref = $1 AND a.rol = ANY($2) AND a.bitis_zamani IS NULL AND d.statu = ANY($3)`
      : `SELECT coalesce(sum(z.k), 0) y FROM (SELECT DISTINCT d.kimlik, d.zorluk_katsayisi k FROM dosya_ekibi_atamasi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kullanici_ref = $1 AND a.rol = ANY($2) AND a.bitis_zamani IS NULL AND d.statu = ANY($3)) z`, [kullanici, grup, AKTIF_STATU]);
  return Number(rows[0].y);
}

/** Dosya ekibi ve dosya.tum izni dosyayı görür (LST_ERISIM_SEVIYESI: bilmesi gereken ilkesi). */
/** YG-664: dosyanın ana ve destek teknik branşı onaylı ilk kapsamdaki branş kodlarından yazılır (ilki ana branş); raporlama bu koda bağlanır. */
export async function dosyaBransiYaz(db: Db, dosya: string, branslar: string[]): Promise<void> {
  if (!branslar.length) return;
  await db.query(`UPDATE dosya SET ana_teknik_brans = $2, destek_branslari = $3, guncelleme_zamani = now() WHERE kimlik = $1`, [dosya, branslar[0], branslar.slice(1)]);
}

/** YG-1161: dosya içi erişim düzeyleri; bilgi sınıfının dosyaya uygulanmasıdır (Gizli: dosya ekibi ve tüm dosya yetkisi; Kritik: erişim grubu). */
export const ERISIM_SEVIYESI = ['Gizli (dosya ekibi)', 'Kritik (erişim grubu)'] as const;
const KRITIK_GOREN = ['CEO', 'Genel Müdür Yardımcısı'];
export async function dosyaErisimi(db: Db, kullanici: string, id: string): Promise<boolean> {
  if ((await kullaniciIzinleri(db as Pool, kullanici)).includes('dosya.tum')) {
    // YG-1161: Kritik düzeydeki dosyayı tüm dosya yetkisi tek başına açmaz; yalnız CEO ve GMY ile dosyanın erişim grubu (ekip, ek yetki, vekil) görür.
    const d = (await db.query(`SELECT erisim_seviyesi = 'Kritik (erişim grubu)' k FROM dosya WHERE kimlik::text = $1`, [id])).rows[0];
    if (!d) return false; // DNT-91: olmayan dosya erişilebilir sayılmaz; uçlar 500 yerine 404 döner
    if (!d.k || (await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [kullanici, KRITIK_GOREN])).rowCount) return true;
  }
  // YG-995: onaylı, süresi dolmamış dosya bazlı ek erişim.
  if ((await db.query(`SELECT 1 FROM dosya_ek_yetki WHERE dosya_ref::text = $1 AND kullanici_ref = $2 AND durum = 'Aktif' AND bitis > now()`, [id, kullanici])).rowCount) return true;
  // YG-1056: vekil, vekâlet süresince asılın atandığı dosyalara erişir; vekâlet bitince erişim kendiliğinden kapanır.
  return Boolean((await db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND (kullanici_ref = $2 OR kullanici_ref IN (SELECT v.asil_ref FROM vekalet v WHERE v.vekil_ref = $2 AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)) LIMIT 1`, [id, kullanici])).rowCount);
}

belgeBagiKaydet('Dosya', async (db, k, id) => {
  if (!UUID.test(id) || !(await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1`, [id])).rowCount) return 'yok';
  return (await dosyaErisimi(db, k, id)) ? 'tamam' : 'yetkisiz';
});

/**
 * İZL-3 (29.12.2026): dosya bir aşamaya ulaşınca (elle veya kendiliğinden) o aşama ve önceki aşamalar için açık "Aşama Kapısı Eksiği" kartları Tamamlandı olur.
 * Kartın hedef aşaması başlığından okunur ("… · Teklif Aşamasına Geçiş İçin Eksik"). Kapanan kart sayısını döner.
 */
export async function asamaKapisiKartlariniKapat(c: Db, dosya: string, asama: string | null): Promise<number> {
  const n = asama ? ASAMALAR.indexOf(asama) : -1; if (n < 0) return 0;
  const l = (await c.query(`SELECT kimlik, baslik FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [dosya])).rows as { kimlik: string; baslik: string }[];
  const kapat = l.filter((k) => { const m = /· (\S+) Aşamasına Geçiş/.exec(k.baslik); const h = m ? ASAMALAR.indexOf(m[1]!) : -1; return h >= 0 && h <= n; }).map((k) => k.kimlik);
  return kapat.length ? kartlariKapat(c, { kimlik: kapat, acik: true }) : 0;
}
/** İZL-3 (genişletme): kart yalnız Dosya Sorumlusunun giderebileceği eksikte açılır (yat bilgisi, lehtar muvafakati, eksik belge). Bekleme durumlarında (keşif, iç onay, onaylı teklif, iş emri, kontrol listesi, fotoğraf) yalnız 409 iletisi döner. */
export const dsGiderir = (h: string) => /yat bilgisi eksik|muvafakat|eksik belge/i.test(h);

export async function statuYaz(c: Db, d: { kimlik: string; statu: string; asama: string | null }, yeni: { statu: string; asama: string | null }, gerekce: string, yapan: string | null, sonrakiRol?: string) {
  // YG-1366: statü geçişi Durum Sözlüğü'nden denetlenir; izinli olmayan geçiş veya eksik zorunlu açıklama işlemi geri alır.
  // DNT-40: güncel durum kilitle okunur. Dosya zaten hedef durumdaysa (çift istek) geçiş ikinci kez yazılmaz; çağıranın bildiği durum
  // bayatsa (arada başka işlem değiştirdiyse) geçiş ezilmez, işlem geri alınır (ör. kapanmış dosya gecikmeli kararla yeniden açılmaz).
  const g = (await c.query(`SELECT statu, asama FROM dosya WHERE kimlik = $1 FOR NO KEY UPDATE`, [d.kimlik])).rows[0]; // UPDATE ile aynı kilit; dosyaya bağlı kayıt eklemeyi (yabancı anahtar denetimi) engellemez
  if (!g) throw Object.assign(new Error('Dosya bulunamadı.'), { statusCode: 404 });
  const degisimIstendi = d.statu !== yeni.statu || (d.asama ?? null) !== (yeni.asama ?? null); // aynı durum bilerek yazılıyorsa (YG-061 ara kayıt) geçmiş kaydı oluşur
  if (degisimIstendi && g.statu === yeni.statu && (g.asama ?? null) === (yeni.asama ?? null)) return;
  if (g.statu !== d.statu || (g.asama ?? null) !== (d.asama ?? null)) throw Object.assign(new Error('Dosyanın durumu bu arada değişti; sayfayı yenileyip yeniden deneyiniz.'), { statusCode: 409 });
  if (d.statu !== yeni.statu) await gecisZorla(c, { kayitTuru: 'dosya', eski: d.statu, yeni: yeni.statu, aciklama: gerekce });
  await c.query(`UPDATE dosya SET statu = $2, asama = $3, guncelleme_zamani = now() WHERE kimlik = $1`, [d.kimlik, yeni.statu, yeni.asama]);
  if ((d.asama ?? null) !== (yeni.asama ?? null)) await asamaKapisiKartlariniKapat(c, d.kimlik, yeni.asama); // İZL-3
  if (yeni.statu === 'Kapalı' && d.statu !== 'Kapalı') await (await import('./firma_ek.js')).dosyaKapanisIsleri(c, d.kimlik); // YG-312, YG-416
  else if (yeni.statu === 'Teknik Kapalı' && d.statu !== 'Teknik Kapalı') { await (await import('./firma_ek.js')).kapanisKartlariniKapat(c, d.kimlik); await (await import('./ticari.js')).proformaKendiliginden(c, d.kimlik); } // TST2-05; SDL H17: aynı tutarlı proforma kendiliğinden muhasebeciye
  if (yeni.asama === 'Uygulama' && g.asama !== 'Uygulama') await (await import('./ticari.js')).avansGoreviAc(c, d.kimlik); // DNT-124
  if (yeni.asama === 'Uygulama' && g.asama !== 'Uygulama') await (await import('./firma_onarim.js')).onarimTaslagiHazirla(c, d.kimlik, yapan); // F2b: onarım iş emri onaylı tekliften taslak gelir
  await c.query(`INSERT INTO dosya_statu_gecmisi (dosya_ref, onceki_statu, onceki_asama, yeni_statu, yeni_asama, gerekce, sonraki_sorumlu_rol, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [d.kimlik, d.statu, d.asama, yeni.statu, yeni.asama, gerekce, sonrakiRol ?? null, yapan]);
}


/** YG-047, YG-048, YG-049: Dosya Sorumlusu, Operasyon Müdürü, Teknik Uzman ve Teknik Müdür atanınca dosya Aktif olur ve keşif aşamasına geçer. */
async function aktifeGecir(c: PoolClient, id: string, yapan: string) {
  const d = (await c.query(`SELECT kimlik, statu, asama, oncelik, dosya_no, hasar_ilerleyebilir, yurt_disi, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
  if (d.statu !== 'Açılış Kontrolünde') return;
  const ekip = new Set((await c.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.rol as string));
  if (!['Dosya Sorumlusu', 'Operasyon Müdürü', 'Teknik Müdür'].every((r) => ekip.has(r)) || !(ekip.has('Teknik Uzman') || ekip.has('Sorumlu Teknik Uzman (Koordinatör)'))) return;
  await statuYaz(c, d, { statu: 'Aktif', asama: 'Keşif' }, 'Dosya ekibi tamamlandı', yapan, 'Dosya Sorumlusu');
  // YG-1486: yurt dışında randevu sayacı ulaşım planı tarihinden başlar; Dosya Sorumlusuna plan görevi açılır.
  if (!d.yurt_disi) await sureBaslat(c, { tur: 'Randevu İletişimi', oncelik: d.oncelik, baslangic: new Date(), dosya: id });
  else if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Ulaşım Planı', kategori: 'gorev', baslik: `${d.dosya_no} · Ulaşım Planı`, ozet: 'Yurt dışı dosyada randevu sayacı ulaşım planı tarihinden başlar; planı giriniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
  if (d.oncelik !== 'Kritik' && !d.yurt_disi) await (await import('./kesif_talebi.js')).kesifBaslat(c, id, d.dosya_no, yapan); // YG-1597; SDL-K10: açılışta seçilen firma varsa keşif iş emri kendiliğinden yayımlanır; DNT-133: yurt dışında keşif iş emri açılmaz, görev açılmaz
  else if (d.oncelik === 'Kritik') await (await import('./acil_degerlendirme.js')).acilDegerlendirmeGorevi(c, id, d.dosya_no); // YG-1483 (yurt dışı Normal/Yüksek dosyaya acil görev açılmaz)
  // YG-1596: hasar ilerleyebilir işaretli Yüksek dosyada Teknik Uzman ilk yanıtta görüntülü değerlendirme yapar.
  if (d.hasar_ilerleyebilir && d.oncelik === 'Yüksek') {
    const tu = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Teknik Uzman','Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL LIMIT 1`, [id])).rows[0];
    const gb = (await import('./toplanti.js')).gorusmeBaglantisiUret(process.env); // YG-1483: görüntülü görüşme bağlantısı karta eklenir
    await kartAc(c, { tur: 'Görüntülü Değerlendirme', kategori: 'gorev', baslik: `${d.dosya_no} · Görüntülü Değerlendirme`, ozet: `Hasar ilerleyebilir; keşfi beklemeden değerlendiriniz.${gb ? ` Görüntülü görüşme: ${gb}` : ''}`, oncelik: 'Yüksek', sahipKullanici: tu.kullanici_ref, nesneTuru: 'Dosya', nesneKimligi: id });
  }
}

/** YG-1530: Kritik ve Yüksek dışında boy ve gövde malzemesi dolmadan Teknik Uzman atanmaz. */
async function boyGovdeEksik(db: Db, id: string): Promise<boolean> {
  const r = (await db.query(`SELECT d.oncelik, y.tam_boy_m, y.govde_malzemesi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
  if (['Kritik', 'Yüksek'].includes(r.oncelik)) return false;
  return r.tam_boy_m === null || !r.govde_malzemesi || r.govde_malzemesi === 'Bilinmiyor';
}

/** YG-050: Saha Koordinatörünü zorunlu kılan durumlar; boş liste zorunluluk yok demektir. Teknik Müdürlük talebi ayrı akıştadır (saha-sorumlusu-talebi). */
export async function sahaSorumlusuGerekceleri(db: Db, dosya: string): Promise<string[]> {
  const d = (await db.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; if (!d) return [];
  const e = (await db.query(`SELECT count(DISTINCT kurulus_ref)::int firma, coalesce(sum(firma_bedeli_eur), 0)::float bedel, string_agg(coalesce(kapsam, ''), ' ') kapsam FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('AC', 'ON', 'EK', 'GR') AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı')`, [dosya])).rows[0];
  const l: string[] = [];
  if (d.oncelik === 'Kritik') l.push('Kritik Öncelik');
  if (e.firma >= 2) l.push('Aynı Sahada Birden Fazla Firma');
  if (/karaya al|çekek|cekek/i.test(e.kapsam ?? '')) l.push('Karaya Alma veya Çekek');
  const esik = Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'saha_sorumlusu_esik_eur'`)).rows[0]?.deger ?? 5000); // DNT-98: Mali Parametreler
  if (e.bedel > esik) l.push(`${esik.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} EUR Üzerinde İş`);
  if ((await (await import('./uyum.js')).dosyaIzinOlaylari(db, dosya)).length) l.push('Yüksek Riskli Çalışma'); // F5a-K11: kartela işaretine bağlı (serbest satırda kelime kuralı yedek)
  return l;
}

/**
 * YG-050, K32 (U1-063, U1-065; SDL-4, KLV-1): Saha Koordinatörü gerektiren durumda kart açılmaz ve dosyanın "iş kaldı" listesine "Zorunlu" satırı yazılmaz.
 * Atanmamışsa saha koordinasyonunu ve hakediş doğrulamasını Dosya Sorumlusu yürütür (KLV-1: "Saha Koordinatörü, yoksa Dosya Sorumlusu"); gerekçe Teknik Müdür
 * panosunda öneri olarak görünür (SSU-1 süre ikazı aynen). Eski sürümden açık kalan "Saha Koordinatörünü Ata" kartları (talep onayıyla açılanlar hariç) kapanır.
 */
export async function sahaSorumlusuIhtiyacIsle(db: Pool): Promise<number> {
  const { kartKapat } = await import('./is_motoru.js');
  let n = 0;
  for (const k of (await db.query(`SELECT nesne_kimligi FROM is_karti WHERE tur = 'Saha Koordinatörü Ataması' AND durum = 'Bekliyor' AND ozet LIKE 'Zorunlu:%' LIMIT 200`)).rows) { await kartKapat(db, 'Saha Koordinatörü Ataması', k.nesne_kimligi); n++; }
  return n;
}

/** YG-064: dosya ekranındaki yapılacaklar; sıradaki işlem, sorumlu ve eksik kayıtlar. Tamamlandıkça sonraki adım kendiliğinden açılır. */
/** YG-1757: dosya açılışında yat sahibinin cep telefonuyla parolasız portal hesabı açılır (giriş telefon + SMS kodu); numarada yat sahibi hesabı varsa yalnız bağlanır. */
export async function yatSahibiHesabi(c: PoolClient, dosya: string): Promise<string | null> {
  const t = (await c.query(`SELECT x.kimlik, x.taraf_ref, x.kisi_adi_soyadi, x.telefon, x.eposta, x.kullanici_ref, d.yazisma_dili FROM dosya_tarafi x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.dosya_ref = $1 AND x.taraf_rolu = 'Yat Sahibi' AND x.aktif AND x.telefon IS NOT NULL ORDER BY x.olusturma_zamani LIMIT 1`, [dosya])).rows[0];
  if (!t || t.kullanici_ref) return t?.kullanici_ref ?? null;
  const { kimlikNormalle } = await import('./kimlik.js'); const { GRUP_YAT } = await import('./portal.js');
  const tel = kimlikNormalle(t.telefon).telefon; if (!tel) return null;
  const var_ = (await c.query(`SELECT kimlik, kullanici_grubu FROM kullanici_hesabi WHERE cep_telefonu = $1`, [tel])).rows[0];
  if (var_ && var_.kullanici_grubu !== GRUP_YAT) return null;
  let h = var_?.kimlik as string | undefined;
  if (!h) {
    const ep = t.eposta && !(await c.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1 COLLATE "C")`, [t.eposta])).rowCount ? t.eposta : null;
    h = await hesapOlustur(c, { hesap_turu: 'Müşteri/Kurum', kullanici_grubu: GRUP_YAT, ad_soyad: (t.kisi_adi_soyadi ?? 'Yat Sahibi').trim(), kullanici_adi: tel, e_posta: ep, cep_telefonu: tel, dogrulama_yontemi: 'SMS kodu', tercih_dili: t.yazisma_dili === 'İngilizce' ? 'İngilizce' : 'Türkçe' });
    await rolAta(c, h, await rolId(c, 'Müşteri Portal Kullanıcısı'));
    await izYaz(c, { eylem: 'Yat Sahibi Hesabı Açıldı (Dosya Açılışı)', nesneTuru: 'Kullanıcı', nesneKimligi: h, sonuc: 'Başarılı' });
  }
  await c.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE kimlik = $1`, [t.kimlik, h]);
  if (t.taraf_ref) await tarafGuncelle(c, { kimlik: t.taraf_ref, kullanici_ref: null }, { kullanici_ref: h });
  return h;
}

export async function yapilacaklar(db: Db, d: { kimlik: string; statu: string; asama: string | null; oncelik: string; dosya_niteligi: string; musteri_turu?: string }) {
  // EKSD-29 (CEO 22.12.2026): sorumlu her satırda rol adıdır; kart bir kişiye verilmişse kişi ayrı alanda (kisi) gelir.
  // BAY-1 (CEO 30.12.2026): görev kartından gelen satır kartın kimliğini, üst rolünü ve son hatırlatmasını taşır (başkasının gecikmiş işine Sorumluya Hatırlat).
  const l: { is: string; sorumlu: string; kisi?: string | null; engel?: boolean; hedef?: string | null; form?: { hedef: string; rol?: string }; git?: { bolum?: string; dis?: string; yer?: string; not?: string }; kart?: string; ustRol?: string | null; hatirlatma?: string | null; bitir?: boolean; /** U6-Y06 (K42): Bugün dışı izleme kartı (ör. Garanti İzleme); iş sayılmaz, bilgi satırıdır */ bilgi?: boolean }[] = [];
  const ekip = new Set((await db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d.kimlik])).rows.map((r) => r.rol as string));
  if (d.statu === 'Açılış Kontrolünde') {
    // F3 (CEO 26.12.2026): ekip tek ekranda atanır; dört rolden eksik varsa tek satır "Dosya Ekibini Ata" (onay bekleyen öneri varsa onay kartı satırı görünür).
    const tuYok = !ekip.has('Teknik Uzman') && !ekip.has('Sorumlu Teknik Uzman (Koordinatör)'); const bg = tuYok && (await boyGovdeEksik(db, d.kimlik));
    const oneriBekliyor = Boolean((await db.query(`SELECT 1 FROM dosya_ekip_onerisi WHERE dosya_ref = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rowCount);
    if (!oneriBekliyor && (!ekip.has('Dosya Sorumlusu') || !ekip.has('Operasyon Müdürü') || !ekip.has('Teknik Müdür') || (tuYok && !bg))) l.push({ is: 'Dosya Ekibini Ata', sorumlu: 'Operasyon Müdürü', engel: true, form: { hedef: 'et-ata' } });
    if (bg) l.push({ is: 'Boy ve Gövde Malzemesini Tamamla', sorumlu: 'Dosya Sorumlusu', engel: true, form: { hedef: 'y-b' } });
  }
  // MT-3: acil kayıtta müşteri türü bilinmiyorsa Dosya Sorumlusu belirler; belirlenene kadar teklif hazırlanamaz.
  if (d.musteri_turu === 'Belirlenmedi') l.push({ is: 'Müşteri Türünü Belirle', sorumlu: 'Dosya Sorumlusu', engel: true, form: { hedef: 'mt-b' } });
  // YG-050, K32 (U1-065): Saha Koordinatörü gerekçesi iş satırı değildir; atanmamışsa Dosya Sorumlusu yürütür, öneri Teknik Müdür panosundadır.
  if (d.dosya_niteligi === 'Sigorta bağlantılı' && !(await db.query(`SELECT 1 FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 AND sigorta_hasar_dosya_no IS NOT NULL`, [d.kimlik])).rowCount) l.push({ is: 'Sigorta Hasar Dosya Numarasını Gir (Teklif Gönderilmeden Önce)', sorumlu: 'Dosya Sorumlusu' });
  // YG-1360: her yapılacak işin hedefi dosyanın en yakın açık süresidir; dosyaya bağlı bekleyen görev kartları sorumlu ve hedef zamanla eklenir.
  const hedef = (await db.query(`SELECT min(bitis) b FROM dosya_sure WHERE dosya_ref = $1 AND tamamlanma IS NULL`, [d.kimlik])).rows[0]?.b ?? null;
  for (const x of l) x.hedef ??= hedef ? new Date(hedef).toISOString() : null;
  // YG-1360: ekip atama işinde form (Atanacak Rol) ve rol bilinir; ekran bir adım tamamlanınca sıradakini açar.
  const ATA: Record<string, string> = { 'Dosya Sorumlusunu Ata': 'Dosya Sorumlusu', 'Operasyon Müdürünü Ata': 'Operasyon Müdürü', 'Teknik Uzmanı Ata': 'Teknik Uzman', 'Teknik Müdürü Ata': 'Teknik Müdür' };
  for (const x of l) { const r = ATA[x.is] ?? (x.is.startsWith('Saha Koordinatörünü Ata') ? 'Saha Koordinatörü' : undefined); if (r) x.form = { hedef: 'e-r', rol: r }; else if (x.is.startsWith('Sigorta Hasar Dosya Numarasını Gir')) x.form = { hedef: 'de-hn' }; }
  // YG-064, YG-636, V-1113: Aktif dosyada eksik zorunlu ve duruma bağlı formlar (kod gösterilmez); istisnası kayıtlı form listelenmez.
  if (d.statu === 'Aktif') {
    const zf = await import('./zorunlu_form.js'); const SORUMLU = zf.formSorumlusu; // BGN-2: Bugün ile ortak kural
    for (const f of (await zf.zorunluFormlar(db, d.kimlik)).filter((x) => !x.var && !['FR-OPS-009', 'FR-OPS-002'].includes(x.kod)))
      l.push({ is: `Form Bekleniyor: ${f.ad.split(' · ')[0]}`, sorumlu: zf.FORM_HEDEFI[f.kod]?.dis ?? SORUMLU(f.kod), hedef: hedef ? new Date(hedef).toISOString() : null, git: zf.FORM_HEDEFI[f.kod] }); // BLG-1: formun girildiği yer
  }
  const kartlar = (await db.query(`SELECT k.kimlik kart, k.bugun_disi, (SELECT u.rol_adi FROM rol u WHERE u.kimlik = k.ust_rol_ref) ust_rol, k.hatirlatma_zamani, k.tur, k.baslik, k.son_zaman, coalesce(r.rol_adi, (SELECT x.rol_adi FROM rol x WHERE x.kimlik = k.zincir[k.kademe + 1]), (SELECT e.rol FROM dosya_ekibi_atamasi e WHERE e.dosya_ref = $1::text::uuid AND e.kullanici_ref = k.sahip_kullanici_ref AND e.bitis_zamani IS NULL ORDER BY (e.rol = CASE k.tur WHEN 'Keşif Talebi Hazır' THEN 'Teknik Müdür' END) IS TRUE DESC /* RHB-4 (karar 128): aynı kişide Teknik Uzman da olsa iş Teknik Müdürün */ LIMIT 1), (SELECT 'Dosya Sorumlusu' FROM dosya x WHERE x.kimlik = $1::text::uuid AND x.dosya_sorumlusu_ref = k.sahip_kullanici_ref), (SELECT x.rol_adi FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = k.sahip_kullanici_ref AND a.atama_durumu = 'Aktif' ORDER BY (a.atama_turu IN ('Asıl', 'Olağan')) DESC, x.rol_adi LIMIT 1), '—') sorumlu, h.ad_soyad kisi FROM is_karti k LEFT JOIN kullanici_hesabi h ON h.kimlik = k.sahip_kullanici_ref LEFT JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.kategori = 'gorev' AND k.durum = 'Bekliyor' AND k.nesne_turu = 'Dosya' AND k.nesne_kimligi = $1 ORDER BY k.son_zaman NULLS LAST LIMIT 10`, [d.kimlik])).rows;
  // YG-1360: dosya ekranında formu bulunan görev kartları da formuyla gelir; adım tamamlanınca ekran sıradakini açar.
  const KART_FORMU: Record<string, string> = { 'İlerleme Özetini Gönder': 'io-s', 'Teslim Süresi Değerlendirmesi': 'ts-s', 'Teslim Süresi Değerlendirmesi Gecikti': 'ts-s' };
  const kartBag = (k: { kart: string; ust_rol: string | null; hatirlatma_zamani: Date | null }) => ({ kart: k.kart, ustRol: k.ust_rol ?? null, hatirlatma: k.hatirlatma_zamani ? new Date(k.hatirlatma_zamani).toISOString() : null });
  for (const k of kartlar) l.push({ is: k.baslik, sorumlu: k.sorumlu, kisi: k.kisi ?? null, hedef: k.son_zaman ? new Date(k.son_zaman).toISOString() : null, ...kartBag(k), ...(KART_FORMU[k.tur] ? { form: { hedef: KART_FORMU[k.tur]! } } : {}), ...(BUGUNE_DUSMEZ.has(k.tur) || k.bugun_disi ? { bitir: true } : {}) }); // K32: izin listesi dışı kart da bilgi satırıdır. SDL-M5: izleme kartı Bugün'e düşmez, burada satırdan kapanır
  // YG-1351 (V-1142): dosyadaki onay ve işlem kartları ile dosyaya bağlı kayıtların (teklif, cetvel, iş emri, rapor, kalite planı, garanti, fatura) açık kartları da sıradaki işlem olarak kimde olduğu ve hedef süresiyle görünür.
  const alt = Object.entries(DOSYA_TABLOSU).map(([tur, tablo]) => `(k.nesne_turu = '${tur}' AND k.nesne_kimligi IN (SELECT kimlik::text FROM ${tablo} WHERE dosya_ref = $2))`).join(' OR ');
  const bagli = (await db.query(`SELECT k.kimlik kart, (SELECT u.rol_adi FROM rol u WHERE u.kimlik = k.ust_rol_ref) ust_rol, k.hatirlatma_zamani, k.tur, k.baslik, k.kategori, k.son_zaman, k.bugun_disi, coalesce(r.rol_adi, (SELECT x.rol_adi FROM rol x WHERE x.kimlik = k.zincir[k.kademe + 1]), (SELECT e.rol FROM dosya_ekibi_atamasi e WHERE e.dosya_ref = $1::text::uuid AND e.kullanici_ref = k.sahip_kullanici_ref AND e.bitis_zamani IS NULL ORDER BY (e.rol = CASE k.tur WHEN 'Keşif Talebi Hazır' THEN 'Teknik Müdür' END) IS TRUE DESC /* RHB-4 (karar 128): aynı kişide Teknik Uzman da olsa iş Teknik Müdürün */ LIMIT 1), (SELECT 'Dosya Sorumlusu' FROM dosya x WHERE x.kimlik = $1::text::uuid AND x.dosya_sorumlusu_ref = k.sahip_kullanici_ref), (SELECT x.rol_adi FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = k.sahip_kullanici_ref AND a.atama_durumu = 'Aktif' ORDER BY (a.atama_turu IN ('Asıl', 'Olağan')) DESC, x.rol_adi LIMIT 1), '—') sorumlu, h.ad_soyad kisi FROM is_karti k LEFT JOIN kullanici_hesabi h ON h.kimlik = k.sahip_kullanici_ref LEFT JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.durum = 'Bekliyor' AND ((k.nesne_turu = 'Dosya' AND k.nesne_kimligi = $1 AND k.kategori <> 'gorev') OR ${alt}) ORDER BY k.son_zaman NULLS LAST LIMIT 15`, [d.kimlik, d.kimlik])).rows;
  for (const k of bagli) { if (k.tur === 'Dosya Ekibi Ataması' && l.some((x) => x.form?.hedef === 'et-ata')) continue; /* F3: aynı iş formlu satırda */ const is = k.kategori === 'onay' ? `Onay Bekliyor: ${k.baslik}` : k.baslik; if (!l.some((x) => x.is === is)) l.push({ is, sorumlu: k.sorumlu, kisi: k.kisi ?? null, hedef: k.son_zaman ? new Date(k.son_zaman).toISOString() : null, ...(k.kategori === 'onay' ? {} : kartBag(k)), ...(k.kategori !== 'onay' && (k.bugun_disi || BUGUNE_DUSMEZ.has(k.tur)) ? { bilgi: true } : {}) }); } // U6-Y06 (K42): Bugün dışı izleme kartı (Garanti İzleme) iş sayılmaz; dosyada bilgi satırı olarak yazılır
  return l;
}

/** YG-065, YG-1468: aşama kapıları. Teklif öncesi marka, boy, gövde malzemesi ve tahrik zorunludur. Modüller kendi kapısını ekler. */
type Kapi = (db: Db, d: { kimlik: string; yat_ref: string; oncelik: string }) => Promise<string | null>;
const KAPILAR = new Map<string, Kapi[]>();
export function kapiKaydet(asama: string, f: Kapi) { KAPILAR.set(asama, [...(KAPILAR.get(asama) ?? []), f]); }
/** F2a (CEO 25.12.2026): iş akışı aşamayı kendiliğinden bir sonraki aşamaya geçirir (keşif paketi ortak onayı → Teklif). Kapı engeli varsa aşama değişmez ve engel döner. */
export async function asamaKendiliginden(c: PoolClient, dosya: string, asama: string, gerekce: string, yapan: string | null): Promise<string | null> {
  const d = (await c.query(`SELECT kimlik, statu, asama, yat_ref, oncelik FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.statu !== 'Aktif' || ASAMALAR[ASAMALAR.indexOf(d.asama) + 1] !== asama) return null;
  for (const k of KAPILAR.get(asama) ?? []) { const h = await k(c, d); if (h) return h; }
  await statuYaz(c, d, { statu: 'Aktif', asama }, gerekce, yapan, 'Dosya Sorumlusu');
  return null;
}
/**
 * Teklif için gerekli yat bilgilerinden eksik olanlar. THR-1 (CEO 30.12.2026): tahrik "Bilinmiyor" gövdedeki gibi eksik sayılır.
 * SDL-K8 (CEO 31.12.2026): "Diğer" ile elle yazılan marka ve model (listeye ekleme onayı beklese de) eksik sayılmaz; dosya elle girilen değerle ilerler.
 */
export async function yatEksikleri(db: Db, yat: string): Promise<string[]> {
  const y = (await db.query(`SELECT marka_model_ref, marka_diger, tam_boy_m, govde_malzemesi, tahrik_turu FROM yat WHERE kimlik = $1`, [yat])).rows[0];
  if (!y) return [];
  return [!(y.marka_model_ref || y.marka_diger) && 'marka', y.tam_boy_m === null && 'boy', (!y.govde_malzemesi || y.govde_malzemesi === 'Bilinmiyor') && 'gövde malzemesi', (!y.tahrik_turu?.trim() || y.tahrik_turu.trim().toLocaleLowerCase('tr') === 'bilinmiyor') && 'tahrik'].filter(Boolean) as string[];
}
type Yapan = { kullanici: string; oturum?: string; adres?: string; iliski?: string };
export type YatGirdisi = { /** DMO-7 */ yatTipi?: string; bayrak?: string; boy?: number; govde?: string; tahrik?: string; kaynak?: string; teyit?: string; markaModelId?: string; markaDiger?: string; modelDiger?: string };
/**
 * S5 (kılavuz yürüyüşü): "Diğer" ile girilen yat doğrulanmış marka-modele geçince o adın bekleyen Marka Model Onayı kartı "Doğrulanmış modele geçildi" notuyla kapanır.
 * Aynı Diğer adını kullanan başka yat varsa kart açık kalır; kart bu yata bağlıysa o yata aktarılır.
 */
async function markaModelKartiniKapat(db: Db, yat: string, md: string, mo: string, yapan: string) {
  const kart = (await db.query(`SELECT kimlik, nesne_kimligi FROM is_karti WHERE tur = 'Marka Model Onayı' AND durum IN ('Bekliyor', 'İade Edildi') AND lower(ozet) = lower($1)`, [`${md} / ${mo}`])).rows as { kimlik: string; nesne_kimligi: string }[];
  if (!kart.length) return;
  const diger = (await db.query(`SELECT kimlik FROM yat WHERE kimlik <> $1 AND marka_model_ref IS NULL AND lower(trim(marka_diger)) = lower($2) AND lower(trim(model_diger)) = lower($3) ORDER BY olusturma_zamani LIMIT 1`, [yat, md, mo])).rows[0]?.kimlik as string | undefined;
  if (diger) { for (const k of kart) if (k.nesne_kimligi === yat) await kartGuncelle(db, { kimlik: k.kimlik }, { nesneTuru: 'Yat', nesneKimligi: diger }); return; }
  const kimlikler = kart.map((k) => k.kimlik);
  if (!(await kartlariKapat(db, { kimlik: kimlikler, durum: ['Bekliyor', 'İade Edildi'] }))) return;
  await kartGuncelle(db, { kimlik: kimlikler }, { ozetEk: ' · Doğrulanmış modele geçildi' });
  await izYaz(db, { aktor: yapan, eylem: 'Marka Model Onayı Kartı Kapandı', nesneTuru: 'Yat', nesneKimligi: yat, yeni: { markaDiger: md, modelDiger: mo }, gerekce: 'Doğrulanmış modele geçildi', sonuc: 'Başarılı' });
}
/**
 * CEO 17.12.2026, YG-093, YG-1528: yatın marka ve modeli (listeden veya "Diğer"); Diğer adına Marka Model Onayı kartı dosyanın Operasyon Müdürüne açılır (MRK-3). Hata metni veya null döner.
 * Dosya sayfası (Marka ve Modeli Kaydet) ve F3 açılış ekranı aynı işlevi kullanır.
 */
export async function yatMarkaYaz(db: Db, yat: string, g: YatGirdisi, yapan: Yapan, dosya?: string): Promise<string | null> {
  if (g.markaModelId) {
    if (!UUID.test(g.markaModelId) || !(await db.query(`SELECT 1 FROM yat_marka_model WHERE kimlik = $1`, [g.markaModelId])).rowCount) return 'Marka veya model bulunamadı.';
    const once = (await db.query(`SELECT marka_diger, model_diger FROM yat WHERE kimlik = $1 AND marka_model_ref IS NULL`, [yat])).rows[0] as { marka_diger: string | null; model_diger: string | null } | undefined;
    await yatKayitGuncelle(db, { kimlik: esit(yat) }, { marka_model_ref: g.markaModelId, marka_diger: null, model_diger: null, diger_onay_durumu: null });
    if (once?.marka_diger && once.model_diger) await markaModelKartiniKapat(db, yat, once.marka_diger.trim(), once.model_diger.trim(), yapan.kullanici);
  } else {
    const md = g.markaDiger?.trim() ?? ''; const mo = g.modelDiger?.trim() ?? '';
    if (!md || !mo) return '"Diğer" seçildiğinde marka ve modeli yazınız; bilinmiyorsa "Bilinmiyor" yazınız.';
    await yatKayitGuncelle(db, { kimlik: esit(yat) }, { marka_model_ref: null, marka_diger: md, model_diger: mo, diger_onay_durumu: 'Bekliyor' });
    // SDL-M6 (CEO 31.12.2026): elle yazılan ad hemen geçerlidir; kayıt başına kart açılmaz, Operasyon Müdürünün haftalık Marka/Model Toplu Onayı listesine girer.
    void dosya;
  }
  await izYaz(db, { aktor: yapan.kullanici, oturum: yapan.oturum, eylem: 'Yat Marka ve Modeli Girildi', nesneTuru: 'Yat', nesneKimligi: yat, yeni: { markaModelId: g.markaModelId ?? null, markaDiger: g.markaDiger ?? null, modelDiger: g.modelDiger ?? null }, sonuc: 'Başarılı', adres: yapan.adres, iliski: yapan.iliski });
  return null;
}
/** YG-1530, YG-1529: boy, gövde malzemesi, tahrik ve kaynağı (boy veya gövde kaynaksız yazılmaz); katalog teyidi. Hata metni veya null döner. */
export async function yatTeknikYaz(db: Db, yat: string, g: YatGirdisi, yapan: Yapan): Promise<string | null> {
  const eski = (await db.query(`SELECT tam_boy_m, govde_malzemesi, tahrik_turu, katalog_teyit FROM yat WHERE kimlik = $1`, [yat])).rows[0];
  const kaynak = ['Ruhsat', 'Telefon (kaptan / yat sahibi)', 'Teknik Uzman keşfi'].includes(g.kaynak ?? '') || /^Diğer: S/.test(g.kaynak ?? '') ? g.kaynak!.trim().slice(0, 200) : null; // CEO 30.12.2026: Diğer + yazılan kaynak
  if ((g.boy !== undefined || g.govde) && !kaynak) return 'Bilginin kaynağını seçiniz.';
  if (g.boy !== undefined && !(g.boy > 0)) return 'Boy geçersiz.';
  if (g.govde && !['Fiber', 'Ahşap', 'Çelik', 'Alüminyum', 'Bilinmiyor'].includes(g.govde)) return 'Gövde malzemesi geçersiz.';
  // YG-1529: katalog değerini Teknik Uzman teyit eder veya düzeltir; düzeltme denetim izine yazılır.
  if (g.teyit && !['Teyit edildi', 'Düzeltildi'].includes(g.teyit)) return 'Teyit değeri geçersiz.';
  await yatGuncelleTamBoyM(db, [yat, g.boy ?? null, g.govde ?? null, g.tahrik?.trim() || null, kaynak, g.teyit ?? null]);
  await izYaz(db, { aktor: yapan.kullanici, oturum: yapan.oturum, eylem: 'Yat Bilgisi Tamamlandı', nesneTuru: 'Yat', nesneKimligi: yat, eski, yeni: g, sonuc: 'Başarılı', adres: yapan.adres, iliski: yapan.iliski });
  return null;
}
/** Dosyada etkin Teknik Uzman (veya Sorumlu Teknik Uzman) ataması var mı. */
async function teknikUzmanVar(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL LIMIT 1`, [dosya])).rowCount);
}
/** F3: dosyada tek ekranlı ekip ataması sürüyor mu (bekleyen Dosya Ekibini Ata kartı veya onay bekleyen ya da iade edilmiş ekip önerisi). */
async function ekipToplamaBekliyor(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Dosya Ekibi Ataması' AND nesne_kimligi = $1 AND durum = 'Bekliyor' AND baslik LIKE '%· Dosya Ekibini Ata' UNION ALL SELECT 1 FROM dosya_ekip_onerisi WHERE dosya_ref = $1::uuid AND durum IN ('Bekliyor', 'İade Edildi') LIMIT 1`, [dosya])).rowCount);
}

/** YG-158: yetkisiz kaynaktan (Yat Sahibi veya geçerli yetki kaydı olan taraf dışından) gelen talimat ve karar doğrulanmadan hiçbir aşama kapısı geçilmez. */
for (const a of ASAMALAR.slice(1)) kapiKaydet(a, async (db, d) => {
  const n = (await db.query(`SELECT count(*)::int n FROM talimat_kaydi WHERE dosya_ref = $1 AND tur IN ('Talimat', 'Karar') AND NOT kaynak_yetkili AND kaynak_sonucu IS NULL`, [d.kimlik])).rows[0].n;
  return n ? `Yetkisiz kaynaktan gelen ${n} talimat/karar kaydı doğrulanmamıştır; Talimat ve Karar Kayıtlarından doğrulayınız veya dikkate almayınız.` : null;
});
/**
 * KŞF-1 (CEO 01.01.2027, karar 113): "Keşif yapmadan teklif olmaz." Hasar onarımı dosyasında keşif tamamlanmadan teklif aşamasına geçilmez ve teklif hazırlanmaz.
 * Keşif tamamlandı sayılır: keşif paketi yolunda firmanın teknik raporuyla keşif paketi gelmişse (Kontrolde ya da Onaylandı); paket yolu dışında
 * (yurt dışı, keşif iş emri olmayan dosya) keşif kaydı Tamamlandı ise ya da paketten önceki akışta firma teknik raporu girilmişse.
 * Hasar onarımı dışındaki hizmet türlerinde keşif kavramı yoktur; engel uygulanmaz. Acil ilk tedbir teklifi (acilTedbir) ve Kritik öncelikli dosya (önceki saha kapısı,
 * YG-065 acil müdahale) bu engeli beklemez. Karar 114: Operasyon Müdürü (vekili, ikizi) veya Teknik Müdür gerekçeyle keşifsiz teklife izin verirse engel kalkar.
 */
export const KESIF_ENGELI = 'Teklif için önce keşfin tamamlanması gerekir; keşif raporu gelince teklif açılır.';
export const KESIFSIZ_IZIN_NOTU = 'Keşifsiz teklif için Operasyon Müdürü ya da Teknik Müdür izin verebilir.';
export const KESIFSIZ_IZIN_ROLLERI = ['Operasyon Müdürü', 'Teknik Müdür'];
/** Karar 114: kişi Operasyon Müdürü ya da Teknik Müdür rolünü asıl, ikiz görev ya da vekâletle etkin tutuyor mu; tutuyorsa rol adı. */
export async function kesifsizIzinRolu(db: Db, kullanici: string): Promise<string | null> {
  return ((await db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) ORDER BY array_position($2::text[], r.rol_adi) LIMIT 1`, [kullanici, KESIFSIZ_IZIN_ROLLERI])).rows[0]?.rol_adi as string | undefined) ?? null;
}
export async function kesifTamamEngeli(db: Db, dosya: string): Promise<string | null> {
  const r = (await db.query(`SELECT d.hizmet_turu = 'Hasar onarımı' AND d.oncelik <> 'Kritik' AND d.kesifsiz_teklif_izni IS NULL hasar,
      EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.dosya_ref = d.kimlik AND p.durum IN ('Kontrolde', 'Onaylandı') AND p.firma_raporu_ref IS NOT NULL)
      OR EXISTS (SELECT 1 FROM kesif k WHERE k.dosya_ref = d.kimlik AND k.durum = 'Tamamlandı')
      OR (NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.dosya_ref = d.kimlik) AND EXISTS (SELECT 1 FROM firma_teknik_raporu f WHERE f.dosya_ref = d.kimlik)) tamam
    FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0] as { hasar: boolean; tamam: boolean } | undefined;
  return r?.hasar && !r.tamam ? KESIF_ENGELI : null;
}
kapiKaydet('Teklif', async (db, d) => {
  const eksik = await yatEksikleri(db, d.yat_ref);
  return eksik.length ? `Teklife geçmek için yat bilgisi eksik: ${eksik.join(', ')}.` : null;
});
kapiKaydet('Teklif', async (db, d) => kesifTamamEngeli(db, d.kimlik));
// YG-065: Uygulamaya onaylanmış teklif, Kontrole tamamlanmış iş emirleri, Teslime tamamlanmış kontrol listeleri olmadan geçilmez. Acil ilk tedbir (acil müdahale) bu kapıları beklemez.
kapiKaydet('Uygulama', async (db, d) => ((await db.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu = 'Karar' AND karar IS NOT NULL AND karar <> 'Ret' LIMIT 1`, [d.kimlik])).rowCount ? null : 'Uygulamaya geçmek için onaylanmış bir fiyat teklifi gerekir.'));
kapiKaydet('Kontrol', async (db, d) => {
  const r = (await db.query(`SELECT count(*) FILTER (WHERE statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti'))::int n, count(*) FILTER (WHERE statu IN ('İç Onayda', 'Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu'))::int acik FROM is_emri WHERE dosya_ref = $1`, [d.kimlik])).rows[0];
  if (!r.n) return 'Kontrole geçmek için yayımlanmış bir iş emri gerekir.';
  // BLG-2 (CEO 29.12.2026): keşif iş emri onarım işi değildir; Kontrole geçmek için en az bir onarım, ek, garanti, acil veya planlı hizmet iş emri gerekir.
  if (!(await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu <> 'KN' AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') LIMIT 1`, [d.kimlik])).rowCount) return 'Kontrole geçmek için onarım iş emri gerekir; keşif iş emri sayılmaz.';
  if (r.acik) return `Kontrole geçmek için ${r.acik} iş emrinin tamamlanması gerekir.`;
  // DNT-126: firmanın "İş Tamamlandı" bildirimi teknik kabul değildir; onarım, ek ve garanti iş emirlerinde LGM'nin teknik kabulü aranır.
  const tk = (await db.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK', 'GR') AND statu = 'Tamamlandı' AND coalesce(teknik_kabul_sonucu, '') NOT IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü')`, [d.kimlik])).rows[0].n;
  return tk ? `Kontrole geçmek için ${tk} iş emrinin teknik kabulü bekleniyor.` : null;
});
kapiKaydet('Teslim', async (db, d) => {
  const n = (await db.query(`SELECT count(*)::int n FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Taslak'`, [d.kimlik])).rows[0].n;
  if (n) return `Teslime geçmek için ${n} kontrol listesinin tamamlanması gerekir.`;
  // DNT-136 (CEO 17.12.2026): onarım veya ek iş emri olan dosyada en az bir kontrol listesi tamamlanmadan teslime geçilmez (önceden liste hiç açılmadıysa geçiliyordu).
  const on = (await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') LIMIT 1`, [d.kimlik])).rowCount;
  if (on && !(await db.query(`SELECT 1 FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Tamamlandı' LIMIT 1`, [d.kimlik])).rowCount) return 'Teslime geçmek için en az bir kontrol listesinin doldurulup onaylanması gerekir.';
  return null;
});

/** YG-1440: süresi dolan yat belgesi yeniden istenir; yatın açık dosyalarının Dosya Sorumlusuna bir kez görev düşer. */
export async function belgeSuresiIsle(db: Pool, simdi = new Date()): Promise<number> {
  const bugun = new Date(simdi.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  const { rows } = await db.query(`SELECT b.kimlik, b.ad, b.bag_kimligi yat, b.gecerlilik_bitis::text bitis FROM belge b WHERE b.bag_turu = 'Yat' AND b.gecerlilik_bitis < $1::date AND b.yenileme_istendi IS NULL`, [bugun]);
  let n = 0;
  for (const b of rows) {
    const dosyalar = (await db.query(`SELECT kimlik, dosya_no, dosya_sorumlusu_ref FROM dosya WHERE yat_ref::text = $1 AND statu NOT IN ('Kapalı', 'İptal') AND dosya_sorumlusu_ref IS NOT NULL`, [b.yat])).rows;
    for (const d of dosyalar) { await kartAc(db, { tur: 'Süresi Dolan Yat Belgesi', kategori: 'gorev', baslik: `${d.dosya_no} · Süresi Dolan Belge: ${b.ad}`, ozet: `Geçerlilik bitişi ${b.bitis.split('-').reverse().join('.')}. Güncel belgeyi yat sahibinden veya yetkilisinden isteyerek yat kaydına yükleyiniz.`, sahipKullanici: d.dosya_sorumlusu_ref, sonZaman: new Date(simdi.getTime() + 3 * 86_400_000), nesneTuru: 'Dosya', nesneKimligi: d.kimlik }); n++; }
    await belgeGuncelle(db, { kimlik: b.kimlik }, { yenileme_istendi: simdi });
  }
  return n;
}

/** Dosya açılışında çalışan modül kancaları (yat sahibi beyanı, uygulama bağlantısı). */
type AcilisKancasi = (c: PoolClient, dosya: string, web: string, yapan: string) => Promise<void>;
const ACILIS: AcilisKancasi[] = [];
export function acilisKancasi(f: AcilisKancasi) { ACILIS.push(f); }
// YG-1245, YG-096 (bayrak, ticari/özel kullanım, klas durumu ve kuruluşu): eksik yat bilgisi kaynaksız doldurulmaz ve görünür kalır.
// F3-K1 A (CEO 26.12.2026): "Eksik Yat Bilgisi" ve "Eksik Klas ve Kullanım Bilgisi" iş kartları artık açılmaz; eksiklik yalnız Dosya sayfasının üstündeki
// yönlendirme satırında görünür (RK2-A deseni; GET /dosya/:id eksikYat ve eksikKlas). Bu eksikliklerin engellediği geçişler (Teklif kapısı, YG-1245) aynen durur.
const MUSTERI_TURLERI = ['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi'];
/** OND-17: fatura/proforma veya tahsilat kaydı oluşmuş dosyada müşteri türü değiştirilmez (ödeme kayıtları eski türe göre kuruldu). */
async function musteriTuruDegisikligiEngeli(db: Db, dosya: string): Promise<string | null> {
  const f = (await db.query(`SELECT (SELECT count(*)::int FROM musteri_faturasi WHERE dosya_ref = $1) fatura, (SELECT count(*)::int FROM tahsilat WHERE dosya_ref = $1) tahsilat`, [dosya])).rows[0];
  if (f.tahsilat) return 'Bu dosyada tahsilat kaydı oluştuğu için müşteri türü değiştirilemez; düzeltme için Muhasebe ve Finans Uzmanı ile iade/düzeltme kaydı açılmalıdır.';
  if (f.fatura) return 'Bu dosyada proforma veya fatura kaydı oluştuğu için müşteri türü değiştirilemez; önce kaydın iptali ve düzeltmesi gerekir.';
  return null;
}
/** OND-17: yeni müşteri türü, dosya niteliği ve ödeme sorumlusu yazılır (ödeme akışı bu alanlardan kurulur); değişiklik denetim izine geçer. */
async function musteriTuruUygula(db: Db, dosya: string, eski: string, tur: string, gerekce: string, aktor: string): Promise<void> {
  const sig = tur === 'Sigorta Şirketi';
  await dosyaAlanYaz(db, dosya, { musteri_turu: tur, dosya_niteligi: sig ? 'Sigorta bağlantılı' : 'Doğrudan hizmet', odeme_sorumlusu: sig ? ['Sigorta'] : ['Yat sahibi'], guncelleme_zamani: SIMDI });
  await izYaz(db, { aktor, eylem: 'Müşteri Türü Değiştirildi', nesneTuru: 'Dosya', nesneKimligi: dosya, eski: { musteri_turu: eski }, yeni: { musteri_turu: tur }, gerekce, sonuc: 'Başarılı' });
}
kapanisKaydet('Müşteri Türü Değişikliği', async (c, k, karar, yapan) => {
  if (karar !== 'Onayla' || !k.nesne_kimligi) return;
  const tur = MUSTERI_TURLERI.find((t) => (k.ozet ?? '').startsWith(`Yeni Müşteri Türü: ${t} ·`)); if (!tur) return;
  if (await musteriTuruDegisikligiEngeli(c, k.nesne_kimligi)) throw Object.assign(new Error('Dosyada fatura veya tahsilat kaydı oluştuğu için müşteri türü değiştirilemez.'), { statusCode: 409 });
  const eski = (await c.query(`SELECT musteri_turu FROM dosya WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0]?.musteri_turu as string;
  await musteriTuruUygula(c, k.nesne_kimligi, eski, tur, (k.ozet ?? '').split('Gerekçe: ')[1] ?? '', yapan);
});
/** YG-096: klas ve kullanım bilgisinden eksik olanlar (bayrak, kullanım, klas durumu, klaslıysa klas kuruluşu). */
export async function klasEksikleri(db: Db, yat: string): Promise<string[]> {
  const d = (await db.query(`SELECT bayrak, kullanim_amaci, klas_durumu, klas_kurulusu FROM yat WHERE kimlik = $1`, [yat])).rows[0]; if (!d) return [];
  return [!d.bayrak && 'bayrak', !d.kullanim_amaci && 'kullanım (ticari/özel)', !d.klas_durumu && 'klas durumu', d.klas_durumu === 'Evet' && !d.klas_kurulusu && 'klas kuruluşu'].filter(Boolean) as string[];
}

/** F5a-B8: acil geçici açılışta eksik varken satır (gerekçe, tamamlama tarihi, süre aşıldı); eksik kalmayınca veya acil açılış değilse null. */
export async function acilAcilisSatiri(db: Db, dosya: string, eksikSayisi: number): Promise<{ gerekce: string | null; hedef: string | null; asildi: boolean } | null> {
  if (!eksikSayisi) return null;
  const d = (await db.query(`SELECT acil_gecici_acilis, eksik_alan_gerekcesi, tamamlama_hedef_tarihi::text hedef, tamamlama_hedef_tarihi < (now() AT TIME ZONE 'Europe/Istanbul')::date asildi FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  return d?.acil_gecici_acilis ? { gerekce: d.eksik_alan_gerekcesi ?? null, hedef: d.hedef ?? null, asildi: Boolean(d.asildi) } : null;
}

/** YG-025: dosyada ve yat sahibi kaydında eksik kalan alanlar (yat bilgileri YG-1245 ve YG-096 görevlerindedir). */
export async function dosyaEksikleri(db: Db, dosya: string): Promise<string[]> {
  const d = (await db.query(`SELECT d.olay_tarihi, t.kimlik taraf, t.telefon, t.eposta, t.vergi_no, t.tckn, t.kisi_turu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN taraf t ON t.kimlik = y.yat_sahibi_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d) return [];
  return [!d.olay_tarihi && 'Olay tarihi', !d.taraf && 'Yat sahibi kaydı', d.taraf && !d.telefon && 'Yat sahibi telefonu', d.taraf && !d.eposta && 'Yat sahibi e-posta adresi',
    d.taraf && !d.vergi_no && !d.tckn && (d.kisi_turu === 'Tüzel kişi' ? 'Yat sahibi vergi numarası' : 'Yat sahibi TC kimlik veya vergi numarası')].filter(Boolean) as string[];
}
// YG-025: acil geçici açılışta eksik alan gerekçesi ve tamamlama tarihi dosyada saklanır.
// F5a-B8 (CEO 27.12.2026, A): "Acil Açılış Eksikleri" kartı artık açılmaz; eksikler tamamlanana kadar Dosya sayfasının üstünde tek satır yönlendirme görünür
// (GET /dosya/:id acilAcilis: gerekçe, tamamlama tarihi, süre aşıldı mı). Açık eski kartlar kurulumda Yerine Geçti olur.
acilisKancasi(async () => {
  // F3-K1 A (CEO 26.12.2026): eksik dosya alanları için "Eksik Dosya Bilgisi" kartı artık açılmaz; eksiklik Dosya sayfasının üstündeki yönlendirme satırında görünür (GET /dosya/:id eksikDosya).
});

/**
 * YG-036: görüş ayrılığında üst kademeye. Sahibi olmayan kademe atlanır.
 * K9C-K3 (CEO 23.12.2026, A): Operasyon Müdürü ile Teknik Müdür arasındaki ilk görüş ayrılığından sonra konu doğrudan Teknik ve Operasyon Direktörüne gider (adım üç kez tekrarlanmaz).
 */
const DUSURME_KADEMELERI = [['Operasyon Müdürü', 'Teknik Müdür'], ['Teknik ve Operasyon Direktörü']];

async function dusurmeKarti(c: PoolClient, t: { kimlik: string; dosya_no: string; yeni_oncelik: string; gerekce: string; talep_eden_ref: string }, kademe: number): Promise<boolean> {
  for (let k = kademe; k < DUSURME_KADEMELERI.length; k++) {
    const roller = DUSURME_KADEMELERI[k]!;
    const zincir: string[] = [];
    for (const r of roller) { const id = await rolId(c, r); if ((await rolSahipleri(c, id)).length) zincir.push(id); }
    if (zincir.length < roller.length) continue;
    await c.query(`UPDATE oncelik_talebi SET kademe = $2 WHERE kimlik = $1`, [t.kimlik, k]);
    await kartAc(c, { tur: 'Öncelik Düşürme', baslik: `${t.dosya_no} · Öncelik Düşürme: ${t.yeni_oncelik}`, ozet: t.gerekce, hazirlayan: t.talep_eden_ref, zincir, nesneTuru: 'Öncelik Talebi', nesneKimligi: t.kimlik });
    return true;
  }
  return false;
}

kapanisKaydet('Öncelik Düşürme', async (c, k, karar, yapan) => {
  const t = (await c.query(`SELECT t.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.statu, d.asama FROM oncelik_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t || t.durum !== 'Bekliyor') return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE oncelik_talebi SET durum = 'Onaylandı', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
    await c.query(`UPDATE dosya SET oncelik = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [t.dosya_ref, t.yeni_oncelik]);
    await izYaz(c, { aktor: yapan, eylem: 'Öncelik Düşürüldü', nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref, eski: { oncelik: t.eski_oncelik }, yeni: { oncelik: t.yeni_oncelik }, gerekce: t.gerekce, sonuc: 'Başarılı' });
  } else if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') {
    // İade motorda hazırlayana döner; burada görüş ayrılığıdır, üst kademeye taşınır.
    await kartlariKapat(c, { nesne: t.kimlik, tur: 'Öncelik Düşürme', durum: ['Bekliyor', 'İade Edildi'] }, 'Reddedildi');
    // K9C-K3: Müdürler kademesindeki ret Direktöre çıkar; Direktör kartındaki ret talebi kapatır. K9C-K3 öncesi açılmış talepte (kademe 1–2, Müdürler kartı) de karta bakılır.
    const zincir: string[] = k.kimlik ? (await c.query(`SELECT zincir FROM is_karti WHERE kimlik = $1`, [k.kimlik])).rows[0]?.zincir ?? [] : [];
    const direktorde = k.kimlik ? zincir.includes(await rolId(c, 'Teknik ve Operasyon Direktörü')) : t.kademe >= 3 || t.kademe === DUSURME_KADEMELERI.length - 1;
    if (direktorde || !(await dusurmeKarti(c, t, DUSURME_KADEMELERI.length - 1))) await c.query(`UPDATE oncelik_talebi SET durum = 'Reddedildi', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  }
});

kapanisKaydet('Beklemede Uzatma', async (c, k, karar, yapan) => {
  if (karar !== 'Onayla') return;
  const r = await c.query(`UPDATE beklemede_isareti SET hedef_tarih = hedef_tarih + 15, uzatma_sayisi = uzatma_sayisi + 1, uzatma_gerekcesi = $2, uzatma_onaylayan_ref = $3, guncelleme_zamani = now() WHERE kimlik = $1 AND kaldirilma_zamani IS NULL RETURNING dosya_ref, hedef_tarih`, [k.nesne_kimligi, k.ozet, yapan]);
  if (r.rows[0]) await izYaz(c, { aktor: yapan, eylem: 'Beklemede Uzatıldı', nesneTuru: 'Dosya', nesneKimligi: r.rows[0].dosya_ref, gerekce: k.ozet ?? undefined, sonuc: 'Başarılı' });
});

/** YG-068, YG-069: 10. günde yükseltme; 45. günde Devam / Askı / Kapanış karar noktası. Otomatik kapanmaz. */
export async function beklemedeIsle(db: Pool, simdi = new Date()): Promise<number> {
  if ((await db.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL UNION ALL SELECT 1 FROM kesinti WHERE tur = 'Kesinti' AND durum = 'Açık' LIMIT 1`)).rowCount) return 0; // YG-1629; TZ-1: sistem kesintisinde süreler durur
  let n = 0;
  const opm = await rolId(db, 'Operasyon Müdürü');
  const { rows } = await db.query(`SELECT b.kimlik, b.dosya_ref, b.neden, b.olusturma_zamani, b.eskalasyon_zamani, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM beklemede_isareti b JOIN dosya d ON d.kimlik = b.dosya_ref WHERE b.kaldirilma_zamani IS NULL AND b.gun45_karari IS NULL`);
  for (const r of rows) {
    const gun = (simdi.getTime() - new Date(r.olusturma_zamani).getTime()) / 86_400_000;
    if (gun >= 10 && !r.eskalasyon_zamani) {
      await db.query(`UPDATE beklemede_isareti SET eskalasyon_zamani = $2 WHERE kimlik = $1`, [r.kimlik, simdi]);
      await bildir(db, { olay: `beklemede-10:${r.kimlik}`, kullanicilar: await rolSahipleri(db, opm), baslik: `Beklemede 10. Gün: ${r.dosya_no}`, ozet: `Neden: ${r.neden}`, eposta: true }, simdi);
      n++;
    }
    if (gun >= 45 && await birKez(db, 'beklemede_45', r.kimlik)) {
      await kartAc(db, { tur: 'Beklemede 45. Gün Kararı', kategori: 'islem', baslik: `${r.dosya_no} · Beklemede 45. Gün Kararı`, ozet: `Neden: ${r.neden}. Devam, Kontrollü Askıda veya Kapanış kararı veriniz.`, sahipRol: opm, nesneTuru: 'Beklemede', nesneKimligi: r.kimlik });
      n++;
    }
  }
  return n;
}

/**
 * SSU-1 (CEO 14.12.2026): zorunlu Saha Koordinatörü ataması bekleyen dosyada hedef, dosyanın en yakın açık süresidir (Yapılacaklar ile aynı).
 * Kalan süre toplamın dörtte birine inince (sureRengi sarı eşiği) Teknik Müdüre bir kez ön uyarı; süre aşılınca Teknik Müdüre ve bağlı
 * olduğu Direktöre bir kez aşım bildirimi gider. Gönderim zamanı zamanlanmis_is içinde kalır ve uyarı kartında görünür.
 */
export const SS_IKAZ = { onUyari: 'ss_on_uyari', asim: 'ss_asim' } as const;
export async function sahaSorumlusuHedefi(db: Db, dosya: string): Promise<{ baslangic: Date; bitis: Date } | null> {
  const s = (await db.query(`SELECT s.baslangic, s.bitis + make_interval(secs => ${DURAK_SN}) bitis FROM dosya_sure s WHERE s.dosya_ref = $1 AND s.tamamlanma IS NULL ORDER BY 2 LIMIT 1`, [dosya])).rows[0];
  return s ? { baslangic: new Date(s.baslangic), bitis: new Date(s.bitis) } : null;
}
export async function sahaSorumlusuIkazIsle(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.statu NOT IN ('Kapalı', 'Teknik Kapalı')
      AND NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Saha Koordinatörü' AND a.bitis_zamani IS NULL)
      AND NOT EXISTS (SELECT 1 FROM zamanlanmis_is z WHERE z.ad = $1 AND z.anahtar = d.kimlik::text)
      AND EXISTS (SELECT 1 FROM dosya_sure s WHERE s.dosya_ref = d.kimlik AND s.tamamlanma IS NULL)`, [SS_IKAZ.asim]);
  if (!rows.length) return 0;
  const tm = await rolId(db, 'Teknik Müdür'); const tmKisi = await rolSahipleri(db, tm);
  const { onayMakami } = await import('./makam.js'); const ust = await rolSahipleri(db, await onayMakami(db, tm));
  let n = 0;
  for (const d of rows) {
    const h = await sahaSorumlusuHedefi(db, d.kimlik); if (!h) continue;
    const renk = sureRengi(h.baslangic, h.bitis, simdi); if (renk === 'yeşil') continue;
    const g = await sahaSorumlusuGerekceleri(db, d.kimlik); if (!g.length) continue;
    if (await birKez(db, SS_IKAZ.onUyari, d.kimlik)) {
      await bildir(db, { olay: `ss-on-uyari:${d.kimlik}`, kullanicilar: tmKisi, baslik: `${d.dosya_no} · Saha Koordinatörü Ataması Süresi Azaldı`, ozet: `Zorunlu: ${g.join(', ')}. Hedef zaman yaklaşıyor; atamayı yapmanızı rica ederiz.`, oncelik: 'Yüksek' }, simdi); n++;
    }
    if (renk === 'kırmızı' && await birKez(db, SS_IKAZ.asim, d.kimlik)) {
      await bildir(db, { olay: `ss-asim:${d.kimlik}`, kullanicilar: [...new Set([...tmKisi, ...ust])], baslik: `${d.dosya_no} · Saha Koordinatörü Ataması Süresi Aşıldı`, ozet: `Zorunlu: ${g.join(', ')}. Hedef zaman aşıldı; Saha Koordinatörü atanmadı.`, oncelik: 'Kritik', eposta: true }, simdi); n++;
    }
  }
  return n;
}

/** YG-040, YG-041: süre aşımı sorumluya ve Operasyon Müdürüne bildirilir. */
export async function sureIsle(db: Pool, simdi = new Date()): Promise<number> {
  if ((await db.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL UNION ALL SELECT 1 FROM kesinti WHERE tur = 'Kesinti' AND durum = 'Açık' LIMIT 1`)).rowCount) return 0; // YG-1629; TZ-1: sistem kesintisinde süreler durur
  const { rows } = await db.query(
    `SELECT s.kimlik, s.tur, coalesce(d.dosya_no, t.talep_no) AS no, coalesce(d.oncelik, t.oncelik) AS oncelik, d.dosya_sorumlusu_ref, t.ilk_sorumlu_ref FROM dosya_sure s LEFT JOIN dosya d ON d.kimlik = s.dosya_ref LEFT JOIN talep t ON t.kimlik = s.talep_ref
      WHERE s.tamamlanma IS NULL AND s.bitis + make_interval(secs => ${DURAK_SN}) < $1 AND coalesce(d.statu, 'Aktif') NOT IN ('Kapalı', 'Teknik Kapalı')`, [simdi]);
  let n = 0; const opm = await rolSahipleri(db, await rolId(db, 'Operasyon Müdürü'));
  for (const r of rows) {
    if (!(await birKez(db, 'sure_asimi', r.kimlik))) continue;
    await bildir(db, { olay: `sure-asim:${r.kimlik}`, kullanicilar: [...opm, r.dosya_sorumlusu_ref ?? r.ilk_sorumlu_ref].filter(Boolean), baslik: `Süre Aşıldı · ${r.tur}: ${r.no}`, oncelik: r.oncelik, eposta: true }, simdi);
    n++;
  }
  return n;
}

/**
 * YG-1552: sicilde kayıtlı sigorta şirketinin yürürlükte "Sigorta Şirketi" sözleşmesi yoksa dosya açılışı engellenmez; dosya sigorta kaydı
 * "çerçeve sözleşmesi yok" işaretlenir (teklifte ödeme vadesi ve fatura bilgisi zorunlu olur), Müşteri ve Paydaş Gelişim Uzmanına görev açılır, GMY bilgilendirilir.
 */
export async function cerceveKontrol(c: Db, dosya: string, dosyaNo: string): Promise<void> {
  const s = (await c.query(`SELECT s.sigortaci_adi, u.kimlik kurulus, EXISTS (SELECT 1 FROM sozlesme_kaydi z WHERE z.kurulus_ref = u.kimlik AND z.sozlesme_turu = 'Sigorta Şirketi' AND z.durum = 'Yürürlükte' AND (z.bitis IS NULL OR z.bitis >= current_date)) sozlesme
      FROM dosya_sigorta_kaydi s LEFT JOIN LATERAL (SELECT kimlik FROM kurulus WHERE s.sigortaci_adi IS NOT NULL AND tr_norm(trim(ticari_unvan)) = tr_norm(trim(s.sigortaci_adi)) LIMIT 1) u ON true WHERE s.dosya_ref = $1`, [dosya])).rows[0];
  if (!s?.kurulus || s.sozlesme) return;
  await c.query(`UPDATE dosya_sigorta_kaydi SET cerceve_sozlesme_yok = true WHERE dosya_ref = $1`, [dosya]);
  const { kartAc } = await import('./is_motoru.js'); const { bildir } = await import('./bildirim.js'); const { rolSahipleri } = await import('./makam.js'); const { rolId } = await import('./ihbar.js');
  await kartAc(c, { tur: 'Sigorta Çerçeve Sözleşmesi', kategori: 'gorev', baslik: `${dosyaNo} · ${s.sigortaci_adi} · Çerçeve Sözleşmesi Yok`, ozet: 'Sigorta şirketiyle iletişime geçiniz; iş bu dosyada dosya bazlı Sigorta Görevlendirmesiyle yürür, çerçeve sözleşme otomatik gönderilmez.', sahipRol: await rolId(c, 'Müşteri ve Paydaş Gelişim Uzmanı'), nesneTuru: 'Dosya', nesneKimligi: dosya });
  await bildir(c, { olay: `cerceve-yok:${dosya}`, kullanicilar: await rolSahipleri(c, await rolId(c, 'Genel Müdür Yardımcısı')), baslik: `${dosyaNo} · Çerçeve Sözleşmesi Olmayan Sigorta Şirketi`, ozet: `${s.sigortaci_adi}: dosya açıldı; Müşteri ve Paydaş Gelişim Uzmanına görev açıldı.` });
}

/** YG-059: hedef tarihi geçen açık konu ertesi gün sahibine ve Dosya Sorumlusuna, 3 gün sonra Operasyon Müdürüne birer kez bildirilir. */
export async function acikKonuGecikmeIsle(db: Pool, simdi = new Date()): Promise<number> {
  const bugun = new Date(simdi.getTime() + 180 * 60_000).toISOString().slice(0, 10); let n = 0;
  const { rows } = await db.query(`SELECT k.kimlik, k.konu_no, k.baslik, k.sahip_ref, to_char(k.hedef_tarih, 'YYYY-MM-DD') hedef, ($1::date - k.hedef_tarih) gun, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM acik_konu k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.statu IN ('Açık', 'İşlemde', 'Doğrulamada') AND k.hedef_tarih < $1::date`, [bugun]);
  const om = await rolAlicilari(db, ['Operasyon Müdürü']); // DNT-19c: vekil de alır
  for (const k of rows) {
    const ozet = `${k.dosya_no} · ${k.konu_no} · Hedef: ${k.hedef.split('-').reverse().join('.')} · ${k.gun} gün gecikme`;
    if (await birKez(db, 'konu-gecikme', `${k.kimlik}:${k.hedef}`)) { await bildir(db, { olay: `konu-gecikme:${k.kimlik}:${k.hedef}`, kullanicilar: [...new Set([k.sahip_ref, k.dosya_sorumlusu_ref].filter(Boolean))], baslik: `Gecikmiş Açık Konu: ${k.baslik}`, ozet, oncelik: 'Yüksek' }, simdi); n++; }
    if (Number(k.gun) >= 3 && om.length && await birKez(db, 'konu-gecikme-ust', `${k.kimlik}:${k.hedef}`)) { await bildir(db, { olay: `konu-gecikme-ust:${k.kimlik}:${k.hedef}`, kullanicilar: om, baslik: `Yükseltme · Gecikmiş Açık Konu: ${k.baslik}`, ozet, oncelik: 'Yüksek' }, simdi); n++; }
  }
  return n;
}

/**
 * YG-047, YG-048, YG-054, DNT-20b: tek dosya ekibi atamasının denetimi ve yazımı (çağıranın işlemi içinde; hata dönerse çağıran geri alır).
 * POST /dosya/:id/ekip (tek rol) ve F3 tek ekranlı ekip ataması (POST /dosya/:id/ekip-toplu ve onayı) aynı işlevi kullanır; kurallar tek yerdedir.
 * ustMakamla: atama, izin sahibi rolün tek gerçek sahibi atanırken üst makam sıfatıyla (veya F3 ekip önerisinin onayıyla) yapılır.
 */
export async function ekipAtamaUygula(c: PoolClient, id: string, g: { kullanici: string; rol: string; devirNotu?: string; talimat?: string }, atayan: Yapan, ustMakamla: boolean, secenek: { yalnizDenetim?: boolean; ozAtamaSerbest?: boolean } = {}): Promise<{ kod: number; hata: string; islem?: string; hedef?: string } | { uyari: string | null }> {
  const t = anahtarla(EKIP, g.rol); if (!t) return { kod: 400, hata: 'Kişi ve rol seçiniz.' };
  const dur = (k: number, h: string) => ({ kod: k, hata: h });
  const d = UUID.test(id) ? (await c.query(`SELECT * FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0] : undefined;
  if (!d) return dur(404, 'Dosya bulunamadı.');
  if (['Kapalı'].includes(d.statu)) return dur(409, 'Kapalı dosyada atama yapılamaz.');
  if (!(await rolSahipleri(c, await rolId(c, t.rol))).includes(g.kullanici)) return dur(400, `Seçilen kişi ${t.rol} rolünde değildir.`);
  { const be = await (await import('./ik.js')).personelBelgeEngeli(c, g.kullanici); if (be) return dur(409, be); } // YG-941
  { const pd = (await c.query(`SELECT personel_durumu FROM personel_karti WHERE kullanici_ref = $1`, [g.kullanici])).rows[0]?.personel_durumu as string | undefined; // YG-1479: yoktaki kişiye yeni dosya rolü verilmez
    if (pd && ['İzinli', 'Raporlu', 'Ayrılıyor', 'Ayrıldı'].includes(pd)) return dur(409, `Seçilen kişi şu an ${pd}; vekilini veya başka birini seçiniz.`); }
  { const ek = await (await import('./egitim.js')).egitimKapisi(c, g.kullanici); if (ek) return dur(409, ek); } // YG-1399, V-1109
  // YG-054, V-1133: görev ayrılığı; atayan kendini dosya rolüne atamaz, aynı dosyada uygulayan ve kontrol eden roller aynı kişide toplanmaz.
  if (g.kullanici === atayan.kullanici && !secenek.ozAtamaSerbest) return dur(409, 'Görev ayrılığı gereği kendi atamanızın başka bir yetkili tarafından yapılmasını rica ederiz.');
  { const UYG = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü']; const KON = ['Kalite Uzmanı', 'Yedek Kalite Uzmanı'];
    const karsi = UYG.includes(g.rol!) ? KON : KON.includes(g.rol!) ? UYG : null;
    if (karsi && (await c.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [id, g.kullanici, karsi])).rowCount) return dur(409, 'Görev ayrılığı gereği bu dosyada işi uygulayan ve kontrol eden farklı kişiler olmalıdır; başka bir kişi seçmenizi rica ederiz.'); }
  { // YG-1548, V-1121: engelleyici personel kuralında (işe giriş bildirgesi) kanıt kapanmadan dosya rolü verilmez.
    const ug = (await c.query(`SELECT k.gerekli_kanit FROM uyum_gorevi u JOIN uyum_kurali k ON k.mum_no = u.mum_no WHERE k.engelleyici AND k.olay_kodu = 'personel_kaydi' AND u.nesne_turu = 'Personel' AND u.nesne = $1 AND (u.durum <> 'Kapalı' OR (u.kanit_bitis IS NOT NULL AND u.kanit_bitis < current_date)) LIMIT 1`, [g.kullanici])).rows[0];
    if (ug) return dur(409, `Kişi için kanıt bekleniyor: ${ug.gerekli_kanit}. Kanıt kapanmadan dosya rolü verilemez.`); }
  if (g.rol === 'Yedek Sorumlu' && d.dosya_sorumlusu_ref === g.kullanici) return dur(400, 'Yedek sorumlu Dosya Sorumlusundan farklı olmalıdır.');
  if (g.rol === 'Dosya Sorumlusu' && d.yedek_sorumlu_ref === g.kullanici) return dur(400, 'Dosya Sorumlusu yedek sorumluyla aynı olamaz.');
  if (g.rol === 'Yedek Kalite Uzmanı' || g.rol === 'Kalite Uzmanı') { // YG-1687: yedek kontrolör asıl kontrolörden farklıdır
    const diger = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL`, [id, g.rol === 'Kalite Uzmanı' ? 'Yedek Kalite Uzmanı' : 'Kalite Uzmanı'])).rows[0]?.kullanici_ref;
    if (g.rol === 'Yedek Kalite Uzmanı' && !diger) return dur(409, 'Önce dosyanın Kalite Uzmanını atayınız.');
    if (diger === g.kullanici) return dur(400, 'Yedek Kalite Uzmanı asıl Kalite Uzmanından farklı olmalıdır.');
  }
  if (g.rol === 'Teknik Uzman' || g.rol === 'Sorumlu Teknik Uzman (Koordinatör)') if (await boyGovdeEksik(c, id)) return { kod: 409, hata: 'Teknik Uzman ataması için önce boy ve gövde malzemesi bilgisini tamamlamanızı rica ederiz.', islem: 'Yat Bilgisini Tamamla', hedef: 'y-b' }; // YG-1386
  // F3: ekip önerisi gönderilirken yalnız denetlenir (yazım ve bildirim yok); kapasitesi dolu kişi öneriye de konmaz. Atama, öneri onaylanınca yazılır.
  if (secenek.yalnizDenetim) { const sn = await kapasiteSiniri(c, g.rol); if (sn && (await kapasiteYuku(c, g.kullanici, g.rol)) + Number(d.zorluk_katsayisi) > sn && !(await c.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL LIMIT 1`)).rowCount) return dur(409, 'Kişinin kapasitesi doludur; başka birini seçiniz.'); return { uyari: null }; }
  const sinir = await kapasiteSiniri(c, g.rol!); let uyari: string | null = null;
  if (sinir) {
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('kapasite:' || $1))`, [g.kullanici]); // DNT-44: aynı kişinin iki dosyaya eşzamanlı ataması sınırı aşmasın
    const yuk = await kapasiteYuku(c, g.kullanici, g.rol!);
    const ek = g.rol === 'Saha Koordinatörü' ? 1 : Number(d.zorluk_katsayisi);
    const ood = (await c.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL LIMIT 1`)).rowCount; // YG-1489: dönemde kapasite kilidi uyarıya döner
    if (yuk + ek > sinir && !ood) return dur(409, 'Kişinin kapasitesi doludur; başka birini seçiniz.');
    if ((yuk + ek) / sinir >= 0.8) {
      uyari = `Kişinin kapasitesi %${Math.round(((yuk + ek) / sinir) * 100)} dolu.`;
      // YG-543: %80 eşiğine ulaşan kişi için Operasyon Müdürüne günde bir kez bildirim.
      if (await birKez(c, 'kapasite-80', `${g.kullanici}:${istanbulBugun()}`)) {
        const ad = (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici])).rows[0]?.ad_soyad ?? '';
        await bildir(c, { olay: `kapasite-80:${g.kullanici}:${id}`, kullanicilar: await rolSahipleri(c, await rolId(c, 'Operasyon Müdürü')), baslik: `İş Yükü Uyarısı: ${ad}`, ozet: `${g.rol} rolünde ${uyari}` });
      }
    }
  }
  // YG-248: nöbetteki kişi sahaya gitmez; vardiyası süren kişi Saha Koordinatörü atanamaz (firmayı uzaktan görevlendirir).
  if (g.rol === 'Saha Koordinatörü' && (await c.query(`SELECT 1 FROM nobet_vardiyasi v JOIN nobet_cizelgesi z ON z.kimlik = v.cizelge_ref WHERE z.durum = 'Yürürlükte' AND v.aktif AND v.kullanici_ref = $1 AND now() BETWEEN v.baslangic AND v.bitis`, [g.kullanici])).rowCount) return dur(409, 'Kişi şu an nöbettedir; nöbetçi sahaya gitmez, işi firmaya uzaktan görevlendirir.');
  if (t.tekil) {
    const eski = (await c.query(`SELECT kimlik, kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL FOR UPDATE`, [id, g.rol])).rows[0];
    if (eski?.kullanici_ref === g.kullanici) return dur(409, 'Kişi bu rolde zaten atanmıştır.');
    if (eski && !g.devirNotu?.trim()) return dur(400, 'Devir notu olmadan yeni sorumluya geçilemez.');
    if (eski) { await c.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now(), devir_notu = $2 WHERE kimlik = $1`, [eski.kimlik, g.devirNotu!.trim()]); await atamaKapanisKontrolu(c, id, eski.kullanici_ref); } // YG-312
  } else if ((await c.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = $3 AND bitis_zamani IS NULL`, [id, g.kullanici, g.rol])).rowCount) return dur(409, 'Kişi bu rolde zaten atanmıştır.');
  await c.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,$3,$4)`, [id, g.kullanici, g.rol, atayan.kullanici]);
  if (ustMakamla) { // DNT-20b: üst makamın atama görevi atamayla kapanır; atama izine üst makam sıfatıyla yazılır.
    const benim = (await etkinRoller(c, atayan.kullanici, true)).map((r) => r.kimlik);
    await kartlariKapat(c, { tur: ATAMA_KARTI[g.rol!] ?? 'Dosya Ekibi Ataması', nesne: id, sahipRol: benim, durum: ['Bekliyor'] });
    await izYaz(c, { aktor: atayan.kullanici, oturum: atayan.oturum, eylem: 'Üst Makam Ataması', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { rol: g.rol, kullanici: g.kullanici }, gerekce: 'R01 §9: atama izninin sahibi rolün tek gerçek sahibi atanan kişi; kimse kendini atayamaz, atama üst makamda.', sonuc: 'Başarılı', adres: atayan.adres, iliski: atayan.iliski });
  }
  if (g.rol === 'Kalite Uzmanı') await kartKapat(c, 'Kalite Uzmanı Ataması', id); // YG-1687
  if (['Saha Koordinatörü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'].includes(g.rol!)) { // Statik 25: ekipten ayrılan kişide kalan Malzeme Teknik Kontrolü kartları güncel sorumluya (Saha Koordinatörü, yoksa Teknik Uzman) geçer
    const ekip = await (await import('./tedarik.js')).girisKontrolEkibi(c, id);
    const yeni = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Saha Koordinatörü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL ORDER BY CASE rol WHEN 'Saha Koordinatörü' THEN 0 ELSE 1 END, olusturma_zamani DESC LIMIT 1`, [id])).rows[0]?.kullanici_ref as string | undefined;
    const ids = yeni ? (await c.query(`SELECT k.kimlik FROM is_karti k JOIN malzeme_giris_kabulu m ON m.kimlik::text = k.nesne_kimligi JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE k.tur = 'Malzeme Kontrolü' AND k.durum = 'Bekliyor' AND s.dosya_ref = $1 AND NOT (k.sahip_kullanici_ref = ANY($2::text[]))`, [id, ekip])).rows.map((r) => r.kimlik as string) : [];
    if (ids.length) await kartDevret(c, { kartlar: ids, yeniSahip: yeni!, sureYeniden: false }); }
  if (['Saha Koordinatörü', 'Dosya Sorumlusu'].includes(g.rol!)) { // Statik 49 (KLV-1): hakedişi dosyanın Saha Koordinatörü, yoksa Dosya Sorumlusu doğrular; ekip değişince açık Hakediş Doğrulama kartları yeni doğrulayana geçer
    const sk = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0]?.kullanici_ref as string | undefined;
    const dog = sk ?? (g.rol === 'Dosya Sorumlusu' ? g.kullanici! : (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.r as string | undefined);
    const ids = dog ? (await c.query(`SELECT k.kimlik FROM is_karti k JOIN hakedis h ON h.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Hakediş Doğrulama' AND k.durum = 'Bekliyor' AND h.dosya_ref = $1 AND k.sahip_kullanici_ref IS DISTINCT FROM $2`, [id, dog])).rows.map((r) => r.kimlik as string) : [];
    if (ids.length) await kartDevret(c, { kartlar: ids, yeniSahip: dog!, sureYeniden: false }); }
  if (g.rol === 'Teknik Müdür') await (await import('./firma_onarim.js')).ise1KartlariniEsitle(c, id); // T3-134: rol sahiplerine düşen veya eski Teknik Müdürde kalan iş emri kartları yeni Teknik Müdüre geçer
  if (g.rol === 'Saha Koordinatörü') { // R01 (CEO 19.12.2026): Saha Koordinatörünü Teknik Müdür atar; YATONET 360 dosyanın Operasyon Müdürünü bilgilendirir.
    const om = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.kullanici_ref as string);
    const alici = (om.length ? om : await rolSahipleri(c, await rolId(c, 'Operasyon Müdürü'))).filter((k) => k !== atayan.kullanici);
    const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.dosya_no as string;
    const ad = (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [g.kullanici])).rows[0]?.ad_soyad as string;
    if (alici.length) await bildir(c, { olay: `saha-koordinatoru-atandi:${id}:${g.kullanici}`, kullanicilar: alici, baslik: `${no} · Saha Koordinatörü Atandı`, ozet: `${ad} Teknik Müdür tarafından Saha Koordinatörü olarak atandı.` });
  }
  if (g.rol === 'Operasyon Müdürü') { // YDG-2 (CEO 29.12.2026): yat değeri görevi yalnız Operasyon Müdürüne düşer; devredilenin görevi kapanır. Değer kesinse görev açılmaz.
    await kartlariKapat(c, { tur: 'Yat Değeri Görüşü', nesne: id, durumDisi: ['Tamamlandı'], sahipKullaniciDisi: (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1::uuid AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.kullanici_ref as string) });
    const dv = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.hizmet_turu, v.durum FROM dosya d LEFT JOIN dosya_yat_degeri v ON v.dosya_ref = d.kimlik WHERE d.kimlik = $1`, [id])).rows[0];
    if (dv.hizmet_turu === 'Hasar onarımı' && dv.durum !== 'Kesin') await kartAc(c, { tur: 'Yat Değeri Görüşü', kategori: 'islem', baslik: `${dv.dosya_no} · Yat Değeri`, ozet: 'Yat değerini dayanağıyla giriniz; girdiğiniz değer kesinleşir.', sahipKullanici: g.kullanici, nesneTuru: 'Dosya', nesneKimligi: id });
  }
  if (g.rol === 'Dosya Sorumlusu') {
    await c.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [id, g.kullanici]);
    // DNT-131: açılışta açılışı yapana düşen eksik bilgi görevleri (yat, klas, dosya bilgisi, boy ve gövde) Dosya Sorumlusuna devredilir.
    { const ids = (await c.query(`SELECT kimlik FROM is_karti WHERE durum = 'Bekliyor' AND tur IN ('Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi', 'Acil Açılış Eksiklerini Tamamla', 'Eksik Bilgi', 'Ruhsat ve Kimlik Belgelerini Yükle') AND (nesne_kimligi = $1::text OR nesne_kimligi = (SELECT yat_ref::text FROM dosya WHERE kimlik::text = $1)) AND sahip_kullanici_ref IS DISTINCT FROM $2`, [id, g.kullanici])).rows.map((r) => r.kimlik as string);
      if (ids.length) await kartDevret(c, { kartlar: ids, yeniSahip: g.kullanici!, sureYeniden: false }); }
    // T3-134: sistemin ürettiği (kişiye bağlı olmayan) bekleyen sigorta gönderimlerinin teyit kartları ve "Sigorta Adresi Bekleniyor" görevi yeni Dosya Sorumlusuna geçer;
    // eski sorumlunun verdiği birinci teyit düşer (ikinci teyidi birinci teyidi veren verir), yeni sorumlu metni baştan iki kez teyit eder.
    { const sg = await import('./sigorta_gonderim.js');
      const gl = (await c.query(`UPDATE sigorta_gonderim SET durum = 'Teyit Bekliyor', birinci_teyit_ref = NULL, birinci_teyit_zamani = NULL WHERE dosya_ref = $1 AND sorumlu_ref IS NULL AND durum IN ('Teyit Bekliyor', 'Birinci Teyit') RETURNING kimlik::text k`, [id])).rows.map((r) => r.k as string);
      const ids = (await c.query(`SELECT kimlik FROM is_karti WHERE durum IN ('Bekliyor', 'İade Edildi') AND sahip_kullanici_ref IS DISTINCT FROM $3 AND ((tur = $1 AND nesne_kimligi = ANY($2::text[])) OR (tur = 'Sigorta Adresi Bekleniyor' AND nesne_kimligi = $4::text))`, [sg.DIS_GONDERIM_TEYIDI, gl, g.kullanici, id])).rows.map((r) => r.kimlik as string);
      if (ids.length) await kartDevret(c, { kartlar: ids, yeniSahip: g.kullanici!, sureYeniden: false }); }
    // RK2-A (CEO 26.12.2026): ruhsat ve kimlik belgesi eksikse artık kart açılmaz; eksik belge dosya sayfasında tek satır yönlendirmeyle görünür (GET /dosya/:id eksikBelge).
    // YG-722, V-481: ilk Dosya Sorumlusu atanınca FR-OPS-016 yat sahibine gider (sigortalı/sigortasız hasar, planlı hizmet varyantı); devirde yeniden gönderilmez.
    const ia = (await c.query(`SELECT d.musteri_turu, d.oncelik, d.hizmet_turu, (SELECT eposta FROM dosya_tarafi WHERE dosya_ref = d.kimlik AND aktif AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci') AND eposta IS NOT NULL ORDER BY taraf_rolu = 'Yat Sahibi' DESC LIMIT 1) eposta FROM dosya d WHERE d.kimlik = $1`, [id])).rows[0];
    // YG-1445: sigortalı dosyada BLD-68 "görevlendirmeniz alındı, dosya açıldı" sigortaya teyitli e-postayla gider (bir kez).
    if (ia.musteri_turu === 'Sigorta Şirketi') {
      const sg = (await c.query(`SELECT s.sigortaci_adi, s.sigorta_hasar_dosya_no, coalesce(s.onay_yetkilisi_eposta, p.eposta) eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1 LIMIT 1`, [id])).rows[0];
      const dl = (await c.query(`SELECT yazisma_dili FROM dosya WHERE kimlik = $1`, [id])).rows[0].yazisma_dili;
      if (sg) await (await import('./sigorta_gonderim.js')).sigortayaHazirla(c, { dosya: id, tur: 'BLD-68', nesne: id, alici: sg.eposta ?? null, konu: `${d.dosya_no} Görevlendirme Alındı`, sorumlu: g.kullanici,
        metin: await (await import('./metin.js')).metinGetir(c, 'BLD-68', dilKod(dl), { Kurum: sg.sigortaci_adi ?? '', Institution: sg.sigortaci_adi ?? '', 'Hasar Dosya No': sg.sigorta_hasar_dosya_no ?? '---', 'Claim No': sg.sigorta_hasar_dosya_no ?? '---', 'Dosya No': d.dosya_no, 'File No': d.dosya_no }) });
    }
    if (!(await c.query(`SELECT 1 FROM belge_uretim WHERE tur = 'İhbar Alındı' AND nesne = $1`, [id])).rowCount)
      await (await import('./belge_uret.js')).belgeUret(c, { tur: 'İhbar Alındı', nesne: id, dosya: id, gonder: ia.eposta ? { olay: `ihbar-alindi-pdf:${id}`, eposta: ia.eposta, konu: `${d.dosya_no} İhbar Alındı`, metin: `${d.dosya_no} İhbar Alındı` } : undefined });
  }
  if (g.rol === 'Yedek Sorumlu') await c.query(`UPDATE dosya SET yedek_sorumlu_ref = $2 WHERE kimlik = $1`, [id, g.kullanici]);
  if (g.rol === 'Saha Koordinatörü') await kartKapat(c, 'Saha Koordinatörü Ataması', id); // YG-051
  if (g.rol === 'Teknik Uzman' || g.rol === 'Sorumlu Teknik Uzman (Koordinatör)') await sureBitir(c, { tur: 'Teknik Uzman Ataması', dosya: id });
  const atananRoller = new Set((await c.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.rol as string));
  // F3 (CEO 26.12.2026): tek ekranlı "Dosya Ekibini Ata" kartı dört rol (Teknik Uzman boy ve gövde bekliyorsa ayrı teknik kartta) tamamlanınca kapanır; eski iki kartlı dosyada
  // "Dosya Sorumlusu ve Operasyon Müdürü Ata" kartı bu iki rolle kapanır.
  if (atananRoller.has('Dosya Sorumlusu') && atananRoller.has('Operasyon Müdürü') && (!(await ekipToplamaBekliyor(c, id)) || (atananRoller.has('Teknik Müdür') && (atananRoller.has('Teknik Uzman') || atananRoller.has('Sorumlu Teknik Uzman (Koordinatör)'))))) await kartKapat(c, 'Dosya Ekibi Ataması', id);
  if ((atananRoller.has('Teknik Uzman') || atananRoller.has('Sorumlu Teknik Uzman (Koordinatör)')) && atananRoller.has('Teknik Müdür')) await kartKapat(c, 'Teknik Ekip Ataması', id);
  await bildir(c, { olay: `dosya-atama:${id}:${g.rol}:${g.kullanici}`, kullanicilar: [g.kullanici], baslik: `Dosyaya Atandınız: ${d.dosya_no}`, ozet: g.talimat?.trim() ? `${g.rol} · Talimat: ${g.talimat.trim().slice(0, 500)}` : g.rol, oncelik: d.oncelik, eposta: true }); // YG-1583: atayanın talimatı bildirimle gider
  await izYaz(c, { aktor: atayan.kullanici, oturum: atayan.oturum, eylem: 'Dosya Ekibi Ataması', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { rol: g.rol, kullanici: g.kullanici, talimat: g.talimat?.trim() || undefined }, gerekce: g.devirNotu, sonuc: 'Başarılı', adres: atayan.adres, iliski: atayan.iliski });
  return { uyari };
}

/**
 * SDL-K2 (CEO 31.12.2026): "kimse kendini atayamaz" kuralı atamada kart açmaz. Atama izni olan kişi kendini atar; atama kesinleşir, izin rolünün üst makamına
 * (DNT-20b sırası) yalnız bilgi bildirimi gider ve kayıt görev ayrılığı gözetimi için izlenir. Parasal ve mesleki onaylardaki görev ayrılığı aynen kalır.
 */
export async function ozAtamaBilgisi(c: Db, dosya: string, izin: string, kullanici: string, rol: string): Promise<void> {
  const ust = await atamaUstMakamlari(c, izin, kullanici);
  const alici = [...new Set((await Promise.all(ust.map((r) => rolSahipleri(c, r)))).flat())].filter((k) => k !== kullanici);
  const d = (await c.query(`SELECT d.dosya_no, h.ad_soyad FROM dosya d, kullanici_hesabi h WHERE d.kimlik = $1 AND h.kimlik = $2`, [dosya, kullanici])).rows[0];
  if (alici.length && d) await bildir(c, { olay: `sdl-k2:${dosya}:${rol}:${kullanici}`, kullanicilar: alici, baslik: `${d.dosya_no} · Bilgi: ${d.ad_soyad} kendini ${rol} olarak atadı`, ozet: 'Görev ayrılığı bilgisi (SDL-K2); işlem gerekmez.' });
  await izYaz(c, { aktor: kullanici, eylem: 'Kendi Ataması (Bilgi)', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { rol, ustMakam: ust }, gerekce: 'SDL-K2 (CEO 31.12.2026): kendini atama kart açmaz; üst makama bilgi verildi.', sonuc: 'Başarılı' });
}

/** F3 (CEO 26.12.2026): tek ekranda atanan dört ekip rolü; atama izni ve izni taşıyan rol (onay makamının başlangıcı; makam.ts zinciriDuzelt üste çıkarır). */
export const EKIP_DORT = ['Dosya Sorumlusu', 'Operasyon Müdürü', 'Teknik Müdür', 'Teknik Uzman'] as const;
const IZIN_ROLU: Record<string, string> = { 'dosya.ata.operasyon': 'Operasyon Müdürü', 'dosya.ata.teknik': 'Teknik Müdür' };
export interface EkipSatiri { rol: string; kullanici: string; dogrudan: boolean; ustMakam: boolean; /** İkizlik: onay makamının tek sahibi atanan kişi */ ikiz?: boolean }
/**
 * İkizlik (CEO 31.12.2026, SDL Bölüm 4.4): atama ve ekip onayında onay makamının (izin rolünün) bütün sahipleri önerenin kendisi ya da aynı öneriyle atanan
 * kişilerse, kademe görev ayrılığı yüzünden bir başka kişiye (üst makama) çıkmaz, kendiliğinden geçer: atama kesinleşir, üst makama bilgi gider ve kayıt görev
 * ayrılığı gözetimine düşer. Parasal ve mesleki onaylarda bu geçiş yoktur; görev ayrılığı (YG-828 üste çıkma) aynen işler.
 */
export async function ikizAtamaMi(c: Db, izin: string, kisiler: string[]): Promise<boolean> {
  const rol = IZIN_ROLU[izin]; if (!rol) return false;
  const s = await rolSahipleri(c, await rolId(c, rol));
  return s.length > 0 && s.every((k) => kisiler.includes(k));
}
async function ikizAtamaBilgisi(c: Db, dosya: string, izin: string, x: EkipSatiri, oneren: string): Promise<void> {
  const ust = await atamaUstMakamlari(c, izin, x.kullanici);
  const alici = [...new Set((await Promise.all(ust.map((r) => rolSahipleri(c, r)))).flat())].filter((k) => k !== oneren && k !== x.kullanici);
  const d = (await c.query(`SELECT d.dosya_no, h.ad_soyad FROM dosya d, kullanici_hesabi h WHERE d.kimlik = $1 AND h.kimlik = $2`, [dosya, x.kullanici])).rows[0];
  if (alici.length && d) await bildir(c, { olay: `ikiz-atama:${dosya}:${x.rol}:${x.kullanici}`, kullanicilar: alici, baslik: `${d.dosya_no} · Bilgi: ${d.ad_soyad} ${x.rol} olarak atandı`, ozet: `${IZIN_ROLU[izin]} rolünün tek sahibi atanan kişi olduğundan onay kendiliğinden geçti (ikizlik); işlem gerekmez.` });
  await izYaz(c, { aktor: oneren, eylem: 'İkizlik: Atama Onayı Kendiliğinden Geçti', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { rol: x.rol, kullanici: x.kullanici, makam: IZIN_ROLU[izin], ustMakam: ust }, gerekce: 'SDL 4.4 (CEO 31.12.2026): atama ve ekip onayında ardışık kademeler aynı kişide; kademe kendiliğinden geçti, üst makama bilgi verildi.', sonuc: 'Başarılı' });
}
/**
 * F3: ekip önerisinin satırlarını yazar (çağıranın işlemi içinde). Doğrudan satırı öneren, onay gereken satırı onaylayan atar; kurallar ekipAtamaUygula'dadır.
 * Hata metni (rol adıyla) veya null döner.
 */
async function ekipOnerisiUygula(c: PoolClient, dosya: string, satirlar: EkipSatiri[], oneren: Yapan, onaylayan: Yapan | null, talimat: string | null): Promise<string | null> {
  for (const x of satirlar) {
    const onayla = !x.dogrudan && onaylayan;
    const atayan = onayla ? onaylayan : oneren;
    // DNT-20b: önerenin üst makam sıfatıyla yaptığı atama ve kendini atadığı satırın onayı "Üst Makam Ataması" olarak izlenir.
    const oz = !onayla && x.kullanici === oneren.kullanici; // SDL-K2: önerenin kendini doğrudan ataması
    const r = await ekipAtamaUygula(c, dosya, { kullanici: x.kullanici, rol: x.rol, talimat: talimat ?? undefined }, atayan, x.ustMakam || Boolean(onayla && x.kullanici === oneren.kullanici), { ozAtamaSerbest: oz });
    if ('hata' in r) return `${x.rol}: ${r.hata}`;
    if (oz) await ozAtamaBilgisi(c, dosya, EKIP[x.rol]!.izin, x.kullanici, x.rol);
    else if (x.ikiz) await ikizAtamaBilgisi(c, dosya, EKIP[x.rol]!.izin, x, oneren.kullanici);
  }
  return null;
}
// F3: Dosya Ekibi Onayı kartının kararı öneriye işlenir. Onayla: dört atama birlikte yazılır (biri kurala takılırsa karar geri alınır, iletisi gösterilir).
// Gerekçeyle İade Et: öneri önerene döner, öneren formu düzeltip yeniden gönderir. Reddet (veya iade edilen öneriyi geri çekme): Operasyon Müdürüne yeniden "Dosya Ekibini Ata" kartı.
kapanisKaydet('Dosya Ekibi Onayı', async (c, k, karar, yapan) => {
  const on = k.kimlik ? (await c.query(`SELECT kimlik, dosya_ref, oneren_ref, satirlar, talimat, durum FROM dosya_ekip_onerisi WHERE kart_ref = $1 FOR UPDATE`, [k.kimlik])).rows[0] : undefined;
  if (!on || !['Bekliyor', 'İade Edildi'].includes(on.durum)) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE dosya_ekip_onerisi SET durum = 'Onaylandı', karar_veren_ref = $2, karar_zamani = now() WHERE kimlik = $1`, [on.kimlik, yapan]);
    const h = await ekipOnerisiUygula(c, on.dosya_ref, on.satirlar as EkipSatiri[], { kullanici: on.oneren_ref }, { kullanici: yapan }, on.talimat);
    if (h) throw Object.assign(new Error(`Ekip önerisi onaylanamadı. ${h} Öneriyi gerekçeyle iade ediniz.`), { statusCode: 409 });
    await aktifeGecir(c, on.dosya_ref, yapan);
    await izYaz(c, { aktor: yapan, eylem: 'Dosya Ekibi Önerisi Onaylandı', nesneTuru: 'Dosya', nesneKimligi: on.dosya_ref, yeni: { satirlar: on.satirlar }, sonuc: 'Başarılı' });
  } else if (karar === 'Gerekçeyle İade Et') {
    await c.query(`UPDATE dosya_ekip_onerisi SET durum = 'İade Edildi', karar_veren_ref = $2, karar_zamani = now() WHERE kimlik = $1`, [on.kimlik, yapan]);
  } else if (karar === 'Reddet') {
    await c.query(`UPDATE dosya_ekip_onerisi SET durum = 'Reddedildi', karar_veren_ref = $2, karar_zamani = now() WHERE kimlik = $1`, [on.kimlik, yapan]);
    const d = (await c.query(`SELECT dosya_no, oncelik, statu, kisa_teknik_tanim FROM dosya WHERE kimlik = $1`, [on.dosya_ref])).rows[0];
    if (d?.statu === 'Açılış Kontrolünde' && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Dosya Ekibi Ataması' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [on.dosya_ref])).rowCount)
      await kartAc(c, { tur: 'Dosya Ekibi Ataması', baslik: `${d.dosya_no} · Dosya Ekibini Ata`, ozet: 'Önceki ekip önerisi kabul edilmedi; ekibi yeniden seçiniz.', oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipRol: await rolId(c, 'Operasyon Müdürü'), kategori: 'islem', nesneTuru: 'Dosya', nesneKimligi: on.dosya_ref });
  }
});

/**
 * BGN-2 (30.12.2026): kişinin Bugün ekranındaki "Bekleyen Formlar": sorumlu olduğu açık dosyalarda (dosya ekibi ataması, Dosya Sorumlusu veya dosyanın
 * Muhasebe ve Finans Uzmanı; vekâletle devralınan kişinin dosyaları dahil) yapılabilir hâle gelmiş ve girilmemiş zorunlu formlar, dosya başına tek satır.
 * Kural dosya Yapılacaklar ile aynıdır (zorunluFormlar, formSorumlusu, FORM_HEDEFI); dış tarafın formu ve kayıtlı istisna listelenmez. Hafif tutulur: en çok 40 dosya.
 */
export async function formBekleyenleri(db: Db, kullanici: string) {
  const zf = await import('./zorunlu_form.js');
  const kisiler = [kullanici, ...(await db.query(`SELECT DISTINCT v.asil_ref FROM vekalet v WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date`, [kullanici])).rows.map((r) => r.asil_ref as string)];
  const dosyalar = (await db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, array_remove(array_cat(array_agg(DISTINCT a.rol), ARRAY[CASE WHEN d.dosya_sorumlusu_ref = ANY($1) THEN 'Dosya Sorumlusu' END, CASE WHEN d.ticari_sorumlu_ref = ANY($1) THEN 'Muhasebe ve Finans Uzmanı' END]), NULL) roller
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_ekibi_atamasi a ON a.dosya_ref = d.kimlik AND a.kullanici_ref = ANY($1) AND a.bitis_zamani IS NULL
     WHERE d.statu = 'Aktif' AND (a.kullanici_ref IS NOT NULL OR d.dosya_sorumlusu_ref = ANY($1) OR d.ticari_sorumlu_ref = ANY($1)) GROUP BY d.kimlik, y.yat_adi ORDER BY d.dosya_no LIMIT 40`, [kisiler])).rows as { kimlik: string; dosya_no: string; yat_adi: string; roller: string[] }[];
  const l: { dosya: string; dosyaNo: string; yat: string; adet: number; formlar: string[]; bolum: string | null }[] = [];
  for (const d of dosyalar) {
    const roller = new Set(d.roller.map((r) => (r === 'Sorumlu Teknik Uzman (Koordinatör)' ? 'Teknik Uzman' : r)));
    const f = (await zf.zorunluFormlar(db, d.kimlik)).filter((x) => !x.var && !['FR-OPS-009', 'FR-OPS-002'].includes(x.kod) && !zf.FORM_HEDEFI[x.kod]?.dis && roller.has(zf.formSorumlusu(x.kod)));
    if (f.length) l.push({ dosya: d.kimlik, dosyaNo: d.dosya_no, yat: d.yat_adi, adet: f.length, formlar: f.map((x) => x.ad.split(' · ')[0]!), bolum: zf.FORM_HEDEFI[f[0]!.kod]?.bolum ?? null });
  }
  return l;
}

export function dosyaYollari(s: FastifyInstance, b: Baglam) {
  s.get('/bugun/form-bekleyenler', { preHandler: tamOturumGerekli(b) }, async (i) => (i.oturum!.grup === 'LGM İç Rolü' ? formBekleyenleri(b.db, i.oturum!.kullanici) : [])); // BGN-2
  // YG-1161: dosyanın erişim düzeyini Operasyon Müdürü, GMY veya CEO gerekçeyle değiştirir; değişiklik izlenir. Kritik düzeyde dosya erişim grubuna kapanır.
  s.get('/dosya/:id/erisim-seviyesi', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const duzenler = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [o.kullanici, ['Operasyon Müdürü', 'Genel Müdür Yardımcısı', 'CEO']])).rowCount);
    return { seviye: (await b.db.query(`SELECT erisim_seviyesi FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.erisim_seviyesi, secenekler: ERISIM_SEVIYESI, duzenler };
  });
  s.post('/dosya/:id/erisim-seviyesi', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { seviye?: string; gerekce?: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [o.kullanici, ['Operasyon Müdürü', 'Genel Müdür Yardımcısı', 'CEO']])).rowCount) return y.code(403).send({ hata: 'Erişim düzeyini Operasyon Müdürü, Genel Müdür Yardımcısı veya CEO değiştirir.' });
    if (!(ERISIM_SEVIYESI as readonly string[]).includes(g.seviye ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Erişim düzeyini ve gerekçeyi giriniz.' });
    const eski = (await b.db.query(`SELECT erisim_seviyesi FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.erisim_seviyesi;
    await b.db.query(`UPDATE dosya SET erisim_seviyesi = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [id, g.seviye]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosya Erişim Düzeyi', nesneTuru: 'Dosya', nesneKimligi: id, eski: { seviye: eski }, yeni: { seviye: g.seviye }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });
  const dosyaGetir = async (id: string, k: string) => (UUID.test(id) && await dosyaErisimi(b.db, k, id) ? (await b.db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0] : undefined);

  // YG-030: açılış kararı olmadan sahaya görev açılmaz. Kabul doğrulanmış yetki ister; Koşullu Açılışta izinli ve yasak işler yazılır.
  // DNT-24: açılış kararını İhbar Açılış Kontrolü kartının sahibi de verir (ihbar.kaydet izni olmasa da).
  s.post('/ihbar/:id/acilis', { preHandler: ihbarciVeyaKartSahibi(b, ACILIS_KARTI) }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { garantiModel?: string; karar?: string; ozet?: string; kosullar?: string; yenidenTarih?: string; gerekce?: string; musteriTuru?: string; hizmetTuru?: string; acilGecici?: boolean; eksikGerekce?: string; tamamlamaTarih?: string; garantiliEkipman?: boolean; garantiMarka?: string; garantiBitis?: string; sigortaci?: string; hasarNo?: string; policeNo?: string; kapsam?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!['Kabul', 'Koşullu Açılış', 'Bekletme', 'Yönlendirme', 'Ret'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Açılış kararını seçiniz.' });
    if (!g.ozet?.trim()) return y.code(400).send({ hata: 'Açılış özeti zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      const t = (await c.query(`SELECT * FROM talep WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!t) return dur(404, 'İhbar bulunamadı.');
      if (t.dosya_ref || ['Birleştirildi', 'Kapsam Dışı / Yönlendirme'].includes(t.statu)) return dur(409, 'Bu ihbar sonuçlanmıştır.');
      if (g.karar === 'Koşullu Açılış' && !g.kosullar?.trim()) return dur(400, 'Koşullu açılışta izinli ve yasak işleri yazınız.');
      if (g.karar === 'Bekletme' && !takvimTarihi(g.yenidenTarih)) return dur(400, 'Yeniden değerlendirme tarihini giriniz.'); // DNT-44: geçersiz tarihe genel biçim uyarısı yerine alana özgü ileti
      if ((g.karar === 'Yönlendirme' || g.karar === 'Ret') && !g.gerekce?.trim()) return dur(400, 'Gerekçe zorunludur.');
      const karar = (dosya: string | null) => c.query(`INSERT INTO dosya_acilis_karari (talep_ref, dosya_ref, acilis_ozeti, karar, kosullar_yasaklar, yeniden_degerlendirme, gerekce, karar_veren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, dosya, g.ozet!.trim(), g.karar, g.kosullar?.trim() || null, g.yenidenTarih || null, g.gerekce?.trim() || null, o.kullanici]);
      const iz = (eylem: string, dosya?: string) => izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem, nesneTuru: dosya ? 'Dosya' : 'Talep', nesneKimligi: dosya ?? id, yeni: { karar: g.karar }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      if (g.karar === 'Bekletme') {
        await talepKayitGuncelle(c, { kimlik: esit(id) }, { statu: 'Bekletme', guncelleme_zamani: SIMDI });
        // DNT-132: yeniden değerlendirme tarihinde kararı verene görev düşer; önceden tarih yalnız kayıtta kalıyordu, bekletilen ihbar unutuluyordu.
        await kartlariKapat(c, { nesne: id, tur: 'İhbar Açılış Kontrolü', durum: ['Bekliyor'] });
        await kartAc(c, { tur: 'İhbar Açılış Kontrolü', kategori: 'gorev', baslik: `${t.talep_no} · Bekletilen İhbarı Yeniden Değerlendir`, ozet: (g.ozet ?? 'Bekletme kararı').trim().slice(0, 300), sahipKullanici: o.kullanici, sonZaman: new Date(`${g.yenidenTarih}T09:00:00+03:00`), nesneTuru: 'Talep', nesneKimligi: id });
        await karar(null); await iz('Açılış Kararı: Bekletme'); await c.query('COMMIT');
        return { durum: 'Bekletme' };
      }
      if (g.karar === 'Yönlendirme' || g.karar === 'Ret') {
        await talepKayitGuncelle(c, { kimlik: esit(id) }, { statu: 'Kapsam Dışı / Yönlendirme', kapsam_disi_gerekcesi: g.gerekce!.trim(), guncelleme_zamani: SIMDI }); // YG-007: numara saklanır.
        await sureBitir(c, { tur: 'İlk Yanıt', talep: id });
        await kartlariKapat(c, { nesne: id, durum: ['Bekliyor'] });
        // YG-1505 (D-037): sigorta şirketinin görevlendirmesi reddedilirse BLD-70 teyitli e-postayla sigortaya hazırlanır.
        const st = g.karar === 'Ret' ? (await c.query(`SELECT talep_no, talep_sahibi_turu, talep_sahibi_adi, talep_sahibi_eposta, sigortaci_beyan, sigorta_hasar_dosya_no_beyan FROM talep WHERE kimlik = $1`, [id])).rows[0] : null;
        if (st && st.talep_sahibi_turu === 'Sigorta Şirketi') { const kurum = st.sigortaci_beyan ?? st.talep_sahibi_adi; const no = st.sigorta_hasar_dosya_no_beyan ?? '---';
          await (await import('./sigorta_gonderim.js')).sigortayaHazirla(c, { tur: 'BLD-70', nesne: id, alici: st.talep_sahibi_eposta ?? null, konu: `${st.talep_no} Görevlendirme Değerlendirmesi`, sorumlu: o.kullanici,
            metin: await (await import('./metin.js')).metinGetir(c, 'BLD-70', 'tr', { Kurum: kurum, Institution: kurum, 'Hasar Dosya No': no, 'Claim No': no }) }); }
        await karar(null); await iz(`Açılış Kararı: ${g.karar}`); await c.query('COMMIT');
        return { durum: 'Kapsam Dışı' };
      }
      // F3 (CEO 26.12.2026): ihbar tek ekranda kontrol edilip açılır. Yetki doğrulaması, mükerrerlik, yat bilgileri, sigorta e-postası ve eksper aynı istekle gelir.
      const ek = (i.body ?? {}) as { dayanak?: string; mukerrerlik?: { sonuc?: string; gerekce?: string }; yat?: YatGirdisi; sigortaEposta?: string; eksper?: { ad?: string; eposta?: string; telefon?: string; unvan?: string }; ekip?: EkipTopluGirdi };
      // SDL-K17 (CEO 31.12.2026): Dosya Ekibi, Yat Değeri ve Keşif Firması aynı formda gelebilir; atamalar boşsa Dosya sayfasındaki "Dosya Ekibini Ata" formu yedek yoldur.
      const ekipVar = Boolean(ek.ekip?.atamalar && typeof ek.ekip.atamalar === 'object' && !Array.isArray(ek.ekip.atamalar) && Object.values(ek.ekip.atamalar).some((v) => typeof v === 'string' && v.trim()));
      const yapan: Yapan = { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id };
      if (ek.sigortaEposta?.trim() && !epostaGecerli(ek.sigortaEposta.trim())) return dur(400, 'Sigorta şirketinin e-posta adresini kontrol etmenizi rica ederiz.');
      // YG-023: mükerrerlik kontrolü yapılmadan dosya açılmaz. F3: program benzer dosyaları kendisi arar (aynı yat veya aynı yat adıyla açık dosya); benzer dosya yoksa
      // "Mükerrer değil" kendiliğinden yazılır ve iz kaydına düşer; varsa kullanıcı "Mükerrer Değil" (veya gerekçeli Ayrı Olay) der ya da ihbarı mevcut dosyaya bağlar.
      if (!t.mukerrerlik_sonucu) {
        const yatAdi = (await c.query(`SELECT yat_adi FROM yat WHERE kimlik = $1`, [t.yat_ref])).rows[0]?.yat_adi as string | null;
        const adaylar = await mukerrerAdaylari(c, t.yat_ref, yatAdi);
        let sonuc = 'Mükerrer değil'; let ayrim: string | null = null; let kendiliginden = false;
        if (!adaylar.length) kendiliginden = true;
        else if (ek.mukerrerlik?.sonuc === 'Mükerrer değil' || ek.mukerrerlik?.sonuc === 'Ayrı olay (gerekçeli)') {
          sonuc = ek.mukerrerlik.sonuc; ayrim = ek.mukerrerlik.gerekce?.trim() || null;
          if (sonuc === 'Ayrı olay (gerekçeli)' && !ayrim) return dur(400, 'Ayrı olay için gerekçe zorunludur.');
        } else return dur(409, `Benzer dosya bulundu (${adaylar.map((a) => a.dosya_no).join(', ')}). İhbar bu dosyalardan birine aitse Bu Dosyaya Bağla, değilse Mükerrer Değil seçiniz.`);
        await talepKayitGuncelle(c, { kimlik: esit(id) }, { mukerrerlik_sonucu: sonuc, ayrim_gerekcesi: ayrim, guncelleme_zamani: SIMDI });
        t.mukerrerlik_sonucu = sonuc;
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Mükerrerlik Kontrolü', nesneTuru: 'Talep', nesneKimligi: id, yeni: { sonuc, kendiliginden, benzer: adaylar.map((a) => a.dosya_no) }, gerekce: kendiliginden ? 'Kendiliğinden: benzer dosya yok' : ayrim ?? undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      // YG-021: yetki doğrulaması açılış ekranında dayanağıyla verilir (ayrı Yetkiyi Doğrula düğmesi de sürer).
      if (ek.dayanak?.trim() && t.ihbar_yetki_durumu !== 'Doğrulandı') {
        await talepKayitGuncelle(c, { kimlik: esit(id) }, { ihbar_yetki_durumu: 'Doğrulandı', yetki_dayanagi_beyani: ek.dayanak.trim(), statu: t.statu === 'Doğrulama Bekliyor' ? 'Teknik Ön İnceleme' : t.statu, guncelleme_zamani: SIMDI });
        t.ihbar_yetki_durumu = 'Doğrulandı';
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İhbar Yetki Durumu', nesneTuru: 'Talep', nesneKimligi: id, yeni: { durum: 'Doğrulandı' }, gerekce: ek.dayanak.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      // YG-1530, CEO 17.12.2026: yat bilgileri (marka ve model, boy, gövde, tahrik) açılış ekranında girilebilir; girilmeyen bilgi sonra Dosya sayfasında tamamlanır.
      if (ek.yat) {
        const yg = ek.yat;
        // U5-Y03 (K40, YTB-3, karar 118): hasar onarımında (Kritik ve Yüksek öncelik dışında) açılış formundan "Bilinmiyor" marka, model ya da tahrik gelirse dosya açılmaz (ekrandaki kuralın sunucu karşılığı).
        const bil = (x?: string) => (x ?? '').trim().toLocaleLowerCase('tr') === 'bilinmiyor';
        if ((g.hizmetTuru ?? 'Hasar onarımı') === 'Hasar onarımı' && !['Kritik', 'Yüksek'].includes(t.oncelik) && (bil(yg.markaDiger) || bil(yg.modelDiger) || bil(yg.tahrik))) return dur(400, 'Hasar onarımında marka, model ve tahrik zorunludur; "Bilinmiyor" yerine bilgiyi ruhsattan ya da kaptan veya yat sahibinden öğrenip giriniz.');
        if (yg.markaModelId || yg.markaDiger?.trim() || yg.modelDiger?.trim()) { const h = await yatMarkaYaz(c, t.yat_ref, yg, yapan); if (h) return dur(400, h); }
        if (yg.boy !== undefined || yg.govde || yg.tahrik?.trim()) { const h = await yatTeknikYaz(c, t.yat_ref, { boy: yg.boy, govde: yg.govde || undefined, tahrik: yg.tahrik, kaynak: yg.kaynak }, yapan); if (h) return dur(400, h); }
      }
      await yatGeciciKaydiKaldir(c, t.yat_ref); // DNT-22a: mükerrerlik ve yat kimliği tamamsa geçici yat kaydı kalkar
      const kritik = t.oncelik === 'Kritik';
      const acil = Boolean(g.acilGecici);
      if (acil && !kritik) return dur(400, 'Acil geçici açılış yalnız Kritik öncelikte kullanılır.');
      if (acil && (!g.eksikGerekce?.trim() || !takvimTarihi(g.tamamlamaTarih))) return dur(400, 'Acil geçici açılışta eksik alan gerekçesi ve tamamlama tarihi zorunludur.'); // YG-025
      // YG-021, YG-029: yetki doğrulanmadan iş başlamaz. Koşullu açılış ve acil ilk tedbir (YG-065) bu sırayı beklemez.
      if (g.karar === 'Kabul' && t.ihbar_yetki_durumu !== 'Doğrulandı' && !acil) return dur(409, 'Yetki doğrulanmadan dosya kabul edilemez; yetkiyi doğrulayınız veya Koşullu Açılış seçiniz.');
      if (t.ihbar_yetki_durumu === 'Bilgi Amaçlı' && !acil) return dur(409, 'İhbar edenin işlem yetkisi yoktur; yat sahibi veya yetkilisine ulaşınız.');
      // YG-866: hizmet türü değer listesinden (LST_HIZMET_TURU) seçilir.
      if (g.hizmetTuru && !(await c.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_HIZMET_TURU' AND deger = $1`, [g.hizmetTuru])).rowCount) return dur(400, 'Hizmet türünü listeden seçiniz.');
      const musteri = g.musteriTuru ?? '';
      if (!['Sigorta Şirketi', 'Kurumsal Müşteri', 'Bireysel Müşteri'].includes(musteri)) return dur(400, 'Müşteri türünü seçiniz.');
      // YG-100: yabancı sigortacı muhatap olamaz; dosya bireysel kurallarla yürür.
      if (musteri === 'Sigorta Şirketi' && t.talep_sahibi_turu === 'Yabancı Sigortacı / Sörveyör') return dur(400, 'Yabancı sigortacı muhatap olamaz; dosyanın muhatabı yat sahibi veya yetkilisidir.');
      const sigortali = musteri === 'Sigorta Şirketi';
      const sigortaAdi = g.sigortaci?.trim() || t.sigortaci_beyan;
      // F5a-B2 (CEO 27.12.2026, A): sigorta şirketi listeden seçilir (kısa ad da tam unvana çevrilir); listede yoksa yazılan ad kaydedilir ve listeyi yöneten
      // Müşteri ve Paydaş Gelişim Uzmanına aynı ad için bir kez "Sigorta Şirketini Listeye Ekle" kartı düşer (ihbar aşamasındaki ana veri kartı kalktı).
      const sgModul = await import('./sigorta_sirketi.js'); const sgListe = sigortali && sigortaAdi ? await sgModul.listedekiSigorta(c, sigortaAdi) : null;
      if (sigortali && !sigortaAdi) return dur(400, 'Sigorta şirketini giriniz.');
      // YG-029: kimlik kanıtı yetki doğrulamasının yazılı dayanağıdır (yukarıda); kapsam kanıtı (sigorta bağlantılı dosyada hasar dosya numarası) olmadan Kabul ile teknik dosya açılmaz. Koşullu Açılış ve acil ilk tedbir beklemez.
      if (g.karar === 'Kabul' && !acil) {
        if (sigortali && !(g.hasarNo?.trim() || t.sigorta_hasar_dosya_no_beyan)) return dur(409, 'Sigorta hasar dosya numarası olmadan sigorta bağlantılı dosya kabul edilemez; numarayı giriniz, Koşullu Açılış seçiniz veya talebi gerekçeyle reddediniz.');
      }
      if (t.oncelik === 'Kritik' && (await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Kritik Öncelik Teyidi' AND nesne_kimligi = $1 AND durum = 'Reddedildi'`, [id])).rowCount) return dur(409, 'Kritik öncelik teyit edilmedi; önceliği güncelleyiniz.');
      const hasarIlerler = t.oncelik_cevaplari && Object.entries(t.oncelik_cevaplari as Record<string, string>).some(([k, v]) => k.startsWith('Hasar ilerleyebilir') && v === 'Evet');
      { const ps = (await c.query(`SELECT x.taraf_no, x.pasif_gerekcesi FROM yat y JOIN taraf x ON x.kimlik = y.yat_sahibi_ref WHERE y.kimlik = $1 AND x.pasif`, [t.yat_ref])).rows[0]; // YG-926
        if (ps) return dur(409, `Yat sahibi kaydı (${ps.taraf_no}) pasiftir; yeni dosya açılmaz. ${ps.pasif_gerekcesi ?? ''}`.trim()); }
      const d = (await c.query(
        `INSERT INTO dosya (dosya_no, talep_ref, yat_ref, bildirim_tarihi, olay_tarihi, konum, kisa_teknik_tanim, hizmet_turu, musteri_turu, dosya_niteligi, odeme_sorumlusu, oncelik, onerilen_oncelik, musteri_hedef_tarihi, acil_gecici_acilis, eksik_alan_gerekcesi, tamamlama_hedef_tarihi, garantili_ekipman, garantili_ekipman_marka, garanti_bitis, yazisma_dili, hasar_ilerleyebilir, olusturan_ref)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING kimlik, dosya_no`,
        [t.talep_no, id, t.yat_ref, t.bildirim_alinma_zamani, t.olay_tarihi, t.yat_mevcut_konumu, t.ihtiyac_tanimi, g.hizmetTuru ?? 'Hasar onarımı', musteri, sigortali ? 'Sigorta bağlantılı' : 'Doğrudan hizmet', sigortali ? ['Sigorta'] : ['Yat sahibi'], t.oncelik, t.onerilen_oncelik, t.musteri_hedef_tarihi, acil, g.eksikGerekce?.trim() || null, g.tamamlamaTarih || null, g.garantiliEkipman ?? null, g.garantiMarka ?? null, g.garantiBitis || null, t.yazisma_dili, Boolean(hasarIlerler), o.kullanici])).rows[0];
      { const k6 = (await c.query(`SELECT x.kisi_turu, y.kullanim_amaci FROM yat y LEFT JOIN taraf x ON x.kimlik = y.yat_sahibi_ref WHERE y.kimlik = $1`, [t.yat_ref])).rows[0]; await c.query(`UPDATE dosya SET kapsam_6502 = $2 WHERE kimlik = $1`, [d.kimlik, (await import('./onay_ek.js')).kapsam6502(musteri, k6?.kisi_turu ?? null, k6?.kullanim_amaci ?? null)]); } // YG-027
      if (g.garantiModel?.trim()) await c.query(`UPDATE dosya SET garantili_ekipman_model = $2 WHERE kimlik = $1`, [d.kimlik, g.garantiModel.trim()]); // YG-109
      await c.query(`INSERT INTO dosya_statu_gecmisi (dosya_ref, yeni_statu, gerekce, sonraki_sorumlu_rol, olusturan_ref) VALUES ($1,'Açılış Kontrolünde',$2,'Operasyon Müdürü',$3)`, [d.kimlik, `Açılış kararı: ${g.karar}`, o.kullanici]);
      await talepKayitGuncelle(c, { kimlik: esit(id) }, { statu: 'Dosyaya Dönüştü', dosya_ref: d.kimlik, guncelleme_zamani: SIMDI });
      await karar(d.kimlik);
      // Talep sahibi ve yat sahibi ayrı kişi kayıtlarıdır; aynı kişi birden çok sıfatla ayrı kayıt olur (dosya_tarafi.taraf_rolu).
      const rol: Record<string, string> = { 'Sigorta Şirketi': 'Sigorta Şirketi', 'Sigorta Brokeri / Acentesi': 'Sigorta Brokeri', 'Yat Sahibi': 'Yat Sahibi', 'Yat Sahibinin Yetkili Temsilcisi': 'Yetkili Temsilci', 'Yatın Kaptanı': 'Kaptan', 'Yat Yönetim Şirketi / İşletmeci': 'Yat Yönetim Şirketi', 'Marina / Tesis': 'Marina / Tesis İrtibat Kişisi', 'Yabancı Sigortacı / Sörveyör': 'Yabancı Sigortacı', 'Diğer': 'Diğer' };
      const talepTarafi = (await c.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, sifat, telefon, eposta, talep_sahibi_mi, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,true,$7) RETURNING kimlik`, [d.kimlik, rol[t.talep_sahibi_turu], t.talep_sahibi_adi, t.talep_sahibi_sifat, t.talep_sahibi_telefon, t.talep_sahibi_eposta, o.kullanici])).rows[0];
      const sahip = (await c.query(`SELECT o.* FROM yat y JOIN taraf o ON o.kimlik = y.yat_sahibi_ref WHERE y.kimlik = $1`, [t.yat_ref])).rows[0];
      if (sahip && t.talep_sahibi_turu !== 'Yat Sahibi') await c.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_ref, taraf_rolu, kisi_adi_soyadi, telefon, eposta, kullanici_ref, olusturan_ref) VALUES ($1,$2,'Yat Sahibi',$3,$4,$5,$6,$7)`, [d.kimlik, sahip.kimlik, sahip.unvan_ad_soyad, sahip.telefon, sahip.eposta, sahip.kullanici_ref, o.kullanici]);
      if (sahip && t.talep_sahibi_turu === 'Yat Sahibi') await c.query(`UPDATE dosya_tarafi SET taraf_ref = $2, kullanici_ref = $3, telefon = coalesce(telefon, $4), eposta = coalesce(eposta, $5) WHERE kimlik = $1`, [talepTarafi.kimlik, sahip.kimlik, sahip.kullanici_ref, sahip.telefon, sahip.eposta]); // YG-106: FR-OPS-001 eksikleri ana kayıttan
      await yatSahibiHesabi(c, d.kimlik); // YG-1757
      if (sigortali) await c.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigorta_taraf_ref, sigortaci_adi, police_no, sigorta_hasar_dosya_no, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [d.kimlik, t.talep_sahibi_turu === 'Sigorta Şirketi' ? talepTarafi.kimlik : null, sgListe ?? sigortaAdi, g.policeNo?.trim() || t.police_no_beyan, g.hasarNo?.trim() || t.sigorta_hasar_dosya_no_beyan, o.kullanici]);
      if (sigortali && sigortaAdi && !sgListe) await sgModul.listeDisiSigortaKarti(c, sigortaAdi, d.dosya_no); // F5a-B2
      if (sigortali) await cerceveKontrol(c, d.kimlik, d.dosya_no); // YG-1552
      // F3 (CEO 26.12.2026): sigorta şirketinin e-posta adresi ve sigorta şirketinin eksperi açılış ekranında girilebilir (isteğe bağlı; girilmezse Dosya sayfasından eklenir).
      // K32 (U1-048): adres girilmemişse sigorta şirketi kaydındaki genel e-posta (o da yoksa şirketin portal kullanıcısının adresi) kullanılır; hiçbiri yoksa
      // adres burada bir kez istenir. Böylece teklif ve bilgilendirme yazıları sonradan çift teyit istemeden kendiliğinden gider (SDL-K1).
      if (sigortali) {
        const sgg = await import('./sigorta_gonderim.js');
        const adres = ek.sigortaEposta?.trim() || await sgg.sigortaGenelEpostasi(c, sgListe ?? sigortaAdi);
        if (adres) await sgg.sigortaEpostaYaz(c, d.kimlik, adres, yapan);
        // Hiçbir kayıtta adres yoksa Dosyayı Aç formu alanı zorunlu gösterir (GET /sigorta-genel-eposta); ekran dışı çağrıda dosya açılır, ilk yazıda adres görevi düşer.
      }
      if (sigortali && (ek.eksper?.ad?.trim() || ek.eksper?.eposta?.trim())) { const e = await (await import('./eksper.js')).eksperEkle(c, d.kimlik, ek.eksper!, yapan, b.webAdresi); if ('hata' in e) return dur(e.kod, e.hata); }
      // TZ-9 BLD-69: sigorta görevlendirmesiyle gelen dosya eksik bilgiyle koşullu açılırsa eksikler sigorta şirketine e-postayla istenir.
      { const eb = ((i.body ?? {}) as { eksikBilgi?: string }).eksikBilgi?.trim();
        if (sigortali && g.karar === 'Koşullu Açılış' && eb && t.talep_sahibi_turu === 'Sigorta Şirketi') {
          const s = (await c.query(`SELECT s.sigortaci_adi, s.sigorta_hasar_dosya_no, x.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi x ON x.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [d.kimlik])).rows[0];
          const sg = await import('./sigorta_gonderim.js'); const { metinGetir } = await import('./metin.js'); const k = s?.sigortaci_adi ?? ''; const hn = s?.sigorta_hasar_dosya_no ?? t.sigorta_hasar_dosya_no_beyan ?? '—';
          if (s?.eposta) await sg.sigortayaHazirla(c, { dosya: d.kimlik, tur: 'BLD-69', nesne: d.kimlik, alici: s.eposta, konu: `${d.dosya_no} Eksik Bilgi`, metin: await metinGetir(c, 'BLD-69', 'tr', { Kurum: k, Institution: k, 'Hasar Dosya No': hn, 'Claim File No': hn, 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'eksik bilgi/belge': eb, 'missing information/document': eb }) });
          else await sg.sigortaAdresiBekleniyor(c, d.kimlik);
        } }
      // YG-715, YG-1364: Hasar İhbar ve İlk Kayıt iç kayıttır; dosya ekranındaki İç Kayıtlar bölümünde durur, A4 yalnız istenince veya arşiv devrinde üretilir.
      // YG-866: atık alımını tesis veya lisanslı firma yapar; LGM koordine eder ve faturalar.
      if (g.hizmetTuru === 'Yat atık alım hizmeti') await kartAc(c, { tur: 'Atık Alım Koordinasyonu', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Atık Alım Hizmeti`, ozet: 'Atık alımını tesis veya lisanslı firmayla planlayınız; hizmet bedeli fiyat teklifiyle faturalanır.', oncelik: t.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipRol: await rolId(c, 'Operasyon Müdürü'), nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      // Açılışı yapan görevli yeni dosya sorumlusu olmaz; atamayı Operasyon Müdürü yapar (YG-047).
      await kartGuncelle(c, { nesne: id, tur: 'Kritik Öncelik Teyidi' }, { nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      await kartlariKapat(c, { nesne: id, tur: 'İhbar Açılış Kontrolü', durum: ['Bekliyor'] });
      // F3 (CEO 26.12.2026): dosya ekibi tek ekranda atanır; Operasyon Müdürüne tek kart (Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür, Teknik Uzman). Ayrı teknik atama kartı açılmaz.
      // SDL-K17: ekip açılış formunda seçildiyse kart açılmaz (ekip aşağıda aynı işlemde atanır).
      if (!ekipVar) await kartAc(c, { tur: 'Dosya Ekibi Ataması', baslik: `${d.dosya_no} · Dosya Ekibini Ata`, ozet: `Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür ve Teknik Uzman · ${t.ihtiyac_tanimi}`.slice(0, 200), oncelik: t.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipRol: await rolId(c, 'Operasyon Müdürü'), kategori: 'islem', nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      // YG-250: olağan ihbar yolundan mesai dışında açılan Kritik (acil) dosyaya nöbetçi Teknik Uzman atanır; Teknik Müdür ilk iş günü 12:00'ye kadar teyit eder.
      if (t.oncelik === 'Kritik' && !(await import('./bildirim.js')).mesaiIcinde(new Date())) {
        const ac = await import('./acil.js'); const nu = await ac.nobetci(c, 'Teknik Uzman', new Date());
        if (nu) {
          await c.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$3)`, [d.kimlik, nu, o.kullanici]);
          await kartAc(c, { tur: 'Nöbetçi Uzman Teyidi', kategori: 'islem', baslik: `${d.dosya_no} · Nöbetçi Uzman Teyidi`, ozet: 'Onaylayınız veya değiştiriniz.', sahipRol: await rolId(c, 'Teknik Müdür'), nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
        }
      }
      const simdi = new Date();
      await sureBaslat(c, { tur: 'Teknik Uzman Ataması', oncelik: t.oncelik, baslangic: simdi, dosya: d.kimlik });
      if (t.oncelik === 'Kritik') await sureBaslat(c, { tur: 'Sahaya Ulaşma', oncelik: 'Kritik', baslangic: simdi, dosya: d.kimlik });
      // YG-1530: boy ve gövde dolmadan Teknik Uzman atanmaz. F5a-B8 (CEO 27.12.2026, A): "Boy ve Gövde Malzemesini Tamamla" kartı açılmaz; eksik boy ve gövde
      // Dosya sayfasının üstündeki "Eksik yat bilgisi" satırında görünür (GET /dosya/:id eksikYat); satır ruhsattan veya telefonla tamamlamayı yazar.
      // F3: eski "Teknik Uzman ve Teknik Müdür Ata" kartı açılışta açılmaz (Dosya Ekibini Ata kartına birleşti); boy ve gövde sonradan tamamlanırsa ve Teknik Uzman hâlâ atanmamışsa yat-bilgisi ucu açar.
      for (const f of ACILIS) await f(c, d.kimlik, b.webAdresi, o.kullanici);
      await iz(`Dosya Açıldı: ${g.karar}`, d.kimlik);
      // SDL-K17: tek düğme; dosya açılır, ekip atanır, yat değeri kaydedilir ve keşif iş emri yayımlanır. Kurala takılan alan olursa açılış da geri alınır (kullanıcı alanı düzeltir).
      let ekipDurumu: string | null = null; let makam: string | null = null;
      if (ekipVar) {
        const izinler = await kullaniciIzinleri(b.db, o.kullanici);
        if (!izinler.includes('dosya.ata.operasyon') && !izinler.includes('dosya.ata.teknik') && !(await ustMakamAtamaIzinleri(c, o.kullanici)).length) return dur(403, 'Dosya ekibini atama yetkiniz bulunmamaktadır; ekip alanlarını boş bırakınız.');
        const d0 = (await c.query(`SELECT dosya_no, oncelik, yurt_disi FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
        const r = await ekipTopluIsle(c, d.kimlik, d0, ek.ekip!, izinler, yapan);
        if ('hata' in r) { await c.query('ROLLBACK'); return y.code(r.kod).send({ hata: `Dosya Ekibi: ${r.hata}`, ...(r.ek ?? {}) }); }
        ekipDurumu = r.durum; makam = 'makam' in r ? r.makam : null;
      }
      await c.query('COMMIT');
      return { durum: 'Dosya Açıldı', kimlik: d.kimlik, dosyaNo: d.dosya_no, ekip: ekipDurumu, makam };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/dosya', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    const { kapsam, arsiv, ara, sira } = i.query as { kapsam?: string; arsiv?: string; ara?: string; sira?: string };
    // DSY-S3 (CEO 25.12.2026): seçilen sıralama 300 satırlık sınırdan önce sunucuda uygulanır; yoksa en yeni dosyalar listeye hiç gelmeyebilir.
    const [sAlan, sYon] = String(sira ?? '').split(':'); const yon = sYon === 'artan' ? 'ASC' : 'DESC';
    const SIRA_SQL: Record<string, string> = { no: `d.olusturma_zamani ${yon}, d.dosya_no ${yon}`, yat: `y.yat_adi ${yon} NULLS LAST`, oncelik: `array_position(ARRAY['Kritik','Yüksek','Normal','Planlı'], d.oncelik) ${yon === 'ASC' ? 'ASC' : 'DESC'}, d.olusturma_zamani DESC`, durum: `d.statu ${yon}, d.asama ${yon} NULLS LAST, d.olusturma_zamani DESC`, sorumlu: `h.ad_soyad ${yon} NULLS LAST, d.olusturma_zamani DESC` };
    const siraSql = SIRA_SQL[sAlan ?? ''];
    const tum = kapsam === 'tum' && (await kullaniciIzinleri(b.db, o.kullanici)).includes('dosya.tum');
    return (await b.db.query(
      `SELECT d.kimlik, d.dosya_no, d.statu, d.asama, d.oncelik, d.konum, d.acilis_tarihi, y.yat_adi, h.ad_soyad AS dosya_sorumlusu, d.ilerleme_yuzdesi, d.arsiv_zamani IS NOT NULL AS arsivde,
              (SELECT neden FROM beklemede_isareti k WHERE k.dosya_ref = d.kimlik AND k.kaldirilma_zamani IS NULL ORDER BY k.olusturma_zamani DESC LIMIT 1) AS beklemede,
              (SELECT min(s.bitis) FROM dosya_sure s WHERE s.dosya_ref = d.kimlik AND s.tamamlanma IS NULL) AS sonraki_son
         FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref
        WHERE d.birlestirilen_ana_dosya_ref IS NULL AND ((d.arsiv_zamani IS NOT NULL) = $3 OR ($4::text IS NOT NULL AND NOT $3)) /* U5-Y05 (K40): aramada arşivdeki (kapanmış) dosyalar da bulunur; satırda "Arşivde" yazar */ AND ($4::text IS NULL OR d.dosya_no ILIKE '%' || $4 || '%' OR y.yat_adi ILIKE '%' || $4 || '%') AND (($1 AND (d.erisim_seviyesi <> 'Kritik (erişim grubu)' OR EXISTS (SELECT 1 FROM ${ETKIN_ROL_ATAMASI} ra JOIN rol rx ON rx.kimlik = ra.rol_ref WHERE ra.kullanici_ref = $2 AND ra.atama_durumu = 'Aktif' AND rx.rol_adi IN ('CEO', 'Genel Müdür Yardımcısı')))) OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.bitis_zamani IS NULL))
        ORDER BY ${siraSql ?? `d.statu = 'Kapalı', array_position(ARRAY['Kritik','Yüksek','Normal','Planlı'], d.oncelik), sonraki_son NULLS LAST, d.acilis_tarihi ASC`} LIMIT 300` /* YG-039: öncelik, sözleşme süre taahhüdü (en yakın süre), geliş sırası; müşteri kayırılmaz */, [tum, o.kullanici, arsiv === '1', ara?.trim() || null])).rows;
  });

  // YG-092, YG-515: rolün bitmesi kimliği silmez; ilişki bitiş tarihi ve gerekçesiyle kapanır, bitmiş ilişkiye bildirim gitmez (aktif = false).
  s.post('/dosya-tarafi/:id/bitir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const t = (await b.db.query(`SELECT t.dosya_ref, t.taraf_rolu, d.dosya_sorumlusu_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1 AND t.aktif`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (t.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Taraf ilişkisini Dosya Sorumlusu sonlandırır.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Sonlandırma gerekçesini yazınız.' });
    const c = await b.db.connect(); // DNT-44: iki yat sahibi kaydı aynı anda sonlandırılınca dosya sahipsiz kalmasın; dosya kilidi altında yeniden denetlenir.
    try {
      await c.query('BEGIN'); await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 FOR NO KEY UPDATE`, [t.dosya_ref]);
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      if (t.taraf_rolu === 'Yat Sahibi' && !(await c.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif AND kimlik <> $2`, [t.dosya_ref, id])).rowCount) return dur(409, 'Yat sahibi ilişkisini sonlandırmadan önce dosyaya etkin başka bir yat sahibi kaydı eklemenizi rica ederiz.');
      if (!(await c.query(`UPDATE dosya_tarafi SET aktif = false, bitis_zamani = now(), bitis_gerekcesi = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND aktif`, [id, gerekce.trim()])).rowCount) return dur(409, 'Taraf ilişkisi bu arada sonlandırıldı.');
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Taraf İlişkisi Sonlandırıldı', nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref, yeni: { rol: t.taraf_rolu }, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  /** MT-3: "Belirlenmedi" müşteri türünü dosyanın Dosya Sorumlusu veya Operasyon Müdürü belirler (kayıt ucu ve ekran düğmesi aynı denetimi kullanır). */
  const musteriTuruBelirler = async (d: { dosya_sorumlusu_ref: string | null }, k: string) => d.dosya_sorumlusu_ref === k || Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü'`, [k])).rowCount);

  s.get('/dosya/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    const yat = (await b.db.query(`SELECT y.kimlik, y.yat_adi, y.tur, y.bayrak, y.kullanim_amaci, y.klas_durumu, y.klas_kurulusu, y.tabi_kod, y.sicil_limani, y.kayit_surumu::int, y.tam_boy_m, y.govde_malzemesi, y.tahrik_turu, y.uretim_yili, y.sicil_bilgisi, y.govde_no, y.gecici_kayit, y.katalog_teyit, y.turkiye_kalis_bitis, y.yabanci_yat_belgesi, y.yabanci_yat_belge_no, y.yabanci_yat_belge_gecerlilik::text, y.gecici_ithalat_bitis::text, y.kislama_yeri, y.mmsi, y.motor_adedi, y.motor_marka_model, y.motor_gucu_hp, y.takyidat, y.mulkiyet_turu, (y.lehtar_adi IS NOT NULL OR y.lehtar_ref IS NOT NULL) AS lehtar_var, y.lehtar_muvafakati_ref, y.lehtar_adi, coalesce(m.marka, y.marka_diger) AS marka, coalesce(m.model, y.model_diger) AS model, y.marka_model_ref, y.marka_diger, y.model_diger /* U2-009 (K37): Yat Bilgisini Tamamla'da kayıtlı seçim dolu gelir */ FROM yat y LEFT JOIN yat_marka_model m ON m.kimlik = y.marka_model_ref WHERE y.kimlik = $1`, [d.yat_ref])).rows[0];
    if (yat) yat.govde_eslemesi = (await import('./zorunlu_form.js')).GOVDE_ESLEME[yat.govde_malzemesi ?? ''] ?? null; // YG-1531
    const talep = (await b.db.query(`SELECT talep_no, bildirim_kanali, talep_sahibi_adi, talep_sahibi_turu, ihbar_yetki_durumu, yat_mevcut_durumu, olay_yeri, ilk_yanit_zamani, oncelik_cevaplari FROM talep WHERE kimlik = $1`, [d.talep_ref])).rows[0];
    const taraflar = (await b.db.query(`SELECT t.kimlik, t.taraf_rolu, t.kisi_adi_soyadi, t.telefon, t.eposta, t.talep_sahibi_mi, t.ilerleme_ozeti_ister /* ADM45-K2 */, t.kimlik_dogrulama_durumu, t.baslangic_zamani, r.tckn, r.tarama_sonucu, (SELECT count(DISTINCT z.dosya_ref)::int FROM dosya_tarafi z WHERE z.taraf_ref = t.taraf_ref AND z.dosya_ref <> t.dosya_ref) AS diger_dosya FROM dosya_tarafi t LEFT JOIN taraf r ON r.kimlik = t.taraf_ref WHERE t.dosya_ref = $1 AND t.aktif ORDER BY t.olusturma_zamani`, [id])).rows.map((r) => ({ ...r, tckn: maskeTckn(r.tckn) }));
    const sigorta = (await b.db.query(`SELECT sigortaci_adi, police_no, sigorta_hasar_dosya_no, dosya_yetkilisi, onay_siniri, taniklik_talebi, cerceve_sozlesme_yok, onay_yetkilisi_eposta, (SELECT p.eposta FROM dosya_tarafi p WHERE p.kimlik = sigorta_taraf_ref) AS eposta FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [id])).rows[0] ?? null;
    const ekip = (await b.db.query(`SELECT a.kimlik, a.rol, a.atama_zamani, h.ad_soyad, h.kimlik AS kullanici FROM dosya_ekibi_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.dosya_ref = $1 AND a.bitis_zamani IS NULL ORDER BY a.atama_zamani`, [id])).rows;
    const gecmis = (await b.db.query(`SELECT g.onceki_statu, g.onceki_asama, g.yeni_statu, g.yeni_asama, g.gerekce, g.sonraki_sorumlu_rol, g.olusturma_zamani, h.ad_soyad AS yapan, g.tamamlanan_kosullar,
      (SELECT array_agg(e.ad ORDER BY e.olusturma_zamani) FROM belge e WHERE e.kimlik = ANY (g.belgeler)) belgeler FROM dosya_statu_gecmisi g LEFT JOIN kullanici_hesabi h ON h.kimlik = g.olusturan_ref WHERE g.dosya_ref = $1 ORDER BY g.kimlik`, [id])).rows;
    // EKS11-K6 (CEO 21.12.2026): 45. gün karar kartı açıkken Beklemede İşareti bölümünde karar düğmeleri çıkar (karar45_bekliyor).
    const bekleme = (await b.db.query(`SELECT k.kimlik, k.neden, k.hedef_tarih::text, k.sayac_durur, k.uzatma_sayisi, k.olusturma_zamani, k.kaldirilma_zamani, k.gun45_karari, EXISTS (SELECT 1 FROM is_karti c WHERE c.tur = 'Beklemede 45. Gün Kararı' AND c.nesne_kimligi = k.kimlik::text AND c.durum = 'Bekliyor') AS karar45_bekliyor, h.ad_soyad AS sorumlu FROM beklemede_isareti k JOIN kullanici_hesabi h ON h.kimlik = k.sorumlu_ref WHERE k.dosya_ref = $1 ORDER BY k.olusturma_zamani DESC`, [id])).rows;
    const teklifAdimlari = await teklifAdimSayaci(b.db, id); // YG-1603
    const sureler = (await b.db.query(`SELECT s.tur, s.baslangic, s.bitis + make_interval(secs => ${DURAK_SN}) AS bitis, s.kaydirma_notu, s.tamamlanma, s.baslangic_olayi, s.sure_birimi FROM dosya_sure s WHERE s.dosya_ref = $1 OR s.talep_ref = $2 ORDER BY s.bitis`, [id, d.talep_ref])).rows.map((r) => ({ ...r, renk: r.tamamlanma ? null : sureRengi(new Date(r.baslangic), new Date(r.bitis)) }));
    { const { sozlesmeHedefi } = await import('./kalan.js'); for (const s of sureler as Record<string, unknown>[]) s.sozlesme = await sozlesmeHedefi(b.db, id, String(s.tur)); } // YG-147
    const konular = (await b.db.query(`SELECT k.kimlik, k.konu_no, k.baslik, k.statu, k.hedef_tarih::text, k.asama, k.kabul_olcutu, k.gerekli_belge, k.konu_turu, k.kayit_surumu::int surum, h.ad_soyad AS sahip, (k.statu NOT IN ('Kapalı','Geçersiz') AND k.hedef_tarih < current_date) AS gecikmis FROM acik_konu k JOIN kullanici_hesabi h ON h.kimlik = k.sahip_ref WHERE k.dosya_ref = $1 ORDER BY k.olusturma_zamani`, [id])).rows;
    const iliskiler = (await b.db.query(`SELECT i.tur, i.gerekce, CASE WHEN i.kaynak_ref = $1 THEN h.dosya_no ELSE k.dosya_no END AS dosya_no FROM dosya_iliskisi i JOIN dosya k ON k.kimlik = i.kaynak_ref JOIN dosya h ON h.kimlik = i.hedef_ref WHERE i.kaynak_ref = $1 OR i.hedef_ref = $1`, [id])).rows;
    const izinler = await kullaniciIzinleri(b.db, o.kullanici);
    // YG-105: müşteri (yat sahibi) kaydındaki risk olayı ve vefat işareti dosya ekranında gösterilir.
    const risk = (await b.db.query(`SELECT r.risk_olayi FROM dosya_tarafi t JOIN taraf r ON r.kimlik = t.taraf_ref WHERE t.dosya_ref = $1 AND t.aktif AND t.taraf_rolu = 'Yat Sahibi' AND r.risk_olayi IS NOT NULL LIMIT 1`, [id])).rows[0]?.risk_olayi ?? (d.vefat_isareti ? 'Vefat' : null);
    // YG-086: kanuni sorumluluk bitişi sistem alanıdır; yalnız Direktör ve üstü görür.
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND (r.rol_adi LIKE '%Direktörü' OR r.rol_adi IN ('CEO', 'Genel Müdür Yardımcısı')) LIMIT 1`, [o.kullanici])).rowCount) delete (d as Record<string, unknown>).kanuni_sorumluluk_bitis;
    // YG-378: fiziksel ilerleme ve finansal gerçekleşme ayrı; finansal = reddedilmemiş hakediş brütü ÷ iptal edilmemiş iş emri firma bedeli.
    const fg = (await b.db.query(`SELECT coalesce(sum(e.firma_bedeli_eur), 0)::float b, coalesce((SELECT sum(h.bu_donem_brut) FROM hakedis h WHERE h.dosya_ref = $1 AND h.statu <> 'Reddedildi'), 0)::float h FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti', 'Taslak')`, [id])).rows[0];
    // SDL-K13: fiziksel yüzdenin yanında durum yazar (doğrulanmamış firma kaydı varsa beyan yüzdesi ve "Firma Beyanı", yoksa "Doğrulandı").
    const ig = d.ilerleme_yuzdesi === null || d.ilerleme_yuzdesi === undefined ? null : await (await import('./ilerleme_hesap.js')).ilerlemeGorunumu(b.db, { dosya: id });
    const gerceklesme = { fiziksel: ig ? ig.yuzde : null, fizikselDurum: ig?.durum ?? null, finansal: fg.b > 0 ? Math.floor((fg.h / fg.b) * 10000) / 100 : null };
    // RK2-A (CEO 26.12.2026): eksik ruhsat ve kimlik belgesi ayrı kart değil; dosya üst bilgisinde tek satır (Eksik belge: …), tıklayınca Belgeler bölümü. Kapalı dosyada gösterilmez.
    const eksikBelge = ['Kapalı', 'Teknik Kapalı', 'İptal'].includes(d.statu) ? [] : await (await import('./portal.js')).ruhsatKimlikEksikleri(b.db, id);
    // F3 (CEO 26.12.2026): açılışta girilmeyen yat bilgisi ayrı zorunlu adım değildir; yalnız eksik varsa üst bilgide tek satır (Eksik yat bilgisi: … · Yat Bilgisine Git).
    const eksikYat = ['Kapalı', 'Teknik Kapalı', 'İptal'].includes(d.statu) ? [] : await yatEksikleri(b.db, d.yat_ref);
    // F3-K1 A (CEO 26.12.2026): klas ve kullanım ile dosya alanı eksikleri de kart değil, dosya sayfasında tek satır yönlendirme.
    const kapali = ['Kapalı', 'Teknik Kapalı', 'İptal'].includes(d.statu);
    const eksikKlas = kapali ? [] : await klasEksikleri(b.db, d.yat_ref);
    const eksikDosya = kapali ? [] : await dosyaEksikleri(b.db, id);
    // F5a-B8 (CEO 27.12.2026, A): acil geçici açılış eksikleri ve malik/yetkili malik eksikleri de kart değil, dosya sayfasında tek satır yönlendirme.
    const acilAcilis = kapali ? null : await acilAcilisSatiri(b.db, id, eksikYat.length + eksikKlas.length + eksikDosya.length + eksikBelge.length);
    const eksikMalik = kapali ? [] : await (await import('./yetkili_malik.js')).malikYonlendirmeleri(b.db, id);
    // F3: tek ekranlı ekip ataması; onay bekleyen veya iade edilen öneri satırları adlarıyla ve onay makamıyla.
    const on = (await b.db.query(`SELECT e.kimlik, e.durum, e.satirlar, h.ad_soyad oneren, (SELECT string_agg(r.rol_adi, ', ' ORDER BY u.n) FROM is_karti k CROSS JOIN unnest(k.zincir) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol WHERE k.kimlik = e.kart_ref) makam, (SELECT a.gerekce FROM is_karti_adim a WHERE a.is_ref = e.kart_ref AND a.karar = 'Gerekçeyle İade Et' ORDER BY a.kimlik DESC LIMIT 1) iade_gerekcesi FROM dosya_ekip_onerisi e JOIN kullanici_hesabi h ON h.kimlik = e.oneren_ref WHERE e.dosya_ref = $1 AND e.durum IN ('Bekliyor', 'İade Edildi') ORDER BY e.olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    if (on) { const adlar = new Map((await b.db.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kimlik = ANY($1)`, [(on.satirlar as EkipSatiri[]).map((x) => x.kullanici)])).rows.map((r) => [r.kimlik as string, r.ad_soyad as string])); on.satirlar = (on.satirlar as EkipSatiri[]).map((x) => ({ rol: x.rol, kullanici: x.kullanici, ad_soyad: adlar.get(x.kullanici) ?? '' })); }
    const ekipOnerisi = on ?? null;
    // OND-15: firmanın durdurduğu iş emirleri dosyanın Çalışmayı Durdurma kutusunda gösterilir (yeniden başlatma Teknik Müdürde).
    const durdurulanIsler = kapali ? [] : (await b.db.query(`SELECT is_emri_no no, durdurma_nedeni neden FROM is_emri WHERE dosya_ref = $1 AND statu = 'Durduruldu' ORDER BY guncelleme_zamani DESC`, [id])).rows;
    // AŞM-1 A (CEO 29.12.2026): aşamalar kendiliğinden ilerler (Teklif: keşif paketi ortak onayı; Onay: teklif gönderimi; Uygulama: sigorta / müşteri kararı;
    // Kontrol: teknik kabul; Teslim: kontrol listesi ve nihai kabul). Elle geçiş yalnız keşif paketi yolu olmayan dosyada Keşif → Teklif içindir (yurt dışı veya keşif iş emri yok).
    const sonrakiAsama = ASAMALAR[ASAMALAR.indexOf(d.asama) + 1] ?? null;
    const elleAsama = sonrakiAsama === 'Teklif' && (Boolean(d.yurt_disi) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [d.kimlik])).rowCount);
    // U1-018 (K33): elle geçişte ekran 'engelleyen iş yok' demeden önce aşama kapısı aynı işlevlerle önceden denenir; engel varsa nedeni ekranda yazılır (kapı gevşetilmez).
    let kapiEngeli: string | null = null;
    if (elleAsama && sonrakiAsama) for (const k of KAPILAR.get(sonrakiAsama) ?? []) { kapiEngeli = await k(b.db, d); if (kapiEngeli) break; }
    // KŞF-1 / karar 114: Keşif aşamasında keşif engeli varsa ekranda yazılır; yetkili (Operasyon Müdürü, Teknik Müdür) keşifsiz teklife izin verebilir.
    const kesifEngeli = !kapali && d.statu === 'Aktif' && d.asama === 'Keşif' ? await kesifTamamEngeli(b.db, d.kimlik) : null;
    // U2-020 (K37): Keşif aşamasında sıradaki iş firmadaysa (keşif iş emri yanıt bekliyor ya da paket gelmedi) "Şu an beklenen" satırı bunu yazar.
    // Y-05 (K38): keşifsiz teklif izninde firmanın kabul adımı yoktur (beklenen doğrudan firmanın raporu ve teklifi) ve dosya Teklif aşamasına geçmiş olsa da firma paketini göndermediyse beklenen firmadır.
    const knBekleyen = !kapali && (d.asama === 'Keşif' || (d.asama === 'Teklif' && d.kesifsiz_teklif_izni)) ? ((await b.db.query(`SELECT CASE WHEN e.statu = 'Kabul Bekliyor' AND $2::boolean IS NOT TRUE THEN 'yanit' ELSE 'rapor' END d FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'KN' AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif') AND NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.is_emri_ref = e.kimlik AND p.durum IN ('Kontrolde', 'Onaylandı')) ORDER BY e.olusturma_zamani DESC LIMIT 1`, [d.kimlik, Boolean(d.kesifsiz_teklif_izni)])).rows[0]?.d ?? null) : null;
    // KŞF-Z1 (CEO 02.01.2027, karar 117): keşifsiz izin ekranında, dosyada açık keşif iş emri (keşif firması) yoksa tek alanla firma seçilir.
    const kesifFirmasiGerekir = Boolean(kesifEngeli) && !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti', 'Reddedildi') LIMIT 1`, [d.kimlik])).rowCount;
    return { ...d, elleAsama, kapiEngeli, kesifEngeli, kesifFirmasiGerekir, knBekleyen, durdurulanIsler, eksikBelge, eksikYat, eksikKlas, eksikDosya, acilAcilis, eksikMalik, ekipOnerisi, gerceklesme, musteri_risk_olayi: risk, yat, talep, taraflar, sigorta, ekip, gecmis, bekleme, sureler, teklifAdimlari, konular, iliskiler, yapilacaklar: await yapilacaklar(b.db, d), izinler: izinler.filter((x) => x.startsWith('dosya.') || x === 'yat.duzelt'), ustAtamaIzinleri: await ustMakamAtamaIzinleri(b.db, o.kullanici) /* DNT-20b */, rollerim: ekip.filter((e) => e.kullanici === o.kullanici).map((e) => e.rol), bireysel6502: d.musteri_turu === 'Bireysel Müşteri' && !/ticari/i.test(yat.kullanim_amaci ?? ''),
      // YK-1 (CEO 15.12.2026): düğme yalnız işlemi yapabilene gösterilir; bayraklar kayıt uçlarının denetimiyle aynıdır.
      yetki: { kesifsizIzin: Boolean(kesifEngeli) && Boolean(await kesifsizIzinRolu(b.db, o.kullanici)) /* karar 114 */, dosyaSorumlusu: d.dosya_sorumlusu_ref === o.kullanici, sigortaAdresi: d.dosya_sorumlusu_ref === o.kullanici || d.yedek_sorumlu_ref === o.kullanici || ekip.some((e) => e.kullanici === o.kullanici && e.rol === 'Operasyon Müdürü') /* F3-K3 A */, eksper: d.dosya_sorumlusu_ref === o.kullanici || ekip.some((e) => e.kullanici === o.kullanici && ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü'].includes(e.rol)) /* F3: eksperi dosyanın Operasyon Müdürü de ekler */, musteriTuru: d.musteri_turu === 'Belirlenmedi' && await musteriTuruBelirler(d, o.kullanici) } };
  });

  // YG-047, YG-146, YG-1535: atama önerisi kapasiteye göre sıralanır; %100 kişi seçilemez.
  s.get('/dosya/:id/ekip-oneri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { rol } = i.query as { rol?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (!EKIP[rol ?? '']) return y.code(400).send({ hata: 'Rol geçersiz.' });
    return ekipAdaylari(rol!, Boolean((await b.db.query(`SELECT yurt_disi FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.yurt_disi));
  });
  // SDL-K17 (CEO 31.12.2026): ihbar ekranındaki Dosyayı Aç formunda dört rol için aynı kapasite önerisi (dosya henüz yok).
  s.get('/ihbar/:id/ekip-oneri', { preHandler: ihbarciVeyaKartSahibi(b, ACILIS_KARTI) }, async (i, y) => {
    const { rol } = i.query as { rol?: string }; const o = i.oturum!;
    if (!EKIP[rol ?? '']) return y.code(400).send({ hata: 'Rol geçersiz.' });
    const izinler = await kullaniciIzinleri(b.db, o.kullanici); // atama yetkisi olmayan kullanıcıda form ekip alanını göstermez
    if (!izinler.includes('dosya.ata.operasyon') && !izinler.includes('dosya.ata.teknik') && !(await ustMakamAtamaIzinleri(b.db, o.kullanici)).length) return y.code(403).send({ hata: 'Dosya ekibini atama yetkiniz bulunmamaktadır.' });
    return ekipAdaylari(rol!, false);
  });
  // SDL-K17, SDL-K10: Dosyayı Aç formunda isteğe bağlı keşif firması. Program ihbar metninden olası branşları önerir ve yatın bulunduğu yerin bölgesinde
  // (ya da ulusal kapsamda) bu branşlarda yetkin onaylı çözüm ortaklarını listeler. Ayrıntılı uygunluk denetimi iş emri çıkarken yapılır; takılırsa görev Teknik Müdüre düşer.
  s.get('/ihbar/:id/kesif-adaylari', { preHandler: ihbarciVeyaKartSahibi(b, ACILIS_KARTI) }, async (i) => kesifAdaylari((i.params as { id: string }).id));
  // KŞF-Z1 (CEO 02.01.2027): keşifsiz teklif izninde keşif firması yoksa izin ekranı aynı aday listesini (öneri başta) dosyadan alır; yalnız izin verebilen (karar 114) görür.
  s.get('/dosya/:id/kesif-adaylari', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; const d = await dosyaGetir(id, i.oturum!.kullanici);
    if (!d) return yok(y);
    if (!(await kesifsizIzinRolu(b.db, i.oturum!.kullanici))) return y.code(403).send({ hata: KESIFSIZ_IZIN_NOTU });
    return kesifAdaylari(d.talep_ref);
  });
  async function kesifAdaylari(id: string) {
    const t = (await b.db.query(`SELECT ihtiyac_tanimi, ozgun_bildirim, yat_mevcut_konumu FROM talep WHERE kimlik = $1`, [id])).rows[0] ?? {};
    const l = (await b.db.query(`SELECT deger kod, regexp_replace(coalesce(aciklama, deger), ' \(Grup [A-Z]\)$', '') ad FROM deger_listesi WHERE liste_kodu = 'LST_ANA_BRANS' ORDER BY sira, deger`)).rows as { kod: string; ad: string }[];
    const oneri = (await import('./brans_onerisi.js')).bransOner([t.ihtiyac_tanimi, t.ozgun_bildirim], l);
    const konum = String(t.yat_mevcut_konumu ?? '').toLocaleLowerCase('tr');
    const yk = (await b.db.query(`SELECT u.kimlik, u.ticari_unvan, y.kapsama, y.bolge, y.ana_brans FROM brans_yetkinligi y JOIN kurulus u ON u.kimlik = y.kurulus_ref WHERE y.durum = 'Aktif' AND 'Çözüm Ortağı' = ANY(u.kayit_rolleri) AND u.ag_statusu = 'Aktif' AND u.kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND ($1::text[] IS NULL OR y.ana_brans = ANY($1))`, [oneri.length ? oneri : null])).rows;
    const tek = new Map<string, { kimlik: string; ticari_unvan: string; branslar: string[]; bolge: boolean }>();
    for (const x of yk) {
      const bolge = x.kapsama === 'Bölge' && (!x.bolge || konum.includes(String(x.bolge).toLocaleLowerCase('tr')));
      if (!bolge && x.kapsama !== 'Ulusal') continue;
      const v = tek.get(x.kimlik) ?? { kimlik: x.kimlik, ticari_unvan: x.ticari_unvan, branslar: [] as string[], bolge: false };
      if (!v.branslar.includes(x.ana_brans)) v.branslar.push(x.ana_brans); v.bolge ||= bolge; tek.set(x.kimlik, v);
    }
    // K32 (U1-010): branşta ya da bölgede yetkin firma yoksa liste boş kalmaz; onaylı bütün çözüm ortakları "branş kaydı yok" notuyla gelir (uygunluk iş emri çıkarken denetlenir).
    if (!tek.size) for (const x of (await b.db.query(`SELECT u.kimlik, u.ticari_unvan FROM kurulus u WHERE 'Çözüm Ortağı' = ANY(u.kayit_rolleri) AND u.ag_statusu = 'Aktif' AND u.kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') ORDER BY (SELECT max(e.olusturma_zamani) FROM is_emri e WHERE e.kurulus_ref = u.kimlik AND e.is_emri_turu = 'KN') DESC NULLS LAST, u.ticari_unvan LIMIT 50`)).rows) tek.set(x.kimlik, { kimlik: x.kimlik, ticari_unvan: x.ticari_unvan, branslar: [], bolge: false }); // K32: en son keşif yapan firma başta (form ilk adayı önerir)
    const ad = (k: string) => l.find((x) => x.kod === k)?.ad ?? k;
    return { oneri: oneri.map(ad), firmalar: [...tek.values()].map((x, sira) => ({ ...x, sira, branslar: x.branslar.map(ad) })).sort((a, c) => Number(c.bolge) - Number(a.bolge) || c.branslar.length - a.branslar.length || a.sira - c.sira || a.ticari_unvan.localeCompare(c.ticari_unvan, 'tr')).map(({ sira: _s, ...x }) => x) };
  }
  /** YG-047, YG-146, YG-1535: rol sahipleri kapasite yüküne göre sıralı (dosya ve ihbar ekranındaki ekip formu ortak). */
  const ekipAdaylari = async (rol: string, yd: boolean) => {
    const t = EKIP[rol]!;
    const sahipler = await rolSahipleri(b.db, await rolId(b.db, t.rol));
    const satir = [];
    const sinir = await kapasiteSiniri(b.db, rol);
    for (const k of sahipler) {
      if (yd && !(await (await import('./ik.js')).yurtDisiUygunMu(b.db, k))) continue; // D-025
      const h = (await b.db.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0];
      const yuk = await kapasiteYuku(b.db, k, rol);
      satir.push({ kimlik: k, ad_soyad: h.ad_soyad as string, yuk, sinir: sinir ?? null, oran: sinir ? Math.round((yuk / sinir) * 100) : null });
    }
    return satir.sort((a, c) => (a.oran ?? 0) - (c.oran ?? 0) || a.ad_soyad.localeCompare(c.ad_soyad, 'tr'));
  };

  // YG-047: atama talimattır, kabul/ret adımı yoktur; önceki atama silinmez. Tekil rolde devir notu olmadan yeni sorumluya geçilmez.
  s.post('/dosya/:id/ekip', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kullanici?: string; rol?: string; devirNotu?: string; talimat?: string };
    const t = anahtarla(EKIP, g.rol);
    if (!t || !g.kullanici) return y.code(400).send({ hata: 'Kişi ve rol seçiniz.' });
    const izinler = await kullaniciIzinleri(b.db, o.kullanici);
    // DNT-20b (R01 §9): atama izninin sahibi rolün gerçek tek sahibi atanacak kişiyse atama hakkı üst makama çıkar (Operasyon Müdürü ve Teknik Müdür →
    // Teknik ve Operasyon Direktörü → Genel Müdür Yardımcısı → CEO; Hukuk, Risk ve Uyum Direktörü → Genel Müdür Yardımcısı).
    const ustMakamla = !izinler.includes(t.izin) && g.kullanici !== o.kullanici && (await ustMakamAtamaIzinleri(b.db, o.kullanici, g.kullanici)).includes(t.izin);
    if (!izinler.includes(t.izin) && !ustMakamla) return y.code(403).send({ hata: 'Bu atamayı yapma yetkiniz bulunmamaktadır.' });
    // SDL-K2 (CEO 31.12.2026): kendini atama kart açmaz ve üst makama çıkmaz; atama izni olan kişi kendini atar, üst makama bilgi gider (eski YG-054/DNT-20b kartı kalktı).
    const oz = g.kullanici === o.kullanici;
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await ekipAtamaUygula(c, id, { kullanici: g.kullanici, rol: g.rol!, devirNotu: g.devirNotu, talimat: g.talimat }, { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }, ustMakamla, { ozAtamaSerbest: oz });
      if ('hata' in r) { await c.query('ROLLBACK'); const { kod, ...gov } = r; return y.code(kod).send(gov); }
      const uyari = r.uyari;
      if (oz) await ozAtamaBilgisi(c, id, t.izin, o.kullanici, g.rol!);
      await aktifeGecir(c, id, o.kullanici);
      await c.query('COMMIT');
      return { tamam: true, uyari };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  /**
   * F3 (CEO 26.12.2026): dosya ekibi tek ekranda atanır (Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür, Teknik Uzman). Önerenin kendi yetkisiyle yaptığı atama
   * (atama izni veya DNT-20b üst makam sıfatı; kimse kendini atayamaz) doğrudandır. Yapamadığı atama varsa bütün öneri tek "Dosya Ekibi Onayı" kartıyla makama gider:
   * makam atamanın izin sahibi roldür (Operasyon Müdürü veya Teknik Müdür); rolün sahipleri öneren veya atanacak kişiyse makam üste çıkar (zinciriDuzelt, YG-828,
   * R01 §9). Onaylanınca dört atama birlikte kesinleşir; onay gerekmiyorsa hemen yazılır. Boy ve gövde bekleyen Normal/Planlı dosyada Teknik Uzman sonra atanır (YG-1530).
   * SDL-K17 (CEO 31.12.2026): tek formlu ekip ataması işlevi. Hem Dosya sayfasındaki "Dosya Ekibini Ata" formu (yedek yol) hem ihbar ekranındaki "Dosyayı Aç"
   * formu aynı açık işlemde çağırır; işlem kabulü ve geri alma çağırandadır. Hata dönerse çağıran işlemi geri alır.
   */
  type EkipTopluGirdi = { atamalar?: Record<string, string>; talimat?: string; kesifFirma?: string; yatDegeri?: { deger?: number; dayanak?: string } };
  type EkipTopluSonuc = { hata: string; kod: number; ek?: object } | { durum: 'Atandı' } | { durum: 'Onaya Gönderildi'; makam: string | null };
  const ekipTopluIsle = async (c: PoolClient, id: string, d0: { dosya_no: string; oncelik: string; yurt_disi: boolean | null }, g: EkipTopluGirdi, izinler: string[], yapan: Yapan): Promise<EkipTopluSonuc> => {
    const hata = (kod: number, h: string, ek: object = {}): EkipTopluSonuc => ({ hata: h, kod, ek });
    await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id]);
    const onceki = (await c.query(`SELECT kimlik, durum, kart_ref FROM dosya_ekip_onerisi WHERE dosya_ref = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [id])).rows as { kimlik: string; durum: string; kart_ref: string | null }[];
    if (onceki.some((x) => x.durum === 'Bekliyor')) return hata(409, 'Bu dosyanın ekip önerisi onay bekliyor; onay makamının kararından sonra yeniden deneyiniz.');
    const mevcut = new Set((await c.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.rol as string));
    const bg = await boyGovdeEksik(c, id);
    const satirlar: EkipSatiri[] = []; const eksik: string[] = [];
    for (const rol of EKIP_DORT) {
      const tu = rol === 'Teknik Uzman';
      if (mevcut.has(rol) || (tu && mevcut.has('Sorumlu Teknik Uzman (Koordinatör)'))) continue;
      const k = typeof g.atamalar?.[rol] === 'string' ? g.atamalar[rol]!.trim() : '';
      if (tu && bg) { if (k) return hata(409, 'Teknik Uzman ataması için önce boy ve gövde malzemesi bilgisini tamamlamanızı rica ederiz.', { islem: 'Yat Bilgisini Tamamla', hedef: 'y-b' }); continue; }
      if (!k) { eksik.push(rol); continue; }
      const izin = EKIP[rol]!.izin;
      const ustMakam = k !== yapan.kullanici && !izinler.includes(izin) && (await ustMakamAtamaIzinleri(c, yapan.kullanici, k)).includes(izin);
      satirlar.push({ rol, kullanici: k, dogrudan: izinler.includes(izin) || ustMakam, ustMakam }); // SDL-K2: izin sahibi kendini de doğrudan atar (onay kartı yok, üst makama bilgi)
    }
    if (eksik.length) return hata(400, `Eksik: ${eksik.join(', ')}.`);
    if (!satirlar.length) return hata(409, 'Dosya ekibi tamamdır.');
    // İkizlik: onay makamının bütün sahipleri öneren ya da bu öneriyle atanan kişilerse kademe kendiliğinden geçer (kart üst makama çıkmaz; üst makama bilgi).
    { const kisiler = [yapan.kullanici, ...satirlar.map((x) => x.kullanici)];
      for (const x of satirlar) if (!x.dogrudan && await ikizAtamaMi(c, EKIP[x.rol]!.izin, kisiler)) { x.dogrudan = true; x.ikiz = true; } }
    // SDL-K10 (CEO 31.12.2026): keşif firması açılışta isteğe bağlı seçilir; ekip tamamlanınca keşif iş emri bu firmaya kendiliğinden yayımlanır (kesif_talebi.ts kesifBaslat).
    if (g.kesifFirma) {
      if (!UUID.test(g.kesifFirma) || !(await c.query(`SELECT 1 FROM kurulus WHERE kimlik = $1 AND 'Çözüm Ortağı' = ANY(kayit_rolleri)`, [g.kesifFirma])).rowCount) return hata(400, 'Keşif firmasını listeden seçiniz.');
      if (d0.oncelik === 'Kritik' || d0.yurt_disi) return hata(409, 'Kritik ve yurt dışı dosyada keşif firması açılışta seçilmez.');
      await dosyaAlanYaz(c, id, { kesif_firma_ref: g.kesifFirma });
    }
    for (const x of satirlar) { // önce bütün satırlar denetlenir; biri kurala takılırsa öneri gönderilmez
      const r = await ekipAtamaUygula(c, id, { kullanici: x.kullanici, rol: x.rol }, yapan, false, { yalnizDenetim: true, ozAtamaSerbest: !x.dogrudan || x.kullanici === yapan.kullanici });
      if ('hata' in r) { const { kod, hata: h, ...ek } = r; return hata(kod, `${x.rol}: ${h}`, ek); }
    }
    // SDL H2 (CEO 31.12.2026): yat değeri aynı formda girildiyse ekip atanmadan önce kaydedilir; ekip tamamlanınca keşif iş emri yat değeri engeline takılmadan çıkar.
    // Girebilen: YDG-2 (dosyanın Operasyon Müdürü, vekili veya ikizi) ya da bu formla kendini doğrudan Operasyon Müdürü atayan kişi. Alan boşsa bugünkü yol: görev kartı.
    if (g.yatDegeri !== undefined) {
      const yd = await import('./yat_degeri.js');
      const deger = Number(g.yatDegeri?.deger); const dayanak = String(g.yatDegeri?.dayanak ?? '').trim();
      if (!dayanak) return hata(400, 'Yat değeri ve dayanak birlikte girilir.');
      { const h = yd.yatDegeriSinirHatasi(deger); if (h) return hata(400, h); } // U1-012 (K33)
      const kendiOm = satirlar.some((x) => x.rol === 'Operasyon Müdürü' && x.kullanici === yapan.kullanici && x.dogrudan);
      if (!kendiOm && !(await yd.yatDegeriniGirebilir(c, id, yapan.kullanici))) return hata(403, 'Yat değerini dosyanın Operasyon Müdürü girer.');
      await yd.yatDegeriKaydet(c, id, deger, dayanak, yapan);
    }
    for (const x of onceki) { // iade edilen öneri yenisiyle yerine geçer; iade kartı geri çekilmiş sayılır
      await c.query(`UPDATE dosya_ekip_onerisi SET durum = 'Yerine Geçti' WHERE kimlik = $1`, [x.kimlik]);
      if (x.kart_ref) await kartlariKapat(c, { kimlik: x.kart_ref, durum: ['İade Edildi', 'Bekliyor'] }, 'Geri Çekildi');
    }
    const bekleyen = satirlar.filter((x) => !x.dogrudan);
    const oneri = (await c.query(`INSERT INTO dosya_ekip_onerisi (dosya_ref, oneren_ref, satirlar, talimat, durum, karar_veren_ref, karar_zamani) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`,
      [id, yapan.kullanici, JSON.stringify(satirlar), g.talimat?.trim() || null, bekleyen.length ? 'Bekliyor' : 'Onaylandı', bekleyen.length ? null : yapan.kullanici, bekleyen.length ? null : new Date()])).rows[0].kimlik as string;
    await kartlariKapat(c, { tur: 'Dosya Ekibi Ataması', nesne: id, durum: ['Bekliyor'] }); // kartın işi (ekibi seçmek) yapıldı
    if (!bekleyen.length) {
      const h = await ekipOnerisiUygula(c, id, satirlar, yapan, null, g.talimat?.trim() || null);
      if (h) return hata(409, h);
      await aktifeGecir(c, id, yapan.kullanici);
      return { durum: 'Atandı' };
    }
    const adlar = new Map((await c.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kimlik = ANY($1)`, [satirlar.map((x) => x.kullanici)])).rows.map((r) => [r.kimlik as string, r.ad_soyad as string]));
    const zincir = [...new Set(await Promise.all(bekleyen.map((x) => rolId(c, IZIN_ROLU[EKIP[x.rol]!.izin]!))))];
    const kart = await kartAc(c, { tur: 'Dosya Ekibi Onayı', kategori: 'onay', baslik: `${d0.dosya_no} · Dosya Ekibi Onayı`, ozet: satirlar.map((x) => `${x.rol}: ${adlar.get(x.kullanici) ?? ''}`).join(' · ').slice(0, 300), oncelik: d0.oncelik === 'Kritik' ? 'Kritik' : 'Normal', hazirlayan: yapan.kullanici, zincir, ayrik: [...new Set(bekleyen.map((x) => x.kullanici))], nesneTuru: 'Dosya', nesneKimligi: id });
    await c.query(`UPDATE dosya_ekip_onerisi SET kart_ref = $2 WHERE kimlik = $1`, [oneri, kart]);
    const makam = (await c.query(`SELECT string_agg(r.rol_adi, ', ' ORDER BY u.n) m FROM is_karti k CROSS JOIN unnest(k.zincir) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol WHERE k.kimlik = $1`, [kart])).rows[0]?.m as string | null;
    await izYaz(c, { aktor: yapan.kullanici, oturum: yapan.oturum, eylem: 'Dosya Ekibi Önerisi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { satirlar, makam }, gerekce: 'Önerenin kendi yetkisiyle yapamadığı atama var (kimse kendini atayamaz; R01 §9); öneri tek onayla kesinleşir.', sonuc: 'Başarılı', adres: yapan.adres, iliski: yapan.iliski });
    return { durum: 'Onaya Gönderildi', makam };
  };

  s.post('/dosya/:id/ekip-toplu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { atamalar?: Record<string, string>; talimat?: string; kesifFirma?: string; yatDegeri?: { deger?: number; dayanak?: string } };
    const d0 = await dosyaGetir(id, o.kullanici); if (!d0) return yok(y);
    if (d0.statu !== 'Açılış Kontrolünde') return y.code(409).send({ hata: 'Tek ekranlı ekip ataması açılış kontrolündeki dosyada yapılır; sonraki değişiklikleri Ekip Ataması formundan yapınız.' });
    if (g.atamalar !== undefined && (typeof g.atamalar !== 'object' || g.atamalar === null || Array.isArray(g.atamalar))) return y.code(400).send({ hata: 'Girilen bilgi biçimi geçersizdir; kontrol etmenizi rica ederiz.' });
    const izinler = await kullaniciIzinleri(b.db, o.kullanici);
    if (!izinler.includes('dosya.ata.operasyon') && !izinler.includes('dosya.ata.teknik') && !(await ustMakamAtamaIzinleri(b.db, o.kullanici)).length) return y.code(403).send({ hata: 'Bu atamayı yapma yetkiniz bulunmamaktadır.' });
    const yapan: Yapan = { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id };
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await ekipTopluIsle(c, id, d0, g, izinler, yapan);
      if ('hata' in r) { await c.query('ROLLBACK'); return y.code(r.kod).send({ hata: r.hata, ...(r.ek ?? {}) }); }
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // DMO-7 (CEO 29.12.2026): yat bilgisi formunda Yat Tipi listeden (LST_TEKNE_TURU) seçilir.
  // HZM-1, THR-1 (CEO 30.12.2026): ekran seçimleri resmî değer listesinden okunur (yalnız bu listeler; LGM iç rolleri).
  // SEC-1 (CEO 30.12.2026): serbest metin yerine resmî liste: para birimi, birim, gecikme / durdurma / revizyon nedeni. Firma portalındaki seçimler (gecikme ve durdurma nedeni,
  // ölçü birimi) için bu üç liste dış kullanıcıya da açıktır; diğerleri yalnız LGM iç rollerine.
  const ACIK_LISTELER = new Set(['LST_ULKE', 'LST_IL', 'LST_HIZMET_TURU', 'LST_TAHRIK_TURU', 'LST_GOVDE_MALZEMESI', 'LST_BELGE_KAYNAK_KANALI', 'LST_PARA_BIRIMI', 'LST_BIRIM', 'LST_REVIZYON_NEDENI', 'LST_GECIKME_NEDENI', 'LST_DURDURMA_NEDENI', 'LST_OLCU_BIRIMI']);
  const DIS_ACIK_LISTELER = new Set(['LST_GECIKME_NEDENI', 'LST_DURDURMA_NEDENI', 'LST_OLCU_BIRIMI']);
  s.get('/deger-listesi/:kod', oturumlu, async (i, y) => { const { kod } = i.params as { kod: string }; if (!ACIK_LISTELER.has(kod) || (i.oturum!.grup !== 'LGM İç Rolü' && !DIS_ACIK_LISTELER.has(kod))) return yok(y); return (await b.db.query(`SELECT deger, aciklama FROM deger_listesi WHERE liste_kodu = $1 ORDER BY sira, deger`, [kod])).rows as { deger: string; aciklama: string | null }[]; });
  s.get('/yat-turleri', oturumlu, async (i, y) => i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_TEKNE_TURU' ORDER BY sira`)).rows.map((r) => r.deger as string));
  // YG-1530: eksik bilgi tamamlanınca teknik atama kartı açılır.
  s.post('/dosya/:id/yat-bilgisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { /** KUL-1 */ kullanim?: string; yatTipi?: string; bayrak?: string; boy?: number; govde?: string; tahrik?: string; kaynak?: string; teyit?: string; genislik?: number; derinlik?: number; surum?: number; markaModelId?: string; markaDiger?: string; modelDiger?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (await surumCakismasi(b.db, y, 'yat', d.yat_ref, g.surum)) return y; // YG-1382
    // DNT-22a (YG-023): Yat Bilgisini Kaydet ve Marka ve Modeli Kaydet kimliği tamamlayabilir; mükerrerlik kontrolü de yapılmışsa geçici yat kaydı kalkar.
    const bitir = async () => { await yatGeciciKaydiKaldir(b.db, d.yat_ref); return { tamam: true }; };
    // DMO-7 (CEO 29.12.2026): Yat Tipi (listeden) ve Bayrak (serbest metin; Türk bayrağı turkBayrakliMi ile tanınır) aynı formdan yazılır; bayrak girilince
    // "Eksik klas ve kullanım bilgisi" satırı GET /dosya/:id ile güncellenir.
    // KUL-1 (CEO 31.12.2026): kullanım amacı (Özel / Ticari) Yat bilgisi formundan; kayıt değerleri değişmez. Ticari kullanım vergi uygulamasını (vergi.ts) etkilediği için
    // değişiklik ayrı eylemle denetim izine yazılır.
    if (g.kullanim !== undefined) {
      const k = g.kullanim.trim();
      if (k && !['Özel', 'Ticari'].includes(k)) return y.code(400).send({ hata: 'Kullanımı listeden seçiniz.' });
      const eskiK = (await b.db.query(`SELECT kullanim_amaci FROM yat WHERE kimlik = $1`, [d.yat_ref])).rows[0]?.kullanim_amaci ?? null;
      if (k && k !== eskiK) {
        await yatKayitGuncelle(b.db, { kimlik: esit(d.yat_ref) }, { kullanim_amaci: k });
        await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Kullanım Amacı Değişti', nesneTuru: 'Yat', nesneKimligi: d.yat_ref, eski: { kullanim_amaci: eskiK }, yeni: { kullanim_amaci: k }, gerekce: 'Ticari kullanım vergi uygulamasını etkiler.', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      if (g.yatTipi === undefined && g.bayrak === undefined && g.boy === undefined && !g.govde && !g.tahrik && !g.teyit && g.genislik === undefined && g.derinlik === undefined && !g.markaModelId && g.markaDiger === undefined && g.modelDiger === undefined) return bitir();
    }
    if (g.yatTipi !== undefined || g.bayrak !== undefined) {
      const tip = g.yatTipi?.trim() || null; const bay = g.bayrak?.trim() || null;
      if (tip && !(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_TEKNE_TURU' AND deger = $1`, [tip])).rowCount) return y.code(400).send({ hata: 'Yat Tipini listeden seçiniz.' });
      if (bay && bay.length > 60) return y.code(400).send({ hata: 'Bayrak en çok 60 karakter olabilir.' });
      const eski = (await b.db.query(`SELECT tur, bayrak FROM yat WHERE kimlik = $1`, [d.yat_ref])).rows[0];
      const al: Record<string, unknown> = {}; if (g.yatTipi !== undefined && tip) al.tur = tip; if (g.bayrak !== undefined && bay) al.bayrak = bay;
      if (Object.keys(al).length) { await yatKayitGuncelle(b.db, { kimlik: esit(d.yat_ref) }, al); await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Bilgisi Güncellendi', nesneTuru: 'Yat', nesneKimligi: d.yat_ref, eski, yeni: al, sonuc: 'Başarılı', adres: i.ip, iliski: i.id }); }
      if (g.boy === undefined && !g.govde && !g.tahrik && !g.teyit && g.genislik === undefined && g.derinlik === undefined && !g.markaModelId && g.markaDiger === undefined && g.modelDiger === undefined) return bitir();
    }
    // YG-1707: kalıp genişliği ve derinliği GMO tarifeli kalemler için.
    if (g.genislik !== undefined || g.derinlik !== undefined) {
      if ((g.genislik !== undefined && !(g.genislik > 0)) || (g.derinlik !== undefined && !(g.derinlik > 0))) return y.code(400).send({ hata: 'Genişlik veya derinlik geçersiz.' });
      await yatKayitGuncelle(b.db, { kimlik: esit(d.yat_ref) }, { genislik_m: koru(g.genislik ?? null), derinlik_m: koru(g.derinlik ?? null) });
      if (g.boy === undefined && !g.govde && !g.tahrik && !g.teyit) return bitir();
    }
    // CEO 17.12.2026: portaldan gelen yatta marka boş kalıyordu ve Teklif kapısı markayı istiyordu; marka ve model dosya ekranından da girilir.
    // Listede olmayan marka-model "Diğer" ile yazılır ve hemen geçerlidir; SDL-M6: kart açılmaz, Operasyon Müdürünün haftalık Marka/Model Toplu Onayı listesine girer (YG-093, YG-1528).
    const yapan = { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id };
    if (g.markaModelId || g.markaDiger !== undefined || g.modelDiger !== undefined) {
      const h = await yatMarkaYaz(b.db, d.yat_ref, g, yapan, id); if (h) return y.code(400).send({ hata: h }); // MRK-3: onay kartı bu dosyanın Operasyon Müdürüne
      if (g.boy === undefined && !g.govde && !g.tahrik && !g.teyit) return bitir();
    }
    { const h = await yatTeknikYaz(b.db, d.yat_ref, g, yapan); if (h) return y.code(400).send({ hata: h }); }
    if (!(await boyGovdeEksik(b.db, id))) {
      await kartKapat(b.db, 'Eksik Bilgi', id);
      // F3 (CEO 26.12.2026): Teknik Uzman zaten atandıysa veya Dosya Ekibini Ata kartı ya da onay bekleyen ekip önerisi duruyorsa (tek ekranda atanır) ayrı teknik kart açılmaz.
      if (!(await teknikUzmanVar(b.db, id)) && !(await ekipToplamaBekliyor(b.db, id)) && !(await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Teknik Ekip Ataması' AND nesne_kimligi = $1`, [id])).rowCount) await kartAc(b.db, { tur: 'Teknik Ekip Ataması',baslik: `${d.dosya_no} · Teknik Uzman ve Teknik Müdür Ata`, ozet: d.kisa_teknik_tanim.slice(0, 200), sahipRol: await rolId(b.db, 'Teknik Müdür'), kategori: 'islem', nesneTuru: 'Dosya', nesneKimligi: id });
    }
    return bitir();
  });

  // MT-3 (CEO 14.12.2026): "Belirlenmedi" müşteri türünü dosyanın Dosya Sorumlusu (veya Operasyon Müdürü) üç türden birine çevirir; nitelik ve ödeme sorumlusu türe göre yazılır.
  s.post('/dosya/:id/musteri-turu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { tur } = (i.body ?? {}) as { tur?: string };
    const d = await dosyaGetir(id, o.kullanici); if (!d) return yok(y);
    if (d.musteri_turu !== 'Belirlenmedi') return y.code(409).send({ hata: 'Müşteri türü zaten belirlenmiştir.' });
    if (!['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi'].includes(tur ?? '')) return y.code(400).send({ hata: 'Müşteri türünü seçiniz.' });
    const yetkili = await musteriTuruBelirler(d, o.kullanici);
    if (!yetkili) return y.code(403).send({ hata: 'Müşteri türünü dosyanın Dosya Sorumlusu belirler.' });
    const sig = tur === 'Sigorta Şirketi';
    // DNT-100: koşullu güncelleme; eşzamanlı ikinci seçim ilkini ezmez.
    const g = await b.db.query(`UPDATE dosya SET musteri_turu = $2, dosya_niteligi = $3, odeme_sorumlusu = $4, guncelleme_zamani = now() WHERE kimlik = $1 AND musteri_turu = 'Belirlenmedi'`, [id, tur, sig ? 'Sigorta bağlantılı' : 'Doğrudan hizmet', sig ? ['Sigorta'] : ['Yat sahibi']]);
    if (!g.rowCount) return y.code(409).send({ hata: 'Müşteri türü zaten belirlenmiştir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Müşteri Türü Belirlendi', nesneTuru: 'Dosya', nesneKimligi: id, eski: { musteri_turu: 'Belirlenmedi', aciklama: d.musteri_turu_aciklama }, yeni: { musteri_turu: tur }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // OND-16 (29.12.2026): Dosya Sorumlusu dosyanın Kısa Teknik Tanımını ve Konumunu gerekçeyle düzenler (yat tersaneye çekildi, ihbardaki tanım yanlış); eski ve yeni değer denetim izine yazılır.
  s.post('/dosya/:id/ozet-bilgi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tanim?: string; konum?: string; gerekce?: string };
    const d = await dosyaGetir(id, o.kullanici); if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Dosya bilgisini dosyanın Dosya Sorumlusu düzenler.' });
    if (['Kapalı', 'İptal'].includes(d.statu)) return y.code(409).send({ hata: 'Kapalı dosyada bilgi düzenlenmez.' });
    const al: Record<string, unknown> = {};
    if (g.tanim !== undefined) { if (g.tanim.trim().length < 3) return y.code(400).send({ hata: 'Kısa Teknik Tanımı yazınız.' }); if (g.tanim.trim() !== d.kisa_teknik_tanim) al.kisa_teknik_tanim = g.tanim.trim().slice(0, 500); }
    if (g.konum !== undefined) { if (g.konum.trim().length < 2) return y.code(400).send({ hata: 'Konumu yazınız.' }); if (g.konum.trim() !== d.konum) al.konum = g.konum.trim().slice(0, 300); }
    if (!Object.keys(al).length) return y.code(400).send({ hata: 'Değişiklik yok.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Değişiklik gerekçesini yazınız.' });
    await dosyaAlanYaz(b.db, id, { ...al, guncelleme_zamani: SIMDI });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosya Bilgisi Düzenlendi', nesneTuru: 'Dosya', nesneKimligi: id, eski: Object.fromEntries(Object.keys(al).map((k) => [k, d[k]])), yeni: al, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // OND-17 A (CEO 29.12.2026): Müşteri Türü (ve bağlı Dosya Niteliği ile ödeme sorumlusu) Dosya Sorumlusunca gerekçeyle değiştirilir. Teklif onaya gitmeden önce hemen
  // uygulanır; teklif onaya gittikten sonra Operasyon Müdürü onayına gider (onay motoru, vekil sayılır). Dosyada fatura/proforma veya tahsilat kaydı varsa değişiklik yapılmaz.
  s.post('/dosya/:id/musteri-turu-degistir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; gerekce?: string };
    const d = await dosyaGetir(id, o.kullanici); if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Müşteri türünü dosyanın Dosya Sorumlusu değiştirir.' });
    if (d.musteri_turu === 'Belirlenmedi') return y.code(409).send({ hata: 'Müşteri türü henüz belirlenmedi; önce belirleyiniz.' });
    if (!MUSTERI_TURLERI.includes(g.tur ?? '') || g.tur === d.musteri_turu) return y.code(400).send({ hata: 'Yeni müşteri türünü seçiniz.' });
    if (!g.gerekce?.trim() || g.gerekce.trim().length < 5) return y.code(400).send({ hata: 'Değişiklik gerekçesini yazınız.' });
    const engel = await musteriTuruDegisikligiEngeli(b.db, id); if (engel) return y.code(409).send({ hata: engel });
    const onayda = Boolean((await b.db.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu IN ('İç Onayda', 'Onaylı', 'Gönderildi', 'Karar') LIMIT 1`, [id])).rowCount);
    if (!onayda) { await musteriTuruUygula(b.db, id, d.musteri_turu, g.tur!, g.gerekce.trim(), o.kullanici); return { durum: 'Değiştirildi' }; }
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Müşteri Türü Değişikliği' AND nesne_kimligi = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosya için onay bekleyen bir müşteri türü değişikliği vardır.' });
    await kartAc(b.db, { tur: 'Müşteri Türü Değişikliği', baslik: `${d.dosya_no} · Müşteri Türü: ${d.musteri_turu} → ${g.tur}`, ozet: `Yeni Müşteri Türü: ${g.tur} · Gerekçe: ${g.gerekce.trim().slice(0, 300)}`, hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Operasyon Müdürü')], nesneTuru: 'Dosya', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Müşteri Türü Değişikliği Talebi', nesneTuru: 'Dosya', nesneKimligi: id, eski: { musteri_turu: d.musteri_turu }, yeni: { musteri_turu: g.tur }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Onay Bekleniyor', makam: 'Operasyon Müdürü' };
  });
  // YG-061, YG-065, YG-067: aşama yalnız ileri ve kapı koşullarıyla değişir. Engel tek cümleyle gösterilir.
  // Karar 114 (CEO 01.01.2027, KŞF-1 istisnası): keşif yapılmadan teklif hazırlanması gerekiyorsa Operasyon Müdürü (vekili, ikizi) veya Teknik Müdür gerekçeyle
  // tek tıkla izin verir; ayrı onay kartı açılmaz. İzin dosyaya ve denetim izine yazılır; ardından dosya Keşif aşamasındaysa Teklif aşamasına geçirilir (diğer kapılar aynen).
  s.post('/dosya/:id/kesifsiz-teklif-izni', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { gerekce?: string; firma?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    const rol = await kesifsizIzinRolu(b.db, o.kullanici);
    if (!rol) return y.code(403).send({ hata: KESIFSIZ_IZIN_NOTU });
    const gerekce = (g.gerekce ?? '').trim();
    if (gerekce.length < 5) return y.code(400).send({ hata: 'Keşifsiz teklif izninin gerekçesini yazınız.' });
    if (d.statu !== 'Aktif') return y.code(409).send({ hata: 'İzin yalnız Aktif dosyada verilir.' });
    if (!(await kesifTamamEngeli(b.db, id))) return y.code(409).send({ hata: 'Bu dosyada teklif için keşif engeli bulunmuyor; izin gerekmez.' });
    // KŞF-Z1 (CEO 02.01.2027, karar 117): açık keşif iş emri (keşif firması) yoksa teklif isteğinin gideceği firma izin ekranında seçilir (tek alan); seçilmeden izin verilmez.
    const firmaGerekir = !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti', 'Reddedildi') LIMIT 1`, [id])).rowCount;
    if (firmaGerekir && (!g.firma || !UUID.test(g.firma))) return y.code(400).send({ hata: 'Dosyada keşif firması bulunmuyor; teklif isteğinin gideceği firmayı seçiniz.', eksik: ['Firma'] });
    const izin = { veren: o.kullanici, rol, zaman: new Date().toISOString(), gerekce: gerekce.slice(0, 1000) };
    const c = await b.db.connect();
    let asamaEngeli: string | null = null;
    try {
      await c.query('BEGIN');
      await dosyaAlanYaz(c, id, { kesifsiz_teklif_izni: JSON.stringify(izin) });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşifsiz Teklif İzni Verildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { rol }, gerekce: izin.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      let yeniIe: string | null = null;
      if (firmaGerekir) {
        // KŞF-Z1: keşif iş emri (mali limit 0) dosyanın Teknik Müdürü adına bütün iş emri denetimleriyle açılır ve seçilen firmaya gider (SDL-K10 ile aynı yol); firma keşif
        // yapmadan Teknik Rapor ve Fiyat Teklifini gönderir (U2-008). Teknik Müdür yoksa ya da denetim tutmazsa izin kaydedilmez, neden yazılır.
        const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0]?.kullanici_ref as string | undefined;
        if (!tm) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Dosyada Teknik Müdür atanmamış; teklif isteği firmaya gönderilemedi.' }); }
        const t = (await c.query(`SELECT d.konum, t.ihtiyac_tanimi FROM dosya d LEFT JOIN talep t ON t.kimlik = d.talep_ref WHERE d.kimlik = $1`, [id])).rows[0];
        const r = await (await import('./firma.js')).isEmriIcCagri(c, tm, id, { tur: 'KN', firma: g.firma, yer: String(t?.konum ?? '').trim() || 'Yatın bulunduğu yer', kapsam: ((await import('./belge_uret.js')).olayOzeti(t?.ihtiyac_tanimi) ?? '').trim() || 'Hasar keşfi', bedel: 0, secimGerekcesi: `Keşifsiz teklif izninde ${rol} seçti (KŞF-Z1)` });
        if (r.kod !== 200) { await c.query('ROLLBACK'); return y.code(r.kod === 403 ? 409 : r.kod).send({ hata: String(r.govde.hata ?? 'Teklif isteği firmaya gönderilemedi.') }); }
        yeniIe = String(r.govde.kimlik ?? '') || null;
        await dosyaAlanYaz(c, id, { kesif_firma_ref: g.firma });
        await (await import('./is_motoru.js')).kartlariKapat(c, { tur: 'Keşif Talebi Hazır', nesne: id, durum: ['Bekliyor'] });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşifsiz Teklif İsteği Firmaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { isEmri: r.govde.isEmriNo ?? null, firma: g.firma }, gerekce: 'KŞF-Z1: dosyada keşif firması yoktu; izin ekranında seçildi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      if (d.asama === 'Keşif') asamaEngeli = await asamaKendiliginden(c, id, 'Teklif', `Keşifsiz teklif izni (${rol}): ${izin.gerekce}`, o.kullanici);
      // U2-007, U2-008 (K37): keşif yapılmayacağından Keşfi Planla ve Keşif Planı Onayı işleri izin anında kapanır. Sıradaki iş firmanındır: keşif iş emri açıksa firmaya
      // keşif tarihi ve iş emri kabulü istenmeden yalnız Teknik Rapor ve Fiyat Teklifi gönderme adımı bildirilir (gönderim iş emrinin kabulü sayılır, teklif_kesif.ts).
      await (await import('./is_motoru.js')).kartlariKapat(c, { tur: 'Keşfi Planla', nesne: id, durum: ['Bekliyor'] });
      await (await import('./is_motoru.js')).kartlariKapat(c, { tur: 'Keşif Planı Onayı', nesne: id, durum: ['Bekliyor'] });
      for (const e of (await c.query(`SELECT e.kimlik, e.is_emri_no, e.statu FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'KN' AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif')
          AND NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.is_emri_ref = e.kimlik AND p.durum IN ('Kontrolde', 'Onaylandı'))`, [id])).rows) {
        if (e.kimlik === yeniIe) continue; // KŞF-Z1: yeni iş emrinin bildirimi yayımda keşifsiz metinle gitti (firma.ts yayimla)
        const fk = (await c.query(`SELECT kk.kullanici_ref FROM is_emri x JOIN kurulus_kullanici kk ON kk.kurulus_ref = x.kurulus_ref WHERE x.kimlik = $1`, [e.kimlik])).rows.map((r) => r.kullanici_ref as string);
        if (fk.length) await bildir(c, { olay: `is-emri:${e.kimlik}:kesifsiz`, kullanicilar: fk, baslik: `${e.is_emri_no} · Keşif Yapılmadan Teknik Rapor ve Fiyat Teklifi`, ozet: 'Bu dosyada keşif yapılmadan teklif hazırlanacaktır. Keşif tarihi girmeniz gerekmez; iş emrini açıp Teknik Rapor ve Fiyat Teklifinizi göndermenizi rica ederiz.', oncelik: 'Yüksek' });
      }
      await c.query('COMMIT');
    } catch (x) { await c.query('ROLLBACK'); throw x; } finally { c.release(); }
    return { tamam: true, izin, asamaEngeli };
  });

  s.post('/dosya/:id/asama', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { asama?: string; gerekce?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici && !(await kullaniciIzinleri(b.db, o.kullanici)).includes('dosya.statu')) return y.code(403).send({ hata: 'Aşamayı yalnız Dosya Sorumlusu değiştirir.' });
    if (d.statu !== 'Aktif') return y.code(409).send({ hata: 'Aşama yalnız Aktif dosyada değişir.' });
    const sonraki = ASAMALAR[ASAMALAR.indexOf(d.asama) + 1];
    if (!g.asama || g.asama !== sonraki) return y.code(400).send({ hata: `Sıradaki aşama ${sonraki ?? 'yok'}.` });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Açıklama zorunludur.' });
    for (const k of KAPILAR.get(g.asama) ?? []) {
      const h = await k(b.db, d); if (!h) continue;
      // K32 (U1-018): elle denemede kart açılmaz; engel ve eksiği tamamlatan düğme aynı ekranda gösterilir (YG-158 kartı yalnız kendiliğinden geçişte, asamaIlerlet).
      // YG-067, YG-1386: engel mesajında eksiği tamamlatan düğme; yat bilgisi eksikse yat formu, diğerlerinde yapılacaklar listesindeki görev.
      return y.code(409).send({ hata: h, ...(h.startsWith('Teklife geçmek için yat bilgisi eksik') ? { islem: 'Yat Bilgisini Tamamla', hedef: 'y-b' } : h.includes('Lehtar muvafakati') ? { islem: 'Muvafakati Gir', hedef: 'lm-b' } : h.includes('eksik belge:') ? { islem: 'Eksik Belgeleri İste', hedef: 'bt-s' } : { islem: 'Eksiği Tamamla', hedef: 'yapilacaklar' }) });
    }
    await kartlariKapat(b.db, { tur: 'Aşama Kapısı Eksiği', nesne: id, durumDisi: ['Tamamlandı', 'İptal'] }); // YG-158
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await statuYaz(c, d, { statu: 'Aktif', asama: g.asama }, g.gerekce.trim(), o.kullanici, 'Dosya Sorumlusu');
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosya Aşaması', nesneTuru: 'Dosya', nesneKimligi: id, eski: { asama: d.asama }, yeni: { asama: g.asama }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    return { tamam: true };
  });

  // YG-036: yükseltme serbest; Normal veya Planlı'ya düşürme gerekçeyle talep edilir, Operasyon Müdürü ve Teknik Müdür birlikte onaylar.
  s.post('/dosya/:id/oncelik', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { oncelik?: string; gerekce?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (!ONCELIK_SIRA.includes(g.oncelik ?? '') || g.oncelik === d.oncelik) return y.code(400).send({ hata: 'Önceliği listeden seçmenizi rica ederiz.' });
    if (['Teknik Kapalı', 'Kapalı'].includes(d.statu)) return y.code(409).send({ hata: 'Dosya kapandığından öncelik kilitlidir.' });
    const ekip = (await b.db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND bitis_zamani IS NULL`, [id, o.kullanici])).rows.map((r) => r.rol as string);
    const DS = ekip.includes('Dosya Sorumlusu'); const TU = ekip.includes('Teknik Uzman') || ekip.includes('Sorumlu Teknik Uzman (Koordinatör)');
    const yukselt = ONCELIK_SIRA.indexOf(g.oncelik!) > ONCELIK_SIRA.indexOf(d.oncelik);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      { const gn = (await c.query(`SELECT oncelik, statu FROM dosya WHERE kimlik = $1 FOR NO KEY UPDATE`, [id])).rows[0]; // DNT-44: okunan öncelik bu arada değiştiyse yazılmaz; eşzamanlı ikinci düşürme talebi benzersizlik hatası yerine açık iletiyle 409
        if (!gn || gn.oncelik !== d.oncelik || gn.statu !== d.statu) return dur(409, 'Dosyanın önceliği bu arada değişti; sayfayı yenileyiniz.'); }
      if (yukselt) {
        if (!DS) return dur(403, 'Önceliği Dosya Sorumlusu yükseltir.');
        await c.query(`UPDATE dosya SET oncelik = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [id, g.oncelik]);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Öncelik Yükseltildi', nesneTuru: 'Dosya', nesneKimligi: id, eski: { oncelik: d.oncelik }, yeni: { oncelik: g.oncelik }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
        return { durum: 'Yükseltildi' };
      }
      if (!DS && !TU) return dur(403, 'Düşürmeyi Dosya Sorumlusu veya Teknik Uzman talep eder.');
      if (!g.gerekce?.trim()) return dur(400, 'Düşürme gerekçesi zorunludur.');
      if (!['Normal', 'Planlı'].includes(g.oncelik!)) return dur(400, 'Kritik öncelik risk kontrol altına alınınca kendiliğinden Yüksek olur; düşürme Normal veya Planlı için talep edilir.');
      if ((await c.query(`SELECT 1 FROM oncelik_talebi WHERE dosya_ref = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return dur(409, 'Bekleyen düşürme talebi vardır.');
      const t = (await c.query(`INSERT INTO oncelik_talebi (dosya_ref, eski_oncelik, yeni_oncelik, gerekce, talep_eden_ref) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [id, d.oncelik, g.oncelik, g.gerekce.trim(), o.kullanici])).rows[0];
      if (!(await dusurmeKarti(c, { ...t, dosya_no: d.dosya_no }, 0))) return dur(409, 'Onaylayacak makam bulunamadı.');
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Öncelik Düşürme Talebi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { oncelik: g.oncelik }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Onaya Gönderildi' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1486: yurt dışı dosyada Dosya Sorumlusu ulaşım planı tarihini girer; randevu sayacı bu tarihten kurulur.
  s.post('/dosya/:id/ulasim-plani', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { zaman?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Bu kaydı Dosya Sorumlusu girer.' });
    if (!d.yurt_disi) return y.code(409).send({ hata: 'Ulaşım planı yurt dışı dosyada girilir.' });
    const z = g.zaman ? new Date(g.zaman) : null;
    if (!z || Number.isNaN(z.getTime())) return y.code(400).send({ hata: 'Ulaşım planı tarihini giriniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE dosya SET ulasim_plani_zamani = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [id, z]);
      await (await import('./sure.js')).sureKur(c, { tur: 'Randevu İletişimi', oncelik: d.oncelik, baslangic: z, dosya: id });
      await kartlariKapat(c, { tur: 'Ulaşım Planı', nesne: id, durumDisi: ['Tamamlandı'] });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ulaşım Planı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { ulasim_plani_zamani: z.toISOString() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    return { zaman: z.toISOString() };
  });

  // YG-1595: Kritik yalnız acil evrede geçerlidir; risk kontrol altına alınınca kendiliğinden Yüksek olur, keşif Yüksek sürelerle yürür.
  s.post('/dosya/:id/risk-kontrol', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Bu kaydı Dosya Sorumlusu girer.' });
    if (d.oncelik !== 'Kritik') return y.code(409).send({ hata: 'Dosya Kritik öncelikte değildir.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // DNT-42: çift istekte süre kayıtları ikinci kez açılmaz; yalnız hâlâ Kritik olan dosya Yüksek'e iner.
      if (!(await c.query(`UPDATE dosya SET oncelik = 'Yüksek', risk_kontrol_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND oncelik = 'Kritik'`, [id])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Dosya Kritik öncelikte değildir.' }); }
      await sureBitir(c, { tur: 'Sahaya Ulaşma', dosya: id });
      await sureBaslat(c, { tur: 'Randevu İletişimi', oncelik: 'Yüksek', baslangic: new Date(), dosya: id });
      // DNT-133: Kritik açılışta keşif talebi hazırlanmamıştı; risk kontrol altına alınınca (keşif iş emri yoksa) Teknik Müdüre keşif talebi görevi açılır (İSE-1).
      if (!d.yurt_disi && !(await c.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu <> 'İptal' LIMIT 1`, [id])).rowCount && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Keşif Talebi Hazır' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount)
        await (await import('./kesif_talebi.js')).kesifTalebiHazirla(c, id, d.dosya_no);
      const ekip = (await c.query(`SELECT DISTINCT kullanici_ref k FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [id])).rows.map((r) => r.k as string);
      await bildir(c, { olay: `risk-kontrol:${id}`, kullanicilar: ekip.filter((x) => x !== o.kullanici), baslik: `Risk Kontrol Altına Alındı: ${d.dosya_no}`, ozet: 'Öncelik Yüksek oldu.', eposta: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Risk Kontrol Altına Alındı', nesneTuru: 'Dosya', nesneKimligi: id, eski: { oncelik: 'Kritik' }, yeni: { oncelik: 'Yüksek' }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    return { oncelik: 'Yüksek' };
  });

  // YG-068, YG-1491: Beklemede statü değildir; neden, sorumlu, hedef tarih ve kanıt olmadan konamaz. Dosya statüsü korunur.
  // YG-569, YG-570: dış kanaldan alınan talimat/karar özgün metin, tarih ve göndereniyle kaydedilir; kayıt değiştirilemez, aktaranın notu ayrı alandadır.
  s.get('/dosya/:id/talimatlar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const kayitlar = (await b.db.query(`SELECT t.kimlik, t.kanal, t.kanal_diger, t.tur, t.gonderen, t.alinma_zamani, t.ozgun_metin, t.belge_ref, t.aktaran_notu, h.ad_soyad kaydeden, t.kayit_zamani, t.gec_aktarim, t.aktarim_siniri_saat, t.kaynak_yetkili, t.kaynak_sonucu, t.kaynak_notu, (SELECT x.taraf_rolu FROM dosya_tarafi x WHERE x.kimlik = t.kaynak_taraf_ref) kaynak_rolu FROM talimat_kaydi t JOIN kullanici_hesabi h ON h.kimlik = t.kaydeden_ref WHERE t.dosya_ref = $1 ORDER BY t.alinma_zamani DESC`, [id])).rows;
    // YG-158: kaynak seçimi için dosyanın aktif tarafları (sistem kimliği gösterilmez).
    // YK-1: kaynak doğrulama düğmeleri yalnız dosyanın Dosya Sorumlusuna ve Yedek Sorumlusuna gösterilir (kayıt ucuyla aynı denetim).
    if (i.query && (i.query as { taraflar?: string }).taraflar) return { kayitlar, kaynakDogrular: (await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND $2 IN (dosya_sorumlusu_ref, yedek_sorumlu_ref)`, [id, o.kullanici])).rowCount === 1, taraflar: (await b.db.query(`SELECT kimlik, taraf_rolu, kisi_adi_soyadi FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif ORDER BY taraf_rolu`, [id])).rows };
    return kayitlar;
  });
  // YG-158: yetkisiz kaynaktan gelen talimat/kararı Dosya Sorumlusu yetkili taraftan teyit alarak doğrular ya da dikkate almaz; gerekçe zorunlu.
  s.post('/talimat/:id/kaynak', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; not?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT t.dosya_ref, t.kaynak_yetkili, t.kaynak_sonucu, d.dosya_sorumlusu_ref, d.yedek_sorumlu_ref FROM talimat_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    if (![t.dosya_sorumlusu_ref, t.yedek_sorumlu_ref].includes(o.kullanici)) return y.code(403).send({ hata: 'Kaynağı Dosya Sorumlusu doğrular.' });
    if (t.kaynak_yetkili || t.kaynak_sonucu) return y.code(409).send({ hata: 'Bu kaydın kaynağı için işlem gerekmez.' });
    if (!['Doğrulandı', 'Dikkate Alınmadı'].includes(g.sonuc ?? '') || !g.not?.trim()) return y.code(400).send({ hata: 'Sonucu seçip yetkili taraftan alınan teyidi veya gerekçeyi yazınız.' });
    // DNT-42: eşzamanlı iki doğrulama birbirinin sonucunu ezmez.
    if (!(await b.db.query(`UPDATE talimat_kaydi SET kaynak_sonucu = $2, kaynak_notu = $3, kaynak_dogrulayan_ref = $4, kaynak_dogrulama_zamani = now() WHERE kimlik = $1 AND kaynak_sonucu IS NULL AND NOT kaynak_yetkili`, [id, g.sonuc, g.not.trim(), o.kullanici])).rowCount) return y.code(409).send({ hata: 'Bu kaydın kaynağı için işlem gerekmez.' });
    if (!(await b.db.query(`SELECT 1 FROM talimat_kaydi WHERE dosya_ref = $1::uuid AND tur IN ('Talimat', 'Karar') AND NOT kaynak_yetkili AND kaynak_sonucu IS NULL LIMIT 1`, [t.dosya_ref])).rowCount) await kartlariKapat(b.db, { tur: 'Yetkisiz Kaynak Talimatı', nesne: t.dosya_ref, durumDisi: ['Tamamlandı', 'İptal'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Talimat Kaynağı', nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref, yeni: { talimat: id, sonuc: g.sonuc }, gerekce: g.not.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/dosya/:id/talimat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kanal?: string; kanalDiger?: string; tur?: string; gonderen?: string; zaman?: string; metin?: string; belge?: string; not?: string; kaynakTaraf?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    if (!['E-posta', 'Telefon', 'SMS', 'WhatsApp', 'WhatsApp Grubu', 'Yüz Yüze', 'Diğer'].includes(g.kanal ?? '') || !['Talimat', 'Karar', 'Bilgi'].includes(g.tur ?? 'Talimat')) return y.code(400).send({ hata: 'Kanalı ve kayıt türünü seçiniz.' });
    const dg = digerDenetle(g.kanal, g.kanalDiger, 'Kanal'); if (dg.hata) return y.code(400).send({ hata: dg.hata }); // DGR-1
    if (!g.gonderen?.trim() || !g.zaman || !g.metin?.trim()) return y.code(400).send({ hata: 'Gönderen, alınma zamanı ve özgün ileti metni zorunludur.' });
    if (Number.isNaN(new Date(g.zaman).getTime()) || new Date(g.zaman).getTime() > Date.now() + 60_000) return y.code(400).send({ hata: 'Alınma zamanını bugün veya geçmiş bir tarih olarak girmenizi rica ederiz.' }); // DNT-42: geçersiz tarih sunucu hatası vermez
    if (g.belge && (!UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.belge, id])).rowCount)) return y.code(400).send({ hata: 'Ekran görüntüsü veya ileti belgesi bu dosyaya yüklenmiş olmalıdır.' });
    // YG-158: kaynak Yat Sahibi ya da geçerli yetki kaydı olan taraf değilse kayıt yetkisiz kaynak sayılır.
    if (g.kaynakTaraf && (!UUID.test(g.kaynakTaraf) || !(await b.db.query(`SELECT 1 FROM dosya_tarafi WHERE kimlik = $1 AND dosya_ref = $2 AND aktif`, [g.kaynakTaraf, id])).rowCount)) return y.code(400).send({ hata: 'Gönderen taraf bu dosyada kayıtlı değildir.' });
    const yetkili = Boolean(g.kaynakTaraf && (await b.db.query(`SELECT 1 FROM dosya_tarafi x WHERE x.kimlik = $1 AND x.taraf_rolu = 'Yat Sahibi' UNION SELECT 1 FROM yetki_kaydi k WHERE k.dosya_tarafi_ref = $1 AND k.yetki_durumu = 'Geçerli' AND (k.gecerlilik_bitisi IS NULL OR k.gecerlilik_bitisi >= current_date) LIMIT 1`, [g.kaynakTaraf])).rowCount);
    // YG-568, V-1119: aktarım sınırı Kritik ve Yüksekte ilk yanıt süresi, Normal ve Planlıda 24 saattir; aşılırsa kayıt geç aktarım olarak işaretlenir.
    const onc = (await b.db.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.oncelik as string;
    const sinir = onc === 'Kritik' || onc === 'Yüksek' ? (await import('./sure.js')).SURE_SAAT['İlk Yanıt']![onc]! : 24;
    const gec = (Date.now() - new Date(g.zaman).getTime()) / 3_600_000 > sinir;
    const r = (await b.db.query(`INSERT INTO talimat_kaydi (dosya_ref, kanal, tur, gonderen, alinma_zamani, ozgun_metin, belge_ref, aktaran_notu, kaydeden_ref, kaynak_taraf_ref, kaynak_yetkili, aktarim_siniri_saat, gec_aktarim, kanal_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING kimlik`, [id, g.kanal, g.tur ?? 'Talimat', g.gonderen.trim(), g.zaman, g.metin.trim(), g.belge || null, g.not?.trim() || null, o.kullanici, g.kaynakTaraf || null, yetkili || (g.tur ?? 'Talimat') === 'Bilgi', sinir, gec, dg.deger])).rows[0];
    if (!yetkili && (g.tur ?? 'Talimat') !== 'Bilgi') {
      const ds = (await b.db.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
      if (ds?.dosya_sorumlusu_ref) await kartAc(b.db, { tur: 'Yetkisiz Kaynak Talimatı', kategori: 'gorev', baslik: `${ds.dosya_no} · Yetkisiz Kaynaktan ${g.tur ?? 'Talimat'}: Kaynağı Doğrulayınız`, ozet: `${g.gonderen.trim()} · ${g.kanal}`, oncelik: 'Yüksek', sahipKullanici: ds.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Talimat Kaydı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { kanal: g.kanal, tur: g.tur ?? 'Talimat', gonderen: g.gonderen, kaynakYetkili: yetkili }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    if (gec) { // YG-568: geç aktarım dosyanın Operasyon Müdürüne bildirilir
      const d2 = (await b.db.query(`SELECT d.dosya_no, array_agg(a.kullanici_ref) FILTER (WHERE a.rol = 'Operasyon Müdürü') oy FROM dosya d LEFT JOIN dosya_ekibi_atamasi a ON a.dosya_ref = d.kimlik AND a.bitis_zamani IS NULL WHERE d.kimlik = $1 GROUP BY d.dosya_no`, [id])).rows[0];
      if (d2?.oy?.length) await bildir(b.db, { olay: `gec-aktarim:${r.kimlik}`, kullanicilar: d2.oy, baslik: `${d2.dosya_no} · Bilgi Geç Aktarıldı`, ozet: `${g.kanal} · ${g.gonderen.trim()} · aktarım sınırı ${String(sinir).replace('.', ',')} saat`, oncelik: 'Yüksek' });
    }
    return { kimlik: r.kimlik, kaynakYetkili: yetkili, gecAktarim: gec, aktarimSiniriSaat: sinir };
  });
  s.post('/dosya/:id/beklemede', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { neden?: string; sorumlu?: string; hedefTarih?: string; kanitBelge?: string; mesaj?: string; tedarikciKaynakli?: boolean; isEmri?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (['Kapalı'].includes(d.statu)) return y.code(409).send({ hata: 'Beklemede işareti açık dosyalarda kullanılır.' });
    const n = (await b.db.query(`SELECT aciklama FROM deger_listesi WHERE liste_kodu = 'LST_BEKLEME_NEDENI' AND deger = $1`, [g.neden ?? ''])).rows[0];
    if (!n) return y.code(400).send({ hata: 'Bekleme nedenini listeden seçiniz.' });
    if (!g.sorumlu || !(await dosyaErisimi(b.db, g.sorumlu, id))) return y.code(400).send({ hata: 'Sorumluyu dosya ekibinden seçiniz.' });
    const bugun = istanbulBugun();
    if (!takvimTarihi(g.hedefTarih) || g.hedefTarih <= bugun) return y.code(400).send({ hata: 'Hedef tarih bugünden sonra olmalıdır.' }); // DNT-42: biçim denetimi
    if (!g.kanitBelge || !UUID.test(g.kanitBelge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.kanitBelge, id])).rowCount) return y.code(400).send({ hata: 'İşaret için önce kanıt belgesini dosyaya yüklemenizi rica ederiz.' });
    if (g.mesaj && /firma|çözüm ortağı/i.test(g.mesaj)) return y.code(400).send({ hata: 'Durum mesajında firma bilgisine yer vermemenizi rica ederiz.' });
    // YG-068 (PKT-1): işaret iş emrine (paket) de konabilir; dosya statüsü ve dosya sayaçları değişmez, yat tarafına ileti gitmez.
    if (g.isEmri && !(await (await import('./is_emri_bag.js')).isEmriGecerli(b.db, id, g.isEmri))) return y.code(400).send({ hata: 'İş emri bu dosyada bulunamadı veya geçerli değildir.' });
    const durur = beklemedeSayacDurur({ neden: g.neden!, nedenAciklamasi: n.aciklama, isEmri: Boolean(g.isEmri), tedarikciKaynakli: g.tedarikciKaynakli }); // YG-1366: kural katmanından
    if ((await b.db.query(`SELECT 1 FROM beklemede_isareti WHERE dosya_ref = $1 AND neden = $2 AND kaldirilma_zamani IS NULL AND kayit_referansi IS NOT DISTINCT FROM $3`, [id, g.neden, g.isEmri || null])).rowCount) return y.code(409).send({ hata: 'Bu nedenle açık işaret vardır.' });
    // YG-046: süreyi durduran işaret yalnız Dosya Sorumlusu, dosyanın Operasyon Müdürü veya Operasyon Müdürünce konur.
    if (durur && !(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2 UNION ALL SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL UNION ALL SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $2 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü' LIMIT 1`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Süreyi durduran Beklemede işaretini Dosya Sorumlusu, Operasyon Müdürü koyar.' });
    const r = (await b.db.query(`INSERT INTO beklemede_isareti (dosya_ref, neden, sorumlu_ref, hedef_tarih, durum_mesaji, kanit_belge_ref, sayac_durur, olusturan_ref, kayit_turu, kayit_referansi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [id, g.neden, g.sorumlu, g.hedefTarih, g.mesaj?.trim() || null, g.kanitBelge, durur, o.kullanici, g.isEmri ? 'İş Emri' : 'Dosya', g.isEmri || null])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Beklemede İşareti', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { neden: g.neden, hedef: g.hedefTarih }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    // BLD-06: Müşteri kararı ve bilgi dışında yat tarafı bilgilendirilir. Vefat işaretinde otomatik ileti durur (YG-1477).
    if (!d.vefat_isareti && !g.isEmri) {
      const t = (await b.db.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
      if (t) await yatTarafinaYaz(b.db, { olay: `bld06:${r.kimlik}`, kod: 'BLD-06', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Beklemede`, telefon: t.telefon, eposta: t.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, neden: g.neden!.toLocaleLowerCase('tr'), reason: g.neden!, 'bağlantı': b.webAdresi, link: b.webAdresi } });
    }
    return { kimlik: r.kimlik, sayacDurur: durur };
  });

  const beklemedeGetir = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const r = (await b.db.query(`SELECT k.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.statu, d.asama FROM beklemede_isareti k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    return r && await dosyaErisimi(b.db, k, r.dosya_ref) ? r : undefined;
  };

  s.post('/beklemede/:id/kaldir', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await beklemedeGetir((i.params as { id: string }).id, o.kullanici);
    if (!r) return yok(y);
    // EKSD1-K1 (CEO 22.12.2026): işareti yalnız dosyanın Dosya Sorumlusu veya Operasyon Müdürü kaldırır (ekrandaki düğme koşuluyla aynı).
    if (!(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2 UNION ALL SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $2 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü' LIMIT 1`, [r.dosya_ref, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Beklemede işaretini dosyanın Dosya Sorumlusu veya Operasyon Müdürü kaldırır.' });
    if (r.kaldirilma_zamani) return y.code(409).send({ hata: 'İşaret kaldırılmıştır.' });
    if (!(await b.db.query(`UPDATE beklemede_isareti SET kaldirilma_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND kaldirilma_zamani IS NULL`, [r.kimlik])).rowCount) return y.code(409).send({ hata: 'İşaret kaldırılmıştır.' }); // DNT-42
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Beklemede Kaldırıldı', nesneTuru: 'Dosya', nesneKimligi: r.dosya_ref, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-070: her seferinde 15 gün; ilk üç uzatma Operasyon Müdürü, sonrası üst makam.
  s.post('/beklemede/:id/uzat', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await beklemedeGetir((i.params as { id: string }).id, o.kullanici); const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!r) return yok(y);
    if (r.kaldirilma_zamani) return y.code(409).send({ hata: 'İşaret kaldırılmıştır.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Uzatma gerekçesi zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Beklemede Uzatma' AND nesne_kimligi = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [r.kimlik])).rowCount) return y.code(409).send({ hata: 'Bekleyen uzatma talebi vardır.' });
    const makam = await rolId(b.db, r.uzatma_sayisi < 3 ? 'Operasyon Müdürü' : 'Teknik ve Operasyon Direktörü');
    await kartAc(b.db, { tur: 'Beklemede Uzatma', baslik: `${r.dosya_no} · Beklemede 15 Gün Uzatma (${r.uzatma_sayisi + 1}. Uzatma)`, ozet: gerekce.trim(), hazirlayan: o.kullanici, zincir: [makam], nesneTuru: 'Beklemede', nesneKimligi: r.kimlik });
    return { durum: 'Onaya Gönderildi' };
  });

  // YG-069: 45. gün kararı. Kontrollü Askıda dosyayı askıya alır; Kapanış ilgili kapanış adımını açar, otomatik kapanmaz.
  s.post('/beklemede/:id/karar', { preHandler: izinGerekli(b, 'dosya.ata.operasyon') }, async (i, y) => {
    const o = i.oturum!; const r = await beklemedeGetir((i.params as { id: string }).id, o.kullanici); const { karar, kosul } = (i.body ?? {}) as { karar?: string; kosul?: string };
    if (!r) return yok(y);
    if (!['Devam', 'Kontrollü Askıda', 'Kapanış'].includes(karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (karar === 'Kontrollü Askıda' && !kosul?.trim()) return y.code(400).send({ hata: 'Çalışmalara hangi koşulda yeniden başlanacağını yazınız.' }); // TZ-9 BLD-10
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // DNT-42: karar yalnız açık ve henüz kararı verilmemiş işarete bir kez verilir.
      if (!(await c.query(`UPDATE beklemede_isareti SET gun45_karari = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND kaldirilma_zamani IS NULL AND gun45_karari IS NULL`, [r.kimlik, karar])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu işaret için karar verilmiş veya işaret kaldırılmıştır.' }); }
      await kartKapat(c, 'Beklemede 45. Gün Kararı', r.kimlik);
      if (karar === 'Kontrollü Askıda' && r.statu === 'Aktif') await statuYaz(c, { kimlik: r.dosya_ref, statu: r.statu, asama: r.asama }, { statu: 'Kontrollü Askıda', asama: r.asama }, '45. gün kararı', o.kullanici, 'Operasyon Müdürü');
      if (karar === 'Kontrollü Askıda' && r.statu === 'Aktif') { // TZ-9: BLD-10 yat sahibine (vefat askısında otomatik ileti durur)
        const d = (await c.query(`SELECT dosya_no, yazisma_dili, vefat_isareti FROM dosya WHERE kimlik = $1`, [r.dosya_ref])).rows[0];
        const ts = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [r.dosya_ref])).rows[0];
        if (ts && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld10:${r.kimlik}`, kod: 'BLD-10', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Askı`, telefon: ts.telefon, eposta: ts.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, neden: String(r.neden).toLocaleLowerCase('tr'), reason: String(r.neden), koşul: kosul!.trim(), condition: kosul!.trim(), 'bağlantı': b.webAdresi, link: b.webAdresi } });
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Beklemede 45. Gün Kararı', nesneTuru: 'Dosya', nesneKimligi: r.dosya_ref, yeni: { karar, kosul }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    return { tamam: true };
  });

  // YG-059: sahipsiz açılamaz, hedef tarih zorunlu; kapanış kanıt ve bağımsız yeniden kontrolle.
  s.post('/dosya/:id/konu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { baslik?: string; aciklama?: string; sahip?: string; hedefTarih?: string; kabulOlcutu?: string; gerekliBelge?: string; oncelik?: string };
    const d = await dosyaGetir(id, o.kullanici);
    if (!d) return yok(y);
    if (!g.baslik?.trim()) return y.code(400).send({ hata: 'Konu başlığı zorunludur.' });
    if (!g.kabulOlcutu?.trim()) return y.code(400).send({ hata: 'Kabul ölçütü zorunludur; görevin ne zaman tamamlanmış sayılacağını yazınız.' }); // YG-057
    if (!g.sahip || !(await dosyaErisimi(b.db, g.sahip, id))) return y.code(400).send({ hata: 'Açık konu için sahibi dosya ekibinden seçmenizi rica ederiz.' });
    if (!g.hedefTarih) return y.code(400).send({ hata: 'Hedef tarih zorunludur.' });
    if (!takvimTarihi(g.hedefTarih)) return y.code(400).send({ hata: 'Hedef tarihi geçerli giriniz.' }); // DNT-43
    // YG-031: belge ve eğitim işleri konu türüdür ve Planlı sınıfındadır.
    const konuTuru = (i.body as { konuTuru?: string }).konuTuru ?? 'İş';
    if (!['İş', 'Belge', 'Eğitim'].includes(konuTuru)) return y.code(400).send({ hata: 'Konu türü İş, Belge veya Eğitim olmalıdır.' });
    if (konuTuru !== 'İş') g.oncelik = 'Planlı';
    // YG-1361: dosya önceliğinden yüksek öncelik gerekçe ister; aynı kişi bir dosyada en çok 3 açık konuyu dosyanın üstünde işaretleyebilir.
    const SIRA: Record<string, number> = { Kritik: 3, Yüksek: 2, Normal: 1, Planlı: 0 };
    const ust = g.oncelik && SIRA[g.oncelik] !== undefined && SIRA[g.oncelik]! > (SIRA[d.oncelik] ?? 1);
    if (ust && !(i.body as { oncelikGerekcesi?: string }).oncelikGerekcesi?.trim()) return y.code(400).send({ hata: 'Dosya önceliğinden yüksek öncelik için gerekçe yazınız.' });
    if (ust && konuTuru === 'İş' && (await b.db.query(`SELECT count(*)::int n FROM acik_konu WHERE dosya_ref = $1 AND olusturan_ref = $2 AND statu NOT IN ('Kapalı', 'Geçersiz') AND CASE oncelik WHEN 'Kritik' THEN 3 WHEN 'Yüksek' THEN 2 WHEN 'Normal' THEN 1 ELSE 0 END > $3`, [id, o.kullanici, SIRA[d.oncelik] ?? 1])).rows[0].n >= 3) return y.code(409).send({ hata: 'Bu dosyada dosya önceliğinin üstünde işaretlediğiniz 3 açık konu bulunmaktadır; yeni konuyu dosya önceliğiyle açınız.' });
    if (ust) g.aciklama = [g.aciklama?.trim(), `Öncelik gerekçesi: ${(i.body as { oncelikGerekcesi: string }).oncelikGerekcesi.trim()}`].filter(Boolean).join(' · ');
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');

      // YG-057: görev açıldığı dosya aşamasına bağlanır; öncelik verilmezse dosyanın önceliğidir.
      const r = (await c.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, aciklama, sahip_ref, hedef_tarih, olusturan_ref, asama, oncelik, kabul_olcutu, gerekli_belge) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik, konu_no`, [await altNumara(c, d.dosya_no, 'AK'), id, g.baslik.trim(), g.aciklama?.trim() || null, g.sahip, g.hedefTarih, o.kullanici, d.asama ?? null, ['Kritik', 'Yüksek', 'Normal', 'Planlı'].includes(g.oncelik ?? '') ? g.oncelik : d.oncelik, g.kabulOlcutu.trim(), g.gerekliBelge?.trim() || null])).rows[0];
      await c.query(`UPDATE acik_konu SET konu_turu = $2 WHERE kimlik = $1`, [r.kimlik, konuTuru]); // YG-031
      await bildir(c, { olay: `konu:${r.kimlik}`, kullanicilar: [g.sahip].filter((x) => x !== o.kullanici), baslik: `Açık Konu: ${g.baslik.trim()}`, ozet: d.dosya_no, eposta: true });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-059: hedef tarih yalnız Dosya Sorumlusunca gerekçeyle değiştirilir; eski ve yeni tarih iz kaydına yazılır, konu sahibine bildirilir.
  s.post('/konu/:id/hedef', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tarih?: string; gerekce?: string; surum?: number };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.*, d.dosya_sorumlusu_ref FROM acik_konu k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Hedef tarihi dosyanın Dosya Sorumlusu değiştirir.' });
    if (await surumCakismasi(b.db, y, 'acik_konu', id, g.surum)) return y; // YG-1382
    if (['Kapalı', 'Geçersiz'].includes(k.statu)) return y.code(409).send({ hata: 'Konu kapandığından hedef tarihi kilitlidir; gerekirse konuyu yeniden açmanızı rica ederiz.' });
    if (!takvimTarihi(g.tarih) || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Yeni hedef tarih ve gerekçe zorunludur.' });
    const eski = (await b.db.query(`SELECT $1::date::text t`, [k.hedef_tarih])).rows[0].t as string;
    // DNT-43: bu arada kapanan konunun hedefi değişmez.
    if (!(await b.db.query(`UPDATE acik_konu SET hedef_tarih = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND statu NOT IN ('Kapalı', 'Geçersiz')`, [id, g.tarih])).rowCount) return y.code(409).send({ hata: 'Konu bu arada kapandı; sayfayı yenileyiniz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Açık Konu Hedef Tarihi Değişti', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, eski: { hedef: eski }, yeni: { hedef: g.tarih }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    if (k.sahip_ref !== o.kullanici) await bildir(b.db, { olay: `konu-hedef:${id}:${g.tarih}`, kullanicilar: [k.sahip_ref], baslik: `Hedef Tarih Değişti: ${k.baslik}`, ozet: `${eski.split('-').reverse().join('.')} → ${g.tarih.split('-').reverse().join('.')} · ${g.gerekce.trim()}` });
    return { tamam: true };
  });
  s.post('/konu/:id/durum', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { statu?: string; kanit?: string; gerekce?: string; surum?: number };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT * FROM acik_konu WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (await surumCakismasi(b.db, y, 'acik_konu', id, g.surum)) return y; // YG-1382
    const gecer: Record<string, string[]> = { 'Açık': ['İşlemde', 'Geçersiz'], 'İşlemde': ['Doğrulamada', 'Geçersiz'], 'Doğrulamada': ['Kapalı', 'İşlemde'], 'Kapalı': ['İşlemde'] };
    // YG-153: kapanmış konu ayrı geçişle ve gerekçeyle yeniden açılır; kapanış bilgisi silinmez, iz kaydında kalır.
    if (k.statu === 'Kapalı' && g.statu === 'İşlemde') {
      if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Yeniden açma gerekçesi zorunludur.' });
      if (!(await b.db.query(`UPDATE acik_konu SET statu = 'İşlemde', kapanis_zamani = NULL, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Kapalı'`, [id])).rowCount) return y.code(409).send({ hata: 'Konunun durumu bu arada değişti; sayfayı yenileyiniz.' }); // DNT-43
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Açık Konu Yeniden Açıldı', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, eski: { statu: 'Kapalı', kanit: k.kapanis_kaniti, dogrulayan: k.dogrulayan_ref }, yeni: { statu: 'İşlemde' }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      if (k.sahip_ref !== o.kullanici) await bildir(b.db, { olay: `konu-yeniden:${id}:${Date.now()}`, kullanicilar: [k.sahip_ref], baslik: `Açık Konu Yeniden Açıldı: ${k.baslik}`, ozet: g.gerekce.trim() });
      return { tamam: true };
    }
    if (!gecer[k.statu]?.includes(g.statu ?? '')) return y.code(409).send({ hata: 'Bu geçiş mevcut durumda uygun değildir.' });
    if (g.statu === 'Doğrulamada' && !g.kanit?.trim()) return y.code(400).send({ hata: 'Kapanış kanıtı zorunludur.' });
    if (g.statu === 'Kapalı' && k.sahip_ref === o.kullanici) return y.code(403).send({ hata: 'Kapanış bağımsız yeniden kontrolle yapılır; konunun başka bir kişi tarafından kapatılmasını rica ederiz.' });
    if (!(await b.db.query(`UPDATE acik_konu SET statu = $2, kapanis_kaniti = coalesce($3, kapanis_kaniti), dogrulayan_ref = CASE WHEN $2 = 'Kapalı' THEN $4 ELSE dogrulayan_ref END, kapanis_zamani = CASE WHEN $2 = 'Kapalı' THEN now() END, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = $5`, [id, g.statu, g.kanit?.trim() || null, o.kullanici, k.statu])).rowCount) return y.code(409).send({ hata: 'Konunun durumu bu arada değişti; sayfayı yenileyiniz.' }); // DNT-43: okunan durumdan geçiş
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Açık Konu Durumu', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, eski: { statu: k.statu }, yeni: { statu: g.statu }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-1440: teknik personel (Teknik Uzman, Sorumlu Teknik Uzman, Teknik Müdür) dosya ve yat belgelerini inceler, Uygun / Eksik işaretler; yüklemez.
  const TEKNIK = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür'];
  s.get('/dosya/:id/belge-inceleme', oturumlu, async (i, y) => {
    const d = await dosyaGetir((i.params as { id: string }).id, i.oturum!.kullanici); if (!d) return yok(y);
    const teknik = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[])`, [i.oturum!.kullanici, TEKNIK])).rowCount);
    const belgeler = (await b.db.query(`SELECT b.kimlik, b.ad, b.belge_turu, b.bag_turu, b.inceleme_sonucu, b.inceleme_notu, b.inceleme_zamani, b.gecerlilik_bitis::text gecerlilik_bitis FROM belge b WHERE (b.bag_turu = 'Dosya' AND b.bag_kimligi = $1::text) OR (b.bag_turu = 'Yat' AND b.bag_kimligi = $2::text) ORDER BY b.olusturma_zamani DESC LIMIT 100`, [d.kimlik, d.yat_ref])).rows;
    return { teknik, belgeler };
  });
  s.post('/dosya/:id/belge/:belge/inceleme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, belge } = i.params as { id: string; belge: string }; const g = (i.body ?? {}) as { sonuc?: string; not?: string; gecerlilikBitis?: string };
    if (g.gecerlilikBitis && !takvimTarihi(g.gecerlilikBitis)) return y.code(400).send({ hata: 'Geçerlilik bitiş tarihini geçerli giriniz.' });
    const d = await dosyaGetir(id, o.kullanici); if (!d || !UUID.test(belge)) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[])`, [o.kullanici, TEKNIK])).rowCount) return y.code(403).send({ hata: 'Belge incelemesini teknik personel yapar.' });
    if (!['Uygun', 'Eksik'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Uygun veya Eksik seçiniz.' });
    if (g.sonuc === 'Eksik' && !g.not?.trim()) return y.code(400).send({ hata: 'Eksik olan hususu yazınız.' });
    const r = await belgeIncelemeYaz(b.db, { belge, dosya: d.kimlik, yat: d.yat_ref, sonuc: g.sonuc!, not: g.not?.trim() || null, inceleyen: o.kullanici, gecerlilikBitis: g.gecerlilikBitis || null });
    if (!r.rowCount) return yok(y);
    if (g.sonuc === 'Eksik' && d.dosya_sorumlusu_ref) await bildir(b.db, { olay: `belge-eksik:${belge}:${Date.now()}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Belge Eksik: ${r.rows[0].ad}`, ozet: g.not!.trim() });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge İncelemesi', nesneTuru: 'Belge', nesneKimligi: belge, yeni: { sonuc: g.sonuc }, gerekce: g.not?.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-024: eski numara aramada bulunur ve ana dosyaya yönlendirir. YG-1112 benzeri: yalnız erişilebilir dosya döner.
  s.get('/ara', oturumlu, async (i, y) => {
    const o = i.oturum!; const q = String((i.query as { q?: string }).q ?? '').trim();
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    if (q.length < 2) return { dosyalar: [] };
    const { rows } = await b.db.query(
      `SELECT d.kimlik, d.dosya_no, d.statu, d.oncelik, y.yat_adi, a.kimlik AS ana_kimlik, a.dosya_no AS ana_no, s.sigorta_hasar_dosya_no FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya a ON a.kimlik = d.birlestirilen_ana_dosya_ref LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik
        WHERE tr_norm(d.dosya_no) LIKE '%' || tr_norm($1) || '%' OR tr_norm(y.yat_adi) LIKE '%' || tr_norm($1) || '%' OR tr_norm(s.sigorta_hasar_dosya_no) LIKE '%' || tr_norm($1) || '%' OR EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = d.kimlik AND tr_norm(t.kisi_adi_soyadi) LIKE '%' || tr_norm($1) || '%') ORDER BY d.acilis_tarihi DESC LIMIT 300`, [q]); // YG-1162: süzgeç sınırdan önce // PRM-1: erişim süzgecinden sonra arama_oneri_azami kadarı gösterilir; YG-1374: kişi adıyla da bulunur
    const az = Number((await b.db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'arama_oneri_azami'`)).rows[0]?.deger ?? 10); // PRM-1
    const izinli = [];
    for (const r of rows) { if (izinli.length >= az) break; if (await dosyaErisimi(b.db, o.kullanici, r.ana_kimlik ?? r.kimlik)) izinli.push(r); } // TST-1 yük testi: gösterilecek sayıya ulaşınca erişim sorgusu durur
    // YG-1374: firma sonuçları yalnız firma sicili yetkisi olana.
    const { kullaniciIzinleri } = await import('./yetki.js');
    const firmalar = (await kullaniciIzinleri(b.db, o.kullanici)).includes('firma.kayit') ? (await b.db.query(`SELECT kimlik, sicil_no, ticari_unvan, array_to_string(kayit_rolleri, ' + ') kayit_rolu, ag_statusu FROM kurulus WHERE tr_norm(ticari_unvan) LIKE '%' || tr_norm($1) || '%' OR sicil_no ILIKE $1 || '%' ORDER BY ticari_unvan LIMIT 20`, [q])).rows : [];
    // KRT-2 (CEO 24.12.2026): aranan metin bir dosya numarasıyla birebir eşleşiyor, dosya var ama erişim yoksa yalnız "kayıtlı, yetkiniz yok" bilgisi döner; dosya bilgisi verilmez.
    const tamNo = /^LGM-\d{4}-\d{2}-\d{4}$/i.test(q) && !izinli.some((r) => r.dosya_no === q.toUpperCase()) && Boolean((await b.db.query(`SELECT 1 FROM dosya WHERE dosya_no = $1`, [q.toUpperCase()])).rowCount);
    return { dosyalar: izinli.slice(0, az), firmalar: firmalar.slice(0, az), ...(tamNo ? { yetkisizKayit: true } : {}) };
  });

}

/**
 * YG-312: atama sona erdiğinde kişinin bu dosyada başka atanması yoksa açtığı paylaşım bağlantıları kapanır;
 * dosya belgelerini indirmişse kopyaların silinmesi için kendisine kapanış kontrolü görevi açılır.
 */
export async function atamaKapanisKontrolu(c: Pool | PoolClient, dosya: string, kullanici: string): Promise<{ baglanti: number; indirme: number }> {
  if ((await c.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND bitis_zamani IS NULL`, [dosya, kullanici])).rowCount) return { baglanti: 0, indirme: 0 };
  const baglanti = await dosyaPaylasimlariniIptalEt(c, dosya, { olusturan: kullanici, gecerli: true });
  const indirme = Number((await c.query(`SELECT count(DISTINCT d.nesne_kimligi) n FROM denetim_izi d JOIN belge e ON e.kimlik::text = d.nesne_kimligi WHERE d.aktor_ref = $1 AND d.eylem = 'Belge İndirildi' AND e.bag_turu = 'Dosya' AND e.bag_kimligi = $2::text`, [kullanici, dosya])).rows[0].n);
  if (indirme > 0) {
    const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.dosya_no;
    await kartAc(c, { tur: 'Atama Kapanış Kontrolü', kategori: 'gorev', baslik: `${no} · Atama Kapanış Kontrolü`, ozet: `Bu dosyadan indirdiğiniz ${indirme} belgenin kopyalarını cihazlarınızdan ve paylaşılan klasörlerden silip görevi tamamlamanız rica olunur.`, sahipKullanici: kullanici, nesneTuru: 'Dosya', nesneKimligi: dosya });
  }
  return { baglanti, indirme };
}

/**
 * YG-1603: Kapsam Hazırlık Toplantısından teklifin gönderimine kadar her adımın son zamanı ve durumu (sayaç ekranda kalan süreyi gösterir).
 * Adımlar: Kapsam Hazırlık Toplantısı (TPL-06), firma teknik raporu ve fiyat teklifi süresi, keşiften teklife süresi, LGM fiyat teklifi iç onayı, gönderim.
 */
export async function teklifAdimSayaci(db: Pool | PoolClient, dosya: string): Promise<{ adim: string; son: string | null; tamamlandi: string | null }[]> {
  const z = (x: unknown) => (x ? new Date(x as string).toISOString() : null);
  const l: { adim: string; son: string | null; tamamlandi: string | null }[] = [];
  const tpl = (await db.query(`SELECT baslangic, durum, kapanis_zamani FROM toplanti WHERE dosya_ref = $1 AND tpl_kod = 'TPL-06' ORDER BY baslangic DESC LIMIT 1`, [dosya]).catch(() => ({ rows: [] as Record<string, unknown>[] }))).rows[0];
  if (tpl) l.push({ adim: 'Kapsam Hazırlık Toplantısı', son: z(tpl.baslangic), tamamlandi: tpl.durum === 'Tamamlandı' || tpl.kapanis_zamani ? z(tpl.kapanis_zamani ?? tpl.baslangic) : null });
  for (const k of (await db.query(`SELECT tur, son_zaman, kapanma_zamani, durum FROM is_karti WHERE nesne_kimligi IN (SELECT kimlik::text FROM is_emri WHERE dosya_ref = $1 UNION SELECT $1::text UNION SELECT kimlik::text FROM fiyat_teklifi WHERE dosya_ref = $1)
      AND tur IN ('Firma Teknik Raporu', 'Firma Fiyat Teklifi', 'Firma Rapor Süresi', 'Fiyat Teklifi') ORDER BY olusturma_zamani`, [dosya])).rows)
    l.push({ adim: k.tur === 'Fiyat Teklifi' ? 'Fiyat Teklifi İç Onayı' : k.tur, son: z(k.son_zaman), tamamlandi: k.durum !== 'Bekliyor' ? z(k.kapanma_zamani) : null });
  const s = (await db.query(`SELECT bitis, tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur IN ('Keşiften Teklife', 'Teklif') ORDER BY bitis DESC LIMIT 1`, [dosya])).rows[0];
  const g = (await db.query(`SELECT min(gonderim_zamani) g FROM fiyat_teklifi WHERE dosya_ref = $1 AND gonderim_zamani IS NOT NULL`, [dosya])).rows[0]?.g;
  if (s || g) l.push({ adim: 'Teklifin Gönderimi', son: z(s?.bitis), tamamlandi: z(g ?? s?.tamamlanma) });
  return l;
}

/** İZL-3 kurulum eşitlemesi: dosyanın bugünkü aşaması kartın hedef aşamasına ulaşmış veya geçmişse açık "Aşama Kapısı Eksiği" kartı Tamamlandı olur (ikinci çalıştırmada 0). */
export async function izl3Esitle(c: Db): Promise<number> {
  let n = 0;
  for (const d of (await c.query(`SELECT DISTINCT d.kimlik, d.asama FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Aşama Kapısı Eksiği' AND k.kapanma_zamani IS NULL`)).rows) n += await asamaKapisiKartlariniKapat(c, d.kimlik, d.asama);
  return n;
}
