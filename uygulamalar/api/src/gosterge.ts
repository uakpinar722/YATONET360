import { TOD_BIRIMI } from './birim.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { zorunluFormlar } from './zorunlu_form.js';
import { ASGARI_GRUP } from './analiz.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;
const ISG = 'Risk Uzmanı'; const RAMAK_KART = 'Ramak Kala Önlemi';
type Tanim = { kod: string; ad: string; tablo: string; birim: string; yon: 'dusuk' | 'yuksek'; birimAdi: string; sahip?: string; sql?: string; hesap?: (db: Db) => Promise<number | null> };
// ORG-B1 (CEO 24.12.2026): gösterge sahibi birim direktörlüktür; Teknik ve Operasyon göstergelerinin sahip rolü (rapor kataloğu) ayrıca yazılır.
const TOD = TOD_BIRIMI; const KL = 'Hukuk, Risk ve Uyum Direktörlüğü'; const FY = 'Strateji ve Paydaş İlişkileri Direktörlüğü'; const MF = 'Ticari İşler Direktörlüğü';
const ONAY = `('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')`;
const oran = (pay: string, payda: string) => `SELECT CASE WHEN (${payda}) > 0 THEN round(100.0 * (${pay}) / (${payda}), 1) END n, (${payda})::int orneklem`;

/** Cilt I §9 Tablo 9.5, 9.6, 9.7 ve 9.10 göstergeleri; hesap kaynakları YATONET 360 kayıtlarıdır. */
export const GOSTERGELER: Tanim[] = [
  { kod: 'G-9.5-1', ad: 'İlk yanıt süresi', tablo: '9.5', birim: 'saat', yon: 'dusuk', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: `SELECT round(avg(extract(epoch FROM tamamlanma - baslangic) / 3600)::numeric, 1) n FROM dosya_sure WHERE tur = 'İlk Yanıt' AND tamamlanma > now() - interval '30 days'` },
  { kod: 'G-9.5-2', ad: 'Keşif planlama süresi', tablo: '9.5', birim: 'saat', yon: 'dusuk', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: `SELECT round(avg(extract(epoch FROM k.olusturma_zamani - d.olusturma_zamani) / 3600)::numeric, 1) n FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.olusturma_zamani > now() - interval '30 days'` },
  { kod: 'G-9.5-3', ad: 'Teklif çevrim süresi', tablo: '9.5', birim: 'saat', yon: 'dusuk', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: `SELECT round(avg(extract(epoch FROM tamamlanma - baslangic) / 3600)::numeric, 1) n FROM dosya_sure WHERE tur = 'Teklif' AND tamamlanma > now() - interval '90 days'` },
  { kod: 'G-9.5-4', ad: 'Kilometre taşı uyumu', tablo: '9.5', birim: '%', yon: 'yuksek', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: oran(`SELECT count(*) FROM dosya_sure WHERE bitis < now() AND bitis > now() - interval '90 days' AND tamamlanma IS NOT NULL AND tamamlanma <= bitis`, `SELECT count(*) FROM dosya_sure WHERE bitis < now() AND bitis > now() - interval '90 days'`) },
  { kod: 'G-9.5-5', ad: 'Bekleyen karar yaşı', tablo: '9.5', birim: 'saat', yon: 'dusuk', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: `SELECT round(avg(extract(epoch FROM now() - olusturma_zamani) / 3600)::numeric, 1) n FROM is_karti WHERE kategori = 'onay' AND durum = 'Bekliyor'` },
  { kod: 'G-9.5-6', ad: 'Alternatif kapasite kapsamı', tablo: '9.5', birim: '%', yon: 'yuksek', birimAdi: FY, sql: oran(`SELECT count(*) FROM (SELECT y.ana_brans FROM brans_yetkinligi y JOIN kurulus k ON k.kimlik = y.kurulus_ref WHERE k.ag_statusu = 'Aktif' GROUP BY y.ana_brans HAVING count(DISTINCT y.kurulus_ref) >= 2) x`, `SELECT count(*) FROM deger_listesi WHERE liste_kodu = 'LST_ANA_BRANS'`) },
  { kod: 'G-9.6-1', ad: 'İlk seferde kabul', tablo: '9.6', birim: '%', yon: 'yuksek', birimAdi: KL, sql: oran(`SELECT count(DISTINCT x.is_emri_ref) FROM kabul_kaydi x WHERE x.olusturma_zamani > now() - interval '180 days' AND NOT EXISTS (SELECT 1 FROM uygunsuzluk u WHERE u.is_emri_ref = x.is_emri_ref)`, `SELECT count(DISTINCT is_emri_ref) FROM kabul_kaydi WHERE olusturma_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.6-2', ad: 'Yeniden iş oranı', tablo: '9.6', birim: '%', yon: 'dusuk', birimAdi: KL, sql: oran(`SELECT count(DISTINCT u.is_emri_ref) FROM uygunsuzluk u JOIN is_emri e ON e.kimlik = u.is_emri_ref WHERE e.statu IN ('Tamamlandı', 'Kapalı') AND e.olusturma_zamani > now() - interval '180 days'`, `SELECT count(*) FROM is_emri WHERE statu IN ('Tamamlandı', 'Kapalı') AND olusturma_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.6-3', ad: 'Kritik kontrol tamlığı', tablo: '9.6', birim: '%', yon: 'yuksek', birimAdi: KL, sql: oran(`SELECT count(*) FROM kontrol_noktasi WHERE planlanan_zaman < now() AND planlanan_zaman > now() - interval '180 days' AND serbest_birakma_zamani IS NOT NULL AND kanit_belge_ref IS NOT NULL AND serbest_birakma_zamani::date <= planlanan_zaman::date + 1`, `SELECT count(*) FROM kontrol_noktasi WHERE planlanan_zaman < now() AND planlanan_zaman > now() - interval '180 days'`) },
  { kod: 'G-9.6-4', ad: 'Test başarı oranı', tablo: '9.6', birim: '%', yon: 'yuksek', birimAdi: KL, sql: oran(`SELECT count(*) FROM test_kaydi WHERE onceki_test_ref IS NULL AND sonuc = 'Başarılı' AND olusturma_zamani > now() - interval '180 days'`, `SELECT count(*) FROM test_kaydi WHERE onceki_test_ref IS NULL AND sonuc IS NOT NULL AND olusturma_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.6-5', ad: 'Teslim dosyası tamlığı', tablo: '9.6', birim: '%', yon: 'yuksek', birimAdi: KL, hesap: async (db) => { const l = (await db.query(`SELECT kimlik FROM dosya WHERE statu IN ('Kapalı', 'Teknik Kapalı') AND coalesce(kapanis_zamani, guncelleme_zamani) > now() - interval '180 days' ORDER BY coalesce(kapanis_zamani, guncelleme_zamani) DESC LIMIT 200`)).rows; if (!l.length) return null; let t = 0; for (const d of l) if ((await zorunluFormlar(db, d.kimlik)).every((f) => f.var)) t++; return Math.round((1000 * t) / l.length) / 10; } },
  { kod: 'G-9.6-6', ad: 'Garanti bildirim oranı', tablo: '9.6', birim: '%', yon: 'dusuk', birimAdi: TOD, sahip: 'Teknik Müdür', sql: oran(`SELECT count(*) FROM garanti_sikayet WHERE olusturma_zamani > now() - interval '365 days'`, `SELECT count(*) FROM dosya WHERE statu IN ('Kapalı', 'Teknik Kapalı') AND coalesce(kapanis_zamani, guncelleme_zamani) > now() - interval '365 days'`) },
  { kod: 'G-9.7-1', ad: 'Risk değerlendirmesi tamlığı', tablo: '9.7', birim: '%', yon: 'yuksek', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: oran(`SELECT count(DISTINCT k.dosya_ref) FROM kesif k WHERE k.olusturma_zamani > now() - interval '180 days' AND EXISTS (SELECT 1 FROM on_degerlendirme o WHERE o.dosya_ref = k.dosya_ref)`, `SELECT count(DISTINCT dosya_ref) FROM kesif WHERE olusturma_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.7-2', ad: 'Ramak kala bildirimi (30 gün)', tablo: '9.7', birim: 'adet', yon: 'yuksek', birimAdi: KL, sql: `SELECT count(*) n FROM ramak_kala WHERE zaman > now() - interval '30 days'` },
  { kod: 'G-9.7-3', ad: 'İş durdurma kapanışı', tablo: '9.7', birim: '%', yon: 'yuksek', birimAdi: KL, sql: oran(`SELECT count(*) FROM uygunsuzluk WHERE is_durduruldu AND statu = 'Kapalı' AND kapanis_kaniti_ref IS NOT NULL AND kapanis_yetkilisi_ref IS NOT NULL`, `SELECT count(*) FROM uygunsuzluk WHERE is_durduruldu AND statu = 'Kapalı'`) },
  { kod: 'G-9.7-4', ad: 'Çevresel olay (90 gün)', tablo: '9.7', birim: 'adet', yon: 'dusuk', birimAdi: KL, sql: `SELECT count(*) n FROM acil_mudahale a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE (a.olay_turu = 'Kirlilik' OR a.can_cevre_riski) AND d.olusturma_zamani > now() - interval '90 days'` },
  { kod: 'G-9.7-5', ad: 'Süresi dolmuş zorunlu belgesi olan aktif firma', tablo: '9.7', birim: 'adet', yon: 'dusuk', birimAdi: FY, sql: `SELECT count(DISTINCT s.kurulus_ref) n FROM sicil_belgesi s JOIN kurulus k ON k.kimlik = s.kurulus_ref WHERE k.ag_statusu = 'Aktif' AND s.gecerlilik_bitis < current_date AND NOT EXISTS (SELECT 1 FROM sicil_belgesi y WHERE y.kurulus_ref = s.kurulus_ref AND y.tur = s.tur AND y.gecerlilik_bitis >= current_date)` },
  { kod: 'G-9.7-6', ad: 'Düzeltici faaliyet etkinliği', tablo: '9.7', birim: '%', yon: 'yuksek', birimAdi: KL, sql: oran(`SELECT count(*) FROM uygunsuzluk WHERE statu = 'Kapalı' AND hedef_zamani IS NOT NULL AND kapanis_zamani <= hedef_zamani AND kapanis_zamani > now() - interval '180 days'`, `SELECT count(*) FROM uygunsuzluk WHERE statu = 'Kapalı' AND hedef_zamani IS NOT NULL AND kapanis_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.10-1', ad: 'Teklif dönüşü', tablo: '9.10', birim: '%', yon: 'yuksek', birimAdi: MF, sql: oran(`SELECT count(*) FROM fiyat_teklifi WHERE karar IN ${ONAY} AND karar_zamani > now() - interval '180 days'`, `SELECT count(*) FROM fiyat_teklifi WHERE karar IS NOT NULL AND karar_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.10-2', ad: 'Onaylı kapsam sapması (90 gün değişiklik)', tablo: '9.10', birim: 'adet', yon: 'dusuk', birimAdi: TOD, sahip: 'Operasyon Müdürü', sql: `SELECT count(*) n FROM degisiklik_protokolu WHERE olusturma_zamani > now() - interval '90 days'` },
  { kod: 'G-9.10-3', ad: 'Bütçe uyumu', tablo: '9.10', birim: '%', yon: 'yuksek', birimAdi: TOD, sahip: 'Teknik Müdür', sql: oran(`SELECT count(DISTINCT f.dosya_ref) FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.statu = 'Karar' AND f.karar IN ${ONAY} AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND NOT EXISTS (SELECT 1 FROM is_karti c WHERE c.tur = 'Bütçe Erken Uyarısı' AND c.nesne_kimligi = f.dosya_ref::text)`, `SELECT count(DISTINCT f.dosya_ref) FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.statu = 'Karar' AND f.karar IN ${ONAY} AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')`) },
  { kod: 'G-9.10-4', ad: 'Hakediş doğruluğu', tablo: '9.10', birim: '%', yon: 'yuksek', birimAdi: MF, sql: oran(`SELECT count(*) FROM hakedis WHERE statu <> 'Reddedildi' AND olusturma_zamani > now() - interval '180 days'`, `SELECT count(*) FROM hakedis WHERE olusturma_zamani > now() - interval '180 days'`) },
  { kod: 'G-9.10-5', ad: 'Tahsilat yaşı (vadesi geçen ortalama)', tablo: '9.10', birim: 'gün', yon: 'dusuk', birimAdi: MF, sql: `SELECT round(avg(current_date - vade)::numeric, 1) n FROM musteri_faturasi WHERE durum IN ('Faturalandı', 'Kısmi Tahsil') AND vade < current_date` },
  { kod: 'G-9.10-6', ad: 'Kalitesizlik maliyeti (12 ay garanti iş emri)', tablo: '9.10', birim: 'EUR', yon: 'dusuk', birimAdi: TOD, sahip: 'Teknik Müdür', sql: `SELECT coalesce(sum(firma_bedeli_eur), 0) n FROM is_emri WHERE is_emri_turu = 'GR' AND olusturma_zamani > now() - interval '365 days'` },
  // YG-783: tahsilat süresi = fatura tarihinden son tahsilata gün; son 90 günde tamamen tahsil edilen faturalar. Sigortada en çok 30, diğerlerinde en çok 15 gün.
  { kod: 'G-9.10-7', ad: 'Tahsilat süresi – sigorta (en çok 30 gün)', tablo: '9.10', birim: 'gün', yon: 'dusuk', birimAdi: MF, sql: `SELECT round(avg(t.son - f.fatura_tarihi)::numeric, 1) n FROM musteri_faturasi f JOIN (SELECT fatura_ref, max(tarih) son FROM tahsilat GROUP BY 1) t ON t.fatura_ref = f.kimlik WHERE f.durum = 'Tahsil Edildi' AND f.muhatap = 'Sigorta Şirketi' AND t.son > current_date - 90` },
  { kod: 'G-9.10-8', ad: 'Tahsilat süresi – diğer müşteriler (en çok 15 gün)', tablo: '9.10', birim: 'gün', yon: 'dusuk', birimAdi: MF, sql: `SELECT round(avg(t.son - f.fatura_tarihi)::numeric, 1) n FROM musteri_faturasi f JOIN (SELECT fatura_ref, max(tarih) son FROM tahsilat GROUP BY 1) t ON t.fatura_ref = f.kimlik WHERE f.durum = 'Tahsil Edildi' AND f.muhatap <> 'Sigorta Şirketi' AND t.son > current_date - 90` },
];

export type Sonuc = { kod: string; ad: string; tablo: string; deger: number | null; birim: string; birimAdi: string; hedef: number | null; renk: 'yesil' | 'sari' | 'kirmizi' | null; durum: string; guven: string; orneklem: number | null };

/**
 * YG-743: güven düzeyi. Veri yoksa değer sıfır gösterilmez; örneklem asgari grup sayısının (analiz.ts) altındaysa yetersiz veri sayılır ve
 * renk verilmez; göstergenin kaynak tablosunda kalite kuralı eşiğini aşan açık veri hatası varsa işaretlenir. Göstergeler kayıttan anlık hesaplanır.
 */
export function guvenDuzeyi(deger: number | null, orneklem: number | null, birim: string, kaliteUyari: boolean): string {
  if (deger === null) return 'Veri yok';
  if (birim !== 'adet' && orneklem !== null && orneklem < ASGARI_GRUP) return 'Yetersiz veri';
  if (kaliteUyari) return 'Kalite eşiği aşıldı';
  return 'Yeterli';
}

/** Cilt I §9.12: hedef ve eşik veri oluşmadan rastgele belirlenmez; tanımsızken "Başlangıç dönemi" gösterilir. */
export async function gostergeleriHesapla(db: Db, gor: (birim: string) => boolean): Promise<Sonuc[]> {
  const h = new Map((await db.query(`SELECT kod, hedef, uyari_esigi, kritik_esik FROM gosterge_hedefi`)).rows.map((r) => [r.kod, r]));
  const kaliteKaynak = (await db.query(`SELECT k.kaynak FROM kalite_kurali k WHERE k.durum = 'Yürürlükte' AND (SELECT count(*) FROM veri_hatasi v WHERE v.kural_kod = k.kod AND v.durum <> 'Giderildi') > k.esik`)).rows.flatMap((r) => String(r.kaynak).split(/,\s*/));
  const l: Sonuc[] = [];
  for (const g of GOSTERGELER) {
    if (!gor(g.birimAdi)) continue;
    const sql = g.sql?.startsWith('SELECT round(avg(') ? g.sql.replace('SELECT round(avg(', 'SELECT count(*)::int orneklem, round(avg(') : g.sql;
    const satir = g.hesap ? { n: await g.hesap(db), orneklem: null } : (await db.query(sql!)).rows[0]; const v = satir.n; const deger = v === null || v === undefined ? null : Number(v);
    const orneklem = satir.orneklem === null || satir.orneklem === undefined ? null : Number(satir.orneklem);
    const kaynakTablo = /FROM (\w+)/.exec(g.sql ?? '')?.[1]; const guven = guvenDuzeyi(deger, orneklem, g.birim, Boolean(kaynakTablo && kaliteKaynak.includes(kaynakTablo)));
    const e = h.get(g.kod); let renk: Sonuc['renk'] = null; let durum = deger === null ? 'Veri yok' : 'Başlangıç dönemi';
    if (e && deger !== null) { const kotu = (x: number) => (g.yon === 'dusuk' ? deger > x : deger < x); renk = e.kritik_esik !== null && kotu(Number(e.kritik_esik)) ? 'kirmizi' : e.uyari_esigi !== null && kotu(Number(e.uyari_esigi)) ? 'sari' : 'yesil'; durum = { yesil: 'Hedefte', sari: 'İnceleme gerekli', kirmizi: 'Kritik sapma' }[renk]; }
    if (guven === 'Yetersiz veri') renk = null;
    l.push({ kod: g.kod, ad: g.ad, tablo: g.tablo, deger, birim: g.birim, birimAdi: g.birimAdi, hedef: e?.hedef !== undefined && e?.hedef !== null ? Number(e.hedef) : null, renk, durum, guven, orneklem });
  }
  return l;
}

export function gostergeYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  // Cilt I §9.3: hedef ve eşiği iş sahibi belirler; CEO ve GMY yürürlüğe alır. Değişiklik izlenir.
  s.post('/gosterge/hedef', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await rolVar(o.kullanici, ['CEO', 'Genel Müdür Yardımcısı']))) return yok(y);
    const g = (i.body ?? {}) as { kod?: string; hedef?: number | null; uyari?: number | null; kritik?: number | null; gerekce?: string };
    if (!GOSTERGELER.some((x) => x.kod === g.kod) || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Gösterge ve gerekçe zorunludur.' });
    const n = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number(x));
    if ([g.hedef, g.uyari, g.kritik].some((x) => n(x) !== null && Number.isNaN(n(x)))) return y.code(400).send({ hata: 'Sayısal değer giriniz.' });
    const eski = (await b.db.query(`SELECT hedef, uyari_esigi, kritik_esik FROM gosterge_hedefi WHERE kod = $1`, [g.kod])).rows[0] ?? null;
    await b.db.query(`INSERT INTO gosterge_hedefi (kod, hedef, uyari_esigi, kritik_esik, gerekce, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (kod) DO UPDATE SET hedef = EXCLUDED.hedef, uyari_esigi = EXCLUDED.uyari_esigi, kritik_esik = EXCLUDED.kritik_esik, gerekce = EXCLUDED.gerekce, guncelleyen_ref = EXCLUDED.guncelleyen_ref, zaman = now()`, [g.kod, n(g.hedef), n(g.uyari), n(g.kritik), g.gerekce.trim(), o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gösterge Hedefi', nesneTuru: 'Gösterge', nesneKimligi: g.kod!, eski, yeni: { hedef: n(g.hedef), uyari: n(g.uyari), kritik: n(g.kritik) }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // Cilt I Tablo 9.7: ramak kala bildirimi tüm ekiplerden; cezalandırıcı değildir.
  s.post('/ramak-kala', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' && o.grup !== 'İş Birliği Firması') return yok(y);
    const g = (i.body ?? {}) as { aciklama?: string; faaliyet?: string; dosya?: string };
    if (!g.aciklama?.trim() || !g.faaliyet?.trim()) return y.code(400).send({ hata: 'Faaliyet ve açıklama zorunludur.' });
    const id = (await b.db.query(`INSERT INTO ramak_kala (faaliyet, aciklama, dosya_ref, bildiren_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [g.faaliyet.trim(), g.aciklama.trim(), g.dosya && /^[0-9a-f-]{36}$/.test(g.dosya) ? g.dosya : null, o.kullanici])).rows[0].kimlik as string;
    // Risk Uzmanı 120 saat içinde önlem faaliyeti atar (karne: Ramak kala faaliyet süresi).
    const { kartAc } = await import('./is_motoru.js'); const { rolId } = await import('./ihbar.js');
    await kartAc(b.db, { tur: RAMAK_KART, kategori: 'gorev', baslik: `Ramak Kala Önlemi · ${g.faaliyet.trim().slice(0, 60)}`, ozet: g.aciklama.trim().slice(0, 200), sahipRol: await rolId(b.db, ISG), sonZaman: new Date(Date.now() + 120 * 3_600_000), nesneTuru: 'ramak_kala', nesneKimligi: String(id) });
    return { tamam: true };
  });
  const isgMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, ISG])).rowCount);
  s.get('/ramak-kala', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await isgMi(o.kullanici))) return yok(y);
    return {
      bildirimler: (await b.db.query(`SELECT r.kimlik::text, r.faaliyet, r.aciklama, r.zaman, h.ad_soyad bildiren, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, r.onlem, s.ad_soyad sorumlu, r.onlem_hedef_tarihi::text, r.onlem_atama_zamani,
        r.zaman + interval '120 hours' son FROM ramak_kala r JOIN kullanici_hesabi h ON h.kimlik = r.bildiren_ref LEFT JOIN dosya d ON d.kimlik = r.dosya_ref LEFT JOIN kullanici_hesabi s ON s.kimlik = r.onlem_sorumlu_ref
        WHERE r.onlem IS NULL OR r.zaman > now() - interval '90 days' ORDER BY (r.onlem IS NULL) DESC, r.zaman DESC LIMIT 200`)).rows,
      kisiler: (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} JOIN rol r ON r.kimlik = a.rol_ref WHERE r.kullanici_gruplari = 'LGM İç Rolü' ORDER BY h.ad_soyad`)).rows,
    };
  });
  s.post('/ramak-kala/:id/onlem', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { onlem?: string; sorumlu?: string; hedefTarih?: string };
    if (!/^\d{1,18}$/.test(id) || o.grup !== 'LGM İç Rolü' || !(await isgMi(o.kullanici))) return yok(y);
    if (!g.onlem?.trim() || !g.sorumlu || !/^\d{4}-\d{2}-\d{2}$/.test(g.hedefTarih ?? '')) return y.code(400).send({ hata: 'Önlem, sorumlu ve hedef tarih zorunludur.' });
    if (!(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1`, [g.sorumlu])).rowCount) return y.code(400).send({ hata: 'Sorumlu bulunamadı.' });
    const r = await b.db.query(`UPDATE ramak_kala SET onlem = $2, onlem_sorumlu_ref = $3, onlem_hedef_tarihi = $4, onlem_atama_zamani = now(), onlem_atayan_ref = $5 WHERE kimlik = $1 AND onlem IS NULL`, [id, g.onlem.trim().slice(0, 2000), g.sorumlu, g.hedefTarih, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Önlem atanmıştır veya kayıt bulunamadı.' });
    const { kartKapat, kartAc } = await import('./is_motoru.js'); await kartKapat(b.db, RAMAK_KART, id);
    await kartAc(b.db, { tur: 'Ramak Kala Önlem Faaliyeti', kategori: 'gorev', baslik: `Ramak Kala Önlemi: ${g.onlem.trim().slice(0, 60)}`, ozet: `Hedef tarih ${g.hedefTarih!.split('-').reverse().join('.')}`, sahipKullanici: g.sorumlu, sonZaman: new Date(`${g.hedefTarih}T18:00:00+03:00`), nesneTuru: 'ramak_kala', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ramak Kala Önlemi Atandı', nesneTuru: 'ramak_kala', nesneKimligi: id, yeni: { onlem: g.onlem.trim(), sorumlu: g.sorumlu, hedef: g.hedefTarih }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
