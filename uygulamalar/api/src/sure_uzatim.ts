import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';
import { isEmriHedefKaydir } from './firma_arayuz.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tutar } from './metin.js';

type Db = Pool | PoolClient;

/**
 * SÜ-1, SÜ-2 (V-1301): iş sürerken yeni tespit nedeniyle onaylanan süre uzatımı (Değişiklik/İlave İş/Süre Uzatımı protokolü veya ek süreli Ek Fiyat Teklifi)
 * kesin teslim tarihini ve yürüyen iş emirlerinin hedef bitişini onaylanan gün kadar ileri alır; eski ve yeni tarihler iz kaydına yazılır.
 * Aynı kaynak için bir kez uygulanır. Kesin teslim tarihi önceden onaylıysa uzatılmış tarih yeniden Genel Müdür Yardımcısı onayına gider (CEO 07.12.2026).
 */
export async function sureUzatimiUygula(c: Db, g: { dosya: string; gun: number; kaynakTuru: 'Değişiklik Protokolü' | 'Ek Fiyat Teklifi'; kaynak: string; aktor: string | null }): Promise<{ kesinTeslim: string | null; isEmirleri: number } | null> {
  const gun = Math.trunc(Number(g.gun));
  if (!(gun > 0) || !(await birKez(c, 'sure_uzatimi', g.kaynak))) return null;
  const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref, kesin_teslim_tarihi::text k, (kesin_teslim_tarihi + $2::int)::text y, kesin_teslim_durumu, gecikme_bedeli_eur FROM dosya WHERE kimlik = $1`, [g.dosya, gun])).rows[0];
  if (d?.k) {
    const onayli = d.kesin_teslim_durumu === 'Onaylandı'; const tr = (x: string) => x.split('-').reverse().join('.');
    await dosyaAlanYaz(c, g.dosya, onayli ? { kesin_teslim_tarihi: d.y, kesin_teslim_durumu: 'Onayda' } : { kesin_teslim_tarihi: d.y });
    if (onayli) await kartAc(c, { tur: 'Kesin Teslim Tarihi', baslik: `${d.dosya_no} · Kesin Teslim Tarihi`, ozet: `Süre uzatımı ${gun} gün: ${tr(d.k)} → ${tr(d.y)} · Gecikme Bedeli: ${tutar(Number(d.gecikme_bedeli_eur ?? 0))} EUR`,
      hazirlayan: g.aktor ?? d.dosya_sorumlusu_ref ?? null, zincir: [await rolId(c, 'Genel Müdür Yardımcısı')], nesneTuru: 'Dosya', nesneKimligi: g.dosya });
  }
  const isler = await isEmriHedefKaydir(c, g.dosya, gun);
  await izYaz(c, { aktor: g.aktor, eylem: 'Süre Uzatımı Uygulandı', nesneTuru: 'Dosya', nesneKimligi: g.dosya, eski: { kesinTeslim: d?.k ?? null, isEmirleri: isler.map((x) => ({ no: x.is_emri_no, hedef: x.eski })) },
    yeni: { kaynak: g.kaynakTuru, gun, kesinTeslim: d?.k ? d.y : null, isEmirleri: isler.map((x) => ({ no: x.is_emri_no, hedef: x.yeni })) }, sonuc: 'Başarılı', kanal: 'Sistem' });
  return { kesinTeslim: d?.k ? d.y : null, isEmirleri: isler.length };
}

/** SÜ-2: onaylanan (tam veya kısmi) Ek Fiyat Teklifinde girilmiş ek süre uygulanır. */
export async function ekTeklifSuresiUygula(c: Db, teklif: string, aktor: string | null): Promise<void> {
  const t = (await c.query(`SELECT dosya_ref, ek_sure_gun FROM fiyat_teklifi WHERE kimlik = $1 AND teklif_turu = 'Ek Fiyat Teklifi' AND ek_sure_gun IS NOT NULL AND karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay')`, [teklif])).rows[0];
  if (t) await sureUzatimiUygula(c, { dosya: t.dosya_ref, gun: t.ek_sure_gun, kaynakTuru: 'Ek Fiyat Teklifi', kaynak: teklif, aktor });
}
