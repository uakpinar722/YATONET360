import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ana, ortamKur, type Ortam } from './yardimci.js';

// DNT-99: yardımcı yanıtı gönderip işleyici boş `return` ile çıkınca Fastify boş gövde gönderebiliyordu; kullanıcı hata iletisini görmüyordu.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ygov', { ds: 'Dosya Sorumlusu' }); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('hata yanıtı gövdesiyle döner (DNT-99)', () => {
  it('kod adımı olmadan doğrulama ucu iletisiyle 401 döner', async () => {
    for (const [m, u] of [['POST', '/api/kimlik/sms'], ['POST', '/api/kimlik/dogrula'], ['GET', '/api/kimlik/kurulum']] as const) {
      const r = await o.s.inject({ method: m, url: u, headers: ana.H, payload: m === 'POST' ? { kod: '123456' } : undefined });
      expect(r.statusCode, u).toBe(401); expect(r.body, u).toContain('Giriş süresi doldu');
    }
  });
});
