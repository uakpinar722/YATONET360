import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { dosyaErisimi } from './dosya.js';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { olayOzeti } from './belge_uret.js';

export const KESIF_HAZIR = 'Keşif Talebi Hazır'; export const FIRMAYA_GONDER = 'Firmaya Gönder';

/** YG-1597, KSF-1: Teknik Uzman atanıp ekip tamamlanınca keşif talebi hazırlanır; İSE-1 (CEO 29.12.2026): keşif iş emrini ve firmayı dosyanın Teknik Müdürü seçer. */
export async function kesifTalebiHazirla(c: PoolClient, dosya: string, dosyaNo: string, not?: string): Promise<void> {
  const oy = await teknikMudur(c, dosya);
  if (oy) await kartAc(c, { tur: KESIF_HAZIR, kategori: 'gorev', baslik: `${dosyaNo} · Keşif Talebi Hazır`, ozet: `${not ? `${not} ` : ''}Keşif iş emri için firmayı seçiniz.`, sahipKullanici: oy, nesneTuru: 'Dosya', nesneKimligi: dosya });
}
const teknikMudur = async (c: PoolClient, dosya: string) => (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0]?.kullanici_ref as string | undefined;

/**
 * SDL-K10 (CEO 31.12.2026): dosya ekibi tamamlanınca keşif başlatılır. Operasyon Müdürü açılışta keşif firmasını seçtiyse program keşif iş emrini (mali limit 0, onaysız)
 * dosyanın Teknik Müdürü adına bütün iş emri denetimleriyle (POST /dosya/:id/is-emri) yayımlar ve firmaya gönderir; Teknik Müdüre bilgi gider, firma kabul etmeden
 * "Firmayı Değiştir" ile değiştirebilir. Firma seçilmediyse ya da denetimlerden biri tutmazsa bugünkü yol sürer: Teknik Müdüre "Keşif Talebi Hazır" görevi (engel özetinde yazar).
 */
export async function kesifBaslat(c: PoolClient, dosya: string, dosyaNo: string, yapan: string | null): Promise<'Yayımlandı' | 'Görev'> {
  const d = (await c.query(`SELECT d.kesif_firma_ref, d.konum, t.ihtiyac_tanimi, k.ticari_unvan FROM dosya d LEFT JOIN talep t ON t.kimlik = d.talep_ref LEFT JOIN kurulus k ON k.kimlik = d.kesif_firma_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d?.kesif_firma_ref) { await kesifTalebiHazirla(c, dosya, dosyaNo); return 'Görev'; }
  const tm = await teknikMudur(c, dosya);
  const ic = (await import('./firma.js')).isEmriIcCagri;
  let engel = !tm ? 'Dosyada Teknik Müdür yok.' : !ic ? 'İş emri kendiliğinden açılamadı.' : '';
  if (tm && ic) {
    await c.query('SAVEPOINT sdl_k10_kesif');
    const r = await ic(c, tm, dosya, { tur: 'KN', firma: d.kesif_firma_ref, yer: String(d.konum ?? '').trim() || 'Yatın bulunduğu yer', kapsam: (olayOzeti(d.ihtiyac_tanimi) ?? '').trim() || 'Hasar keşfi' /* Y-10 (K38): ihbarın iç ekleri (Bildirim Türü, Sigorta Durumu) iş emri kapsamına yazılmaz */, bedel: 0, secimGerekcesi: 'Operasyon Müdürünün dosya açılışında seçtiği firma (SDL-K10)' });
    if (r.kod === 200) {
      await c.query('RELEASE SAVEPOINT sdl_k10_kesif');
      const no = String(r.govde.isEmriNo ?? '');
      await izYaz(c, { aktor: yapan, eylem: 'Keşif İş Emri Açılışta Yayımlandı', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { isEmri: no, firma: d.ticari_unvan }, gerekce: 'SDL-K10 (CEO 31.12.2026): keşif firması dosya açılışında seçildi; mali limit 0, onaysız.', sonuc: 'Başarılı' });
      await bildir(c, { olay: `sdl-k10:${dosya}:${no}`, kullanicilar: [tm], baslik: `${dosyaNo} · Bilgi: Keşif İş Emri ${d.ticari_unvan} Firmasına Gönderildi`, ozet: `${no} keşif iş emri açılışta seçilen firmaya kendiliğinden gönderildi. Firma kabul etmeden önce Dosya sayfasındaki İş Emirleri bölümünden Firmayı Değiştir ile değiştirebilirsiniz.` });
      return 'Yayımlandı';
    }
    await c.query('ROLLBACK TO SAVEPOINT sdl_k10_kesif');
    engel = String(r.govde.hata ?? 'İş emri kendiliğinden açılamadı.');
  }
  await kesifTalebiHazirla(c, dosya, dosyaNo, `Açılışta seçilen ${d.ticari_unvan} firmasına keşif iş emri gönderilemedi: ${engel}`);
  return 'Görev';
}

/** KN iş emri firmaya hemen gitmez; Dosya Sorumlusuna "Firmaya Gönder" görevi düşer. */
export async function gonderimeHazirla(c: PoolClient, e: { kimlik: string; is_emri_no: string; dosya_ref: string }): Promise<void> {
  await kartKapat(c, KESIF_HAZIR, e.dosya_ref);
  const ds = (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0]?.r as string | null;
  if (ds) await kartAc(c, { tur: FIRMAYA_GONDER, kategori: 'gorev', baslik: `${e.is_emri_no} · Firmaya Gönder`, ozet: 'Keşif iş emri hazır; gönderimle keşif süresi başlar.', oncelik: 'Yüksek', sahipKullanici: ds, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
}

export function kesifTalebiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // Hazır talep: iş emri formuna yer ve kapsam dolu gelir; Teknik Müdür düzeltebilir.
  s.get('/dosya/:id/kesif-talebi', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (i.oturum!.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT d.konum, t.ihtiyac_tanimi FROM dosya d JOIN talep t ON t.kimlik = d.talep_ref WHERE d.kimlik = $1`, [id])).rows[0];
    return d ? { yer: d.konum ?? '', kapsam: olayOzeti(d.ihtiyac_tanimi) ?? '' /* Y-10 (K38) */ } : yok(y);
  });
}
