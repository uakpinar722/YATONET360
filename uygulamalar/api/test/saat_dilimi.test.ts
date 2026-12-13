import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

// DNT-94: pg DATE sütununu sürecin yerel gece yarısına çevirir; süreç Europe/Istanbul'da çalışırken
// toISOString() bir önceki günü verir (erişim son gününde giriş reddi, ekstrede tarihler bir gün geri).
// Kod UTC süreç varsayar (İstanbul için +3 saat açıkça eklenir); süreç saat dilimi UTC'ye sabitlenir.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_saat', { ds: 'Dosya Sorumlusu' }); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('süreç saat dilimi (DNT-94)', () => {
  it('süreç ve veritabanı oturumu UTC çalışır', async () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(0);
    expect((await o.db.query(`SHOW TimeZone`)).rows[0].TimeZone).toBe('UTC');
    // Süreç UTC, oturum İstanbul iken JS Date parametresi DATE'e bir gün geri yazılıyordu.
    expect((await o.db.query(`SELECT $1::date::text d`, [new Date(Date.UTC(2025, 4, 31, 21))])).rows[0].d).toBe('2025-05-31');
    expect((await o.db.query(`SELECT ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date::text d`, [new Date(Date.UTC(2025, 4, 31, 21))])).rows[0].d).toBe('2025-06-01');
  });

  it('erişim bitiş günü içinde giriş yapılır', async () => {
    await o.sup.query(`UPDATE kullanici_hesabi SET erisim_bitis = (now() AT TIME ZONE 'Europe/Istanbul')::date WHERE kimlik = $1`, [o.K.ds]);
    const ep = (await o.sup.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.ds])).rows[0].e_posta;
    const r = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } });
    expect(r.statusCode, r.body).toBe(200);
  });
});
