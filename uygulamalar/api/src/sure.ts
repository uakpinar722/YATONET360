import type { Pool, PoolClient } from 'pg';
import { istanbulYil } from './yat.js';

type Db = Pool | PoolClient;
const TZ = 180 * 60_000; // Türkiye UTC+3, yaz saati uygulanmaz.
const yerel = (d: Date) => new Date(d.getTime() + TZ);
const gunAnahtari = (y: Date) => y.toISOString().slice(0, 10);

export const SURE_SAAT: Record<string, Partial<Record<string, number>>> = {
  // YG-040, YG-144
  'İlk Yanıt': { Kritik: 0.5, Yüksek: 2, Normal: 4, Planlı: 8 },
  // YG-041
  'Teknik Uzman Ataması': { Kritik: 1, Yüksek: 4, Normal: 24, Planlı: 48 },
  // YG-044: Kritikte keşif randevusu süresi yoktur.
  'Randevu İletişimi': { Yüksek: 24, Normal: 72, Planlı: 120 },
  // YG-042: Kritikte keşif süresi yoktur; acil tedbir için sahaya ulaşma 4 saat.
  Keşif: { Yüksek: 48, Normal: 72, Planlı: 120 },
  'Sahaya Ulaşma': { Kritik: 4 },
  // YG-043
  Teklif: { Yüksek: 48, Normal: 72, Planlı: 120 },
  // YG-043: keşiften teklife toplam hedef; Kritikte yoktur.
  'Keşiften Teklife': { Yüksek: 96, Normal: 144, Planlı: 240 },
};

/**
 * YG-045: her hedef sürenin başlangıç olayı tanımlıdır; başlangıç olayın kayda geçtiği andır, kişinin bildirimi görmesi başlangıcı değiştirmez.
 * Bu süreler saatle izlenir (birim "Saat"); son anı mesai dışına düşerse çalışma gününe kayar (YG-1607). Gün bazlı süreler kendi kayıtlarında takvim günü veya çalışma günü olarak tutulur.
 */
export const SURE_BASLANGIC: Record<string, string> = {
  'İlk Yanıt': 'İhbarın alınması',
  'Teknik Uzman Ataması': 'Dosyanın açılması',
  'Randevu İletişimi': 'Teknik Uzmanın atanması',
  Keşif: 'Keşif iş emrinin Çözüm Ortağına gönderilmesi; firmasız keşifte keşif planı (KSF-1)',
  'Sahaya Ulaşma': 'Acil eskalasyon',
  Teklif: 'Firma Teknik Raporu ve Firma Fiyat Teklifinin portala girilmesi',
  'Keşiften Teklife': 'Keşif süresinin başlaması (teklif gönderilince biter)',
};

/** YG-043: teklif süresi sistem parametresinden okunur (Yüksek, Normal, Planlı); diğer süreler sabit tablodadır. */
export async function saatBul(db: Db, tur: string, oncelik: string): Promise<number | undefined> {
  if (tur === 'Teklif' && SURE_SAAT.Teklif![oncelik] !== undefined) {
    const k = { Yüksek: 'teklif_saat_yuksek', Normal: 'teklif_saat_normal', Planlı: 'teklif_saat_planli' }[oncelik];
    const v = k ? (await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [k])).rows[0]?.deger : null;
    if (v !== null && v !== undefined && Number(v) > 0) return Number(v);
  }
  // YG-1604: hizmet süresi parametresi varsa o geçerlidir (CEO onaylı değişiklik); yoksa koddaki başlangıç değeri.
  const tk = HIZMET_TUR_KODU[tur]; const ok = { Kritik: 'kritik', Yüksek: 'yuksek', Normal: 'normal', Planlı: 'planli' }[oncelik];
  if (tk && ok && SURE_SAAT[tur]?.[oncelik] !== undefined) { const v = (await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [`hizmet_${tk}_${ok}`])).rows[0]?.deger; if (v !== null && v !== undefined && Number(v) > 0) return Number(v); }
  return SURE_SAAT[tur]?.[oncelik];
}
const HIZMET_TUR_KODU: Record<string, string> = { 'İlk Yanıt': 'ilk_yanit', 'Teknik Uzman Ataması': 'tu_atama', 'Randevu İletişimi': 'randevu', Keşif: 'kesif', 'Sahaya Ulaşma': 'sahaya_ulasma', 'Keşiften Teklife': 'kesiften_teklife' };

/** YG-042: saha merkezine 150 km'den uzak noktada en az 4 saat; 250 km'den sonra başlayan her 100 km için ayrıca 1,5 saat. */
export function mesafeEki(km: number | null | undefined): number {
  if (!km || km <= 150) return 0;
  return 4 + (km > 250 ? Math.ceil((km - 250) / 100) * 1.5 : 0);
}

/**
 * YG-1607: saatle izlenen sürenin son anı pazar, resmî tatil veya 22:00–08:00 arasına düşerse ilk çalışma günü 12:00'a kayar.
 * Acil evredeki Kritik süreler 7/24 işler, kaymaz.
 */
export function bitisKaydir(bitis: Date, oncelik: string, tatiller: Set<string> = new Set(), arifeler: Set<string> = new Set()): { bitis: Date; not: string | null } {
  if (oncelik === 'Kritik') return { bitis, not: null };
  const y = yerel(bitis); const saat = y.getUTCHours();
  const calisma = (g: Date) => g.getUTCDay() !== 0 && !tatiller.has(gunAnahtari(g));
  // YG-1472: arife yarım gündür (tatil 13.00'te başlar); öğleden sonraya düşen bitiş ilk çalışma günü 12:00'a kayar.
  if (calisma(y) && saat >= 8 && saat < (arifeler.has(gunAnahtari(y)) ? 13 : 22)) return { bitis, not: null };
  const arifeOgle = calisma(y) && arifeler.has(gunAnahtari(y)) && saat >= 13 && saat < 22;
  const g = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate(), 12));
  // Gece yarısından önceki geç saat ertesi güne, sabahın erken saati aynı güne kayar.
  if (saat >= 22 || arifeOgle) g.setUTCDate(g.getUTCDate() + 1);
  while (!calisma(g)) g.setUTCDate(g.getUTCDate() + 1);
  const ad = (d: Date) => d.toLocaleDateString('tr-TR', { weekday: 'long', timeZone: 'UTC' });
  return { bitis: new Date(g.getTime() - TZ), not: `Kaydırıldı: ${ad(y)} → ${ad(g)} 12:00` };
}

/**
 * YG-1607: 5 güne kadar süreler saatle, üzerindekiler gün sayısıyla izlenir. Gün olarak verilen sürede bitiş son gün 12:00'dır;
 * pazar veya resmî tatile düşerse ilk çalışma günü 12:00'a kayar. Kritik süreler ve 5 güne kadar olanlar değişmez.
 */
export function gunSuresiBitis(bitis: Date, baslangic: Date, oncelik: string, tatiller: Set<string> = new Set()): { bitis: Date; not: string | null } {
  if (oncelik === 'Kritik' || bitis.getTime() - baslangic.getTime() <= 5 * 86_400_000) return { bitis, not: null };
  const y = yerel(bitis);
  return bitisKaydir(new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate(), 12) - TZ), oncelik, tatiller);
}

export async function tatilGunleri(db: Db, arife = false): Promise<Set<string>> {
  return new Set((await db.query(`SELECT to_char(tarih, 'YYYY-MM-DD') t FROM resmi_tatil WHERE yarim_gun = $1`, [arife])).rows.map((r) => r.t as string));
}

/** Sayacı başlatır; aynı tür ikinci kez başlamaz. Önceliğe göre süre tanımı yoksa sayaç açılmaz. */
export async function sureBaslat(db: Db, g: { tur: string; oncelik: string; baslangic: Date; dosya?: string; talep?: string; km?: number | null }): Promise<void> {
  if (g.tur === 'Keşif' && g.dosya) await sureBaslat(db, { tur: 'Keşiften Teklife', oncelik: g.oncelik, baslangic: g.baslangic, dosya: g.dosya }); // YG-043
  const saat = await saatBul(db, g.tur, g.oncelik);
  if (saat === undefined) return;
  const ham = new Date(g.baslangic.getTime() + (saat + (g.tur === 'Keşif' || g.tur === 'Sahaya Ulaşma' ? mesafeEki(g.km) : 0)) * 3_600_000);
  const { bitis, not } = bitisKaydir(ham, g.oncelik, await tatilGunleri(db), await tatilGunleri(db, true));
  await db.query(`INSERT INTO dosya_sure (dosya_ref, talep_ref, tur, baslangic, bitis, kaydirma_notu, baslangic_olayi) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`, [g.dosya ?? null, g.talep ?? null, g.tur, g.baslangic, bitis, not, SURE_BASLANGIC[g.tur] ?? null]);
}

/** KSF-1: açık süreyi verilen başlangıçtan yeniden kurar; yoksa açar. */
export async function sureKur(db: Db, g: { tur: string; oncelik: string; baslangic: Date; dosya: string; km?: number | null }): Promise<void> {
  if (g.tur === 'Keşif') await sureKur(db, { tur: 'Keşiften Teklife', oncelik: g.oncelik, baslangic: g.baslangic, dosya: g.dosya }); // YG-043
  const saat = await saatBul(db, g.tur, g.oncelik);
  if (saat === undefined) return;
  const ham = new Date(g.baslangic.getTime() + (saat + (g.tur === 'Keşif' || g.tur === 'Sahaya Ulaşma' ? mesafeEki(g.km) : 0)) * 3_600_000);
  const { bitis, not } = bitisKaydir(ham, g.oncelik, await tatilGunleri(db), await tatilGunleri(db, true));
  const u = await db.query(`UPDATE dosya_sure SET baslangic = $3, bitis = $4, kaydirma_notu = $5 WHERE dosya_ref = $1 AND tur = $2 AND tamamlanma IS NULL`, [g.dosya, g.tur, g.baslangic, bitis, not]);
  if (!u.rowCount) await sureBaslat(db, g);
}

/** YG-199: Firma Teknik Raporu ve Firma Fiyat Teklifinin ikisi de girilince teklif sayacı başlar; Kritikte süre tanımı yoktur. */
export async function teklifSayaciBaslat(db: Db, dosya: string): Promise<void> {
  const d = (await db.query(`SELECT oncelik, EXISTS (SELECT 1 FROM firma_teknik_raporu WHERE dosya_ref = $1) r, EXISTS (SELECT 1 FROM firma_fiyat_teklifi WHERE dosya_ref = $1) f FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (d?.r && d.f) await sureBaslat(db, { tur: 'Teklif', oncelik: d.oncelik, baslangic: new Date(), dosya });
}

export async function sureBitir(db: Db, g: { tur: string; dosya?: string; talep?: string }, zaman = new Date()): Promise<void> {
  await db.query(`UPDATE dosya_sure SET tamamlanma = $1 WHERE tur = $2 AND tamamlanma IS NULL AND (dosya_ref = $3 OR talep_ref = $4)`, [zaman, g.tur, g.dosya ?? null, g.talep ?? null]);
}

/** YG-024: birleştirmede açık süre sayaçları ana dosyaya taşınır; aynı türde açık sayaç ana dosyada varsa birleştirilen dosyanınki kapanır. */
export async function sureleriBirlestir(db: Db, kaynak: string, ana: string, kaynakNo: string): Promise<void> {
  await db.query(`UPDATE dosya_sure s SET tamamlanma = now(), kaydirma_notu = coalesce(kaydirma_notu || ' · ', '') || 'Birleştirmede kapandı' WHERE s.dosya_ref = $1 AND s.tamamlanma IS NULL AND EXISTS (SELECT 1 FROM dosya_sure x WHERE x.dosya_ref = $2 AND x.tur = s.tur AND x.tamamlanma IS NULL)`, [kaynak, ana]);
  await db.query(`UPDATE dosya_sure SET dosya_ref = $2, kaydirma_notu = coalesce(kaydirma_notu || ' · ', '') || $3 WHERE dosya_ref = $1 AND tamamlanma IS NULL`, [kaynak, ana, `Birleştirilen ${kaynakNo} dosyasından`]);
}

/** YG-046, YG-1491: sayaç durduran Beklemede süresi kadar bitiş ileri gider. */
export const DURAK_SN = `coalesce((SELECT sum(extract(epoch FROM (coalesce(k.kaldirilma_zamani, now()) - greatest(k.olusturma_zamani, s.baslangic)))) FROM beklemede_isareti k WHERE k.dosya_ref = s.dosya_ref AND k.sayac_durur), 0)`;

/** Renk: kalan süre toplam sürenin dörtte birine inince sarı, aşınca kırmızı. */
export function sureRengi(baslangic: Date, bitis: Date, simdi = new Date()): 'yeşil' | 'sarı' | 'kırmızı' {
  const kalan = bitis.getTime() - simdi.getTime();
  if (kalan < 0) return 'kırmızı';
  return kalan <= (bitis.getTime() - baslangic.getTime()) / 4 ? 'sarı' : 'yeşil';
}

/** YG-006: LGM-YYYY-AA-NNNN; işlemle birlikte geri alınır, bu yüzden boşluk kalmaz. İptal edilen numara yeniden kullanılmaz. */
export async function talepNumarasi(c: PoolClient, simdi = new Date()): Promise<string> {
  const y = yerel(simdi); const ay = `${y.getUTCFullYear()}-${String(y.getUTCMonth() + 1).padStart(2, '0')}`;
  return `LGM-${ay}-${String(await sayac(c, `dosya:${ay}`)).padStart(4, '0')}`;
}

export async function sayac(c: Db, anahtar: string): Promise<number> {
  return (await c.query(`INSERT INTO numara_sayaci VALUES ($1, 1) ON CONFLICT (anahtar) DO UPDATE SET son = numara_sayaci.son + 1 RETURNING son`, [anahtar])).rows[0].son;
}

/** YG-298: tedarikçiye giden numara dosya numarası taşımaz; yıllık sıra (ör. SP-2026-00001). */
export async function disNumara(c: Db, ek: string): Promise<string> {
  const yil = istanbulYil();
  return `${ek}-${yil}-${String(await sayac(c, `dis:${ek}:${yil}`)).padStart(5, '0')}`;
}

/** YG-008: dosyaya bağlı kayıt numarası (ör. LGM-2026-10-0001-TK01). */
export async function altNumara(c: Db, dosyaNo: string, ek: string, hane = 2): Promise<string> {
  return `${dosyaNo}-${ek}${String(await sayac(c, `${dosyaNo}:${ek}`)).padStart(hane, '0')}`;
}
