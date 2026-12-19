import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sahaSorumlusuGerekceleri } from '../src/dosya.js';
import { siparisZinciri } from '../src/idari_talep.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-98: Mali Parametreler'de düzenlenen değer davranışı değiştirmeli; kodda aynı eşiğin sabit kopyası kalmamalı (program kendisiyle çelişmez).
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_prm', { ds: 'Dosya Sorumlusu' }); }, 120_000);
afterAll(async () => { await o.kapat(); });
const ayarla = (kod: string, deger: number) => o.sup.query(`UPDATE sistem_parametresi SET deger = $2 WHERE kod = $1`, [kod, deger]);

describe('parametre ile davranış bağı (DNT-98)', () => {
  it('Saha Koordinatörü eşiği parametreden okunur', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET oncelik = 'Normal' WHERE kimlik = $1`, [d.kimlik]);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-PRM${Date.now()}`, `Parametre Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, firma_bedeli_eur) VALUES ($1,'ON',$2,$3,'M','Boya','Aktif',$4,5500)`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds]);
    await ayarla('saha_sorumlusu_esik_eur', 6000);
    expect(await sahaSorumlusuGerekceleri(o.db, d.kimlik)).toEqual([]);
    await ayarla('saha_sorumlusu_esik_eur', 5000);
    expect(await sahaSorumlusuGerekceleri(o.db, d.kimlik)).toEqual(['5.000,00 EUR Üzerinde İş']);
  });

  it('idari sipariş zinciri onay limitlerini parametreden okur', async () => {
    const c = await o.db.connect();
    try {
      const ad = async (z: string[]) => (await c.query(`SELECT rol_adi FROM rol WHERE kimlik = ANY($1) ORDER BY array_position($1, kimlik)`, [z])).rows.map((r) => r.rol_adi);
      expect(await ad(await siparisZinciri(c, 4000))).toEqual(['Ticari İşler Direktörü']);
      await ayarla('limit_tid_eur', 3000);
      expect(await ad(await siparisZinciri(c, 4000))).toEqual(['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı']);
      await ayarla('limit_gmy_eur', 3500);
      expect(await ad(await siparisZinciri(c, 4000))).toEqual(['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO']);
    } finally { await ayarla('limit_tid_eur', 5000); await ayarla('limit_gmy_eur', 10000); c.release(); }
  });
});
