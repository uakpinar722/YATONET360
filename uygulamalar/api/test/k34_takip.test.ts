import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// TKP-1 A (CEO 01.01.2027): Bugün'de salt bilgi "Takipteki Dosyalarım"; kişinin dosya sorumlusu ya da ekipte olduğu açık dosyalar, iş kimde ve kaç gündür bekliyor.
// Kart değildir, bildirim gitmez; en uzun bekleyen üstte.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k34_takip', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('TKP-1: Takipteki Dosyalarım', () => {
  it('iş başkasındayken dosya listede; iş kimde rol (kişi) ile, bekleme günüyle ve en uzun bekleyen üstte; ilgisiz kişide yok; bildirim yazılmaz', async () => {
    const a = await o.dosyaAc(); const b = await o.dosyaAc();
    for (const d of [a, b]) await o.sup.query(`UPDATE dosya SET statu = 'Aktif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı' WHERE baslik LIKE $1 OR baslik LIKE $2`, [`${a.dosyaNo} %`, `${b.dosyaNo} %`]);
    const opmRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_rol_ref, olusturma_zamani, kademe_zamani) VALUES ('Deneme İşi', 'gorev', $1, 'Bekliyor', $2, now() - interval '5 days', now() - interval '5 days')`, [`${a.dosyaNo} · Deneme İşi`, opmRol]);
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_kullanici_ref, olusturma_zamani, kademe_zamani) VALUES ('Deneme İşi', 'gorev', $1, 'Bekliyor', $2, now() - interval '1 day', now() - interval '1 day')`, [`${b.dosyaNo} · Deneme İşi`, o.K.gmy]);
    const once = (await o.sup.query(`SELECT count(*)::int n FROM bildirim`)).rows[0].n;
    const r = await o.ist('GET', '/api/is/takip', await o.gir('ds'));
    expect(r.statusCode, r.body).toBe(200);
    const l = (r.json().dosyalar as { dosyaNo: string; gun: number; kimde: string | null }[]).filter((x) => [a.dosyaNo, b.dosyaNo].includes(x.dosyaNo));
    expect(l.map((x) => x.dosyaNo)).toEqual([a.dosyaNo, b.dosyaNo]); // en uzun bekleyen üstte
    expect(l[0]).toMatchObject({ gun: 5 }); expect(l[0]!.kimde).toContain('Operasyon Müdürü');
    expect(l[1]).toMatchObject({ gun: 1 }); expect(l[1]!.kimde).toContain('Genel Müdür Yardımcısı');
    const g = (await o.ist('GET', '/api/is/takip', await o.gir('gmy'))).json().dosyalar as { dosyaNo: string }[];
    expect(g.some((x) => x.dosyaNo === a.dosyaNo)).toBe(false); // ekipte değil
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim`)).rows[0].n).toBe(once);
  });
});
