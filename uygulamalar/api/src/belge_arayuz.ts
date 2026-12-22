import type { Pool, PoolClient, QueryResult } from 'pg';
import { guncelleSorgusu, SIMDI, type Alanlar } from './yazim.js';

/**
 * YG-1143: belge ve belge sürümü kayıtlarının sahibi belge modülüdür. Diğer modüller sistem belgesi kaydetmek, belge alanlarını yazmak,
 * inceleme sonucunu işlemek ve saklama süresi dolan belgeleri imha etmek için yalnız bu işlevleri kullanır.
 */
export { SIMDI };
type Db = Pool | PoolClient;

const KORUNAN = new Set(['kimlik', 'olusturan_ref', 'olusturma_zamani', 'bag_turu', 'bag_kimligi']);

/** Koşulu sağlayan belgelerin alanlarını yazar (koşul çoğunlukla { kimlik }). */
export async function belgeGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('belge', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Sistemin ürettiği dosyayı (rapor PDF'i, takvim daveti, ilerleme özeti) Gizli belge ve yürürlükteki ilk sürüm olarak kaydeder. */
export async function sistemBelgesiKaydet(db: Db, g: { ad: string; tur: string; bagTuru: string; bagKimligi: string; olusturan: string | null; dosyaAdi: string; uzanti: string; boyut: number; ozet: string; anahtar: string }): Promise<{ belge: string; surum: string }> {
  const belge = (await db.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,$2,'Gizli',$3,$4,'Sistem',(now() AT TIME ZONE 'Europe/Istanbul')::date,$5) RETURNING kimlik`, [g.ad, g.tur, g.bagTuru, g.bagKimligi, g.olusturan])).rows[0].kimlik as string;
  const surum = (await db.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,$2,$3,$4,$5,$6,'Sistem',$7,'Yürürlükte',now()) RETURNING kimlik`, [belge, g.dosyaAdi, g.uzanti, g.boyut, g.ozet, g.anahtar, g.olusturan])).rows[0].kimlik as string;
  return { belge, surum };
}

/** DNT-168: yayımlanan duyurunun eki duyuru onayıyla yürürlüğe girer (en son sürüm); önceki yürürlükteki sürüm Yerine Geçti olur. */
export async function duyuruEkiniYururlugeAl(db: Db, belge: string): Promise<void> {
  const s = (await db.query(`SELECT s.kimlik, s.durum FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE s.belge_ref = $1 AND e.bag_turu = 'Duyuru' AND e.imha_zamani IS NULL ORDER BY s.surum_no DESC LIMIT 1`, [belge])).rows[0];
  if (!s || s.durum !== 'Taslak') return; // karantina, inceleme ve iptal sürümü yürürlüğe alınmaz
  await db.query(`UPDATE belge_surum SET durum = 'Yerine Geçti' WHERE belge_ref = $1 AND durum = 'Yürürlükte'`, [belge]);
  await db.query(`UPDATE belge_surum SET durum = 'Yürürlükte', onay_zamani = now() WHERE kimlik = $1`, [s.kimlik]);
}

/** Dosyaya veya dosyanın yatına bağlı belgenin inceleme sonucu; geçerlilik bitişi girilirse yenileme isteği düşer. Belge adı döner (bulunamazsa satır yok). */
export async function belgeIncelemeYaz(db: Db, g: { belge: string; dosya: string; yat: string | null; sonuc: string; not: string | null; inceleyen: string; gecerlilikBitis: string | null }): Promise<QueryResult> {
  return db.query(`UPDATE belge SET inceleme_sonucu = $3, inceleme_notu = $4, inceleyen_ref = $5, inceleme_zamani = now(), gecerlilik_bitis = coalesce($7::date, gecerlilik_bitis), yenileme_istendi = CASE WHEN $7::date IS NOT NULL THEN NULL ELSE yenileme_istendi END WHERE kimlik = $1 AND ((bag_turu = 'Dosya' AND bag_kimligi = $2::text) OR (bag_turu = 'Yat' AND bag_kimligi = $6::text)) RETURNING ad`, [g.belge, g.dosya, g.sonuc, g.not, g.inceleyen, g.yat, g.gecerlilikBitis]);
}

/** Görselde hassas içerik işareti: bilgi sınıfı en az Gizli olur, Kritik korunur. */
export async function belgeHassasIsaretle(db: Db, kimlik: string, neden: string): Promise<void> {
  await db.query(`UPDATE belge SET hassas_icerik = true, hassasiyet_nedeni = $2, bilgi_sinifi = CASE WHEN bilgi_sinifi = 'Kritik' THEN 'Kritik' ELSE 'Gizli' END WHERE kimlik = $1`, [kimlik, neden]);
}

/** KVKK imhası: tek belge (kimlikle) veya bağlı kaydın belgeleri; mali, sözleşme ve ticari 10 yıllık saklama grupları imha edilmez. İmha edilen kimlikler döner. */
export async function belgeleriImhaEt(db: Db, tek: boolean, bag: string | null, id: string): Promise<{ kimlik: string }[]> {
  return (await db.query(tek ? `UPDATE belge SET imha_zamani = now() WHERE $1::text IS NOT NULL AND kimlik = $2::uuid AND imha_zamani IS NULL RETURNING kimlik` : `UPDATE belge SET imha_zamani = now() WHERE bag_turu = $1 AND bag_kimligi = $2 AND imha_zamani IS NULL AND (saklama_grubu IS NULL OR saklama_grubu NOT IN ('MAL-10', 'SOZ-10', 'TIC-10')) RETURNING kimlik`, [bag, id])).rows;
}

/** Paylaşım bağlantılarının sahibi belge modülüdür. Dosyanın belgelerine verilmiş açık bağlantılar iptal edilir; olusturan verilirse yalnız onun, gecerli ise yalnız süresi dolmamışlar. İptal sayısı döner. */
export async function dosyaPaylasimlariniIptalEt(db: Db, dosya: string, s: { olusturan?: string; gecerli?: boolean } = {}): Promise<number> {
  const p: unknown[] = [dosya]; let ek = '';
  if (s.olusturan !== undefined) { p.push(s.olusturan); ek += ` AND p.olusturan_ref = $${p.length}`; }
  if (s.gecerli) ek += ' AND p.son_gecerlilik > now()';
  return (await db.query(`UPDATE paylasim_baglantisi p SET iptal_zamani = now() FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE p.surum_ref = s.kimlik AND p.iptal_zamani IS NULL AND e.bag_turu = 'Dosya' AND e.bag_kimligi = $1::text${ek}`, p)).rowCount ?? 0;
}

/** Belgenin tüm sürümlerine verilmiş açık bağlantılar iptal edilir (imha). */
export async function belgePaylasimlariniIptalEt(db: Db, belge: string): Promise<void> {
  await db.query(`UPDATE paylasim_baglantisi p SET iptal_zamani = now() FROM belge_surum u WHERE u.belge_ref = $1 AND p.surum_ref = u.kimlik AND p.iptal_zamani IS NULL`, [belge]);
}

/** Tek paylaşım bağlantısı iptal edilir. */
export async function paylasimIptalEt(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE paylasim_baglantisi SET iptal_zamani = now() WHERE kimlik = $1`, [kimlik]);
}
