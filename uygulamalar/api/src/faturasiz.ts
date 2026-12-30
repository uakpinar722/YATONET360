import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { faturaKuru } from './doviz.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { bld80Gonder, bld97Gonder } from './ticari.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1482 (CEO 01.12.2026, A ve B): müşteri faturası doğmayan işte firma ve tedarikçi faturası.
 * A) Sistem tespit eder: garanti iş emri (GR); müşteri faturası kesilmeden iptal veya ret ile kapanan dosyada teknik kabulü yapılmış iş veya teslim alınmış
 *    parça; müşteriye yansıtılmayacağı kararlaştırılan iadesiz parça (müşteri iadesiz parça onayı verdiyse parça müşteri faturasına girer, bu kapsama girmez).
 * B) Esas tarih teknik kabul (tedarikte teslim) tarihidir; kur o tarihten önceki iş gününün TCMB EUR satış kurudur (sistemce, elle değiştirilemez);
 *    fatura düzenleme bildirimi (BLD-80 / BLD-97) kendiliğinden gider. Her iş emri ve sipariş için bir kez; kur yayımlanmamışsa sonraki turda denenir.
 */
type Db = Pool | PoolClient;
/** Müşteri faturası kesilmeden kapanan dosya: kapalı, nedeni tamamlama veya birleştirme değil ve reddedilmemiş müşteri faturası yok. */
const FATURASIZ_KAPANIS = `d.statu = 'Kapalı' AND d.kapanma_nedeni NOT IN ('Tamamlandı', 'Birleştirildi')`;
const MUSTERI_FATURASI_YOK = `NOT EXISTS (SELECT 1 FROM musteri_faturasi mf WHERE mf.dosya_ref = d.kimlik AND mf.durum <> 'Reddedildi')`;
const gun = (z: Date | string) => new Date(new Date(z).getTime() + 3 * 3_600_000).toISOString().slice(0, 10);

export async function faturasizIsIsle(db: Db, s: { isEmri?: string; siparis?: string } = {}, simdi = new Date()): Promise<number> {
  let n = 0;
  const isler = s.siparis ? [] : (await db.query(`SELECT e.kimlik, e.is_emri_no, e.kurulus_ref, e.dosya_ref, coalesce(e.teknik_kabul_zamani, e.guncelleme_zamani) kabul,
      coalesce((SELECT sum(h.bu_donem_brut) FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi'), e.firma_bedeli_eur) tutar, CASE WHEN e.is_emri_turu = 'GR' THEN 'Garanti' ELSE 'İptal' END neden
    FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref
    WHERE e.teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü') AND ($1::uuid IS NULL OR e.kimlik = $1)
      AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'İş Emri' AND x.kaynak_ref = e.kimlik)
      AND (e.is_emri_turu = 'GR' OR (${FATURASIZ_KAPANIS} AND ${MUSTERI_FATURASI_YOK}))`, [s.isEmri ?? null])).rows;
  for (const e of isler) {
    if (!(Number(e.tutar) > 0)) continue;
    const fk = await faturaKuru(db, gun(e.kabul)); if ('hata' in fk) continue;
    const r = await db.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('İş Emri',$1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
      [e.kimlik, e.dosya_ref, e.neden, gun(e.kabul), fk.kur, fk.tarih, fk.kaynak, e.tutar]);
    if (r.rowCount && (await bld80Gonder(db, e, { tarih: gun(e.kabul), kur: fk.kur, kurTarihi: fk.tarih, kaynak: fk.kaynak }, 'faturasiz'))) n++;
  }
  const siparisler = s.isEmri ? [] : (await db.query(`SELECT s.kimlik, s.siparis_no, s.kurulus_ref, s.kdv_haric_eur, s.dosya_ref, (SELECT max(m.olusturma_zamani) FROM malzeme_giris_kabulu m WHERE m.siparis_ref = s.kimlik) teslim,
      CASE WHEN s.musteriye_yansitilmaz THEN 'İadesiz Parça' ELSE 'İptal' END neden
    FROM tedarik_siparisi s JOIN dosya d ON d.kimlik = s.dosya_ref
    WHERE s.statu = 'Teslim Alındı' AND ($1::uuid IS NULL OR s.kimlik = $1)
      AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'Sipariş' AND x.kaynak_ref = s.kimlik)
      AND (s.musteriye_yansitilmaz OR (${FATURASIZ_KAPANIS} AND ${MUSTERI_FATURASI_YOK}))`, [s.siparis ?? null])).rows;
  for (const p of siparisler) {
    if (!p.teslim || !(Number(p.kdv_haric_eur) > 0)) continue;
    const fk = await faturaKuru(db, gun(p.teslim)); if ('hata' in fk) continue;
    const r = await db.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('Sipariş',$1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
      [p.kimlik, p.dosya_ref, p.neden, gun(p.teslim), fk.kur, fk.tarih, fk.kaynak, p.kdv_haric_eur]);
    if (r.rowCount && (await bld97Gonder(db, p, { tarih: gun(p.teslim), kur: fk.kur, kurTarihi: fk.tarih, kaynak: fk.kaynak }, 'faturasiz'))) n++;
  }
  // MC-6-H (CEO 17.12.2026): müşteri faturası teknik kabulden (tedarikte teslimden) sonraki 7 gün içinde kesilmediyse firma ve tedarikçi faturası
  // 7. gün o günün kuruyla kesilir (VUK 231/5); bildirim o gün gider. Müşteri faturası sonradan girilince bu işlere yeni tarih bildirilmez.
  const bugun = gun(simdi);
  const MF_YOK = `NOT EXISTS (SELECT 1 FROM musteri_faturasi mf WHERE mf.dosya_ref = d.kimlik AND mf.fatura_no IS NOT NULL AND mf.durum <> 'Reddedildi')`;
  const gecIsler = s.siparis ? [] : (await db.query(`SELECT e.kimlik, e.is_emri_no, e.kurulus_ref, e.dosya_ref, to_char((coalesce(e.teknik_kabul_zamani, e.guncelleme_zamani) AT TIME ZONE 'Europe/Istanbul')::date + 7, 'YYYY-MM-DD') esas,
      coalesce((SELECT sum(h.bu_donem_brut) FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi'), e.firma_bedeli_eur) tutar
    FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref
    WHERE e.teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü') AND e.statu NOT IN ('İptal', 'Yerine Geçti') AND ($1::uuid IS NULL OR e.kimlik = $1)
      AND (coalesce(e.teknik_kabul_zamani, e.guncelleme_zamani) AT TIME ZONE 'Europe/Istanbul')::date + 7 <= $2::date
      AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'İş Emri' AND x.kaynak_ref = e.kimlik) AND ${MF_YOK}`, [s.isEmri ?? null, bugun])).rows;
  for (const e of gecIsler) {
    if (!(Number(e.tutar) > 0)) continue;
    const fk = await faturaKuru(db, e.esas); if ('hata' in fk) continue;
    const r = await db.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('İş Emri',$1,$2,'7 Gün Kuralı',$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [e.kimlik, e.dosya_ref, e.esas, fk.kur, fk.tarih, fk.kaynak, e.tutar]);
    if (r.rowCount && (await bld80Gonder(db, e, { tarih: e.esas, kur: fk.kur, kurTarihi: fk.tarih, kaynak: fk.kaynak }, 'yedigun'))) n++;
  }
  const gecSiparisler = s.isEmri ? [] : (await db.query(`SELECT s.kimlik, s.siparis_no, s.kurulus_ref, s.kdv_haric_eur, s.dosya_ref, to_char(t.teslim + 7, 'YYYY-MM-DD') esas
    FROM tedarik_siparisi s JOIN dosya d ON d.kimlik = s.dosya_ref CROSS JOIN LATERAL (SELECT (max(m.olusturma_zamani) AT TIME ZONE 'Europe/Istanbul')::date teslim FROM malzeme_giris_kabulu m WHERE m.siparis_ref = s.kimlik) t
    WHERE s.statu = 'Teslim Alındı' AND ($1::uuid IS NULL OR s.kimlik = $1) AND t.teslim + 7 <= $2::date
      AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'Sipariş' AND x.kaynak_ref = s.kimlik) AND ${MF_YOK}`, [s.siparis ?? null, bugun])).rows;
  for (const p of gecSiparisler) {
    if (!(Number(p.kdv_haric_eur) > 0)) continue;
    const fk = await faturaKuru(db, p.esas); if ('hata' in fk) continue;
    const r = await db.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('Sipariş',$1,$2,'7 Gün Kuralı',$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [p.kimlik, p.dosya_ref, p.esas, fk.kur, fk.tarih, fk.kaynak, p.kdv_haric_eur]);
    if (r.rowCount && (await bld97Gonder(db, p, { tarih: p.esas, kur: fk.kur, kurTarihi: fk.tarih, kaynak: fk.kaynak }, 'yedigun'))) n++;
  }
  return n;
}

export function faturasizYollari(s: FastifyInstance, b: Baglam) {
  /** Ticari ve mali roller: faturasız işlerde gönderilen fatura düzenleme bildirimleri. */
  s.get('/faturasiz-is', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!;
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO') LIMIT 1`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return (await b.db.query(`SELECT x.kaynak_turu, coalesce(e.is_emri_no, s.siparis_no) no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, x.neden, x.esas_tarih::text, x.kur::float8, x.kur_tarihi::text, x.tutar_eur::float8, x.zaman
      FROM faturasiz_is_bildirimi x JOIN dosya d ON d.kimlik = x.dosya_ref LEFT JOIN is_emri e ON x.kaynak_turu = 'İş Emri' AND e.kimlik = x.kaynak_ref LEFT JOIN tedarik_siparisi s ON x.kaynak_turu = 'Sipariş' AND s.kimlik = x.kaynak_ref ORDER BY x.zaman DESC LIMIT 200`)).rows;
  });
}
