import type { FastifyInstance, FastifyReply } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

const TUR = 'Yediemin Onayı';
kapanisKaydet(TUR, async (c, k, karar) => {
  if (karar !== 'Onayla' && karar !== 'Reddet') return;
  await c.query(`UPDATE yediemin_talebi SET durum = $2, karar_zamani = now() WHERE kimlik = $1::uuid AND durum = 'Onay Bekliyor'`, [k.nesne_kimligi, karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi']);
});

/** YG-104: LGM veya Çözüm Ortağı yalnız Hukuk, Risk ve Uyum Direktörü onayıyla yediemin olur; dosyada aynı anda tek bekleyen talep. */
export async function yedieminMi(db: import("pg").Pool | import("pg").PoolClient, dosya: string): Promise<{ yediemin: string; kurulus: string | null } | null> {
  const r = (await db.query(`SELECT yediemin, kurulus_ref FROM yediemin_talebi WHERE dosya_ref = $1 AND durum = 'Onaylandı' ORDER BY karar_zamani DESC LIMIT 1`, [dosya])).rows[0];
  return r ? { yediemin: r.yediemin, kurulus: r.kurulus_ref } : null;
}

export function yedieminYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/dosya/:id/yediemin', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || i.oturum!.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return {
      talepler: (await b.db.query(`SELECT t.kimlik, t.yediemin, k.ticari_unvan, t.dayanak, t.durum, t.olusturma_zamani, t.karar_zamani FROM yediemin_talebi t LEFT JOIN kurulus k ON k.kimlik = t.kurulus_ref WHERE t.dosya_ref = $1 ORDER BY t.olusturma_zamani DESC`, [id])).rows,
      firmalar: (await b.db.query(`SELECT DISTINCT k.kimlik, k.ticari_unvan FROM is_emri e JOIN kurulus k ON k.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 AND 'Çözüm Ortağı' = ANY(k.kayit_rolleri) ORDER BY k.ticari_unvan`, [id])).rows,
      makamIslemleri: (await b.db.query(`SELECT m.kimlik, m.makam, m.islem, m.islem_tarihi::text, m.aciklama, h.ad_soyad kaydeden, m.zaman FROM yetkili_makam_islemi m JOIN kullanici_hesabi h ON h.kimlik = m.kaydeden_ref WHERE m.dosya_ref = $1 ORDER BY m.zaman DESC`, [id])).rows,
    };
  });
  s.post('/dosya/:id/yediemin', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { yediemin?: string; kurulus?: string; dayanak?: string; belge?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!['LGM', 'Çözüm Ortağı'].includes(g.yediemin ?? '') || !g.dayanak?.trim()) return y.code(400).send({ hata: 'Yedieminin kim olacağını ve dayanağını (mahkeme veya icra kararı) yazınız.' });
    if (g.yediemin === 'Çözüm Ortağı' && !(g.kurulus && UUID.test(g.kurulus) && (await b.db.query(`SELECT 1 FROM kurulus WHERE kimlik = $1 AND 'Çözüm Ortağı' = ANY(kayit_rolleri)`, [g.kurulus])).rowCount)) return y.code(400).send({ hata: 'Yediemin olacak Çözüm Ortağını seçiniz.' });
    if (g.belge && !(UUID.test(g.belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.belge, id])).rowCount)) return y.code(400).send({ hata: 'Belge bu dosyaya yüklenmiş olmalıdır.' });
    if ((await b.db.query(`SELECT 1 FROM yediemin_talebi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosyada karar bekleyen yediemin talebi vardır.' });
    const d = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    const r = (await b.db.query(`INSERT INTO yediemin_talebi (dosya_ref, yediemin, kurulus_ref, dayanak, belge_ref, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [id, g.yediemin, g.yediemin === 'Çözüm Ortağı' ? g.kurulus : null, g.dayanak.trim(), g.belge || null, o.kullanici])).rows[0];
    await kartAc(b.db, { tur: TUR, baslik: `${d.dosya_no} · Yediemin Onayı · ${g.yediemin}`, ozet: g.dayanak.trim().slice(0, 300), oncelik: 'Yüksek', hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Hukuk, Risk ve Uyum Direktörü')], nesneTuru: 'Yediemin Talebi', nesneKimligi: r.kimlik });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yediemin Talebi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { yediemin: g.yediemin }, gerekce: g.dayanak.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });

  // YG-1446, YG-1505 (BLD-83, D-052): yetkili makam işlemi kaydedilir; açık iş emrinin firmasına BLD-83 (portal + SMS) gider,
  // Hukuk, Risk ve Uyum Direktörüne değerlendirme görevi açılır. Telefon Dosya Sorumlusunun, yoksa kurumsal numaradır (DSH-1).
  s.post('/dosya/:id/yetkili-makam-islemi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { makam?: string; islem?: string; tarih?: string; aciklama?: string; belge?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.makam?.trim() || !g.islem?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || Number.isNaN(Date.parse(g.tarih!))) return y.code(400).send({ hata: 'Makamı, işlemi ve işlem tarihini yazınız.' });
    if (g.belge && !(UUID.test(g.belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.belge, id])).rowCount)) return y.code(400).send({ hata: 'Belge bu dosyaya yüklenmiş olmalıdır.' });
    const { metinGetir } = await import('./metin.js'); const { kurumsalHat } = await import('./sirket_bilgisi.js');
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, h.cep_telefonu FROM dosya d LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.kimlik = $1`, [id])).rows[0];
      const r = (await c.query(`INSERT INTO yetkili_makam_islemi (dosya_ref, makam, islem, islem_tarihi, aciklama, belge_ref, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [id, g.makam.trim(), g.islem.trim(), g.tarih, g.aciklama?.trim() || null, g.belge || null, o.kullanici])).rows[0];
      const tel = d.cep_telefonu ?? await kurumsalHat(c); let firma = 0;
      const firmalar = (await c.query(`SELECT e.kimlik, e.is_emri_no, array_agg(k.kullanici_ref) kullanicilar FROM is_emri e JOIN kurulus_kullanici k ON k.kurulus_ref = e.kurulus_ref WHERE e.dosya_ref = $1 AND e.statu NOT IN ('Taslak', 'İptal', 'Kapalı', 'Yerine Geçti', 'Tamamlandı') GROUP BY e.kimlik, e.is_emri_no`, [id])).rows;
      if (tel) for (const e of firmalar) { await bildir(c, { olay: `bld83:${r.kimlik}:${e.kimlik}`, kullanicilar: e.kullanicilar, baslik: `${d.dosya_no} · Yetkili Makam İşlemi`, ozet: await metinGetir(c, 'BLD-83', 'tr', { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, telefon: tel, phone: tel }), sms: true }); firma++; }
      else if (firmalar.length && d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Yetkili Makam İşlemi Firma Bildirimi', kategori: 'islem', baslik: `${d.dosya_no} · Firmayı Arayınız`, ozet: 'Dönüş telefonu tanımlı olmadığından yetkili makam işlemi bildirimi firmaya gönderilemedi; açık iş emrinin firmasını arayarak bildiriniz.', oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Yetkili Makam İşlemi', nesneKimligi: r.kimlik });
      await kartAc(c, { tur: 'Yetkili Makam İşlemi Değerlendirme', kategori: 'gorev', baslik: `${d.dosya_no} · Yetkili Makam İşlemi · ${g.makam.trim()}`.slice(0, 200), ozet: `${g.islem.trim()} (${g.tarih!.split('-').reverse().join('.')})`.slice(0, 300), oncelik: 'Yüksek', sahipRol: await rolId(c, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Yetkili Makam İşlemi', nesneKimligi: r.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkili Makam İşlemi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { makam: g.makam.trim(), islem: g.islem.trim(), tarih: g.tarih }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, bildirilenFirma: firma };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
