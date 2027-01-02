import { ekonomikIzle, ekonomikKilitEngeli, yatDegeriEngeli } from './yat_degeri.js';
import { ekTeklifSuresiUygula } from './sure_uzatim.js';
import { gonderimIsleyici, sigortayaHazirla } from './sigorta_gonderim.js';
import { ek2Engeli, KURUMSAL_EPOSTA } from './sigorta_ek2.js';
import { raporEngeli } from './rapor.js';
import { belgeUret } from './belge_uret.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi, kapiKaydet, statuYaz } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { E_IMZA_HUKMU } from './sozlesme_takip.js';
import { KAPANIS, kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { doldur, metinGetir, tutar } from './metin.js';
import { kutuAyikla, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { muvafakatKilidi } from './portal.js';
import { altNumara, sureBitir } from './sure.js';
import { UUID, istanbulBugun, istanbulYil } from './yat.js';
import { BILGI_HATA, bilgiBelgesiMi } from './belge_kural.js';
import { sigortaBildirimEngeli, yurtDisiMi } from './onay_ek.js';
import { bildir, birKez } from './bildirim.js';
import { onayTalebiGuncelle, esit, firmaFiyatKalemiKayitGuncelle } from './onay_arayuz.js';
import { acikKonuEkleTeklif } from './dosya_arayuz.js';
import { onBilgilendirmeCaymaKaydiEkleTeklif } from './kalan_arayuz.js';
import { sozlesmeKaydiEkleTeklif } from './sozlesme_arayuz.js';
import { R2, trSayi } from './para.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
export const NITELIK = ['Onarım', 'Yenileme (Değişim)', 'Bakım', 'Keşif ve Test', 'Geçici / Acil Önlem', 'Yat Sahibi Talebi'];
export { KALEM_TURU, kalemTuruEsle, kalemTuruTuret, type KalemTuru } from './kalem_turu.js'; // KTR-1
import { KALEM_TURU, cetvelSiniflandir, kalemTuruTuret, ozelNitelikler, type KalemTuru, type OzelNitelik } from './kalem_turu.js';
export const BEDEL = ['Malzeme', 'İşçilik', 'Nakliye', 'Masraf', 'Kurtarma', 'Çekme / Refakat', 'Dalgıçlık', 'Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri'];
const TICARI = 'Muhasebe ve Finans Uzmanı';
/** YG-165: parasal silsile; ara kademeler sırayla geçer, son makam tutara göre belirlenir. */
const ARA = ['Ticari İşler Direktörü']; // R01: Muhasebe ve Finans kademeleri tek uzmanda birleşti; ara kontrol Ticari İşler Direktöründe

/** İş günü ekler; hafta sonu ve resmî tatil sayılmaz. */
export async function isGunuSonu(db: Db, d: Date, gun: number): Promise<Date> {
  // YG-1472: Pazartesi–Cumartesi iş günü; Pazar ve resmî tatil sayılmaz; arife yarım gün sayılır.
  const r = (await db.query(`SELECT to_char(tarih, 'YYYY-MM-DD') t, yarim_gun FROM resmi_tatil`)).rows;
  const tatil = new Set(r.filter((x) => !x.yarim_gun).map((x) => x.t as string)); const arife = new Set(r.filter((x) => x.yarim_gun).map((x) => x.t as string));
  const x = new Date(d.getTime()); let k = 0;
  while (k < gun) { x.setUTCDate(x.getUTCDate() + 1); const y = new Date(x.getTime() + 180 * 60_000); const g = y.getUTCDay(); const t = y.toISOString().slice(0, 10); if (g !== 0 && !tatil.has(t)) k += arife.has(t) ? 0.5 : 1; }
  return x;
}

export const parametre = async (db: Db, kod: string) => Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [kod])).rows[0].deger);
export const yururlukSurumu = async (db: Db) => (await db.query(`SELECT surum FROM kartela_surumu ORDER BY durum = 'Yürürlükte' DESC, surum DESC LIMIT 1`)).rows[0]?.surum as string | undefined;

/** YG-173, YG-230: son onay makamı KDV hariç EUR tutara göre; aynı dosyadaki taahhütler toplamıyla (parçalama engeli). */
/** YG-164, YAP-2: limit makamdaki kişinin onay yetkisi kaydından (yoksa rol parametresinden) okunur. */
export async function sonMakam(db: Db, tutarEur: number): Promise<string> {
  const { makamLimiti } = await import('./onay_yetkisi.js');
  if (tutarEur <= (await makamLimiti(db, 'Ticari İşler Direktörü'))!) return 'Ticari İşler Direktörü';
  if (tutarEur <= (await makamLimiti(db, 'Genel Müdür Yardımcısı'))!) return 'Genel Müdür Yardımcısı';
  return 'CEO';
}

/** YG-165, YG-168, YG-176: sahibi olmayan kademe atlanır; son makam boşsa bir üst makam verir (YG-176: ara kademe olmayan dönemde CEO). */
export async function parasalZincir(db: Db, ara: string[], son: string, gorus: string[] = []): Promise<string[]> {
  const sira = ['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];
  const dolu = async (r: string) => (await rolSahipleri(db, await rolId(db, r))).length > 0;
  const z: string[] = [];
  for (const r of [...ara, ...gorus]) if (r !== son && await dolu(r)) z.push(await rolId(db, r));
  // YG-176 (KS-8): Ara Kademesiz Dönem açıkken GMY makamına düşen (5.000 EUR üstü) onay doğrudan CEO'ya gider.
  const kademesiz = Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'ara_kademesiz_donem'`)).rows[0]?.deger ?? 0) === 1;
  if (son === 'Genel Müdür Yardımcısı' && kademesiz) son = 'CEO';
  let i = sira.indexOf(son); let makam = son;
  while (i >= 0 && i < sira.length - 1 && !(await dolu(makam))) makam = sira[++i]!;
  // YG-165: son makama kadar aradaki üst kademeler sırayla geçer: ticari zincirde Ticari İşler Direktörü, her zincirde GMY (Ara Kademesiz Dönemde geçmez).
  if (!kademesiz && i > 0) {
    const ticari = ara.some((r) => r.startsWith('Muhasebe ve Finans'));
    for (const r of sira.slice(0, i)) { if (r === 'Ticari İşler Direktörü' && !ticari) continue; const id = await rolId(db, r); if (await dolu(r) && !z.includes(id)) z.push(id); }
  }
  z.push(await rolId(db, makam));
  return z;
}

/** YG-173: dosyadaki etkin (reddedilmemiş) tekliflerin KDV hariç toplamı. Ek teklif ve kısmi teklif de eklenir. */
export async function dosyaTaahhudu(db: Db, dosya: string, haric?: string): Promise<number> {
  return Number((await db.query(`SELECT coalesce(sum(onay_limit_tutari_eur), 0) t FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu IN ('İç Onayda', 'Onaylı', 'Gönderildi', 'Karar') AND coalesce(karar, '') NOT IN ('Ret', 'Süresi Doldu', 'Geri Çekildi') AND kimlik IS DISTINCT FROM $2`, [dosya, haric ?? null])).rows[0].t);
}

export interface KalemHesap { birimSatis: number; tutar: number; bantDisi: boolean; bant: { alt: number; ust: number } | null; /** FKL4-K2: satış bandın altındaydı, alt bant değerine taşındı */ altBandaTasindi: boolean }

/** YG-185, YG-187, YG-232, YG-1709: satış fiyatı firma fiyatından kural ile yazılır, elle değişmez, yuvarlanmaz (2 hane). Bant yalnız kartelalı kalemde. */
/** YG-1707, GMO Y12-02 Madde 3: 50 m altı yatta tutar (L² x B x D)/2 + sabit ile orantılıdır; K, t ve kur kartela tutarının içindedir. Oran, onaylı kartela tutarını referans yatta aynen verir. */
export const GMO_KALEMLERI = ['STABILITE-01.05.01-01', 'YENILEME-01.03.01-01', 'ATIK-01.04.01-02'];
export const gmoCarpan = (l: number, gn: number, d: number, sabit = 10000) => (l * l * gn * d) / 2 + sabit;
export async function gmoMaliyet(db: Db, dosya: string, kartela: number): Promise<number> {
  const y = (await db.query(`SELECT y.tam_boy_m, y.genislik_m, y.derinlik_m FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!y?.tam_boy_m || !y.genislik_m || !y.derinlik_m) throw Object.assign(new Error('GMO tarifeli kalem için yatın tam boy, kalıp genişliği ve kalıp derinliği bekleniyor.'), { statusCode: 409 });
  if (Number(y.tam_boy_m) >= await parametre(db, 'gmo_azami_boy')) throw Object.assign(new Error('50 m ve üzeri yatta GMO tarifeli kalem hesaplanmaz; fiyat elle değerlendirilir.'), { statusCode: 409 });
  const s = await parametre(db, 'gmo_sabit');
  return R2((kartela * gmoCarpan(Number(y.tam_boy_m), Number(y.genislik_m), Number(y.derinlik_m), s)) / gmoCarpan(await parametre(db, 'gmo_ref_boy'), await parametre(db, 'gmo_ref_genislik'), await parametre(db, 'gmo_ref_derinlik'), s));
}

/**
 * YG-185, YG-187, YG-233. FKL4-K2 (CEO 28.12.2026): kartelalı kalemde satış = firma birim fiyatı × katsayı; bu değer satış bandının ALTINDAYSA alt bant değerine taşınır
 * (tutar = alt bant × miktar). Bant dışı yalnız üst sınır aşımıdır (Ticari İşler Direktörü onayı). Kartela dışı kalemde bant yoktur, firma × katsayı aynen kalır.
 * Firma fiyatı (maliyet) değişmez; firmaya ödeme firma fiyatıyla yapılır.
 */
export function kalemHesapla(firmaBirim: number, miktar: number, katsayi: number, bantOrani: number, kartelaMaliyet: number | null): KalemHesap {
  const ham = R2(firmaBirim * katsayi);
  const bant = kartelaMaliyet === null ? null : { alt: R2(kartelaMaliyet * katsayi * (1 - bantOrani)), ust: R2(kartelaMaliyet * katsayi * (1 + bantOrani)) };
  const altBandaTasindi = bant !== null && ham < bant.alt;
  const birimSatis = altBandaTasindi ? bant!.alt : ham;
  return { birimSatis, tutar: R2(birimSatis * miktar), bantDisi: bant !== null && birimSatis > bant.ust, bant, altBandaTasindi };
}

/**
 * YG-234, FKL-K4 (CEO 28.12.2026): firma teklifindeki birim maliyet, kartelalı kalemde kartela maliyet bandının (fiyat aralığı) ÜST SINIRINI aşıyorsa işaretlenir;
 * alt sınırın altındaki fiyat işaretlenmez. Kartelasız (Diğer) kalem dışarıda kalır. İşaret teklifi durdurmaz. aralik_disi sütununun anlamı "üst sınırı aşan"dır.
 */
export async function firmaAralikIsaretle(c: Db, teklif: string): Promise<number> {
  const [bant, sur] = [await parametre(c, 'bant_orani'), await yururlukSurumu(c)];
  let n = 0;
  for (const k of (await c.query(`SELECT x.kimlik, x.birim_fiyat_eur, s.kartela_kodu, t.dosya_ref, m.maliyet_eur FROM firma_fiyat_kalemi x JOIN firma_fiyat_teklifi t ON t.kimlik = x.teklif_ref JOIN kapsam_satiri s ON s.kimlik = x.satir_ref LEFT JOIN kartela_kalemi m ON m.kod = s.kartela_kodu AND m.surum = $2 WHERE x.teklif_ref = $1`, [teklif, sur])).rows) {
    let disi = false;
    if (k.maliyet_eur !== null) {
      const mal = GMO_KALEMLERI.includes(k.kartela_kodu) ? await gmoMaliyet(c, k.dosya_ref, Number(k.maliyet_eur)) : Number(k.maliyet_eur);
      disi = Number(k.birim_fiyat_eur) > R2(mal * (1 + bant));
    }
    if (disi) n++;
    await firmaFiyatKalemiKayitGuncelle(c, { kimlik: esit(k.kimlik) }, { aralik_disi: disi });
  }
  return n;
}

/** YG-174: onaylanan indirim talebi teklife uygulanır (taslak ve kilitsiz tekliflerde); ret veya iadede talep düşer. */
kapanisKaydet('İndirim Talebi', async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return;
  const t = (await c.query(`SELECT kimlik, statu, indirim_talep_orani, indirim_talep_gerekcesi, kesif_mahsubu_eur, kdv_orani FROM fiyat_teklifi WHERE kimlik = $1::uuid`, [k.nesne_kimligi])).rows[0];
  if (!t?.indirim_talep_orani) return;
  if (karar === 'Onayla' && t.statu === 'Taslak') {
    const kalem = (await c.query(`SELECT tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows;
    const top = toplamlar(kalem, Number(t.indirim_talep_orani), Number(t.kesif_mahsubu_eur ?? 0), Number(t.kdv_orani));
    await c.query(`UPDATE fiyat_teklifi SET indirim_orani = $2, indirim_gerekcesi = $3, indirim_tutari_eur = $4, kdv_tutari_eur = $5, genel_toplam_eur = $6, onay_limit_tutari_eur = $7, guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik, t.indirim_talep_orani, t.indirim_talep_gerekcesi, top.ind, top.kdv, top.genel, top.matrah]);
    await teklifKdvUygula(c, t.kimlik);
    void yapan;
  }
  await c.query(`UPDATE fiyat_teklifi SET indirim_talep_orani = NULL, indirim_talep_gerekcesi = NULL, indirim_talep_eden_ref = NULL WHERE kimlik = $1`, [t.kimlik]);
});

/** YG-190: ara toplam, opsiyon, indirim, KDV ve genel toplam sistemce; KDV indirimli matrahtan. */
/** YG-189: düzeltilen firma fiyatı taslak teklife sistemce yansır; gönderilmiş teklifte yeni sürüm görevi açılır, eski değer kayıtta kalır. */
export async function firmaFiyatYansit(c: Db, firmaKalem: string): Promise<number> {
  const fiyat = Number((await c.query(`SELECT birim_fiyat_eur FROM firma_fiyat_kalemi WHERE kimlik = $1`, [firmaKalem])).rows[0].birim_fiyat_eur);
  const [kat0, bant] = [await parametre(c, 'fiyat_katsayisi'), await parametre(c, 'bant_orani')];
  await firmaAralikIsaretle(c, (await c.query(`SELECT teklif_ref FROM firma_fiyat_kalemi WHERE kimlik = $1`, [firmaKalem])).rows[0].teklif_ref);
  let n = 0;
  for (const f of (await c.query(`SELECT DISTINCT f.kimlik, f.statu, f.teklif_no, f.hazirlayan_ref, f.indirim_orani, f.kesif_mahsubu_eur, f.kdv_orani, f.dosya_ref FROM fiyat_teklifi f JOIN fiyat_teklifi_kalemi k ON k.teklif_ref = f.kimlik WHERE k.firma_kalem_ref = $1 AND f.statu <> 'Yerine Geçti'`, [firmaKalem])).rows) {
    if (f.statu !== 'Taslak') { await kartAc(c, { tur: 'Teklif Revizyonu', kategori: 'islem', baslik: `${f.teklif_no} · Yeni Teklif Sürümü Bekleniyor`, ozet: 'Firma fiyatı düzeltildi; müşteriye gönderilmiş teklifte düzeltme yeni sürümle yapılır.', oncelik: 'Yüksek', sahipKullanici: f.hazirlayan_ref, nesneTuru: 'Teklif', nesneKimligi: f.kimlik }); n++; continue; }
    const kat = kat0 * await (await import('./bolge_katsayisi.js')).bolgeKatsayisi(c, f.dosya_ref); // YG-856
    for (const k of (await c.query(`SELECT x.kimlik, x.miktar, x.kartela_kodu, m.maliyet_eur FROM fiyat_teklifi_kalemi x LEFT JOIN kartela_kalemi m ON m.kod = x.kartela_kodu AND m.surum = x.kartela_surumu WHERE x.teklif_ref = $1 AND x.firma_kalem_ref = $2`, [f.kimlik, firmaKalem])).rows) {
      // FKL4-K2: GMO tarifeli kalemde bant, teklif oluşturmadaki gibi yatın boyutlarından hesaplanan maliyetle kurulur.
      const mal = k.maliyet_eur === null ? null : GMO_KALEMLERI.includes(k.kartela_kodu) ? await gmoMaliyet(c, f.dosya_ref, Number(k.maliyet_eur)) : Number(k.maliyet_eur);
      const h = kalemHesapla(fiyat, Number(k.miktar), kat, bant, mal);
      await c.query(`UPDATE fiyat_teklifi_kalemi SET birim_maliyet_eur = $2, birim_satis_fiyati_eur = $3, tutar_eur = $4, bant_disi = $5, bant_alt_eur = $6, bant_ust_eur = $7, alt_banda_tasindi = $8 WHERE kimlik = $1`, [k.kimlik, fiyat, h.birimSatis, h.tutar, h.bantDisi, h.bant?.alt ?? null, h.bant?.ust ?? null, h.altBandaTasindi]); // YG-233
    }
    const top = toplamlar((await c.query(`SELECT tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [f.kimlik])).rows, f.indirim_orani === null ? null : Number(f.indirim_orani), Number(f.kesif_mahsubu_eur ?? 0), Number(f.kdv_orani));
    await c.query(`UPDATE fiyat_teklifi SET ara_toplam_eur = $2, kdv_tutari_eur = $3, genel_toplam_eur = $4, onay_limit_tutari_eur = $5 WHERE kimlik = $1`, [f.kimlik, top.ara, top.kdv, top.genel, top.matrah]);
    await teklifKdvUygula(c, f.kimlik);
    n++;
  }
  return n;
}

/** KDV-1, YG-878: teklifin KDV'si proformayla aynı kuralla: istisnada yalnız parça ve malzeme, tevkifat tahsil edilecekten düşer. */
export async function teklifKdvUygula(c: Db, teklif: string): Promise<number> {
  const f = (await c.query(`SELECT dosya_ref, teklif_muhatabi, ara_toplam_eur, indirim_tutari_eur, kesif_mahsubu_eur, kdv_orani FROM fiyat_teklifi WHERE kimlik = $1`, [teklif])).rows[0];
  const ara = Number(f.ara_toplam_eur); const ind = Number(f.indirim_tutari_eur ?? 0); const matrah = R2(ara - ind - Number(f.kesif_mahsubu_eur ?? 0));
  const malz = Number((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND NOT opsiyon AND bedel_turu = 'Malzeme'`, [teklif])).rows[0].t);
  const malzNet = ara > 0 ? R2(malz - (malz * ind) / ara) : 0;
  const { kdvBelirle, kdvHesapla } = await import('./vergi.js');
  const h = kdvHesapla(matrah, malzNet, Number(f.kdv_orani), await kdvBelirle(c, f.dosya_ref, f.teklif_muhatabi), ara > 0 && malz >= ara);
  await c.query(`UPDATE fiyat_teklifi SET kdv_tutari_eur = $2, tevkifat_eur = $3, genel_toplam_eur = $4 WHERE kimlik = $1`, [teklif, h.kdv, h.tevkifat, h.toplam]);
  return h.toplam;
}

/** YG-190: yayın öncesi aritmetik kontrol; ilk tutarsızlığı döndürür (kuruş farkı yok sayılmaz). */
export async function aritmetikKontrol(db: Db, teklif: string): Promise<string | null> {
  const f = (await db.query(`SELECT ara_toplam_eur, indirim_tutari_eur, kesif_mahsubu_eur, kdv_tutari_eur, tevkifat_eur, genel_toplam_eur FROM fiyat_teklifi WHERE kimlik = $1`, [teklif])).rows[0];
  if (!f) return 'Teklif bulunamadı.';
  const kl = (await db.query(`SELECT sira_no, miktar, birim_satis_fiyati_eur, tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [teklif])).rows;
  for (const k of kl) if (k.birim_satis_fiyati_eur !== null && R2(Number(k.miktar) * Number(k.birim_satis_fiyati_eur)) !== R2(Number(k.tutar_eur))) return `Aritmetik kontrol: ${k.sira_no}. kalemde miktar × birim fiyat tutara eşit değildir.`;
  const ara = R2(kl.filter((k) => !k.opsiyon).reduce((a, k) => a + Number(k.tutar_eur), 0));
  if (ara !== R2(Number(f.ara_toplam_eur))) return 'Aritmetik kontrol: ara toplam kalemlerin toplamına eşit değildir.';
  const genel = R2(ara - Number(f.indirim_tutari_eur ?? 0) - Number(f.kesif_mahsubu_eur ?? 0) + Number(f.kdv_tutari_eur ?? 0) - Number(f.tevkifat_eur ?? 0));
  if (f.genel_toplam_eur !== null && genel !== R2(Number(f.genel_toplam_eur))) return 'Aritmetik kontrol: genel toplam (ara toplam − indirim − keşif mahsubu + KDV − tevkifat) tutmamaktadır.';
  return null;
}

/** YG-156: teklif cetvele dayanıyorsa cetvel hâlâ dosyanın onaylı (yürürlükteki) sürümü olmalıdır. */
export async function cetvelDegistiEngeli(db: Db, teklif: string): Promise<string | null> {
  const r = (await db.query(`SELECT c.durum, c.surum FROM fiyat_teklifi f JOIN kapsam_cetveli c ON c.kimlik = f.cetvel_ref WHERE f.kimlik = $1`, [teklif])).rows[0];
  return r && r.durum !== 'Onaylı' ? `Teklifin dayandığı kapsam cetveli (Rev.${r.surum}) yeni sürümle değişmiştir; önceki onay geçerli değildir. Fiyat Teklifleri bölümünde Güncel Cetvelle Yenile deyiniz; bu düğme görünmüyorsa Keşif Paketi bölümünde Firmadan Revize Teklif İste deyiniz.` : null; // DMO-10
}

export function toplamlar(kalemler: { tutar_eur: number | string; opsiyon: boolean }[], indirimOrani: number | null, kesifMahsubu: number, kdvOrani: number) {
  const ara = R2(kalemler.filter((k) => !k.opsiyon).reduce((a, k) => a + Number(k.tutar_eur), 0));
  const ops = R2(kalemler.filter((k) => k.opsiyon).reduce((a, k) => a + Number(k.tutar_eur), 0));
  const ind = R2(ara * (indirimOrani ?? 0) / 100);
  const matrah = R2(ara - ind - kesifMahsubu);
  const kdv = R2(matrah * kdvOrani / 100);
  return { ara, ops, ind, matrah, kdv, genel: R2(matrah + kdv) };
}

/** YG-1703…YG-1706: birlikte yazılmaz gruplarında sarı uyarı; işlem durmaz. */
export async function kartelaUyarilari(db: Db, kodlar: string[]) {
  const { rows } = await db.query(`SELECT grup, kodlar, notu FROM kartela_birlikte_yazilmaz WHERE (SELECT count(*) FROM unnest(kodlar) k WHERE k = ANY($1)) >= 2 ORDER BY grup`, [kodlar]);
  return rows.map((r) => ({ grup: r.grup as string, not: r.notu as string }));
}

// YG-1468: ek olarak geçici yat kaydıyla teklif yayımlanmaz (YG-214). YG-078: en az bir onaylı kapsam gerekir.
kapiKaydet('Onay', async (db, d) => ((await db.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu IN ('Gönderildi', 'Karar', 'Onaylı') LIMIT 1`, [d.kimlik])).rowCount ? null : 'Onay aşamasına geçmek için fiyat teklifi iç onaydan geçmelidir.'));

/** YG-1081: taslak kartela sürümü CEO onayıyla yürürlüğe girer; aynı anda tek Yürürlükte sürüm kalır, önceki Arşiv olur. */
kapanisKaydet('Kartela Sürümü', async (c, k, karar) => {
  if (karar !== 'Onayla') return;
  // DNT-15: taslak yoksa (kart ikinci kez işlendi veya sürüm değişti) yürürlükteki sürüm arşive alınmaz; aksi halde yürürlükte kartela kalmazdı.
  if (!(await c.query(`SELECT 1 FROM kartela_surumu WHERE surum = $1 AND durum = 'Taslak'`, [k.nesne_kimligi])).rowCount) return;
  await c.query(`UPDATE kartela_surumu SET durum = 'Arşiv' WHERE durum = 'Yürürlükte'`);
  await c.query(`UPDATE kartela_surumu SET durum = 'Yürürlükte', yururluk = (now() AT TIME ZONE 'Europe/Istanbul')::date WHERE surum = $1 AND durum = 'Taslak'`, [k.nesne_kimligi]);
});

/** İZL-8 (DMO-10 sınırı; yalnız onaylı keşif paketli dosyada): ana teklif kararlandıktan (onay) ya da ona dayanan iş emri açıldıktan sonra kapsam cetveli revize edilmez; kapsam değişikliği ek keşifle (F6-K2) yapılır. Karardan önce revize serbesttir. */
export const CETVEL_PAKET_KONTROL_METNI = 'Bu dosyada kapsam keşif paketinden gelir; düzeltmeyi Keşif Paketi bölümünde ilgili satırda yapınız.';
export const CETVEL_PAKET_REVIZE_METNI = 'Bu dosyada kapsam keşif paketinden gelir; kapsam değişecekse Keşif Paketi bölümünde Firmadan Revize Teklif İste deyiniz. Firmanın yeni paketi onaylanınca teklif kendiliğinden yenilenir.';
export const CETVEL_KILIT_METNI = 'Teklif onaylandıktan sonra kapsam değişikliği ek keşif ile yapılır: Teknik Durum ve Ek İş → Ek Keşif İş Emri Ver.';
export async function cetvelKilidi(db: Pool | PoolClient, dosya: string): Promise<string | null> {
  // F6a-K2: kilit yalnız keşif paketli dosyada; paketsiz (eski) dosyada elle cetvel ve Ek Fiyat Teklifi yolu açık kalır.
  // SDL-2 (CEO 31.12.2026, 4.1; 0169 hatası): paketli dosyada kapsam cetveli paketten doğar, elle yeni cetvel sürümü açılmaz. Paket kontroldeyken düzeltme paket satırında,
  // paket onaylandıktan sonra karara kadar "Firmadan Revize Teklif İste" ile yapılır. Elle açılan Rev.2 onaylanınca onay bekleyen teklifin cetveli eskiyordu; parasal onaydan
  // sonra gönderim hazırlanamıyor, kılavuza aykırı "Müşteriye Gönder" görevi açılıyor ve dosya Teklif aşamasında kalıyordu.
  if ((await db.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Kontrolde' LIMIT 1`, [dosya])).rowCount) return CETVEL_PAKET_KONTROL_METNI;
  if (!(await db.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Onaylandı' LIMIT 1`, [dosya])).rowCount) return null;
  const r = (await db.query(`SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref = $1 AND f.ana_teklif_ref IS NULL AND f.teklif_turu = 'Fiyat Teklifi' AND f.statu NOT IN ('İptal', 'Yerine Geçti')
      AND ((f.statu = 'Karar' AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')) OR EXISTS (SELECT 1 FROM is_emri e WHERE e.teklif_ref = f.kimlik AND e.statu NOT IN ('İptal', 'Yerine Geçti'))) LIMIT 1`, [dosya])).rowCount;
  return r ? CETVEL_KILIT_METNI : CETVEL_PAKET_REVIZE_METNI;
}

kapanisKaydet('Kapsam Cetveli', async (c, k, karar, yapan) => {
  // İZL-8: ret ve iade cetvelin durumuna işlenir. Reddedilen revizyon geçersizdir (Yerine Geçti; önceki onaylı sürüm geçerli kalır), iade edilen Taslak olur,
  // yeniden gönderilen tekrar Onayda olur. kapsam_cetveli durumları: Taslak, Onayda, Onaylı, Yerine Geçti.
  if (karar === 'Reddet' || karar === 'Geri Çek') { await c.query(`UPDATE kapsam_cetveli SET durum = 'Yerine Geçti' WHERE kimlik = $1 AND durum IN ('Onayda', 'Taslak')`, [k.nesne_kimligi]); return; }
  if (karar === 'Gerekçeyle İade Et') { await c.query(`UPDATE kapsam_cetveli SET durum = 'Taslak' WHERE kimlik = $1 AND durum = 'Onayda'`, [k.nesne_kimligi]); return; }
  if (karar === 'Yeniden Gönder') { await c.query(`UPDATE kapsam_cetveli SET durum = 'Onayda' WHERE kimlik = $1 AND durum = 'Taslak'`, [k.nesne_kimligi]); return; }
  if (karar !== 'Onayla') return;
  await c.query(`UPDATE kapsam_cetveli SET durum = 'Yerine Geçti' WHERE dosya_ref = (SELECT dosya_ref FROM kapsam_cetveli WHERE kimlik = $1) AND durum = 'Onaylı'`, [k.nesne_kimligi]);
  await c.query(`UPDATE kapsam_cetveli SET durum = 'Onaylı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1`, [k.nesne_kimligi, yapan]);
  // YG-1599: onaylı cetvelle teklif hazırlığı kendiliğinden başlar (dosyada hazırlanan teklif yoksa); görev dosyanın Muhasebe ve Finans Uzmanına, yoksa role.
  const d = (await c.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.ticari_sorumlu_ref, x.surum FROM kapsam_cetveli x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (d && !(await c.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu IN ('Taslak', 'İç Onayda') LIMIT 1`, [d.kimlik])).rowCount
    && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Fiyat Teklifi Hazırla' AND nesne_kimligi = $1 AND durum = 'Bekliyor' LIMIT 1`, [String(k.nesne_kimligi)])).rowCount) {
    const { kartAc } = await import('./is_motoru.js');
    await kartAc(c, { tur: 'Fiyat Teklifi Hazırla', kategori: 'islem', baslik: `${d.dosya_no} · Fiyat Teklifi Hazırla`, ozet: `Kapsam cetveli Rev.${d.surum} onaylandı.`, ...(d.ticari_sorumlu_ref ? { sahipKullanici: d.ticari_sorumlu_ref } : { sahipRol: await rolId(c, TICARI) }), nesneTuru: 'Kapsam Cetveli', nesneKimligi: String(k.nesne_kimligi) });
  }
});

kapanisKaydet('Fiyat Teklifi', async (c, k, karar, yapan) => {
  const t = (await c.query(`SELECT kimlik, teklif_no, dosya_ref, hazirlayan_ref FROM fiyat_teklifi WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE fiyat_teklifi SET statu = 'Onaylı', son_onay_makami = (SELECT rol_adi FROM rol WHERE kimlik = (SELECT zincir[cardinality(zincir)] FROM is_karti WHERE tur = 'Fiyat Teklifi' AND nesne_kimligi = $1::text ORDER BY olusturma_zamani DESC LIMIT 1)), guncelleme_zamani = now() WHERE kimlik = $1::uuid`, [t.kimlik]);
    await izYaz(c, { aktor: yapan, eylem: 'Fiyat Teklifi İç Onay', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, sonuc: 'Başarılı' });
    // YG-1601: onay tamamlanınca gönderim Dosya Sorumlusundan; teklif gönderilince görev kapanır (0314).
    const ds = (await c.query(`SELECT d.dosya_sorumlusu_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.kimlik = $1`, [t.dosya_ref])).rows[0];
    // F4 (ADM-1 A): paketli teklifte sigortaya gönderim kendiliğinden hazırlanır; Dosya Sorumlusuna yalnız Dış Gönderim Teyidi (çift teyit) kartı düşer.
    let engel: string | null = null;
    if (ds?.dosya_sorumlusu_ref) {
      const s = await teklifSatiri(c, t.kimlik);
      if (s && await paketliTeklifMi(c, s)) {
        await c.query('SAVEPOINT f4_teklif_gonderim');
        try { const r = await teklifGonderimiHazirla(c, s, ds.dosya_sorumlusu_ref); await c.query('RELEASE SAVEPOINT f4_teklif_gonderim'); if (r && 'gonderim' in r) return; if (r && 'engel' in r) engel = r.engel; }
        catch (x) { await c.query('ROLLBACK TO SAVEPOINT f4_teklif_gonderim'); engel = (x as Error).message; }
      }
    }
    if (ds?.dosya_sorumlusu_ref) { const { kartAc } = await import('./is_motoru.js'); await kartAc(c, { tur: 'Müşteriye Gönder', kategori: 'gorev', baslik: `${t.teklif_no} · Müşteriye Gönder`, ozet: `${ds.dosya_no} · Teklif iç onayı tamamlandı; müşteriye gönderiniz.${engel ? ` Gönderim kendiliğinden hazırlanamadı: ${engel}` : ''}`.slice(0, 1000), sahipKullanici: ds.dosya_sorumlusu_ref, nesneTuru: 'Teklif', nesneKimligi: t.kimlik }); }
  } else if (karar === 'Reddet') await c.query(`UPDATE fiyat_teklifi SET statu = 'Reddedildi', guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  else if (karar === 'Gerekçeyle İade Et') {
    // DNT-117: önceki onay kademesine iadede kart zincirde kalır; teklif kilitli ve İç Onayda kalır. Yalnız hazırlayana iadede taslağa döner.
    if ((await c.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k.kimlik])).rows[0]?.durum === 'İade Edildi') await c.query(`UPDATE fiyat_teklifi SET statu = 'Taslak', kilitli = false, guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  } else if (karar === 'Yeniden Gönder') {
    // DNT-117: düzeltilen teklif Fiyat Teklifleri'nden "Onaya Gönder" ile gönderilir; böylece tutar, bant ve aritmetik kontrolleri yeniden yapılır.
    throw Object.assign(new Error('Düzeltilen teklifi Fiyat Teklifleri bölümünden "Onaya Gönder" ile yeniden gönderiniz; kontroller yeniden yapılır.'), { statusCode: 409 });
  }
});

/** YG-187: bant dışı kalem TİD'in gerekçeli onayı olmadan gönderilemez. */
kapanisKaydet('Bant Dışı Onayı', async (c, k, karar, yapan) => {
  if (karar === 'Onayla') await c.query(`UPDATE fiyat_teklifi SET bant_disi_onay_ref = $2, bant_disi_gerekce = $3 WHERE kimlik = $1`, [k.nesne_kimligi, yapan, k.ozet]);
});

const SIFIRLA_YAT = (d: { dosya_no: string }) => ({ 'Dosya No': d.dosya_no, 'File No': d.dosya_no });

// YG-466: tek ekranda teklif, ön bilgilendirme ve sözleşme. YG-152, YG-468: cayma süresi; ikinci kutu erken ifa, varsayılanı Hayır.
/** YG-150, K-172: yat sahibi reddi kesindir; dosya Müşteri Vazgeçti nedeniyle kapanışa gider. */
async function vazgecmeGorevi(c: Db, f: { dosya_ref: string; dosya_no: string }) {
  const ds = (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [f.dosya_ref])).rows[0]?.r;
  if (ds) await kartAc(c, { tur: 'Dosya Kapanışı', kategori: 'islem', baslik: `${f.dosya_no} · Müşteri Vazgeçti`, ozet: 'Yat sahibi teklifi reddetti; dosyayı Müşteri Vazgeçti nedeniyle kapatınız.', sahipKullanici: ds, nesneTuru: 'Dosya', nesneKimligi: f.dosya_ref });
}

/** YG-208: kurumsal müşteri teklifi onaylanınca sözleşme kaydı onaylı tekliften kurulur; ayrı ıslak/e-imza aranmaz (yalnız özel hükümde). */
export async function kurumsalSozlesmeKur(c: Db, teklif: string, kanal: string, kaydeden: string): Promise<void> {
  const f = (await c.query(`SELECT f.kimlik, f.teklif_muhatabi, y.yat_sahibi_ref FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE f.kimlik = $1`, [teklif])).rows[0];
  if (!f || f.teklif_muhatabi !== 'Kurumsal Müşteri' || !f.yat_sahibi_ref) return;
  // Ek-2'de güvenli elektronik imza özel hükmü varsa sözleşme imzalı nüsha yüklenene kadar taslakta kalır ve sözleşme sahibine görev açılır.
  const eImza = Boolean((await c.query(`SELECT e_imza_sarti FROM kurumsal_kurum WHERE taraf_ref = $1`, [f.yat_sahibi_ref])).rows[0]?.e_imza_sarti);
  const s = (await sozlesmeKaydiEkleTeklif(c, [f.yat_sahibi_ref, kanal, teklif, kaydeden, eImza ? 'Taslak' : 'Yürürlükte', eImza ? E_IMZA_HUKMU : null])).rows[0];
  if (s && eImza) await kartAc(c, { tur: 'Sözleşme E-İmzası', kategori: 'gorev', baslik: `${s.sozlesme_no ?? 'Kurumsal Sözleşme'} · Güvenli Elektronik İmzalı Nüshayı Yükleyiniz`, ozet: 'Kurumun Ek-2 özel hükmü gereği sözleşme güvenli elektronik imzalı nüsha yüklenince yürürlüğe girer.', sahipRol: await rolId(c, 'Operasyon Müdürü'), nesneTuru: 'Sözleşme', nesneKimligi: s.kimlik });
}

/** ONY-23 kararı; YATONET 360 onayı ve YG-220 ıslak imzalı belge aynı sonucu doğurur. */
async function yatSahibiTeklifKarari(c: Db, teklif: string, onay: boolean, g: { zaman: Date; erken: boolean; gosterim: Date; yapan: string | null; kanal: 'YATONET 360' | 'Islak İmza' }) {
  const ft = (await c.query(`SELECT f.*, d.statu AS d_statu, d.asama, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.yazisma_dili FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [teklif])).rows[0];
  // DNT-78: karar yalnız gönderilmiş ve karar bekleyen teklife yazılır; portal onayı ile ıslak imza kaydı aynı anda gelirse ikincisi geri alınır.
  const kararYaz = async (karar: string) => { if (!(await c.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = $3, karar_zamani = $2 WHERE kimlik = $1 AND statu = 'Gönderildi'`, [ft.kimlik, g.zaman, karar])).rowCount) throw Object.assign(new Error('Teklif karara bağlanmıştır.'), { statusCode: 409 }); };
  if (!onay) { await kararYaz('Ret'); await vazgecmeGorevi(c, ft); return; }
  await kararYaz('Tam Onay');
  await digerAnaTeklifleriKapat(c, ft.kimlik, g.yapan); // DMO-4
  await c.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = 'Onaylandı' WHERE teklif_ref = $1 AND NOT opsiyon`, [ft.kimlik]);
  await ekTeklifSuresiUygula(c, ft.kimlik, g.yapan); // SÜ-2
  if ('release' in c) await (await import('./firma_onarim.js')).ekIsEmriHazirla(c as PoolClient, ft.kimlik, g.yapan); // T3-102
  await kurumsalSozlesmeKur(c, ft.kimlik, g.kanal === 'Islak İmza' ? 'Islak İmzalı Teklif' : 'YATONET 360 Onayı', ft.hazirlayan_ref); // YG-208
  if (ft.d_statu === 'Aktif' && ft.asama !== 'Uygulama') await statuYaz(c, { kimlik: ft.dosya_ref, statu: 'Aktif', asama: ft.asama }, { statu: 'Aktif', asama: 'Uygulama' }, g.kanal === 'Islak İmza' ? 'Fiyat teklifi yat sahibince ıslak imzayla onaylandı' : 'Fiyat teklifi yat sahibince onaylandı', g.yapan, 'Operasyon Müdürü');
  const gun = await parametre(c, 'cayma_gun');
  const bitis = new Date(g.zaman.getTime() + gun * 86_400_000);
  if (ft.musteri_turu === 'Bireysel Müşteri') await onBilgilendirmeCaymaKaydiEkleTeklif(c, [ft.kimlik, ft.dosya_ref, g.zaman, bitis, g.erken, g.gosterim]); // YG-467: ön bilgilendirme anı = gösterim anı
}

for (const ony of ['ONY-23', 'ONY-25']) onaySonucKaydet(ony, async (c, t, karar, k) => { // ONY-25: ek teklif aynı sonuçla işlenir
  if (!t.nesne_kimligi) return;
  const erken = Object.entries(k.kutular).some(([ad, v]) => v && /Cayma süresi içinde/i.test(ad));
  await yatSahibiTeklifKarari(c, t.nesne_kimligi, karar === 'Onaylandı', { zaman: k.zaman, erken, gosterim: t.gosterim_zamani ?? k.zaman, yapan: t.alici_kullanici_ref, kanal: 'YATONET 360' });
});

// YG-205, BLD-41: sigortanın onaylamadığı kalemler için yat sahibi onayı.
onaySonucKaydet('ONY-26', async (c, t, karar, k) => {
  if (!t.nesne_kimligi) return;
  if (karar !== 'Onaylandı') await vazgecmeGorevi(c, (await c.query(`SELECT f.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [t.nesne_kimligi])).rows[0]);
  await c.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = $2, karar_zamani = $3 WHERE kimlik = $1`, [t.nesne_kimligi, karar === 'Onaylandı' ? 'Tam Onay' : 'Ret', k.zaman]);
  if (karar === 'Onaylandı') { await c.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = 'Onaylandı' WHERE teklif_ref = $1 AND NOT opsiyon`, [t.nesne_kimligi]); /* DNT-26 */ await ekTeklifSuresiUygula(c, t.nesne_kimligi, t.alici_kullanici_ref ?? null); if ('release' in c) await (await import('./firma_onarim.js')).ekIsEmriHazirla(c as PoolClient, t.nesne_kimligi, t.alici_kullanici_ref ?? null); } // SÜ-2, T3-102
});

/** YG-152: cayma süresi içinde erken ifa onayı yoksa iş emri verilemez. Kritik/acil müdahale ayrı onayla işler. */
export async function caymaEngeli(db: Db, dosya: string, simdi = new Date()): Promise<string | null> {
  const r = (await db.query(`SELECT cayma_bitis, erken_ifa_onayi, cayma_zamani FROM on_bilgilendirme_cayma_kaydi WHERE dosya_ref = $1 ORDER BY sozlesme_zamani DESC LIMIT 1`, [dosya])).rows[0];
  if (!r) return null;
  if (r.cayma_zamani) return 'Yat sahibi cayma hakkını kullanmıştır.';
  if (!r.erken_ifa_onayi && new Date(r.cayma_bitis) > simdi) return 'İş emri için yasal bekleme süresinin dolması veya erken başlama onayı bekleniyor.';
  return null;
}

/** YG-151, YG-191: geçerliliği dolan gönderilmiş teklif Süresi Doldu olur; kendiliğinden yenilenmez. BLD-42: 45 gün yanıtsızda bireysel dosya kapanış görevi. */
export async function teklifSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  // YG-151: gönderimden 45 gün geçmiş, yanıt alınamamış (Gönderildi / Süresi Doldu) teklifin dosyası Müşteri Vazgeçti – Yanıt Alınamadı kapanışına gider; daha yeni teklif veya karar varsa gitmez.
  for (const f of (await db.query(`SELECT f.kimlik, f.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref ds FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref
      WHERE f.statu IN ('Gönderildi', 'Süresi Doldu') AND f.gonderim_zamani <= $1::timestamptz - interval '45 days' AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND d.dosya_sorumlusu_ref IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi x WHERE x.dosya_ref = f.dosya_ref AND x.kimlik <> f.kimlik AND (x.olusturma_zamani > f.gonderim_zamani OR x.statu = 'Karar')) LIMIT 200`, [simdi])).rows) {
    if (await birKez(db, 'teklif-yanitsiz-45', f.kimlik)) await kartAc(db, { tur: 'Dosya Kapanışı', kategori: 'islem', baslik: `${f.dosya_no} · Müşteri Vazgeçti – Yanıt Alınamadı`, ozet: 'Teklife 45 gündür yanıt alınamadı; dosyayı Müşteri Vazgeçti – Yanıt Alınamadı nedeniyle kapatınız. Dosya 90 gün içinde yeniden açılabilir.', sahipKullanici: f.ds, nesneTuru: 'Dosya', nesneKimligi: f.dosya_ref });
  }
  // YG-1540: firma teklifinin bitişine 3 gün veya daha az kaldığında LGM teklifi onaylanmamışsa Muhasebe ve Finans Uzmanına bir kez uyarı gider.
  const bugun = `($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date`;
  for (const f of (await db.query(`SELECT f.kimlik, f.teklif_no, to_char(f.gecerlilik, 'DD.MM.YYYY') bitis, d.dosya_no, d.ticari_sorumlu_ref FROM firma_fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref
      WHERE f.durum IN ('Gönderildi', 'Seçildi') AND f.gecerlilik BETWEEN ${bugun} AND ${bugun} + 3 AND d.ticari_sorumlu_ref IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi t WHERE t.dosya_ref = f.dosya_ref AND t.statu IN ('Onaylı', 'Gönderildi', 'Karar')) LIMIT 200`, [simdi])).rows) {
    if (await birKez(db, 'firma-teklif-sure', f.kimlik)) await bildir(db, { olay: `firma-teklif-sure:${f.kimlik}`, kullanicilar: [f.ticari_sorumlu_ref], baslik: `Firma Teklifi Süresi Doluyor: ${f.teklif_no}`, ozet: `${f.dosya_no} · Firma teklifi ${f.bitis} tarihinde sona erer; LGM Fiyat Teklifi henüz onaylanmadı.` }, simdi);
  }
  // YG-1540: LGM teklifine seçilmemiş firma teklifi süresi geçince düşer; seçilen teklif iş emri / sipariş yayımlanıncaya kadar bağlayıcıdır.
  await db.query(`UPDATE firma_fiyat_teklifi SET durum = 'Süresi Doldu' WHERE durum = 'Gönderildi' AND gecerlilik < ${bugun}`, [simdi]);
  // YG-212, BLD-51: yat sahibine geçerlilik dolmadan 24 saat önce tek hatırlatma. Sigortaya hatırlatma BLD-72 ile ayrıdır.
  const yak = (await db.query(`SELECT f.kimlik, f.teklif_turu, f.gecerlilik_bitis_tarihi::text b, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, t.telefon, t.eposta FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE f.statu = 'Gönderildi' AND NOT f.gecerlilik_hatirlatma AND f.teklif_muhatabi <> 'Sigorta Şirketi' AND NOT d.vefat_isareti AND f.gecerlilik_bitis_tarihi = ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date`, [simdi])).rows;
  for (const h of yak) {
    const bitis = `${h.b.split('-').reverse().join('.')} 23:59`; const dil = dilKod(h.yazisma_dili);
    await yatTarafinaYaz(db, { olay: `bld51:${h.kimlik}`, kod: 'BLD-51', dil, konu: `${h.dosya_no} Teklif Hatırlatması`, telefon: h.telefon, eposta: h.eposta, alanlar: { 'Dosya No': h.dosya_no, 'File No': h.dosya_no, 'Fiyat Teklifi / Ek Fiyat Teklifi': h.teklif_turu, 'Price Quotation / Additional Price Quotation': h.teklif_turu, 'tarih saat': bitis, 'date time': bitis, 'bağlantı': webAdresiTeklif, link: webAdresiTeklif } });
    await db.query(`UPDATE fiyat_teklifi SET gecerlilik_hatirlatma = true WHERE kimlik = $1`, [h.kimlik]);
  }
  const { rows } = await db.query(`UPDATE fiyat_teklifi SET statu = 'Süresi Doldu', karar = 'Süresi Doldu', karar_zamani = $1 WHERE statu = 'Gönderildi' AND gecerlilik_bitis_tarihi < ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date RETURNING kimlik, dosya_ref, teklif_no, teklif_turu, teklif_muhatabi, hazirlayan_ref`, [simdi]);
  for (const t of rows) {
    await bildir(db, { olay: `teklif-sure:${t.kimlik}`, kullanicilar: [t.hazirlayan_ref], baslik: `Teklif Süresi Doldu: ${t.teklif_no}`, eposta: true }, simdi);
    if (t.teklif_turu !== 'Ek Fiyat Teklifi') continue;
    // YG-212, BLD-52: yanıtsız ek teklif düşer, Açık İş ve kısa bildirim oluşur.
    const d = (await db.query(`SELECT dosya_no, yazisma_dili, dosya_sorumlusu_ref, vefat_isareti FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
    await acikKonuEkleTeklif(db, [await altNumara(db, d.dosya_no, 'AK'), t.dosya_ref, t.teklif_no, d.dosya_sorumlusu_ref, simdi]);
    const sah = t.teklif_muhatabi === 'Sigorta Şirketi' || d.vefat_isareti ? undefined : (await db.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
    if (sah) await yatTarafinaYaz(db, { olay: `bld52:${t.kimlik}`, kod: 'BLD-52', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Açık İş`, telefon: sah.telefon, eposta: sah.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no } });
  }
  return rows.length;
}

const bld71 = (c: Db, t: { dosya_no: string }, sg: { sigorta_hasar_dosya_no?: string | null } | undefined, son: Date) => metinGetir(c, 'BLD-71', 'tr', { 'Dosya No': t.dosya_no, 'Hasar Dosya No': sg?.sigorta_hasar_dosya_no ?? '', 'Teknik Raporu ve Fiyat Teklifi': 'Fiyat Teklifi', 'son tarih': son.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }) });
let webAdresiTeklif = '';
// K-241: ikinci teyitte teklif gönderilir, sigorta karar süresi (YG-444) ve geçerlilik başlar; yat sahibine BLD-37 eş zamanlı (YG-191).
gonderimIsleyici('Yeniden Değerlendirme', async (c, r) => {
  const y = (await c.query(`UPDATE yeniden_degerlendirme SET durum = 'Gönderildi', gonderim_zamani = now() WHERE kimlik = $1 RETURNING talep_eden_ref, dosya_ref`, [r.nesne_kimligi])).rows[0];
  const son = await isGunuSonu(c, new Date(), await parametre(c, 'sigorta_karar_is_gunu'));
  // F5a-B9 (CEO 27.12.2026, A): "Yeniden Değerlendirme Yanıtı" kart değil bildirimdir; yanıt beklenen bir iştir, yapılacak iş yanıt gelince sonucu kaydetmektir.
  const sonYaz = son.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' });
  if (y.talep_eden_ref) await bildir(c, { olay: `yeniden-degerlendirme-gonderildi:${r.nesne_kimligi}`, kullanicilar: [y.talep_eden_ref], baslik: `Gönderildi: ${r.konu}`, ozet: `Sigorta şirketinin yazılı yanıtı ${sonYaz} tarihine kadar bekleniyor; yanıt gelince sonucu Fiyat Teklifleri bölümünden kaydediniz.` });
  return { metin: r.metin ?? undefined };
});

gonderimIsleyici('Fiyat Teklifi', async (c, r, kim) => {
  const t = (await c.query(`SELECT f.kimlik, f.statu, f.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1 FOR UPDATE OF f`, [r.nesne_kimligi])).rows[0];
  if (t.statu !== 'Onaylı') throw Object.assign(new Error((await c.query(`SELECT 1 FROM fiyat_teklifi WHERE onceki_surum_ref = $1`, [t.kimlik])).rowCount ? 'Bu teklifin yeni sürümü vardır; gönderim yeni sürümle yapılır. Bu kart kapanır.' : 'Teklif gönderilebilir durumda değildir; Fiyat Teklifleri bölümünden durumunu kontrol ediniz.'), { statusCode: 409 }); // T3-019
  // T3-002: firmadan revize teklif istendiyse eski teklif sigortaya gönderilmez.
  if ((await c.query(`SELECT 1 FROM kesif_paketi WHERE fiyat_teklifi_ref = $1 AND durum = 'İade Edildi'`, [t.kimlik])).rowCount) throw Object.assign(new Error('Firmadan revize teklif istendi; eski teklif gönderilmez. Revize teklif onaylanınca gönderilir.'), { statusCode: 409 });
  { const x = (await c.query(`SELECT teklif_turu, ana_teklif_ref, teklif_muhatabi FROM fiyat_teklifi WHERE kimlik = $1`, [t.kimlik])).rows[0]; // DMO-4: F6-K2 delinmesin
    const ka = x.teklif_turu === 'Fiyat Teklifi' && !x.ana_teklif_ref ? await kararliAnaTeklif(c, t.dosya_ref, x.teklif_muhatabi) : undefined;
    if (ka && ka.kimlik !== t.kimlik) throw Object.assign(new Error(`Bu dosyada onaylı ana teklif var: ${ka.teklif_no}; bu teklif ana teklif olarak gönderilmez, ek kapsam Ek Fiyat Teklifi olarak hazırlanır.`), { statusCode: 409 }); }
  const son = await isGunuSonu(c, new Date(), await parametre(c, 'sigorta_karar_is_gunu'));
  const bit = (await c.query(`UPDATE fiyat_teklifi SET statu = 'Gönderildi', gonderim_zamani = now(), sigorta_karar_son = $3, gecerlilik_bitis_tarihi = (now() AT TIME ZONE 'Europe/Istanbul')::date + $2::int, guncelleme_zamani = now() WHERE kimlik = $1 RETURNING gecerlilik_bitis_tarihi::text b`, [t.kimlik, await parametre(c, 'teklif_gecerlilik_gun'), son])).rows[0].b;
  await sureBitir(c, { tur: 'Teklif', dosya: t.dosya_ref }); await sureBitir(c, { tur: 'Keşiften Teklife', dosya: t.dosya_ref }); // YG-199, YG-043 (DNT-16: ikinci çağrı yorumda kalmıştı)
  const sg = (await c.query(`SELECT sigorta_hasar_dosya_no FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [t.dosya_ref])).rows[0];
  const sahip = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
  if (sahip) await yatTarafinaYaz(c, { olay: `bld37:${t.kimlik}`, kod: 'BLD-37', dil: dilKod(t.yazisma_dili), konu: `${t.dosya_no} Bilgilendirme`, telefon: sahip.telefon, eposta: sahip.eposta, alanlar: { ...SIFIRLA_YAT(t), 'bağlantı': webAdresiTeklif, link: webAdresiTeklif } });
  // BLD-71 PDF ekiyle gider (varsa onaylı Teknik Rapor da); ikili teyit geçilmiştir (K-241).
  const metin = await bld71(c, t, sg, son);
  // F2b (CEO 26.12.2026, OMG-3 A): teklif sigortanın yanında dosyanın eksperine de gider (eksper dosyada tanımlıysa); eksper veya sigorta şirketinden birinin onayı yeterlidir.
  const eksper = await dosyaEksperleri(c, t.dosya_ref);
  const ekAlicilar = eksper.map((x) => x.eposta).filter((x): x is string => Boolean(x));
  const ana = r.alici ?? ekAlicilar[0] ?? null;
  if (ana) await belgeUret(c, { tur: 'Fiyat Teklifi', nesne: t.kimlik, dosya: t.dosya_ref, gonder: { olay: `sigorta:${r.kimlik}`, eposta: ana, konu: r.konu, metin, acil: true, sigortaTeyitli: true, ekle: ['Teknik Rapor'], ekAlicilar: ekAlicilar.filter((x) => x !== ana) } });
  else await belgeUret(c, { tur: 'Fiyat Teklifi', nesne: t.kimlik, dosya: t.dosya_ref });
  // U2-038 (K37): sigorta şirketinin portal kullanıcılarına da işlem bekleyen bildirim gider; karar verilene kadar sayaçta sayılır (önceden bekleyen teklif varken sayaç 0'dı).
  const sgKullanici = (await c.query(`SELECT u.kullanici_ref FROM sigorta_kullanici u JOIN dosya_sigorta_kaydi s ON lower(s.sigortaci_adi) = lower(u.sigortaci_adi) WHERE s.dosya_ref = $1`, [t.dosya_ref])).rows.map((x) => x.kullanici_ref as string);
  const ekKullanici = [...new Set([...eksper.map((x) => x.kullanici_ref).filter((x): x is string => Boolean(x)), ...sgKullanici])];
  if (ekKullanici.length) await bildir(c, { olay: `teklif-eksper:${t.kimlik}`, kullanicilar: ekKullanici, baslik: `${t.dosya_no} · Fiyat Teklifi Onayınızı Bekliyor`, ozet: 'Teklifi portalda inceleyip onaylamanızı rica ederiz; sigorta şirketinin ya da eksperin onayı yeterlidir.' });
  // F2b: gönderim tamamlanınca dosya kendiliğinden Onay aşamasına geçer (elle "Onay Aşamasına Geç" adımı akıştan çıkar).
  await onayAsamasinaGec(c, t.dosya_ref, kim);
  return { metin, ekli: true, sonuc: { gecerlilik: bit } };
});

/** F2b: dosyanın aktif eksperleri (e-posta ve varsa portal hesabı). */
export async function dosyaEksperleri(db: Db, dosya: string): Promise<{ kimlik: string; ad: string; eposta: string | null; kullanici_ref: string | null }[]> {
  return (await db.query(`SELECT kimlik, coalesce(nullif(btrim(kisi_adi_soyadi), ''), eposta, 'Sigorta Eksperi') ad, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif ORDER BY olusturma_zamani`, [dosya])).rows; // EKS-A: ad yoksa e-posta
}

/**
 * F2b (CEO 26.12.2026): teklif gönderilince dosya Teklif aşamasından Onay aşamasına kendiliğinden geçer. Kapı engeli varsa aşama değişmez ve eksik, Dosya
 * Sorumlusuna "Aşama Kapısı Eksiği" göreviyle iletilir (F2a ortak onayındaki Teklif geçişiyle aynı düzen). Hata gönderimi geri almaz.
 */
export async function onayAsamasinaGec(c: PoolClient, dosya: string, yapan: string | null): Promise<string | null> {
  await c.query('SAVEPOINT f2b_onay_asama');
  let engel: string | null = null;
  try { engel = await (await import('./dosya.js')).asamaKendiliginden(c, dosya, 'Onay', 'Fiyat teklifi gönderildi; onay bekleniyor', yapan); await c.query('RELEASE SAVEPOINT f2b_onay_asama'); }
  catch (x) { await c.query('ROLLBACK TO SAVEPOINT f2b_onay_asama'); engel = (x as Error).message; }
  if (!engel) return null;
  const d = (await c.query(`SELECT dosya_no, oncelik, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (d?.dosya_sorumlusu_ref && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND ozet = $2 AND durum NOT IN ('Tamamlandı', 'İptal')`, [dosya, engel])).rowCount)
    await kartAc(c, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${d.dosya_no} · Onay Aşamasına Geçiş İçin Eksik`, ozet: engel, oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
  return engel;
}

/** F2a (CEO 25.12.2026): teklif hazırlığı ve onaya gönderim ortak işlevdir; Muhasebe ve Finans Uzmanının ucu ve keşif paketinin ortak onayı aynı kuralları kullanır. */
/**
 * DMO-4 (CEO 28.12.2026, A): bir dosyada aynı muhataba aynı anda yalnız BİR açık ana teklif (teklif_turu 'Fiyat Teklifi', ana teklife bağlı değil; Taslak, İç Onayda,
 * Onaylı veya Gönderildi) bulunur. Yeni firma teklifi ya da keşif paketi geldiğinde açık ana teklif varsa onun yeni sürümü (revizyon) olur; onaylı kararı olan ana teklif
 * varsa F6-K2 gereği Ek Fiyat Teklifi olur. Bir ana teklif onaylı karar alınca aynı muhataba açık diğer ana teklifler silinmeden Yerine Geçti olur.
 * Muhatap ayrımı korunur (YG-180, YG-890: sigortalı dosyada yat sahibine ayrı teklif).
 */
export const ONAYLI_KARARLAR = ['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'];
const ANA_ACIK = ['Taslak', 'İç Onayda', 'Onaylı', 'Gönderildi'];
export async function acikAnaTeklif(db: Db, dosya: string, muhatap: string, haric: string | null = null) {
  return (await db.query(`SELECT kimlik, teklif_no, surum_no, statu FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_muhatabi = $2 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = ANY($3) AND ($4::uuid IS NULL OR kimlik <> $4) ORDER BY guncelleme_zamani DESC NULLS LAST, olusturma_zamani DESC LIMIT 1`, [dosya, muhatap, ANA_ACIK, haric])).rows[0] as { kimlik: string; teklif_no: string; surum_no: number; statu: string } | undefined;
}
export async function kararliAnaTeklif(db: Db, dosya: string, muhatap: string) {
  return (await db.query(`SELECT kimlik, teklif_no FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_muhatabi = $2 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = 'Karar' AND karar = ANY($3) ORDER BY karar_zamani DESC NULLS LAST LIMIT 1`, [dosya, muhatap, ONAYLI_KARARLAR])).rows[0] as { kimlik: string; teklif_no: string } | undefined;
}
/** Teklif silinmeden Yerine Geçti olur; açık onay kartı geri çekilir, diğer bekleyen kartları Yerine Geçti olur, bekleyen yat sahibi onay talebi düşer. Ayrı ileti gönderilmez. */
async function teklifYerineGecir(c: Db, teklif: string, gerekce: string, aktor: string | null): Promise<boolean> {
  if (!(await c.query(`UPDATE fiyat_teklifi SET statu = 'Yerine Geçti', guncelleme_zamani = now() WHERE kimlik = $1 AND statu <> 'Yerine Geçti'`, [teklif])).rowCount) return false;
  await kartlariKapat(c, { tur: 'Fiyat Teklifi', nesne: teklif, durum: ['Bekliyor'] }, 'Geri Çekildi');
  await kartlariKapat(c, { nesne: teklif, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
  await onayTalebiGuncelle(c, { nesne_kimligi: teklif, durum: 'Bekliyor' }, { durum: 'İptal' }); // YG-156
  await (await import('./sigorta_gonderim.js')).bekleyenGonderimiIptalEt(c, 'Fiyat Teklifi', teklif, gerekce); // T3-019: eski sürümün bekleyen dış gönderimi ve teyit kartı kapanır
  await izYaz(c, { aktor, eylem: 'Teklif Yerine Geçti', nesneTuru: 'Teklif', nesneKimligi: teklif, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' });
  return true;
}
/**
 * DMO-10 (29.12.2026): eski (Yerine Geçti) kapsam cetveline bağlı kalmış, karar almamış teklif güncel Onaylı cetvelle ve o cetvelin onaylı keşif paketindeki firma
 * teklifiyle yeniden kurulur (teklifOlustur: kartela bandı, alt banda taşıma ve DMO-4 tek açık ana teklif kuralları uygulanır). Eski sürüm silinmez, Yerine Geçti olur.
 */
export async function guncelCetvelleYenile(c: PoolClient, teklif: string, iz: IzBaglami): Promise<{ kimlik: string; teklifNo: string }> {
  const t = (await c.query(`SELECT f.*, k.durum cetvel_durumu FROM fiyat_teklifi f JOIN kapsam_cetveli k ON k.kimlik = f.cetvel_ref WHERE f.kimlik = $1`, [teklif])).rows[0];
  const hata = (m: string) => Object.assign(new Error(m), { statusCode: 409 });
  if (!t) throw Object.assign(new Error('Teklif bulunamadı.'), { statusCode: 404 });
  if (['Karar', 'Yerine Geçti'].includes(t.statu)) throw hata('Karar verilmiş veya yerine geçmiş teklif yenilenmez.');
  if (t.cetvel_durumu === 'Onaylı') throw hata('Teklif zaten güncel kapsam cetveline dayanıyor.');
  const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
  // Güncel cetvelin firma teklifi: önce onaylı keşif paketinden, yoksa (eski cetvel yolu) cetvele bağlı gönderilmiş/seçilmiş firma teklifinden.
  const p = (await c.query(`SELECT p.firma_teklifi_ref FROM kesif_paketi p JOIN kapsam_cetveli k ON k.kimlik = p.cetvel_ref AND k.durum = 'Onaylı' WHERE p.dosya_ref = $1 AND p.durum = 'Onaylandı' ORDER BY p.surum DESC LIMIT 1`, [t.dosya_ref])).rows[0]
    ?? (await c.query(`SELECT f.kimlik firma_teklifi_ref FROM firma_fiyat_teklifi f JOIN kapsam_cetveli k ON k.kimlik = f.cetvel_ref AND k.durum = 'Onaylı' WHERE f.dosya_ref = $1 AND f.durum IN ('Gönderildi', 'Seçildi') ORDER BY f.olusturma_zamani DESC LIMIT 1`, [t.dosya_ref])).rows[0];
  if (!p) throw hata('Güncel kapsam cetveline bağlı firma fiyat teklifi bulunamadı. Keşif Paketi bölümünde Firmadan Revize Teklif İste deyiniz; firmanın yeni paketi onaylanınca teklif güncel cetvelle kendiliğinden yenilenir.');
  const girdi: TeklifGirdisi = { firmaTeklifi: p.firma_teklifi_ref, muhatap: t.teklif_muhatabi, ...(t.ana_teklif_ref ? { ekTeklif: t.ana_teklif_ref } : {}) };
  const h = await teklifHazirligi(c, d, girdi); if ('engel' in h) throw Object.assign(new Error(h.engel.hata), { statusCode: h.engel.kod });
  const yeni = await teklifOlustur(c, d, h.hazir, girdi, t.hazirlayan_ref, iz);
  await teklifYerineGecir(c, t.kimlik, `DMO-10: güncel kapsam cetveliyle yeniden kuruldu (${yeni.teklifNo})`, iz.aktor); // ek teklif veya DMO-4 dışı kalan sürüm
  return { kimlik: yeni.kimlik, teklifNo: yeni.teklifNo };
}
/**
 * İZL-8 kurulum eşitlemesi (tekrar çalıştırılabilir, kayıt silmez): (a) onay kartı reddedilmiş ama Onayda kalmış cetveller Yerine Geçti, iade edilmiş olanlar Taslak olur;
 * (b) ana teklif onaylandıktan sonra açılmış (keşif paketine bağlı olmayan) bekleyen cetvel revizyonları Yerine Geçti olur, bekleyen onay kartları Yerine Geçti ile kapanır.
 */
export async function izl8CetvelEsitle(db: Pool | PoolClient): Promise<{ reddedilen: number; iade: number; kararSonrasi: number; kart: number }> {
  const son = `(SELECT k.durum FROM is_karti k WHERE k.tur = 'Kapsam Cetveli' AND k.nesne_kimligi = x.kimlik::text ORDER BY k.olusturma_zamani DESC LIMIT 1)`;
  const reddedilen = (await db.query(`UPDATE kapsam_cetveli x SET durum = 'Yerine Geçti' WHERE x.durum = 'Onayda' AND ${son} = 'Reddedildi'`)).rowCount ?? 0;
  const iade = (await db.query(`UPDATE kapsam_cetveli x SET durum = 'Taslak' WHERE x.durum = 'Onayda' AND ${son} = 'İade Edildi'`)).rowCount ?? 0;
  const l = (await db.query(`SELECT x.kimlik::text k FROM kapsam_cetveli x WHERE x.durum IN ('Onayda', 'Taslak') AND NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.cetvel_ref = x.kimlik) AND EXISTS (SELECT 1 FROM kesif_paketi p2 WHERE p2.dosya_ref = x.dosya_ref AND p2.durum = 'Onaylandı') /* F6a-K2: yalnız paketli dosya */
      AND EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref = x.dosya_ref AND f.ana_teklif_ref IS NULL AND f.teklif_turu = 'Fiyat Teklifi' AND f.statu = 'Karar' AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü') AND f.karar_zamani < x.olusturma_zamani)`)).rows.map((r) => r.k as string);
  const kararSonrasi = l.length ? (await db.query(`UPDATE kapsam_cetveli SET durum = 'Yerine Geçti' WHERE kimlik::text = ANY($1)`, [l])).rowCount ?? 0 : 0;
  const kart = l.length ? await kartlariKapat(db, { tur: 'Kapsam Cetveli', nesne: l, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti') : 0;
  return { reddedilen, iade, kararSonrasi, kart };
}

/** DMO-10 kurulum eşitlemesi: Yerine Geçti cetvele bağlı Taslak teklifler güncel cetvelle yeniden kurulur; kurulamayan atlanır (silme yok, ikinci çalıştırmada 0). */
export async function dmo10CetvelEsitle(db: Pool | PoolClient): Promise<{ tasinan: number; atlanan: number }> {
  let tasinan = 0, atlanan = 0;
  const l = (await db.query(`SELECT f.kimlik, f.hazirlayan_ref FROM fiyat_teklifi f JOIN kapsam_cetveli k ON k.kimlik = f.cetvel_ref WHERE f.statu = 'Taslak' AND k.durum <> 'Onaylı'
      AND EXISTS (SELECT 1 FROM kapsam_cetveli g WHERE g.dosya_ref = f.dosya_ref AND g.durum = 'Onaylı')`)).rows;
  const havuz = 'totalCount' in db; const c = havuz ? await (db as Pool).connect() : db as PoolClient;
  try {
    if (havuz) await c.query('BEGIN');
    for (const x of l) {
      await c.query('SAVEPOINT dmo10');
      try { await guncelCetvelleYenile(c, x.kimlik, { aktor: x.hazirlayan_ref }); await c.query('RELEASE SAVEPOINT dmo10'); tasinan++; }
      catch { await c.query('ROLLBACK TO SAVEPOINT dmo10'); atlanan++; }
    }
    if (havuz) await c.query('COMMIT');
  } catch (e) { if (havuz) await c.query('ROLLBACK').catch(() => {}); throw e; } finally { if (havuz) (c as PoolClient).release(); }
  return { tasinan, atlanan };
}
/** DMO-4: onaylı karar alan ana teklifin muhatabına açık diğer ana teklifler Yerine Geçti olur. Bütün karar yollarından çağrılır. */
export async function digerAnaTeklifleriKapat(c: Db, teklif: string, aktor: string | null = null): Promise<number> {
  const t = (await c.query(`SELECT dosya_ref, teklif_muhatabi, teklif_no FROM fiyat_teklifi WHERE kimlik = $1 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = 'Karar' AND karar = ANY($2)`, [teklif, ONAYLI_KARARLAR])).rows[0];
  if (!t) return 0;
  let n = 0;
  for (const x of (await c.query(`SELECT kimlik FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_muhatabi = $2 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = ANY($3) AND kimlik <> $4`, [t.dosya_ref, t.teklif_muhatabi, ANA_ACIK, teklif])).rows)
    if (await teklifYerineGecir(c, x.kimlik, `DMO-4: ${t.teklif_no} onaylı karar aldı; dosyada tek geçerli ana teklif`, aktor)) n++;
  return n;
}

export interface TeklifGirdisi { firmaTeklifi?: string; muhatap?: string; odemeVadesi?: string; faturaBilgisi?: string; ekTeklif?: string; acilTedbir?: boolean; ekSureGun?: number }
export interface TeklifEngeli { kod: number; hata: string; [ek: string]: unknown }
export interface TeklifHazirligi { muhatap: string; cetvel: string; satirlar: Record<string, any>[] }
export interface IzBaglami { aktor: string; oturum?: string; adres?: string; iliski?: string }

/** Teklif öncesi denetimler (YG-892, YG-1386, YG-180, YG-1729, YG-890, YG-1427); engel varsa ilk engeli döner. db işlemin istemcisi olabilir. */
export async function teklifHazirligi(db: Db, d: Record<string, any>, g: TeklifGirdisi): Promise<{ engel: TeklifEngeli } | { hazir: TeklifHazirligi }> {
  const id = d.kimlik as string; const engel = (kod: number, hata: string, ek: Record<string, unknown> = {}) => ({ engel: { kod, hata, ...ek } });
  const kilit = await ekonomikKilitEngeli(db, id); if (kilit) return engel(409, kilit);
  if ((await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND musteri_turu = 'Belirlenmedi'`, [id])).rowCount) return engel(409, 'Müşteri türü belirlenmeden teklif hazırlanamaz; Dosya Sorumlusunun türü belirlemesini rica ederiz.'); // MT-3
  if (d.statu !== 'Aktif') return engel(409, 'Teklif yalnız Aktif dosyada hazırlanır.');
  const muhatap = g.muhatap ?? (d.odeme_yat_sahibine_zamani ? 'Yat Sahibi' : d.musteri_turu === 'Sigorta Şirketi' ? 'Sigorta Şirketi' : d.musteri_turu === 'Kurumsal Müşteri' ? 'Kurumsal Müşteri' : 'Yat Sahibi'); // YG-892
  if (!['Sigorta Şirketi', 'Yat Sahibi', 'Kurumsal Müşteri'].includes(muhatap)) return engel(400, 'Muhatap geçersiz.');
  const cetvel = (await db.query(`SELECT kimlik FROM kapsam_cetveli WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [id])).rows[0];
  if (!cetvel) return engel(409, 'Teklif için Onaylı kapsam cetveli bekleniyor.', { islem: 'Kapsam Cetveline Git', hedef: 'kapsam-cetveli' }); // YG-1386
  if (!g.firmaTeklifi || !UUID.test(g.firmaTeklifi)) return engel(400, 'Firma fiyat teklifini seçiniz.');
  const ft = (await db.query(`SELECT * FROM firma_fiyat_teklifi WHERE kimlik = $1 AND dosya_ref = $2 AND durum IN ('Gönderildi', 'Seçildi')`, [g.firmaTeklifi, id])).rows[0];
  if (!ft) return engel(404, 'Firma teklifi bulunamadı.');
  if (new Date(ft.gecerlilik) < new Date(istanbulBugun())) return engel(409, 'Firma teklifinin geçerliliği dolmuştur.');
  const satirlar = (await db.query(`SELECT s.*, f.kimlik AS firma_kalem, f.birim_fiyat_eur FROM kapsam_satiri s LEFT JOIN firma_fiyat_kalemi f ON f.satir_ref = s.kimlik AND f.teklif_ref = $2 WHERE s.cetvel_ref = $1 ORDER BY s.satir_kodu`, [cetvel.kimlik, g.firmaTeklifi])).rows;
  // YG-180: Yat Sahibi Talebi yalnız yat sahibine hitaben teklifte; sigortalı dosyada yat sahibine ayrı teklif açılabilir.
  if (muhatap !== 'Yat Sahibi' && satirlar.some((r) => r.isin_niteligi === 'Yat Sahibi Talebi')) return engel(400, 'Yat Sahibi Talebi niteliği yalnız yat sahibine hitaben teklifte seçilir.');
  // YG-1729: sigorta şirketinin e-posta adresi de portal kullanıcısı da yoksa sigortaya teklif hazırlanmaz.
  if (muhatap === 'Sigorta Şirketi') { const sg = (await db.query(`SELECT s.sigortaci_adi, p.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [id])).rows[0];
    if (!sg?.eposta && !(await db.query(`SELECT 1 FROM sigorta_kullanici WHERE lower(sigortaci_adi) = lower($1) LIMIT 1`, [sg?.sigortaci_adi ?? ''])).rowCount) return engel(409, 'Sigorta şirketinin e-posta adresi bekleniyor; Dosya Sorumlusu dosya ayrıntısından girdikten sonra teklif hazırlanır.'); }
  // YG-890: sigortanın onayladığı (veya süre dolumuyla karşılanacak sayılan) satır, aynı cetvelden yat sahibine veya kurumsal müşteriye açılan teklife yazılamaz.
  if (muhatap !== 'Sigorta Şirketi') {
    const sgOnayli = new Set((await db.query(`SELECT k.satir_ref FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi f ON f.kimlik = k.teklif_ref WHERE f.dosya_ref = $1 AND f.teklif_muhatabi = 'Sigorta Şirketi' AND f.statu NOT IN ('Yerine Geçti', 'İptal') AND k.onay_durumu = 'Onaylandı' AND k.satir_ref IS NOT NULL`, [id])).rows.map((r) => r.satir_ref as string));
    const cakisan = satirlar.filter((r) => sgOnayli.has(r.kimlik));
    if (cakisan.length) return engel(409, `Sigorta şirketinin onayladığı kalem bu teklife yazılamaz: ${cakisan.map((r) => r.satir_kodu).join(', ')}. Yalnız onaylanmayan kalemlerle teklif açınız.`, { cakisan: cakisan.map((r) => r.satir_kodu) });
  }
  // YG-1427, K-178: tedarikçiye bağlı satırda geçerli en düşük tedarikçi fiyatı firma fiyatı gibi kartela kuralıyla teklife geçer.
  const tdf = new Map((await db.query(`SELECT DISTINCT ON (x.satir_ref) x.satir_ref, x.kimlik, x.birim_fiyat_eur FROM tedarikci_teklif_kalemi x JOIN tedarikci_teklif_talebi t ON t.kimlik = x.talep_ref WHERE t.dosya_ref = $1 AND x.satir_ref IS NOT NULL AND x.birim_fiyat_eur IS NOT NULL AND t.durum = 'Yanıtlandı' AND t.gecerlilik >= (now() AT TIME ZONE 'Europe/Istanbul')::date ORDER BY x.satir_ref, x.birim_fiyat_eur`, [id])).rows.map((r) => [r.satir_ref as string, r]));
  const tdb = new Set((await db.query(`SELECT x.satir_ref FROM tedarikci_teklif_kalemi x JOIN tedarikci_teklif_talebi t ON t.kimlik = x.talep_ref WHERE t.dosya_ref = $1 AND x.satir_ref IS NOT NULL AND t.durum = 'Yanıt Bekliyor' AND t.son_zaman > now()`, [id])).rows.map((r) => r.satir_ref as string));
  for (const r of satirlar) { const td = tdf.get(r.kimlik); if (td) { r.firma_kalem = null; r.tedarikci_kalem = td.kimlik; r.birim_fiyat_eur = td.birim_fiyat_eur; } }
  const tdBekleyen = satirlar.filter((r) => !r.tedarikci_kalem && tdb.has(r.kimlik));
  if (tdBekleyen.length) return engel(409, `Tedarikçi fiyatı bekleyen kalem var: ${tdBekleyen.map((r) => r.satir_kodu).join(', ')}.`, { eksik: tdBekleyen.map((r) => r.satir_kodu) });
  const eksik = satirlar.filter((r) => r.firma_kalem === null && !r.tedarikci_kalem);
  if (eksik.length) return engel(409, `Firma fiyatı bekleyen kalem var: ${eksik.map((r) => r.satir_kodu).join(', ')}.`, { eksik: eksik.map((r) => r.satir_kodu) });
  return { hazir: { muhatap, cetvel: cetvel.kimlik, satirlar } };
}

/**
 * Bölüm 4.3 (CEO 31.12.2026): "Teklifi Tamamla" varsayılanlarla gelir. Sigorta şirketi muhataplı teklifte ödeme vadesi ve fatura bilgisi girilmemişse sigorta şirketi
 * kaydından gelir: aynı sigorta şirketinin son teklifindeki değerler, yoksa vade sigorta tahsilat vadesi parametresinden (sigorta_vade_gun), fatura bilgisi sigorta
 * şirketinin MERSİS unvanından. Teklifi Tamamla kartı yalnız bilgi gerçekten bulunamazsa açılır (YG-1552 engeli aynen kalır).
 */
export async function teklifOdemeVarsayilani(c: Db, dosya: string): Promise<{ odemeVadesi: string | null; faturaBilgisi: string | null }> {
  const s = (await c.query(`SELECT k.sigortaci_adi, coalesce(ss.mersis_unvani, ss.tam_unvan) unvan FROM dosya_sigorta_kaydi k LEFT JOIN sigorta_sirketi ss ON lower(ss.tam_unvan) = lower(k.sigortaci_adi) OR lower(ss.kisa_ad) = lower(k.sigortaci_adi) WHERE k.dosya_ref = $1 LIMIT 1`, [dosya])).rows[0];
  if (!s?.sigortaci_adi) return { odemeVadesi: null, faturaBilgisi: null };
  const son = (await c.query(`SELECT f.odeme_vadesi, f.fatura_bilgisi FROM fiyat_teklifi f JOIN dosya_sigorta_kaydi k ON k.dosya_ref = f.dosya_ref WHERE lower(k.sigortaci_adi) = lower($1) AND f.teklif_muhatabi = 'Sigorta Şirketi' AND f.dosya_ref <> $2 AND (f.odeme_vadesi IS NOT NULL OR f.fatura_bilgisi IS NOT NULL) ORDER BY f.olusturma_zamani DESC LIMIT 1`, [s.sigortaci_adi, dosya])).rows[0];
  const gun = (await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'sigorta_vade_gun'`)).rows[0]?.deger;
  return { odemeVadesi: son?.odeme_vadesi ?? (gun ? `Fatura tarihinden itibaren ${Number(gun)} gün` : null), faturaBilgisi: son?.fatura_bilgisi ?? s.unvan ?? null };
}

/** YG-1599: teklif cetvelden ve firma fiyatlarından oluşur (firma fiyatı × fiyat katsayısı × bölge katsayısı). YG-178: LGM teklifi tek belge. hazirlayan teklifin sahibidir. */
export async function teklifOlustur(c: PoolClient, d: Record<string, any>, h: TeklifHazirligi, g: TeklifGirdisi, hazirlayan: string, iz: IzBaglami) {
  const id = d.kimlik as string; const { muhatap, satirlar } = h;
  if (muhatap === 'Sigorta Şirketi' && (!g.odemeVadesi?.trim() || !g.faturaBilgisi?.trim())) { const v = await teklifOdemeVarsayilani(c, id); g = { ...g, odemeVadesi: g.odemeVadesi?.trim() || v.odemeVadesi || undefined, faturaBilgisi: g.faturaBilgisi?.trim() || v.faturaBilgisi || undefined }; } // Bölüm 4.3
  // TST-16: teklif hazırlanınca "teklif hazırlanamadı" diyen tamamla kartı kapanır (taslakta kalan eksik için yeni kart teklife bağlı açılır).
  { const kp = (await c.query(`SELECT kimlik FROM is_karti WHERE tur = 'Teklifi Tamamla' AND nesne_turu = 'Keşif Paketi' AND baslik LIKE $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [`${d.dosya_no} · %`])).rows.map((x) => x.kimlik as string); if (kp.length) await kartlariKapat(c, { kimlik: kp, durum: ['Bekliyor', 'İade Edildi'] }); }
  // DMO-4: onaylı ana teklif varsa Ek Fiyat Teklifi (F6-K2), açık ana teklif varsa onun yeni sürümü (revizyon) olur.
  let onceki: Awaited<ReturnType<typeof acikAnaTeklif>> | undefined;
  if (!g.ekTeklif && !g.acilTedbir) { const ka = await kararliAnaTeklif(c, id, muhatap); if (ka) g = { ...g, ekTeklif: ka.kimlik }; else onceki = await acikAnaTeklif(c, id, muhatap); }
  const [kat0, bant, kdvO] = [await parametre(c, 'fiyat_katsayisi'), await parametre(c, 'bant_orani'), await parametre(c, 'kdv_orani')];
  const kat = kat0 * await (await import('./bolge_katsayisi.js')).bolgeKatsayisi(c, id); // YG-856, KS-11
  const sur = await yururlukSurumu(c);
  const no = onceki ? onceki.teklif_no : await altNumara(c, d.dosya_no, 'TK');
  const t = (await c.query(`INSERT INTO fiyat_teklifi (teklif_no, teklif_turu, ana_teklif_ref, dosya_ref, cetvel_ref, teklif_muhatabi, teklif_dili, kdv_orani, odeme_vadesi, fatura_bilgisi, hazirlayan_ref, surum_no, onceki_surum_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING kimlik`,
    [no, g.acilTedbir ? 'Acil Tedbir Fiyat Teklifi' : g.ekTeklif ? 'Ek Fiyat Teklifi' : 'Fiyat Teklifi', g.ekTeklif || null, id, h.cetvel, muhatap, d.yazisma_dili, kdvO, g.odemeVadesi ?? null, g.faturaBilgisi?.trim() || (await c.query(`SELECT y.fatura_bilgisi_beyani FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1`, [id])).rows[0]?.fatura_bilgisi_beyani || null, hazirlayan, onceki ? onceki.surum_no + 1 : 1, onceki?.kimlik ?? null])).rows[0]; // YG-476: girilmezse yat sahibinin beyanı
  if (onceki) { // DMO-4: açık ana teklifin yeni sürümü; önceki sürüm Yerine Geçti (revizyon kalıbı, YG-193)
    await c.query(`UPDATE fiyat_teklifi SET revizyon_nedeni = $2 WHERE kimlik = $1`, [t.kimlik, 'Yeni firma fiyatı veya keşif paketiyle güncelleme (DMO-4)']);
    await c.query(`INSERT INTO teklif_maddesi (teklif_ref, madde, tur, giren_ref) SELECT $1, madde, tur, giren_ref FROM teklif_maddesi WHERE teklif_ref = $2`, [t.kimlik, onceki.kimlik]); // YG-709
    await teklifYerineGecir(c, onceki.kimlik, `DMO-4: ${no} Rev.${onceki.surum_no + 1} yeni sürüm olarak hazırlandı`, iz.aktor ?? null);
  }
  // SÜ-2 (V-1301): yeni tespit süreyi de uzatıyorsa Ek Fiyat Teklifi ek süreyi gün olarak taşır; onaylanınca teslim tarihlerine yansır.
  if (g.ekTeklif && Number(g.ekSureGun) >= 1) await c.query(`UPDATE fiyat_teklifi SET ek_sure_gun = $2 WHERE kimlik = $1`, [t.kimlik, Math.min(365, Math.trunc(Number(g.ekSureGun)))]);
  // YG-431: teklifin esası — firma teknik servis raporu (onaylı olan öne), dayandığı katalog/keşif iş emri ve onaylı LGM teknik raporu.
  await c.query(`UPDATE fiyat_teklifi f SET esas_firma_raporu_ref = r.kimlik, esas_is_emri_ref = r.is_emri_ref FROM (SELECT kimlik, is_emri_ref FROM firma_teknik_raporu WHERE dosya_ref = $2 ORDER BY firma_onayi DESC NULLS LAST, inceleme_tarihi DESC LIMIT 1) r WHERE f.kimlik = $1`, [t.kimlik, id]);
  await c.query(`UPDATE fiyat_teklifi SET esas_teknik_rapor_ref = (SELECT kimlik FROM teknik_rapor WHERE dosya_ref = $2 AND durum = 'Onaylı' ORDER BY surum DESC, olusturma_zamani DESC LIMIT 1) WHERE kimlik = $1`, [t.kimlik, id]);
  // YG-1457: bildirilen onarım süresi firmanın tahmini süresinin tampon kadar fazlasıdır (yukarı yuvarlanır); firma iş emrinde kendi süresi kalır.
  const fs = (await c.query(`SELECT tahmini_sure_gun FROM firma_teknik_raporu WHERE dosya_ref = $1 AND tahmini_sure_gun IS NOT NULL ORDER BY firma_onayi DESC LIMIT 1`, [id])).rows[0]?.tahmini_sure_gun;
  if (fs) await c.query(`UPDATE fiyat_teklifi SET bildirilen_sure_gun = $2 WHERE kimlik = $1`, [t.kimlik, Math.ceil(Number(fs) * (1 + await parametre(c, 'onarim_sure_tamponu')) - 1e-9)]);
  // YG-864: ödenen Keşif Ücreti ilk teklife ayrı mahsup satırıyla düşülür; iskonto limitine sayılmaz.
  if (muhatap !== 'Sigorta Şirketi' && !g.ekTeklif) await c.query(`UPDATE fiyat_teklifi SET kesif_mahsubu_eur = (SELECT coalesce(sum(tutar_eur), 0) FROM odeme_talebi WHERE dosya_ref = $2 AND tur = 'Keşif Ücreti' AND durum = 'Ödendi') WHERE kimlik = $1 AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi x WHERE x.dosya_ref = $2 AND x.kimlik <> $1 AND x.kesif_mahsubu_eur > 0 AND x.statu <> 'İptal')`, [t.kimlik, id]);
  let n = 0; const hesap: { tutar_eur: number; opsiyon: boolean }[] = []; const kodlar: string[] = []; let bantDisi = 0;
  for (const r of satirlar) {
    const k = r.kartela_kodu ? (await c.query(`SELECT maliyet_eur FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [r.kartela_kodu, sur])).rows[0] : null;
    // YG-1707: GMO tarifeli kalemin maliyeti yatın boyutlarından hesaplanır.
    const kMaliyet = k && GMO_KALEMLERI.includes(r.kartela_kodu) ? await gmoMaliyet(c, id, Number(k.maliyet_eur)) : k ? Number(k.maliyet_eur) : null;
    const hs = kalemHesapla(Number(r.birim_fiyat_eur), Number(r.miktar), kat, bant, kMaliyet);
    if (hs.bantDisi) bantDisi++;
    const bantAU = hs.bant; // YG-233
    if (r.kartela_kodu) kodlar.push(r.kartela_kodu);
    hesap.push({ tutar_eur: hs.tutar, opsiyon: (r.satir_turu ?? 'Ana Kapsam') !== 'Ana Kapsam' }); // YG-196: opsiyon, koşullu ve alternatif ana toplama girmez
    await c.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, satir_ref, kartela_kodu, kartela_surumu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, firma_kalem_ref, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, bant_disi, tedarikci_kalem_ref, opsiyon, olculemez, kalem_turu) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [t.kimlik, ++n, r.kimlik, r.kartela_kodu, r.kartela_kodu ? sur : null, r.kartela_disi, r.aciklama, r.isin_niteligi, r.bedel_turu, r.miktar, r.birim, r.firma_kalem, r.birim_fiyat_eur, hs.birimSatis, hs.tutar, hs.bantDisi, r.tedarikci_kalem ?? null, (r.satir_turu ?? 'Ana Kapsam') !== 'Ana Kapsam', r.olculemez === true, r.kalem_turu ?? kalemTuruTuret(r.isin_niteligi, r.bedel_turu)]); // YG-196: ana dışı satır opsiyon; KTR-1: kalem türü taşınır
    if (bantAU) await c.query(`UPDATE fiyat_teklifi_kalemi SET bant_alt_eur = $2, bant_ust_eur = $3, alt_banda_tasindi = $5 WHERE teklif_ref = $1 AND sira_no = $4`, [t.kimlik, bantAU.alt, bantAU.ust, n, hs.altBandaTasindi]); // FKL4-K2: alt banda taşınan kalem LGM iç ekranında işaretli
  }
  const top = toplamlar(hesap, null, 0, kdvO);
  await c.query(`UPDATE fiyat_teklifi SET ara_toplam_eur = $2, kdv_tutari_eur = $3, genel_toplam_eur = $4, onay_limit_tutari_eur = $5 WHERE kimlik = $1`, [t.kimlik, top.ara, top.kdv, top.genel, top.matrah]);
  await (await import('./resmi_onay.js')).resmiOnayKontrol(c, t.kimlik); // YG-1441
  const genelT = await teklifKdvUygula(c, t.kimlik);
  await c.query(`UPDATE firma_fiyat_teklifi SET durum = 'Seçildi' WHERE kimlik = $1`, [g.firmaTeklifi]);
  // YG-420: aynı dosyada gönderilmiş diğer firma teklifleri Seçilmedi olur; firmalar sonucu portaldan bildirimle öğrenir.
  { const fk = async (k: string) => (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [k])).rows.map((x) => x.kullanici_ref as string);
    const sec = (await c.query(`SELECT teklif_no, kurulus_ref FROM firma_fiyat_teklifi WHERE kimlik = $1`, [g.firmaTeklifi])).rows[0];
    // U2-017 (K37, U1-043): paket onayında teklif, paket Onaylandı yazılmadan önce oluşur; bu yüzden paketin firma teklifine bakılır (durumdan bağımsız). Firmaya tek kabul bildirimi gider.
    const paketten = sec ? Boolean((await c.query(`SELECT 1 FROM kesif_paketi WHERE firma_teklifi_ref = $1 LIMIT 1`, [g.firmaTeklifi])).rowCount) : false; // K35 (U1-043): keşif paketinden gelen teklifte firmaya "Kabul Edildi" bildirimi zaten gider; ikinci bildirim gönderilmez
    if (sec && !paketten) await bildir(c, { olay: `firma-teklif-sonuc:${g.firmaTeklifi}`, kullanicilar: await fk(sec.kurulus_ref), baslik: `${sec.teklif_no} · Teklif Sonucu: Seçildi` });
    for (const x of (await c.query(`UPDATE firma_fiyat_teklifi SET durum = 'Seçilmedi' WHERE dosya_ref = (SELECT dosya_ref FROM firma_fiyat_teklifi WHERE kimlik = $1) AND kimlik <> $1 AND durum = 'Gönderildi' RETURNING kimlik, teklif_no, kurulus_ref`, [g.firmaTeklifi])).rows)
      await bildir(c, { olay: `firma-teklif-sonuc:${x.kimlik}`, kullanicilar: await fk(x.kurulus_ref), baslik: `${x.teklif_no} · Teklif Sonucu: Seçilmedi` }); }
  // DNT-141: teklif hazırlanınca "Fiyat Teklifi Hazırla" görevi kendiliğinden kapanır (cetvel görevi; ek teklifte ana teklif görevi). Önceden elle "Tamamlandı" deniyordu.
  // T3-103: teklife bağlı kart ("Onaylanmayan Kalemler (Sigorta) İçin Teklif") yalnız yeni teklif o teklifin onaylanmayan ana kalemlerinin hepsini içeriyorsa kapanır;
  // bir kısmını içeriyorsa özeti kalan sayıyla güncellenir; ilgisiz ek teklif (başka kapsam) kartı kapatmaz.
  { const cv = (await c.query(`SELECT cetvel_ref FROM fiyat_teklifi WHERE kimlik = $1`, [t.kimlik])).rows[0];
    if (cv?.cetvel_ref) await kartlariKapat(c, { tur: 'Fiyat Teklifi Hazırla', nesne: String(cv.cetvel_ref), durum: ['Bekliyor'] });
    const kartlar = (await c.query(`SELECT k.kimlik, k.nesne_kimligi,
        (SELECT count(*)::int FROM fiyat_teklifi_kalemi a WHERE a.teklif_ref = f.kimlik AND a.onay_durumu = 'Onaylanmadı' AND NOT a.opsiyon) onaylanmayan,
        (SELECT count(*)::int FROM fiyat_teklifi_kalemi a WHERE a.teklif_ref = f.kimlik AND a.onay_durumu = 'Onaylanmadı' AND NOT a.opsiyon AND a.satir_ref IS NOT NULL AND EXISTS (SELECT 1 FROM fiyat_teklifi_kalemi y WHERE y.teklif_ref = $2 AND y.satir_ref = a.satir_ref)) kapsanan
      FROM is_karti k JOIN fiyat_teklifi f ON f.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Fiyat Teklifi Hazırla' AND k.nesne_turu = 'Teklif' AND k.durum = 'Bekliyor' AND f.dosya_ref = $1 AND f.kimlik <> $2`, [id, t.kimlik])).rows as { kimlik: string; nesne_kimligi: string; onaylanmayan: number; kapsanan: number }[];
    for (const k of kartlar) {
      if (!k.kapsanan) continue;
      if (k.kapsanan >= k.onaylanmayan) await kartlariKapat(c, { kimlik: k.kimlik, durum: ['Bekliyor'] });
      else await (await import('./is_motoru.js')).kartGuncelle(c, { kimlik: k.kimlik, acik: true }, { ozet: `${k.onaylanmayan - k.kapsanan} kalem için teklif bekleniyor (${no} ${k.kapsanan} kalemi içeriyor).` });
    } }
  await izYaz(c, { aktor: iz.aktor, oturum: iz.oturum, eylem: 'Fiyat Teklifi Hazırlandı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { no, toplam: top.ara, hazirlayan }, sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
  return { kimlik: t.kimlik as string, teklifNo: no, araToplam: top.ara, genelToplam: genelT, bantDisi, uyarilar: await kartelaUyarilari(c, kodlar) };
}

/** Teklif satırı dosya bilgisiyle (erişim denetimi çağırandadır). */
export async function teklifSatiri(db: Db, id: string) {
  return (await db.query(`SELECT f.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.oncelik, d.musteri_turu, d.yazisma_dili, d.vefat_isareti, d.statu AS dosya_statu, d.asama AS dosya_asama, d.yat_ref FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [id])).rows[0];
}

/** YG-194, YG-1552, YG-214: onaya gönderim öncesi kontroller; ilk engeli döner. */
export async function teklifOnayaEngeli(db: Db, t: Record<string, any>): Promise<{ hata: string; islem?: string; hedef?: string } | null> {
  if (t.teklif_turu !== 'Acil Tedbir Fiyat Teklifi') { const re = await raporEngeli(db, t.dosya_ref); if (re) return { hata: re }; }
  if (t.statu !== 'Taslak') return { hata: 'Teklif taslak değildir.' };
  { const ist = (await db.query(`SELECT yurt_disi_istisna FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.yurt_disi_istisna; // YG-028
    if (ist === 'Bekliyor') return { hata: 'Türkiye dışındaki yat talebi CEO istisna onayı beklemektedir.' };
    if (ist === 'Reddedildi') return { hata: 'Türkiye dışındaki yat talebi için CEO istisna onayı verilmemiştir.' };
    // YG-1697 (A51-S6): yurt dışı dosyada Hukuk ve Uyumun uygunluk kontrolü "Uygun" olmadan teklif gönderilmez.
    if ((await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND yurt_disi`, [t.dosya_ref])).rowCount && (await db.query(`SELECT sonuc FROM yurt_disi_uygunluk WHERE dosya_ref = $1`, [t.dosya_ref])).rows[0]?.sonuc !== 'Uygun') return { hata: 'Yurt dışı dosyada Hukuk ve Uyum Yurt Dışı Uygunluk Kontrolü sonucu bekleniyor.' }; }
  { const sb = await sigortaBildirimEngeli(db, t.dosya_ref); if (sb) return { hata: sb }; } // YG-454
  if ((await db.query(`SELECT 1 FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND bant_disi LIMIT 1`, [t.kimlik])).rowCount && !t.bant_disi_onay_ref) return { hata: 'Bant dışı kalem için Ticari İşler Direktörünün gerekçeli onayı gereklidir.' };
  if ((await db.query(`SELECT 1 FROM yat WHERE kimlik = $1 AND gecici_kayit`, [t.yat_ref])).rowCount) return { hata: 'Teklif için önce Geçici yat kaydını doğrulamanızı rica ederiz.' };
  { const ak = await aritmetikKontrol(db, t.kimlik); if (ak) return { hata: ak }; } // YG-190
  { const ce = await cetvelDegistiEngeli(db, t.kimlik); if (ce) return { hata: ce }; } // YG-156
  if (t.teklif_muhatabi === 'Sigorta Şirketi') {
    const sg = (await db.query(`SELECT sigorta_hasar_dosya_no, cerceve_sozlesme_yok FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [t.dosya_ref])).rows[0];
    if (!sg?.sigorta_hasar_dosya_no) return { hata: 'Gönderim için Sigorta hasar dosya numarası bekleniyor.', islem: 'Hasar Dosya No Gir', hedef: 'de-hn' }; // YG-101
    if (sg.cerceve_sozlesme_yok && (!t.odeme_vadesi || !t.fatura_bilgisi)) return { hata: 'Çerçeve sözleşmesi olmayan dosyada ödeme vadesi ve fatura bilgisi zorunludur.' }; // YG-1552
  }
  return null;
}

/**
 * F4 (ADM-1 A): teklif keşif paketinden mi geldi (paketin cetveliyle hazırlanmış ana Fiyat Teklifi; paket iade edilmemiş ve yerine geçmemiş).
 * T3-144: ek keşif paketinden doğan Ek Fiyat Teklifi (F6-K2, ana teklife bağlı) da paketlidir; onayında ana teklifteki gibi doğrudan Dış Gönderim Teyidi açılır.
 */
export async function paketliTeklifMi(db: Db, t: { cetvel_ref?: string | null; teklif_turu?: string; ana_teklif_ref?: string | null }): Promise<boolean> {
  if (!t.cetvel_ref || !(t.teklif_turu === 'Fiyat Teklifi' ? !t.ana_teklif_ref : t.teklif_turu === 'Ek Fiyat Teklifi' && Boolean(t.ana_teklif_ref))) return false;
  return Boolean((await db.query(`SELECT 1 FROM kesif_paketi WHERE cetvel_ref = $1 AND durum IN ('Kontrolde', 'Onaylandı') LIMIT 1`, [t.cetvel_ref])).rowCount);
}

/**
 * F4 (CEO 26.12.2026, ADM-1 A): paketli teklif onaylanınca Dosya Sorumlusuna ayrı "Müşteriye Gönder" görevi açılmaz; sigortaya gönderim kendiliğinden hazırlanır ve
 * Dosya Sorumlusunun Dış Gönderim Teyidi kartı düşer (Birinci Teyit: İçeriği Gördüm, İkinci Teyit: Gönder; K-241). Gönderim denetimlerinden biri tutmazsa
 * (değişen cetvel, vefat işareti, yat değeri kilidi, sigorta adresi yok) eski "Müşteriye Gönder" görevi engelle birlikte açılır. Sigorta muhatabı değilse null döner.
 */
export async function teklifGonderimiHazirla(c: PoolClient, t: Record<string, any>, sorumlu: string): Promise<{ gonderim: string } | { engel: string } | null> {
  if (t.teklif_muhatabi !== 'Sigorta Şirketi') return null;
  const e = await cetvelDegistiEngeli(c, t.kimlik) ?? (t.vefat_isareti ? 'Vefat işaretli dosyada teklif gönderimi bekletilmektedir.' : null) ?? await yatDegeriEngeli(c, t.dosya_ref);
  if (e) return { engel: e };
  const sg = (await c.query(`SELECT s.sigorta_hasar_dosya_no, s.sigortaci_adi, p.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [t.dosya_ref])).rows[0];
  if (!sg?.eposta && !(await c.query(`SELECT 1 FROM sigorta_kullanici WHERE lower(sigortaci_adi) = lower($1) LIMIT 1`, [sg?.sigortaci_adi ?? ''])).rowCount) return { engel: 'Sigorta şirketinin e-posta adresi bekleniyor; dosya ayrıntısından girilmesini rica ederiz.' };
  const son = await isGunuSonu(c, new Date(), await parametre(c, 'sigorta_karar_is_gunu'));
  const gonderim = await sigortayaHazirla(c, { dosya: t.dosya_ref, tur: 'Fiyat Teklifi', nesne: t.kimlik, alici: sg?.eposta ?? null, konu: `${t.dosya_no} ${t.teklif_turu === 'Ek Fiyat Teklifi' ? 'Ek Fiyat Teklifi' : 'Teklif'}` /* T3-144: ek teklifin konusu ve teyit kartı başlığı */, metin: await bld71(c, t as { dosya_no: string }, sg, son), acil: true, sorumlu, veri: { alicilar: ['Sigorta', ...((await dosyaEksperleri(c, t.dosya_ref)).length ? ['Eksper'] : [])] } });
  return { gonderim };
}

/** Teklifi onay zincirine gönderir; son makam KDV hariç kümülatif toplama göre (YG-173, YG-1461). F2a: teklifin "Teklifi Tamamla" görevi kapanır. */
export async function teklifOnayaGonder(c: PoolClient, t: Record<string, any>, iz: IzBaglami): Promise<{ sonMakam: string; kumulatif: number }> {
  const kum = (await dosyaTaahhudu(c, t.dosya_ref, t.kimlik)) + Number(t.onay_limit_tutari_eur);
  const son = await yurtDisiMi(c, t.dosya_ref) && (await sonMakam(c, kum)) === 'Ticari İşler Direktörü' ? 'Genel Müdür Yardımcısı' : await sonMakam(c, kum); // YG-1461
  const zincir = await parasalZincir(c, ARA, son);
  { const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.dosya_no; if (no) await kartlariKapat(c, { tur: 'Teklifi Tamamla', baslikBenzer: `${no} · %`, durum: ['Bekliyor', 'İade Edildi'] }); } // TST-16: teklif onaya gidince tamamla kartı açık kalmaz
  if (!(await c.query(`UPDATE fiyat_teklifi SET statu = 'İç Onayda', kilitli = true, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak'`, [t.kimlik])).rowCount) throw Object.assign(new Error('Teklif bu arada başka bir işlemle değişti; sayfayı yenileyiniz.'), { statusCode: 409 }); // DNT-19: çift gönderim
  await ekonomikIzle(c, t.dosya_ref, kum);
  // DNT-117: hazırlayana iade edilmiş eski onay kartı kapanır; aynı teklif için iki onay kartı kalmaz.
  await kartlariKapat(c, { tur: 'Fiyat Teklifi', nesne: t.kimlik, durum: ['İade Edildi'] }, 'Geri Çekildi');
  await kartlariKapat(c, { tur: 'Teklifi Tamamla', nesne: t.kimlik, durum: ['Bekliyor'] }); // F2a (CEO 25.12.2026)
  // F4 (CEO 26.12.2026, ADM-1 A): keşif paketinden gelen teklifin parasal onayı ayrı "Fiyat Teklifi Onayı" adımı değildir; keşif paketinin LGM ortak onay kartında
  // üçüncü imza olarak verilir. Kart türü, zincir (tutar kademesi, görev ayrılığı, son onayda doğrulama kodu) aynıdır; başlık ve hedef keşif paketidir.
  // SDL-K12 (CEO 31.12.2026): Ticari İşler Direktörünün parasal onayı yalnız bant dışı kalem varsa veya dosyanın kümülatif teklif toplamı (bu teklif dahil, parçalama
  // engeli YG-173) teklif_parasal_onay_esik_eur eşiğini aşarsa istenir. GMY ve CEO kademeleri (son makam TİD değilse) aynen işler. Diğer durumda teklif parasal onaysız
  // onaylanır; onay kancası aynen çalışır (paketli teklifte sigortaya gönderim SDL-K1 ile kendiliğinden).
  if (son === 'Ticari İşler Direktörü') {
    const bantDisi = Boolean((await c.query(`SELECT 1 FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND bant_disi LIMIT 1`, [t.kimlik])).rowCount);
    const esik = Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'teklif_parasal_onay_esik_eur'`)).rows[0]?.deger ?? 5000); // 0703; parametre yoksa aynı varsayılan
    if (!bantDisi && R2(kum) <= R2(esik)) {
      await izYaz(c, { aktor: iz.aktor, oturum: iz.oturum, eylem: 'Teklif Parasal Onaysız (Eşik Altı)', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { kumulatif: kum, esik }, gerekce: 'SDL-K12: bant dışı kalem yok ve toplam eşiğin altında; Ticari İşler Direktörü parasal onayı istenmez', sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
      await KAPANIS.get('Fiyat Teklifi')!(c, { nesne_kimligi: t.kimlik, ozet: null }, 'Onayla', iz.aktor);
      await c.query(`UPDATE fiyat_teklifi SET son_onay_makami = 'Eşik Altı' WHERE kimlik = $1`, [t.kimlik]); // keşif paketi ortak onay ekranında 'Parasal Onay · Eşik Altı'
      return { sonMakam: 'Onaysız', kumulatif: kum };
    }
  }
  const paketli = await paketliTeklifMi(c, t);
  await kartAc(c, { tur: 'Fiyat Teklifi', oncelik: t.oncelik, baslik: paketli ? `${t.dosya_no} · ${t.teklif_turu === 'Ek Fiyat Teklifi' ? 'Ek Keşif Paketi' : 'Keşif Paketi'} · Parasal Onay (${t.teklif_no})` : `${t.teklif_no} · Fiyat Teklifi Onayı`, ozet: `${tutar(Number(t.onay_limit_tutari_eur))} EUR (KDV hariç)${paketli ? ' · Teknik onay: Teknik Müdür · Parasal onay' : ''}`, hazirlayan: t.hazirlayan_ref, zincir, tutar: kum, belgeSurumu: `${t.teklif_no} Rev.${t.surum_no}`, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
  await izYaz(c, { aktor: iz.aktor, oturum: iz.oturum, eylem: 'Teklif Onaya Gönderildi', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { kumulatif: kum, sonMakam: son }, sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
  return { sonMakam: son, kumulatif: kum };
}


export function teklifYollari(s: FastifyInstance, b: Baglam) {
  webAdresiTeklif = b.webAdresi;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const dosyam = async (id: string, k: string) => (UUID.test(id) && await dosyaErisimi(b.db, k, id) ? (await b.db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0] : undefined);
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);

  // YG-293: arama; firma portalı fiyatsız kullanır, LGM de satış fiyatını buradan görmez.
  s.post('/kartela/es-anlam', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await roller(o.kullanici)).some((r) => ['Teknik Müdür', 'Teknik ve Operasyon Direktörü', 'Ticari İşler Direktörü'].includes(r))) return y.code(403).send({ hata: 'Eş anlamlıyı Teknik Müdürlük veya Ticari İşler ekler.' });
    const g = (i.body ?? {}) as { terim?: string; karsilik?: string };
    if (!g.terim?.trim() || !g.karsilik?.trim() || g.terim.trim().toLocaleLowerCase('tr') === g.karsilik.trim().toLocaleLowerCase('tr')) return y.code(400).send({ hata: 'Terim ve farklı bir karşılık giriniz.' });
    await b.db.query(`INSERT INTO islem_es_anlami (terim, karsilik, ekleyen_ref) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [g.terim.trim().toLocaleLowerCase('tr'), g.karsilik.trim().toLocaleLowerCase('tr'), o.kullanici]);
    return { tamam: true };
  });
  // YG-1257 (KS-2): ortak ölçü birimi listesi (kartela, metraj, Fiyat Teklifi).
  s.get('/olcu-birimleri', { preHandler: tamOturumGerekli(b) }, async (i, y) => i.oturum!.grup !== 'LGM İç Rolü' ? y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' }) : (await b.db.query(`SELECT deger, aciklama FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI' ORDER BY sira, deger`)).rows);
  s.get('/kartela/ara', oturumlu, async (i) => {
    // ISA-1 (CEO 29.12.2026): kelimelere bölünmüş, sırası ve Türkçe harf farkı önemsiz arama; eş anlamlılar kelime kelime; kod başıyla da bulunur (LGM).
    // YG-1372: kullanıcının tekliflerinde sık seçtiği işlemler önce gelir. YG-1371: ana/alt branş isteğe bağlı süzgeçtir (eski istemciler için korunur).
    const q = String((i.query as { q?: string }).q ?? '').trim();
    if (q.length < 2) return [];
    const { ana, alt } = i.query as { ana?: string; alt?: string };
    const { islemAra } = await import('./islem_arama.js');
    return (await islemAra(b.db, { q, surum: (await yururlukSurumu(b.db)) ?? '', limit: await parametre(b.db, 'arama_oneri_azami'), kodla: true, sikKullanici: i.oturum!.kullanici, ana, alt })).map(({ maliyet_eur: _m, ...k }) => k); // fiyat verilmez
  });
  s.get('/kartela/branslar', oturumlu, async (i, y) => i.oturum!.grup !== 'LGM İç Rolü' ? y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' }) : (await b.db.query(`SELECT DISTINCT ana_brans, alt_brans FROM kartela_kalemi WHERE surum = $1 ORDER BY 1, 2`, [await yururlukSurumu(b.db)])).rows);

  // YG-1081, YG-859: kartela maliyeti yalnız Ticari İşler Direktörü ve CEO tarafından görülür ve taslak sürümde girilir.
  const kartelaYetkili = async (k: string) => (await roller(k)).some((r) => ['Ticari İşler Direktörü', 'CEO'].includes(r));
  const taslak = async () => (await b.db.query(`SELECT surum FROM kartela_surumu WHERE durum = 'Taslak' ORDER BY surum DESC LIMIT 1`)).rows[0]?.surum as string | undefined;
  s.get('/kartela/maliyet', oturumlu, async (i, y) => {
    if (!(await kartelaYetkili(i.oturum!.kullanici))) return yok(y);
    const q = String((i.query as { q?: string }).q ?? '').trim(); const sur = (await taslak()) ?? await yururlukSurumu(b.db);
    return { surum: sur, taslak: Boolean(await taslak()), kalemler: (await b.db.query(`SELECT kod, islem, birim, maliyet_eur, maliyet_tarihi::text, kaynak_norm, izin_gerektirir FROM kartela_kalemi WHERE surum = $1 AND ($2 = '' OR kod ILIKE $2 || '%' OR tr_norm(islem) LIKE '%' || tr_norm($2) || '%') ORDER BY kod LIMIT 50`, [sur, q])).rows };
  });
  s.post('/kartela/taslak', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    if (await taslak()) return y.code(409).send({ hata: 'Açık taslak sürüm vardır.' });
    const kaynak = await yururlukSurumu(b.db); if (!kaynak) return y.code(409).send({ hata: 'Yürürlükte kartela sürümü yoktur.' });
    const yil = istanbulYil(); const n = Number((await b.db.query(`SELECT coalesce(max(split_part(surum, '.', 2)::int), 0) n FROM kartela_surumu WHERE surum ~ ('^' || $1 || '[.][0-9]+$')`, [String(yil)])).rows[0].n) + 1;
    const sur = `${yil}.${n}`;
    return islem(async (c) => {
      await c.query(`INSERT INTO kartela_surumu (surum, durum, hazirlayan_ref) VALUES ($1,'Taslak',$2)`, [sur, o.kullanici]);
      await c.query(`INSERT INTO kartela_kalemi (kod, surum, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur, maliyet_tarihi, kaynak_norm, resmi_onay_gerekebilir, iscilik_normu_saat, fire_orani, norm_kaynagi, izin_gerektirir) SELECT kod, $1, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur, maliyet_tarihi, kaynak_norm, resmi_onay_gerekebilir, iscilik_normu_saat, fire_orani, norm_kaynagi, izin_gerektirir FROM kartela_kalemi WHERE surum = $2`, [sur, kaynak]);
      await kartelaOnerileriniIsle(c, sur); // YG-856
      return { surum: sur };
    });
  });
  // F5/AÇ-K5 (CEO 27.12.2026): izin yazısı gerektiren iş kartela kaleminde işaretlenir; işaret işin niteliğidir (fiyat değil), taslak beklemeden aynı kodun tüm sürümlerinde güncellenir.
  s.post('/kartela/:kod/izin', oturumlu, async (i, y) => {
    const o = i.oturum!; const { kod } = i.params as { kod: string }; const g = (i.body ?? {}) as { izin?: boolean };
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    if (typeof g.izin !== 'boolean') return y.code(400).send({ hata: 'İzin Gerektirir değeri geçersizdir.' });
    const r = await b.db.query(`UPDATE kartela_kalemi SET izin_gerektirir = $2 WHERE kod = $1 RETURNING surum`, [kod, g.izin]);
    if (!r.rowCount) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela İzin Gerektirir İşareti', nesneTuru: 'Kartela Kalemi', nesneKimligi: kod, yeni: { izin: g.izin }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-856: fiyat güncellemesini Tedarik veya Teknik birim önerir (mevcut maliyet gösterilmez, YG-1081); Ticari İşler Direktörü onaylar.
  s.post('/kartela/fiyat-onerisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kod?: string; maliyet?: number; tarih?: string; kaynak?: string; gerekce?: string };
    if (!(await roller(o.kullanici)).some((r) => ['Tedarik Uzmanı', 'Teknik Müdür', 'Teknik Uzman'].includes(r))) return y.code(403).send({ hata: 'Kartela fiyat güncellemesini Tedarik veya Teknik birim önerir.' });
    if (!g.kod || !(Number(g.maliyet) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !g.kaynak?.trim() || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Kalem kodu, pozitif maliyet, maliyet tarihi, kaynak ve gerekçe zorunludur.' });
    if (!(await b.db.query(`SELECT 1 FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [g.kod, await yururlukSurumu(b.db)])).rowCount) return y.code(404).send({ hata: 'Kalem yürürlükteki kartelada bulunamadı.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO kartela_fiyat_onerisi (kod, maliyet_eur, maliyet_tarihi, kaynak, gerekce, oneren_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [g.kod, Number(g.maliyet), g.tarih, g.kaynak!.trim(), g.gerekce!.trim(), o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Kartela Fiyat Önerisi', baslik: `Kartela Fiyat Önerisi · ${g.kod}`, ozet: `${g.gerekce!.trim()} · Kaynak: ${g.kaynak!.trim()}`, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü')], nesneTuru: 'Kartela Fiyat Önerisi', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, durum: 'Onayda' };
    });
  });

  s.post('/kartela/taslak/maliyet', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kod?: string; maliyet?: number; tarih?: string; kaynak?: string };
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    const sur = await taslak(); if (!sur) return y.code(409).send({ hata: 'Önce taslak sürüm açınız.' });
    if (!g.kod || !(Number(g.maliyet) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !g.kaynak?.trim()) return y.code(400).send({ hata: 'Pozitif maliyet, maliyet tarihi ve kaynak norm zorunludur.' });
    const r = await b.db.query(`UPDATE kartela_kalemi SET maliyet_eur = $3, maliyet_tarihi = $4, kaynak_norm = $5 WHERE kod = $1 AND surum = $2 RETURNING kod`, [g.kod, sur, Number(g.maliyet), g.tarih, g.kaynak.trim()]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Kalem taslak sürümde bulunamadı.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela Maliyeti', nesneTuru: 'Kartela', nesneKimligi: `${g.kod}@${sur}`, yeni: { maliyet: Number(g.maliyet), tarih: g.tarih, kaynak: g.kaynak.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-856: Excel'den toplu güncelleme; sütunlar Kod, Maliyet (EUR), Maliyet Tarihi, Kaynak Norm. Hatalı satır varsa hiçbiri işlenmez.
  s.post('/kartela/taslak/maliyet-toplu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { metin?: string };
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    const sur = await taslak(); if (!sur) return y.code(409).send({ hata: 'Önce taslak sürüm açınız.' });
    const satirlar = String(g.metin ?? '').split(/\r?\n/).map((l, n) => ({ n: n + 1, h: l.split('\t').map((x) => x.trim()) })).filter((x) => x.h.some(Boolean) && !/^kod$/i.test(x.h[0] ?? ''));
    if (!satirlar.length) return y.code(400).send({ hata: 'Excel\'den Kod, Maliyet, Maliyet Tarihi ve Kaynak Norm sütunlarını yapıştırınız.' });
    if (satirlar.length > 2000) return y.code(400).send({ hata: 'Bir seferde en çok 2.000 satır işlenir.' });
    const mevcut = new Set((await b.db.query(`SELECT kod FROM kartela_kalemi WHERE surum = $1 AND kod = ANY($2)`, [sur, satirlar.map((x) => x.h[0])])).rows.map((r) => r.kod as string));
    const hatalar: string[] = []; const kayit: { kod: string; maliyet: number; tarih: string; kaynak: string }[] = [];
    for (const { n, h } of satirlar) {
      const [kod = '', m = '', t = '', kaynak = ''] = h;
      const maliyet = trSayi(m); // DNT-17: Excel'in "4.000" hücresi 4 değil 4.000 EUR
      const tm = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(t); const tarih = tm ? `${tm[3]}-${tm[2]}-${tm[1]}` : t;
      if (!mevcut.has(kod)) hatalar.push(`Satır ${n}: ${kod || 'kod boş'} taslak sürümde bulunamadı.`);
      else if (!(maliyet > 0)) hatalar.push(`Satır ${n}: maliyet pozitif olmalıdır.`);
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih) || Number.isNaN(Date.parse(tarih))) hatalar.push(`Satır ${n}: maliyet tarihi geçersizdir.`);
      else if (!kaynak) hatalar.push(`Satır ${n}: kaynak norm zorunludur.`);
      else kayit.push({ kod, maliyet: R2(maliyet), tarih, kaynak });
    }
    if (hatalar.length) return y.code(400).send({ hata: `${hatalar.length} satır hatalı; hiçbir satır işlenmedi. ${hatalar.slice(0, 10).join(' ')}`, hatalar: hatalar.slice(0, 50) });
    return islem(async (c) => {
      await c.query(`UPDATE kartela_kalemi k SET maliyet_eur = t.m, maliyet_tarihi = t.d, kaynak_norm = t.s FROM unnest($2::text[], $3::numeric[], $4::date[], $5::text[]) t(a, m, d, s) WHERE k.kod = t.a AND k.surum = $1`, [sur, kayit.map((x) => x.kod), kayit.map((x) => x.maliyet), kayit.map((x) => x.tarih), kayit.map((x) => x.kaynak)]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela Maliyeti (Toplu)', nesneTuru: 'Kartela', nesneKimligi: sur, yeni: { satir: kayit.length, kodlar: kayit.slice(0, 200).map((x) => x.kod) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { islenen: kayit.length };
    });
  });
  // YG-661: kalemi kullanımdan kaldırma yalnız taslak sürümde, gerekçeyle; CEO sürümü onaylayınca yürürlükten çıkar.
  s.post('/kartela/taslak/kaldir', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kod?: string; gerekce?: string };
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    const sur = await taslak(); if (!sur) return y.code(409).send({ hata: 'Önce taslak sürüm açınız.' });
    if (!g.kod || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Kalem kodu ve kaldırma gerekçesi zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Kartela Sürümü' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [sur])).rowCount) return y.code(409).send({ hata: 'Sürüm onaydadır.' });
    const r = await b.db.query(`DELETE FROM kartela_kalemi WHERE kod = $1 AND surum = $2 RETURNING islem`, [g.kod, sur]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Kalem taslak sürümde bulunamadı.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela Kalemi Kaldırıldı', nesneTuru: 'Kartela', nesneKimligi: `${g.kod}@${sur}`, eski: { islem: r.rows[0].islem }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/kartela/taslak/onaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (!(await kartelaYetkili(o.kullanici))) return yok(y);
    const sur = await taslak(); if (!sur) return y.code(409).send({ hata: 'Taslak sürüm yoktur.' });
    const eksik = Number((await b.db.query(`SELECT count(*) n FROM kartela_kalemi WHERE surum = $1 AND (maliyet_eur <= 0 OR maliyet_tarihi IS NULL OR kaynak_norm IS NULL)`, [sur])).rows[0].n);
    if (eksik) return y.code(409).send({ hata: `${eksik} kalemde pozitif maliyet, maliyet tarihi veya kaynak norm eksiktir.` });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Kartela Sürümü' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [sur])).rowCount) return y.code(409).send({ hata: 'Sürüm onaydadır.' });
    const k = await kartAc(b.db, { tur: 'Kartela Sürümü', baslik: `Kartela ${sur} · Yürürlüğe Alma`, ozet: 'Onayla önceki sürüm arşive düşer.', hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Genel Müdür Yardımcısı'), await rolId(b.db, 'CEO')] /* YG-541: rutin konular CEO'ya GMY üzerinden */, nesneTuru: 'Kartela Sürümü', nesneKimligi: sur });
    return { kart: k };
  });

  // YG-195, YG-198: cetveli Teknik Uzman hazırlar, Teknik Müdür onaylar; bedel türü ve nitelik satırda seçilir.
  s.post('/dosya/:id/cetvel', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { satirlar?: { kod?: string; kartela?: string; aciklama?: string; nitelik?: string; bedel?: string; kalemTuru?: string; ozel?: string | null; miktar?: number; birim?: string; bolge?: string; kabul?: string; olcut?: string; gecici?: boolean; tur?: string; teknikPay?: number; olculemez?: boolean }[]; dahilHaric?: string; varsayimlar?: string };
    const d = await dosyam(id, o.kullanici);
    if (!d) return yok(y);
    const ekip = (await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount;
    if (!ekip) return y.code(403).send({ hata: 'Kapsam ve metraj cetvelini Teknik Uzman hazırlar.' });
    { const kl = await cetvelKilidi(b.db, id); if (kl) return y.code(409).send({ hata: kl }); } // İZL-8
    // YG-195: onay bekleyen değişiklik kaydı sonuçlanmadan yeni kapsam sürümü onaya sunulamaz.
    if ((await b.db.query(`SELECT 1 FROM degisiklik_protokolu WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Yeni kapsam sürümü için önce onay bekleyen değişiklik kaydının sonuçlanmasını rica ederiz.' });
    if (!g.satirlar?.length) return y.code(400).send({ hata: 'En az bir satır giriniz.' });
    // YG-182: genel gider ve risk payı ayrı satır olarak yazılmaz; birim fiyatlara dahildir.
    if (g.satirlar.some((x) => /genel\s*gider|risk\s*pay/i.test(`${x.aciklama ?? ''} ${x.kod ?? ''}`))) return y.code(400).send({ hata: 'Genel gider ve risk payı ayrı satır olarak yazılmaz; birim fiyatlara dahildir.' });
    if (g.satirlar.some((x) => x.tur !== undefined && !['Ana Kapsam', 'Opsiyon', 'Koşullu', 'Alternatif'].includes(x.tur))) return y.code(400).send({ hata: 'Satır türünü seçiniz: Ana Kapsam, Opsiyon, Koşullu veya Alternatif.' }); // YG-196
    const sur = await yururlukSurumu(b.db);
    // YG-1257, YG-1708 (KS-2): cetvel birimi ortak ölçü birimi listesinden olmalıdır; büyük-küçük harf farkı listedeki yazıma çevrilir.
    const birimler = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI'`)).rows.map((r) => r.deger as string);
    for (const [n, x] of g.satirlar.entries()) {
      if (birimler.length && x.birim?.trim() && !/ekip\s*[-·x×]?\s*saat/i.test(x.birim)) { const bu = birimler.find((v) => v.toLocaleLowerCase('tr') === x.birim!.trim().toLocaleLowerCase('tr')); if (!bu) return y.code(400).send({ hata: `${n + 1}. satırdaki birim ortak ölçü birimi listesinde yoktur: ${x.birim}. Listeden seçiniz.` }); x.birim = bu; }
    }
    // KTR-2 (CEO 01.01.2027, iş 10): ekran yalnız Kalem Türü (ve gerekiyorsa Özel Nitelik) gönderir; iç nitelik ve bedel türünü sistem belirler. Eski istemcinin nitelik/bedel gönderimi çalışmaya devam eder.
    { const oz = await ozelNitelikler(b.db, id);
      for (const [n, x] of g.satirlar.entries()) {
        if (x.kalemTuru === undefined) continue;
        if (!KALEM_TURU.includes(x.kalemTuru as KalemTuru)) return y.code(400).send({ hata: `${n + 1}. satırda kalem türünü seçiniz: ${KALEM_TURU.join(', ')}.` });
        if (x.ozel && !oz.l.includes(x.ozel as OzelNitelik)) return y.code(400).send({ hata: `${n + 1}. satırdaki özel nitelik bu dosyada seçilemez.` });
        const sf = cetvelSiniflandir({ tur: x.kalemTuru as KalemTuru, ozel: (x.ozel || null) as OzelNitelik | null, gecici: x.gecici, kartela: x.kartela ?? null, hizmetTuru: oz.hizmetTuru, kurtarmaHizmeti: oz.kurtarmaHizmeti });
        x.nitelik = sf.nitelik; x.bedel = sf.bedel;
      } }
    for (const [n, x] of g.satirlar.entries()) {
      if (!x.aciklama?.trim() || !(Number(x.miktar) > 0) || !x.birim?.trim()) return y.code(400).send({ hata: `${n + 1}. satırda açıklama, miktar ve birim zorunludur.` });
      if (/ekip\s*[-·x×]?\s*saat/i.test(x.birim)) return y.code(400).send({ hata: `${n + 1}. satırda ekip-saat birimi kullanılmaz; ekibin bir saatini saat birimiyle yazınız.` }); // YG-1708
      if (!NITELIK.includes(x.nitelik ?? '')) return y.code(400).send({ hata: `${n + 1}. satırda işin niteliğini seçiniz.` });
      if (!x.olcut?.trim()) return y.code(400).send({ hata: `${n + 1}. satırın (${x.aciklama.trim()}) Kabul Ölçütü boş. Listede bu satırın Düzenle düğmesine basıp Kabul Ölçütü alanını doldurunuz ve Satır Ekle ile geri ekleyiniz; ölçütsüz iş fiyatlanmaz ve atanmaz.` }); // YG-137, CÖL-1 (CEO 25.12.2026)
      if (!BEDEL.includes(x.bedel ?? '')) return y.code(400).send({ hata: `${n + 1}. satırda bedel türünü seçiniz.` });
      if (x.teknikPay !== undefined && !(Number(x.teknikPay) >= 0)) return y.code(400).send({ hata: `${n + 1}. satırda teknik pay sıfır veya pozitif olmalıdır.` }); // YG-196
      if (x.kartela && !(await b.db.query(`SELECT 1 FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [x.kartela, sur])).rowCount) return y.code(400).send({ hata: `${n + 1}. satırdaki kartela kodu bulunamadı: ${x.kartela}` });
      // YG-132: bölge kodu hasar haritasındaki veya bulgudaki kodla aynı olmalıdır (S1, P1…); kod büyük harfe çevrilir.
      if (x.bolge?.trim()) { x.bolge = x.bolge.trim().toUpperCase(); if (!(await b.db.query(`SELECT 1 FROM hasar_bolgesi WHERE dosya_ref = $1 AND upper(bolge_kodu) = $2 UNION ALL SELECT 1 FROM bulgu WHERE dosya_ref = $1 AND upper(bolge_kodu) = $2 LIMIT 1`, [id, x.bolge])).rowCount) return y.code(400).send({ hata: `${n + 1}. satırdaki bölge kodu (${x.bolge}) dosyanın hasar haritasında veya bulgularında yoktur.` }); } else x.bolge = undefined;
    }
    return islem(async (c) => {
      const surum = (await c.query(`SELECT coalesce(max(surum), 0) + 1 n FROM kapsam_cetveli WHERE dosya_ref = $1`, [id])).rows[0].n;
      // YG-139: cetvelde yazılmadıysa onaylı İlk Kapsamın hariçleri ve varsayımları teklifin Kapsam Dışı ve Varsayımlar bölümüne aktarılır.
      const ik = (await c.query(`SELECT hariclar, varsayimlar FROM ilk_kapsam WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [id])).rows[0];
      const t = (await c.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref, dahil_haric, varsayimlar) VALUES ($1,$2,'Onayda',$3,$4,$5) RETURNING kimlik`, [id, surum, o.kullanici, g.dahilHaric?.trim() || ik?.hariclar || null, g.varsayimlar?.trim() || ik?.varsayimlar || null])).rows[0];
      for (const [n, x] of g.satirlar!.entries()) {
        const sr = (await c.query(`INSERT INTO kapsam_satiri (cetvel_ref, satir_kodu, bolge_kodu, kartela_kodu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, kabul_sinifi, gecici_onarim, kabul_olcutu, satir_turu, teknik_pay, olculemez, kalem_turu) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING kimlik`,
        [t.kimlik, x.kod?.trim() || `S${String(n + 1).padStart(3, '0')}`, x.bolge ?? null, x.kartela ?? null, !x.kartela, x.aciklama!.trim(), x.nitelik, x.bedel, x.miktar, x.birim!.trim(), x.kabul ?? null, Boolean(x.gecici), x.olcut!.trim(), x.tur ?? 'Ana Kapsam', Number(x.teknikPay) || 0, x.olculemez === true, (x.kalemTuru as KalemTuru | undefined) ?? kalemTuruTuret(x.nitelik, x.bedel)])).rows[0]; // KTR-2: tek Kalem Türü kayda yazılır
        // YG-662: katalogda bulunmayan geçici kalem katalog geliştirme kuyruğuna düşer; aynı dosyada aynı açıklama tek kayıttır.
        if (!x.kartela) await (await import('./kartela_oneri.js')).kuyrugaEkle(c, { dosya: id, satir: sr.kimlik, aciklama: x.aciklama!, birim: x.birim!.trim() }); // FKL-K6, DMO-5: yalnız gerçek kartela dışı kalem kuyruğa // FKL-K6: branş önerisi
      }
      await kartAc(c, { tur: 'Kapsam Cetveli', baslik: `${d.dosya_no}-MT01 · Kapsam ve Metraj Cetveli Rev.${surum}`, ozet: `${g.satirlar!.length} satır`, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Teknik Müdür')], nesneTuru: 'Kapsam Cetveli', nesneKimligi: t.kimlik });
      return { kimlik: t.kimlik, surum };
    });
  });

  // YG-1599: teklif cetvelden ve firma fiyatlarından oluşur. YG-178: LGM teklifi tek belge. F2a (CEO 25.12.2026): hazırlık ve oluşturma ortak işlevdedir (keşif paketi onayı da kullanır).
  s.post('/dosya/:id/teklif', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as TeklifGirdisi;
    const d = await dosyam(id, o.kullanici);
    if (!d) return yok(y);
    const kilit = await ekonomikKilitEngeli(b.db, id); if (kilit) return y.code(409).send({ hata: kilit });
    if (!(await roller(o.kullanici)).includes(TICARI)) return y.code(403).send({ hata: 'Müşteri teklifini Muhasebe ve Finans Uzmanı hazırlar.' });
    // F6a-K2 (CEO 28.12.2026, A): keşif paketli dosyada ek kapsamın Ek Fiyat Teklifi firmanın ek keşif paketiyle kendiliğinden oluşur; elle cetvelle ek teklif açılmaz.
    // Tek istisna: onaylı paketin teklifi kendiliğinden hazırlanamadıysa ("Teklifi Tamamla" görevi) aynı paketin firma teklifiyle hazırlanır. Paketsiz eski dosyada yol açıktır.
    if (g.ekTeklif && await (await import('./teklif_kesif.js')).onayliPaketVar(b.db, id)
      && !(g.firmaTeklifi && UUID.test(g.firmaTeklifi) && (await b.db.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 AND firma_teklifi_ref = $2 AND durum = 'Onaylandı' AND fiyat_teklifi_ref IS NULL`, [id, g.firmaTeklifi])).rowCount))
      return y.code(409).send({ hata: 'Bu dosya keşif paketiyle yürüyor; Ek Fiyat Teklifi elle hazırlanmaz. Ek kapsam için firmaya keşif iş emri verilmesini rica ederiz; firmanın ek keşif paketi onaylanınca Ek Teknik Rapor ve Ek Fiyat Teklifi kendiliğinden oluşur.' });
    // KŞF-1 (karar 113): keşif tamamlanmadan teklif hazırlanmaz (acil ilk tedbir ve onaylı ana teklifin Ek Fiyat Teklifi hariç).
    if (!g.acilTedbir && !g.ekTeklif) { const ke = await (await import('./dosya.js')).kesifTamamEngeli(b.db, id); if (ke) return y.code(409).send({ hata: `${ke} ${(await import('./dosya.js')).KESIFSIZ_IZIN_NOTU}` }); }
    const h = await teklifHazirligi(b.db, d, g);
    if ('engel' in h) { const { kod, ...ek } = h.engel; return y.code(kod).send(ek); }
    // DMO-4: elle yeni ana teklif açılmaz; açık ana teklif revizyonla güncellenir, onaylı ana teklifte ek kapsam Ek Fiyat Teklifidir.
    if (!g.ekTeklif && !g.acilTedbir) {
      const ac = await acikAnaTeklif(b.db, id, h.hazir.muhatap); if (ac) return y.code(409).send({ hata: `Bu dosyada açık ana teklif var: ${ac.teklif_no}; revizyon olarak güncelleyiniz.`, islem: 'Teklife Git', hedef: 'fiyat-teklifleri' });
      const ka = await kararliAnaTeklif(b.db, id, h.hazir.muhatap); if (ka) return y.code(409).send({ hata: `Bu dosyada onaylı ana teklif var: ${ka.teklif_no}; ek kapsam için Ek Fiyat Teklifi hazırlayınız.` });
    }
    return islem((c) => teklifOlustur(c, d, h.hazir, g, o.kullanici, { aktor: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }));
  });

  const teklifGetir = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const t = await teklifSatiri(b.db, id);
    return t && await dosyaErisimi(b.db, k, t.dosya_ref) ? t : undefined;
  };

  // LGM içi: firma maliyeti yalnız yetkili rollere (YG-296 dışa yansımaz).
  // U1-044 (K33): onay kartındaki "Teklifi Görüntüle" teklifin PDF'ini açar (önizleme; dosyaya kaydedilmez, doğrulama kodu taşımaz). Yalnız LGM, teklife erişimi olan.
  s.get('/teklif/:id/onizleme', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); if (!t) return yok(y);
    const { teklifTanim } = await import('./belge_uret.js'); const { pdfUret } = await import('./pdf.js');
    const v = await teklifTanim(b.db, t.kimlik, 'ÖNİZLEME', b.webAdresi);
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="${String(t.teklif_no ?? 'teklif').replace(/[^A-Za-z0-9-]/g, '')}-onizleme.pdf"`).send(await pdfUret(v.t));
  });
  s.get('/teklif/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    // FKL-K5: LGM teklif görünümünde kalem Ana / Alt / Tali Branş ve işlem olarak okunur.
    const kalemler = await (await import('./kalem_brans.js')).bransEkle(b.db, (await b.db.query(`SELECT * FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [t.kimlik])).rows);
    const r = await roller(o.kullanici);
    const maliyetGorur = r.some((x) => [TICARI, 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Muhasebe ve Finans Uzmanı'].includes(x));
    return { ...t, kalemler: kalemler.map((k) => (maliyetGorur ? k : { ...k, birim_maliyet_eur: undefined, firma_kalem_ref: undefined, tedarikci_kalem_ref: undefined })), uyarilar: await kartelaUyarilari(b.db, kalemler.map((k) => k.kartela_kodu).filter(Boolean)) };
  });

  s.get('/dosya/:id/teklifler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await dosyam(id, o.kullanici);
    if (!d) return yok(y);
    const cetveller = (await b.db.query(`SELECT c.kimlik, c.surum, c.durum, (SELECT count(*)::int FROM kapsam_satiri s WHERE s.cetvel_ref = c.kimlik) AS satir FROM kapsam_cetveli c WHERE c.dosya_ref = $1 ORDER BY c.surum DESC`, [id])).rows;
    const teklifler = (await b.db.query(`SELECT kimlik, teklif_no, surum_no, (statu NOT IN ('Karar', 'Yerine Geçti') AND EXISTS (SELECT 1 FROM kapsam_cetveli k WHERE k.kimlik = fiyat_teklifi.cetvel_ref AND k.durum <> 'Onaylı')) AS cetvel_eski,
        (EXISTS (SELECT 1 FROM kesif_paketi p JOIN kapsam_cetveli k ON k.kimlik = p.cetvel_ref AND k.durum = 'Onaylı' WHERE p.dosya_ref = fiyat_teklifi.dosya_ref AND p.durum = 'Onaylandı') OR EXISTS (SELECT 1 FROM firma_fiyat_teklifi x JOIN kapsam_cetveli k ON k.kimlik = x.cetvel_ref AND k.durum = 'Onaylı' WHERE x.dosya_ref = fiyat_teklifi.dosya_ref AND x.durum IN ('Gönderildi', 'Seçildi'))) AS cetvel_yenilenir, /* TST2-07 */ (SELECT a.teklif_no FROM fiyat_teklifi a WHERE a.kimlik = fiyat_teklifi.ana_teklif_ref) AS ana_teklif_no, teklif_turu, statu, karar, ara_toplam_eur, genel_toplam_eur, gecerlilik_bitis_tarihi::text, teklif_muhatabi, odeme_farki_ayri, odeme_vadesi, fatura_bilgisi /* Bölüm 4.3: Teklifi Tamamla ekranı dolu gelir */, bant_disi_onay_ref IS NOT NULL AS bant_onayli, EXISTS (SELECT 1 FROM fiyat_teklifi_kalemi x WHERE x.teklif_ref = fiyat_teklifi.kimlik AND x.bant_disi) AS bant_disi, (SELECT count(*)::int FROM fiyat_teklifi_kalemi x WHERE x.teklif_ref = fiyat_teklifi.kimlik AND x.alt_banda_tasindi) AS alt_banda, CASE WHEN statu = 'Karar' THEN (SELECT coalesce(sum(round(x.birim_maliyet_eur * x.miktar, 2)), 0) FROM fiyat_teklifi_kalemi x WHERE x.teklif_ref = fiyat_teklifi.kimlik AND x.onay_durumu = 'Onaylandı' AND x.bedel_turu <> 'Masraf') END AS firma_bedeli_eur, /* DMO-4: onarım iş emri bedeli */ (SELECT json_build_object('taraf', so.onaylayan_taraf, 'yetkili', so.onaylayan_yetkili, 'kanal', so.onay_kanali, 'zaman', so.onay_tarihi) FROM sigorta_onayi so WHERE so.teklif_ref = fiyat_teklifi.kimlik ORDER BY so.olusturma_zamani DESC LIMIT 1) AS onaylayan /* F2b: kim onayladı */ FROM fiyat_teklifi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`, [id])).rows;
    const firma = (await b.db.query(`SELECT f.kimlik, f.teklif_no, f.durum, f.toplam_eur, f.gecerlilik::text, (SELECT count(*)::int FROM firma_fiyat_kalemi x WHERE x.teklif_ref = f.kimlik AND x.aralik_disi) AS aralik_disi FROM firma_fiyat_teklifi f WHERE f.dosya_ref = $1 ORDER BY f.olusturma_zamani DESC`, [id])).rows;
    const isEmirleri = (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.is_emri_turu, e.statu, (e.is_emri_turu = 'KN' AND EXISTS (SELECT 1 FROM firma_teknik_raporu r WHERE r.is_emri_ref = e.kimlik) AND NOT EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.is_emri_ref = e.kimlik)) AS eski_akis, (e.is_emri_turu = 'KN' AND EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.is_emri_ref = e.kimlik)) AS paketli /* İZL-6: KOD-2 yalnız paketli keşif iş emri */, CASE WHEN e.statu = 'Taslak' THEN 'Taslak' WHEN e.statu IN ('İç Onayda', 'Kabul Bekliyor', 'Çekinceli') THEN 'Onay Bekliyor' WHEN e.statu = 'Başlangıç Kontrolünde' THEN 'Hazır' WHEN e.statu IN ('Aktif', 'Durduruldu') THEN 'Uygulamada' WHEN e.is_emri_turu = 'KN' AND e.statu = 'Tamamlandı' AND EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.is_emri_ref = e.kimlik AND p.durum = 'Onaylandı') THEN 'Keşif Paketi Onaylı' /* TST-06: keşif iş emri teknik kabul beklemez */ WHEN e.statu = 'Tamamlandı' AND e.teknik_kabul_sonucu IS NULL THEN 'Kontrol Bekliyor' WHEN e.statu = 'Tamamlandı' THEN 'Kabul' WHEN e.statu = 'Kapalı' THEN 'Kapalı' END AS paket_statusu, e.firma_yaniti, e.cekince_aciklamasi, e.ana_is_emri_ref, u.ticari_unvan AS firma, e.firma_bedeli_eur::float mali_limit, (SELECT f.teklif_muhatabi FROM fiyat_teklifi f WHERE f.kimlik = e.teklif_ref) namina /* YG-889 */, (SELECT count(*)::int FROM is_emri_limit_gecmisi l WHERE l.is_emri_ref = e.kimlik) limit_surumu /* YG-323 */, (SELECT json_build_object('kimlik', a.kimlik, 'oneri', a.oneri) FROM aski_is_karari a WHERE a.is_emri_ref = e.kimlik AND a.karar IS NULL) AS aski FROM is_emri e JOIN kurulus u ON u.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 ORDER BY e.olusturma_zamani`, [id])).rows;
    const zarfSapmalari = (await b.db.query(`SELECT s.kimlik, s.aciklama, e.is_emri_no FROM sapma_kaydi s JOIN is_emri e ON e.kimlik = s.is_emri_ref WHERE s.dosya_ref = $1 AND s.zarf_genisledi AND s.ek_is_emri_ref IS NULL ORDER BY s.olusturma_zamani`, [id])).rows; // YG-407
    // F6a-K2: paketli dosyada elle Ek Fiyat Teklifi yalnız kendiliğinden hazırlanamayan onaylı paketin firma teklifiyle açılır; paketsiz dosyada sınır yoktur (null).
    const elleEkFirma = await (await import('./teklif_kesif.js')).onayliPaketVar(b.db, id)
      ? (await b.db.query(`SELECT firma_teklifi_ref k FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Onaylandı' AND fiyat_teklifi_ref IS NULL`, [id])).rows.map((r) => r.k as string) : null;
    const isEmriVerir = await (await import('./dosya_rolu.js')).dosyaRolunuTasir(b.db, id, i.oturum!.kullanici, 'Teknik Müdür'); // İSE-1: iş emri formu (vekil ve ikiz görevli dahil)
    return { ozelNitelikler: (await ozelNitelikler(b.db, id)).l /* KTR-2 */, cetvelKilidi: await cetvelKilidi(b.db, id), cetveller, teklifler, firma, isEmirleri, zarfSapmalari, elleEkFirma, isEmriVerir, ekonomikKilit: !(await ekonomikKilitEngeli(b.db, id) === null) };
  });

  // YG-174: Muhasebe ve Finans Uzmanı gerekçeli indirim talebi açar; talep tutardan bağımsız GMY'ye çıkar, %5 üzeri GMY görüşüyle CEO'ya gider.
  s.post('/teklif/:id/indirim-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { oran?: number; gerekce?: string };
    if (!t) return yok(y);
    if (t.kilitli || t.statu !== 'Taslak') return y.code(409).send({ hata: 'İndirim talebi taslak teklifte açılır.' });
    if (!(await roller(o.kullanici)).includes('Muhasebe ve Finans Uzmanı')) return y.code(403).send({ hata: 'İndirim talebini Muhasebe ve Finans Uzmanı açar.' });
    if (!Number.isInteger(g.oran) || g.oran! < 1 || g.oran! > 10) return y.code(400).send({ hata: 'İndirim oranı %1–%10 arasında tam sayı olmalıdır.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İndirim gerekçesi zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'İndirim Talebi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu teklif için onay bekleyen indirim talebi vardır.' });
    if (!(await b.db.query(`UPDATE fiyat_teklifi SET indirim_talep_orani = $2, indirim_talep_gerekcesi = $3, indirim_talep_eden_ref = $4 WHERE kimlik = $1 AND statu = 'Taslak' AND NOT kilitli`, [t.kimlik, g.oran, g.gerekce.trim(), o.kullanici])).rowCount) return y.code(409).send({ hata: 'İndirim talebi taslak teklifte açılır.' }); // DNT-78
    const zincir = [await rolId(b.db, 'Genel Müdür Yardımcısı'), ...(g.oran! > 5 ? [await rolId(b.db, 'CEO')] : [])];
    await kartAc(b.db, { tur: 'İndirim Talebi', baslik: `${t.teklif_no} · %${g.oran} İndirim Talebi`, ozet: g.gerekce.trim(), hazirlayan: o.kullanici, zincir, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
    return { durum: 'Onaya Gönderildi', makam: g.oran! > 5 ? 'CEO' : 'Genel Müdür Yardımcısı' };
  });
  // YG-174: indirim yalnız GMY ve CEO ekranında; %1–%10 tam sayı; tutara bakmadan GMY'ye çıkar, %5 üstü GMY görüşüyle CEO.
  s.post('/teklif/:id/indirim', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { oran?: number; gerekce?: string };
    if (!t) return yok(y);
    if (t.kilitli) return y.code(409).send({ hata: 'Teklif kilitlidir.' });
    if (t.statu !== 'Taslak') return y.code(409).send({ hata: 'İndirim taslak teklife uygulanır; gönderilmiş teklifte yeni sürüm hazırlanır.' }); // DNT-18
    const r = await roller(o.kullanici);
    if (!r.includes('Genel Müdür Yardımcısı') && !r.includes('CEO')) return y.code(403).send({ hata: 'İndirimi yalnız Genel Müdür Yardımcısı ve CEO uygular.' });
    if (!Number.isInteger(g.oran) || g.oran! < 1 || g.oran! > 10) return y.code(400).send({ hata: 'İndirim oranı %1–%10 arasında tam sayı olmalıdır.' });
    if (g.oran! > 5 && !r.includes('CEO')) return y.code(403).send({ hata: '%5 üzeri indirim Genel Müdür Yardımcısı görüşüyle CEO onayındadır.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İndirim gerekçesi zorunludur.' });
    return islem(async (c) => { // DNT-18: indirim, KDV ve iz birlikte
      const kalem = (await c.query(`SELECT tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows;
      const top = toplamlar(kalem, g.oran!, Number(t.kesif_mahsubu_eur), Number(t.kdv_orani));
      await c.query(`UPDATE fiyat_teklifi SET indirim_orani = $2, indirim_gerekcesi = $3, indirim_tutari_eur = $4, kdv_tutari_eur = $5, genel_toplam_eur = $6, onay_limit_tutari_eur = $7, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak'`, [t.kimlik, g.oran, g.gerekce!.trim(), top.ind, top.kdv, top.genel, top.matrah]);
      const genelT = await teklifKdvUygula(c, t.kimlik);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teklif İndirimi', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { oran: g.oran, tutar: top.ind }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { indirim: top.ind, genelToplam: genelT };
    });
  });

  // YG-187: bant dışı kalem varsa önce TİD'in gerekçeli onayı.
  s.post('/teklif/:id/bant-onayi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Talebi teklifi hazırlayan açar.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    if (!(await b.db.query(`SELECT 1 FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND bant_disi LIMIT 1`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Bant dışı kalem yoktur.' });
    if (t.statu !== 'Taslak' || (await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Bant Dışı Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu teklif için bekleyen bant dışı onayı vardır veya teklif taslak değildir.' }); // DNT-18
    await kartAc(b.db, { tur: 'Bant Dışı Onayı', baslik: `${t.teklif_no} · Bant Dışı Kalem Onayı`, ozet: gerekce.trim(), hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Ticari İşler Direktörü')], nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
    return { durum: 'Onaya Gönderildi' };
  });

  // MSR-1, YG-182, YG-183, YG-331: tesisin kendi tarifesiyle fiyatladığı bedel kartelada yoktur; teklife belgesiyle, gerçek tutarıyla Masraf kalemi olarak yazılır. Fiyat kuralı uygulanmaz.
  s.post('/teklif/:id/masraf-kalemi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { aciklama?: string; nitelik?: string; tutar?: number; belge?: string; seyahat?: { km?: number; arac?: string } };
    if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Masraf kalemini teklifi hazırlayan ekler.' });
    if (t.statu !== 'Taslak') return y.code(409).send({ hata: 'Masraf kalemi taslak teklife eklenir.' });
    const kilit = await ekonomikKilitEngeli(b.db, t.dosya_ref); if (kilit) return y.code(409).send({ hata: kilit });
    if (!g.aciklama?.trim() || !(trSayi(g.tutar) > 0)) return y.code(400).send({ hata: 'Açıklama ve tutarı yazmanızı rica ederiz.' });
    // YG-1418: geçerli garantide yan masraf yat sahibine yazılmaz.
    if ((await b.db.query(`SELECT 1 FROM garanti_sikayet WHERE dosya_ref = $1 AND karar = 'Garanti' LIMIT 1`, [t.dosya_ref])).rowCount) return y.code(409).send({ hata: 'Geçerli garantide bu masraf yat sahibine yazılmaz; firma hakedişinden mahsup edilir.' });
    // YG-237: seyahat gerçek tutarla Masraf olur; tek yön 500 km üzeri uçak (ekonomi), 500 km ve altı karayolu.
    let seyahatEki = '';
    if (g.seyahat) {
      const km = Number(g.seyahat.km);
      if (!(km > 0)) return y.code(400).send({ hata: 'Seyahat mesafesini (km) yazınız.' });
      const kural = km > 500 ? 'Uçak (Ekonomi)' : 'Karayolu';
      if (g.seyahat.arac !== kural) return y.code(400).send({ hata: `${km.toLocaleString('tr-TR')} km yolculukta ulaşım ${kural} ile yapılır.` });
      seyahatEki = ` (Seyahat: ${kural}, ${km.toLocaleString('tr-TR')} km)`;
    }
    if (!g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: g.seyahat ? 'Bilet veya yol gideri belgesini eklemenizi rica ederiz.' : 'Tesis teklifi veya tarife belgesini eklemenizi rica ederiz.' });
    // YG-179, YG-1770: işin niteliği listeden zorunlu (varsayılan yazılmaz); belge bu dosyaya yüklenmiş olmalıdır.
    if (!NITELIK.includes(g.nitelik ?? '')) return y.code(400).send({ hata: `İşin niteliğini seçiniz: ${NITELIK.join(', ')}.` });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2::text`, [g.belge, t.dosya_ref])).rowCount) return y.code(400).send({ hata: 'Belge bu dosyaya yüklenmiş olmalıdır.' });
    return islem(async (c) => {
      const tutarE = R2(trSayi(g.tutar));
      // DNT-78: teklif satırı kilitlenip taslak olduğu yeniden denetlenir; onaya gönderilen teklife masraf eklenmez.
      if (!(await c.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 AND statu = 'Taslak' FOR UPDATE`, [t.kimlik])).rowCount) throw Object.assign(new Error('Masraf kalemi taslak teklife eklenir.'), { statusCode: 409 });
      const sira = (await c.query(`SELECT coalesce(max(sira_no), 0) + 1 n FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows[0].n;
      await c.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, bant_disi) VALUES ($1,$2,$3,$4,'Masraf',1,'adet',$5,$5,$5,false)`, [t.kimlik, sira, g.aciklama!.trim() + seyahatEki, g.nitelik, tutarE]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teklife Masraf Eklendi', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { aciklama: g.aciklama, tutar: tutarE, belge: g.belge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const kl = (await c.query(`SELECT tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows;
      const top = toplamlar(kl, t.indirim_orani === null ? null : Number(t.indirim_orani), Number(t.kesif_mahsubu_eur), Number(t.kdv_orani));
      await c.query(`UPDATE fiyat_teklifi SET ara_toplam_eur = $2, indirim_tutari_eur = $3, kdv_tutari_eur = $4, genel_toplam_eur = $5, onay_limit_tutari_eur = $6, guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik, top.ara, top.ind, top.kdv, top.genel, top.matrah]);
      const genelT = await teklifKdvUygula(c, t.kimlik);
      return { sira, araToplam: top.ara, genelToplam: genelT };
    });
  });

  // YG-212: ek teklif önceki onaylı toplam, bu ek ve yeni toplamı gösterir.
  s.get('/teklif/:id/ek-ozet', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    const once = Number((await b.db.query(`SELECT coalesce(sum(genel_toplam_eur), 0) n FROM fiyat_teklifi WHERE dosya_ref = $1 AND kimlik <> $2 AND statu = 'Karar' AND karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')`, [t.dosya_ref, t.kimlik])).rows[0].n);
    const bu = Number(t.genel_toplam_eur);
    return { oncekiOnayli: once, buEk: bu, yeniToplam: R2(once + bu) };
  });

  // YG-194, YG-1552, YG-214: kontroller tamamlanmadan onaya gönderilmez; son makam KDV hariç kümülatif toplama göre (YG-173).
  s.post('/teklif/:id/onaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Onaya teklifi hazırlayan gönderir.' });
    const e = await teklifOnayaEngeli(b.db, t); if (e) return y.code(409).send(e); // F2a (CEO 25.12.2026): kontroller ortak işlevde
    return islem((c) => teklifOnayaGonder(c, t, { aktor: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }));
  });
  // F2a (CEO 25.12.2026): kendiliğinden oluşan taslak teklifte ödeme vadesi ve fatura bilgisi teklifi hazırlayanca tamamlanır (YG-1552); boş bırakılan alan korunur.
  s.post('/teklif/:id/odeme-bilgisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { odemeVadesi?: string; faturaBilgisi?: string };
    if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Ödeme bilgisini teklifi hazırlayan girer.' });
    if (!g.odemeVadesi?.trim() && !g.faturaBilgisi?.trim()) return y.code(400).send({ hata: 'Ödeme vadesini veya fatura bilgisini yazınız.' });
    const r = await b.db.query(`UPDATE fiyat_teklifi SET odeme_vadesi = coalesce($2, odeme_vadesi), fatura_bilgisi = coalesce($3, fatura_bilgisi), guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak' AND NOT kilitli RETURNING odeme_vadesi, fatura_bilgisi`, [t.kimlik, g.odemeVadesi?.trim() || null, g.faturaBilgisi?.trim() || null]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Ödeme bilgisi taslak teklifte değiştirilir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teklif Ödeme Bilgisi', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, eski: { odemeVadesi: t.odeme_vadesi, faturaBilgisi: t.fatura_bilgisi }, yeni: r.rows[0], sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { odemeVadesi: r.rows[0].odeme_vadesi, faturaBilgisi: r.rows[0].fatura_bilgisi };
  });

  // YG-191: geçerlilik 15 gün, gönderimden başlar. Sigortalıda BLD-71 + BLD-37; bireyselde ONY-23 (YG-466), muvafakat kilidi (YG-103).
  s.post('/teklif/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici)) && !(await roller(o.kullanici)).includes(TICARI)) return y.code(403).send({ hata: 'Teklifi Dosya Sorumlusu veya Muhasebe ve Finans Uzmanı gönderir.' }); // DNT-112
    if (t.statu !== 'Onaylı') return y.code(409).send({ hata: 'Teklif iç onaydan geçmemiştir.' });
    { const ce = await cetvelDegistiEngeli(b.db, t.kimlik); if (ce) return y.code(409).send({ hata: ce }); } // YG-156
    if (t.vefat_isareti) return y.code(409).send({ hata: 'Vefat işaretli dosyada teklif gönderimi bekletilmektedir.' });
    const yde = await yatDegeriEngeli(b.db, t.dosya_ref); if (yde) return y.code(409).send({ hata: yde });
    const dil = dilKod(t.yazisma_dili);
    if (t.teklif_muhatabi !== 'Sigorta Şirketi' && await muvafakatKilidi(b.db, t.dosya_ref)) return y.code(409).send({ hata: 'Teklif onayı için Lehtar muvafakati bekleniyor.', islem: 'Muvafakat Belgesini Seç', hedef: 'lm-b' });
    const gun = await parametre(b.db, 'teklif_gecerlilik_gun');
    // K-241: sigortaya giden teklif ikinci teyide kadar gönderilmiş sayılmaz; portala düşmez, süre başlamaz.
    if (t.teklif_muhatabi === 'Sigorta Şirketi') return islem(async (c) => {
      const sg = (await c.query(`SELECT s.sigorta_hasar_dosya_no, s.sigortaci_adi, p.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [t.dosya_ref])).rows[0];
      // YG-443: sigorta şirketi portal kullanmak zorunda değildir; e-posta da portal kullanıcısı da yoksa teklif kimseye ulaşmaz.
      if (!sg?.eposta && !(await c.query(`SELECT 1 FROM sigorta_kullanici WHERE lower(sigortaci_adi) = lower($1) LIMIT 1`, [sg?.sigortaci_adi ?? ''])).rowCount) throw Object.assign(new Error('Sigorta şirketinin e-posta adresi bekleniyor; dosya ayrıntısından girilmesini rica ederiz.'), { statusCode: 409 });
      const son = await isGunuSonu(c, new Date(), await parametre(c, 'sigorta_karar_is_gunu'));
      const gonderim = await sigortayaHazirla(c, { dosya: t.dosya_ref, tur: 'Fiyat Teklifi', nesne: t.kimlik, alici: sg?.eposta ?? null, konu: `${t.dosya_no} ${t.teklif_turu === 'Ek Fiyat Teklifi' ? 'Ek Fiyat Teklifi' : 'Teklif'}` /* T3-144: ek teklifin konusu ve teyit kartı başlığı */, metin: await bld71(c, t, sg, son), acil: true, sorumlu: o.kullanici, veri: { alicilar: ['Sigorta', ...((await dosyaEksperleri(c, t.dosya_ref)).length ? ['Eksper'] : [])] } }); // AÇ-6: kart başlığında alıcılar (teklif eksperine de gider, F2b)
      // SDL-K1: adres varsa teklif kendiliğinden gider (durum Gönderildi); adres yoksa çift teyit bekler.
      return { durum: (await c.query(`SELECT durum FROM sigorta_gonderim WHERE kimlik = $1`, [gonderim])).rows[0]?.durum === 'Gönderildi' ? 'Gönderildi' : 'Teyit Bekliyor', gonderim };
    });
    // YG-204: yeniden değerlendirme sürerken aynı kalemler yat sahibine ayrıca sunulmaz; aynı iş iki kez onaylanmasın.
    if ((await b.db.query(`SELECT 1 FROM yeniden_degerlendirme WHERE dosya_ref = $1 AND durum = 'Gönderildi' LIMIT 1`, [t.dosya_ref])).rowCount) return y.code(409).send({ hata: 'Sigorta şirketinin yeniden değerlendirme yanıtı bekleniyor.' });
    return islem(async (c) => {
      const gb = (await c.query(`UPDATE fiyat_teklifi SET statu = 'Gönderildi', gonderim_zamani = now(), gecerlilik_bitis_tarihi = (now() AT TIME ZONE 'Europe/Istanbul')::date + $2::int, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Onaylı' RETURNING gecerlilik_bitis_tarihi::text b`, [t.kimlik, gun])).rows[0];
      if (!gb) throw Object.assign(new Error('Teklif bu arada başka bir işlemle değişti; sayfayı yenileyiniz.'), { statusCode: 409 }); // DNT-19: çift gönderim
      const bit = gb.b as string;
      await sureBitir(c, { tur: 'Teklif', dosya: t.dosya_ref }); await sureBitir(c, { tur: 'Keşiften Teklife', dosya: t.dosya_ref }); // YG-199, YG-043 (DNT-16: ikinci çağrı yorumda kalmıştı)
      const sahip = (await c.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
      const alan = { ...SIFIRLA_YAT(t), 'bağlantı': b.webAdresi, link: b.webAdresi };
      if (!sahip) throw Object.assign(new Error('Yat sahibinin iletişim bilgisi kayıtlı değildir.'), { statusCode: 409 });
      // YG-206: sigortaca onaylanmayan kalemlerin teklifi ONY-26 ile onaylanır.
      const anaSigorta = t.ana_teklif_ref ? (await c.query(`SELECT teklif_muhatabi FROM fiyat_teklifi WHERE kimlik = $1`, [t.ana_teklif_ref])).rows[0]?.teklif_muhatabi === 'Sigorta Şirketi' : false;
      const ekTeklif = !anaSigorta && Boolean(t.ana_teklif_ref) && t.teklif_turu === 'Ek Fiyat Teklifi'; // D-042, D-062: ek teklif ONY-25
      const onyKod = anaSigorta ? 'ONY-26' : ekTeklif ? 'ONY-25' : 'ONY-23';
      if (t.musteri_turu === 'Bireysel Müşteri') await belgeUret(c, { tur: 'Ön Bilgilendirme Formu', nesne: t.kimlik, dosya: t.dosya_ref }); // YG-618, YG-619
      const s0 = (await c.query(`SELECT metin FROM sablon_metni WHERE kod = $2 AND dil = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [dil, onyKod])).rows[0];
      const { kutular } = kutuAyikla(s0.metin);
      const toplam = tutar(Number(t.genel_toplam_eur), dil);
      const bag: Record<string, string> = { ...alan, 'Teklif No / Sürüm': `${t.teklif_no} Rev.${t.surum_no}`, 'Quotation No / Version': `${t.teklif_no} Rev.${t.surum_no}`, tutar: toplam, amount: toplam };
      if (ekTeklif) { // önceki onaylı toplam: dosyada kararı onaylı tekliflerin KDV dahil toplamı
        const once = Number((await c.query(`SELECT coalesce(sum(genel_toplam_eur), 0) n FROM fiyat_teklifi WHERE dosya_ref = $1 AND kimlik <> $2 AND statu = 'Karar' AND karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')`, [t.dosya_ref, t.kimlik])).rows[0].n);
        const on = tutar(once, dil); const yeni = tutar(once + Number(t.genel_toplam_eur), dil);
        Object.assign(bag, { 'ek tutar': toplam, 'additional amount': toplam, 'önceki toplam': on, 'previous total': on, 'yeni toplam': yeni, 'new total': yeni });
      }
      await belgeUret(c, { tur: 'Fiyat Teklifi', nesne: t.kimlik, dosya: t.dosya_ref });
      await onayTalebiAc(c, { dosya: t.dosya_ref, ony: onyKod, dil, alanlar: bag, baslikAlanlari: SIFIRLA_YAT(t), kutular: kutular.map((k, n) => ({ ad: doldur(k, bag), zorunlu: n === 0 })), tutar: Number(t.genel_toplam_eur), taraf: sahip.kimlik, kullanici: sahip.kullanici_ref, aliciAd: sahip.kisi_adi_soyadi, telefon: sahip.telefon, eposta: sahip.eposta, belgeAdi: `Fiyat Teklifi ${t.teklif_no}`, hazirlayan: o.kullanici, sigortaHatirlat: t.teklif_muhatabi === 'Yat Sahibi' || t.teklif_muhatabi === 'Kurumsal Müşteri', webAdresi: b.webAdresi, gun, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
      await onayAsamasinaGec(c, t.dosya_ref, o.kullanici); // F2b: gönderimle dosya Onay aşamasına kendiliğinden geçer
      return { durum: 'Gönderildi', gecerlilik: bit };
    });
  });

  // YG-205, YG-219, YG-1464: sigorta kararı; kanal yalnız tanımlı kanallar. Kısmi onayda kalem silinmez, işaretlenir; onaylanmayanlardan yat sahibine ayrı teklif. Sonuç BLD-38 / BLD-39.
  s.post('/teklif/:id/sigorta-karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    const g = (i.body ?? {}) as { karar?: string; kanal?: string; yetkili?: string; belge?: string; gonderen?: string; onaylananSiralar?: number[]; gelis?: string; gecikmeGerekcesi?: string; sart?: string; taraf?: string };
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici)) && !(await roller(o.kullanici)).includes(TICARI)) return y.code(403).send({ hata: 'Sigorta kararını Dosya Sorumlusu veya Muhasebe ve Finans Uzmanı kaydeder.' }); // DNT-112
    if (t.teklif_muhatabi !== 'Sigorta Şirketi' || t.statu !== 'Gönderildi') return y.code(409).send({ hata: 'Sigorta kararı gönderilmiş tekliflere girilir.' });
    // YG-154: karar seçenekleri LST_ONAY_KARARI sözlüğündendir; Beklemede karar değil işarettir.
    if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_ONAY_KARARI' AND deger = $1`, [g.karar ?? ''])).rowCount) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (['Koşullu Onay', 'Sınırlı Yetki'].includes(g.karar!) && !g.sart?.trim()) return y.code(400).send({ hata: g.karar === 'Koşullu Onay' ? 'Onayın şartını yazınız.' : 'İzin verilen ön veya koruyucu işlemi yazınız.' });
    if (g.karar === 'Sınırlı Yetki' && !g.onaylananSiralar?.length) return y.code(400).send({ hata: 'İzin verilen kalemleri seçiniz.' });
    // YG-455: yazılı onay geliş zamanından itibaren 8 saat içinde kaydedilir; aşımda gecikme gerekçesi zorunludur.
    const gelis = g.gelis ? new Date(g.gelis) : null;
    if (gelis && (Number.isNaN(gelis.getTime()) || gelis.getTime() > Date.now() + 60_000)) return y.code(400).send({ hata: 'Onayın geliş zamanı geçersizdir.' });
    if (gelis && Date.now() - gelis.getTime() > 8 * 3_600_000 && !g.gecikmeGerekcesi?.trim()) return y.code(409).send({ hata: 'Onay geldikten sonra 8 saat geçmiştir; kayıt gecikmesinin gerekçesini yazmanızı rica ederiz.' });
    if (!['YATONET 360', 'KEP', 'E-imza', 'Sözleşmede Tanımlı Kurumsal E-posta'].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Telefon ve WhatsApp onay kanalı sayılmaz; tanımlı kanalı seçiniz.' }); // YG-218, YG-221
    if (g.kanal === 'YATONET 360') return y.code(400).send({ hata: 'YATONET 360 onayını sigorta kullanıcısı portaldan verir; burada yazılı onay belgesi girilir.' }); // YG-449
    // F2b (CEO 26.12.2026, OMG-3 A): yazılı onayı sigorta şirketi veya dosyanın eksperi vermiş olabilir; onaylayan taraf seçilir (varsayılan Sigorta Şirketi).
    const taraf = g.taraf === undefined || g.taraf === '' ? 'Sigorta Şirketi' : g.taraf;
    if (!['Sigorta Şirketi', 'Eksper'].includes(taraf)) return y.code(400).send({ hata: 'Onaylayan tarafı seçiniz: Sigorta Şirketi veya Eksper.' });
    if (!g.yetkili?.trim()) return y.code(400).send({ hata: taraf === 'Eksper' ? 'Onaylayan eksperin adını yazınız.' : 'Onaylayan yetkiliyi yazınız.' });
    if (taraf === 'Sigorta Şirketi') { // YG-1379: yetkili Ek-3 / Ek-2 listesinden seçilir; listede yoksa "Diğer" ve açıklama zorunludur.
      const l = await (await import('./sigorta_ek2.js')).onayYetkilileri(b.db, t.dosya_ref);
      if (l.length && g.yetkili.trim() === 'Diğer') { if (!(g as { yetkiliAciklama?: string }).yetkiliAciklama?.trim()) return y.code(400).send({ hata: 'Diğer seçildiğinde onaylayan yetkilinin adını ve görevini açıklama alanına yazınız.' }); g.yetkili = `Diğer: ${(g as { yetkiliAciklama?: string }).yetkiliAciklama!.trim()}`; }
      else if (l.length && /^Diğer:/.test(g.yetkili.trim())) { if (g.yetkili.trim().replace(/^Diğer:\s*/, '').length < 3) return y.code(400).send({ hata: 'Diğer seçildiğinde onaylayan yetkilinin adını ve görevini yazınız.' }); }
      else if (l.length && !l.some((x) => x.ad === g.yetkili!.trim())) return y.code(400).send({ hata: 'Onaylayan yetkiliyi Ek-2 / Ek-3 listesinden seçiniz; listede yoksa Diğer seçip açıklama yazınız.' });
    }
    if (!(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Onay belgesini dosyaya yükleyip seçiniz.' }); // DNT-19: belge bu dosyanın olmalı
    if (g.karar === 'Kısmi Onay' && !g.onaylananSiralar?.length) return y.code(400).send({ hata: 'Onaylanan kalemleri seçiniz.' });
    const kilitle = async (c: PoolClient) => { if ((await c.query(`SELECT statu FROM fiyat_teklifi WHERE kimlik = $1 FOR UPDATE`, [t.kimlik])).rows[0]?.statu !== 'Gönderildi') throw Object.assign(new Error('Teklif bu arada başka bir işlemle değişti; sayfayı yenileyiniz.'), { statusCode: 409 }); }; // DNT-19
    const dil = dilKod(t.yazisma_dili);
    if (g.karar === 'Sınırlı Yetki') return islem(async (c) => {
      await kilitle(c);
      // YG-154: Sınırlı Yetki esas onarımı başlatmaz; teklif onay beklemeye devam eder, yalnız seçilen ön/koruyucu işlem kalemleri yürütülebilir.
      const siralar = (await c.query(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND sira_no = ANY($2::int[])`, [t.kimlik, g.onaylananSiralar])).rows.map((r) => r.sira_no as number);
      if (siralar.length !== new Set(g.onaylananSiralar).size) throw Object.assign(new Error('Kalem bulunamadı.'), { statusCode: 400 });
      const tut = R2((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND sira_no = ANY($2::int[])`, [t.kimlik, siralar])).rows[0].t);
      await c.query(`INSERT INTO sigorta_onayi (dosya_ref, teklif_ref, karar, onaylanan_tutar_eur, onay_kanali, onay_tarihi, onay_belgesi_ref, gonderen_eposta, onaylayan_yetkili, kaydi_yapan_ref, sart, izinli_siralar, onaylayan_taraf) VALUES ($1,$2,'Sınırlı Yetki',$3,$4,now(),$5,$6,$7,$8,$9,$10,$11)`, [t.dosya_ref, t.kimlik, tut, g.kanal, g.belge, g.gonderen?.trim() || null, g.yetkili!.trim(), o.kullanici, g.sart!.trim(), siralar, taraf]);
      const ds = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.dosya_sorumlusu_ref ?? t.hazirlayan_ref;
      await kartAc(c, { tur: 'Sınırlı Yetki', kategori: 'gorev', baslik: `${t.dosya_no} · Sigorta Sınırlı Yetki: Yalnız Ön/Koruyucu İşlem`, ozet: `${g.sart!.trim()} · Kalemler: ${siralar.join(', ')} · Esas onarım için sigorta kararı beklenir`.slice(0, 400), oncelik: 'Yüksek', sahipKullanici: ds, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Kararı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { karar: 'Sınırlı Yetki', kalemler: siralar, tutar: tut }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Sınırlı Yetki', onaylananTutar: tut, ekTeklif: null };
    });
    return islem(async (c) => {
      await kilitle(c);
      const kalemler = (await c.query(`SELECT * FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [t.kimlik])).rows;
      if (g.karar === 'Kısmi Onay' && g.onaylananSiralar!.some((n) => !kalemler.some((k) => k.sira_no === n))) throw Object.assign(new Error('Onaylanan kalem teklifte bulunamadı.'), { statusCode: 400 }); // DNT-19
      // DNT-26: tam ve koşullu onay ana kapsamı onaylar; opsiyon, koşullu ve alternatif satır yalnız açıkça seçilirse onaylanır (aksi halde proforma onaylı toplamı aşardı).
      const onayli = g.karar === 'Tam Onay' || g.karar === 'Koşullu Onay' ? kalemler.filter((k) => !k.opsiyon).map((k) => k.sira_no as number) : g.karar === 'Kısmi Onay' ? g.onaylananSiralar! : [];
      for (const k of kalemler) await c.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = $2 WHERE kimlik = $1`, [k.kimlik, onayli.includes(k.sira_no) ? 'Onaylandı' : 'Onaylanmadı']);
      const tutarOnay = R2(kalemler.filter((k) => onayli.includes(k.sira_no)).reduce((a, k) => a + Number(k.tutar_eur), 0));
      if (g.kanal === KURUMSAL_EPOSTA && taraf === 'Sigorta Şirketi') { const h = await ek2Engeli(c, t.dosya_ref, g.gonderen, tutarOnay, o.kullanici); if (h) throw Object.assign(new Error(h), { statusCode: g.gonderen ? 409 : 400 }); } // YG-219
      await c.query(`INSERT INTO sigorta_onayi (dosya_ref, teklif_ref, karar, onaylanan_tutar_eur, onay_kanali, onay_tarihi, onay_belgesi_ref, gonderen_eposta, onaylayan_yetkili, kaydi_yapan_ref, sart, onaylayan_taraf) VALUES ($1,$2,$3,$4,$5,now(),$6,$9,$7,$8,$10,$11)`, [t.dosya_ref, t.kimlik, g.karar, tutarOnay, g.kanal, g.belge ?? null, g.yetkili!.trim(), o.kullanici, g.gonderen?.trim() || null, g.karar === 'Koşullu Onay' ? g.sart!.trim() : null, taraf]);
      if (gelis) await c.query(`UPDATE sigorta_onayi SET gelis_zamani = $2, kayit_gecikme_gerekcesi = $3 WHERE kimlik = (SELECT kimlik FROM sigorta_onayi WHERE teklif_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1)`, [t.kimlik, gelis, g.gecikmeGerekcesi?.trim() || null]); // YG-455
      await c.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = $2, karar_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik, g.karar]);
      await digerAnaTeklifleriKapat(c, t.kimlik, o.kullanici); // DMO-4
      await ekTeklifSuresiUygula(c, t.kimlik, o.kullanici); // SÜ-2
      if (g.karar === 'Tam Onay' || g.karar === 'Kısmi Onay') await (await import('./belge_uret.js')).sigortaOnayBelgesiUret(c, t.kimlik); // YG-1569
      if (g.karar !== 'Ret') await (await import('./firma_onarim.js')).ekIsEmriHazirla(c, t.kimlik, o.kullanici); // T3-102
      if (g.karar === 'Tam Onay' || g.karar === 'Kısmi Onay') {
        if (t.dosya_statu === 'Aktif' && t.dosya_asama !== 'Uygulama') await statuYaz(c, { kimlik: t.dosya_ref, statu: 'Aktif', asama: t.dosya_asama }, { statu: 'Aktif', asama: 'Uygulama' }, `Sigorta kararı: ${g.karar}`, o.kullanici, 'Operasyon Müdürü');
      }
      const sahip = (await c.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
      const alan = { ...SIFIRLA_YAT(t), 'bağlantı': b.webAdresi, link: b.webAdresi };
      // YG-154: Koşullu Onayda uygulama şart doğrulanınca başlar.
      if (g.karar === 'Koşullu Onay') {
        const ds = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.dosya_sorumlusu_ref ?? t.hazirlayan_ref;
        await kartAc(c, { tur: 'Koşullu Onay Şartı', kategori: 'gorev', baslik: `${t.dosya_no} · Sigorta Koşullu Onayı: Şartı Doğrulayınız`, ozet: g.sart!.trim().slice(0, 400), oncelik: 'Yüksek', sahipKullanici: ds, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
      }
      if (sahip && g.karar === 'Tam Onay') await yatTarafinaYaz(c, { olay: `bld38:${t.kimlik}`, kod: 'BLD-38', dil, konu: `${t.dosya_no} Bilgilendirme`, telefon: sahip.telefon, eposta: sahip.eposta, alanlar: alan });
      let ekTeklif: string | null = null;
      if (sahip && g.karar === 'Kısmi Onay') {
        await yatTarafinaYaz(c, { olay: `bld39:${t.kimlik}`, kod: 'BLD-39', dil, konu: `${t.dosya_no} Bilgilendirme`, telefon: sahip.telefon, eposta: sahip.eposta, alanlar: alan });
        await kartAc(c, { tur: 'Fiyat Teklifi Hazırla', baslik: `${t.dosya_no} · Onaylanmayan Kalemler (Sigorta) İçin Teklif`, ozet: `${kalemler.length - onayli.length} kalem`, kategori: 'islem', sahipKullanici: t.hazirlayan_ref, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
        ekTeklif = 'gerekli';
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Kararı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { karar: g.karar, tutar: tutarOnay, onaylayan: taraf }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: g.karar, onaylananTutar: tutarOnay, ekTeklif, onaylayan: taraf };
    });
  });

  // YG-154: Koşullu Onayın şartını Dosya Sorumlusu kanıtla doğrular; dosya Uygulama aşamasına geçer ve yat sahibi tam onay bildirimini (BLD-38) alır.
  // YG-220: yat sahibinin sistem erişimi yoksa karar ıslak imzalı taranmış teklifle kaydedilir; telefonla verilen onay seçeneği yoktur.
  s.post('/teklif/:id/islak-imza', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { karar?: string; belge?: string; gerekce?: string; imzaTarihi?: string; erkenIfa?: boolean };
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Islak imzalı kararı Dosya Sorumlusu kaydeder.' });
    if (t.statu !== 'Gönderildi' || t.teklif_muhatabi === 'Sigorta Şirketi') return y.code(409).send({ hata: 'Yat sahibine gönderilmiş ve karar bekleyen teklif bulunmamaktadır.' });
    const on = (await b.db.query(`SELECT kimlik, gosterim_zamani FROM onay_talebi WHERE ony_kod = 'ONY-23' AND nesne_kimligi = $1::text AND durum = 'Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [t.kimlik])).rows[0];
    if (!on) return y.code(409).send({ hata: 'Bekleyen yat sahibi onay talebi bulunmamaktadır.' });
    if (!['Onaylandı', 'Reddedildi'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Yat sahibinin sisteme erişememe nedenini yazınız.' });
    const zaman = g.imzaTarihi ? new Date(g.imzaTarihi) : null;
    if (!zaman || Number.isNaN(zaman.getTime()) || zaman > new Date() || zaman < new Date(t.gonderim_zamani ?? 0)) return y.code(400).send({ hata: 'İmza tarihini girmenizi rica ederiz; tarih teklifin gönderiminden sonra ve bugün veya geçmiş bir tarih olmalıdır.' });
    if (!(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Islak imzalı taranmış teklifi dosyaya yükleyip seçiniz.' });
    if (await bilgiBelgesiMi(b.db, g.belge!)) return y.code(409).send({ hata: BILGI_HATA });
    return islem(async (c) => {
      await onayTalebiGuncelle(c, { kimlik: on.kimlik, durum: 'Bekliyor' }, { durum: 'İptal' }); // DNT-78: yanıtlanmış portal onayı İptal'e çevrilmez
      await c.query(`UPDATE fiyat_teklifi SET onay_kanali = 'Islak İmza', islak_imza_belge_ref = $2, islak_imza_gerekcesi = $3, islak_imza_kaydeden_ref = $4 WHERE kimlik = $1`, [t.kimlik, g.belge, g.gerekce!.trim(), o.kullanici]);
      await yatSahibiTeklifKarari(c, t.kimlik, g.karar === 'Onaylandı', { zaman, erken: g.erkenIfa === true, gosterim: on.gosterim_zamani ?? zaman, yapan: o.kullanici, kanal: 'Islak İmza' });
      if (g.karar === 'Onaylandı') await (await import('./vergi.js')).damgaVergisiGorevi(c, { dosya: t.dosya_ref, belge: `${t.teklif_no} ıslak imzalı teklif kabulü`, tutarEur: Number(t.onay_limit_tutari_eur ?? t.ara_toplam_eur ?? 0), nesneTuru: 'Teklif', nesneKimligi: t.kimlik }); // MC-8
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teklif Kararı – Islak İmza', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { karar: g.karar, belge: g.belge, gerekce: g.gerekce, imzaTarihi: g.imzaTarihi, erkenIfa: g.erkenIfa === true }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true };
    });
  });

  s.post('/teklif/:id/sart-dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { belge?: string };
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Şartı Dosya Sorumlusu doğrular.' });
    const so = (await b.db.query(`SELECT kimlik FROM sigorta_onayi WHERE teklif_ref = $1 AND karar = 'Koşullu Onay' AND sart_dogrulama_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [t.kimlik])).rows[0];
    if (t.statu !== 'Karar' || t.karar !== 'Koşullu Onay' || !so) return y.code(409).send({ hata: 'Doğrulanacak koşullu onay yoktur.' });
    if (!(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Şartın sağlandığını gösteren belgeyi dosyaya yükleyip seçiniz.' });
    return islem(async (c) => {
      await c.query(`UPDATE sigorta_onayi SET sart_dogrulama_zamani = now(), sart_dogrulayan_ref = $2, sart_dogrulama_belgesi_ref = $3 WHERE kimlik = $1`, [so.kimlik, o.kullanici, g.belge]);
      if (t.dosya_statu === 'Aktif' && t.dosya_asama !== 'Uygulama') await statuYaz(c, { kimlik: t.dosya_ref, statu: 'Aktif', asama: t.dosya_asama }, { statu: 'Aktif', asama: 'Uygulama' }, 'Sigorta koşullu onayının şartı doğrulandı', o.kullanici, 'Operasyon Müdürü');
      await kartlariKapat(c, { tur: 'Koşullu Onay Şartı', nesne: t.kimlik, durumDisi: ['Tamamlandı', 'İptal'] });
      const sahip = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
      if (sahip) await yatTarafinaYaz(c, { olay: `bld38:${t.kimlik}`, kod: 'BLD-38', dil: dilKod(t.yazisma_dili), konu: `${t.dosya_no} Bilgilendirme`, telefon: sahip.telefon, eposta: sahip.eposta, alanlar: { ...SIFIRLA_YAT(t), 'bağlantı': b.webAdresi, link: b.webAdresi } });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Koşullu Onay Şartı Doğrulandı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { belge: g.belge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true };
    });
  });

  const dsMi = async (dosya: string, k: string) => { const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; return d?.dosya_sorumlusu_ref === k || d?.yedek_sorumlu_ref === k; };
  const dosyaBelgesi = async (belge: string | undefined, dosya: string) => Boolean(belge && UUID.test(belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi::text = $2`, [belge, dosya])).rowCount);
  const karsilastirma = async (t: { kimlik: string }) => {
    const { rows } = await b.db.query(`SELECT k.sira_no, k.aciklama, k.tutar_eur, k.onay_durumu, e.eksper_tutar_eur, e.eksper_notu, (SELECT y.durum FROM yeniden_degerlendirme_kalemi m JOIN yeniden_degerlendirme y ON y.kimlik = m.talep_ref WHERE m.kalem_ref = k.kimlik ORDER BY y.olusturma_zamani DESC LIMIT 1) AS yd FROM fiyat_teklifi_kalemi k LEFT JOIN eksper_karsilastirma e ON e.kalem_ref = k.kimlik WHERE k.teklif_ref = $1 ORDER BY k.sira_no`, [t.kimlik]);
    const satirlar = rows.map((r) => { const ek = r.eksper_tutar_eur === null ? null : Number(r.eksper_tutar_eur); const te = Number(r.tutar_eur); return { sira: r.sira_no as number, aciklama: r.aciklama as string, teklif: te, eksper: ek, fark: ek === null ? null : R2(te - ek), not: r.eksper_notu as string | null, onay: r.onay_durumu as string | null, yd: r.yd as string | null }; });
    const girilen = satirlar.filter((x) => x.eksper !== null);
    const talep = (await b.db.query(`SELECT y.kimlik, y.durum FROM yeniden_degerlendirme y WHERE y.teklif_ref = $1 AND y.durum = 'Gönderildi' ORDER BY y.olusturma_zamani DESC LIMIT 1`, [t.kimlik])).rows[0] ?? null;
    const kosullar = (await b.db.query(`SELECT karar, sart, izinli_siralar, onay_tarihi, sart_dogrulama_zamani FROM sigorta_onayi WHERE teklif_ref = $1 AND karar IN ('Koşullu Onay', 'Sınırlı Yetki') ORDER BY olusturma_zamani`, [t.kimlik])).rows; // YG-154
    return { satirlar, toplam: { teklif: R2(satirlar.reduce((a, x) => a + x.teklif, 0)), eksper: R2(girilen.reduce((a, x) => a + x.eksper!, 0)), fark: R2(girilen.reduce((a, x) => a + x.fark!, 0)), girilen: girilen.length }, talep, kosullar };
  };
  // YG-203: eksper raporu dosyaya yüklenir, tutarları Dosya Sorumlusu kalem kalem girer; maliyet görünmez.
  s.get('/teklif/:id/eksper-karsilastirma', oturumlu, async (i, y) => {
    const t = await teklifGetir((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!t) return yok(y);
    // YK-1: eksper tutarı girişi, şart doğrulama ve yeniden değerlendirme alanları kayıt uçlarıyla aynı denetimle (Dosya Sorumlusu veya Yedek Sorumlu) gösterilir.
    return { ...(await karsilastirma(t)), dosyaSorumlusu: await dsMi(t.dosya_ref, i.oturum!.kullanici) };
  });
  s.post('/teklif/:id/eksper-karsilastirma', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { belge?: string; satirlar?: { sira?: number; tutar?: number; not?: string }[] };
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Eksper raporu tutarlarını Dosya Sorumlusu girer.' });
    if (!(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Eksper raporunu dosyaya yüklemenizi rica ederiz.' });
    if (!g.satirlar?.length || g.satirlar.some((x) => typeof x.tutar !== 'number' || !(x.tutar >= 0))) return y.code(400).send({ hata: 'Eksper tutarını girmenizi rica ederiz.' });
    return islem(async (c) => {
      const kl = (await c.query(`SELECT kimlik, sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows;
      for (const x of g.satirlar!) {
        const k = kl.find((r) => r.sira_no === x.sira);
        if (!k) throw Object.assign(new Error('Kalem bulunamadı.'), { statusCode: 400 });
        await c.query(`INSERT INTO eksper_karsilastirma (kalem_ref, teklif_ref, eksper_tutar_eur, eksper_notu, belge_ref, giren_ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (kalem_ref) DO UPDATE SET eksper_tutar_eur = EXCLUDED.eksper_tutar_eur, eksper_notu = EXCLUDED.eksper_notu, belge_ref = EXCLUDED.belge_ref, giren_ref = EXCLUDED.giren_ref, zaman = now()`, [k.kimlik, t.kimlik, x.tutar, x.not?.trim() || null, g.belge, o.kullanici]);
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper Karşılaştırması', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true };
    });
  });
  // YG-204: teknik gerekçesi olan onaylanmayan kalem için bir kez; K-241 ikili teyidiyle gider. Dışa giden metne teminat yazılmaz.
  s.post('/teklif/:id/yeniden-degerlendirme', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { siralar?: number[]; gerekce?: string };
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Yeniden değerlendirmeyi Dosya Sorumlusu ister.' });
    if (t.teklif_muhatabi !== 'Sigorta Şirketi' || t.statu !== 'Karar' || !['Kısmi Onay', 'Ret'].includes(t.karar)) return y.code(409).send({ hata: 'Yeniden değerlendirme, kısmi onaylanan veya reddedilen sigorta tekliflerinde istenir.' });
    const gerekce = g.gerekce?.trim();
    if (!gerekce || !g.siralar?.length) return y.code(400).send({ hata: 'Kalemleri seçmenizi ve teknik gerekçeyi yazmanızı rica ederiz.' });
    if (/teminat|muafiyet|sigorta kapsam|poliçe kapsam/i.test(gerekce)) return y.code(400).send({ hata: 'Gerekçenin yalnız teknik bilgi içermesini rica ederiz.' });
    return islem(async (c) => {
      const kl = (await c.query(`SELECT kimlik, sira_no, aciklama, onay_durumu FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND sira_no = ANY($2::int[]) ORDER BY sira_no`, [t.kimlik, g.siralar])).rows;
      if (kl.length !== g.siralar!.length || kl.some((k) => k.onay_durumu !== 'Onaylanmadı')) throw Object.assign(new Error('Yalnız onaylanmayan kalemler için istenir.'), { statusCode: 400 });
      const once = await c.query(`SELECT 1 FROM yeniden_degerlendirme_kalemi m JOIN yeniden_degerlendirme r ON r.kimlik = m.talep_ref WHERE m.kalem_ref = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM sigorta_gonderim s WHERE s.tur = 'Yeniden Değerlendirme' AND s.nesne_kimligi = r.kimlik::text AND s.durum = 'İptal') LIMIT 1`, [kl.map((k) => k.kimlik)]);
      if (once.rowCount) throw Object.assign(new Error('Bu kalem için yeniden değerlendirme daha önce istenmiştir; bir kez istenir.'), { statusCode: 409 });
      const sg = (await c.query(`SELECT s.sigorta_hasar_dosya_no, p.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [t.dosya_ref])).rows[0];
      if (!sg?.eposta) throw Object.assign(new Error('Sigorta şirketinin e-posta adresi bekleniyor; dosya ayrıntısından girilmesini rica ederiz.'), { statusCode: 409 });
      const r = (await c.query(`INSERT INTO yeniden_degerlendirme (teklif_ref, dosya_ref, gerekce, talep_eden_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [t.kimlik, t.dosya_ref, gerekce, o.kullanici])).rows[0];
      for (const k of kl) await c.query(`INSERT INTO yeniden_degerlendirme_kalemi (talep_ref, kalem_ref) VALUES ($1,$2)`, [r.kimlik, k.kimlik]);
      const liste = kl.map((k) => `${k.sira_no}. ${k.aciklama}`).join('; ');
      const metin = dilKod(t.yazisma_dili) === 'en'
        ? `LİMİT GLOBAL MARINE: Regarding Price Quotation ${t.teklif_no} under file no. ${t.dosya_no} (claim no. ${sg.sigorta_hasar_dosya_no ?? '---'}), we kindly request your written re-evaluation of the items below, which were not approved, in light of the technical grounds stated.\nItems: ${liste}\nTechnical Grounds: ${gerekce}`
        : `LİMİT GLOBAL MARINE: ${t.dosya_no} numaralı dosyaya (Hasar dosya no: ${sg.sigorta_hasar_dosya_no ?? '---'}) ilişkin ${t.teklif_no} numaralı Fiyat Teklifinde onaylanmayan aşağıdaki kalemleri, belirtilen teknik gerekçe doğrultusunda yazılı olarak yeniden değerlendirmenizi rica ederiz.\nKalemler: ${liste}\nTeknik Gerekçe: ${gerekce}`;
      const gonderim = await sigortayaHazirla(c, { dosya: t.dosya_ref, tur: 'Yeniden Değerlendirme', nesne: r.kimlik, alici: sg.eposta, konu: `${t.dosya_no} Yeniden Değerlendirme`, metin, acil: true, sorumlu: o.kullanici });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yeniden Değerlendirme Hazırlandı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Teyit Bekliyor', talep: r.kimlik, gonderim };
    });
  });
  s.post('/yeniden-degerlendirme/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { onaylananSiralar?: number[]; kanal?: string; yetkili?: string; belge?: string; gonderen?: string };
    if (!UUID.test(id)) return yok(y);
    const r0 = (await b.db.query(`SELECT teklif_ref FROM yeniden_degerlendirme WHERE kimlik = $1`, [id])).rows[0];
    const t = r0 && await teklifGetir(r0.teklif_ref, o.kullanici);
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Sonucu Dosya Sorumlusu girer.' });
    if (!['YATONET 360', 'KEP', 'E-imza', 'Sözleşmede Tanımlı Kurumsal E-posta'].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Telefon ve WhatsApp onay kanalı sayılmaz; tanımlı kanalı seçmenizi rica ederiz.' }); // YG-218, YG-221
    if (!g.yetkili?.trim()) return y.code(400).send({ hata: 'Onaylayan yetkiliyi yazmanızı rica ederiz.' });
    if (g.kanal !== 'YATONET 360' && !(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Yanıt belgesini dosyaya yüklemenizi rica ederiz.' });
    return islem(async (c) => {
      const r = (await c.query(`SELECT * FROM yeniden_degerlendirme WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (r.durum !== 'Gönderildi') throw Object.assign(new Error('Bu talep sonuç beklemiyor.'), { statusCode: 409 });
      const istenen = (await c.query(`SELECT k.kimlik, k.sira_no FROM yeniden_degerlendirme_kalemi m JOIN fiyat_teklifi_kalemi k ON k.kimlik = m.kalem_ref WHERE m.talep_ref = $1`, [id])).rows;
      const on = g.onaylananSiralar ?? [];
      if (on.some((s) => !istenen.some((k) => k.sira_no === s))) throw Object.assign(new Error('Yalnız talepteki kalemler seçilebilir.'), { statusCode: 400 });
      for (const k of istenen) {
        const ok = on.includes(k.sira_no); const sonuc = ok ? 'Onaylandı' : 'Onaylanmadı';
        await c.query(`UPDATE yeniden_degerlendirme_kalemi SET sonuc = $3 WHERE talep_ref = $1 AND kalem_ref = $2`, [id, k.kimlik, sonuc]);
        await c.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = $2 WHERE kimlik = $1`, [k.kimlik, sonuc]);
      }
      const hepsi = (await c.query(`SELECT onay_durumu, tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik])).rows;
      const onayli = hepsi.filter((k) => k.onay_durumu === 'Onaylandı');
      const karar = hepsi.filter((k) => !k.opsiyon).every((k) => k.onay_durumu === 'Onaylandı') ? 'Tam Onay' : onayli.length ? 'Kısmi Onay' : 'Ret'; // DNT-26: tam onay ana kapsama göre
      const tutarOnay = R2(onayli.reduce((a, k) => a + Number(k.tutar_eur), 0));
      if (g.kanal === KURUMSAL_EPOSTA) { const h = await ek2Engeli(c, t.dosya_ref, g.gonderen, tutarOnay, o.kullanici); if (h) throw Object.assign(new Error(h), { statusCode: g.gonderen ? 409 : 400 }); } // YG-219
      await c.query(`INSERT INTO sigorta_onayi (dosya_ref, teklif_ref, karar, onaylanan_tutar_eur, onay_kanali, onay_tarihi, onay_belgesi_ref, gonderen_eposta, onaylayan_yetkili, kaydi_yapan_ref) VALUES ($1,$2,$3,$4,$5,now(),$6,$9,$7,$8)`, [t.dosya_ref, t.kimlik, karar, tutarOnay, g.kanal, g.belge ?? null, g.yetkili!.trim(), o.kullanici, g.gonderen?.trim() || null]);
      await c.query(`UPDATE fiyat_teklifi SET karar = $2, karar_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik, karar]);
      await digerAnaTeklifleriKapat(c, t.kimlik, o.kullanici); // DMO-4
      await ekTeklifSuresiUygula(c, t.kimlik, o.kullanici); // SÜ-2
      if (karar === 'Tam Onay' || karar === 'Kısmi Onay') await (await import('./belge_uret.js')).sigortaOnayBelgesiUret(c, t.kimlik); // YG-1569
      await c.query(`UPDATE yeniden_degerlendirme SET durum = 'Sonuçlandı', sonuc_zamani = now(), sonuc_kanali = $2, sonuc_yetkili = $3, sonuc_belge_ref = $4 WHERE kimlik = $1`, [id, g.kanal, g.yetkili!.trim(), g.belge ?? null]);
      await kartlariKapat(c, { tur: 'Yeniden Değerlendirme Yanıtı', nesne: id, durum: ['Bekliyor', 'İade Edildi'] }); // F5a-B9: eski bekleyen kart varsa kapanır (Yerine Geçti olanlara dokunulmaz)
      if (karar !== 'Ret' && t.dosya_statu === 'Aktif' && t.dosya_asama !== 'Uygulama') await statuYaz(c, { kimlik: t.dosya_ref, statu: 'Aktif', asama: t.dosya_asama }, { statu: 'Aktif', asama: 'Uygulama' }, `Yeniden değerlendirme: ${karar}`, o.kullanici, 'Operasyon Müdürü');
      const sahip = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
      if (sahip && karar === 'Tam Onay') await yatTarafinaYaz(c, { olay: `bld38:${t.kimlik}`, kod: 'BLD-38', dil: dilKod(t.yazisma_dili), konu: `${t.dosya_no} Bilgilendirme`, telefon: sahip.telefon, eposta: sahip.eposta, alanlar: { ...SIFIRLA_YAT(t), 'bağlantı': b.webAdresi, link: b.webAdresi } });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yeniden Değerlendirme Sonucu', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { karar, tutar: tutarOnay }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { karar, onaylananTutar: tutarOnay };
    });
  });

  // YG-193: revizyon yeni sürüm, önceki Yerine Geçti; toplam değişmesi tek başına gerekçe değildir.
  // DMO-10: eski cetvele bağlı karar almamış teklifte tek düğme Güncel Cetvelle Yenile (teklifi hazırlayan veya dosyanın Dosya Sorumlusu).
  s.post('/teklif/:id/guncel-cetvel', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici && !(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Teklifi hazırlayan veya Dosya Sorumlusu yeniler.' });
    return islem(async (c) => guncelCetvelleYenile(c, t.kimlik, { aktor: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }));
  });
  s.post('/teklif/:id/revizyon', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const { neden } = (i.body ?? {}) as { neden?: string };
    if (!t) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Revizyonu teklifi hazırlayan açar.' });
    if (!neden?.trim() || /^(tutar|toplam)/i.test(neden.trim())) return y.code(400).send({ hata: 'Revizyon nedeni zorunludur; toplam tutar değişikliğinin nedenini de açıklamanızı rica ederiz.' });
    if (t.statu === 'Yerine Geçti') return y.code(409).send({ hata: 'Bu sürüm yerine geçmiştir.' });
    if (t.statu === 'Karar') return y.code(409).send({ hata: 'Karar verilmiş teklif revize edilmez; ek iş için ek fiyat teklifi hazırlayınız.' }); // DNT-130: kabul edilmiş teklif sözleşme ve cayma kaydına dayanır
    // DMO-10: teklif eski kapsam cetveline dayanıyorsa revizyon güncel cetvelle yeniden kurulur (eski cetvel kopyalanırsa onaya gönderilemiyordu).
    if (await cetvelDegistiEngeli(b.db, t.kimlik)) return islem(async (c) => { const yn = await guncelCetvelleYenile(c, t.kimlik, { aktor: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }); await c.query(`UPDATE fiyat_teklifi SET revizyon_nedeni = $2 WHERE kimlik = $1`, [yn.kimlik, neden.trim()]); return { kimlik: yn.kimlik, surum: (await c.query(`SELECT surum_no FROM fiyat_teklifi WHERE kimlik = $1`, [yn.kimlik])).rows[0].surum_no, guncelCetvel: true }; });
    return islem(async (c) => {
      const yeni = (await c.query(`INSERT INTO fiyat_teklifi (teklif_no, surum_no, onceki_surum_ref, teklif_turu, ana_teklif_ref, dosya_ref, cetvel_ref, revizyon_nedeni, teklif_muhatabi, teklif_dili, ara_toplam_eur, opsiyon_toplami_eur, kdv_orani, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, odeme_vadesi, fatura_bilgisi, hazirlayan_ref, bildirilen_sure_gun, esas_is_emri_ref, esas_firma_raporu_ref, esas_teknik_rapor_ref, kesif_mahsubu_eur) SELECT teklif_no, surum_no + 1, kimlik, teklif_turu, ana_teklif_ref, dosya_ref, cetvel_ref, $2, teklif_muhatabi, teklif_dili, ara_toplam_eur, opsiyon_toplami_eur, kdv_orani, kdv_tutari_eur, ara_toplam_eur * (1 + kdv_orani / 100), ara_toplam_eur, odeme_vadesi, fatura_bilgisi, hazirlayan_ref, bildirilen_sure_gun, esas_is_emri_ref, esas_firma_raporu_ref, esas_teknik_rapor_ref, kesif_mahsubu_eur FROM fiyat_teklifi WHERE kimlik = $1 RETURNING kimlik, surum_no`, [t.kimlik, neden.trim()])).rows[0];
      await c.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, satir_ref, kartela_kodu, kartela_surumu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, firma_kalem_ref, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, bant_disi, opsiyon, tedarikci_kalem_ref, kalem_turu) SELECT $2, sira_no, satir_ref, kartela_kodu, kartela_surumu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, firma_kalem_ref, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, bant_disi, opsiyon, tedarikci_kalem_ref, kalem_turu FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t.kimlik, yeni.kimlik]);
      await c.query(`UPDATE fiyat_teklifi_kalemi n SET bant_alt_eur = e.bant_alt_eur, bant_ust_eur = e.bant_ust_eur, alt_banda_tasindi = e.alt_banda_tasindi FROM fiyat_teklifi_kalemi e WHERE n.teklif_ref = $1 AND e.teklif_ref = $2 AND e.sira_no = n.sira_no`, [yeni.kimlik, t.kimlik]); // YG-233
      if (!(await c.query(`UPDATE fiyat_teklifi SET statu = 'Yerine Geçti', guncelleme_zamani = now() WHERE kimlik = $1 AND statu <> 'Yerine Geçti'`, [t.kimlik])).rowCount) throw Object.assign(new Error('Bu sürüm bu arada revize edildi; sayfayı yenileyiniz.'), { statusCode: 409 }); // DNT-20: çift revizyon
      // DNT-20: keşif mahsubu yeni sürümde de düşülür; toplamlar ve KDV (istisna, tevkifat) kuralla yeniden hesaplanır. İndirim yeni sürümde yeniden onaylanır.
      { const top = toplamlar((await c.query(`SELECT tutar_eur, opsiyon FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [yeni.kimlik])).rows, null, Number(t.kesif_mahsubu_eur ?? 0), Number(t.kdv_orani));
        await c.query(`UPDATE fiyat_teklifi SET ara_toplam_eur = $2, kdv_tutari_eur = $3, genel_toplam_eur = $4, onay_limit_tutari_eur = $5 WHERE kimlik = $1`, [yeni.kimlik, top.ara, top.kdv, top.genel, top.matrah]);
        await teklifKdvUygula(c, yeni.kimlik); }
      await c.query(`INSERT INTO teklif_maddesi (teklif_ref, madde, tur, giren_ref) SELECT $1, madde, tur, giren_ref FROM teklif_maddesi WHERE teklif_ref = $2`, [yeni.kimlik, t.kimlik]); // YG-709
      await (await import('./resmi_onay.js')).resmiOnayKontrol(c, yeni.kimlik); // YG-1441
      await kartlariKapat(c, { tur: 'Fiyat Teklifi', nesne: t.kimlik, durum: ['Bekliyor'] }, 'Geri Çekildi'); // revizyonla önceki sürümün onay kartı geri çekilir (YG-156)
      await kartlariKapat(c, { nesne: t.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti'); // TST2-06: önceki sürümün Müşteriye Gönder ve diğer kartları açık kalmaz
      await (await import('./sigorta_gonderim.js')).bekleyenGonderimiIptalEt(c, 'Fiyat Teklifi', t.kimlik, 'Teklif yeni sürümle yer değiştirdi'); // T3-019
      await onayTalebiGuncelle(c, { nesne_kimligi: t.kimlik, durum: 'Bekliyor' }, { durum: 'İptal' }); // YG-156: içerik değişince önceki onay düşer.
      return { kimlik: yeni.kimlik, surum: yeni.surum_no };
    });
  });

  // YG-1450, YG-152: bireysel müşteri cayma; iade 14 gün içinde (BLD-47 Ticari modülünde).
  s.post('/teklif/:id/cayma', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    if (!(await dsMi(t.dosya_ref, o.kullanici))) return y.code(403).send({ hata: 'Cayma beyanını Dosya Sorumlusu kaydeder.' }); // DNT-20
    const k = (await b.db.query(`SELECT * FROM on_bilgilendirme_cayma_kaydi WHERE teklif_ref = $1`, [t.kimlik])).rows[0];
    if (!k) return y.code(409).send({ hata: 'Bu teklifte cayma kaydı yoktur.' });
    if (new Date(k.cayma_bitis) < new Date()) return y.code(409).send({ hata: 'Cayma süresi dolmuştur.' });
    if (k.cayma_zamani) return y.code(409).send({ hata: 'Cayma daha önce kaydedilmiştir.' });
    { const ka = await import('./kalan.js'); await ka.caymaIsle(b.db, k.kimlik, 'Dosya Sorumlusu Kaydı'); await ka.caymaGecKayit(b.db, k.kimlik, ((i.body ?? {}) as { beyanZamani?: string }).beyanZamani); } // YG-1493: WhatsApp beyanı dahil
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Cayma Kaydı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

}

/** YG-856: onaylanan kartela fiyat önerisi taslak sürüme yazılır; taslak yoksa bekler. */
async function kartelaOnerileriniIsle(c: Db, sur: string) {
  for (const o of (await c.query(`SELECT * FROM kartela_fiyat_onerisi WHERE durum = 'Taslak Bekliyor' ORDER BY olusturma_zamani`)).rows) {
    await c.query(`UPDATE kartela_kalemi SET maliyet_eur = $3, maliyet_tarihi = $4, kaynak_norm = $5 WHERE kod = $1 AND surum = $2`, [o.kod, sur, o.maliyet_eur, o.maliyet_tarihi, o.kaynak]);
    await c.query(`UPDATE kartela_fiyat_onerisi SET durum = 'Taslağa İşlendi', islenen_surum = $2 WHERE kimlik = $1`, [o.kimlik, sur]);
  }
}

kapanisKaydet('Kartela Fiyat Önerisi', async (c, k, karar) => {
  const o = (await c.query(`SELECT kimlik FROM kartela_fiyat_onerisi WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi])).rows[0];
  if (!o) return;
  if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') { await c.query(`UPDATE kartela_fiyat_onerisi SET durum = 'Reddedildi' WHERE kimlik = $1`, [o.kimlik]); return; }
  if (karar !== 'Onayla') return;
  await c.query(`UPDATE kartela_fiyat_onerisi SET durum = 'Taslak Bekliyor' WHERE kimlik = $1`, [o.kimlik]);
  const sur = (await c.query(`SELECT surum FROM kartela_surumu WHERE durum = 'Taslak' ORDER BY surum DESC LIMIT 1`)).rows[0]?.surum as string | undefined;
  if (sur) await kartelaOnerileriniIsle(c, sur);
});

/**
 * DMO-4 eşitleme (RK2-A kalıbı): bir dosyada aynı muhataba birden çok açık ana teklif varsa, onaylı kararı olan ana teklif bulunduğunda açık olanların hepsi,
 * yoksa en son güncellenen dışındakiler silinmeden Yerine Geçti olur. Ayrı ileti gönderilmez. Tekrar çalıştırılınca 0.
 */
export async function dmo4AnaTeklifleriEsitle(c: Db): Promise<{ dosya: number; teklif: number }> {
  const gruplar = (await c.query(`SELECT dosya_ref, teklif_muhatabi FROM fiyat_teklifi WHERE teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND (statu = ANY($1) OR (statu = 'Karar' AND karar = ANY($2)))
    GROUP BY 1, 2 HAVING count(*) FILTER (WHERE statu = ANY($1)) >= 1 AND count(*) >= 2`, [ANA_ACIK, ONAYLI_KARARLAR])).rows;
  let dosya = 0; let teklif = 0;
  for (const g of gruplar) {
    const ka = await kararliAnaTeklif(c, g.dosya_ref, g.teklif_muhatabi);
    const acik = (await c.query(`SELECT kimlik FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_muhatabi = $2 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = ANY($3) ORDER BY guncelleme_zamani DESC NULLS LAST, olusturma_zamani DESC`, [g.dosya_ref, g.teklif_muhatabi, ANA_ACIK])).rows.map((r) => r.kimlik as string);
    const kapanacak = ka ? acik : acik.slice(1);
    let n = 0;
    for (const k of kapanacak) if (await teklifYerineGecir(c, k, ka ? `DMO-4 eşitleme: ${ka.teklif_no} onaylı karar almış; dosyada tek geçerli ana teklif` : 'DMO-4 eşitleme: dosyada tek açık ana teklif kalır (en son güncellenen)', null)) n++;
    if (n) { dosya++; teklif += n; }
  }
  return { dosya, teklif };
}
