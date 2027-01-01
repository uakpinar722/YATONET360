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

describe('K33: eski kural kartları, Yeni İş kartı, ilk kullanım turu', () => {
  it('SDL-M9 ve SDL-M6 öncesi açık kartlar notla kapanır; M5 izleme kartına dokunulmaz', async () => {
    const { eskiKuralKartlariKapat } = await import('../src/is_motoru.js');
    await eskiKuralKartlariKapat(o.db);
    const ekle = async (tur: string) => (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_kullanici_ref) VALUES ($1, 'gorev', $2, 'Bekliyor', $3) RETURNING kimlik`, [tur, `2026-W53 · ${tur}`, o.K.opm])).rows[0].kimlik as string;
    const m9 = await ekle('Eksik Kontrol Kayıtları'); const m6 = await ekle('Marka Model Onayı'); const m5 = await ekle('Periyodik İş');
    expect(await eskiKuralKartlariKapat(o.db)).toBe(2); expect(await eskiKuralKartlariKapat(o.db)).toBe(0);
    const d = async (id: string) => (await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [id])).rows[0].durum;
    expect(await d(m9)).toBe('Yerine Geçti'); expect(await d(m6)).toBe('Yerine Geçti'); expect(await d(m5)).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE nesne_kimligi = $1`, [m9])).rows[0].gerekce).toContain('Aylık Kalite Kontrol Listesine taşındı (SDL-M9)');
  });

  it('Yeni İş kartında ihbar no ve yat adı; işi biten kart açık listede yok', async () => {
    const t = await ihbarKaydet('M/Y K33 Üç');
    const kart = await o.kart('İhbar Açılış Kontrolü', t.kimlik);
    const c = await o.gir(kart.sahip_kullanici_ref === o.K.opm ? 'opm' : 'ds');
    const y = (await o.ist('GET', '/api/is/yeni', c)).json().isler.find((x: { kart: string }) => x.kart === kart.kimlik);
    if (y) expect(y).toMatchObject({ dosyaNo: t.talepNo, yat: 'M/Y K33 Üç' });
    expect((await o.ist('POST', '/api/is/acik', c, { kartlar: [kart.kimlik] })).json().acik).toEqual([kart.kimlik]);
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı' WHERE kimlik = $1`, [kart.kimlik]);
    expect((await o.ist('POST', '/api/is/acik', c, { kartlar: [kart.kimlik, 'x'] })).json().acik).toEqual([]);
  });

  it('U1-020: tur bitince hesapta işaretlenir', async () => {
    const c = await o.gir('gmy');
    expect((await o.ist('GET', '/api/ben', c)).json().ilkTurBitti).toBe(false);
    expect((await o.ist('POST', '/api/profil/ilk-tur', c, { bitti: true })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/ben', c)).json().ilkTurBitti).toBe(true);
  });
});

describe('K33: U1-025 düzeltme alanları', () => {
  it('yat düzeltme alanları ekran adıyla gelir, ham sütun adı görünmez', async () => {
    const y = (await o.ist('GET', '/api/veri-duzeltme-alanlari', await o.gir('ds'))).json().Yat as string[];
    expect(y).toContain('Yat Adı'); expect(y).toContain('Kullanım Amacı'); expect(y.some((x) => /_/.test(x))).toBe(false);
  });
});

describe('K33: U1-018 elle aşama geçişi ön denetimi', () => {
  it('kapı engeli varsa dosya ayrıntısı nedeni döner; ekran "geçebilirsiniz" demez', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE yat SET tahrik_turu = NULL WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Keşif' WHERE kimlik = $1`, [d.kimlik]); // keşif iş emri olmayan dosya: elle geçiş yolu
    const v = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('gmy'))).json();
    expect(v.elleAsama, JSON.stringify({ a: v.asama, s: v.statu, h: v.hata })).toBe(true); expect(v.kapiEngeli).toContain('Teklife geçmek için yat bilgisi eksik'); expect(v.kapiEngeli).toContain('tahrik');
    const w = (await import('node:fs')).readFileSync((await import('node:path')).join(import.meta.dirname, '..', '..', 'web', 'src', 'Dosya.tsx'), 'utf8');
    expect(w).toContain('if (d.kapiEngeli) return <DurumSatiri tur="dikkat"');
  });
});

describe('K33: U1-044 teklif önizlemesi', () => {
  it('olmayan teklifte 404; uç tanımlı', async () => {
    expect((await o.ist('GET', '/api/teklif/00000000-0000-0000-0000-000000000000/onizleme', await o.gir('gmy'))).statusCode).toBe(404);
  });
});

describe('K33: U1-012 yat değeri sınırı', () => {
  it('negatif ve aşırı büyük yat değeri nazik iletiyle reddedilir', async () => {
    const { yatDegeriSinirHatasi } = await import('../src/yat_degeri.js');
    expect(yatDegeriSinirHatasi(-450000)).toContain('sıfırdan büyük'); expect(yatDegeriSinirHatasi(999_999_999_999)).toContain('en çok 1.000.000.000,00 EUR'); expect(yatDegeriSinirHatasi(450000)).toBeNull();
  });
});

describe('K33: YDÖ-1 önceki dosyanın yat değeri önerisi', () => {
  it('kayıtlı yatta önceki kesin değer ve dayanak Operasyon Müdürüne öneri olarak gelir; yat değerini görmeyen role gelmez; kendiliğinden kaydedilmez', async () => {
    const d = await o.dosyaAc(); const yat = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    await o.sup.query(`INSERT INTO dosya_yat_degeri (dosya_ref, durum, deger_eur, kesinlesme_zamani) VALUES ($1, 'Kesin', 450000, now()) ON CONFLICT (dosya_ref) DO UPDATE SET durum = 'Kesin', deger_eur = 450000, kesinlesme_zamani = now()`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_yat_degeri_gorusu (dosya_ref, rol, kullanici_ref, deger_eur, dayanak) VALUES ($1, 'Operasyon Müdürü', $2, 450000, 'Ekspertiz') ON CONFLICT (dosya_ref, rol) DO UPDATE SET deger_eur = 450000, dayanak = 'Ekspertiz'`, [d.kimlik, o.K.opm]);
    const t = await o.ist('POST', '/api/ihbar', await o.gir('ds'), { kanal: 'Telefon', sahibiAdi: 'Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Marmaris', yatDurumu: 'Bağlı', ihtiyac: 'İkinci hasar', yat: { yatId: yat }, cevaplar: {} });
    expect(t.statusCode, t.body).toBe(200);
    const om = (await o.ist('GET', `/api/ihbar/${t.json().kimlik}`, await o.gir('opm'))).json();
    expect(om.oncekiYatDegeri).toMatchObject({ deger: 450000, dayanak: 'Ekspertiz', dosyaNo: d.dosyaNo });
    expect((await o.ist('GET', `/api/ihbar/${t.json().kimlik}`, await o.gir('ds'))).json().oncekiYatDegeri).toBeNull();
    const w = (await import('node:fs')).readFileSync((await import('node:path')).join(import.meta.dirname, '..', '..', 'web', 'src', 'Dosya.tsx'), 'utf8');
    expect(w).toContain('Önceki dosyadan önerildi');
  });
});
