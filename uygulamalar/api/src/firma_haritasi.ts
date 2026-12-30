import type { FastifyInstance, FastifyReply } from 'fastify';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { OPERASYON_EKIBI } from './birim.js';

/**
 * CEO 15.12.2026: haritada bağlama noktaları dört grupta gösterilir; grup kaynak kayıttaki tür ve ad bilgisinden türetilir (ad, kaynakta "Yer — Çekek Yeri" gibi alt türü taşır).
 * Tersane/Çekek Yeri, Marina, Liman ve Barınak, Proje Aşamasında.
 */
export const NOKTA_GRUBU_SQL = `CASE WHEN ad ~* '(tersane|çekek|cekek)' THEN 'Tersane/Çekek Yeri' WHEN tur = 'Proje aşamasında' THEN 'Proje Aşamasında' WHEN tur = 'Marina ve yat limanı' OR ad ~* 'marina' THEN 'Marina' ELSE 'Liman ve Barınak' END`;

/** YG-364: ağ statüsü renkleri; çıkarılmış ve reddedilmiş firma haritada yoktur. */
export function firmaRengi(f: { kayit_asamasi: string; ag_statusu: string; risk_derecesi: string | null }): { renk: string; etiket: string } | null {
  if (f.ag_statusu === 'Çıkarıldı' || f.kayit_asamasi === 'Reddedildi') return null;
  if (f.kayit_asamasi === 'Aday') return { renk: '#8E7CC3', etiket: 'Değerlendirilmemiş Aday' } /* CEO 30.12.2026: soluk gri yerine belirgin mor; Pasif griden ayrışır */;
  if (f.kayit_asamasi === 'Başvuru' || f.kayit_asamasi === 'İncelemede') return { renk: '#2f6fd6', etiket: 'Sicil İncelemesindeki Aday' };
  if (f.ag_statusu === 'Aktif') return f.risk_derecesi === 'Tercihli' ? { renk: '#0b6b2e', etiket: 'Aktif–Tercihli' } : f.risk_derecesi === 'Yakın İzleme' ? { renk: '#e0b100', etiket: 'Aktif–Yakın İzleme' } : { renk: '#36a852', etiket: 'Aktif–Standart' };
  if (f.ag_statusu === 'Kısıtlı') return { renk: '#f08a24', etiket: 'Kısıtlı' };
  if (f.ag_statusu === 'Geçici Askıda' || f.ag_statusu === 'Askıda') return { renk: '#d22d2d', etiket: f.ag_statusu };
  return { renk: '#5F6670', etiket: 'Pasif' };
}

export const mesafeKm = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180; const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return Math.round(6371 * 2 * Math.asin(Math.sqrt(x)) * 10) / 10; };

/**
 * YG-364–366: firma haritası; Çözüm Ortağı ve aday firmaların tesisleri statü rengiyle, bağlama noktaları türüne göre gösterilir; her tesise en yakın üç bağlama noktası mesafesiyle verilir.
 * Firma adı yalnız Firma Yönetimi, Operasyon ve üst yönetim rollerine açıktır; diğer iç roller yalnız statü rengini görür.
 */
export function firmaHaritasiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/firma-haritasi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const roller = (await b.db.query(`SELECT r.rol_adi, r.kademe, r.rol_sahibi_birim FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rows as { rol_adi: string; kademe: string; rol_sahibi_birim: string }[];
    const adGorur = roller.some((r) => (['Strateji ve Paydaş İlişkileri Direktörlüğü', 'Üst Yönetim'].includes(r.rol_sahibi_birim) || OPERASYON_EKIBI.includes(r.rol_adi)) || r.kademe === 'Direktör' || r.rol_adi === 'Genel Müdür Yardımcısı' || r.rol_adi === 'CEO' || r.rol_adi === 'Strateji ve Paydaş İlişkileri Direktörü');
    const noktalar = (await b.db.query(`SELECT kimlik, ${NOKTA_GRUBU_SQL} AS tur, ad, il, enlem::float8 enlem, boylam::float8 boylam FROM baglama_noktasi WHERE enlem IS NOT NULL AND boylam IS NOT NULL AND (mukerrer_karari IS DISTINCT FROM 'Birleştirildi')`)).rows as { kimlik: string; tur: string; ad: string; il: string | null; enlem: number; boylam: number }[];
    const tesisler = (await b.db.query(`SELECT t.kimlik, t.ad tesis, t.il, t.enlem::float8 enlem, t.boylam::float8 boylam, t.hassas_konum, k.ticari_unvan, k.kayit_rolu, k.kayit_asamasi, k.ag_statusu, k.risk_derecesi FROM firma_tesisi t JOIN kurulus k ON k.kimlik = t.kurulus_ref WHERE t.enlem IS NOT NULL AND t.boylam IS NOT NULL AND 'Çözüm Ortağı' = ANY(k.kayit_rolleri)`)).rows;
    // YG-348 (V-1139): hassas güvenlik konumu genel kullanıcıya açılmaz; genel kullanıcı koordinatı yaklaşık (2 ondalık, ≈1 km) görür.
    const yakl = (x: number) => (adGorur ? x : Math.round(x * 100) / 100);
    const firmalar = tesisler.filter((t) => adGorur || !t.hassas_konum).flatMap((t) => {
      const r = firmaRengi(t); if (!r) return [];
      const yakin = noktalar.map((n) => ({ ad: n.ad, tur: n.tur, km: mesafeKm(t.enlem, t.boylam, n.enlem, n.boylam) })).sort((a, c) => a.km - c.km).slice(0, 3);
      return [{ kimlik: t.kimlik, ad: adGorur ? t.ticari_unvan : null, il: t.il, enlem: yakl(t.enlem), boylam: yakl(t.boylam), ...r, yakin }];
    });
    return { adGorur, firmalar, noktalar: noktalar.map((n) => ({ ad: n.ad, tur: n.tur, enlem: n.enlem, boylam: n.boylam })) };
  });
}
