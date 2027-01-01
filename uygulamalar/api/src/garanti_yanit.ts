import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeUret } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat, kartlariKapat } from './is_motoru.js';
import { bildir, birKez } from './bildirim.js';
import { rolSahipleri, rolSahibiMi } from './makam.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, tutar, type Dil } from './metin.js';
import type { BelgeTanim, Bolum, Hucre } from './pdf.js';
import { UUID } from './yat.js';
import { SIMDI, esit, garantiSikayetKayitGuncelle, garantiSikayetGuncelleYanitZamani } from './saha_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let metin: Record<Dil, Record<string, any>> | undefined;
const M = (dil: Dil) => { metin ??= JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'garanti_yanit.json'), 'utf8')); return metin![dil]!; };

export const VARYANTLAR = ['Garanti Değerlendirme Sonucu', 'Şikâyet Yanıtı', 'İtiraz İnceleme Sonucu', 'Ara Bilgilendirme', 'Takip Kontrolü', 'Talep Yanıtı'] as const;
/** Başvuru yolları bölümü yalnız karar bildiren varyantlarda basılır. */
const KARARLI = ['Garanti Değerlendirme Sonucu', 'Şikâyet Yanıtı', 'İtiraz İnceleme Sonucu'];
const HAZIRLAYAN = 'Müşteri ve Paydaş Gelişim Uzmanı';
const ONAYCI = 'Strateji ve Paydaş İlişkileri Direktörü';
const SKGD = 'Strateji ve Paydaş İlişkileri Direktörü';
/** Bedel yat sahibine yansıtılmayan sonuçlar. */
const BEDELSIZ = ['Haklı – Düzeltildi', 'Garanti', 'İyi Niyet', 'Üretici Garantisi'];
const anSaat = (z: Date | string) => `${gunAy(z)} ${new Date(z).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}`;

kapanisKaydet('Garanti Şikâyet Yanıtı', async (c, k, karar, yapan) => {
  if (karar === 'Onayla') {
    const y = (await c.query(`UPDATE garanti_sikayet_yazisi SET durum = 'Onaylı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1::uuid AND durum = 'Onayda' RETURNING kimlik, kayit_ref, varyant, yazi_no, duzeltme_tarihi`, [k.nesne_kimligi, yapan])).rows[0];
    if (!y) return;
    const g = (await c.query(`SELECT g.dosya_ref, g.kayit_no, g.sikayet_sonucu, (SELECT eposta FROM dosya_tarafi WHERE dosya_ref = g.dosya_ref AND aktif AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci') AND eposta IS NOT NULL ORDER BY taraf_rolu = 'Yat Sahibi' DESC LIMIT 1) eposta FROM garanti_sikayet g WHERE g.kimlik = $1`, [y.kayit_ref])).rows[0];
    if (KARARLI.includes(y.varyant)) await garantiSikayetGuncelleYanitZamani(c, [y.kayit_ref]);
    // YG-728: düzeltilen şikâyette 30 gün sonra Takip Kontrolü görevi.
    if (y.varyant === 'Şikâyet Yanıtı' && g.sikayet_sonucu === 'Haklı – Düzeltildi') {
      const son = new Date(y.duzeltme_tarihi ?? Date.now()); son.setDate(son.getDate() + 30);
      await garantiSikayetKayitGuncelle(c, { kimlik: esit(y.kayit_ref) }, { takip_son: son });
      await kartAc(c, { tur: 'Takip Kontrolü', kategori: 'gorev', baslik: `${g.kayit_no} · Takip Kontrolü`, ozet: 'Düzeltmeden 30 gün sonra yat sahibiyle iletişime geçiniz; sonucu Takip Kontrolü yazısıyla bildiriniz.', sahipRol: await rolId(c, HAZIRLAYAN), sonZaman: son, nesneTuru: 'Garanti Şikâyet', nesneKimligi: y.kayit_ref });
    }
    await belgeUret(c, { tur: 'Garanti Şikâyet Yanıtı', nesne: y.kimlik, dosya: g.dosya_ref, gonder: g.eposta ? { olay: `garanti-yanit:${y.kimlik}`, eposta: g.eposta, konu: `${y.yazi_no} ${y.varyant}`, metin: `${y.yazi_no} ${y.varyant}` } : undefined });
  } else if (karar === 'Reddet') await c.query(`UPDATE garanti_sikayet_yazisi SET durum = 'Reddedildi' WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi]);
});

/** YG-1424: teknik iş sürdüğü için nihai yanıt verilmemiş şikâyette her 7 günde bir, yat sahibine hedef tarihli Ara Bilgilendirme yazısı gönderilmesi hatırlatılır. */
export async function sikayetHaftalikIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const g of (await db.query(`SELECT kimlik, kayit_no, sikayet_takip_ref, olusturma_zamani FROM garanti_sikayet WHERE sikayet_konusu IS NOT NULL AND yanit_zamani IS NULL AND statu <> 'Kapalı' AND olusturma_zamani <= $1::timestamptz - interval '7 days'`, [simdi])).rows) {
    const hafta = Math.floor((simdi.getTime() - new Date(g.olusturma_zamani).getTime()) / (7 * 86_400_000));
    if (!(await birKez(db, 'sikayet_haftalik', `${g.kimlik}:${hafta}`))) continue;
    const kisiler = [...new Set([...(g.sikayet_takip_ref ? [g.sikayet_takip_ref as string] : []), ...await rolSahipleri(db, await rolId(db, HAZIRLAYAN))])];
    await bildir(db, { olay: `sikayet-haftalik:${g.kimlik}:${hafta}`, kullanicilar: kisiler, baslik: `${g.kayit_no} · Haftalık Bilgilendirme`, ozet: 'Şikâyete nihai yanıt verilmedi; yat sahibine hedef tarihli Ara Bilgilendirme yazısı hazırlayınız.' }, simdi); n++;
  }
  return n;
}

/** YG-728: FR-KLT-016; metinler onaylı şablondan (ŞABLONLAR\FR-KLT-016, TR/EN). Konu paragrafı yalnız Şikâyet Yanıtı için onaylıdır; diğer varyantlarda konu satırı varyant adıdır. */
export async function garantiYanitTanim(db: Db, id: string): Promise<{ dosyaAdi: string; sinif: string; t: BelgeTanim }> {
  const y = (await db.query(`SELECT y.*, h.rol_adi hazirlayan_rol, o2.rol_adi onaylayan_rol FROM garanti_sikayet_yazisi y
    LEFT JOIN LATERAL (SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = y.hazirlayan_ref AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Dosya Sorumlusu', '${HAZIRLAYAN}') ORDER BY r.rol_adi = '${HAZIRLAYAN}' DESC LIMIT 1) h ON true
    LEFT JOIN LATERAL (SELECT '${ONAYCI}'::text rol_adi WHERE y.onaylayan_ref IS NOT NULL) o2 ON true WHERE y.kimlik = $1`, [id])).rows[0];
  const g = (await db.query(`SELECT g.*, d.dosya_no, d.bildirim_tarihi, d.yazisma_dili, d.musteri_turu, yt.yat_adi FROM garanti_sikayet g JOIN dosya d ON d.kimlik = g.dosya_ref JOIN yat yt ON yt.kimlik = d.yat_ref WHERE g.kimlik = $1`, [y.kayit_ref])).rows[0];
  const dil: Dil = g.yazisma_dili === 'İngilizce' ? 'en' : 'tr'; const T = M(dil); const en = dil === 'en';
  const sikayet = (g.kayit_turu as string[]).includes('Şikâyet');
  const V = (T.varyant as Record<string, string>)[y.varyant] ?? y.varyant;
  const sonuc = y.varyant === 'İtiraz İnceleme Sonucu' ? g.itiraz_sonucu : sikayet ? g.sikayet_sonucu : g.karar;
  const sonucYaz = (s: string | null) => (s ? (T.sonuclar as Record<string, string>)[s] ?? s : null);
  const ekip = (await db.query(`SELECT a.rol, h.cep_telefonu, h.e_posta FROM dosya_ekibi_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.dosya_ref = $1 AND a.bitis_zamani IS NULL AND a.rol IN ('Dosya Sorumlusu', 'Muhasebe ve Finans Uzmanı') ORDER BY a.rol`, [g.dosya_ref])).rows;
  const islemler = (y.islemler ?? []) as { islem: string; tarih?: string; durum?: string }[];
  const bolumler: Bolum[] = [
    { baslik: T.b1, tur: 'alanlar', alanlar: [{ et: T.kayitNo, deger: g.kayit_no }, { et: T.dosyaNo, deger: g.dosya_no }, { et: T.yat, deger: g.yat_adi },
      { et: sikayet ? T.sikayetT : T.bildirimT, deger: gunAy(g.bildirim_zamani) }, { et: T.kanal, deger: g.kanal },
      ...(sikayet && g.yanit_son ? [{ et: T.sure, deger: String(T.sureD).replace('{son}', gunAy(g.yanit_son)) }] : [])] },
    { baslik: sikayet ? T.b2s : T.b2g, tur: 'alanlar', alanlar: [{ et: T.ozet, deger: g.sikayet_konusu ?? g.belirti, genis: true }] },
    { baslik: T.b3, tur: 'alanlar', alanlar: [{ et: T.inceleme, deger: y.inceleme, genis: true }, { et: T.sonuc, deger: sonucYaz(sonuc) }, ...(BEDELSIZ.includes(sonuc ?? '') ? [{ et: T.bedel, deger: T.bedelD }] : [])] },
  ];
  const sat: Hucre[][] = islemler.map((x, n) => [n + 1, x.islem, x.tarih ?? null, x.durum ?? null]);
  const duzeltildi = y.varyant === 'Şikâyet Yanıtı' && g.sikayet_sonucu === 'Haklı – Düzeltildi' && y.duzeltme_tarihi;
  if (duzeltildi) { const t = new Date(y.duzeltme_tarihi); t.setDate(t.getDate() + 30); sat.push([sat.length + 1, T.takip, gunAy(t), T.planlandi]); }
  if (sat.length) bolumler.push({ baslik: T.b4, tur: 'tablo', sutunlar: [{ ad: T.no, hiza: 'ort' }, { ad: T.islem }, { ad: T.tarih, hiza: 'ort' }, { ad: T.durum, hiza: 'ort' }], satirlar: sat });
  if (duzeltildi) bolumler.push({ baslik: T.b4, tur: 'metin', numarasiz: true, metin: String(T.garantiYeniden).replace('{tarih}', gunAy(y.duzeltme_tarihi)) });
  if (KARARLI.includes(y.varyant)) {
    const sinir = (await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'hakem_heyeti_siniri_tl'`)).rows[0]?.deger;
    bolumler.push({ baslik: T.b5, tur: 'alanlar', alanlar: [{ et: T.itiraz, deger: T.itirazD, genis: true }, { et: T.diger, deger: String(T.digerD).replace('{sinir}', tutar(Number(sinir), dil)), genis: true }] });
  }
  bolumler.push({ baslik: T.b6, tur: 'tablo', sutunlar: [{ ad: T.gorev }, { ad: T.tel }, { ad: T.eposta }], satirlar: ekip.map((x) => [x.rol === 'Dosya Sorumlusu' ? T.ds : T.ts, x.cep_telefonu, x.e_posta]) });
  bolumler.push({ baslik: T.onay, tur: 'alanlar', numarasiz: true, alanlar: [{ et: T.hazirlayan, deger: `${y.hazirlayan_rol ? (T.roller as Record<string, string>)[y.hazirlayan_rol] ?? y.hazirlayan_rol : '---'} · ${anSaat(y.olusturma_zamani)} · YATONET 360` },
    ...(y.onay_zamani ? [{ et: T.onaylayan, deger: `${(T.roller as Record<string, string>)[ONAYCI]} · ${anSaat(y.onay_zamani)} · YATONET 360` }] : [])] });
  // Konu tarihi: itirazda itiraz, takipte düzeltme, diğerlerinde bildirim tarihi.
  const duz = y.varyant === 'Takip Kontrolü' ? (await db.query(`SELECT duzeltme_tarihi FROM garanti_sikayet_yazisi WHERE kayit_ref = $1 AND duzeltme_tarihi IS NOT NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [y.kayit_ref])).rows[0]?.duzeltme_tarihi : null;
  const kt = y.varyant === 'İtiraz İnceleme Sonucu' && g.itiraz_zamani ? g.itiraz_zamani : duz ?? g.bildirim_zamani;
  const konu = y.varyant === 'Şikâyet Yanıtı' ? `${T.konuS} ${String(T.konuSD).replace('{tarih}', gunAy(g.bildirim_zamani))}` : T.konuV?.[y.varyant] ? String(T.konuV[y.varyant]).replace('{tarih}', gunAy(kt)) : `${T.konu}: ${V.toLocaleUpperCase(en ? 'en' : 'tr-TR')}`;
  const sozlesme = g.musteri_turu === 'Sigorta Şirketi' ? T.sozlesmeSg : T.sozlesme;
  return {
    dosyaAdi: `${y.yazi_no}.pdf`, sinif: 'Gizli',
    t: { ad: T.ad, kod: 'FR-KLT-016', no: y.yazi_no, dosyaNo: g.dosya_no, tarih: gunAy(y.onay_zamani ?? y.olusturma_zamani), surum: 'Rev.1', dil, yat: g.yat_adi,
      bandEk: [{ et: T.kayitNo, deger: g.kayit_no }],
      matbuBas: [String(T.hitap).replace('{tarih}', gunAy(g.bildirim_tarihi)).replace('{dosya}', g.dosya_no), konu], bolumler,
      matbuSon: [sozlesme, T.gizli, T.tesekkur] } as BelgeTanim,
  };
}

export function garantiYanitYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);
  const kayit = async (id: string, k: string) => { if (!UUID.test(id)) return null; const g = (await b.db.query(`SELECT g.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM garanti_sikayet g JOIN dosya d ON d.kimlik = g.dosya_ref WHERE g.kimlik = $1`, [id])).rows[0]; return g && ((await dosyaErisimi(b.db, k, g.dosya_ref)) || (await rolVar(k, [HAZIRLAYAN, ONAYCI, SKGD]))) ? g : null; }; // şikâyet yönetimi müşteri ilişkileri birimindedir
  const hazirlayabilir = async (g: Record<string, any>, k: string) => g.dosya_sorumlusu_ref === k || await rolVar(k, [HAZIRLAYAN]);
  /** İtirazı ilk kararı vermeyen üst kademe inceler: ilk karar Teknik Müdürden değilse Teknik Müdür, değilse Genel Müdür Yardımcısı. */
  // YG-1484, R01: şikâyet itirazı Genel Müdür Yardımcısına; garanti itirazı Teknik Müdüre (ilk kararı Teknik Müdür verdiyse Genel Müdür Yardımcısına). İlk kararı Direktör verdiyse Genel Müdür Yardımcısı.
  const sikayetMi = (g: Record<string, any>) => ((g.kayit_turu ?? []) as string[]).some((t) => /^şik/i.test(t) || /^Şik/.test(t)) && !((g.kayit_turu ?? []) as string[]).some((t) => /garanti/i.test(t));
  const ustKademe = async (g: Record<string, any>) => sikayetMi(g)
    ? 'Genel Müdür Yardımcısı' // R01 (CEO 19.12.2026): şikâyet sonucunu Strateji ve Paydaş İlişkileri Direktörü verdiğinden itiraz Genel Müdür Yardımcısına çıkar (K-209; YG-1034)
    : (g.karar_veren_ref && (await rolVar(g.karar_veren_ref, ['Teknik Müdür'])) ? 'Teknik ve Operasyon Direktörü' : 'Teknik Müdür'); // R01: ROL-3 kalktı; Teknik Müdürün garanti kararına itiraz bağlı Direktöre çıkar

  // YG-084: geri dönüşte önceki dosya, parça (tedarik ve giriş kabulü), firma (iş emri), test, teslim ve belge kanıtları tek görünümde; aynı yatın önceki dosyaları da listelenir.
  s.get('/garanti-sikayet/:id/gecmis', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const q = async (sql: string, p: unknown[] = [g.dosya_ref]) => (await b.db.query(sql, p)).rows;
    return {
      dosya: (await q(`SELECT d.dosya_no, d.teslim_tarihi::text, d.statu, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`))[0],
      oncekiDosyalar: await q(`SELECT x.kimlik, x.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = x.yat_ref) yat_adi, x.statu, x.teslim_tarihi::text FROM dosya x WHERE x.yat_ref = (SELECT yat_ref FROM dosya WHERE kimlik = $1) AND x.kimlik <> $1 ORDER BY x.acilis_tarihi DESC LIMIT 50`),
      firmalar: await q(`SELECT e.is_emri_no, e.is_emri_turu, e.statu, k.ticari_unvan firma FROM is_emri e LEFT JOIN kurulus k ON k.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 AND e.statu <> 'Taslak' ORDER BY e.olusturma_zamani`),
      parcalar: await q(`SELECT s.siparis_no, m.urun_tanimi, m.uretici_parca_no, m.miktar, m.birim, k.ticari_unvan tedarikci, (SELECT string_agg(DISTINCT a.lot_no, ', ') FROM malzeme_giris_kabulu a WHERE a.siparis_ref = s.kimlik AND a.satir_no = m.satir_no) lot FROM tedarik_siparisi s JOIN tedarik_siparisi_kalemi m ON m.siparis_ref = s.kimlik LEFT JOIN kurulus k ON k.kimlik = s.kurulus_ref WHERE s.dosya_ref = $1 ORDER BY s.siparis_no, m.satir_no`),
      testler: await q(`SELECT test_no, test_grubu, durum, sonuc FROM test_kaydi WHERE dosya_ref = $1 ORDER BY test_no`),
      teslim: await q(`SELECT durum, teslim_alan, teslim_zamani, karar, cekince FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani`),
      belgeler: await q(`SELECT e.kimlik, e.ad, e.belge_turu FROM belge e WHERE e.bag_turu = 'Dosya' AND e.bag_kimligi = $1::text ORDER BY e.olusturma_zamani`),
      oncekiKayitlar: await q(`SELECT kayit_no, kayit_turu, statu, karar, bildirim_zamani FROM garanti_sikayet WHERE dosya_ref = $1 AND kimlik <> $2 ORDER BY bildirim_zamani`, [g.dosya_ref, g.kimlik]),
    };
  });

  s.get('/garanti-sikayet/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const yazilar = (await b.db.query(`SELECT kimlik, yazi_no, varyant, durum, olusturma_zamani FROM garanti_sikayet_yazisi WHERE kayit_ref = $1 ORDER BY olusturma_zamani`, [g.kimlik])).rows;
    const teknikGorusler = (await b.db.query(`SELECT t.kimlik, t.soru, t.gorus, t.istem_zamani, t.gorus_zamani, h.ad_soyad veren FROM sikayet_teknik_gorus t LEFT JOIN kullanici_hesabi h ON h.kimlik = t.veren_ref WHERE t.kayit_ref = $1 ORDER BY t.istem_zamani`, [g.kimlik])).rows; // YG-1701
    const sorveyorler = (await b.db.query(`SELECT kimlik, sorveyor_adi, kurum, iletisim, gerekce, zaman, rapor_tarihi::text rapor_tarihi, sonuc FROM garanti_sikayet_sorveyor WHERE kayit_ref = $1 ORDER BY zaman`, [g.kimlik])).rows; // YG-1424
    // YG-1699 (A52-S3): sonuç Müdürde; şikâyeti kendisi takip eden (vekâlette) sonucu Direktör onayına gönderir.
    const sonucVerir = sikayetMi(g) && !g.sikayet_sonucu && !g.onay_bekleyen_karar && (await rolSahibiMi(b.db, await rolId(b.db, ONAYCI), o.kullanici));
    return { sonucVerir, sonucOnaya: sonucVerir && g.sikayet_takip_ref === o.kullanici, sonucOnayda: g.onay_bekleyen_karar && sikayetMi(g) ? g.onay_bekleyen_karar : null, yazilar, teknikGorusler, gorusIster: await rolVar(o.kullanici, [ONAYCI]), sorveyorler, sorveyorYetkili: Boolean(g.itiraz_zamani) && await sorveyorYetkili(g, o.kullanici), kaliteYonlendirir: await rolVar(o.kullanici, [ONAYCI]), hazirlar: await hazirlayabilir(g, o.kullanici), itiraz: { zaman: g.itiraz_zamani, son: g.itiraz_son, makam: g.itiraz_makami, sonuc: g.itiraz_sonucu, no: g.itiraz_no }, itirazKarar: Boolean(g.itiraz_zamani && !g.itiraz_sonucu && g.itiraz_makami && g.karar_veren_ref !== o.kullanici && (await rolVar(o.kullanici, [g.itiraz_makami]))), yanitVar: Boolean(g.yanit_zamani), takipSon: g.takip_son };
  });

  s.post('/garanti-sikayet/:id/yanit-yazisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const v = (i.body ?? {}) as { varyant?: string; inceleme?: string; islemler?: { islem?: string; tarih?: string; durum?: string }[]; duzeltmeTarihi?: string };
    if (!(await hazirlayabilir(g, o.kullanici))) return y.code(403).send({ hata: `Yanıt yazısını Dosya Sorumlusu veya ${HAZIRLAYAN} hazırlar.` });
    if (!VARYANTLAR.includes(v.varyant as never)) return y.code(400).send({ hata: `Varyantı seçiniz: ${VARYANTLAR.join(', ')}.` });
    const sikayet = (g.kayit_turu as string[]).includes('Şikâyet');
    if (v.varyant === 'Şikâyet Yanıtı' && (!sikayet || !g.sikayet_sonucu)) return y.code(409).send({ hata: 'Şikâyet yanıtı için önce şikâyet sonucunu kaydediniz.' });
    if (v.varyant === 'Garanti Değerlendirme Sonucu' && (sikayet || !g.karar)) return y.code(409).send({ hata: 'Garanti değerlendirme sonucu için önce kapsam kararını kaydediniz.' });
    if (v.varyant === 'İtiraz İnceleme Sonucu' && !g.itiraz_sonucu) return y.code(409).send({ hata: 'İtiraz inceleme sonucu henüz verilmemiştir.' });
    if (KARARLI.includes(v.varyant!) && !v.inceleme?.trim()) return y.code(400).send({ hata: 'İnceleme bölümünü yazınız.' });
    if (v.varyant === 'Şikâyet Yanıtı' && g.sikayet_sonucu === 'Haklı – Düzeltildi' && !v.duzeltmeTarihi) return y.code(400).send({ hata: 'Düzeltmenin tamamlandığı tarihi giriniz; garanti yeniden bu tarihten başlar.' });
    if (KARARLI.includes(v.varyant!) && (await b.db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'hakem_heyeti_siniri_tl'`)).rows[0]?.deger == null) return y.code(409).send({ hata: 'Hakem heyeti parasal sınırı parametresi tanımlı değildir.' });
    if ((await b.db.query(`SELECT 1 FROM garanti_sikayet_yazisi WHERE kayit_ref = $1 AND durum = 'Onayda'`, [g.kimlik])).rowCount) return y.code(409).send({ hata: 'Onayda bekleyen yanıt yazısı vardır.' });
    const islemler = (v.islemler ?? []).filter((x) => x.islem?.trim()).map((x) => ({ islem: x.islem!.trim(), tarih: x.tarih?.trim() || undefined, durum: x.durum?.trim() || undefined }));
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const n = Number((await c.query(`SELECT count(*) n FROM garanti_sikayet_yazisi WHERE kayit_ref = $1`, [g.kimlik])).rows[0].n) + 1;
      const r = (await c.query(`INSERT INTO garanti_sikayet_yazisi (kayit_ref, yazi_no, varyant, inceleme, islemler, duzeltme_tarihi, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik, yazi_no`,
        [g.kimlik, `${g.kayit_no}-Y${n}`, v.varyant, v.inceleme?.trim() || null, JSON.stringify(islemler), v.duzeltmeTarihi || null, o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Garanti Şikâyet Yanıtı', baslik: `${r.yazi_no} · ${v.varyant}`, ozet: g.sikayet_konusu ?? g.belirti ?? undefined, hazirlayan: o.kullanici, zincir: [await rolId(c, ONAYCI)], nesneTuru: 'Garanti Şikâyet Yazısı', nesneKimligi: r.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Garanti Şikâyet Yanıt Yazısı Onaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: g.dosya_ref, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, yaziNo: r.yazi_no, gonderilecek: ONAYCI };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-728: yat sahibinin itirazı yanıttan sonra 15 gün içinde kaydedilir; ilk kararı vermeyen üst kademe 120 saat içinde karar verir.
  s.post('/garanti-sikayet/:id/itiraz', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const { aciklama } = (i.body ?? {}) as { aciklama?: string };
    if (!(await hazirlayabilir(g, o.kullanici))) return y.code(403).send({ hata: `İtirazı Dosya Sorumlusu veya ${HAZIRLAYAN} kaydeder.` });
    if (!aciklama?.trim()) return y.code(400).send({ hata: 'İtiraz açıklamasını yazınız.' });
    if (!g.yanit_zamani) return y.code(409).send({ hata: 'İtiraz, yanıt yazısı gönderildikten sonra kaydedilir.' });
    if (g.itiraz_zamani) return y.code(409).send({ hata: 'Bu kayıtta itiraz zaten kaydedilmiştir.' });
    if (Date.now() - new Date(g.yanit_zamani).getTime() > 15 * 86_400_000) return y.code(409).send({ hata: 'İtiraz süresi (yanıttan sonra 15 gün) geçmiştir.' });
    const makam = await ustKademe(g); const son = new Date(Date.now() + 120 * 3_600_000);
    const itirazNo = `${g.kayit_no}-IT`; // YG-1423: itiraz ayrı kayıt numarasıyla
    // DNT-70: itiraz yalnız itirazı olmayan kayda yazılır; eşzamanlı ikinci itiraz ikinci kart ve bildirim açmaz.
    if (!(await garantiSikayetKayitGuncelle(b.db, { kimlik: esit(g.kimlik), itiraz_zamani: null }, { itiraz_zamani: SIMDI, itiraz_son: son, itiraz_aciklamasi: aciklama.trim(), itiraz_makami: makam, itiraz_no: itirazNo })).rowCount) return y.code(409).send({ hata: 'Bu kayıtta itiraz zaten kaydedilmiştir.' });
    // YG-1423: alındı bildirimi onaylı BLD-63-IT metniyle; metin yürürlükte değilse gönderilmez, Dosya Sorumlusuna iletme görevi açılır.
    { const d = (await b.db.query(`SELECT d.yazisma_dili, d.vefat_isareti, t.telefon, t.eposta FROM dosya d LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [g.dosya_ref])).rows[0];
      const dil = (await import('./ihbar.js')).dilKod(d?.yazisma_dili);
      const metinVar = (await b.db.query(`SELECT 1 FROM sablon_metni WHERE kod = 'BLD-63-IT' AND dil = $1 AND durum = 'Yürürlükte'`, [dil])).rowCount;
      const zmn = new Date().toLocaleString(dil === 'en' ? 'en-GB' : 'tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
      if (metinVar && d && !d.vefat_isareti && (d.telefon || d.eposta)) await (await import('./ihbar.js')).yatTarafinaYaz(b.db, { olay: `itiraz-alindi:${g.kimlik}`, kod: 'BLD-63-IT', dil, konu: `${itirazNo} İtirazınız Alındı`, telefon: d.telefon, eposta: d.eposta, alanlar: { ITnn: itirazNo, SKnn: g.kayit_no, 'Kayıt No': g.kayit_no, 'Record No': g.kayit_no, 'Dosya No': g.dosya_no, 'File No': g.dosya_no, 'tarih saat': zmn, 'date time': zmn, 'ilgili makam': makam, 'reviewing authority': makam, süre: '120 saat', period: '120 hours' } });
      else if (g.dosya_sorumlusu_ref) await kartAc(b.db, { tur: 'İtiraz Alındı Bilgisi', kategori: 'gorev', baslik: `${itirazNo} · İtiraz Alındı Bilgisi`, ozet: `Yat sahibine itirazın ${itirazNo} numarasıyla alındığını, ${makam} tarafından inceleneceğini ve sonucun 120 saat içinde bildirileceğini iletiniz.`, sahipKullanici: g.dosya_sorumlusu_ref, nesneTuru: 'Garanti Şikâyet', nesneKimligi: g.kimlik }); }
    await kartAc(b.db, { tur: 'Şikâyet İtirazı', kategori: 'islem', baslik: `${g.kayit_no} · İtiraz İncelemesi`, ozet: aciklama.trim().slice(0, 200), sahipRol: await rolId(b.db, makam), sonZaman: son, oncelik: 'Yüksek', nesneTuru: 'Garanti Şikâyet', nesneKimligi: g.kimlik });
    return { makam, son, itirazNo };
  });

  // YG-1701 (A53-Z1): Müşteri ve Paydaş Gelişim Uzmanı "Görüş İste"; dosyanın Teknik Müdürü (atanmamışsa Teknik Müdür rolü) "Görüşü Gönder".
  s.post('/garanti-sikayet/:id/teknik-gorus-iste', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const { soru } = (i.body ?? {}) as { soru?: string };
    if (!(await rolVar(o.kullanici, [ONAYCI]))) return y.code(403).send({ hata: `Teknik görüşü ${ONAYCI} ister.` });
    if (!soru?.trim()) return y.code(400).send({ hata: 'Görüş istenen konuyu yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM sikayet_teknik_gorus WHERE kayit_ref = $1 AND gorus IS NULL`, [g.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu kayıtta yanıt bekleyen teknik görüş talebi vardır.' });
    const ty = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL LIMIT 1`, [g.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
    const r = (await b.db.query(`INSERT INTO sikayet_teknik_gorus (kayit_ref, soru, isteyen_ref, atanan_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [g.kimlik, soru.trim(), o.kullanici, ty ?? null])).rows[0];
    await kartAc(b.db, { tur: 'Şikâyet Teknik Görüş Talebi', kategori: 'gorev', baslik: `${g.kayit_no} · Şikâyet · Teknik Görüş Talebi`, ozet: `${soru.trim().slice(0, 200)} · Teknik görüşünüz bekleniyor.`, ...(ty ? { sahipKullanici: ty } : { sahipRol: await rolId(b.db, 'Teknik Müdür') }), hazirlayan: o.kullanici, nesneTuru: 'Şikâyet Teknik Görüş', nesneKimligi: r.kimlik });
    return { kimlik: r.kimlik };
  });
  s.get('/sikayet-teknik-gorus/bekleyen', oturumlu, async (i) => {
    const o = i.oturum!; const ty = await rolVar(o.kullanici, ['Teknik Müdür']);
    return (await b.db.query(`SELECT t.kimlik, t.soru, g.kayit_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, coalesce(g.sikayet_konusu, g.belirti) konu, h.ad_soyad isteyen FROM sikayet_teknik_gorus t JOIN garanti_sikayet g ON g.kimlik = t.kayit_ref JOIN dosya d ON d.kimlik = g.dosya_ref JOIN kullanici_hesabi h ON h.kimlik = t.isteyen_ref
      WHERE t.gorus IS NULL AND (t.atanan_ref = $1 OR (t.atanan_ref IS NULL AND $2)) ORDER BY t.istem_zamani`, [o.kullanici, ty])).rows;
  });
  s.post('/sikayet-teknik-gorus/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gorus } = (i.body ?? {}) as { gorus?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT t.*, g.kayit_no, g.dosya_ref FROM sikayet_teknik_gorus t JOIN garanti_sikayet g ON g.kimlik = t.kayit_ref WHERE t.kimlik = $1 AND t.gorus IS NULL`, [id])).rows[0];
    if (!t || !(t.atanan_ref ? t.atanan_ref === o.kullanici : await rolVar(o.kullanici, ['Teknik Müdür']))) return yok(y);
    if (!gorus?.trim()) return y.code(400).send({ hata: 'Görüşünüzü yazınız.' });
    if (!(await b.db.query(`UPDATE sikayet_teknik_gorus SET gorus = $2, veren_ref = $3, gorus_zamani = now() WHERE kimlik = $1 AND gorus IS NULL`, [id, gorus.trim(), o.kullanici])).rowCount) return y.code(409).send({ hata: 'Bu talebe görüş verilmiştir.' }); // DNT-70
    await kartKapat(b.db, 'Şikâyet Teknik Görüş Talebi', id);
    await bildir(b.db, { olay: `sikayet-gorus:${id}`, kullanicilar: [t.isteyen_ref], baslik: `${t.kayit_no} · Teknik Görüş Geldi`, ozet: gorus.trim().slice(0, 200) });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Şikâyet Teknik Görüşü Gönderildi', nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-1424: itirazda gerekirse bağımsız sörveyör kaydı; Dosya Sorumlusu, hazırlayan birim veya itirazı inceleyen makam açar.
  const sorveyorYetkili = async (g: Record<string, any>, k: string) => (await hazirlayabilir(g, k)) || (g.itiraz_makami ? await rolVar(k, [g.itiraz_makami]) : false);
  s.post('/garanti-sikayet/:id/bagimsiz-sorveyor', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const v = (i.body ?? {}) as { ad?: string; kurum?: string; iletisim?: string; gerekce?: string };
    if (!(await sorveyorYetkili(g, o.kullanici))) return y.code(403).send({ hata: `Bağımsız sörveyör kaydını Dosya Sorumlusu, ${HAZIRLAYAN} veya itirazı inceleyen makam açar.` });
    if (!g.itiraz_zamani) return y.code(409).send({ hata: 'Bağımsız sörveyör kaydı itiraz kaydedildikten sonra açılır.' });
    if (!v.ad?.trim() || !v.gerekce?.trim()) return y.code(400).send({ hata: 'Sörveyör adı ve gerekçe zorunludur.' });
    if ((await b.db.query(`SELECT 1 FROM garanti_sikayet_sorveyor WHERE kayit_ref = $1 AND sonuc IS NULL`, [g.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu kayıtta sonucu girilmemiş bağımsız sörveyör kaydı vardır.' });
    const r = (await b.db.query(`INSERT INTO garanti_sikayet_sorveyor (kayit_ref, sorveyor_adi, kurum, iletisim, gerekce, atayan_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [g.kimlik, v.ad.trim(), v.kurum?.trim() || null, v.iletisim?.trim() || null, v.gerekce.trim(), o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bağımsız Sörveyör Kaydı', nesneTuru: 'Dosya', nesneKimligi: g.dosya_ref, gerekce: v.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.post('/garanti-sikayet/:id/bagimsiz-sorveyor/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const v = (i.body ?? {}) as { raporTarihi?: string; sonuc?: string };
    if (!(await sorveyorYetkili(g, o.kullanici))) return y.code(403).send({ hata: 'Sörveyör sonucunu kaydı açan birim veya itirazı inceleyen makam girer.' });
    if (!v.sonuc?.trim() || !v.raporTarihi || !/^\d{4}-\d{2}-\d{2}$/.test(v.raporTarihi)) return y.code(400).send({ hata: 'Rapor tarihi ve sörveyör sonucu zorunludur.' });
    const r = await b.db.query(`UPDATE garanti_sikayet_sorveyor SET rapor_tarihi = $2, sonuc = $3, sonuc_giren_ref = $4 WHERE kayit_ref = $1 AND sonuc IS NULL`, [g.kimlik, v.raporTarihi, v.sonuc.trim(), o.kullanici]);
    return r.rowCount ? { tamam: true } : y.code(409).send({ hata: 'Sonuç bekleyen bağımsız sörveyör kaydı yoktur.' });
  });

  // YG-1701 (A53-S2): tekrarlayan şikâyette Müşteri ve Paydaş Gelişim Uzmanı sistemsel neden incelemesi için Kalite Uzmanına yönlendirir.
  s.post('/garanti-sikayet/:id/kaliteye-yonlendir', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const { aciklama } = (i.body ?? {}) as { aciklama?: string };
    if (!(await rolVar(o.kullanici, [ONAYCI]))) return y.code(403).send({ hata: `Kaliteye yönlendirmeyi ${ONAYCI} yapar.` });
    if (!aciklama?.trim()) return y.code(400).send({ hata: 'Yönlendirme gerekçesini yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Sistemsel Neden İncelemesi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [g.kimlik])).rowCount) return y.code(409).send({ hata: 'Kayıt Kaliteye yönlendirilmiştir.' });
    await kartAc(b.db, { tur: 'Sistemsel Neden İncelemesi', kategori: 'gorev', baslik: `${g.kayit_no} · Tekrarlayan Şikâyet · Sistemsel Neden İncelemesi`, ozet: aciklama.trim().slice(0, 300), oncelik: 'Yüksek', sahipRol: await rolId(b.db, 'Kalite Uzmanı'), nesneTuru: 'Garanti Şikâyet', nesneKimligi: g.kimlik });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kaliteye Yönlendirildi', nesneTuru: 'Dosya', nesneKimligi: g.dosya_ref, gerekce: aciklama.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/garanti-sikayet/:id/itiraz-karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = await kayit((i.params as { id: string }).id, o.kullanici); if (!g) return yok(y);
    const { sonuc, gerekce } = (i.body ?? {}) as { sonuc?: string; gerekce?: string };
    if (!g.itiraz_zamani || g.itiraz_sonucu) return y.code(409).send({ hata: 'Karar bekleyen itiraz yoktur.' });
    if (g.karar_veren_ref === o.kullanici || !(await rolVar(o.kullanici, [g.itiraz_makami]))) return y.code(403).send({ hata: `İtirazı ilk kararı vermeyen ${g.itiraz_makami} inceler.` });
    if (!['Kabul', 'Kısmen Kabul', 'Ret'].includes(sonuc ?? '') || !gerekce?.trim()) return y.code(400).send({ hata: 'Sonuç (Kabul, Kısmen Kabul, Ret) ve gerekçe zorunludur.' });
    if (!(await garantiSikayetKayitGuncelle(b.db, { kimlik: esit(g.kimlik), itiraz_sonucu: null }, { itiraz_sonucu: sonuc, itiraz_gerekcesi: gerekce.trim(), itiraz_karar_veren_ref: o.kullanici, itiraz_karar_zamani: SIMDI })).rowCount) return y.code(409).send({ hata: 'Karar bekleyen itiraz yoktur.' }); // DNT-70
    await kartlariKapat(b.db, { tur: 'Şikâyet İtirazı', nesne: g.kimlik, durumDisi: ['Tamamlandı', 'İptal'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Şikâyet İtirazı: ${sonuc}`, nesneTuru: 'Dosya', nesneKimligi: g.dosya_ref, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sonuc };
  });
}
