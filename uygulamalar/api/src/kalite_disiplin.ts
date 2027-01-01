import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

const KY = 'Kalite Uzmanı'; const KMY = 'Kalite Uzmanı'; const KM = 'Kalite Uzmanı'; const HRUD = 'Hukuk, Risk ve Uyum Direktörü'; // R01: kalite onayları Direktörde

/** YG-1687: eksik kontrol kaydı: planlanan zamanından 24 saat geçmiş, sonucu ve kanıtı girilmemiş kontrol noktası; sonucu girilmiş ama ölçüm cihazı bağlanmamış test kaydı. */
const EKSIKLER = `
  SELECT 'Kontrol Noktası' tur, n.kimlik, n.kontrol_noktasi_no no, d.dosya_no, d.kimlik dosya, n.planlanan_zaman zaman, 'Sonuç ve kanıt girilmedi' eksik,
         (SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Kalite Uzmanı' AND a.bitis_zamani IS NULL LIMIT 1) kontrolor
    FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref
   WHERE n.serbest_birakma_zamani IS NULL AND n.kanit_surum_ref IS NULL AND n.planlanan_zaman < $1::timestamptz - interval '24 hours' AND d.statu NOT IN ('Kapalı') AND e.statu NOT IN ('İptal', 'Yerine Geçti')
  UNION ALL
  SELECT 'Test Kaydı', t.kimlik, t.test_no, d.dosya_no, d.kimlik, t.olusturma_zamani, 'Ölçüm cihazı bağlanmadı',
         (SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Kalite Uzmanı' AND a.bitis_zamani IS NULL LIMIT 1)
    FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref
   WHERE t.sonuc IS NOT NULL AND cardinality(t.cihazlar) = 0 AND t.olusturma_zamani > $1::timestamptz - interval '90 days'`;

/** YG-1687: aylık Kalite Uzmanı Raporu (kontrol sayısı, açılan uygunsuzluk, kayıt tamlığı); Kalite Uzmanı "Onaya Gönder" → Kalite Uzmanı. */
export async function kaliteKontrolorAylikRapor(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const bas = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1, 1)); const bit = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1));
  const donem = bas.toISOString().slice(0, 7);
  if (!(await birKez(db, 'kalite-kontrolor-aylik', donem))) return false;
  const p = [`${donem}-01T00:00:00+03:00`, `${bit.toISOString().slice(0, 10)}T00:00:00+03:00`];
  const l = (await db.query(`SELECT h.ad_soyad,
      (SELECT count(*)::int FROM kontrol_noktasi n WHERE h.kimlik = ANY(n.dogrulayanlar) AND n.serbest_birakma_zamani >= $1 AND n.serbest_birakma_zamani < $2) kontrol,
      (SELECT count(*)::int FROM kontrol_noktasi n WHERE h.kimlik = ANY(n.dogrulayanlar) AND n.serbest_birakma_zamani >= $1 AND n.serbest_birakma_zamani < $2 AND n.kanit_surum_ref IS NOT NULL) kanitli,
      (SELECT count(*)::int FROM uygunsuzluk u WHERE u.acan_ref = h.kimlik AND u.olusturma_zamani >= $1 AND u.olusturma_zamani < $2) uygunsuzluk
    FROM kullanici_hesabi h WHERE h.kimlik IN (SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'Kalite Uzmanı' AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')}) ORDER BY h.ad_soyad`, p)).rows;
  const satir = l.map((x) => `${x.ad_soyad}: kontrol ${x.kontrol}, uygunsuzluk ${x.uygunsuzluk}, kayıt tamlığı ${x.kontrol ? `%${Math.round((100 * x.kanitli) / x.kontrol)}` : '—'}`);
  await kartAc(db, { tur: 'Kalite Uzmanı Raporu', kategori: 'onay', baslik: `${donem} · Kalite Uzmanı Raporu · Aylık`, ozet: (satir.length ? satir.join(' · ') : 'Dönemde kayıtlı Kalite Uzmanı yoktur.').slice(0, 1500), zincir: [await rolId(db, HRUD)], nesneTuru: 'Kalite Uzmanı Raporu', nesneKimligi: donem, simdi });
  return true;
}

/** YG-1687: her Ocak yıllık Saha Geri Bildirimi (kontrol listeleri ve test formları kullanım verisi); Kalite Uzmanı görüşünü yazıp "Onaya Gönder" → Hukuk, Risk ve Uyum Direktörü (Ek II araç setinin sahibi). */
export async function sahaGeriBildirimiYillik(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); if (ist.getUTCMonth() !== 0) return false;
  const yil = ist.getUTCFullYear() - 1;
  if (!(await birKez(db, 'saha-geri-bildirimi', String(yil)))) return false;
  const p = [`${yil}-01-01T00:00:00+03:00`, `${yil + 1}-01-01T00:00:00+03:00`];
  const kl = (await db.query(`SELECT count(*)::int n FROM kontrol_listesi_kaydi WHERE olusturma_zamani >= $1 AND olusturma_zamani < $2`, p).catch(() => ({ rows: [{ n: null }] }))).rows[0].n;
  const tg = (await db.query(`SELECT test_grubu g, count(*)::int n, count(*) FILTER (WHERE sonuc IS NOT NULL AND sonuc <> 'Başarılı')::int b FROM test_kaydi WHERE olusturma_zamani >= $1 AND olusturma_zamani < $2 GROUP BY 1 ORDER BY 2 DESC`, p)).rows;
  const ozet = `Kontrol listesi kaydı ${kl ?? '—'} · Test formları: ${tg.length ? tg.map((x) => `${x.g} ${x.n} (başarısız ${x.b})`).join(', ') : 'kayıt yok'}. Saha geri bildirimini arz notuna yazarak Kalite Uzmanına gönderiniz.`;
  await kartAc(db, { tur: 'Saha Geri Bildirimi', kategori: 'onay', baslik: `${yil} · Saha Geri Bildirimi · Yıllık`, ozet: ozet.slice(0, 1500), zincir: [await rolId(db, HRUD)], nesneTuru: 'Saha Geri Bildirimi', nesneKimligi: String(yil), simdi });
  return true;
}

/** YG-1587 (A16-4): ayın ilk günü Teknik Müdüre aylık örneklem öz kontrolü; önceki ayda teknik raporu onaylanan dosyalardan rastgele en az 5 dosya (azsa tümü). */
export async function teknikOrneklemAylik(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const bas = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1, 1)); const bit = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1));
  const donem = bas.toISOString().slice(0, 7);
  if (!(await birKez(db, 'teknik-orneklem', donem))) return false;
  const l = (await db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE EXISTS (SELECT 1 FROM teknik_rapor r WHERE r.dosya_ref = d.kimlik AND r.olusturma_zamani >= $1::date AND r.olusturma_zamani < $2::date) ORDER BY random() LIMIT 5`, [`${donem}-01`, bit.toISOString().slice(0, 10)])).rows.map((r) => r.dosya_no as string);
  await kartAc(db, { tur: 'Aylık Örneklem Öz Kontrolü', kategori: 'gorev', baslik: `${donem} · Aylık Örneklem Öz Kontrolü (${l.length} dosya)`, ozet: l.length ? `Teknik rapor, ölçüm ve kanıt tutarlılığını kontrol ediniz: ${l.join(', ')}.` : 'Dönemde teknik raporu olan dosya yoktur.', sahipRol: await rolId(db, 'Teknik Müdür'), sonZaman: new Date(`${bit.toISOString().slice(0, 10)}T00:00:00+03:00`.replace(/-01T/, '-15T')), nesneTuru: 'Teknik Örneklem', nesneKimligi: donem, simdi });
  return true;
}

/** YG-1689 (¶2436, ¶2447): kalite verisi doğrulama; tamlık (sonuç girilmiş kontrol noktasında kanıt yok, açık uygunsuzlukta hedef zamanı yok), tutarlılık (kapalı uygunsuzlukta kapanış kanıtı yok), tekillik (aynı iş emrinde aynı ölçüt ve durumla mükerrer açık uygunsuzluk). */
const VERI_SORUNLARI = `
  SELECT 'Tamlık' boyut, n.kimlik, n.kontrol_noktasi_no no, d.dosya_no, 'Kontrol noktası serbest bırakılmış ancak kanıt sürümü yok' sorun, (SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Kalite Uzmanı' AND a.bitis_zamani IS NULL LIMIT 1) sorumlu
    FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.serbest_birakma_zamani IS NOT NULL AND n.kanit_surum_ref IS NULL
  UNION ALL SELECT 'Tamlık', u.kimlik, u.uygunsuzluk_no, d.dosya_no, 'Açık uygunsuzlukta hedef zamanı yok', u.acan_ref FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.statu NOT IN ('Kapalı', 'Geçersiz') AND u.hedef_zamani IS NULL
  UNION ALL SELECT 'Tutarlılık', u.kimlik, u.uygunsuzluk_no, d.dosya_no, 'Kapalı uygunsuzlukta kapanış kanıtı veya kapatan yok', u.acan_ref FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.statu = 'Kapalı' AND (u.kapanis_kaniti_ref IS NULL OR u.kapanis_yetkilisi_ref IS NULL)
  UNION ALL SELECT 'Tekillik', u.kimlik, u.uygunsuzluk_no, d.dosya_no, 'Aynı iş emrinde aynı ölçüt ve durumla mükerrer açık uygunsuzluk', u.acan_ref FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref
    WHERE u.statu NOT IN ('Kapalı', 'Geçersiz') AND EXISTS (SELECT 1 FROM uygunsuzluk x WHERE x.kimlik <> u.kimlik AND x.is_emri_ref IS NOT DISTINCT FROM u.is_emri_ref AND x.dosya_ref = u.dosya_ref AND x.dayanak_olcut = u.dayanak_olcut AND x.gercek_durum = u.gercek_durum AND x.statu NOT IN ('Kapalı', 'Geçersiz') AND x.olusturma_zamani < u.olusturma_zamani)`;

/** SDL-M9: kritik ölçüm cihazlarının ara doğrulama vadesi (son ara doğrulama veya kalibrasyondan 6 ay). */
const CIHAZ_VADE = `SELECT kimlik, ad, seri_no, (coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) + interval '6 months')::date vade FROM olcum_cihazi WHERE kritik AND kabul AND coalesce(durum, '') <> 'Karantina' AND coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) IS NOT NULL`;

export type KaliteListeSatiri = { kimlik: string; tur: string; no: string; dosya_no: string | null; aciklama: string; kirmizi: boolean; eylem: 'Tamamlatma İste' | null; istendi: boolean };
/**
 * SDL-M9 (CEO 31.12.2026, karar 105): Kalite periyodik işleri tek "Kalite Kontrol Listesi"nde. Satırlar anlık hesaplanır:
 * kalite verisi doğrulama (tamlık, tutarlılık, tekillik), eksik kontrol kayıtları (planlanan zamandan 24 saat geçti), açık uygunsuzluk süreleri
 * (geçen ve 48 saat içinde dolacak) ve kritik cihaz ara doğrulama vadeleri (geçen ve 3 ay içinde gelecek). Süre aşımları ayrı kart değildir; listede kırmızı satırdır.
 */
export async function kaliteKontrolListesi(db: Pool | PoolClient, simdi = new Date()): Promise<KaliteListeSatiri[]> {
  const l: KaliteListeSatiri[] = [];
  for (const x of (await db.query(`SELECT x.*, EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Kontrol Kaydı Düzeltme' AND k.nesne_kimligi = x.kimlik::text AND k.durum = 'Bekliyor') istendi FROM (${EKSIKLER}) x ORDER BY x.zaman LIMIT 200`, [simdi])).rows)
    l.push({ kimlik: x.kimlik, tur: `Eksik Kontrol Kaydı · ${x.tur}`, no: x.no, dosya_no: x.dosya_no, aciklama: x.eksik, kirmizi: true, eylem: null, istendi: x.istendi });
  for (const u of (await db.query(`SELECT u.kimlik, u.uygunsuzluk_no, u.sinif, u.hedef_zamani, d.dosya_no FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.statu NOT IN ('Kapalı', 'Geçersiz') AND u.hedef_zamani < $1::timestamptz + interval '48 hours' ORDER BY u.hedef_zamani LIMIT 200`, [simdi])).rows) {
    const gecti = new Date(u.hedef_zamani) < simdi;
    l.push({ kimlik: u.kimlik, tur: gecti ? 'Uygunsuzluk Süresi Geçti' : 'Uygunsuzluk Süresi 48 Saat İçinde Doluyor', no: u.uygunsuzluk_no, dosya_no: u.dosya_no, aciklama: `${u.sinif} · Hedef ${new Date(u.hedef_zamani).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}`, kirmizi: gecti, eylem: null, istendi: false });
  }
  const bugun = new Date(simdi.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  for (const c of (await db.query(`SELECT * FROM (${CIHAZ_VADE}) c WHERE c.vade < $1::date + interval '3 months' ORDER BY c.vade`, [bugun]).catch(() => ({ rows: [] as Record<string, unknown>[] }))).rows as { kimlik: string; ad: string; seri_no: string; vade: Date | string }[]) {
    const v = typeof c.vade === 'string' ? c.vade : new Date(c.vade.getTime() - c.vade.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    l.push({ kimlik: c.kimlik, tur: v < bugun ? 'Kritik Cihaz Ara Doğrulaması Gecikti' : 'Kritik Cihaz Ara Doğrulaması Yaklaşıyor', no: c.seri_no, dosya_no: null, aciklama: `${c.ad} · Vade ${v.split('-').reverse().join('.')}`, kirmizi: v < bugun, eylem: null, istendi: false });
  }
  for (const x of (await db.query(`SELECT x.*, EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Kalite Verisi Tamamlatma' AND k.nesne_kimligi = x.kimlik::text AND k.durum = 'Bekliyor') istendi FROM (${VERI_SORUNLARI}) x ORDER BY x.boyut, x.dosya_no LIMIT 200`)).rows)
    l.push({ kimlik: x.kimlik, tur: `Kalite Verisi · ${x.boyut}`, no: x.no, dosya_no: x.dosya_no, aciklama: x.sorun, kirmizi: false, eylem: x.sorumlu ? 'Tamamlatma İste' : null, istendi: x.istendi });
  return l.sort((a, b) => Number(b.kirmizi) - Number(a.kirmizi));
}

/**
 * SDL-M9: her ay tek "Kalite Kontrol Listesi" görevi Kalite Uzmanına (rol sahibi yoksa Hukuk, Risk ve Uyum Direktörüne); eski haftalık "Eksik Kontrol Kayıtları",
 * haftalık "Uygunsuzluk Süre Raporu" ve aylık "Kalite Verisi Doğrulama" kartlarının yerine geçer. Önceki ayın açık listesi Yerine Geçti olur. Ayda bir kez.
 */
export async function kaliteKontrolListesiAylik(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const donem = ist.toISOString().slice(0, 7);
  if (!(await birKez(db, 'kalite-kontrol-listesi', donem))) return false;
  const l = await kaliteKontrolListesi(db, simdi); const kirmizi = l.filter((x) => x.kirmizi).length;
  const ku = await rolId(db, KMY); const sahip = (await rolSahipleri(db, ku)).length ? ku : await rolId(db, HRUD);
  const { kartlariKapat } = await import('./is_motoru.js');
  const eski = (await db.query(`SELECT kimlik FROM is_karti WHERE tur = 'Kalite Kontrol Listesi' AND durum IN ('Bekliyor', 'İade Edildi') AND nesne_kimligi <> $1`, [donem])).rows.map((r) => r.kimlik as string);
  if (eski.length) await kartlariKapat(db, { kimlik: eski, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
  const son = new Date(`${new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)}T17:00:00+03:00`);
  await kartAc(db, { tur: 'Kalite Kontrol Listesi', kategori: 'gorev', baslik: `${donem} · Kalite Kontrol Listesi`, ozet: l.length ? `${l.length} satır${kirmizi ? ` · ${kirmizi} süre aşımı (kırmızı)` : ''}. Satırları ay içinde kapatınız; liste anlık güncellenir.` : 'Bu ay için açık kalite işi yoktur.', oncelik: kirmizi ? 'Yüksek' : undefined, sahipRol: sahip, sonZaman: son, nesneTuru: 'Kalite Kontrol Listesi', nesneKimligi: donem, simdi });
  return true;
}

/** YG-1689 (¶2452): üç ayda bir (Ocak, Nisan, Temmuz, Ekim) önümüzdeki 3 ayda ara doğrulaması gelen kritik cihazlar; Kalite Uzmanı "Onaya Gönder" → Hukuk, Risk ve Uyum Direktörü (kalibrasyon programının sahibi). */
export async function kritikCihazAraDogrulamaTakvimi(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const ay = ist.getUTCMonth(); if (ay % 3 !== 0) return false;
  const ceyrek = `${ist.getUTCFullYear()}-Q${ay / 3 + 1}`;
  if (!(await birKez(db, 'kritik-cihaz-ara-dogrulama', ceyrek))) return false;
  const l = (await db.query(`SELECT ad, seri_no, (coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) + interval '6 months')::date::text vade FROM olcum_cihazi WHERE kritik AND kabul AND coalesce(durum, '') <> 'Karantina' AND coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) + interval '6 months' < $1::date + interval '3 months' ORDER BY 3`, [ist.toISOString().slice(0, 10)]).catch(async () => db.query(`SELECT ad, seri_no, (coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) + interval '6 months')::date::text vade FROM olcum_cihazi WHERE kritik AND kabul AND coalesce(ara_dogrulama_tarihi, kalibrasyon_tarihi) + interval '6 months' < $1::date + interval '3 months' ORDER BY 3`, [ist.toISOString().slice(0, 10)]))).rows;
  await kartAc(db, { tur: 'Kritik Cihaz Ara Doğrulama Takvimi', kategori: 'onay', baslik: `${ceyrek} · Kritik Cihaz Ara Doğrulama Takvimi`, ozet: (l.length ? l.map((x) => `${x.ad} ${x.seri_no}: ${x.vade.split('-').reverse().join('.')}`).join(' · ') : 'Önümüzdeki 3 ayda ara doğrulaması gelen kritik cihaz yoktur.').slice(0, 1500), zincir: [await rolId(db, HRUD)], nesneTuru: 'Kritik Cihaz Takvimi', nesneKimligi: ceyrek, simdi });
  return true;
}

/** YG-1691 (¶2340): ayın ilk günü Aylık Kalite Göstergeleri (Hukuk, Risk ve Uyum Direktörlüğü göstergeleri: ilk seferde kabul, yeniden iş, test başarı, kritik kontrol tamlığı, garanti); Kalite Uzmanı "Hukuk, Risk ve Uyum Direktörüne Gönder". */
export async function aylikKaliteGostergeleri(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const donem = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  if (!(await birKez(db, 'aylik-kalite-gostergeleri', donem))) return false;
  const { gostergeleriHesapla } = await import('./gosterge.js');
  const l = (await gostergeleriHesapla(db, (x) => x === 'Hukuk, Risk ve Uyum Direktörlüğü')).concat((await gostergeleriHesapla(db, () => true)).filter((x) => x.kod === 'G-9.6-6'));
  const ozet = l.map((x) => `${x.ad}: ${x.deger === null ? 'veri yok' : `${String(x.deger).replace('.', ',')} ${x.birim}`}`).join(' · ');
  await kartAc(db, { tur: 'Aylık Kalite Göstergeleri', kategori: 'onay', baslik: `${donem} · Aylık Kalite Göstergeleri`, ozet: ozet.slice(0, 1500), zincir: [await rolId(db, HRUD)], nesneTuru: 'Aylık Kalite Göstergeleri', nesneKimligi: donem, simdi });
  return true;
}

/** DNT-162: düzeltme ve tamamlatma kartları, kayıt artık eksik listesinde görünmüyorsa (sorun giderildiyse) kendiliğinden kapanır; dönemsel görevde çalışır. */
export async function cozulenKartlariKapat(db: Pool | PoolClient, simdi = new Date()): Promise<number> {
  const veri = new Set((await db.query(`SELECT x.kimlik::text k FROM (${VERI_SORUNLARI}) x`)).rows.map((r) => r.k as string));
  const eksik = new Set((await db.query(`SELECT x.kimlik::text k FROM (${EKSIKLER}) x`, [simdi])).rows.map((r) => r.k as string));
  let n = 0;
  for (const k of (await db.query(`SELECT tur, nesne_kimligi FROM is_karti WHERE durum = 'Bekliyor' AND tur IN ('Kalite Verisi Tamamlatma', 'Kontrol Kaydı Düzeltme')`)).rows)
    if (!(k.tur === 'Kalite Verisi Tamamlatma' ? veri : eksik).has(k.nesne_kimligi)) { await kartKapat(db, k.tur, k.nesne_kimligi); n++; }
  return n;
}

export function kaliteDisiplinYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, [KY, KMY, KM]])).rowCount);
  // R01: Kalite Uzmanının kendi kontrol kayıtlarının eksik takibi ve düzeltme istemi denetim işidir; kimse kendi işini denetlemez, eski Kalite Yöneticisi/Müdürü gözetimi Hukuk, Risk ve Uyum Direktöründedir.
  const denetler = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, HRUD])).rowCount);
  s.get('/kalite/eksik-kontrol-kayitlari', oturumlu, async (i, y) => {
    if (!(await denetler(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT x.*, h.ad_soyad kontrolor_adi, EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Kontrol Kaydı Düzeltme' AND k.nesne_kimligi = x.kimlik::text AND k.durum = 'Bekliyor') istendi FROM (${EKSIKLER}) x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.kontrolor ORDER BY x.zaman LIMIT 200`, [new Date()])).rows;
  });
  // YG-1685: Kalite Uzmanı takvimi (7 gün): kontrolörü olduğu dosyalarda kontrol noktaları ve tanıklıklar, katıldığı TPL-07/08/09 toplantıları; bekleyen garanti yeniden doğrulamaları.
  s.get('/kalite/takvim', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const k = i.oturum!.kullanici;
    const noktalar = (await b.db.query(`SELECT n.kimlik, n.kontrol_noktasi_no no, n.nokta_turu tur, n.planlanan_zaman zaman, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref
      WHERE n.serbest_birakma_zamani IS NULL AND n.planlanan_zaman BETWEEN now() - interval '1 day' AND now() + interval '7 days' AND EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $1 AND a.rol IN ('Kalite Uzmanı', 'Yedek Kalite Uzmanı') AND a.bitis_zamani IS NULL) ORDER BY n.planlanan_zaman`, [k])).rows;
    const toplantilar = (await b.db.query(`SELECT t.kimlik, t.tpl_kod tur, t.konu no, t.baslangic zaman, (SELECT dosya_no FROM dosya WHERE kimlik = t.dosya_ref) dosya_no FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik AND p.kullanici_ref = $1 WHERE t.tpl_kod IN ('TPL-07', 'TPL-08', 'TPL-09') AND t.baslangic BETWEEN now() AND now() + interval '7 days' ORDER BY t.baslangic`, [k])).rows;
    const garanti = (await b.db.query(`SELECT g.kimlik, g.kayit_no, d.dosya_no FROM is_karti c JOIN garanti_sikayet g ON g.kimlik::text = c.nesne_kimligi JOIN dosya d ON d.kimlik = g.dosya_ref WHERE c.tur = 'Garanti Yeniden Doğrulama' AND c.durum = 'Bekliyor' AND (c.sahip_kullanici_ref = $1 OR c.sahip_rol_ref IN (SELECT e.rol_ref FROM ${ETKIN_ROL_ATAMASI} e WHERE e.kullanici_ref = $1 AND e.atama_durumu = 'Aktif')) ORDER BY c.olusturma_zamani`, [k])).rows;
    return { olaylar: [...noktalar, ...toplantilar].sort((a, c) => +new Date(a.zaman) - +new Date(c.zaman)), garanti };
  });
  // SDL-M9: aylık Kalite Kontrol Listesi satırları (Kalite Uzmanı ve Hukuk, Risk ve Uyum Direktörü görür).
  s.get('/kalite/kontrol-listesi', oturumlu, async (i, y) => {
    const k = i.oturum!.kullanici; if (!(await yetkili(k)) && !(await denetler(k))) return yok(y);
    return kaliteKontrolListesi(b.db);
  });
  s.get('/kalite/veri-dogrulama', oturumlu, async (i, y) => {
    if (!(await yetkili(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT x.*, h.ad_soyad sorumlu_adi, EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Kalite Verisi Tamamlatma' AND k.nesne_kimligi = x.kimlik::text AND k.durum = 'Bekliyor') istendi FROM (${VERI_SORUNLARI}) x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.sorumlu ORDER BY x.boyut, x.dosya_no LIMIT 200`)).rows;
  });
  s.post('/kalite/veri-dogrulama/:id/tamamlatma-iste', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await yetkili(o.kullanici))) return yok(y);
    const x = (await b.db.query(`SELECT * FROM (${VERI_SORUNLARI}) x WHERE x.kimlik = $1`, [id])).rows[0]; if (!x) return yok(y);
    if (!x.sorumlu) return y.code(409).send({ hata: 'Kaydın sorumlusu belirlenemedi.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Kalite Verisi Tamamlatma' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Tamamlatma istenmiştir.' });
    await kartAc(b.db, { tur: 'Kalite Verisi Tamamlatma', kategori: 'gorev', baslik: `${x.dosya_no} · ${x.no} · Kayıt Tamamlatma`, ozet: `${x.boyut}: ${x.sorun}.`, oncelik: 'Yüksek', sahipKullanici: x.sorumlu, hazirlayan: o.kullanici, nesneTuru: x.boyut, nesneKimligi: id });
    return { tamam: true };
  });
  s.post('/kalite/eksik-kontrol-kaydi/:id/duzeltme-iste', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await denetler(o.kullanici))) return yok(y);
    const x = (await b.db.query(`SELECT * FROM (${EKSIKLER}) x WHERE x.kimlik = $2`, [new Date(), id])).rows[0]; if (!x) return yok(y);
    if (!x.kontrolor) return y.code(409).send({ hata: 'Dosyada Kalite Uzmanı atanmamıştır; önce atama yapınız.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Kontrol Kaydı Düzeltme' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu kayıt için düzeltme istenmiştir.' });
    await kartAc(b.db, { tur: 'Kontrol Kaydı Düzeltme', kategori: 'gorev', baslik: `${x.dosya_no} · ${x.no} · Kayıt Düzeltme`, ozet: `${x.tur}: ${x.eksik}. Kaydı tamamlayınız.`, oncelik: 'Yüksek', sahipKullanici: x.kontrolor, hazirlayan: o.kullanici, nesneTuru: x.tur, nesneKimligi: id });
    await bildir(b.db, { olay: `kontrol-duzeltme:${id}:${Date.now()}`, kullanicilar: [x.kontrolor], baslik: `Kayıt Düzeltme İstendi: ${x.no}`, ozet: x.eksik });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kontrol Kaydı Düzeltme İstendi', nesneTuru: x.tur, nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  void rolSahipleri;
}
