import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { metinGetir } from './metin.js';
import { ek2Engeli, KURUMSAL_EPOSTA } from './sigorta_ek2.js';
import { sigortaAdresiBekleniyor, sigortayaHazirla } from './sigorta_gonderim.js';
import { SIMDI, dosyaAlanYaz } from './dosya_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
export const GORUS_ROLLERI = ['Operasyon Müdürü', 'Teknik Müdür']; // görüntüleme: dosyaya atanmış iki rol (YG-985); değeri yalnız Operasyon Müdürü girer (YDG-2)
export const YAT_DEGERI_ROLU = 'Operasyon Müdürü';
const GORUNUR = ['CEO', 'Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü', 'Hukuk, Risk ve Uyum Direktörü'];
const POLICE = 'Hukuk, Risk ve Uyum Direktörü';

/**
 * YDG-2 (CEO 29.12.2026, K-240'ın yerine): yat değerini yalnız Operasyon Müdürü girer: dosyanın atanmış Operasyon Müdürü veya Operasyon Müdürü rolünü
 * vekâleten (vekalet) ya da ikiz görevle (rol_atamasi İkiz Görev / Geçici Vekil) tutan kişi. Dayanağıyla girilen değer hemen kesinleşir; Teknik Müdür görüşü,
 * iki kişilik ortak karar ve uyuşmazlık kartı yoktur. Değer değişiklikleri denetim izinde kalır (YG-1716).
 */
/** U1-012 (K33): yat değeri sıfırdan büyük ve makul üst sınırın (1.000.000.000,00 EUR; yazım hatası koruması) altında olur. */
export const YAT_DEGERI_UST = 1_000_000_000;
export const yatDegeriSinirHatasi = (d: number): string | null => (!(d > 0) ? 'Yat değeri sıfırdan büyük olmalıdır; tutarı kontrol etmenizi rica ederiz.' : d > YAT_DEGERI_UST ? 'Yat değeri en çok 1.000.000.000,00 EUR olabilir; tutarı kontrol etmenizi rica ederiz.' : null);
/**
 * YDÖ-1 (CEO 01.01.2027): kayıtlı yatta Dosyayı Aç formuna önceki dosyanın kesin yat değeri ve dayanağı öneri olarak gelir. Değeri yine dosyanın Operasyon Müdürü
 * (YDG-2: vekili ya da ikizi) Dosyayı Aç ile onaylayarak girer; öneri kendiliğinden kaydedilmez. Yalnız yat değerini görebilen rol sahibine döner.
 */
export async function oncekiYatDegeri(db: Db, yat: string): Promise<{ deger: number; dayanak: string | null; tarih: string; dosyaNo: string } | null> {
  const r = (await db.query(`SELECT v.deger_eur, g.dayanak, v.kesinlesme_zamani, d.dosya_no FROM dosya d JOIN dosya_yat_degeri v ON v.dosya_ref = d.kimlik AND v.durum = 'Kesin'
      LEFT JOIN dosya_yat_degeri_gorusu g ON g.dosya_ref = d.kimlik AND g.rol = $2 WHERE d.yat_ref = $1 AND v.deger_eur IS NOT NULL ORDER BY v.kesinlesme_zamani DESC NULLS LAST LIMIT 1`, [yat, YAT_DEGERI_ROLU])).rows[0];
  return r ? { deger: Number(r.deger_eur), dayanak: r.dayanak ?? null, tarih: new Date(r.kesinlesme_zamani).toISOString(), dosyaNo: r.dosya_no } : null;
}
export const YAT_DEGERI_GORUR = GORUNUR;
export async function yatDegeriniGirebilir(db: Db, dosya: string, kullanici: string): Promise<boolean> {
  return (await import('./dosya_rolu.js')).dosyaRolunuTasir(db, dosya, kullanici, YAT_DEGERI_ROLU);
}

/** YDG-2: değer kesinleşince yat değeri görev kartları (Operasyon Müdürü ve eski Teknik Müdür görüşü) ve eski uyuşmazlık kartları kapanır; "Bekleyen" rozeti düşer. */
export async function yatDegeriKartlariniKapat(c: Db, dosya: string): Promise<void> {
  await kartlariKapat(c, { tur: 'Yat Değeri Görüşü', nesne: dosya, acik: true });
  await kartlariKapat(c, { tur: 'Yat Değeri Uyuşmazlığı', nesne: dosya, acik: true }, 'Yerine Geçti');
}

/** YG-126, YG-336: değer poliçe olay başı limitini aşıyorsa ek poliçe gerekir; limit tanımsızsa güvenli tarafta kalınır. */
export function ekPoliceDurumu(deger: number, limit: number | null): string {
  return limit === null || deger > limit ? 'Gerekli – bekleniyor' : 'Gerekli değil';
}

/** YG-1458: teklif / yat değeri oranının geçtiği en yüksek eşik. */
export function ekonomikEsik(tutar: number, deger: number): 60 | 70 | 80 | null {
  const o = (tutar * 100) / deger;
  return o >= 80 ? 80 : o >= 70 ? 70 : o >= 60 ? 60 : null;
}

/** YG-126, YDG-2: hasar dosyasında teklif gönderimi ve iş emri için kapı; acil ilk tedbir dışarıda. */
export async function yatDegeriEngeli(db: Db, dosya: string, isEmriTuru?: string): Promise<string | null> {
  if (isEmriTuru === 'AC') return null;
  const d = (await db.query(`SELECT d.hizmet_turu, v.durum, v.ek_police_durumu FROM dosya d LEFT JOIN dosya_yat_degeri v ON v.dosya_ref = d.kimlik WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (d.hizmet_turu !== 'Hasar onarımı') return null;
  if (d.durum !== 'Kesin') return 'Bu işlem için yat değerinin Operasyon Müdürü tarafından girilmesi bekleniyor.';
  // EKP-2 (CEO 31.12.2026): keşif iş emri (KN) ek poliçe beklemez; firma yalnız keşfe gider, yatta işlem yapmaz. Onarım, ek iş ve planlı hizmet bekler.
  if (isEmriTuru && isEmriTuru !== 'KN' && d.ek_police_durumu === 'Gerekli – bekleniyor') return 'Onarım iş emri için dosyaya özel ek poliçe bekleniyor; belgeyi Hukuk, Risk ve Uyum Direktörü Yat Değeri bölümünden yükler.';
  return null;
}

/** YG-1458: %60 uyarı, %70 değerlendirme görevi, %80 yat sahibine onaylı metin. Oran ve değer kart ve metinlerde yazılmaz. Her eşik dosyada bir kez. */
export async function ekonomikIzle(c: PoolClient, dosya: string, tutar: number): Promise<void> {
  const v = (await c.query(`SELECT v.deger_eur, d.dosya_no, d.yazisma_dili, d.vefat_isareti, d.dosya_niteligi, y.yat_adi FROM dosya_yat_degeri v JOIN dosya d ON d.kimlik = v.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE v.dosya_ref = $1 AND v.durum = 'Kesin'`, [dosya])).rows[0];
  if (!v) return;
  const esik = ekonomikEsik(tutar, Number(v.deger_eur));
  if (!esik) return;
  const kart = async (tur: string, baslik: string, rol: string) => { if (await birKez(c, `${tur}:${rol}`, dosya)) await kartAc(c, { tur, kategori: 'islem', baslik: `${v.dosya_no} · ${baslik}`, oncelik: 'Yüksek', sahipRol: await rolId(c, rol), nesneTuru: 'Dosya', nesneKimligi: dosya }); };
  await kart('Ekonomik Onarım Uyarısı', 'Ekonomik Onarım Uyarısı', 'Teknik Müdür');
  if (esik >= 70) await kart('Ekonomik Onarım Değerlendirmesi', 'Ekonomik Onarım Değerlendirmesi', 'Teknik Müdür');
  if (esik === 80) {
    await kart('Ekonomik Onarılamazlık', 'Ekonomik Onarılamazlık Değerlendirmesi', 'Ticari İşler Direktörü');
    const t = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [dosya])).rows[0];
    // YG-1458, BLD-57: sigortalı dosyada sigortaya ikili teyitle bildirim; kararına kadar yeni kalem eklenmez.
    if (v.dosya_niteligi === 'Sigorta bağlantılı' && await birKez(c, 'Ekonomik Kilit', dosya)) {
      await dosyaAlanYaz(c, dosya, { ekonomik_kilit: true });
      const sg = (await c.query(`SELECT s.sigortaci_adi, s.sigorta_hasar_dosya_no, p.eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [dosya])).rows[0];
      if (sg?.eposta) await sigortayaHazirla(c, { dosya, tur: 'BLD-57', nesne: dosya, alici: sg.eposta, konu: `${v.dosya_no} Bilgilendirme`, metin: await metinGetir(c, 'BLD-57', dilKod(v.yazisma_dili), { Kurum: sg.sigortaci_adi ?? '', Institution: sg.sigortaci_adi ?? '', 'Dosya No': v.dosya_no, 'File No': v.dosya_no, 'Hasar Dosya No': sg.sigorta_hasar_dosya_no ?? '---', 'Claim No': sg.sigorta_hasar_dosya_no ?? '---' }), acil: true });
      else await sigortaAdresiBekleniyor(c, dosya);
    }
    if (t && !v.vefat_isareti) await yatTarafinaYaz(c, { olay: `ekonomik:${dosya}`, kod: v.dosya_niteligi === 'Sigorta bağlantılı' ? 'BLD-58' : 'BLD-59', dil: dilKod(v.yazisma_dili), konu: `${v.dosya_no} Onarım Planı`, telefon: t.telefon, eposta: t.eposta, alanlar: { Yat: v.yat_adi, Yacht: v.yat_adi } });
  }
}

/** YG-1458: kilitli dosyada yeni kalem, yeni teklif ve ek iş emri beklemeye alınır. */
export async function ekonomikKilitEngeli(db: Db, dosya: string): Promise<string | null> {
  return (await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND ekonomik_kilit`, [dosya])).rowCount ? 'Sigorta şirketinin onarıma devam kararı bekleniyor; kararına kadar yeni kalem eklenmemektedir.' : null;
}

/**
 * YDG-2: yat değerini dayanağıyla kesinleştirir (yetki denetimi çağırandadır). POST /dosya/:id/yat-degeri ve SDL H2 tek formu (POST /dosya/:id/ekip-toplu) kullanır.
 * Değişiklik denetim izine yazılır (YG-1716); poliçe limiti aşılırsa ek poliçe kartı açılır.
 */
export async function yatDegeriKaydet(c: PoolClient, id: string, deger: number, dayanak: string, y: { kullanici: string; oturum?: string; adres?: string; iliski?: string }): Promise<{ durum: 'Kesin'; ekPolice: string }> {
  const d = (await c.query(`SELECT dosya_no, hizmet_turu FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
  const eski = (await c.query(`SELECT v.deger_eur, v.durum, v.ek_police_durumu, g.dayanak, g.kullanici_ref, g.zaman FROM dosya_yat_degeri v LEFT JOIN dosya_yat_degeri_gorusu g ON g.dosya_ref = v.dosya_ref AND g.rol = $2 WHERE v.dosya_ref = $1`, [id, YAT_DEGERI_ROLU])).rows[0];
  const degisti = eski?.durum === 'Kesin';
  await izYaz(c, { aktor: y.kullanici, oturum: y.oturum, eylem: degisti ? 'Yat Değeri Değişti' : 'Yat Değeri Girildi', nesneTuru: 'Dosya', nesneKimligi: id, eski: degisti ? { deger: Number(eski.deger_eur), dayanak: eski.dayanak ?? null, kullanici: eski.kullanici_ref ?? null, zaman: eski.zaman ?? null } : undefined, yeni: { rol: YAT_DEGERI_ROLU, deger, dayanak }, gerekce: dayanak, sonuc: 'Başarılı', adres: y.adres, iliski: y.iliski });
  await c.query(`INSERT INTO dosya_yat_degeri_gorusu (dosya_ref, rol, kullanici_ref, deger_eur, dayanak) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (dosya_ref, rol) DO UPDATE SET kullanici_ref = $3, deger_eur = $4, dayanak = $5, zaman = now()`, [id, YAT_DEGERI_ROLU, y.kullanici, deger, dayanak]);
  const limit = (await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'police_olay_basi_limit_eur'`)).rows[0]?.deger;
  const police = eski?.ek_police_durumu === 'Sağlandı' ? 'Sağlandı' : ekPoliceDurumu(deger, limit === undefined ? null : Number(limit));
  await c.query(`INSERT INTO dosya_yat_degeri (dosya_ref, durum, deger_eur, kesinlesme_zamani, ek_police_durumu) VALUES ($1,'Kesin',$2,now(),$3) ON CONFLICT (dosya_ref) DO UPDATE SET durum = 'Kesin', deger_eur = $2, kesinlesme_zamani = now(), ek_police_durumu = $3, guncelleme_zamani = now()`, [id, deger, police]);
  await yatDegeriKartlariniKapat(c, id);
  // Ek poliçe kartı: limit üstündeyse ve açık kart yoksa açılır (değer sonradan değişince yeniden açılabilir); gerek kalmadıysa açık kart kapanır.
  if (police === 'Gerekli – bekleniyor') { if (!(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Ek Poliçe' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [id])).rowCount) await kartAc(c, { tur: 'Ek Poliçe', kategori: 'islem', baslik: `${d.dosya_no} · Dosyaya Özel Ek Poliçe`, oncelik: 'Yüksek', sahipRol: await rolId(c, POLICE), nesneTuru: 'Dosya', nesneKimligi: id }); }
  else if (police === 'Gerekli değil') await kartlariKapat(c, { tur: 'Ek Poliçe', nesne: id, acik: true }, 'Yerine Geçti');
  return { durum: 'Kesin', ekPolice: police };
}

export function yatDegeriYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  // YG-1458: sigortanın yazılı kararını Dosya Sorumlusu tanımlı kanalla girer; oran ve değer ekrana gelmez.
  s.post('/dosya/:id/ekonomik-karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; kanal?: string; yetkili?: string; belge?: string; gonderen?: string };
    const d = UUID.test(id) ? (await b.db.query(`SELECT dosya_no, ekonomik_kilit, dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0] : null;
    if (!d || (d.dosya_sorumlusu_ref !== o.kullanici && d.yedek_sorumlu_ref !== o.kullanici)) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!d.ekonomik_kilit) return y.code(409).send({ hata: 'Bu dosyada sigorta kararı beklenmemektedir.' });
    if (!['Devam', 'Onarım Yapılmayacak'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (!['YATONET 360', 'KEP', 'E-imza', KURUMSAL_EPOSTA].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Telefon ve WhatsApp onay kanalı sayılmaz; tanımlı kanalı seçmenizi rica ederiz.' });
    if (!g.yetkili?.trim()) return y.code(400).send({ hata: 'Onaylayan yetkiliyi yazmanızı rica ederiz.' });
    if (g.kanal !== 'YATONET 360' && !(g.belge && UUID.test(g.belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi::text = $2`, [g.belge, id])).rowCount)) return y.code(400).send({ hata: 'Karar belgesini dosyaya yüklemenizi rica ederiz.' });
    if (g.kanal === KURUMSAL_EPOSTA) { const h = await ek2Engeli(b.db, id, g.gonderen, 0, o.kullanici); if (h) return y.code(409).send({ hata: h }); }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await dosyaAlanYaz(c, id, { ekonomik_kilit: g.karar !== 'Devam', ekonomik_karar: g.karar, ekonomik_karar_zamani: SIMDI });
      if (g.karar !== 'Devam') await kartAc(c, { tur: 'Hükmi Tam Ziya Kapanışı', kategori: 'gorev', baslik: `${d.dosya_no} · Sigorta Onarım Yapılmayacağını Bildirdi`, ozet: 'Dosya kapanışını Hükmi Tam Ziya nedeniyle başlatmanızı rica ederiz.', oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ekonomik Onarım Sigorta Kararı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { karar: g.karar, kanal: g.kanal, yetkili: g.yetkili.trim(), gonderen: g.gonderen?.trim() || null, belge: g.belge ?? null }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { karar: g.karar };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const atanmisRol = async (dosya: string, k: string) => (await b.db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [dosya, k, GORUS_ROLLERI])).rows.map((r) => r.rol as string);
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);

  // YG-985, YG-1172: yalnız dosyaya atanmış iki rol ve yetkili üst roller görür; diğerine kaydın varlığı da söylenmez.
  s.get('/dosya/:id/yat-degeri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const roller = await atanmisRol(id, o.kullanici); const girer = await yatDegeriniGirebilir(b.db, id, o.kullanici);
    if (!roller.length && !girer && !(await rolVar(o.kullanici, GORUNUR))) return yok(y);
    const v = (await b.db.query(`SELECT v.durum, v.deger_eur, v.ek_police_durumu, d.hizmet_turu FROM dosya d LEFT JOIN dosya_yat_degeri v ON v.dosya_ref = d.kimlik WHERE d.kimlik = $1`, [id])).rows[0];
    // YDG-2: kesin değerin dayanağı Operasyon Müdürü kaydındandır; Teknik Müdürün eski görüşü kayıtta kalır, ekranda gösterilmez.
    const om = (await b.db.query(`SELECT deger_eur, dayanak, zaman FROM dosya_yat_degeri_gorusu WHERE dosya_ref = $1 AND rol = $2`, [id, YAT_DEGERI_ROLU])).rows[0];
    return { durum: v?.durum ?? 'Bekliyor', deger: v?.deger_eur ?? null, dayanak: v?.durum === 'Kesin' ? (om?.dayanak ?? null) : null, ekPolice: v?.ek_police_durumu ?? null, gerekli: v?.hizmet_turu === 'Hasar onarımı', /* SDL H2: Dosya Ekibini Ata formunda alan gösterilir mi */ girebilir: girer, rollerim: roller, policeYukler: await rolVar(o.kullanici, [POLICE]) }; // CEO 31.12.2026: ek poliçe yükleme alanı yalnız Hukuk, Risk ve Uyum Direktörüne
  });

  // YDG-2 (CEO 29.12.2026): yat değerini yalnız Operasyon Müdürü (atanmış, vekil veya ikiz görevli) dayanağıyla girer; değer hemen kesinleşir. Değişiklik denetim izinde (YG-1716).
  s.post('/dosya/:id/yat-degeri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { deger?: number; dayanak?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await yatDegeriniGirebilir(b.db, id, o.kullanici))) return y.code(403).send({ hata: 'Yat değerini dosyanın Operasyon Müdürü girer.' });
    if (!(Number(g.deger) > 0) || !g.dayanak?.trim()) return y.code(400).send({ hata: 'Değer ve dayanak zorunludur.' });
    { const h = yatDegeriSinirHatasi(Number(g.deger)); if (h) return y.code(400).send({ hata: h }); }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await yatDegeriKaydet(c, id, Number(g.deger), g.dayanak.trim(), { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-336: ek poliçe yüklenince iş emri kapısı açılır. Bedel teklife yansımaz (YG-238).
  s.post('/dosya/:id/ek-police', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { belge } = (i.body ?? {}) as { belge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await rolVar(o.kullanici, [POLICE]))) return y.code(403).send({ hata: 'Ek poliçeyi Hukuk, Risk ve Uyum Direktörü kaydeder.' });
    if (!belge || !UUID.test(belge)) return y.code(400).send({ hata: 'Poliçe belgesi zorunludur.' });
    const r = await b.db.query(`UPDATE dosya_yat_degeri SET ek_police_durumu = 'Sağlandı', ek_police_belge_ref = $2, guncelleme_zamani = now() WHERE dosya_ref = $1 AND ek_police_durumu = 'Gerekli – bekleniyor'`, [id, belge]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu dosyada bekleyen ek poliçe yoktur.' });
    await kartlariKapat(b.db, { tur: 'Ek Poliçe', nesne: id });
    return { ekPolice: 'Sağlandı' };
  });
}

/**
 * YDG-2 kurulum eşitlemesi (genel, tekrar çalıştırılabilir; ikinci çalıştırmada hepsi 0):
 * 1) açık "Yat Değeri Uyuşmazlığı" kartları ve dosyanın güncel Operasyon Müdürü dışındaki kişilerin (Teknik Müdür) açık "Yat Değeri Görüşü" kartları Yerine Geçti;
 * 2) yat değeri kesin olmayıp Operasyon Müdürü görüşü olan dosyalar o değerle Kesin olur (denetim izine "YDG-2: yat değerini Operasyon Müdürü belirler");
 * 3) yalnız Teknik Müdür görüşü olan açık hasar dosyalarında Operasyon Müdürüne görev kartı açılır (yoksa). Teknik Müdür görüşü kayıtta kalır. Hiç görüşü olmayan eski
 *    dosyalara toplu kart açılmaz (demoda ~190 eski dosya; ekran sadeliği); onlarda Operasyon Müdürü ataması kartı açar.
 */
export async function ydg2Esitle(c: PoolClient): Promise<{ uyusmazlik: number; tmKarti: number; kesin: number; omKarti: number }> {
  const uyusmazlik = (await c.query(`SELECT kimlik FROM is_karti WHERE tur = 'Yat Değeri Uyuşmazlığı' AND kapanma_zamani IS NULL`)).rows.length
    ? await kartlariKapat(c, { tur: 'Yat Değeri Uyuşmazlığı', acik: true }, 'Yerine Geçti') : 0;
  let tmKarti = 0;
  for (const k of (await c.query(`SELECT k.kimlik FROM is_karti k WHERE k.tur = 'Yat Değeri Görüşü' AND k.kapanma_zamani IS NULL
      AND NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref::text = k.nesne_kimligi AND a.rol = $1 AND a.bitis_zamani IS NULL AND a.kullanici_ref = k.sahip_kullanici_ref)`, [YAT_DEGERI_ROLU])).rows) tmKarti += await kartlariKapat(c, { kimlik: k.kimlik, acik: true }, 'Yerine Geçti');
  let kesin = 0;
  const limit = (await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'police_olay_basi_limit_eur'`)).rows[0]?.deger;
  for (const x of (await c.query(`SELECT g.dosya_ref, g.deger_eur, g.dayanak, g.kullanici_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, v.durum, v.ek_police_durumu FROM dosya_yat_degeri_gorusu g JOIN dosya d ON d.kimlik = g.dosya_ref
      LEFT JOIN dosya_yat_degeri v ON v.dosya_ref = g.dosya_ref WHERE g.rol = $1 AND v.durum IS DISTINCT FROM 'Kesin'`, [YAT_DEGERI_ROLU])).rows) {
    const deger = Number(x.deger_eur);
    const police = x.ek_police_durumu === 'Sağlandı' ? 'Sağlandı' : ekPoliceDurumu(deger, limit === undefined ? null : Number(limit));
    await c.query(`INSERT INTO dosya_yat_degeri (dosya_ref, durum, deger_eur, kesinlesme_zamani, ek_police_durumu) VALUES ($1,'Kesin',$2,now(),$3) ON CONFLICT (dosya_ref) DO UPDATE SET durum = 'Kesin', deger_eur = $2, kesinlesme_zamani = now(), ek_police_durumu = $3, guncelleme_zamani = now()`, [x.dosya_ref, deger, police]);
    await izYaz(c, { aktor: x.kullanici_ref, eylem: 'Yat Değeri Girildi', nesneTuru: 'Dosya', nesneKimligi: x.dosya_ref, eski: { durum: x.durum ?? null }, yeni: { rol: YAT_DEGERI_ROLU, deger, dayanak: x.dayanak }, gerekce: 'YDG-2: yat değerini Operasyon Müdürü belirler', sonuc: 'Başarılı' });
    await yatDegeriKartlariniKapat(c, x.dosya_ref);
    if (police === 'Gerekli – bekleniyor' && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Ek Poliçe' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [x.dosya_ref])).rowCount) await kartAc(c, { tur: 'Ek Poliçe', kategori: 'islem', baslik: `${x.dosya_no} · Dosyaya Özel Ek Poliçe`, oncelik: 'Yüksek', sahipRol: await rolId(c, POLICE), nesneTuru: 'Dosya', nesneKimligi: x.dosya_ref });
    kesin++;
  }
  let omKarti = 0;
  for (const x of (await c.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, a.kullanici_ref FROM dosya d JOIN dosya_ekibi_atamasi a ON a.dosya_ref = d.kimlik AND a.rol = $1 AND a.bitis_zamani IS NULL
      LEFT JOIN dosya_yat_degeri v ON v.dosya_ref = d.kimlik
      WHERE d.hizmet_turu = 'Hasar onarımı' AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND v.durum IS DISTINCT FROM 'Kesin'
        AND EXISTS (SELECT 1 FROM dosya_yat_degeri_gorusu g WHERE g.dosya_ref = d.kimlik AND g.rol = 'Teknik Müdür')
        AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Yat Değeri Görüşü' AND k.nesne_kimligi = d.kimlik::text AND k.sahip_kullanici_ref = a.kullanici_ref AND k.kapanma_zamani IS NULL)`, [YAT_DEGERI_ROLU])).rows) {
    await kartAc(c, { tur: 'Yat Değeri Görüşü', kategori: 'islem', baslik: `${x.dosya_no} · Yat Değeri`, ozet: 'Yat değerini dayanağıyla giriniz; girdiğiniz değer kesinleşir.', sahipKullanici: x.kullanici_ref, nesneTuru: 'Dosya', nesneKimligi: x.kimlik });
    omKarti++;
  }
  return { uyusmazlik, tmKarti, kesin, omKarti };
}
