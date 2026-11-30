import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isGunuSayisi, orneklemSec, yonetimEkIsle } from '../src/yonetim_ek.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { cg: 'CEO', gmy: 'Genel Müdür Yardımcısı', tid: 'Ticari İşler Direktörü', idm: 'İç Denetim Müdürü', icd: 'İç Denetçi', ds: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test93', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('yönetim raporu ekleri (YG-764, 769, 770, 779, 781, 808, 1462, 1536)', () => {
  it('iş günü sayısı Pazarı saymaz', async () => {
    expect(await isGunuSayisi(o.db, new Date('2026-11-06T09:00:00Z'), new Date('2026-11-09T09:00:00Z'))).toBe(2); // Cuma→Pazartesi: Cumartesi + Pazartesi
  });
  it('yoğunlaşma payları, kademe atlama, marka/model ve yetki', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET acilis_tarihi = '2026-11-15' WHERE kimlik = $1`, [d.kimlik]); // sabit dönem (2026-11) içinde kalsın; test çalıştığı güne bağlı olmasın
    for (const [m, t] of [['A Sigorta', 700], ['B Sigorta', 200], ['C', 50], ['D', 50]] as const)
      await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_tarihi, hazirlayan_ref) VALUES ($1,$2,$3,$4,0,$4,'Faturalandı','2026-10-15',$5)`, [`PF-${m}`, d.kimlik, m, t, o.K.ds]).catch(async (e) => { throw e; });
    const r = (await o.ist('GET', '/api/yonetim-ekleri?donem=2026-11', await o.gir('tid'))).json();
    expect(r.yogunlasma).toMatchObject({ ilk1: 70, ilk3: 95 });
    expect(r.yogunlasma.uyari).toHaveLength(2);
    expect(r.markaModel.onayli.length + r.markaModel.onayBekleyen.length).toBeGreaterThan(0);
    expect((await o.ist('GET', '/api/yonetim-ekleri', await o.gir('ds'))).statusCode).toBe(404);
  });
  it('kapanan dosyaların %10 örneklemi bir kez seçilir ve İç Denetim Müdürüne görev olur', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'İş tamamlandı', kapanis_zamani = '2026-09-10' WHERE kimlik = $1`, [d.kimlik]);
    expect(await orneklemSec(o.db, '2026-09')).toBe(1);
    expect(await orneklemSec(o.db, '2026-09')).toBe(0);
    expect((await o.ist('GET', '/api/ic-denetim/orneklem', await o.gir('idm'))).json().some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(true);
    expect((await o.kart('İç Denetim Örneklemi', '2026-09')).durum).toBe('Bekliyor');
    // T-YG1672: Denetçiye Ata yalnız İç Denetim Müdürü; denetçi İç Denetçi olmalı; tüm dosyalar atanınca örneklem görevi kapanır
    const idm = await o.gir('idm'); const g = { donem: '2026-09', dosya: d.kimlik, denetci: o.K.icd };
    expect((await o.ist('GET', '/api/ic-denetim/denetciler', idm)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(o.K.icd);
    expect((await o.ist('POST', '/api/ic-denetim/orneklem/ata', await o.gir('ds'), g)).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/ic-denetim/orneklem/ata', idm, { ...g, denetci: o.K.ds })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/ic-denetim/orneklem/ata', idm, g)).statusCode).toBe(200);
    expect((await o.kart('Örneklem Denetimi', d.kimlik)).sahip_kullanici_ref).toBe(o.K.icd);
    expect((await o.kart('İç Denetim Örneklemi', '2026-09')).durum).toBe('Tamamlandı');
    expect(await yonetimEkIsle(o.db, new Date('2026-11-02T08:00:00Z'))).toBeGreaterThanOrEqual(1);
  });
});
