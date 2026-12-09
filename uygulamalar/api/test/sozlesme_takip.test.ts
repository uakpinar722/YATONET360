import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sahipOnerisi, sozlesmeYenilemeIsle } from '../src/sozlesme_takip.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';
import { COOKIE_ADI } from '../src/ayarlar.js';

const KADRO = { hud: 'Hukuk ve Uyum Direktörü', mp: 'Müşteri ve Paydaş İlişkileri Müdürü', ds: 'Dosya Sorumlusu', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
const ok200 = (x: { statusCode: number; body: string }) => expect(x.statusCode, x.body).toBe(200);
beforeAll(async () => { o = await ortamKur('yatonet360_test117', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('sözleşme takip (YG-614)', () => {
  it('sahip türden önerilir; zorunlu alanlar; imzalı nüsha ve imza türü olmadan yürürlüğe girmez; otomatik yenileme ve sona erme', async () => {
    expect(await sahipOnerisi(o.db, 'Sigorta Şirketi')).toBe('Müşteri ve Paydaş İlişkileri Müdürü');
    const mp = await o.gir('mp');
    const G = { tur: 'Sigorta Şirketi', tarafAdi: 'Deneme Sigorta A.Ş.', yururluk: '2025-01-01', bitis: '2025-12-31', otomatikYenileme: true, yenilemeAy: 12, fesihGun: 60, kanal: 'kep@deneme.local', yetkililer: 'Hasar Müdürü (onay)' };
    expect((await o.ist('POST', '/api/sozlesme-takip', await o.gir('ds'), G)).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/sozlesme-takip', mp, { ...G, fesihGun: undefined })).json().hata).toMatch(/fesih bildirim/);
    expect((await o.ist('POST', '/api/sozlesme-takip', mp, { ...G, kanal: '' })).statusCode).toBe(400);
    const r = (await o.ist('POST', '/api/sozlesme-takip', mp, G)).json(); expect(r.sahipRol).toBe('Müşteri ve Paydaş İlişkileri Müdürü');
    expect((await o.sup.query(`SELECT fesih_bildirim_son::text f, durum FROM sozlesme_kaydi WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ f: '2025-11-01', durum: 'Taslak' });
    expect((await o.sup.query(`SELECT sozlesme_no FROM sozlesme_kaydi WHERE kimlik = $1`, [r.kimlik])).rows[0].sozlesme_no).toMatch(/^LGM-SZ-\d{4}-\d{4}$/); // YG-009
    { // T-YG733: [●] alanları ve SLA tablosu parametre olarak tutulur; yetkisiz kişi ve eksik tablo reddedilir
      const P = { alanlar: [{ ad: 'Yanıt Süresi', deger: '2 saat' }], tablolar: [{ ad: 'SLA', sutunlar: ['Öncelik', 'Süre'], satirlar: [['Kritik', '30 dk'], ['Yüksek', '2 saat']] }] };
      expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/parametre`, await o.gir('ds'), P)).statusCode).toBe(404);
      expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/parametre`, mp, { ...P, tablolar: [{ ad: 'SLA', sutunlar: [], satirlar: [] }] })).statusCode).toBe(400);
      expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/parametre`, mp, P)).statusCode).toBe(200);
      expect((await o.ist('GET', '/api/sozlesme-takip', mp)).json().kayitlar.find((x: { kimlik: string }) => x.kimlik === r.kimlik).parametreler).toEqual(P);
    }
    // BLG-1: imzalı nüsha ve ekler (PDF, Word) ekrandaki yükleme yolundan sözleşme kaydına bağlanır; sözleşmeyi görmeyen rol yükleyemez.
    const yukle = async (c: string, ad: string, uzanti: string) => o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=${encodeURIComponent('Sözleşme')}&bagTuru=${encodeURIComponent('Sözleşme')}&bagKimligi=${r.kimlik}&kaynak=Elden&belgeTarihi=2026-01-01&dosya=s.${uzanti}`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: c }, payload: uzanti === 'pdf' ? Buffer.from(`%PDF-1.4 ${Math.random()}`) : uzanti === 'doc' ? Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from(String(Math.random()))]) : uzanti === 'sahte.doc' ? Buffer.from(`%PDF-1.4 ${Math.random()}`) : Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(String(Math.random()))]) });
    expect((await yukle(await o.gir('ds'), 'İmzalı', 'pdf')).statusCode).toBe(403);
    const ny = await yukle(mp, 'İmzalı Nüsha', 'pdf'); expect(ny.statusCode, ny.body).toBe(200); const nusha = ny.json().belge as string;
    const ey = await yukle(mp, 'Ek Protokol', 'docx'); expect(ey.statusCode, ey.body).toBe(200);
    { const ed = await yukle(mp, 'Eski Word Ek', 'doc'); expect(ed.statusCode, ed.body).toBe(200); } // CEO 09.12.2026: eski Word (.doc) kabul edilir
    expect((await yukle(mp, 'Sahte', 'sahte.doc')).json().hata).toContain('uyuşmamaktadır'); // içerik uzantıyla uyuşmalı
    expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/ek`, mp, { belge: '00000000-0000-0000-0000-000000000000' })).statusCode).toBe(400);
    ok200(await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/ek`, mp, { belge: ey.json().belge })); ok200(await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/ek`, mp, { belge: ey.json().belge }));
    expect((await o.ist('GET', '/api/sozlesme-takip', mp)).json().kayitlar.find((x: { kimlik: string }) => x.kimlik === r.kimlik).ek_sayisi).toBe(1);
    { // CEO 09.12.2026: GMY tüm sözleşmeleri görür, belge yükler ve karar verir; her kararın bilgisi CEO'ya gider
      const g = await o.gir('gmy');
      { const v = (await o.ist('GET', '/api/sozlesme-takip', g)).json(); expect(v.kayitAcar).toBe(true); expect(v.kayitlar.find((x: { kimlik: string }) => x.kimlik === r.kimlik).duzenler).toBe(true); }
      expect(((await o.ist('GET', `/api/belge?bagTuru=${encodeURIComponent('Sözleşme')}&bagKimligi=${r.kimlik}`, g)).json() as { kimlik: string }[]).map((x) => x.kimlik)).toContain(nusha);
      const gy = await yukle(g, 'GMY Eki', 'pdf'); expect(gy.statusCode, gy.body).toBe(200);
      ok200(await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/ek`, g, { belge: gy.json().belge }));
      const ceo = (await o.sup.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif'`)).rows.map((x) => x.kullanici_ref);
      expect(ceo.length).toBeGreaterThan(0);
      const say = async (kim: string[], baslik: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = ANY($1) AND baslik = $2 AND olay_anahtari LIKE $3`, [kim, baslik, `sozlesme-karar:${r.kimlik}:%`])).rows[0].n as number;
      expect(await say(ceo, 'Sözleşme Kararı: Ek Eklendi')).toBe(ceo.length * 2); // sahip rolün ve GMY'nin ek kararı CEO'ya gider
      expect(await say([o.K.gmy!], 'Sözleşme Kararı: Ek Eklendi')).toBe(1); // GMY sahip rolün kararını alır, kendi kararını almaz
      expect(await say([o.K.mp!], 'Sözleşme Kararı: Ek Eklendi')).toBe(0); // bildirimi yalnız GMY ve CEO alır
    }
    expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/yururluk`, mp, { belge: nusha })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/yururluk`, mp, { belge: nusha, imzaTuru: 'Güvenli Elektronik İmza' })).json().durum).toBe('Yürürlükte');
    { const kime = (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE baslik = 'Sözleşme Kararı: Yürürlüğe Alındı' AND olay_anahtari LIKE $1 AND kullanici_ref IN (SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi IN ('CEO', 'Genel Müdür Yardımcısı') AND a.atama_durumu = 'Aktif')`, [`sozlesme-karar:${r.kimlik}:%`])).rows[0].n; expect(kime).toBeGreaterThanOrEqual(2); } // sahip rolün yürürlük kararı hem GMY'ye hem CEO'ya
    expect(await sozlesmeYenilemeIsle(o.db, new Date('2026-01-05T09:00:00Z'))).toBeGreaterThan(0);
    expect((await o.sup.query(`SELECT bitis::text b, kendiliginden_yenilendi k, durum FROM sozlesme_kaydi WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ b: '2026-12-31', k: true, durum: 'Yürürlükte' });
    expect((await o.ist('POST', `/api/sozlesme-takip/${r.kimlik}/karar`, mp, { karar: 'Fesih', gerekce: 'Yeniden yapılandırma' })).statusCode).toBe(200);
    await sozlesmeYenilemeIsle(o.db, new Date('2027-01-05T09:00:00Z'));
    expect((await o.sup.query(`SELECT durum FROM sozlesme_kaydi WHERE kimlik = $1`, [r.kimlik])).rows[0].durum).toBe('Sona Erdi');
    expect((await o.ist('GET', '/api/sozlesme-takip', await o.gir('hud'))).json().kayitlar.length).toBeGreaterThan(0);
  });
});
