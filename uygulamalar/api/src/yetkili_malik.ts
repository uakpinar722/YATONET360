import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayFormKaydet, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { UUID } from './yat.js';
import { SIMDI, dosyaTarafiEkle, dosyaTarafiGuncelle } from './dosya_arayuz.js';
import { onayTalebiGuncelle } from './onay_arayuz.js';
import { esit, yatMalikKayitGuncelle, yatMalikGuncelleYetkili } from './kalan_arayuz.js';
import { yatKayitGuncelle } from './yat_arayuz.js';

/**
 * F5a-B8 (CEO 27.12.2026, A): malik ve yetkili malik eksikleri kart değil, Dosya sayfasının üstünde tek satır yönlendirmedir. Koşul kayıttan hesaplanır;
 * eksik giderilince satır kendiliğinden kalkar: (1) beyanı yatı kullanan kişi verdiyse yat belgesindeki malik dosyada Yat Sahibi tarafı olmalı,
 * (2) paylı yatta yetkili malik seçilmemişse (bütün malikler oy verip farklı kişileri seçtiyse ayrı metin).
 */
export async function malikYonlendirmeleri(db: Pick<PoolClient, 'query'>, dosya: string): Promise<string[]> {
  const y = (await db.query(`SELECT y.kimlik, y.mulkiyet_turu, y.yetkili_malik_ref, y.beyan_eden_sifati FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!y) return [];
  const l: string[] = [];
  if (y.beyan_eden_sifati === 'Kullanan') {
    const m = (await db.query(`SELECT m.ad FROM yat_malik m WHERE m.yat_ref = $1 AND NOT EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = $2 AND t.aktif AND t.taraf_rolu = 'Yat Sahibi' AND (t.taraf_ref = m.taraf_ref OR lower(t.kisi_adi_soyadi) = lower(m.ad))) ORDER BY m.ad LIMIT 1`, [y.kimlik, dosya])).rows[0];
    if (m && !(await db.query(`SELECT 1 FROM dosya_tarafi t JOIN yat_malik m ON m.yat_ref = $1 AND (t.taraf_ref = m.taraf_ref OR lower(t.kisi_adi_soyadi) = lower(m.ad)) WHERE t.dosya_ref = $2 AND t.aktif AND t.taraf_rolu = 'Yat Sahibi' LIMIT 1`, [y.kimlik, dosya])).rowCount) l.push(`Yat belgesindeki malik (${m.ad}) dosyada Yat Sahibi tarafı olarak kaydedilmeli; onaylar ona yöneltilir`);
  }
  if (y.mulkiyet_turu === 'Paylı' && !y.yetkili_malik_ref) {
    const oy = (await db.query(`SELECT count(*)::int n, count(o.secilen_ref)::int oy, count(DISTINCT o.secilen_ref)::int farkli FROM yat_malik m LEFT JOIN LATERAL (SELECT secilen_ref FROM yetkili_malik_oyu x WHERE x.malik_ref = m.kimlik AND x.yat_ref = m.yat_ref AND x.gecerli ORDER BY x.zaman DESC LIMIT 1) o ON true WHERE m.yat_ref = $1`, [y.kimlik])).rows[0];
    l.push(oy.n > 0 && oy.oy === oy.n && oy.farkli > 1 ? 'Malikler farklı yetkili malik seçti; maliklerle görüşüp seçimin yenilenmesini sağlayınız' : 'Paylı yatta yetkili malik seçilmedi; onay ve fatura yetkili maliğe gider');
  }
  return l;
}

/**
 * YG-1463, YG-478, V-1128: paylı yatta malikler SMS kodlu ONY-11M ekranında tek yetkili maliki seçer (metin CEO onaylı, 27.11.2026).
 * Bütün malikler aynı kişiyi seçince o kişi yetkili malik olur; yatın açık dosyalarında onay ve fatura muhatabı (Yat Sahibi tarafı) ona geçer.
 * Seçimler farklıysa Dosya Sorumlusuna görev düşer. Telefonu veya taraf kaydı olmayan malik için beyan ekranı açılmaz.
 */
const ONY = 'ONY-11M'; const FORM = 'Yetkili Malik Seçimi';

onayFormKaydet(FORM, async (_db, t, f) => {
  const s = (t.secenekler ?? []) as { kimlik: string }[];
  return f?.malik && s.some((x) => x.kimlik === f.malik) ? null : 'Yetkili maliki listeden seçiniz.';
});

onaySonucKaydet(ONY, async (c, t, karar, k) => {
  if (karar !== 'Onaylandı') return;
  const oy = t.nesne_turu === 'Yat Maliki' ? (await c.query(`SELECT kimlik, yat_ref FROM yat_malik WHERE kimlik::text = $1`, [t.nesne_kimligi])).rows[0] : undefined;
  if (!oy) return;
  await c.query(`INSERT INTO yetkili_malik_oyu (yat_ref, malik_ref, secilen_ref, onay_ref) VALUES ($1,$2,$3,$4)`, [oy.yat_ref, oy.kimlik, k.form.malik, t.kimlik]);
  await sonuclandir(c, oy.yat_ref, t.dosya_ref);
});

/** Bütün malikler oy verdiyse sonuç: oybirliğinde yetkili malik atanır ve muhatap geçer, farklı seçimde Dosya Sorumlusuna görev. */
async function sonuclandir(c: PoolClient, yat: string, dosya: string) {
  const m = (await c.query(`SELECT m.kimlik, m.ad, m.taraf_ref, o.secilen_ref FROM yat_malik m LEFT JOIN LATERAL (SELECT secilen_ref FROM yetkili_malik_oyu o WHERE o.malik_ref = m.kimlik AND o.yat_ref = m.yat_ref AND o.gecerli ORDER BY o.zaman DESC LIMIT 1) o ON true WHERE m.yat_ref = $1`, [yat])).rows;
  if (m.some((x) => !x.secilen_ref)) return;
  const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  const secimler = new Set(m.map((x) => x.secilen_ref as string));
  // F5a-B8 (CEO 27.12.2026, A): seçimler farklıysa kart açılmaz; Dosya sayfasında "Malikler farklı yetkili malik seçti" satırı görünür (malikYonlendirmeleri).
  if (secimler.size > 1) { if (d) await izYaz(c, { eylem: 'Malikler Farklı Yetkili Malik Seçti', nesneTuru: 'Dosya', nesneKimligi: dosya, sonuc: 'Başarılı' }); return; }
  const sec = m.find((x) => x.kimlik === [...secimler][0])!;
  await yatMalikGuncelleYetkili(c, [yat]);
  await yatMalikKayitGuncelle(c, { kimlik: esit(sec.kimlik) }, { yetkili: true });
  if (!sec.taraf_ref) return;
  await yatKayitGuncelle(c, { kimlik: esit(yat) }, { yetkili_malik_ref: sec.taraf_ref, guncelleme_zamani: SIMDI });
  // Onay ve fatura muhatabı: açık dosyalarda Yat Sahibi tarafı yetkili malik olur; eski kayıt bitiş gerekçesiyle saklanır.
  const tr = (await c.query(`SELECT unvan_ad_soyad, telefon, eposta, kullanici_ref FROM taraf WHERE kimlik = $1`, [sec.taraf_ref])).rows[0];
  for (const x of (await c.query(`SELECT kimlik FROM dosya WHERE yat_ref = $1 AND statu NOT IN ('Kapalı')`, [yat])).rows) {
    const var0 = (await c.query(`SELECT kimlik, taraf_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [x.kimlik])).rows[0];
    if (var0?.taraf_ref === sec.taraf_ref) continue;
    if (var0) await dosyaTarafiGuncelle(c, { kimlik: var0.kimlik }, { aktif: false, bitis_zamani: SIMDI, bitis_gerekcesi: 'Paylı yatta yetkili malik seçildi' });
    await dosyaTarafiEkle(c, { dosya_ref: x.kimlik, taraf_ref: sec.taraf_ref, taraf_rolu: 'Yat Sahibi', kisi_adi_soyadi: tr.unvan_ad_soyad, telefon: tr.telefon, eposta: tr.eposta, kullanici_ref: tr.kullanici_ref, sifat: 'Yetkili Malik' });
  }
  await kartlariKapat(c, { nesne: dosya, durum: ['Bekliyor'], baslikBenzer: '%Yetkili Malik Atanacak' });
  await izYaz(c, { eylem: 'Yetkili Malik Belirlendi (Malik Beyanı)', nesneTuru: 'Yat', nesneKimligi: yat, yeni: { malik: sec.ad }, sonuc: 'Başarılı' });
}

export function yetkiliMalikYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  // Dosya Sorumlusu malik kayıtlarını tamamlayınca beyan ekranını bütün maliklere SMS koduyla açar.
  s.post('/dosya/:id/yetkili-malik-beyani', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT d.yat_ref, d.yazisma_dili, y.yat_adi, y.mulkiyet_turu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
    const m = (await b.db.query(`SELECT m.kimlik, m.ad, m.taraf_ref, t.telefon, t.eposta, t.kullanici_ref FROM yat_malik m LEFT JOIN taraf t ON t.kimlik = m.taraf_ref WHERE m.yat_ref = $1 ORDER BY m.ad`, [d.yat_ref])).rows;
    if (m.length < 2) return y.code(409).send({ hata: 'Yetkili malik seçimi için en az iki malik kaydı gerekir.' });
    const eksik = m.filter((x) => !x.taraf_ref || (!x.telefon && !x.eposta));
    if (eksik.length) return y.code(409).send({ hata: `Malik kaydında taraf veya iletişim bilgisi eksik: ${eksik.map((x) => x.ad).join(', ')}.` });
    if ((await b.db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = $2 AND durum = 'Bekliyor'`, [id, ONY])).rowCount) return y.code(409).send({ hata: 'Bekleyen yetkili malik beyanı vardır.' });
    const dil = d.yazisma_dili === 'İngilizce' ? 'en' : 'tr'; const secenekler = m.map((x) => ({ kimlik: x.kimlik, ad: x.ad }));
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE yetkili_malik_oyu SET gecerli = false WHERE yat_ref = $1 AND gecerli`, [d.yat_ref]); // yeni tur: önceki oylar geçersiz sayılır, silinmez
      for (const x of m) {
        const r = await onayTalebiAc(c, { dosya: id, ony: ONY, dil, alanlar: { Yat: d.yat_adi, Yacht: d.yat_adi }, formTuru: FORM, nesneTuru: 'Yat Maliki', nesneKimligi: x.kimlik, kullanici: x.kullanici_ref, aliciAd: x.ad, telefon: x.telefon, eposta: x.eposta, hazirlayan: o.kullanici, webAdresi: b.webAdresi });
        await onayTalebiGuncelle(c, { kimlik: r.kimlik }, { secenekler: JSON.stringify(secenekler) });
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkili Malik Beyanı Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { malik: m.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
    return { gonderilen: m.length };
  });
}
