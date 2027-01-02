// K41 TKY-Ö2 (CEO 02.01.2027, karar 125): ONY-11 beyan metnindeki "takyidat" (tr) ile İngilizce başlık ve metindeki "encumbrance" sade karşılıkla değişir.
// Demo durumu (K40 sonrası) kurulur: tr R01 TKY-Ö1 sürümü eski metinle, en R00 eski başlık ve metinle yürürlükte; bu metinlerden açılmış bir onay talebi
// (biri verilmiş onay) vardır. 0730 yeni sürüm yazar, eskisini arşive alır; verilmiş ve açılmış onaylar eski metne bağlı kalır; yeni talep yeni metni alır.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gocDogrula } from '../araclar/kurulum.js';
import { KOK, ortamOku } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

const VT = 'yatonet360_test_k41_tky_o2'; const K = join(KOK, 'veritabani', 'gocler'); const G = '0730_tky_o2_kisitlama_metni.sql';
const TR_ESKI = 've varsa haciz veya takyidat ile lehtar bilgisini'; const TR_YENI = 've varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini';
const EN_ESKI = 'any attachment or encumbrance and the loss payee'; const EN_YENI = 'any restrictions on the yacht (mortgage, attachment etc.) and the loss payee';
const EN_BASLIK_ESKI = 'Ownership and Encumbrance Declaration'; const EN_BASLIK_YENI = 'Declaration of Ownership and Restrictions on the Yacht';
const TR_BASLIK = 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı';
let o: Ortam; let c: pg.Client;
beforeAll(async () => { o = await ortamKur(VT, { ds: 'Dosya Sorumlusu' }); c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: ortamOku().POSTGRES_SUPER_PAROLA, database: VT }); await c.connect(); }, 240_000);
afterAll(async () => { await c?.end(); await o?.kapat(); });
const surumler = async (dil: string) => (await c.query(`SELECT surum, durum, baslik, metin, degisiklik_gerekcesi g FROM sablon_metni WHERE kod = 'ONY-11' AND dil = $1 ORDER BY surum`, [dil])).rows as { surum: string; durum: string; baslik: string; metin: string; g: string | null }[];
const talepAc = async (dil: 'tr' | 'en') => {
  const d = await o.dosyaAc();
  const { onayTalebiAc } = await import('../src/onay.js');
  const { kimlik } = await onayTalebiAc(o.db, { dosya: d.kimlik, ony: 'ONY-11', dil, alanlar: { Yat: 'Deneme', Yacht: 'Deneme' }, formTuru: 'Mülkiyet Beyanı', aliciAd: 'Sahip', eposta: `k41${dil}${Date.now()}@deneme.yatonet.local`, webAdresi: 'http://x' });
  return (await c.query(`SELECT kimlik, baslik, metin, belge_adi FROM onay_talebi WHERE kimlik = $1`, [kimlik])).rows[0] as { kimlik: string; baslik: string; metin: string; belge_adi: string };
};

describe('TKY-Ö2 ONY-11 sade metin (0730)', () => {
  it('eski sürüm arşive alınır, yeni sürüm yürürlüğe girer; verilmiş ve açılmış onaylar eski metne bağlı kalır; yeni talep yeni metni alır; tekrar çalıştırmada sürüm yazılmaz', async () => {
    // Demo durumu: K40 sonrası tr yürürlükteki sürüm TKY-Ö1 (eski metin), en eski başlık ve metin.
    await c.query(`UPDATE sablon_metni SET metin = replace(metin, $1, $2), degisiklik_gerekcesi = 'TKY-Ö1: demo durumu' WHERE kod = 'ONY-11' AND dil = 'tr' AND durum = 'Yürürlükte'`, [TR_YENI, TR_ESKI]);
    await c.query(`UPDATE sablon_metni SET metin = replace(metin, $1, $2), baslik = $3 WHERE kod = 'ONY-11' AND dil = 'en' AND durum = 'Yürürlükte'`, [EN_YENI, EN_ESKI, EN_BASLIK_ESKI]);
    const onceTr = await surumler('tr'); const onceEn = await surumler('en');
    expect(onceTr.filter((x) => x.durum === 'Yürürlükte')[0]!.metin).toContain('takyidat');
    const verilmis = await talepAc('tr'); await c.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE kimlik = $1`, [verilmis.kimlik]);
    const acikEn = await talepAc('en');
    expect(verilmis.metin).toContain('takyidat'); expect(acikEn.baslik).toBe(EN_BASLIK_ESKI);

    await c.query('BEGIN'); await c.query(readFileSync(join(K, G), 'utf8')); await gocDogrula(c, K, G); await c.query('COMMIT');

    const tr = await surumler('tr'); const en = await surumler('en');
    expect(tr).toHaveLength(onceTr.length + 1); expect(en).toHaveLength(onceEn.length + 1);
    const trY = tr.filter((x) => x.durum === 'Yürürlükte'); const enY = en.filter((x) => x.durum === 'Yürürlükte');
    expect(trY).toHaveLength(1); expect(enY).toHaveLength(1);
    expect(trY[0]!.g).toMatch(/^TKY-Ö2:/); expect(trY[0]!.baslik).toBe(TR_BASLIK); expect(trY[0]!.metin).toContain(TR_YENI); expect(trY[0]!.metin).not.toMatch(/takyidat/i);
    expect(enY[0]!.baslik).toBe(EN_BASLIK_YENI); expect(enY[0]!.metin).toContain(EN_YENI); expect(enY[0]!.metin).not.toMatch(/encumbrance/i);
    // Eski sürümler arşivde (silinmez).
    expect(tr.find((x) => x.surum === onceTr.find((y) => y.durum === 'Yürürlükte')!.surum)!.durum).toBe('Yerine Geçti');
    expect(en.find((x) => x.surum === onceEn.find((y) => y.durum === 'Yürürlükte')!.surum)!.durum).toBe('Yerine Geçti');
    // Verilmiş ve açılmış onaylar eski metne bağlı kalır.
    const v2 = (await c.query(`SELECT baslik, metin, durum FROM onay_talebi WHERE kimlik = $1`, [verilmis.kimlik])).rows[0];
    expect(v2).toMatchObject({ baslik: verilmis.baslik, metin: verilmis.metin, durum: 'Onaylandı' });
    const a2 = (await c.query(`SELECT baslik, metin FROM onay_talebi WHERE kimlik = $1`, [acikEn.kimlik])).rows[0];
    expect(a2).toEqual({ baslik: acikEn.baslik, metin: acikEn.metin });
    // Yeni talep yeni metni ve dile göre belge adını alır.
    const yeniTr = await talepAc('tr'); const yeniEn = await talepAc('en');
    expect(yeniTr.metin).toContain(TR_YENI); expect(yeniTr.belge_adi).toBe(TR_BASLIK);
    expect(yeniEn.baslik).toBe(EN_BASLIK_YENI); expect(yeniEn.metin).toContain(EN_YENI);
    // İkinci çalıştırma yeni sürüm yazmaz.
    await c.query(readFileSync(join(K, G), 'utf8'));
    expect(await surumler('tr')).toHaveLength(tr.length); expect(await surumler('en')).toHaveLength(en.length);
  });

  it('kaynak metinlerde ve kullanıcıya görünen içerikte "takyidat" yok (teknik alan adları hariç)', () => {
    const oku = (p: string) => readFileSync(join(KOK, p), 'utf8');
    const ony = oku('veri/sablon/onay_ekran_metinleri.tsv').split(/\r?\n/).filter((l) => /^ONY-1[123]\t/.test(l));
    expect(ony).toHaveLength(3); for (const l of ony) expect(l).not.toMatch(/takyidat|encumbrance/i);
    for (const p of ['veri/sablon/ekran_yardim.json', 'veri/sablon/egitim_senaryolari.json', 'veri/sablon/rol_gorev_tanimlari.json', 'uygulamalar/web/src/BolumAciklama.tsx', 'kilavuz/KULLANICI_KILAVUZU_TR.md'])
      expect(oku(p), p).not.toMatch(/takyidat/i);
    expect(Object.values(JSON.parse(oku('veri/sablon/ekran_yardim_en.json')) as Record<string, string>).join(' ')).not.toMatch(/encumb/i);
    for (const d of JSON.parse(oku('veri/sablon/akademi_dersleri.json')) as { kod: string; icerik: string; aktif?: boolean; arsiv?: unknown }[])
      if (d.aktif !== false && !d.arsiv) expect(d.icerik, d.kod).not.toMatch(/takyidat/i);
    // Ekranda yalnız değişken/alan adları (d.yat.takyidat, TAKYIDAT listesi) kalır; görünen etiketler sade.
    expect(oku('uygulamalar/web/src/Dosya.tsx')).not.toMatch(/Takyidat[:\s]/);
    expect(oku('uygulamalar/web/src/kartHedefleri.ts')).not.toContain('Takyidata Git');
  });
});
