import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolId } from '../src/ihbar.js';
import { kartAc, kartDevret } from '../src/is_motoru.js';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * DNT-24 (CEO 24.12.2026): Bugün sayfasındaki "Mükerrerlik ve Açılış Kontrolü" kartının sahibi ihbar.kaydet iznine sahip değilse
 * İhbara Git ekranı 403 veriyordu. Talebe ait bekleyen kartın sahibi ihbarı görür; İhbar Açılış Kontrolü kartının sahibi açılış kontrolünü yapar.
 * Kart sahibi olmayan ve izni bulunmayan kullanıcı için 403 aynen kalır.
 */
const KADRO = { ds: 'Dosya Sorumlusu', om: 'Operasyon Müdürü', yk: 'CEO', ku: 'Kalite Uzmanı' };
let o: Ortam;
let n = 0;

/** Dosya Sorumlusu ihbarı kaydeder; İhbar Açılış Kontrolü kartı kaydedene düşer. */
const ihbarKaydet = async () => {
  const r = await o.ist('POST', '/api/ihbar', await o.gir('ds'), {
    kanal: 'Telefon', sahibiAdi: 'Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Marmaris', yatDurumu: 'Bağlı', ihtiyac: 'Hasar',
    yat: { adi: `DNT24 Yat ${++n}`, markaDiger: 'M', modelDiger: 'N', boy: 14, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' },
    yatSahibi: { ad: 'Sahip', telefon: '+905550002222', eposta: `dnt24-sahip${n}@deneme.yatonet.local` }, cevaplar: {},
  });
  expect(r.statusCode, r.body).toBe(200);
  return r.json().kimlik as string;
};

beforeAll(async () => { o = await ortamKur('yatonet360_test_dnt24', KADRO); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('DNT-24 kart sahibi ihbar yetki duvarına çarpmaz', () => {
  it('ön koşul: CEO ve Kalite Uzmanında ihbar.kaydet izni yoktur', async () => {
    const { kullaniciIzinleri } = await import('../src/yetki.js');
    expect(await kullaniciIzinleri(o.db, o.K.yk!)).not.toContain('ihbar.kaydet');
    expect(await kullaniciIzinleri(o.db, o.K.ku!)).not.toContain('ihbar.kaydet');
  });

  it('kart sahibi izinsiz kullanıcı ihbarı görür ve açılış kontrolünü yapar; kart sahibi olmayan izinsiz kullanıcı 403 alır', async () => {
    const t = await ihbarKaydet();
    const k = await o.kart('İhbar Açılış Kontrolü', t);
    expect(k.sahip_kullanici_ref).toBe(o.K.ds!);
    await kartDevret(o.db, { kart: k.kimlik, yeniSahip: o.K.yk!, sureYeniden: false }); // kart CEO'da kalmış (ör. süresi biten geçici vekâlet)
    const ceo = await o.gir('yk'); const ku = await o.gir('ku');

    const g = await o.ist('GET', `/api/ihbar/${t}`, ceo);
    expect(g.statusCode, g.body).toBe(200);
    expect(g.json().kimlik).toBe(t);
    expect((await o.ist('GET', `/api/belge?bagTuru=Talep&bagKimligi=${t}`, ceo)).statusCode).toBe(200); // ihbar fotoğrafları

    // Kart sahibi olmayan izinsiz kullanıcı: ekran ve işlemler 403, fotoğraflar görünmez.
    expect((await o.ist('GET', `/api/ihbar/${t}`, ku)).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/ihbar/${t}/mukerrerlik`, ku, { sonuc: 'Mükerrer değil' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/ihbar/${t}/acilis`, ku, { karar: 'Kabul', ozet: 'Açılış', musteriTuru: 'Bireysel Müşteri' })).statusCode).toBe(403);
    expect((await o.ist('GET', `/api/belge?bagTuru=Talep&bagKimligi=${t}`, ku)).statusCode).not.toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE aktor_ref = $1 AND eylem = 'Yetkisiz Erişim Denemesi' AND nesne_turu = 'ihbar.kaydet'`, [o.K.ku!])).rows[0].n).toBeGreaterThan(0);

    // Kart sahibi açılış kontrolünü yapar: ilk yanıt, mükerrerlik, açılış kararı.
    const iy = await o.ist('POST', `/api/ihbar/${t}/ilk-yanit`, ceo, {});
    expect(iy.statusCode, iy.body).toBe(200);
    const m = await o.ist('POST', `/api/ihbar/${t}/mukerrerlik`, ceo, { sonuc: 'Mükerrer değil' });
    expect(m.statusCode, m.body).toBe(200);
    const a = await o.ist('POST', `/api/ihbar/${t}/acilis`, ceo, { karar: 'Kabul', ozet: 'Açılış', musteriTuru: 'Bireysel Müşteri' });
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().kimlik).toBeTruthy();

    // Kart kapandıktan sonra sahiplik biter; izinsiz kullanıcı için 403 geri gelir.
    expect((await o.kart('İhbar Açılış Kontrolü', t)).durum).not.toBe('Bekliyor');
    expect((await o.ist('GET', `/api/ihbar/${t}`, ceo)).statusCode).toBe(403);
  });

  it('kişisiz kartta sahip rolün etkin sahibi görür; açılış dışı kartın sahibi açılış işlemi yapamaz', async () => {
    const t = await ihbarKaydet();
    const ku = await o.gir('ku');
    // Açılış dışı kart (Ana Veri Güncelleme) Kalite Uzmanı rolüne: ekranı görür, açılış işlemi 403.
    await kartAc(o.db, { tur: 'Ana Veri Güncelleme', kategori: 'gorev', baslik: 'DNT-24 Deneme', sahipRol: await rolId(o.db, 'Kalite Uzmanı'), nesneTuru: 'Talep', nesneKimligi: t });
    expect((await o.ist('GET', `/api/ihbar/${t}`, ku)).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/ihbar/${t}/mukerrerlik`, ku, { sonuc: 'Mükerrer değil' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/ihbar/${t}/yetki`, ku, { durum: 'Doğrulandı', dayanak: 'Deneme' })).statusCode).toBe(403);
    // İhbar Açılış Kontrolü kartı kişisiz olarak Kalite Uzmanı rolüne düşerse rolün etkin sahibi açılış kontrolünü yapar.
    const k = await o.kart('İhbar Açılış Kontrolü', t);
    await o.sup.query(`UPDATE is_karti SET sahip_kullanici_ref = NULL, sahip_rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı') WHERE kimlik = $1`, [k.kimlik]);
    const m = await o.ist('POST', `/api/ihbar/${t}/mukerrerlik`, ku, { sonuc: 'Mükerrer değil' });
    expect(m.statusCode, m.body).toBe(200);
    // Rolü taşımayan izinsiz kullanıcı yine 403 alır.
    expect((await o.ist('GET', `/api/ihbar/${t}`, await o.gir('yk'))).statusCode).toBe(403);
  });
});

describe('BGN-1 ihbar kartı İlk Yanıt süresiyle', () => {
  it('Normal öncelikli yeni ihbarın kartı bildirim + 4 saat son zamanlıdır (İlk Yanıt süre kaydıyla aynı); ilk yanıtta süre durur, kart kırmızı kalmaz', async () => {
    const t = await ihbarKaydet();
    const r = (await o.sup.query(`SELECT t.oncelik, t.bildirim_alinma_zamani b, s.bitis, s.kaydirma_notu, k.son_zaman FROM talep t JOIN dosya_sure s ON s.talep_ref = t.kimlik AND s.tur = 'İlk Yanıt' JOIN is_karti k ON k.nesne_kimligi = t.kimlik::text AND k.tur = 'İhbar Açılış Kontrolü' WHERE t.kimlik = $1`, [t])).rows[0];
    expect(r.son_zaman).not.toBeNull();
    expect(new Date(r.son_zaman).getTime()).toBe(new Date(r.bitis).getTime());
    const fark = (new Date(r.son_zaman).getTime() - new Date(r.b).getTime()) / 3_600_000;
    const saat = { Kritik: 0.5, Yüksek: 2, Normal: 4, Planlı: 8 }[r.oncelik as string]!;
    if (r.kaydirma_notu) expect(fark).toBeGreaterThanOrEqual(saat - 0.02); else expect(Math.abs(fark - saat)).toBeLessThan(0.02);
    expect((await o.ist('POST', `/api/ihbar/${t}/ilk-yanit`, await o.gir('ds'), {})).statusCode).toBe(200);
    expect((await o.kart('İhbar Açılış Kontrolü', t)).son_zaman).toBeNull(); // başka açık süre yok: süresiz
  });
});
