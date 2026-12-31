import type { Pool, PoolClient } from 'pg';
import { tutar } from './metin.js';
import { R2 } from './para.js';
import { parametre } from './teklif.js';
import { agirlikliIlerleme, ilerlemeKalemleri } from './ilerleme_hesap.js';

type Db = Pool | PoolClient;

/**
 * HKD-1 ve HKD-2 (CEO 30.12.2026): firmanın hakediş ekranı ve sunucu denetimi için iş emrinin hakediş durumu (yalnız okuma).
 * - Nihai hakediş: iş emri Tamamlandı veya Kapalı ise brüt, kalan tutarın tamamıdır (bedel − reddedilmemiş önceki hakedişler); firma yalnız kanıt ekler.
 * - Ara hakediş tavanı, şu üçünün en küçüğüdür:
 *   1. Kalan tutar.
 *   2. Doğrulanmış ilerleme tavanı: doğrulanmış ilerleme % × iş emri bedeli − önceki hakedişler. Doğrulanmış ilerleme, iş emri kalemlerinin
 *      gerçekleşen miktarıdır (is_emri_kalemi.gerceklesen_miktar yalnız teknik ekip is_emri_ilerleme kaydını doğrulayınca artar; ilerleme_hesap.ts ortak hesabı, İLR-A tutar ağırlıklı;
 *      aynı kural: kalem miktarıyla sınırlı, serbest bırakılmamış bekletme noktalı kalem sayılmaz). Kalemsiz iş emrinde doğrulanmış ilerleme 0'dır.
 *   3. Yarı tavan: ara ödemeler toplamı, iş emrinin olası toplamının yarısını geçemez. Olası toplam = iş emri bedeli + ona bağlı (ana_is_emri_ref) onaya
 *      gitmiş Ek İş (EK) iş emirlerinin bedeli. Gruptaki tamamlanmamış iş emirlerinin reddedilmemiş hakedişleri ile Onaylanan veya Ödenen firma malzeme avansı
 *      bu yarıya sayılır. Kalan tutar yalnız nihai hakedişle ödenir.
 * - V-342 (aylık veya dilim) ara hakedişte ayrıca uygulanır (ticari.ts); sonrakiTarih ekranda gösterilir.
 * - SDL-K13 (CEO 31.12.2026): ilerleme ayrıca doğrulanmadığından firmanın girişindeki tavan beyan ilerlemesiyle (doğrulanmış + doğrulanmamış kayıtlar) hesaplanır;
 *   hakediş doğrulanırken kayıtlar doğrulanır ve aynı tavan doğrulanmış ilerlemeyle yeniden denetlenir (ticari.ts). Ödeme yalnız doğrulanmış hakedişle yapılır.
 */
export interface HakedisDurumu {
  bedel: number; onceki: number; kalan: number; nihai: boolean; nihaiVerildi: boolean;
  ilerleme: number; ilerlemeTavani: number; olasiToplam: number; yarim: number; avans: number; grupAra: number; yarimKalan: number; araEnCok: number;
  dilim: number; sonrakiTarih: string | null;
}

const yuzde = (x: number) => `%${String(x).replace('.', ',')}`;

export async function hakedisDurumu(db: Db, isEmri: string): Promise<HakedisDurumu | null> {
  const e = (await db.query(`SELECT kimlik, is_emri_turu, ana_is_emri_ref, statu, firma_bedeli_eur, baslangic_tarihi, olusturma_zamani FROM is_emri WHERE kimlik = $1`, [isEmri])).rows[0];
  if (!e || e.firma_bedeli_eur === null) return null;
  const bedel = Number(e.firma_bedeli_eur);
  const onceki = Number((await db.query(`SELECT coalesce(sum(bu_donem_brut), 0) t FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [isEmri])).rows[0].t);
  const kalan = Math.max(0, R2(bedel - onceki));
  const nihai = ['Tamamlandı', 'Kapalı'].includes(e.statu);
  const ilerleme = agirlikliIlerleme(await ilerlemeKalemleri(db, { isEmri }, true)); // İLR-A (T3-113) ortak hesap; SDL-K13: firma beyanı dahil
  const ilerlemeTavani = Math.max(0, R2(Math.floor(ilerleme * bedel) / 100 - onceki));
  const kok = e.is_emri_turu === 'EK' && e.ana_is_emri_ref ? e.ana_is_emri_ref : e.kimlik;
  const grup = (await db.query(`SELECT kimlik, coalesce(firma_bedeli_eur, 0) bedel, statu IN ('Tamamlandı', 'Kapalı') bitti FROM is_emri WHERE (kimlik = $1 OR (ana_is_emri_ref = $1 AND is_emri_turu = 'EK' AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti'))) OR kimlik = $2`, [kok, isEmri])).rows as { kimlik: string; bedel: string; bitti: boolean }[];
  const olasiToplam = R2(grup.reduce((a, x) => a + Number(x.bedel), 0));
  const acik = grup.filter((x) => !x.bitti || x.kimlik === isEmri).map((x) => x.kimlik);
  const grupAra = Number((await db.query(`SELECT coalesce(sum(bu_donem_brut), 0) t FROM hakedis WHERE is_emri_ref = ANY($1::uuid[]) AND statu <> 'Reddedildi'`, [acik])).rows[0].t);
  const avans = Number((await db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM firma_malzeme_avansi WHERE is_emri_ref = ANY($1::uuid[]) AND durum IN ('Onaylandı', 'Ödendi')`, [grup.map((x) => x.kimlik)])).rows[0].t);
  const yarim = R2(olasiToplam / 2);
  const yarimKalan = Math.max(0, R2(yarim - grupAra - avans));
  const araEnCok = nihai ? 0 : Math.max(0, Math.min(kalan, ilerlemeTavani, yarimKalan));
  const dilim = await parametre(db, 'hakedis_dilim_eur');
  const son = (await db.query(`SELECT max(olusturma_zamani) z FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [isEmri])).rows[0].z ?? e.baslangic_tarihi ?? e.olusturma_zamani;
  const ay = new Date(son); ay.setMonth(ay.getMonth() + 1);
  return { bedel, onceki, kalan, nihai, nihaiVerildi: nihai && kalan <= 0, ilerleme, ilerlemeTavani, olasiToplam, yarim, avans, grupAra, yarimKalan, araEnCok, dilim, sonrakiTarih: ay > new Date() ? ay.toISOString() : null };
}

/** HKD-2: ara hakediş tavanı aşılınca sınırı ve tutarı söyleyen ileti. */
export function araTavanIletisi(d: HakedisDurumu): string {
  const bas = `İlerleme ${yuzde(d.ilerleme)} (Firma Beyanı; hakedişle birlikte doğrulanır); ara hakediş ilerlemeyi geçemez ve ara ödemeler toplamı (malzeme avansı dahil) iş emri tutarının yarısını (${tutar(d.yarim)} EUR) geçemez.`;
  return d.araEnCok > 0 ? `${bas} En çok ${tutar(d.araEnCok)} EUR ara hakediş verebilirsiniz.` : `${bas} Şu an ara hakediş verilemez; kalan tutar iş tamamlanınca nihai hakedişle ödenir.`;
}
