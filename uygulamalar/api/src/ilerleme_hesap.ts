import type { Pool, PoolClient } from 'pg';

type Db = Pool | PoolClient;

/**
 * İLR-A (CEO 31.12.2026, T3-113): fiziksel ilerleme yüzdesinin tek ortak hesabı. Dosyanın ilerleme yüzdesi (yat sahibi, sigorta ve İlerleme Özeti), Ara Ödeme
 * dilimi, İç İlerleme Raporu ve firmanın ara hakediş tavanı bu işlevi kullanır.
 * - Kalem oranı = doğrulanmış (gerçekleşen) miktar ÷ kalem miktarı; miktarla sınırlıdır (YG-071, YG-378).
 * - YG-071: serbest bırakılmamış bekletme noktalı kalemin gerçekleşeni ilerlemeye sayılmaz (oranı 0).
 * - Ağırlık: kalemin iş emri tutarı = miktar × firma birim maliyeti (teklif kalemindeki birim maliyet). Tutarı olmayan kalem eşit ağırlık alır: tutarlı
 *   kalemlerin ortalama tutarı kadar sayılır; hiçbir kalemin tutarı yoksa bütün kalemler eşit ağırlıklıdır. Farklı birimler (m², adet, saat) artık toplanmaz.
 * - Yüzde iki haneye aşağı yuvarlanır (iyimser yuvarlama yok). Kalem yoksa 0.
 * Kapsam: dosyada iptal, yerine geçmiş ve taslak iş emirleri ile keşif (KN) iş emirleri dışındaki iş emirlerinin kalemleri; iş emri verilirse yalnız o iş emri.
 */
export interface IlerlemeKalemi { miktar: number; gerceklesen: number; tutar: number | null; bekletmede: boolean }

export function agirlikliIlerleme(kalemler: IlerlemeKalemi[]): number {
  const l = kalemler.filter((k) => k.miktar > 0);
  if (!l.length) return 0;
  const tutarli = l.filter((k) => k.tutar !== null && k.tutar > 0);
  const ort = tutarli.length ? tutarli.reduce((a, k) => a + k.tutar!, 0) / tutarli.length : 1;
  let pay = 0; let payda = 0;
  for (const k of l) {
    const w = k.tutar !== null && k.tutar > 0 ? k.tutar : ort;
    const oran = k.bekletmede ? 0 : Math.min(Math.max(k.gerceklesen, 0), k.miktar) / k.miktar;
    pay += w * oran; payda += w;
  }
  return payda > 0 ? Math.floor((pay / payda) * 10000 + 1e-7) / 100 : 0;
}

/** SDL-K13: beyan = doğrulanmış miktara firmanın doğrulanmamış ve iade edilmemiş ilerleme kayıtları eklenir (ekranda "Firma Beyanı"; ara hakediş tavanı). */
export async function ilerlemeKalemleri(db: Db, kapsam: { dosya: string } | { isEmri: string }, beyan = false): Promise<IlerlemeKalemi[]> {
  const kosul = 'dosya' in kapsam ? `e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti', 'Taslak') AND e.is_emri_turu <> 'KN'` : 'e.kimlik = $1';
  const ek = beyan ? ` + coalesce((SELECT sum(i.miktar) FROM is_emri_ilerleme i WHERE i.is_emri_ref = e.kimlik AND i.aciklama = k.aciklama AND NOT i.dogrulandi AND i.iade_zamani IS NULL), 0)` : '';
  const r = await db.query(`SELECT k.miktar::float miktar, (coalesce(k.gerceklesen_miktar, 0)${ek})::float gerceklesen, (t.birim_maliyet_eur * k.miktar)::float tutar,
      EXISTS (SELECT 1 FROM kontrol_noktasi n WHERE n.is_emri_ref = e.kimlik AND n.nokta_turu = 'Bekletme' AND n.serbest_birakma_zamani IS NULL AND (n.kalem IS NULL OR n.kalem = k.satir_ref::text OR n.kalem = k.aciklama)) bekletmede
    FROM is_emri_kalemi k JOIN is_emri e ON e.kimlik = k.is_emri_ref LEFT JOIN fiyat_teklifi_kalemi t ON t.kimlik = k.teklif_kalem_ref WHERE ${kosul}`, ['dosya' in kapsam ? kapsam.dosya : kapsam.isEmri]);
  return r.rows.map((x) => ({ miktar: Number(x.miktar), gerceklesen: Number(x.gerceklesen), tutar: x.tutar === null ? null : Number(x.tutar), bekletmede: Boolean(x.bekletmede) }));
}

/** Dosyanın veya tek iş emrinin fiziksel ilerleme yüzdesi (İLR-A). */
export async function fizikselIlerleme(db: Db, kapsam: { dosya: string } | { isEmri: string }): Promise<number> {
  return agirlikliIlerleme(await ilerlemeKalemleri(db, kapsam));
}

/**
 * SDL-K13 (CEO 31.12.2026): ilerleme ayrıca doğrulanmaz; hakediş doğrulanırken (ve teknik kabulde) birlikte doğrulanır. Ekranda yüzdenin yanında durum yazar:
 * doğrulanmamış firma kaydı varsa beyan yüzdesi ve "Firma Beyanı", yoksa doğrulanmış yüzde ve "Doğrulandı".
 */
export async function ilerlemeGorunumu(db: Db, kapsam: { dosya: string } | { isEmri: string }): Promise<{ yuzde: number; dogrulanmis: number; durum: 'Firma Beyanı' | 'Doğrulandı' }> {
  const dogrulanmis = await fizikselIlerleme(db, kapsam);
  const beyan = agirlikliIlerleme(await ilerlemeKalemleri(db, kapsam, true));
  return beyan > dogrulanmis ? { yuzde: beyan, dogrulanmis, durum: 'Firma Beyanı' } : { yuzde: dogrulanmis, dogrulanmis, durum: 'Doğrulandı' };
}
