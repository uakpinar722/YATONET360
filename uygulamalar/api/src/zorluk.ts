import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const OLCUTLER = ['oncelik', 'brans', 'kabulSinifi', 'tutarBandi', 'erisim', 'gizliHasar'] as const;
export const ZORLUK_KARTI = 'Zorluk Katsayısı Girişi';
/** TN-3 (CEO 30.11.2026, öneri kabul): her ölçüt Düşük / Orta / Yüksek düzeyindedir (0 / 1 / 2 puan). */
export const ZORLUK_DUZEY = ['Düşük', 'Orta', 'Yüksek'] as const;
type Duzey = (typeof ZORLUK_DUZEY)[number];
/** Tutar bandı sınırları (EUR, onaylı teklif genel toplamı): Ticari İşler Direktörü onay sınırına kadar Düşük, beş katına kadar Orta, üzeri Yüksek. */
export const TUTAR_BANDI = { orta: 5000, yuksek: 25000 } as const;

/** TN-3: katsayı = 0,8 + 0,1 × toplam puan (altı ölçüt × 0–2 = 0–12 puan → 0,80–2,00); iki ondalığa yuvarlanır. */
export function zorlukKatsayisi(olcutler: Partial<Record<(typeof OLCUTLER)[number], string>>): number {
  const p = OLCUTLER.reduce((t, k) => t + Math.max(0, ZORLUK_DUZEY.indexOf((olcutler[k] ?? 'Düşük') as Duzey)), 0);
  return Math.round((0.8 + 0.1 * p) * 100) / 100;
}

/**
 * TN-3, YG-1588: sistem önerisi. Dört ölçüt dosya kaydından çıkar: öncelik (Planlı ve Normal Düşük, Yüksek Orta, Kritik Yüksek), branş sayısı (ana branş ile destek
 * branşları; 1 Düşük, 2 Orta, 3 ve üzeri Yüksek), kalite planı kabul sınıfı (D ve C Düşük, B Orta, A Yüksek; plan yoksa Düşük) ve tutar bandı. Erişim ve lokasyon
 * ile gizli hasar dosya kaydından çıkarılamaz; Teknik Müdürün seçtiği düzey kullanılır, seçilmemişse Düşük sayılır.
 */
export async function zorlukOnerisi(db: Pool, dosya: string): Promise<{ olcutler: Record<(typeof OLCUTLER)[number], Duzey>; katsayi: number } | null> {
  const d = (await db.query(`SELECT d.oncelik, greatest(1, cardinality(d.destek_branslari) + (d.ana_teknik_brans IS NOT NULL)::int) brans_sayisi,
      (SELECT p.kabul_sinifi FROM kalite_plani p WHERE p.dosya_ref = d.kimlik ORDER BY p.surum DESC LIMIT 1) sinif,
      (SELECT f.genel_toplam_eur FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Süre Dolumu Kabulü') ORDER BY f.karar_zamani DESC LIMIT 1) tutar
    FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d) return null;
  const tutar = Number(d.tutar ?? 0); const bs = Number(d.brans_sayisi);
  const olcutler = {
    oncelik: (d.oncelik === 'Kritik' ? 'Yüksek' : d.oncelik === 'Yüksek' ? 'Orta' : 'Düşük') as Duzey,
    brans: (bs >= 3 ? 'Yüksek' : bs === 2 ? 'Orta' : 'Düşük') as Duzey,
    kabulSinifi: (d.sinif === 'A' ? 'Yüksek' : d.sinif === 'B' ? 'Orta' : 'Düşük') as Duzey,
    tutarBandi: (tutar > TUTAR_BANDI.yuksek ? 'Yüksek' : tutar > TUTAR_BANDI.orta ? 'Orta' : 'Düşük') as Duzey,
    erisim: 'Düşük' as Duzey, gizliHasar: 'Düşük' as Duzey,
  };
  return { olcutler, katsayi: zorlukKatsayisi(olcutler) };
}

/**
 * YG-964, YG-1588 (V-1145), K32 (SDL-4, CEO 31.12.2026): teklif onaylanan dosyada zorluk katsayısı girilmemişse program önerisini (TN-3 formülü) dosyaya
 * kendiliğinden yazar; Teknik Müdüre kart açılmaz. Teknik Müdür dosyanın Zorluk Katsayısı bölümünde isterse katsayıyı ölçütlerle girer (ilk giriş revize sayılmaz).
 * Eski sürümden açık kalan "Zorluk Katsayısı Girişi" kartları kapanır. Dosya başına bir kez.
 */
export async function zorlukGoreviIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const l = (await db.query(`SELECT d.kimlik FROM dosya d JOIN fiyat_teklifi f ON f.dosya_ref = d.kimlik
    WHERE f.karar IN ('Tam Onay', 'Kısmi Onay', 'Süre Dolumu Kabulü') AND f.karar_zamani > $1::timestamptz - interval '30 days' AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')
      AND NOT EXISTS (SELECT 1 FROM dosya_zorluk_kaydi z WHERE z.dosya_ref = d.kimlik) GROUP BY d.kimlik LIMIT 200`, [simdi])).rows;
  for (const d of l) {
    if (!(await birKez(db, 'zorluk-katsayisi', d.kimlik))) continue;
    const o = await zorlukOnerisi(db, d.kimlik); if (!o) continue;
    await dosyaAlanYaz(db, d.kimlik, { zorluk_katsayisi: o.katsayi });
    await izYaz(db, { aktor: null, eylem: 'Zorluk Katsayısı Kendiliğinden', nesneTuru: 'Dosya', nesneKimligi: d.kimlik, yeni: { katsayi: o.katsayi, olcutler: o.olcutler }, gerekce: 'K32 (SDL-4): program önerisi yazıldı; Teknik Müdür dosyada düzenleyebilir.', sonuc: 'Başarılı', kanal: 'Sistem' });
    n++;
  }
  for (const k of (await db.query(`SELECT nesne_kimligi FROM is_karti WHERE tur = $1 AND durum = 'Bekliyor' LIMIT 200`, [ZORLUK_KARTI])).rows) await kartKapat(db, ZORLUK_KARTI, k.nesne_kimligi);
  return n;
}

/** YG-964, YG-965: zorluk katsayısını Teknik Müdür ölçütlerle girer; gerekçeyle yalnız bir kez revize edilir. */
export function zorlukYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const tm = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Teknik Müdür' LIMIT 1`, [k])).rowCount);

  s.get('/dosya/:id/zorluk', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await tm(i.oturum!.kullanici))) return yok(y);
    const d = (await b.db.query(`SELECT zorluk_katsayisi, zorluk_revize_edildi FROM dosya WHERE kimlik = $1`, [id])).rows[0]; if (!d) return yok(y);
    const n = (await b.db.query(`SELECT count(*)::int n FROM dosya_zorluk_kaydi WHERE dosya_ref = $1`, [id])).rows[0].n as number;
    return { katsayi: d.zorluk_katsayisi, revize: d.zorluk_revize_edildi, girildi: n > 0, oneri: await zorlukOnerisi(b.db, id), duzeyler: ZORLUK_DUZEY };
  });

  s.post('/dosya/:id/zorluk', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { katsayi?: unknown; olcutler?: Record<string, string>; gerekce?: string }; const k = Number(g.katsayi);
    if (!UUID.test(id) || !(await tm(o.kullanici))) return yok(y);
    if (!(k >= 0.8 && k <= 2) || OLCUTLER.some((x) => !g.olcutler?.[x]?.trim())) return y.code(400).send({ hata: '0,8–2,0 arası katsayı ve tüm ölçütler zorunludur.' });
    if (OLCUTLER.some((x) => !(ZORLUK_DUZEY as readonly string[]).includes(g.olcutler![x]!.trim()))) return y.code(400).send({ hata: 'Ölçüt düzeyini Düşük, Orta veya Yüksek olarak seçiniz.' });
    // TN-3: seçilen düzeylerin formül sonucundan farklı katsayı gerekçeyle girilir.
    const formul = zorlukKatsayisi(g.olcutler as Record<string, string>);
    if (Math.abs(formul - k) > 0.001 && !g.gerekce?.trim()) return y.code(400).send({ hata: `Ölçütlere göre katsayı ${formul.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} çıkıyor; farklı katsayı için gerekçe zorunludur.` });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`SELECT zorluk_revize_edildi r FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!d) { await c.query('ROLLBACK'); return yok(y); }
      const onceki = Number((await c.query(`SELECT count(*) n FROM dosya_zorluk_kaydi WHERE dosya_ref = $1`, [id])).rows[0].n);
      if (onceki && d.r) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Zorluk katsayısı yalnız bir kez revize edilebilir.' }); }
      if (onceki && !g.gerekce?.trim()) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Revize için gerekçe zorunludur.' }); }
      await c.query(`INSERT INTO dosya_zorluk_kaydi (dosya_ref, katsayi, olcutler, gerekce, giren_ref) VALUES ($1,$2,$3,$4,$5)`, [id, k, JSON.stringify(g.olcutler), g.gerekce?.trim() || null, o.kullanici]);
      await dosyaAlanYaz(c, id, { zorluk_katsayisi: k, zorluk_revize_edildi: onceki > 0 });
      await kartKapat(c, ZORLUK_KARTI, id);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: onceki ? 'Zorluk Katsayısı Revize' : 'Zorluk Katsayısı', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
