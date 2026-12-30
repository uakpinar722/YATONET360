import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
/**
 * YG-1542: web sitesi duyuru şeridi. Bayram ve planlı bakım şeridini ilgili Direktör talep eder; Olağanüstü Olay Döneminde talep ilanla kendiliğinden açılır
 * (onaylı BLD-98 metni). Genel Müdür Yardımcısı onaylar veya gerekçeyle iade eder; Ticari İşler Direktörlüğü yayımlar ve kaldırır; her adım kaydedilir.
 */
const GMY = 'Genel Müdür Yardımcısı'; const BTFY = 'Ticari İşler Direktörü';
const YAYINCI = [BTFY, 'Bilgi İşlem Uzmanı'];
// CEO 11.12.2026 (ŞRT-1–13, göç 0614): şerit türleri; Olağanüstü Olay elle seçilmez.
export const SERIT_TURLERI = ['Olağanüstü Olay', 'Resmî Tatil', 'Bayram', 'Yılbaşı ve Yeni Yıl', 'Planlı Bakım', 'Planlanmamış Hizmet Kesintisi', 'Hava ve Deniz Durumu Uyarısı', 'Liman veya Marina Kapanışı', 'Çalışma Saati Değişikliği', 'İletişim Bilgisi Değişikliği', 'Yeni Hizmet Duyurusu', 'Sezon Açılışı ve Kışlama Dönemi', 'Mevzuat Değişikliği Bilgilendirmesi', 'Diğer'];

/** SRT-D (CEO 30.12.2026): Diğer türde kullanıcının yazdığı ad görünür ad olur (Diğer: ad). */
export const seritTurAdi = (tur: string, diger?: string | null) => (tur === 'Diğer' && diger?.trim() ? `Diğer: ${diger.trim()}` : tur);

export async function seritTalebiAc(c: Db, g: { tur: string; turDiger?: string | null; metinTr: string; metinEn?: string | null; baslangic: Date; bitis?: Date | null; talepEden: string; olaganustu?: string | null }): Promise<string> {
  const td = g.tur === 'Diğer' ? g.turDiger?.trim() || null : null;
  const id = (await c.query(`INSERT INTO duyuru_seridi (tur, tur_diger, metin_tr, metin_en, baslangic, bitis, talep_eden_ref, olaganustu_donem_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`,
    [g.tur, td, g.metinTr.trim().slice(0, 400), g.metinEn?.trim() || null, g.baslangic, g.bitis ?? null, g.talepEden, g.olaganustu ?? null])).rows[0].kimlik as string;
  await kartAc(c, { tur: 'Duyuru Şeridi', kategori: 'gorev', baslik: `Web Sitesi Duyuru Şeridi Onayı · ${seritTurAdi(g.tur, td)}`, ozet: `Şerit metnini kontrol edip onaylayınız; onayla Ticari İşler Direktörlüğüne yayım görevi açılır: ${g.metinTr}`.slice(0, 1000), oncelik: g.tur === 'Olağanüstü Olay' ? 'Kritik' : 'Normal', sahipRol: await rolId(c, GMY), nesneTuru: 'duyuru_seridi', nesneKimligi: id });
  return id;
}
/** Olağanüstü Olay Dönemi bitince yayındaki dönem şeridi için kaldırma görevi açılır. */
export async function donemSeridiniKaldirt(c: Db, donem: string): Promise<number> {
  let n = 0;
  for (const r of (await c.query(`SELECT kimlik FROM duyuru_seridi WHERE olaganustu_donem_ref = $1 AND durum IN ('Onaylandı', 'Yayında')`, [donem])).rows) {
    await kartAc(c, { tur: 'Duyuru Şeridi Yayımı', kategori: 'gorev', baslik: 'Duyuru Şeridini Kaldır · Olağanüstü Olay Dönemi sona erdi', oncelik: 'Yüksek', sahipRol: await rolId(c, BTFY), nesneTuru: 'duyuru_seridi', nesneKimligi: r.kimlik }); n++;
  }
  return n;
}

export function seritYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi, r.kademe FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows as { rol_adi: string; kademe: string }[];

  s.get('/duyuru-seritleri', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y); const r = await roller(o.kullanici);
    const talep = r.some((x) => x.kademe === 'Direktör' || x.rol_adi === GMY || x.rol_adi === 'CEO'); const onay = r.some((x) => x.rol_adi === GMY); const yayin = r.some((x) => YAYINCI.includes(x.rol_adi));
    if (!talep && !onay && !yayin) return yok(y);
    return { talep, onay, yayin, turler: SERIT_TURLERI.filter((x) => x !== 'Olağanüstü Olay'),
      seritler: (await b.db.query(`SELECT s.kimlik, s.tur, s.tur_diger, s.metin_tr, s.metin_en, s.baslangic, s.bitis, s.durum, s.iade_gerekcesi, s.yayin_zamani, s.kaldirma_zamani, h.ad_soyad talep_eden FROM duyuru_seridi s JOIN kullanici_hesabi h ON h.kimlik = s.talep_eden_ref
        WHERE s.durum IN ('Onay Bekliyor', 'Onaylandı', 'Yayında') OR s.olusturma_zamani > now() - interval '90 days' ORDER BY (s.durum IN ('Kaldırıldı', 'İade Edildi')), s.baslangic DESC LIMIT 100`)).rows };
  });
  s.post('/duyuru-seridi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; turDiger?: string; metinTr?: string; metinEn?: string; baslangic?: string; bitis?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => x.kademe === 'Direktör' || x.rol_adi === GMY || x.rol_adi === 'CEO')) return yok(y);
    const bas = new Date(g.baslangic ?? ''); const bit = g.bitis ? new Date(g.bitis) : null;
    if (!SERIT_TURLERI.includes(g.tur ?? '') || g.tur === 'Olağanüstü Olay' || (g.metinTr?.trim().length ?? 0) < 5 || (g.metinTr?.length ?? 0) > 400 || isNaN(bas.getTime()) || (bit && (isNaN(bit.getTime()) || bit <= bas)))
      return y.code(400).send({ hata: 'Tür, Türkçe metin (5-400 karakter) ve geçerli başlangıç-bitiş zamanı zorunludur.' });
    // SRT-D: Diğer türde tür adı zorunludur (3–60 karakter).
    if (g.tur === 'Diğer' && !((g.turDiger?.trim().length ?? 0) >= 3 && (g.turDiger?.trim().length ?? 0) <= 60)) return y.code(400).send({ hata: 'Tür Diğer seçildiğinde Diğer Tür alanına türün adını yazınız (3–60 karakter).', eksik: ['Diğer Tür'] });
    const id = await seritTalebiAc(b.db, { tur: g.tur!, turDiger: g.turDiger, metinTr: g.metinTr!, metinEn: g.metinEn, baslangic: bas, bitis: bit, talepEden: o.kullanici });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Duyuru Şeridi Talebi', nesneTuru: 'duyuru_seridi', nesneKimligi: id, yeni: { tur: g.tur }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: id, durum: 'Onay Bekliyor' };
  });
  s.post('/duyuru-seridi/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { onay?: boolean; gerekce?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => x.rol_adi === GMY)) return yok(y);
    if (!g.onay && !g.gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazınız.' });
    const r = await b.db.query(`UPDATE duyuru_seridi SET durum = $2, onaylayan_ref = $3, onay_zamani = now(), iade_gerekcesi = $4 WHERE kimlik = $1 AND durum = 'Onay Bekliyor' RETURNING tur, tur_diger`, [id, g.onay ? 'Onaylandı' : 'İade Edildi', o.kullanici, g.onay ? null : g.gerekce!.trim()]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Talep karara bağlanmıştır.' });
    await kartKapat(b.db, 'Duyuru Şeridi', id);
    if (g.onay) await kartAc(b.db, { tur: 'Duyuru Şeridi Yayımı', kategori: 'gorev', baslik: `Duyuru Şeridini Yayımla · ${seritTurAdi(r.rows[0].tur, r.rows[0].tur_diger)}`, oncelik: r.rows[0].tur === 'Olağanüstü Olay' ? 'Kritik' : 'Normal', sahipRol: await rolId(b.db, BTFY), nesneTuru: 'duyuru_seridi', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.onay ? 'Duyuru Şeridi Onaylandı' : 'Duyuru Şeridi İade Edildi', nesneTuru: 'duyuru_seridi', nesneKimligi: id, gerekce: g.gerekce?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: g.onay ? 'Onaylandı' : 'İade Edildi' };
  });
  // Yayın durumu kaydı: web sitesinde yayımlandı veya kaldırıldı.
  s.post('/duyuru-seridi/:id/yayin', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { islem } = (i.body ?? {}) as { islem?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await roller(o.kullanici)).some((x) => YAYINCI.includes(x.rol_adi))) return yok(y);
    const r = islem === 'Yayımlandı' ? await b.db.query(`UPDATE duyuru_seridi SET durum = 'Yayında', yayinlayan_ref = $2, yayin_zamani = now() WHERE kimlik = $1 AND durum = 'Onaylandı'`, [id, o.kullanici])
      : islem === 'Kaldırıldı' ? await b.db.query(`UPDATE duyuru_seridi SET durum = 'Kaldırıldı', kaldiran_ref = $2, kaldirma_zamani = now() WHERE kimlik = $1 AND durum IN ('Onaylandı', 'Yayında')`, [id, o.kullanici]) : null;
    if (!r) return y.code(400).send({ hata: 'İşlem Yayımlandı veya Kaldırıldı olmalıdır.' });
    if (!r.rowCount) return y.code(409).send({ hata: 'Şerit bu işleme uygun durumda değildir.' });
    await kartKapat(b.db, 'Duyuru Şeridi Yayımı', id);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Duyuru Şeridi ${islem}`, nesneTuru: 'duyuru_seridi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: islem === 'Yayımlandı' ? 'Yayında' : 'Kaldırıldı' };
  });
}
