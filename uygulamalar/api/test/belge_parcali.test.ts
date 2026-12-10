import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { PARCA } from '../src/belge.js';
import { sohbetAyristir } from '../src/whatsapp_aktarim.js';
import { parcaliYukle, type Ag, type ParcaliBaglanti } from '../../web/src/parcali.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür', sy: 'Sistem Yöneticisi' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test124', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); }, 60_000);

const ham = async (k: string, url: string, payload?: Buffer | object) => o.s.inject({ method: 'POST', url, headers: { 'x-yatonet': '1', 'content-type': Buffer.isBuffer(payload) || !payload ? 'application/octet-stream' : 'application/json' }, cookies: { [COOKIE_ADI]: await o.gir(k) }, payload: payload as Buffer });

describe('parçalı yükleme (YG-496)', () => {
  it('parçalar sırayla alınır, yanlış ofset reddedilir, kalan yerden sürer ve tamamlanan dosya belgeye dönüşür', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const veri = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(PARCA + 1000, 7)]); const n = veri.length;
    const b = await ham('ds', '/api/belge/parcali', { dosya: 'buyuk.pdf', boyut: n }); expect(b.statusCode, b.body).toBe(200);
    const id = b.json().kimlik as string; expect(b.json().parca).toBe(PARCA);
    expect((await ham('ds', '/api/belge/parcali', { dosya: 'a.exe', boyut: 10 })).statusCode).toBe(400);
    const p1 = await ham('ds', `/api/belge/parcali/${id}/parca?ofset=0`, veri.subarray(0, PARCA)); expect(p1.json().alinan).toBe(PARCA);
    const tekrar = await ham('ds', `/api/belge/parcali/${id}/parca?ofset=0`, veri.subarray(0, PARCA)); expect(tekrar.statusCode).toBe(409); expect(tekrar.json().alinan).toBe(PARCA);
    { // DNT-35: aynı parça eşzamanlı yinelenirse yalnız biri yazılır
      const b2 = await ham('ds', '/api/belge/parcali', { dosya: 'ikiz.pdf', boyut: 2000 }); const id2 = b2.json().kimlik as string;
      const r = await Promise.all([1, 2, 3].map(() => ham('ds', `/api/belge/parcali/${id2}/parca?ofset=0`, veri.subarray(0, 1000))));
      expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409, 409]);
      expect((await o.ist('GET', `/api/belge/parcali/${id2}`, await o.gir('ds'))).json().alinan).toBe(1000);
    }
    const q = new URLSearchParams({ ad: 'Büyük Rapor', tur: 'Dosya Belgesi', bagTuru: 'Dosya', bagKimligi: d.kimlik, kaynak: 'Elden', dosya: 'buyuk.pdf', parcali: id });
    expect((await ham('ds', `/api/belge/yukle?${q}`)).statusCode).toBe(409); // tamamı alınmadan belgeye dönüşmez
    const durum = await o.ist('GET', `/api/belge/parcali/${id}`, await o.gir('ds')); expect(durum.json()).toEqual({ alinan: PARCA, toplam: n });
    expect((await o.ist('GET', `/api/belge/parcali/${id}`, await o.gir('oy'))).statusCode).toBe(404); // başkasının yüklemesi görünmez
    expect((await ham('ds', `/api/belge/parcali/${id}/parca?ofset=${PARCA}`, veri.subarray(PARCA))).json().alinan).toBe(n);
    const y = await ham('ds', `/api/belge/yukle?${q}`); expect(y.statusCode, y.body).toBe(200);
    const s = (await o.sup.query(`SELECT s.boyut, s.ozet_sha256 FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE e.bag_kimligi = $1 AND e.ad = 'Büyük Rapor'`, [d.kimlik])).rows[0];
    expect(Number(s.boyut)).toBe(n); expect(s.ozet_sha256).toBe(createHash('sha256').update(veri).digest('hex'));
    expect((await ham('ds', `/api/belge/yukle?${q}`)).statusCode).toBe(404); // tamamlanan yükleme ikinci kez kullanılamaz
  });

  it('istemci kesintide kaldığı yerden sürer, mobil veride Wi-Fi bekler, yeniden seçilen dosyada yarım yüklemeyi bulur', async () => {
    const sunucu = { alinan: 0, kes: 2 }; let ag: Ag = 'Mobil Veri'; const durumlar: string[] = []; const bellek = new Map<string, string>(); let baslatma = 0;
    const b: ParcaliBaglanti = {
      baslat: async () => { baslatma++; return { kimlik: 'y1', alinan: 0, parca: 10 }; },
      durum: async () => ({ alinan: sunucu.alinan }),
      gonder: async (_k, ofset, v) => { if (ofset !== sunucu.alinan) throw new Error('sıra'); if (sunucu.kes > 0 && ofset === 10) { sunucu.kes--; throw new Error('kesildi'); } sunucu.alinan = ofset + v.size; return sunucu.alinan; },
      ag: () => ag, bekle: async () => { ag = 'Wi-Fi'; },
      hatirla: { oku: (a) => bellek.get(a) ?? null, yaz: (a, k) => { bellek.set(a, k); }, unut: (a) => { bellek.delete(a); } },
    };
    const dosya = { ad: 'video.mp4', boyut: 25, anahtar: 'video.mp4:25:1', dilim: (a: number, s: number) => new Blob([new Uint8Array(s - a)]) };
    expect(await parcaliYukle(dosya, b, { wifiBekle: true, buyukEsik: 20, durum: (m) => durumlar.push(m) })).toBe('y1');
    expect(sunucu.alinan).toBe(25); expect(durumlar[0]).toMatch(/Wi-Fi bağlantısı bekleniyor/); expect(durumlar.some((m) => /kaldığı yerden/.test(m))).toBe(true);
    // Yarım kalan yükleme: aynı dosya yeniden seçilince yeni yükleme açılmaz, sunucudaki bayttan devam eder.
    sunucu.alinan = 10; sunucu.kes = 0; ag = 'Mobil Veri';
    await parcaliYukle(dosya, b); expect(baslatma).toBe(1); expect(sunucu.alinan).toBe(25);
    // Sürekli kesintide anlaşılır hata verir.
    sunucu.alinan = 0; sunucu.kes = 99; bellek.clear();
    await expect(parcaliYukle(dosya, b, { azamiDeneme: 2 })).rejects.toThrow(/kaldığı yerden sürdürebilirsiniz/);
  });
});

describe('WhatsApp sohbet aktarımı (YG-501)', () => {
  it('Android, iOS ve 12 saatlik dökümler yazan ve saatle ayrıştırılır; çok satırlı ileti ve sistem satırı korunur', () => {
    expect(sohbetAyristir('29.11.2026 14:05 - Mesajlar ve aramalar uçtan uca şifrelidir.\n29.11.2026 14:06 - Kaptan Ali: Motor çalışmıyor\nsu alıyoruz\n29.11.2026 14:07 - Dosya Sorumlusu: Ekip yolda')).toEqual([
      { zaman: '2026-11-29T14:05:00', yazan: null, metin: 'Mesajlar ve aramalar uçtan uca şifrelidir.' },
      { zaman: '2026-11-29T14:06:00', yazan: 'Kaptan Ali', metin: 'Motor çalışmıyor\nsu alıyoruz' },
      { zaman: '2026-11-29T14:07:00', yazan: 'Dosya Sorumlusu', metin: 'Ekip yolda' }]);
    expect(sohbetAyristir('\u200e[03.12.2026 09:15:42] Yat Sahibi: Onaylıyorum')).toEqual([{ zaman: '2026-12-03T09:15:42', yazan: 'Yat Sahibi', metin: 'Onaylıyorum' }]);
    expect(sohbetAyristir('11/29/26, 2:05 PM - Owner: Please proceed\n12/1/26, 12:10 AM - Owner: Thanks')).toEqual([
      { zaman: '2026-11-29T14:05:00', yazan: 'Owner', metin: 'Please proceed' }, { zaman: '2026-12-01T00:10:00', yazan: 'Owner', metin: 'Thanks' }]);
  });

  it('önizleme, aktarım, aynı dökümün tekrarı ve erişim', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const dokum = Buffer.from('29.11.2026 14:06 - Kaptan Ali: Motor çalışmıyor\n29.11.2026 14:07 - Dosya Sorumlusu: Ekip yolda\n', 'utf8');
    const u = (x: Record<string, string>) => `/api/dosya/${d.kimlik}/whatsapp-sohbet?${new URLSearchParams(x)}`;
    expect((await ham('ds', u({ dosya: 'sohbet.zip' }), dokum)).statusCode).toBe(400);
    const on = await ham('ds', u({ dosya: 'WhatsApp Sohbeti.txt', onizleme: '1' }), dokum); expect(on.statusCode, on.body).toBe(200);
    expect(on.json()).toMatchObject({ mesajSayisi: 2, yazanlar: ['Kaptan Ali', 'Dosya Sorumlusu'] });
    expect((await o.sup.query(`SELECT 1 FROM whatsapp_aktarimi WHERE dosya_ref = $1`, [d.kimlik])).rowCount).toBe(0); // önizleme kaydetmez
    expect((await ham('ds', u({ dosya: 'WhatsApp Sohbeti.txt' }), dokum)).statusCode).toBe(200);
    expect((await ham('ds', u({ dosya: 'WhatsApp Sohbeti.txt' }), dokum)).statusCode).toBe(409);
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/whatsapp-sohbet`, await o.gir('ds'))).json();
    expect(l[0].mesajlar.map((x: { yazan: string }) => x.yazan)).toEqual(['Kaptan Ali', 'Dosya Sorumlusu']);
    expect(new Date(l[0].mesajlar[0].zaman).toISOString()).toBe('2026-11-29T11:06:00.000Z'); // telefon saati TSİ
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/whatsapp-sohbet`, await o.gir('sy'))).statusCode).toBe(404); // dosyaya erişimi olmayan
  });
});
