// K42 TKY-Ö3 (CEO 02.01.2027, karar 127): eski ONY-11 metniyle açılmış, yanıtlanmamış mülkiyet beyanı talepleri yeni metinle yenilenir (göç 0731).
// Talep aynı kayıtta, aynı bağlantıyla ve aynı sürede kalır; yat sahibine yeni bildirim, e-posta ya da SMS gitmez; bekleyen bildirimin başlığı yeni adla yazılır.
// Eski metin arşiv tablosuna yazılır (silinmez), her yenileme denetim izinde; verilmiş onaylar eski metinde kalır; tekrar çalıştırmada bir şey yapmaz.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gocDogrula } from '../araclar/kurulum.js';
import { KOK, ortamOku } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

const VT = 'yatonet360_test_k42_tky_o3'; const K = join(KOK, 'veritabani', 'gocler'); const G = '0731_tky_o3_bekleyen_beyan_yenileme.sql';
const TR_ESKI = 've varsa haciz veya takyidat ile lehtar bilgisini'; const TR_YENI = 've varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini';
const EN_ESKI = 'any attachment or encumbrance and the loss payee'; const EN_YENI = 'any restrictions on the yacht (mortgage, attachment etc.) and the loss payee';
const TR_ESKI_AD = 'Mülkiyet ve Takyidat Beyanı'; const TR_AD = 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı';
const EN_ESKI_AD = 'Ownership and Encumbrance Declaration'; const EN_AD = 'Declaration of Ownership and Restrictions on the Yacht';
let o: Ortam; let c: pg.Client;
beforeAll(async () => { o = await ortamKur(VT, { ds: 'Dosya Sorumlusu' }); c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: ortamOku().POSTGRES_SUPER_PAROLA, database: VT }); await c.connect(); }, 240_000);
afterAll(async () => { await c?.end(); await o?.kapat(); });

/** Demo durumu: talep yeni metinle açılır, sonra eski (0730 öncesi) metne ve ada çevrilir; bildirimi de eski adla yazılır. */
const eskiTalep = async (dil: 'tr' | 'en') => {
  const d = await o.dosyaAc();
  const { onayTalebiAc } = await import('../src/onay.js');
  const { kimlik, baglanti } = await onayTalebiAc(o.db, { dosya: d.kimlik, ony: 'ONY-11', dil, alanlar: { Yat: 'Deneme', Yacht: 'Deneme' }, formTuru: 'Mülkiyet Beyanı', aliciAd: 'Sahip', kullanici: o.K.ds, eposta: `k42${dil}${Date.now()}@deneme.yatonet.local`, webAdresi: 'http://x' });
  const [ad, yeniAd, es, ye] = dil === 'tr' ? [TR_ESKI_AD, TR_AD, TR_ESKI, TR_YENI] : [EN_ESKI_AD, EN_AD, EN_ESKI, EN_YENI];
  await c.query(`UPDATE onay_talebi SET baslik = $2, belge_adi = $2, metin = replace(metin, $3, $4) WHERE kimlik = $1`, [kimlik, ad, ye, es]);
  await c.query(`UPDATE bildirim SET baslik = $2 WHERE olay_anahtari = $1`, [`onay-bag:${kimlik}`, `Onayınızı Bekliyor: ${ad}`]);
  void yeniAd;
  return { ...(await c.query(`SELECT kimlik, baslik, metin, belge_adi, belirtec_ozeti, son_gecerlilik, durum FROM onay_talebi WHERE kimlik = $1`, [kimlik])).rows[0], belirtec: baglanti.split("#onay=")[1] } as Record<string, any>;
};
const talep = async (k: string) => (await c.query(`SELECT kimlik, baslik, metin, belge_adi, belirtec_ozeti, son_gecerlilik, durum FROM onay_talebi WHERE kimlik = $1`, [k])).rows[0] as Record<string, any>;
const sayi = async (q: string, p: unknown[] = []) => Number((await c.query(q, p)).rows[0].n);

describe('TKY-Ö3 bekleyen mülkiyet beyanı talepleri yeni metinle yenilenir (0731)', () => {
  it('bekleyen talep aynı kayıtta yeni metni alır; bağlantı, süre ve okunma aynen; yeni bildirim ya da dış ileti yok; eski metin arşivde ve izde; verilmiş onay eski metinde', async () => {
    const tr = await eskiTalep('tr'); const en = await eskiTalep('en'); const verilmis = await eskiTalep('tr');
    await c.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE kimlik = $1`, [verilmis.kimlik]);
    await c.query(`UPDATE bildirim SET okunma_zamani = now() - interval '1 day' WHERE olay_anahtari = $1`, [`onay-bag:${tr.kimlik}`]);
    expect(tr.metin).toContain(TR_ESKI); expect(en.baslik).toBe(EN_ESKI_AD);
    const okunma = (await c.query(`SELECT okunma_zamani FROM bildirim WHERE olay_anahtari = $1`, [`onay-bag:${tr.kimlik}`])).rows[0].okunma_zamani;
    const bildirimOnce = await sayi(`SELECT count(*) n FROM bildirim`); const gonderimOnce = await sayi(`SELECT count(*) n FROM gonderim`);
    const talepOnce = await sayi(`SELECT count(*) n FROM onay_talebi`);

    await c.query('BEGIN'); await c.query(readFileSync(join(K, G), 'utf8')); await gocDogrula(c, K, G); await c.query('COMMIT');

    const tr2 = await talep(tr.kimlik); delete tr.belirtec; delete en.belirtec; delete verilmis.belirtec; const en2 = await talep(en.kimlik); const v2 = await talep(verilmis.kimlik);
    // Aynı kayıt, aynı bağlantı ve süre; yeni metin ve ad.
    expect(tr2).toMatchObject({ baslik: TR_AD, belge_adi: TR_AD, belirtec_ozeti: tr.belirtec_ozeti, durum: 'Bekliyor' });
    expect(tr2.son_gecerlilik).toEqual(tr.son_gecerlilik); expect(tr2.metin).toContain(TR_YENI); expect(tr2.metin).not.toMatch(/takyidat/i);
    expect(en2).toMatchObject({ baslik: EN_AD, belge_adi: EN_AD, belirtec_ozeti: en.belirtec_ozeti }); expect(en2.metin).toContain(EN_YENI); expect(en2.metin).not.toMatch(/encumbrance/i);
    // Verilmiş onay eski metne bağlı kalır.
    expect(v2).toMatchObject({ baslik: TR_ESKI_AD, metin: verilmis.metin, durum: 'Onaylandı' });
    // Yeni talep, bildirim ya da dış ileti açılmaz; bekleyen bildirimin başlığı yeni adla, okunma aynen.
    expect(await sayi(`SELECT count(*) n FROM onay_talebi`)).toBe(talepOnce);
    expect(await sayi(`SELECT count(*) n FROM bildirim`)).toBe(bildirimOnce); expect(await sayi(`SELECT count(*) n FROM gonderim`)).toBe(gonderimOnce);
    const b = (await c.query(`SELECT baslik, okunma_zamani FROM bildirim WHERE olay_anahtari = $1`, [`onay-bag:${tr.kimlik}`])).rows[0];
    expect(b.baslik).toBe(`Onayınızı Bekliyor: ${TR_AD}`); expect(b.okunma_zamani).toEqual(okunma);
    expect((await c.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`onay-bag:${en.kimlik}`])).rows[0].baslik).toBe(`Onayınızı Bekliyor: ${EN_AD}`);
    expect((await c.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`onay-bag:${verilmis.kimlik}`])).rows[0].baslik).toBe(`Onayınızı Bekliyor: ${TR_ESKI_AD}`);
    // Eski metin arşivde (silinmez) ve her yenileme denetim izinde.
    const a = (await c.query(`SELECT baslik, metin, belge_adi FROM onay_talebi_metin_arsivi WHERE onay_talebi_ref = $1`, [tr.kimlik])).rows;
    expect(a).toEqual([{ baslik: TR_ESKI_AD, metin: tr.metin, belge_adi: TR_ESKI_AD }]);
    expect(await sayi(`SELECT count(*) n FROM onay_talebi_metin_arsivi WHERE onay_talebi_ref = $1`, [verilmis.kimlik])).toBe(0);
    expect(await sayi(`SELECT count(*) n FROM denetim_izi WHERE eylem = 'Onay Metni Yenilendi' AND nesne_kimligi = ANY($1) AND gerekce LIKE 'TKY-Ö3%'`, [[tr.kimlik, en.kimlik]])).toBe(2);
    // Yenilenmiş talep yeni metinle onaylanabilir: ekran talebin kendi metnini gösterir (onay kaydı o metnin özetini tutar).
    // İkinci çalıştırma bir şey yapmaz.
    await c.query(readFileSync(join(K, G), 'utf8'));
    expect(await sayi(`SELECT count(*) n FROM onay_talebi_metin_arsivi`)).toBe(2);
    expect(await sayi(`SELECT count(*) n FROM denetim_izi WHERE eylem = 'Onay Metni Yenilendi'`)).toBe(2);
  });

  it('yat sahibinin elindeki eski bağlantı aynı talebi yeni metinle açar', async () => {
    const t = await eskiTalep('tr');
    const r0 = await o.ist('GET', `/api/onay/${t.belirtec}`); const once = r0.json(); expect(r0.statusCode, r0.body).toBe(200);
    expect(once.baslik).toBe(TR_ESKI_AD);
    await c.query(readFileSync(join(K, G), 'utf8'));
    const r = await o.ist('GET', `/api/onay/${t.belirtec}`); const e = r.json();
    expect(r.statusCode).toBe(200); expect(e.baslik).toBe(TR_AD); expect(JSON.stringify(e)).toContain(TR_YENI); expect(JSON.stringify(e)).not.toMatch(/takyidat/i);
    expect(e.durum).toBe('Bekliyor');
  });
});
