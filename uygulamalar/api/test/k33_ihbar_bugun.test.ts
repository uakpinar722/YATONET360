import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// K33 (uygulayıcı bildirimi 01.01.2027): açılış bekleyen ihbarlar Operasyon Müdürünün Bugün'ünde; izin listesi öncesi kalan hasar kartları bilgi satırına iner.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k33_ihbar', KADRO); });
afterAll(async () => { await o.kapat(); });

const ihbarKaydet = async (ad: string) => {
  const t = await o.ist('POST', '/api/ihbar', await o.gir('ds'), { kanal: 'Telefon', sahibiAdi: 'Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Marmaris', yatDurumu: 'Bağlı', ihtiyac: 'Hasar', yat: { adi: ad, markaDiger: 'M', modelDiger: 'N', boy: 14, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, yatSahibi: { ad: 'Sahip', telefon: '+905550002222', eposta: `k33${Date.now()}@deneme.yatonet.local` }, cevaplar: {} });
  expect(t.statusCode, t.body).toBe(200);
  return t.json() as { kimlik: string; talepNo: string };
};

describe('K33: açılış bekleyen ihbar Bugün\'de', () => {
  it('kartı kapanmış ihbara kart açılır, yanlış kişideki kart Operasyon Müdürüne geçer; ikinci çalıştırma 0', async () => {
    const { ihbarAcilisKartlariTamamla } = await import('../src/ihbar.js');
    await ihbarAcilisKartlariTamamla(o.db); // önceki kayıtlar eşitlenir
    const a = await ihbarKaydet('M/Y K33 Bir'); const b = await ihbarKaydet('M/Y K33 İki');
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı' WHERE tur = 'İhbar Açılış Kontrolü' AND nesne_kimligi = $1`, [a.kimlik]); // eski kayıt: kart açılış olmadan kapanmış
    await o.sup.query(`UPDATE is_karti SET sahip_kullanici_ref = $2 WHERE tur = 'İhbar Açılış Kontrolü' AND nesne_kimligi = $1`, [b.kimlik, o.K.gmy]); // eski kayıt: rolü olmayan kişide
    expect(await ihbarAcilisKartlariTamamla(o.db)).toBe(2);
    expect(await ihbarAcilisKartlariTamamla(o.db)).toBe(0);
    const ka = await o.kart('İhbar Açılış Kontrolü', a.kimlik); const kb = await o.kart('İhbar Açılış Kontrolü', b.kimlik);
    expect(ka).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.opm }); expect(kb).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.opm });
    // Bugün satırında ihbar no ve yat adı
    const bg = (await o.ist('GET', '/api/bugun', await o.gir('opm'))).json();
    const satir = [...bg.islem, ...bg.gorev].find((k: { nesne_kimligi: string }) => k.nesne_kimligi === a.kimlik);
    expect(satir).toMatchObject({ tur: 'İhbar Açılış Kontrolü', yat_adi: 'M/Y K33 Bir' }); expect(satir.baslik).toContain(a.talepNo);
  });
});

describe('K33: izin listesi öncesi kalan hasar kartları', () => {
  it('listede olmayan açık kart bilgi satırına iner ve not düşülür; izinli, onay ve hasar dışı karta dokunulmaz', async () => {
    const { hasarIzinListesiUygula } = await import('../src/is_motoru.js');
    await hasarIzinListesiUygula(o.db);
    const h = await o.dosyaAc(); const ts = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı' WHERE kimlik = $1`, [h.kimlik]);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Teknik servis' WHERE kimlik = $1`, [ts.kimlik]);
    const ekle = async (tur: string, no: string, kategori = 'gorev') => (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_kullanici_ref, zincir) VALUES ($1, $2, $3, 'Bekliyor', $4, $5) RETURNING kimlik`,
      [tur, kategori, `${no} · ${tur}`, kategori === 'onay' ? null : o.K.opm, kategori === 'onay' ? [(await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik] : []])).rows[0].kimlik as string;
    const eski = await ekle('Teslim Süresi Değerlendirmesi', h.dosyaNo); const izinli = await ekle('Kapanış Eksiği', h.dosyaNo);
    const onay = await ekle('Teslim Süresi Değerlendirmesi', h.dosyaNo, 'onay'); const disi = await ekle('Teslim Süresi Değerlendirmesi', ts.dosyaNo);
    expect(await hasarIzinListesiUygula(o.db)).toBe(1);
    expect(await hasarIzinListesiUygula(o.db)).toBe(0);
    const d = async (id: string) => (await o.sup.query(`SELECT bugun_disi, durum FROM is_karti WHERE kimlik = $1`, [id])).rows[0];
    expect(await d(eski)).toEqual({ bugun_disi: true, durum: 'Bekliyor' }); // silinmez, kapanmaz
    for (const id of [izinli, onay, disi]) expect((await d(id)).bugun_disi).toBe(false);
    const iz = (await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Bugün Dışına Alındı'`, [eski])).rows[0];
    expect(iz?.gerekce).toContain('İzin listesi dışı (SDL)');
    const bg = (await o.ist('GET', '/api/bugun', await o.gir('opm'))).json();
    expect([...bg.islem, ...bg.gorev].some((k: { kimlik: string }) => k.kimlik === eski)).toBe(false);
  });
});
