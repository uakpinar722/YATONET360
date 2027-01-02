// K42 karar 128 (RHB-1…RHB-4): toplantı zamanları, mutabakat itiraz süresi, genel kurul hatırlatması ve "Keşif Talebi Hazır" kartının Teknik Müdüre düşmesi.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KOK } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k42_rhb', { ds: 'Dosya Sorumlusu', tm: 'Teknik Müdür', tu: 'Teknik Uzman' }); }, 240_000);
afterAll(async () => { await o?.kapat(); });

describe('RHB-1 / RHB-3 toplantı zamanları', () => {
  it('katalog: TPL-02 her Pazartesi 10:00, TPL-05 Mart; planlama formu bu zamanı önerir', async () => {
    const k = Object.fromEntries((await o.sup.query(`SELECT kod, siklik FROM toplanti_katalogu WHERE kod IN ('TPL-02', 'TPL-05')`)).rows.map((r) => [r.kod, r.siklik]));
    expect(k).toEqual({ 'TPL-02': 'Haftalık (her Pazartesi 10:00)', 'TPL-05': 'Yıllık (Mart ayında)' });
    const { onerilenZaman } = await import('../../web/src/toplantiZamani.js');
    const w = readFileSync(join(KOK, 'uygulamalar', 'web', 'src', 'Toplanti.tsx'), 'utf8');
    expect(readFileSync(join(KOK, 'uygulamalar', 'web', 'src', 'toplantiZamani.ts'), 'utf8')).toContain('export function onerilenZaman'); expect(w).toContain('if (!elle.current) setZaman(onerilenZaman(e.target.value))');
    if (onerilenZaman) {
      expect(onerilenZaman('TPL-02', new Date(2027, 0, 2, 12))).toBe('2027-01-04T10:00'); // Cumartesi → Pazartesi
      expect(onerilenZaman('TPL-02', new Date(2027, 0, 4, 11))).toBe('2027-01-11T10:00'); // Pazartesi 10:00 geçtiyse bir sonraki
      expect(onerilenZaman('TPL-05', new Date(2027, 0, 2, 12))).toBe('2027-03-01T10:00'); // Mart'ın ilk Pazartesisi
      expect(onerilenZaman('TPL-05', new Date(2027, 4, 2, 12))).toBe('2028-03-06T10:00');
      expect(onerilenZaman('TPL-03')).toBe('');
    }
  });
  it('RHB-3: GENEL-KURUL uyum görevi Şubat\'ta açılır, son tarih 31 Mart; sorumlu CEO Asistanı, doğrulayan CEO', async () => {
    const { uyumIsle, GENEL_KURUL } = await import('../src/uyum.js');
    await uyumIsle(o.db, new Date('2027-02-03T09:00:00Z'));
    const g = (await o.sup.query(`SELECT son_tarih::text son, sorumlu_rol, dogrulayan_rol FROM uyum_gorevi WHERE ad = $1 AND nesne = '2027-02'`, [GENEL_KURUL])).rows;
    expect(g).toEqual([{ son: '2027-03-31', sorumlu_rol: 'CEO Asistanı', dogrulayan_rol: 'CEO' }]);
    await uyumIsle(o.db, new Date('2028-02-03T09:00:00Z')); // artık yıl
    expect((await o.sup.query(`SELECT son_tarih::text son FROM uyum_gorevi WHERE ad = $1 AND nesne = '2028-02'`, [GENEL_KURUL])).rows[0].son).toBe('2028-03-31');
  });
});

describe('RHB-2 mutabakat itiraz süresi', () => {
  it('parametre 10 ve iş günüyle hesaplanır', async () => {
    expect(Number((await o.sup.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'mutabakat_itiraz_gun'`)).rows[0].deger)).toBe(10);
    expect(readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'onay_ek.ts'), 'utf8')).toContain("itiraz_son = is_gunu_ekle((now() AT TIME ZONE 'Europe/Istanbul')::date, $2::int)");
  });
});

describe('RHB-4 Keşif Talebi Hazır kartı Teknik Müdüre düşer', () => {
  it('kart dosyanın Teknik Müdürüne açılır (Teknik Uzmana değil); aynı kişide Teknik Uzman da olsa iş Teknik Müdürün işi olarak yazılır', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$3), ($1,$4,'Teknik Müdür',$3)`, [d.kimlik, o.K.tu, o.K.ds, o.K.tm]);
    const c = await o.db.connect();
    try { const { kesifTalebiHazirla } = await import('../src/kesif_talebi.js'); await kesifTalebiHazirla(c, d.kimlik, d.dosyaNo); } finally { c.release(); }
    const k = (await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Keşif Talebi Hazır' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rows;
    expect(k).toEqual([{ sahip_kullanici_ref: o.K.tm }]);
    // İkiz görev: Teknik Müdür aynı dosyada Teknik Uzman da olsun; dosyanın yapılacaklarında sorumlu Teknik Müdür yazar.
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref, olusturma_zamani) VALUES ($1,$2,'Teknik Uzman',$3, now() - interval '1 day')`, [d.kimlik, o.K.tm, o.K.ds]).catch(async () => {
      await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$3)`, [d.kimlik, o.K.tm, o.K.ds]);
    });
    const { yapilacaklar } = await import('../src/dosya.js');
    const dd = (await o.sup.query(`SELECT kimlik, statu, asama, oncelik, dosya_niteligi, musteri_turu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    const y = (await yapilacaklar(o.db, dd)).find((x) => x.is.endsWith('Keşif Talebi Hazır'));
    expect(y?.sorumlu).toBe('Teknik Müdür');
    const g = readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'is_gonderim.ts'), 'utf8');
    expect(g.split("WHEN 'Keşif Talebi Hazır' THEN 'Teknik Müdür'").length - 1).toBe(2); // "İş gitti" ve Takipteki Dosyalarım rol etiketi
  });
});
