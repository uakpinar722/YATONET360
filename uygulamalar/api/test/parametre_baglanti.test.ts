import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kapasiteSiniri, sahaSorumlusuGerekceleri } from '../src/dosya.js';
import { siparisZinciri } from '../src/idari_talep.js';
import { readFileSync } from 'node:fs';
import { nakitHaftaSayisi, nakitSenaryosu, nakitTahmini } from '../src/nakit_karlilik.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-98: Mali Parametreler'de düzenlenen değer davranışı değiştirmeli; kodda aynı eşiğin sabit kopyası kalmamalı (program kendisiyle çelişmez).
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_prm', { ds: 'Dosya Sorumlusu', tid: 'Ticari İşler Direktörü' }); }, 120_000);
afterAll(async () => { await o.kapat(); });
const ayarla = (kod: string, deger: number) => o.sup.query(`UPDATE sistem_parametresi SET deger = $2 WHERE kod = $1`, [kod, deger]);

describe('parametre ile davranış bağı (DNT-98)', () => {
  it('KPS-1 (K35): kapasite sınırları parametreden okunur; satır yoksa ya da geçersizse bugünkü değer geçerli, parametre ekranında listelenmez', async () => {
    expect(await kapasiteSiniri(o.db, 'Teknik Uzman')).toBe(15);
    expect(await kapasiteSiniri(o.db, 'Dosya Sorumlusu')).toBe(25);
    expect(await kapasiteSiniri(o.db, 'Saha Koordinatörü')).toBe(3);
    try {
      await ayarla('kapasite_tu', 60);
      expect(await kapasiteSiniri(o.db, 'Teknik Uzman')).toBe(60);
      expect(await kapasiteSiniri(o.db, 'Sorumlu Teknik Uzman (Koordinatör)')).toBe(60);
      await ayarla('kapasite_tu', 0); // geçersiz değer: bugünkü sınır geçerli
      expect(await kapasiteSiniri(o.db, 'Teknik Uzman')).toBe(15);
    } finally { await o.sup.query(`INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES ('kapasite_tu', 15, 'KPS-1') ON CONFLICT (kod) DO UPDATE SET deger = 15`); }
    expect(readFileSync(new URL('../src/kalan.ts', import.meta.url), 'utf8')).toContain("'kapasite_ds', 'kapasite_tu', 'kapasite_saha') ORDER BY p.kod");
  });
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

  it('nakit tahmini ve "ya olursa" süresi nakit_tahmin_hafta parametresinden; varsayılan 13, sınır 4–52 (NKT-K1 A)', async () => {
    expect(Number((await o.sup.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'nakit_tahmin_hafta'`)).rows[0].deger)).toBe(13);
    expect(await nakitTahmini(o.db)).toHaveLength(13);
    try {
      await ayarla('nakit_tahmin_hafta', 26);
      const h = await nakitTahmini(o.db); expect(h).toHaveLength(26); expect(await nakitHaftaSayisi(o.db)).toBe(26);
      expect(nakitSenaryosu(h, { tahsilatGecikmeGun: 0, tahsilatOrani: 100, hacimDegisimi: 0, giderDegisimi: 0 }).haftalar).toHaveLength(26);
      await ayarla('nakit_tahmin_hafta', 100); expect(await nakitHaftaSayisi(o.db)).toBe(52); // okumada da sınır içinde
      await ayarla('nakit_tahmin_hafta', 1); expect(await nakitTahmini(o.db)).toHaveLength(4);
    } finally { await ayarla('nakit_tahmin_hafta', 13); }
    const tid = await o.gir('tid');
    for (const deger of [3, 53, 12.5]) expect((await o.ist('POST', '/api/parametre/nakit_tahmin_hafta', tid, { deger, gerekce: 'Sınama' })).statusCode, String(deger)).toBe(400);
    const r = await o.ist('POST', '/api/parametre/nakit_tahmin_hafta', tid, { deger: 26, gerekce: 'Yarım yıllık görünüm' }); expect(r.statusCode, r.body).toBe(200);
    await o.sup.query(`UPDATE parametre_onerisi SET durum = 'Reddedildi' WHERE kod = 'nakit_tahmin_hafta' AND durum = 'Onayda'`);
    // ekranda görünen süre parametreden; Talimat ve Bolum anahtarları sabit
    const w = readFileSync('../web/src/NakitTahmini.tsx', 'utf8');
    expect(w).not.toMatch(/>13\. Hafta/); expect(w).toContain('<summary>{hafta} Haftalık Nakit Tahmini ve Sigortacı Kârlılığı</summary>');
    expect(w).toContain('<Talimat b="13 Haftalık Nakit Tahmini ve Sigortacı Kârlılığı" />');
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
