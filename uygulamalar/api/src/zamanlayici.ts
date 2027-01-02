import type { FastifyInstance } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { birKez, disKapilari, sigortaAdresiMi } from './bildirim.js';
import { istekBaglami } from './denetim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { hesapGuncelle, oturumlariSonlandir } from './kimlik_arayuz.js';
import { SIMDI, esit, gonderimKayitGuncelle } from './bildirim_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/** Gecikme eşiği: son başarılı bitişten bu yana periyodun üç katı geçtiyse iş gecikmiş sayılır. */
const GECIKME_KAT = 3;
/** DNT-110: bitmemiş turun başka süreçten yeniden alınabileceği süre: periyot, en az 15 dakika, en çok 2 saat. */
export const turKirasiSn = (ms: number) => Math.min(Math.max(Math.round(ms / 1000), 900), 7200);

/**
 * YG-1316: zamanlanmış iş grubu tekil çalışır; önceki tur bitmeden yeni tur başlamaz, çakışma kaydedilir. Her tur başlangıç, bitiş,
 * süre ve hata bilgisiyle zamanlanmis_is_durumu tablosuna yazılır; bir işin hatası gruptaki diğer işleri durdurmaz.
 */
/** YG-1354: işlerin döndürdüğü sayı ve dizilerden etkilenen kayıt sayısı. */
const etkilenen = (l: PromiseSettledResult<unknown>[]) => l.reduce((t, r) => t + (r.status !== 'fulfilled' ? 0 : typeof r.value === 'number' ? r.value : Array.isArray(r.value) ? r.value.length : 0), 0);

/**
 * YG-1354: uzun süren işi genel iş kaydıyla çalıştırır (kimlik, başlama-bitiş, deneme, sonuç, etkilenen kayıt). Kullanıcının başlattığı iş
 * bitince başlatana bildirim gider. İş, etkilenen kayıt sayısını döndürür.
 */
/** CEO 15.12.2026: Görev Türü Eşikleri seçim listesi (araclar/gorev_turleri_cikar.ts ile koddan üretilir). */
let gorevTurListesi: string[] | null = null;
const gorevTurleri = () => (gorevTurListesi ??= JSON.parse(readFileSync(join(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), 'veri', 'sablon', 'gorev_turleri.json'), 'utf8')) as string[]);

export async function arkaPlanIsi(db: Pool, g: { tur: string; baslatan?: string | null; nesneTuru?: string; nesneKimligi?: string; deneme?: number }, is: () => Promise<number>): Promise<{ kimlik: string; sonuc: 'Tamamlandı' | 'Hata'; etkilenen: number }> {
  const kimlik = (await db.query(`INSERT INTO arka_plan_isi (tur, kaynak, baslatan_ref, nesne_turu, nesne_kimligi, deneme, iliski_kimligi) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [g.tur, g.baslatan ? 'Kullanıcı' : 'Zamanlanmış', g.baslatan ?? null, g.nesneTuru ?? null, g.nesneKimligi ?? null, g.deneme ?? 1, istekBaglami.getStore()?.iliski ?? null])).rows[0].kimlik as string;
  let sonuc: 'Tamamlandı' | 'Hata' = 'Tamamlandı'; let n = 0; let hata: string | null = null;
  try { n = await is(); } catch (h) { sonuc = 'Hata'; hata = String((h as Error)?.message ?? h).slice(0, 500); }
  await db.query(`UPDATE arka_plan_isi SET bitis = now(), sonuc = $2, etkilenen_kayit = $3, hata = $4 WHERE kimlik = $1`, [kimlik, sonuc, n, hata]);
  if (g.baslatan) await (await import('./bildirim.js')).bildir(db, { olay: `arka-plan:${kimlik}`, kullanicilar: [g.baslatan], baslik: sonuc === 'Tamamlandı' ? `İşlem Tamamlandı: ${g.tur}` : `İşlem Tamamlanamadı: ${g.tur}`, ozet: sonuc === 'Tamamlandı' ? `${n} kayıt işlendi.` : 'Hata kaydedildi; Bilgi İşlem incelemektedir.' });
  if (hata) throw Object.assign(new Error(hata), { arkaPlanIsi: kimlik });
  return { kimlik, sonuc, etkilenen: n };
}

export function isZamanlayici(db: Pool, hataYaz: (m: string) => void) {
  const calisiyor = new Set<string>();
  const tur = async (ad: string, etki: string, ms: number, isler: () => Promise<unknown>[]) => {
    // Çalışan turun kaydı henüz yazılmamış olabilir; çakışma satırı yoksa oluşturur.
    const cakisma = async () => { await db.query(`INSERT INTO zamanlanmis_is_durumu (ad, etki, periyot_sn, cakisma_sayisi, son_cakisma) VALUES ($1,$2,$3,1,now()) ON CONFLICT (ad) DO UPDATE SET cakisma_sayisi = zamanlanmis_is_durumu.cakisma_sayisi + 1, son_cakisma = now(), guncelleme_zamani = now()`, [ad, etki, Math.round(ms / 1000)]).catch(() => {}); return 'Çakışma' as const; };
    if (calisiyor.has(ad)) return cakisma();
    calisiyor.add(ad); const bas = Date.now(); const iliski = `is:${randomUUID()}`; // YG-1146: her tur kendi ilişki kimliğiyle izlenir
    let aldi = false;
    try {
      // DNT-110: tur veritabanında da sahiplenilir; ikinci bir program süreci (yeniden başlatma anı, birden çok sunucu) aynı işi aynı anda çalıştırmaz.
      // Bitmemiş tur KIRA süresi dolunca (çöken süreç) yeniden alınabilir.
      aldi = Boolean((await db.query(`INSERT INTO zamanlanmis_is_durumu (ad, etki, periyot_sn, son_baslangic, iliski_kimligi) VALUES ($1,$2,$3,now(),$4) ON CONFLICT (ad) DO UPDATE SET etki = EXCLUDED.etki, periyot_sn = EXCLUDED.periyot_sn, son_baslangic = now(), iliski_kimligi = EXCLUDED.iliski_kimligi, guncelleme_zamani = now()
        WHERE zamanlanmis_is_durumu.son_baslangic IS NULL OR zamanlanmis_is_durumu.son_bitis >= zamanlanmis_is_durumu.son_baslangic OR zamanlanmis_is_durumu.son_baslangic < now() - make_interval(secs => $5) RETURNING ad`, [ad, etki, Math.round(ms / 1000), iliski, turKirasiSn(ms)])).rowCount);
      if (!aldi) return await cakisma();
      // YG-1354: tur genel iş kaydıyla izlenir; kayıt etkilemeyen ve hatasız turun kaydı tutulmaz.
      const ik = (await db.query(`INSERT INTO arka_plan_isi (tur, kaynak, iliski_kimligi) VALUES ($1,'Zamanlanmış',$2) RETURNING kimlik`, [ad, iliski])).rows[0].kimlik as string;
      const sonuclar = await istekBaglami.run({ iliski }, () => Promise.allSettled(isler()));
      const hatalar = sonuclar.flatMap((r) => (r.status === 'rejected' ? [String((r.reason as Error)?.message ?? r.reason)] : []));
      hatalar.forEach(hataYaz);
      const n = etkilenen(sonuclar);
      if (!n && !hatalar.length) await db.query(`DELETE FROM arka_plan_isi WHERE kimlik = $1`, [ik]);
      else await db.query(`UPDATE arka_plan_isi SET bitis = now(), sonuc = $2, etkilenen_kayit = $3, hata = $4 WHERE kimlik = $1`, [ik, hatalar.length ? 'Hata' : 'Tamamlandı', n, hatalar[0]?.slice(0, 500) ?? null]);
      await db.query(`UPDATE zamanlanmis_is_durumu SET son_bitis = now(), son_sure_ms = $2, son_hata = $3, hata_sayisi = hata_sayisi + $4, guncelleme_zamani = now() WHERE ad = $1`, [ad, Date.now() - bas, hatalar[0] ?? null, hatalar.length ? 1 : 0]);
      return 'Tamamlandı' as const;
    } catch (h) {
      hataYaz((h as Error).message);
      if (aldi) await db.query(`UPDATE zamanlanmis_is_durumu SET son_bitis = now(), son_hata = $2, hata_sayisi = hata_sayisi + 1, guncelleme_zamani = now() WHERE ad = $1`, [ad, String((h as Error).message).slice(0, 500)]).catch(() => {}); // tur kilidi açık kalmasın
      return 'Hata' as const;
    } finally { calisiyor.delete(ad); }
  };
  return {
    tur,
    zamanla: (ad: string, etki: string, ms: number, isler: () => Promise<unknown>[]) => setInterval(() => { void tur(ad, etki, ms, isler); }, ms),
  };
}

/**
 * YG-1000: 90 gün kullanılmayan (dış hesap kuralıyla aynı süre) veya bağlı entegrasyonu kapalı ya da askıda olan hizmet hesabı askıya alınır;
 * hesap girişe kapanır, oturumları sonlanır ve sahibi role görev açılır.
 */
export async function hizmetHesabiIsle(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(`UPDATE hizmet_hesabi_envanteri v SET durum = 'Askıda', askiya_alma_nedeni = CASE WHEN e.durum IN ('Askıda', 'Kapalı') THEN 'Çağıran entegrasyon ' || lower(e.durum) ELSE '90 gündür kullanılmadı' END
    FROM hizmet_hesabi_envanteri x LEFT JOIN entegrasyon_tanimi e ON e.kimlik = x.entegrasyon_ref
    WHERE v.kullanici_ref = x.kullanici_ref AND v.durum = 'Aktif' AND (e.durum IN ('Askıda', 'Kapalı') OR coalesce(x.son_kullanim, x.olusturma_zamani) < $1::timestamptz - interval '90 days')
    RETURNING v.kullanici_ref, v.sahip_rol_ref, v.askiya_alma_nedeni`, [simdi]);
  for (const r of rows) {
    await hesapGuncelle(db, { kimlik: r.kullanici_ref, hesap_durumu: 'Aktif' }, { hesap_durumu: 'Askıda' });
    await oturumlariSonlandir(db, { kullanici: r.kullanici_ref }, 'Güvenlik sınırlaması');
    await kartAc(db, { tur: 'Hizmet Hesabı Askıya Alındı', kategori: 'gorev', baslik: `Hizmet Hesabı Askıda · ${r.kullanici_ref}`, ozet: `${r.askiya_alma_nedeni}. Hesap gerekli değilse kapanış yöntemiyle kapatınız; gerekliyse çağıran sistemi doğrulayıp yeniden etkinleştiriniz.`, sahipRol: r.sahip_rol_ref, nesneTuru: 'Hizmet Hesabı', nesneKimligi: r.kullanici_ref });
  }
  return rows.length;
}

/**
 * YG-1316: gecikmiş, takılmış veya çakışan iş için Bilgi İşlem Uzmanına saatte en çok bir uyarı; etkilenen çıktılar uyarıda yazılır.
 * F5a-B4 (CEO 27.12.2026, A): aynı iş için bekleyen kart varken yenisi açılmaz; iş sonraki çalışmasında zamanında ve hatasız tamamlanınca kart kendiliğinden kapanır.
 */
export async function zamanlanmisIsDenetimi(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(`SELECT ad, etki, periyot_sn, son_baslangic, son_bitis, son_cakisma, son_hata,
      (son_bitis IS NULL OR son_bitis < $1::timestamptz - make_interval(secs => periyot_sn * $2)) AND son_baslangic < $1::timestamptz - make_interval(secs => periyot_sn * $2) gecikti,
      son_cakisma > $1::timestamptz - interval '1 hour' cakisti
    FROM zamanlanmis_is_durumu`, [simdi, GECIKME_KAT]);
  const saat = simdi.toISOString().slice(0, 13); let n = 0;
  // F5a-B4: gecikmeyen, çakışmayan ve son çalışması hatasız biten işin bekleyen uyarı kartı kendiliğinden kapanır.
  const iyi = rows.filter((r) => !r.gecikti && !r.cakisti && r.son_bitis && !r.son_hata).map((r) => r.ad as string);
  if (iyi.length) { const { kartGuncelle, kartlariKapat } = await import('./is_motoru.js'); const s = { tur: 'Zamanlanmış İş Uyarısı', nesne: iyi, durum: ['Bekliyor', 'İade Edildi'] };
    await kartGuncelle(db, s, { ozetEk: ' · Kendiliğinden kapandı: iş yeniden zamanında tamamlandı.' }); await kartlariKapat(db, s); }
  for (const r of rows) {
    if (!r.gecikti && !r.cakisti) continue;
    // CEO 16.12.2026: kutu anlaşılır yazılır (ne zaman çalışır, son başarılı tamamlanma, etkilenen çıktılar, ne yapılmalı); açık kutu varken aynı iş için yenisi açılmaz.
    if ((await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Zamanlanmış İş Uyarısı' AND nesne_kimligi = $1 AND durum = 'Bekliyor' LIMIT 1`, [r.ad])).rowCount) continue;
    if (!(await birKez(db, 'zamanlanmis-is', `${r.ad}:${saat}`))) continue;
    const sn = Number(r.periyot_sn); const siklik = sn >= 86_400 ? `her ${Math.round(sn / 86_400)} günde bir` : sn >= 3_600 ? `her ${Math.round(sn / 3_600)} saatte bir` : `her ${Math.max(1, Math.round(sn / 60))} dakikada bir`;
    const sonBitis = r.son_bitis ? new Date(r.son_bitis).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).replace(/^(\S+)\s+/, '$1 · ') /* K38: ters bölüler eksikti */ : 'Henüz yok';
    const durum = r.gecikti ? 'son çalışması zamanında tamamlanmadı' : 'önceki çalışması bitmeden yeniden başlatılmak istendi';
    await kartAc(db, { tur: 'Zamanlanmış İş Uyarısı', kategori: 'islem', baslik: `${r.ad} · Otomatik Çalışma ${r.gecikti ? 'Gecikti' : 'Çakıştı'}`,
      ozet: `Program bu işi ${siklik} kendisi çalıştırır; ${durum}. Son Başarılı Tamamlanma: ${sonBitis}. Etkilenen Çıktılar: ${r.etki}. Ne Yapılmalı: Zamanlanmış İşler sayfasında hata kaydına bakınız; iş yeniden zamanında tamamlanınca bu kutu kendiliğinden kapanır.`,
      oncelik: 'Yüksek', sahipRol: await rolId(db, 'Bilgi İşlem Uzmanı'), nesneTuru: 'Zamanlanmış İş', nesneKimligi: r.ad });
    n++;
  }
  return n;
}

const KOK = ['Geçersiz veya engelli hedef', 'Sağlayıcı veya bağlantı hatası', 'Yanlış iletişim bilgisi', 'Diğer'];
const BI = ['Bilgi İşlem Uzmanı'];

export function zamanlayiciYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  // YG-1146: kullanıcının bildirdiği ilişki kimliğiyle istek, değişiklik, gönderim, entegrasyon, görev ve arka plan işi birlikte izlenir.
  s.get('/iliski/:id', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!/^[A-Za-z0-9:-]{8,80}$/.test(id) || !(await bi(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const q = async (sql: string) => (await b.db.query(sql, [id])).rows;
    return {
      islemler: await q(`SELECT olay_zamani zaman, eylem, nesne_turu, nesne_kimligi, sonuc, gerekce FROM denetim_izi WHERE iliski_kimligi = $1 ORDER BY olay_zamani`),
      degisiklikler: await q(`SELECT zaman, tablo, nesne, islem FROM kayit_degisikligi WHERE iliski_kimligi = $1 ORDER BY kimlik`),
      gonderimler: await q(`SELECT olusturma_zamani zaman, kanal, konu, durum FROM gonderim WHERE iliski_kimligi = $1 ORDER BY olusturma_zamani`),
      entegrasyon: [...await q(`SELECT olusturma_zamani zaman, 'Entegrasyon Kaydı' tur FROM entegrasyon_kaydi WHERE iliski_kimligi = $1`), ...await q(`SELECT zaman, 'Toplu Aktarım' tur, sonuc FROM toplu_aktarim WHERE iliski_kimligi = $1`)],
      gorevler: await q(`SELECT olusturma_zamani zaman, tur, baslik, durum FROM is_karti WHERE iliski_kimligi = $1 ORDER BY olusturma_zamani`),
      arkaPlanIsi: await q(`SELECT ad, son_baslangic, son_bitis, son_hata FROM zamanlanmis_is_durumu WHERE iliski_kimligi = $1`),
    };
  });
  // YG-510: role göre bildirim kuralı; Bilgi İşlem Uzmanı ve Bilgi İşlem tanımlar, değişiklik izlenir.
  s.get('/bildirim-kurali', oturumlu, async (i, y) => {
    if (!(await bi(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return { roller: (await b.db.query(`SELECT rol_adi FROM rol ORDER BY rol_adi`)).rows.map((r) => r.rol_adi), kurallar: (await b.db.query(`SELECT r.rol_adi rol, k.tekrar_dakika, to_char(k.sessiz_baslangic, 'HH24:MI') sessiz_baslangic, to_char(k.sessiz_bitis, 'HH24:MI') sessiz_bitis, k.birlestir FROM bildirim_kurali k JOIN rol r ON r.kimlik = k.rol_ref ORDER BY r.rol_adi`)).rows };
  });
  s.post('/bildirim-kurali', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await bi(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const g = (i.body ?? {}) as { rol?: string; tekrarDakika?: number | null; sessizBaslangic?: string | null; sessizBitis?: string | null; birlestir?: boolean };
    const rol = (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [g.rol ?? ''])).rows[0]?.kimlik;
    const saat = (x: unknown) => x === null || x === undefined || x === '' || (typeof x === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(x));
    if (!rol || !saat(g.sessizBaslangic) || !saat(g.sessizBitis) || Boolean(g.sessizBaslangic) !== Boolean(g.sessizBitis) || (g.tekrarDakika != null && !(Number.isInteger(g.tekrarDakika) && g.tekrarDakika > 0))) return y.code(400).send({ hata: 'Rol, tekrar süresi (dakika) ve sessiz saat aralığını (SS:DD) kontrol ediniz.' });
    const eski = (await b.db.query(`SELECT tekrar_dakika, sessiz_baslangic::text, sessiz_bitis::text, birlestir FROM bildirim_kurali WHERE rol_ref = $1`, [rol])).rows[0] ?? null;
    await b.db.query(`INSERT INTO bildirim_kurali (rol_ref, tekrar_dakika, sessiz_baslangic, sessiz_bitis, birlestir, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (rol_ref) DO UPDATE SET tekrar_dakika = EXCLUDED.tekrar_dakika, sessiz_baslangic = EXCLUDED.sessiz_baslangic, sessiz_bitis = EXCLUDED.sessiz_bitis, birlestir = EXCLUDED.birlestir, guncelleyen_ref = EXCLUDED.guncelleyen_ref, guncelleme_zamani = now()`,
      [rol, g.tekrarDakika ?? null, g.sessizBaslangic || null, g.sessizBitis || null, Boolean(g.birlestir), o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bildirim Kuralı Güncellendi', nesneTuru: 'Rol', nesneKimligi: rol, eski, yeni: { tekrar: g.tekrarDakika ?? null, sessiz: [g.sessizBaslangic ?? null, g.sessizBitis ?? null], birlestir: Boolean(g.birlestir) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-536: türe göre eşikleri süreç sahibi yönetim tanımlar; değişiklik gerekçeyle izlenir.
  const yonetim = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi IN ('CEO', 'Genel Müdür Yardımcısı', 'Operasyon Müdürü')`, [k])).rowCount);
  s.get('/gorev-esigi', oturumlu, async (i, y) => {
    if (!(await yonetim(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    // CEO 15.12.2026: tür listeden seçilir; liste koddaki onay/görev kartı türleri (veri/sablon/gorev_turleri.json) ve sistemde açılmış kart türleridir.
    const kayitli = (await b.db.query(`SELECT DISTINCT tur FROM is_karti WHERE kategori IN ('onay', 'gorev')`)).rows.map((r) => r.tur as string);
    return { turler: [...new Set([...gorevTurleri(), ...kayitli])].sort((x, z) => x.localeCompare(z, 'tr')), esikler: (await b.db.query(`SELECT tur, onay_sure_dk, uyari_once_dk, eskalasyon_saat, gerekce FROM gorev_turu_esigi ORDER BY tur`)).rows };
  });
  s.post('/gorev-esigi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await yonetim(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const g = (i.body ?? {}) as { tur?: string; onaySureDk?: number | null; uyariOnceDk?: number | null; eskalasyonSaat?: number | null; gerekce?: string };
    const n = (x: unknown, alt: number) => x === null || x === undefined || (Number.isInteger(x) && (x as number) >= alt);
    if (g.tur?.trim() && !gorevTurleri().includes(g.tur.trim()) && !(await b.db.query(`SELECT 1 FROM is_karti WHERE tur = $1 LIMIT 1`, [g.tur.trim()])).rowCount) return y.code(400).send({ hata: 'Görev türünü listeden seçiniz.' });
    if (!g.tur?.trim() || !g.gerekce?.trim() || !n(g.onaySureDk, 1) || !n(g.uyariOnceDk, 0) || !n(g.eskalasyonSaat, 1)) return y.code(400).send({ hata: 'Tür, gerekçe ve tam sayı eşikler zorunludur.' });
    if (g.onaySureDk != null && g.uyariOnceDk != null && g.uyariOnceDk >= g.onaySureDk) return y.code(400).send({ hata: 'Uyarı süresi onay süresinden kısa olmalıdır.' });
    const eski = (await b.db.query(`SELECT onay_sure_dk, uyari_once_dk, eskalasyon_saat FROM gorev_turu_esigi WHERE tur = $1`, [g.tur.trim()])).rows[0] ?? null;
    await b.db.query(`INSERT INTO gorev_turu_esigi (tur, onay_sure_dk, uyari_once_dk, eskalasyon_saat, gerekce, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (tur) DO UPDATE SET onay_sure_dk = EXCLUDED.onay_sure_dk, uyari_once_dk = EXCLUDED.uyari_once_dk, eskalasyon_saat = EXCLUDED.eskalasyon_saat, gerekce = EXCLUDED.gerekce, guncelleyen_ref = EXCLUDED.guncelleyen_ref, guncelleme_zamani = now()`,
      [g.tur.trim(), g.onaySureDk ?? null, g.uyariOnceDk ?? null, g.eskalasyonSaat ?? null, g.gerekce.trim(), o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Görev Türü Eşiği Güncellendi', nesneTuru: 'Görev Türü', nesneKimligi: g.tur.trim(), eski, yeni: { onay: g.onaySureDk ?? null, uyari: g.uyariOnceDk ?? null, eskalasyon: g.eskalasyonSaat ?? null }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-1000: hizmet hesabı envanteri; Bilgi İşlem kaydeder, envantere girmeyen hizmet hesabı veri kalitesi kontrolünde hata olur.
  s.get('/hizmet-hesabi-envanteri', oturumlu, async (i, y) => {
    if (!(await bi(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return {
      kayitlar: (await b.db.query(`SELECT v.kullanici_ref, k.ad_soyad, r.rol_adi sahip, v.amac, v.eristigi_veri, v.anahtar_turu, v.anahtar_bitis, v.kaynak_adres, v.calisma_zamani, v.kapanis_yontemi, e.ad entegrasyon, v.son_kullanim, v.durum, v.askiya_alma_nedeni
        FROM hizmet_hesabi_envanteri v JOIN kullanici_hesabi k ON k.kimlik = v.kullanici_ref JOIN rol r ON r.kimlik = v.sahip_rol_ref LEFT JOIN entegrasyon_tanimi e ON e.kimlik = v.entegrasyon_ref ORDER BY k.ad_soyad`)).rows,
      kayitsiz: (await b.db.query(`SELECT k.kimlik, k.ad_soyad FROM kullanici_hesabi k WHERE k.kullanici_grubu = 'Sistem/Hizmet Hesabı' AND k.hesap_durumu <> 'Kapalı' AND NOT EXISTS (SELECT 1 FROM hizmet_hesabi_envanteri v WHERE v.kullanici_ref = k.kimlik)`)).rows,
    };
  });
  s.post('/hizmet-hesabi-envanteri', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await bi(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const g = (i.body ?? {}) as Record<string, string | undefined>;
    const z = ['hesap', 'sahipRol', 'amac', 'eristigiVeri', 'anahtarTuru', 'anahtarBitis', 'kaynakAdres', 'calismaZamani', 'kapanisYontemi'];
    if (z.some((k) => !g[k]?.trim()) || !['API Anahtarı', 'Sertifika'].includes(g.anahtarTuru!) || !/^\d{4}-\d{2}-\d{2}$/.test(g.anahtarBitis!)) return y.code(400).send({ hata: 'Hesap, sahip rol, amaç, eriştiği veri, anahtar türü ve bitişi, kaynak adres, çalışma zamanı ve kapanış yöntemi zorunludur.' });
    const rol = (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [g.sahipRol])).rows[0]?.kimlik;
    if (!rol) return y.code(400).send({ hata: 'Sahip rolü listeden seçiniz.' });
    try {
      await b.db.query(`INSERT INTO hizmet_hesabi_envanteri (kullanici_ref, sahip_rol_ref, amac, eristigi_veri, anahtar_turu, anahtar_bitis, kaynak_adres, calisma_zamani, kapanis_yontemi, entegrasyon_ref, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (kullanici_ref) DO UPDATE SET sahip_rol_ref = EXCLUDED.sahip_rol_ref, amac = EXCLUDED.amac, eristigi_veri = EXCLUDED.eristigi_veri, anahtar_turu = EXCLUDED.anahtar_turu, anahtar_bitis = EXCLUDED.anahtar_bitis, kaynak_adres = EXCLUDED.kaynak_adres, calisma_zamani = EXCLUDED.calisma_zamani, kapanis_yontemi = EXCLUDED.kapanis_yontemi, entegrasyon_ref = EXCLUDED.entegrasyon_ref`,
        [g.hesap, rol, g.amac!.trim(), g.eristigiVeri!.trim(), g.anahtarTuru, g.anahtarBitis, g.kaynakAdres!.trim(), g.calismaZamani!.trim(), g.kapanisYontemi!.trim(), g.entegrasyon && /^[0-9a-f-]{36}$/.test(g.entegrasyon) ? g.entegrasyon : null, o.kullanici]);
    } catch (h) { if (/Sistem\/Hizmet/.test((h as Error).message) || (h as { code?: string }).code === '23503') return y.code(400).send({ hata: 'Envantere yalnız Sistem/Hizmet Hesabı grubundaki hesap kaydedilir.' }); throw h; }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hizmet Hesabı Envanteri', nesneTuru: 'Hizmet Hesabı', nesneKimligi: g.hesap, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  const bi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[])`, [k, BI])).rowCount);
  // YG-1309: başarısız gönderimler görünür kuyrukta; dosyası, kök nedeni ve önceki yeniden çalıştırmalarıyla.
  s.get('/gonderim/basarisiz', oturumlu, async (i, y) => {
    if (!(await bi(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return { kokNedenler: KOK, satirlar: (await b.db.query(`SELECT g.kimlik, g.kanal, g.konu, g.hedef, g.deneme, g.son_hata, g.kok_neden, g.olusturma_zamani, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi,
        (SELECT count(*)::int FROM gonderim_yeniden_calistirma r WHERE r.gonderim_ref = g.kimlik) yeniden
      FROM gonderim g LEFT JOIN dosya d ON d.kimlik = gonderim_dosyasi(g.olay_anahtari) WHERE g.durum = 'Başarısız' ORDER BY g.olusturma_zamani DESC LIMIT 200`)).rows };
  });
  // YG-1309: operatör hedefi düzeltip yeniden çalıştırır; eski ve yeni hedef, eski hata, kök neden ve gerekçe kaydedilir.
  s.post('/gonderim/:id/yeniden', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { hedef?: string; kokNeden?: string; gerekce?: string };
    if (!/^[0-9a-f-]{36}$/.test(id) || !(await bi(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!g.gerekce?.trim() || !KOK.includes(g.kokNeden ?? '')) return y.code(400).send({ hata: 'Kök neden ve gerekçe zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const e = (await c.query(`SELECT kanal, hedef, son_hata, olay_anahtari, konu, metin, ek_surumler FROM gonderim WHERE kimlik = $1 AND durum = 'Başarısız' FOR UPDATE`, [id])).rows[0];
      if (!e) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Yalnız başarısız gönderim yeniden çalıştırılır.' }); }
      const yeni = g.hedef?.trim() || e.hedef;
      if (e.kanal === 'E-posta' ? !epostaGecerli(yeni) : !/^\+?[0-9 ()-]{10,20}$/.test(yeni)) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Hedef adresi veya numarası geçersiz.' }); }
      // DNT-189: hedef değişince dış iletinin kapıları (K-241 sigorta ikili teyidi, metin gizliliği, hassas görsel, hasar paylaşım onayı) yeni hedef için yeniden çalışır.
      if (yeni !== e.hedef) {
        const eposta = e.kanal === 'E-posta' ? yeni : null; const telefon = e.kanal === 'E-posta' ? null : yeni;
        const engel = (await sigortaAdresiMi(c, eposta)) ? 'Sigorta şirketine ileti ikili teyitle gider; bu ileti yeni hedefe yeniden çalıştırılamaz.' : await disKapilari(c, { olay: e.olay_anahtari, eposta, telefon, konu: e.konu, metin: e.metin, ekler: e.ek_surumler });
        if (engel) {
          await c.query('ROLLBACK');
          await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gönderim Yeniden Çalıştırma Reddedildi', nesneTuru: 'Gönderim', nesneKimligi: id, yeni: { hedef: yeni }, gerekce: engel, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
          return y.code(409).send({ hata: `Yeni hedefe gönderilemez: ${engel}` });
        }
      }
      await c.query(`INSERT INTO gonderim_yeniden_calistirma (gonderim_ref, yapan_ref, eski_hedef, yeni_hedef, eski_hata, kok_neden, gerekce) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, o.kullanici, e.hedef, yeni, e.son_hata, g.kokNeden, g.gerekce.trim()]);
      await gonderimKayitGuncelle(c, { kimlik: esit(id) }, { hedef: yeni, kok_neden: g.kokNeden, durum: 'Bekliyor', deneme: 0, son_hata: null, plan_zamani: SIMDI });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gönderim Yeniden Çalıştırıldı', nesneTuru: 'Gönderim', nesneKimligi: id, eski: { hedef: e.hedef }, yeni: { hedef: yeni }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) {
      await c.query('ROLLBACK').catch(() => {});
      if ((h as { code?: string }).code === '23505') return y.code(409).send({ hata: 'Bu hedefe aynı ileti zaten kayıtlıdır.' });
      throw h;
    } finally { c.release(); }
  });
  s.get('/zamanlanmis-isler', oturumlu, async (i, y) => {
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi IN ('Bilgi İşlem Uzmanı')`, [i.oturum!.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return (await b.db.query(`SELECT ad, etki, periyot_sn, son_baslangic, son_bitis, son_sure_ms, son_hata, hata_sayisi, cakisma_sayisi, son_cakisma,
        (son_bitis IS NULL OR son_bitis < now() - make_interval(secs => periyot_sn * $1)) AND son_baslangic < now() - make_interval(secs => periyot_sn * $1) gecikti
      FROM zamanlanmis_is_durumu ORDER BY ad`, [GECIKME_KAT])).rows;
  });
  // YG-1354: son arka plan işleri (sürenler önce).
  s.get('/arka-plan-isleri', oturumlu, async (i, y) => {
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi IN ('Bilgi İşlem Uzmanı')`, [i.oturum!.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return (await b.db.query(`SELECT a.kimlik, a.tur, a.kaynak, h.ad_soyad baslatan, a.baslangic, a.bitis, a.deneme, a.sonuc, a.etkilenen_kayit, a.hata, a.iliski_kimligi FROM arka_plan_isi a LEFT JOIN kullanici_hesabi h ON h.kimlik = a.baslatan_ref ORDER BY a.sonuc <> 'Sürüyor', a.baslangic DESC LIMIT 100`)).rows;
  });
}
