// TST-1 yük testi: yalnız YUK_TESTI=1 ile çalışır (CI'da ve olağan test turunda atlanır).
// Dosyalar açıldıktan sonra en sık kullanılan okuma uçlarına eş zamanlı istek gönderilir; hata oranı ve gecikme yüzdelikleri raporlanır.
// Ölçüm sunucu içi (inject) yapılır: ağ gecikmesi dahil değildir, uygulama ve veritabanı süresini ölçer.
// Kullanım: YUK_TESTI=1 YUK_DOSYA=40 YUK_ISTEK=800 YUK_ES=25 npx vitest run test/yuk.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const ACIK = process.env.YUK_TESTI === '1';
const DOSYA = Number(process.env.YUK_DOSYA ?? 40); const ISTEK = Number(process.env.YUK_ISTEK ?? 800); const ES = Number(process.env.YUK_ES ?? 25);
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür' };
let o: Ortam; const dosyalar: string[] = [];

const yuzdelik = (l: number[], p: number) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!; };

describe.skipIf(!ACIK)('yük testi (TST-1)', () => {
  beforeAll(async () => {
    o = await ortamKur('yatonet360_test_yuk', KADRO);
    for (let n = 0; n < DOSYA; n++) { const d = await o.dosyaAc(); dosyalar.push(d.kimlik); }
  }, 600_000);
  afterAll(async () => { await o?.kapat(); });

  it(`${ISTEK} istek, ${ES} eş zamanlı: hata yok, p95 sınır içinde`, async () => {
    const oturum = { ds: await o.gir('ds'), opm: await o.gir('opm'), tu: await o.gir('tu') };
    const uclar = [
      (_i: number) => ['/api/bugun', oturum.ds] as const,
      (_i: number) => ['/api/dosya', oturum.opm] as const,
      (i: number) => [`/api/dosya/${dosyalar[i % dosyalar.length]}`, oturum.opm] as const,
      (_i: number) => [`/api/ara?q=${encodeURIComponent('Yat')}`, oturum.opm] as const,
      (_i: number) => ['/api/bildirimler', oturum.tu] as const,
    ];
    const sure: Record<string, number[]> = {}; let hata = 0; let sira = 0;
    const isci = async () => {
      for (;;) {
        const i = sira++; if (i >= ISTEK) return;
        const [url, c] = uclar[i % uclar.length]!(i); const ad = url.replace(/[0-9a-f-]{36}/, ':id').replace(/\?.*$/, '');
        const t0 = performance.now(); const r = await o.ist('GET', url, c); const ms = performance.now() - t0;
        (sure[ad] ??= []).push(ms); if (r.statusCode >= 400) hata++;
      }
    };
    const t0 = performance.now(); await Promise.all(Array.from({ length: ES }, isci)); const toplam = (performance.now() - t0) / 1000;
    const hepsi = Object.values(sure).flat();
    const satir = (ad: string, l: number[]) => `${ad.padEnd(22)} n=${String(l.length).padStart(4)}  p50=${yuzdelik(l, 50).toFixed(0).padStart(5)} ms  p95=${yuzdelik(l, 95).toFixed(0).padStart(5)} ms  en çok=${Math.max(...l).toFixed(0).padStart(5)} ms`;
    console.log([`Yük testi: ${DOSYA} dosya, ${ISTEK} istek, ${ES} eş zamanlı, ${toplam.toFixed(1)} sn, ${(ISTEK / toplam).toFixed(1)} istek/sn, hata ${hata}`, ...Object.entries(sure).map(([a, l]) => satir(a, l)), satir('TOPLAM', hepsi)].join('\n'));
    expect(hata).toBe(0);
    expect(yuzdelik(hepsi, 95)).toBeLessThan(Number(process.env.YUK_P95_MS ?? 2000));
  }, 600_000);
});
