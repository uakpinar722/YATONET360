import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayMakami, rolSahipleri } from './makam.js';
import { etkinRoller } from './yetki.js';
import { UUID } from './yat.js';
import { kartGuncelle } from './is_motoru.js';

/** V-388: bir iş en çok iki kez ertelenir; sonrası üst kademeyle konuşulur. */
export const AZAMI_ERTELEME = 2;

/**
 * YG-1359: işlem ve görev kartı gerekçe yazılarak ertelenir; süresi aşılan iş, sahibinden alınmadan bir üst kademenin ekranına da düşer.
 */
export function gorevErtelemeYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  s.post('/is/:id/ertele', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { yeniSon?: string; gerekce?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const roller = (await etkinRoller(b.db, o.kullanici, true)).map((r) => r.kimlik);
    const k = (await b.db.query(`SELECT kimlik, baslik, kategori, durum, son_zaman, sahip_kullanici_ref, sahip_rol_ref, ust_rol_ref, (SELECT count(*)::int FROM is_karti_erteleme e WHERE e.is_ref = is_karti.kimlik) n FROM is_karti WHERE kimlik = $1`, [id])).rows[0];
    if (!k || k.kategori === 'onay' || !(k.sahip_kullanici_ref === o.kullanici || roller.includes(k.sahip_rol_ref) || roller.includes(k.ust_rol_ref))) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (k.durum !== 'Bekliyor') return y.code(409).send({ hata: 'Bu kayıt üzerinde işlem yapılmıştır.' });
    const gerekce = (g.gerekce ?? '').trim(); const yeni = g.yeniSon ? new Date(g.yeniSon) : null;
    if (!gerekce) return y.code(400).send({ hata: 'Erteleme gerekçesi zorunludur.' });
    if (!yeni || Number.isNaN(+yeni) || +yeni <= Date.now() || (k.son_zaman && +yeni <= +new Date(k.son_zaman))) return y.code(400).send({ hata: 'Yeni tarih bugünden ve mevcut süreden sonra olmalıdır.' });
    if (k.n >= AZAMI_ERTELEME) return y.code(409).send({ hata: `Bu iş ${AZAMI_ERTELEME} kez ertelenmiştir; yeni erteleme için bağlı olduğunuz yöneticiyle görüşünüz.` });
    await b.db.query(`INSERT INTO is_karti_erteleme (is_ref, eski_son, yeni_son, gerekce, yapan_ref) VALUES ($1,$2,$3,$4,$5)`, [id, k.son_zaman, yeni, gerekce, o.kullanici]);
    await kartGuncelle(b.db, { kimlik: id }, { sonZaman: yeni });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İş Ertelendi', nesneTuru: 'İş Kartı', nesneKimligi: id, eski: { son_zaman: k.son_zaman }, yeni: { son_zaman: yeni }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // ESK-1 A (CEO 30.12.2026): süresi geçmiş ve üst kademeye çıkmış kartın üst rolündeki yönetici, Gecikmiş Dosya İşleri listesinden kart sahibine öncelikli
  // hatırlatma gönderir: "<yönetici rolü> hatırlattı: <kart başlığı> süresi geçti." Kart başına 24 saatte en çok bir kez; sahibin kartında vurgulu not, işlem izi.
  s.post('/is/:id/hatirlat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const roller = (await etkinRoller(b.db, o.kullanici, true)).map((r) => r.kimlik);
    const k = (await b.db.query(`SELECT kimlik, baslik, kategori, durum, son_zaman, oncelik, sahip_kullanici_ref, sahip_rol_ref, ust_rol_ref, hatirlatma_zamani, (SELECT rol_adi FROM rol WHERE kimlik = is_karti.ust_rol_ref) ust_rol_adi FROM is_karti WHERE kimlik = $1`, [id])).rows[0];
    if (!k || k.kategori === 'onay' || !k.ust_rol_ref || !roller.includes(k.ust_rol_ref) || k.sahip_kullanici_ref === o.kullanici) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (k.durum !== 'Bekliyor') return y.code(409).send({ hata: 'Bu iş tamamlanmış veya kapanmıştır; hatırlatma gerekmez.' });
    if (!k.son_zaman || new Date(k.son_zaman).getTime() > Date.now()) return y.code(409).send({ hata: 'Bu işin süresi geçmemiştir; hatırlatma yalnız süresi geçen işe gönderilir.' });
    if (k.hatirlatma_zamani && Date.now() - new Date(k.hatirlatma_zamani).getTime() < 24 * 3_600_000) {
      const z = new Date(k.hatirlatma_zamani).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).replace(',', '');
      return y.code(409).send({ hata: `Bu iş için ${z} tarihinde hatırlatma gönderildi; aynı işe 24 saatte bir kez hatırlatılır.`, hatirlatma: k.hatirlatma_zamani });
    }
    const sahip: string[] = k.sahip_kullanici_ref ? [k.sahip_kullanici_ref] : k.sahip_rol_ref ? await rolSahipleri(b.db, k.sahip_rol_ref) : [];
    if (!sahip.length) return y.code(409).send({ hata: 'Bu işin sorumlusu bulunamadı; dosyanın ekibini kontrol ediniz.' });
    const zaman = new Date(); const metin = `${k.ust_rol_adi} hatırlattı: ${k.baslik} süresi geçti.`;
    await kartGuncelle(b.db, { kimlik: id }, { hatirlatma: { zaman, rol: k.ust_rol_adi } });
    await bildir(b.db, { olay: `gecikme-hatirlat:${id}:${zaman.getTime()}`, kullanicilar: sahip.filter((x) => x !== o.kullanici), baslik: metin, oncelik: 'Yüksek', isRef: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gecikme Hatırlatması', nesneTuru: 'İş Kartı', nesneKimligi: id, yeni: { hatirlatan_rol: k.ust_rol_adi, alici: sahip.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { hatirlatma: zaman.toISOString(), metin };
  });
  s.get('/is/:id/ertelemeler', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const roller = (await etkinRoller(b.db, i.oturum!.kullanici, true)).map((r) => r.kimlik);
    const k = (await b.db.query(`SELECT sahip_kullanici_ref, sahip_rol_ref, ust_rol_ref FROM is_karti WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(k.sahip_kullanici_ref === i.oturum!.kullanici || roller.includes(k.sahip_rol_ref) || roller.includes(k.ust_rol_ref))) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    return (await b.db.query(`SELECT e.eski_son, e.yeni_son, e.gerekce, h.ad_soyad, e.zaman FROM is_karti_erteleme e JOIN kullanici_hesabi h ON h.kimlik = e.yapan_ref WHERE e.is_ref = $1 ORDER BY e.kimlik`, [id])).rows;
  });
}

/** Süresi aşılan iç görev bir kez üst kademeye çıkar; sahibi işi yapmaya devam eder. */
export async function gorevUstKademe(db: Pool, simdi = new Date()): Promise<number> {
  if ((await db.query(`SELECT 1 FROM kesinti WHERE tur = 'Kesinti' AND durum = 'Açık' LIMIT 1`)).rowCount) return 0; // TZ-1: sistem kesintisinde süreler durur
  const { rows } = await db.query(
    `SELECT k.kimlik, k.baslik, k.oncelik, k.sahip_kullanici_ref, coalesce(k.sahip_rol_ref, (SELECT a.rol_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = k.sahip_kullanici_ref AND a.atama_durumu = 'Aktif' AND r.kullanici_gruplari = 'LGM İç Rolü' ORDER BY a.baslangic_tarihi LIMIT 1)) AS rol
       FROM is_karti k WHERE k.durum = 'Bekliyor' AND k.kategori IN ('islem', 'gorev') AND k.son_zaman < $1 AND k.ust_kademe_zamani IS NULL`, [simdi]);
  let n = 0;
  for (const k of rows) {
    if (!k.rol || (await db.query(`SELECT kullanici_gruplari FROM rol WHERE kimlik = $1`, [k.rol])).rows[0]?.kullanici_gruplari !== 'LGM İç Rolü') { await kartGuncelle(db, { kimlik: k.kimlik }, { ustKademeZamani: simdi }); continue; }
    let ust: string | null = null;
    try { ust = await onayMakami(db, k.rol); } catch { ust = null; }
    if (!(await birKez(db, 'gorev-ust-kademe', k.kimlik))) continue;
    await kartGuncelle(db, { kimlik: k.kimlik }, { ustRol: ust && ust !== k.rol ? ust : null, ustKademeZamani: simdi });
    if (!ust || ust === k.rol) continue;
    const sahip = k.sahip_kullanici_ref ? [k.sahip_kullanici_ref] : await rolSahipleri(db, k.rol);
    await bildir(db, { olay: `gorev-ust:${k.kimlik}`, kullanicilar: [...await rolSahipleri(db, ust), ...sahip], baslik: `Süresi Aşıldı, Üst Kademeye Çıktı: ${k.baslik}`, oncelik: k.oncelik, isRef: k.kimlik }, simdi);
    n++;
  }
  return n;
}
