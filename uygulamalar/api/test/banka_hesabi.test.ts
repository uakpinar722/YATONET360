import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lgmHesapMetni } from '../src/sirket_bilgisi.js';
import { ortamKur, type Ortam } from './yardimci.js';

// HSP-1, DH-1 (CEO 10.12.2026): LGM banka hesapları ve 7/24 Destek Hattı yazımı.
const KADRO = { cg: 'CEO', ds: 'Dosya Sorumlusu', ts: 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_banka_hesabi', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('LGM banka hesapları (HSP-1)', () => {
  it('sekiz hesap (Yapı Kredi ve QNB; TL, EUR, USD, GBP) görünür; yalnız Muhasebe ve Finans Müdürlüğü düzenler (VSH-1), CEO görür; ödeme metni hesaplardan', async () => {
    expect((await o.ist('GET', '/api/lgm-banka-hesaplari', await o.gir('ds'))).statusCode).toBe(404); // YG-1159: Dosya Sorumlusu banka alanı görmez
    const l = (await o.ist('GET', '/api/lgm-banka-hesaplari', await o.gir('ts'))).json();
    expect(l.duzenler).toBe(true); expect(l.sahip).toBe('Muhasebe ve Finans Müdürlüğü'); expect(l.hesaplar).toHaveLength(8);
    expect((await o.ist('GET', '/api/lgm-banka-hesaplari', await o.gir('cg'))).json().duzenler).toBe(false); // CEO-1
    expect(new Set(l.hesaplar.map((h: { para_birimi: string }) => h.para_birimi))).toEqual(new Set(['EUR', 'USD', 'GBP', 'TL']));
    expect(l.hesaplar.every((h: { hesap_adi: string }) => h.hesap_adi.startsWith('LİMİT GLOBAL MARINE '))).toBe(true); // UNV-1
    const qnb = l.hesaplar.find((h: { banka: string; para_birimi: string }) => h.banka === 'QNB' && h.para_birimi === 'EUR');
    expect(qnb.swift).toBeNull(); // bildirilmeyen SWIFT uydurulmaz
    expect((await o.ist('POST', '/api/lgm-banka-hesabi', await o.gir('ds'), { kimlik: qnb.kimlik, swift: 'ABCDTRIS' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/lgm-banka-hesabi', await o.gir('cg'), { kimlik: qnb.kimlik, swift: 'ABCDTRIS' })).statusCode).toBe(403); // CEO-1
    const cg = await o.gir('ts');
    expect((await o.ist('POST', '/api/lgm-banka-hesabi', cg, { kimlik: qnb.kimlik, swift: 'X1' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/lgm-banka-hesabi', cg, { banka: 'Deneme', paraBirimi: 'EUR', iban: 'TR000000000000000000000000' })).statusCode).toBe(400);
    const m = await lgmHesapMetni(o.db);
    expect(m).toContain('TR29 0006 7010 0000 0102 4034 46 (SWIFT YAPITRISXXX)'); expect(m).toContain('QNB GBP: TR21 0011 1000 0000 0169 5651 51');
  });
  it('7/24 Destek Hattı "+90 552 446 0 546" yazılır', async () => {
    expect((await o.s.inject({ method: 'GET', url: '/api/destek-hatti' })).json().telefon).toBe('+90 552 446 0 546');
  });
});
