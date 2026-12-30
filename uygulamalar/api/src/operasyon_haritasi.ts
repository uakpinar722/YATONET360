import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { mesaiIcinde } from './bildirim.js';
import { firmaRengi, NOKTA_GRUBU_SQL } from './firma_haritasi.js';
import { firmaAdiGorur } from './is_gorunumu.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1336, YG-809: operasyon haritası LGM sunucusunda çizilir. Altlık, Natural Earth 1:50m kıyı ve sınır verisinin Türkiye çerçevesine kırpılmış hâlidir (veri/harita);
 * tarayıcı başka bir harita sunucusuna istek göndermez, saha personeli konumu yurt dışına çıkmaz. Firma ve bağlama noktası konumları ana veriden (firma_tesisi, baglama_noktasi) gelir.
 * Katmanlar ve görebilen roller harita_katmani kaydındadır (0554).
 */
const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let altlik: unknown;
export const haritaAltligi = () => (altlik ??= JSON.parse(readFileSync(join(KOK, 'veri/harita/altlik_50m.json'), 'utf-8')));

const ACIK = `d.statu IN ('Açılış Kontrolünde', 'Aktif', 'Kontrollü Askıda')`;
type Rol = { rol_adi: string; kademe: string; birim: string };

export async function operasyonKatmanlari(db: Pool, kullanici: string, simdi = new Date()) {
  const roller = (await db.query(`SELECT r.rol_adi, r.kademe, r.rol_sahibi_birim birim FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows as Rol[];
  const adGorur = firmaAdiGorur(roller);
  const tanim = (await db.query(`SELECT katman, gorebilen_roller, esik_renk_kurali, veri_kaynagi, zaman_kisiti FROM harita_katmani ORDER BY sira`)).rows as { katman: string; gorebilen_roller: string[]; esik_renk_kurali: string | null; veri_kaynagi: string; zaman_kisiti: string | null }[];
  const katmanlar = tanim.map((k) => {
    const rolde = !k.gorebilen_roller.length || roller.some((r) => k.gorebilen_roller.includes(r.rol_adi));
    const zamanda = k.katman !== 'Saha personeli' || mesaiIcinde(simdi);
    return { katman: k.katman, kural: k.esik_renk_kurali, kaynak: k.veri_kaynagi, zamanKisiti: k.zaman_kisiti, acik: rolde && zamanda, neden: !rolde ? 'Rolünüz bu katmanı görmez.' : !zamanda ? 'Bu katman yalnız mesai saatinde açılır.' : null };
  });
  const acik = new Set(katmanlar.filter((k) => k.acik).map((k) => k.katman));
  const veri: Record<string, unknown[]> = {};
  if (acik.has('Devam eden işler')) veri['Devam eden işler'] = (await db.query(`SELECT t.il, avg(t.enlem)::float8 enlem, avg(t.boylam)::float8 boylam, count(DISTINCT d.kimlik)::int toplam,
      count(DISTINCT d.kimlik) FILTER (WHERE d.oncelik = 'Kritik')::int kritik, count(DISTINCT d.kimlik) FILTER (WHERE d.oncelik = 'Yüksek')::int yuksek, count(DISTINCT d.kimlik) FILTER (WHERE d.oncelik NOT IN ('Kritik', 'Yüksek'))::int diger,
      count(DISTINCT d.kimlik) FILTER (WHERE EXISTS (SELECT 1 FROM beklemede_isareti b WHERE b.dosya_ref = d.kimlik AND b.kaldirilma_zamani IS NULL))::int beklemede
    FROM dosya d JOIN firma_tesisi t ON t.kimlik = d.bulundugu_tesis_ref WHERE ${ACIK} AND t.enlem IS NOT NULL AND t.boylam IS NOT NULL GROUP BY t.il ORDER BY toplam DESC`)).rows;
  if (acik.has('İş Birliği Firmaları')) veri['İş Birliği Firmaları'] = (await db.query(`SELECT t.kimlik, t.enlem::float8 enlem, t.boylam::float8 boylam, t.hassas_konum, k.ticari_unvan, k.kayit_asamasi, k.ag_statusu, k.risk_derecesi FROM firma_tesisi t JOIN kurulus k ON k.kimlik = t.kurulus_ref
      WHERE 'Çözüm Ortağı' = ANY(k.kayit_rolleri) AND t.enlem IS NOT NULL AND t.boylam IS NOT NULL`)).rows.filter((t) => adGorur || !t.hassas_konum).flatMap((t) => {
    const r = firmaRengi(t); if (!r) return [];
    const yakl = (x: number) => (adGorur ? x : Math.round(x * 100) / 100); // YG-348: genel kullanıcı yaklaşık koordinat görür
    return [{ kimlik: t.kimlik, ad: adGorur ? t.ticari_unvan : null, enlem: yakl(t.enlem), boylam: yakl(t.boylam), ...r }];
  });
  if (acik.has('Bağlama noktaları')) veri['Bağlama noktaları'] = (await db.query(`SELECT ad, ${NOKTA_GRUBU_SQL} AS tur, il, enlem::float8 enlem, boylam::float8 boylam FROM baglama_noktasi WHERE enlem IS NOT NULL AND boylam IS NOT NULL AND mukerrer_karari IS DISTINCT FROM 'Birleştirildi'`)).rows;
  if (acik.has('Kapasite doluluğu')) veri['Kapasite doluluğu'] = (await db.query(`SELECT k.kimlik, k.ticari_unvan, k.kapasite_is, t.enlem::float8 enlem, t.boylam::float8 boylam,
      (SELECT count(*)::int FROM is_emri e WHERE e.kurulus_ref = k.kimlik AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu') AND NOT EXISTS (SELECT 1 FROM is_emri n WHERE n.is_emri_no = e.is_emri_no AND n.surum > e.surum)) aktif_is
    FROM kurulus k JOIN LATERAL (SELECT enlem, boylam FROM firma_tesisi t WHERE t.kurulus_ref = k.kimlik AND t.enlem IS NOT NULL AND t.boylam IS NOT NULL AND (NOT t.hassas_konum OR $1) ORDER BY t.sira LIMIT 1) t ON true
    WHERE 'Çözüm Ortağı' = ANY(k.kayit_rolleri) AND k.ag_statusu = 'Aktif' AND k.kapasite_is > 0`, [adGorur])).rows.map((f, n) => {
    const doluluk = Math.round((100 * f.aktif_is) / f.kapasite_is);
    return { ad: adGorur ? f.ticari_unvan : `Firma ${n + 1}`, enlem: f.enlem, boylam: f.boylam, kapasite: f.kapasite_is, aktifIs: f.aktif_is, doluluk, renk: doluluk >= 100 ? 'Kırmızı' : doluluk >= 80 ? 'Sarı' : 'Yeşil' };
  });
  if (acik.has('Süresi aşılan veya Beklemede dosyalar')) veri['Süresi aşılan veya Beklemede dosyalar'] = (await db.query(`SELECT d.dosya_no, d.statu, d.oncelik, h.ad_soyad sorumlu, d.guncelleme_zamani son_islem, t.enlem::float8 enlem, t.boylam::float8 boylam,
      (SELECT min(e.hedef_bitis_tarihi)::text FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu = 'Aktif') hedef_tarih,
      EXISTS (SELECT 1 FROM beklemede_isareti b WHERE b.dosya_ref = d.kimlik AND b.kaldirilma_zamani IS NULL) beklemede
    FROM dosya d JOIN firma_tesisi t ON t.kimlik = d.bulundugu_tesis_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref
    WHERE ${ACIK} AND t.enlem IS NOT NULL AND t.boylam IS NOT NULL AND (EXISTS (SELECT 1 FROM beklemede_isareti b WHERE b.dosya_ref = d.kimlik AND b.kaldirilma_zamani IS NULL)
      OR EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu = 'Aktif' AND e.hedef_bitis_tarihi < current_date)) ORDER BY d.dosya_no`)).rows;
  if (acik.has('Saha personeli')) veri['Saha personeli'] = (await db.query(`SELECT DISTINCT ON (s.kullanici_ref) h.ad_soyad ad, s.enlem::float8 enlem, s.boylam::float8 boylam, s.zaman, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM saha_konum_kaydi s JOIN kullanici_hesabi h ON h.kimlik = s.kullanici_ref
      LEFT JOIN dosya d ON d.kimlik = s.dosya_ref WHERE s.zaman > $1::timestamptz - interval '12 hours' ORDER BY s.kullanici_ref, s.zaman DESC`, [simdi])).rows;
  return { adGorur, katmanlar, veri };
}

export function operasyonHaritasiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // DNT12-K2 (CEO 23.12.2026, A): altlık yalnız kıyı çizgisidir, kişisel veri içermez; Sigorta kullanıcısının ana sayfa haritası da kıyıyı çizer. /firma-haritasi iç role kalır.
  s.get('/harita/altlik', oturumlu, async (i, y) => (i.oturum!.grup !== 'LGM İç Rolü' && !i.oturum!.grup.startsWith('Sigorta') ? yok(y) : y.header('cache-control', 'private, max-age=86400').send(haritaAltligi())));
  s.get('/operasyon-haritasi', oturumlu, async (i, y) => (i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : operasyonKatmanlari(b.db, i.oturum!.kullanici)));
}
