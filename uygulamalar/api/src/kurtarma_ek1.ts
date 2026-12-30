import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

type Db = Pool | PoolClient;
/** YG-645: Hizmet Sağlayıcı Sözleşmesi Ek-1 Operasyonel İş Emri ve Onay Formu (FR-OPS-008, kurtarma bölümü) satırları. Boş alan yetki veya bedel oluşturmaz; ilgisiz satıra "Uygulanmaz" yazılır. */
export const EK1_SATIRLAR = ['Operasyon / Dosya No / Sürüm', 'Yat Adı / Bayrak / Sicil / Gövde No', 'Yat Sahibi / Temsil Yetki Belgesi', 'Hizmet Türü', 'İş Kapsamı / Hariç Tutulanlar', 'Başlangıç / Bitiş / Tamamlanma Ölçütü',
  'Saha / Koordinat / Rota / Teslim Noktası', 'Komuta / Kaptan / Dalış Amiri / Durdurma Yetkisi', 'Hava / Deniz / Görüş / Akıntı Sınırı', 'İzin / Risk / Acil Durum Planı', 'Araç / Ekipman / Bağlantı / Dalış Planı',
  'Kurtarma Talep-Kabul / Ödül Esası', 'Bedel Dayanağı', 'Ön Onaylı Masraf / Bekleme', 'Sigorta / Poliçe / Limit', 'Rapor / Fotoğraf / Kayıt Teslimi'];
const KART = 'Kurtarma Ek-1 Onayı';

kapanisKaydet(KART, async (c, k, karar) => {
  if (karar !== 'Onayla' && karar !== 'Reddet') return;
  const r = (await c.query(`UPDATE kurtarma_ek1 SET durum = $2, onay_zamani = CASE WHEN $2 = 'Onaylandı' THEN now() END WHERE kimlik = $1::uuid AND durum = 'Onayda' RETURNING operasyon_ref, surum`, [k.nesne_kimligi, karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi'])).rows[0];
  if (!r || karar !== 'Onayla') return;
  const f = (await c.query(`SELECT d.dosya_no, array_agg(x.kullanici_ref) k FROM kurtarma_operasyonu o JOIN dosya d ON d.kimlik = o.dosya_ref JOIN kurulus_kullanici x ON x.kurulus_ref = o.saglayici_ref WHERE o.kimlik = $1 GROUP BY d.dosya_no`, [r.operasyon_ref])).rows[0];
  if (f) await bildir(c, { olay: `ek1:${r.operasyon_ref}:${r.surum}`, kullanicilar: f.k, baslik: `${f.dosya_no} · Ek-1 Operasyonel İş Emri Rev.${r.surum}`, ozet: 'İş emri kabulünüz beklenmektedir.', oncelik: 'Yüksek', sms: true });
});

/** Ek-2 sonuç tutanağındaki "Ek-1 Sürümü" bilgisi: kabul edilmiş, yoksa onaylanmış son sürüm. */
export async function ek1Surumu(db: Db, operasyon: string): Promise<number | null> {
  return (await db.query(`SELECT surum FROM kurtarma_ek1 WHERE operasyon_ref = $1 AND durum IN ('Kabul Edildi', 'Onaylandı') ORDER BY durum = 'Kabul Edildi' DESC, surum DESC LIMIT 1`, [operasyon])).rows[0]?.surum ?? null;
}

async function onDoldur(db: Db, id: string, surum: number): Promise<Record<string, string>> {
  const k = (await db.query(`SELECT k.hizmet_turu, d.dosya_no, y.yat_adi, y.bayrak, y.sicil_bilgisi, y.govde_no, t.kisi_adi_soyadi FROM kurtarma_operasyonu k JOIN dosya d ON d.kimlik = k.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE k.kimlik = $1 LIMIT 1`, [id])).rows[0];
  if (!k) return {};
  return { [EK1_SATIRLAR[0]!]: `${k.dosya_no} / Rev.${surum}`, [EK1_SATIRLAR[1]!]: [k.yat_adi, k.bayrak, k.sicil_bilgisi, k.govde_no].filter(Boolean).join(' / '), [EK1_SATIRLAR[2]!]: k.kisi_adi_soyadi ?? '', [EK1_SATIRLAR[3]!]: k.hizmet_turu };
}

export function kurtarmaEk1Yollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const operasyon = async (id: string) => (await b.db.query(`SELECT o.kimlik, o.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM kurtarma_operasyonu o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.kimlik = $1`, [id])).rows[0];
  const firmam = async (k: string, id: string) => (await b.db.query(`SELECT 1 FROM kurtarma_operasyonu o JOIN kurulus_kullanici x ON x.kurulus_ref = o.saglayici_ref WHERE o.kimlik = $1 AND x.kullanici_ref = $2`, [id, k])).rowCount;
  const surumler = async (id: string) => (await b.db.query(`SELECT e.kimlik, e.surum, e.veriler, e.durum, e.hazirlama_zamani, e.onay_zamani, e.kabul_zamani FROM kurtarma_ek1 e WHERE e.operasyon_ref = $1 ORDER BY e.surum DESC`, [id])).rows;

  s.get('/kurtarma/:id/ek1', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    const op = await operasyon(id); if (!op || i.oturum!.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, i.oturum!.kullanici, op.dosya_ref))) return yok(y);
    const l = await surumler(id); const yeni = (l[0]?.surum ?? 0) + 1;
    return { satirlar: EK1_SATIRLAR, oneri: { ...(await onDoldur(b.db, id, yeni)), ...(l[0] ? Object.fromEntries(Object.entries(l[0].veriler as Record<string, string>).filter(([a]) => a !== EK1_SATIRLAR[0])) : {}) }, surumler: l, kaydeder: op.dosya_sorumlusu_ref === i.oturum!.kullanici }; // YK-1: Ek-1'i dosyanın Dosya Sorumlusu kaydeder
  });

  // Dosya Sorumlusu hazırlar; her kayıt yeni sürümdür (önceki Yerine Geçti). Onay Operasyon Müdüründedir.
  s.post('/kurtarma/:id/ek1', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { degerler?: Record<string, string> };
    if (!UUID.test(id)) return yok(y);
    const op = await operasyon(id); if (!op || op.dosya_sorumlusu_ref !== o.kullanici) return yok(y);
    const eksik = EK1_SATIRLAR.slice(1).filter((a) => !String(g.degerler?.[a] ?? '').trim());
    if (eksik.length) return y.code(400).send({ hata: 'Tüm satırları doldurunuz; ilgili olmayan satıra "Uygulanmaz" yazınız.', eksik });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`SELECT 1 FROM kurtarma_operasyonu WHERE kimlik = $1 FOR UPDATE`, [id]);
      const surum = Number((await c.query(`SELECT coalesce(max(surum), 0) + 1 n FROM kurtarma_ek1 WHERE operasyon_ref = $1`, [id])).rows[0].n);
      const veriler = { ...Object.fromEntries(EK1_SATIRLAR.slice(1).map((a) => [a, String(g.degerler![a]).trim()])), [EK1_SATIRLAR[0]!]: `${op.dosya_no} / Rev.${surum}` };
      await c.query(`UPDATE kurtarma_ek1 SET durum = 'Yerine Geçti' WHERE operasyon_ref = $1 AND durum IN ('Onayda', 'Onaylandı', 'Kabul Edildi')`, [id]);
      for (const e of (await c.query(`SELECT kimlik::text k FROM kurtarma_ek1 WHERE operasyon_ref = $1`, [id])).rows) await kartKapat(c, KART, e.k, 'Geri Çekildi');
      const r = (await c.query(`INSERT INTO kurtarma_ek1 (operasyon_ref, surum, veriler, hazirlayan_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [id, surum, JSON.stringify(veriler), o.kullanici])).rows[0];
      await kartAc(c, { tur: KART, baslik: `${op.dosya_no} · Kurtarma Ek-1 İş Emri Rev.${surum}`, ozet: String(veriler['İş Kapsamı / Hariç Tutulanlar']).slice(0, 300), oncelik: 'Yüksek', hazirlayan: o.kullanici, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Kurtarma Ek-1', nesneKimligi: r.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurtarma Ek-1 Hazırlandı', nesneTuru: 'Kurtarma', nesneKimligi: id, yeni: { surum }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, surum };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });

  // Hizmet sağlayıcı onaylı Ek-1'i görür ve kabul eder (İş Emri Kabulü / Tarih).
  s.get('/firma-portal/kurtarma/:id/ek1', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await firmam(i.oturum!.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT kimlik, surum, veriler, durum, onay_zamani, kabul_zamani FROM kurtarma_ek1 WHERE operasyon_ref = $1 AND durum IN ('Onaylandı', 'Kabul Edildi') ORDER BY surum DESC LIMIT 1`, [id])).rows[0] ?? null;
  });
  s.post('/firma-portal/kurtarma/:id/ek1/kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await firmam(o.kullanici, id))) return yok(y);
    const r = (await b.db.query(`UPDATE kurtarma_ek1 SET durum = 'Kabul Edildi', kabul_eden_ref = $2, kabul_zamani = now() WHERE operasyon_ref = $1 AND durum = 'Onaylandı' RETURNING surum`, [id, o.kullanici])).rows[0];
    if (!r) return y.code(409).send({ hata: 'Kabul bekleyen Ek-1 iş emri bulunmamaktadır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurtarma Ek-1 Kabul Edildi', nesneTuru: 'Kurtarma', nesneKimligi: id, yeni: { surum: r.surum }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { surum: r.surum };
  });
}
