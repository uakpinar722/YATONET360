import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { seyahatTahmini, ulasimKurali } from '../src/seyahat.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

// SEY-1 (CEO 09.12.2026): personel seyahat talebi ve rezervasyon takibi.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', idr: 'İdari İşler Sorumlusu', gmy: 'Genel Müdür Yardımcısı', tu: 'Teknik Uzman' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_seyahat', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const ileri = (gun: number) => istanbulBugun(new Date(Date.now() + gun * 86_400_000));
const ok = (r: { statusCode: number; body: string }) => { expect(r.statusCode, r.body).toBe(200); return JSON.parse(r.body || '{}'); };
const TALEP = { cikis: 'İstanbul', varis: 'Marmaris', mesafeKm: 780, ulasim: 'Uçak (Ekonomi)', konaklamaGece: 2, gerekce: 'Keşif ve teslim', ulasimTahminiEur: 120 };
const onayla = async (id: string) => { const k = await o.kart('Seyahat Talebi', id); for (let n = 0; n < k.zincir.length; n++) { const rol = (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k.zincir[n]])).rows[0].rol_adi; const kim = Object.entries(KADRO).find(([, v]) => v === rol)![0]; ok(await o.karar(k.kimlik, kim, n === k.zincir.length - 1 ? 'Onayla' : 'Onaya Gönder')); } return k; };
const yukle = async (talep: string, c: string) => ok(await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(`Bilet ${Math.random()}`)}&tur=${encodeURIComponent('Dosya Belgesi')}&bagTuru=Seyahat&bagKimligi=${talep}&kaynak=Elden&dosya=b.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: c }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) })).belge as string;

describe('seyahat kuralları', () => {
  it('500 km üzeri uçak, altı karayolu; diğer türler serbest', () => {
    expect(ulasimKurali(780, 'Karayolu (Otobüs)')).toContain('Uçak');
    expect(ulasimKurali(300, 'Uçak (Ekonomi)')).toContain('Karayolu');
    expect(ulasimKurali(300, 'Tren')).toBeNull(); expect(ulasimKurali(undefined, 'Uçak (Ekonomi)')).toBeNull();
  });
  it('tahmin: ulaşım + gece × konaklama sınırı + gün × yemek sınırı (yurt içi)', async () => {
    expect(await seyahatTahmini(o.db, { ulasimEur: 120, gece: 2, gun: 3, yurtDisi: false })).toBe(120 + 2 * 90 + 3 * 25);
  });
});

describe('seyahat akışı (SEY-1)', () => {
  it('talep → birim amiri onayı → İdari İşler rezervasyonu ve değişikliği → personele bildirim → masraf bağlama → tamamlama', async () => {
    const ds = await o.gir('ds'); const idr = await o.gir('idr');
    expect((await o.ist('POST', '/api/seyahat', ds, { ...TALEP, ulasim: 'Karayolu (Otobüs)', gidis: ileri(5), donus: ileri(7) })).json().hata).toContain('Uçak');
    expect((await o.ist('POST', '/api/seyahat', ds, { ...TALEP, gidis: ileri(-1), donus: ileri(1) })).statusCode).toBe(409);
    expect((await o.ist('POST', '/api/seyahat', ds, { ...TALEP, konaklamaGece: 5, gidis: ileri(5), donus: ileri(6) })).statusCode).toBe(400);
    const t = ok(await o.ist('POST', '/api/seyahat', ds, { ...TALEP, gidis: ileri(5), donus: ileri(7) }));
    expect(t.talepNo).toMatch(/^LGM-SY-\d{4}-\d{4}$/); expect(t.tahmini).toBe(120 + 2 * 90 + 3 * 25);
    // Onaydan önce İdari İşler rezervasyon kaydedemez; başka personel talebi göremez
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR1', baslangic: `${ileri(5)}T08:00:00Z`, tutar: 110 })).statusCode).toBe(409);
    expect((await o.ist('GET', `/api/seyahat/${t.kimlik}`, await o.gir('tu'))).statusCode).toBe(404);
    const k = await onayla(t.kimlik);
    expect(k.zincir).not.toContain((await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik); // yurt içinde GMY yok
    expect((await o.sup.query(`SELECT durum FROM seyahat_talebi WHERE kimlik = $1`, [t.kimlik])).rows[0].durum).toBe('Rezervasyonda');
    expect((await o.kart('Seyahat Rezervasyonu', t.kimlik)).durum).toBe('Bekliyor');
    // Rezervasyon: personel kaydedemez, İdari İşler belgeyle kaydeder, değişiklik gerekçe ister
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, ds, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR1', baslangic: `${ileri(5)}T08:00:00Z`, tutar: 110 })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon-tamam`, idr)).statusCode).toBe(409);
    const bilet = await yukle(t.kimlik, idr);
    const u1 = ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR1', baslangic: `${ileri(5)}T08:00:00Z`, tutar: 110, belge: bilet }));
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR2', baslangic: `${ileri(5)}T10:00:00Z`, tutar: 125, degistirilen: u1.kimlik })).statusCode).toBe(400);
    ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR2', baslangic: `${ileri(5)}T10:00:00Z`, tutar: 125, degistirilen: u1.kimlik, gerekce: 'Uçuş saati değişti' }));
    ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Konaklama', saglayici: 'Otel', rezervasyonNo: 'OT-9', baslangic: `${ileri(5)}T14:00:00Z`, bitis: `${ileri(7)}T12:00:00Z`, tutar: 170 }));
    expect(ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon-tamam`, idr)).durum).toBe('Rezerve Edildi');
    expect((await o.kart('Seyahat Rezervasyonu', t.kimlik)).durum).toBe('Tamamlandı');
    { const b = (await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.ds, `seyahat-rezerve:${t.kimlik}`])).rows[0].ozet; expect(b).toContain('PNR2'); expect(b).toContain('OT-9'); expect(b).not.toContain('PNR1'); }
    const d = ok(await o.ist('GET', `/api/seyahat/${t.kimlik}`, ds)); expect(d.rezervasyonlar.map((x: { durum: string }) => x.durum)).toEqual(['Değiştirildi', 'Geçerli', 'Geçerli']);
    // GMY ve İdari İşler tüm talepleri görür
    expect(ok(await o.ist('GET', '/api/seyahat', await o.gir('gmy'))).talepler.some((x: { kimlik: string }) => x.kimlik === t.kimlik)).toBe(true);
    // Yolculuk geçmiş gibi: masraf bağlanır, dönüşten önce tamamlanmaz
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/tamamla`, ds)).statusCode).toBe(409);
    await o.sup.query(`UPDATE seyahat_talebi SET gidis_tarihi = current_date - 3, donus_tarihi = current_date - 1 WHERE kimlik = $1`, [t.kimlik]);
    const m = ok(await o.ist('POST', '/api/masraf', ds, { tur: 'Yemek', tarih: ileri(-2), tutarTl: 1000, kur: 40, belgeOzeti: `F-${Math.random()}` }));
    const m2 = ok(await o.ist('POST', '/api/masraf', ds, { tur: 'Yemek', tarih: ileri(-10), tutarTl: 400, kur: 40, belgeOzeti: `F-${Math.random()}` }));
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/masraf`, ds, { masraf: m2.kimlik })).statusCode).toBe(409); // tarih dışı
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/masraf`, idr, { masraf: m.kimlik })).statusCode).toBe(404); // başkası bağlayamaz
    ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/masraf`, ds, { masraf: m.kimlik }));
    expect((await o.ist('POST', `/api/seyahat/${t.kimlik}/masraf`, ds, { masraf: m.kimlik })).statusCode).toBe(409);
    const s = ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/tamamla`, ds));
    expect(s).toMatchObject({ durum: 'Tamamlandı', tahmini: 375, rezervasyon: 295, masraf: m.odenecek, gerceklesen: 295 + m.odenecek });
  });

  it('yurt dışında zincirin sonunda GMY; iptalde onay geri çekilir, geçerli rezervasyon varsa İdari İşlere iptal görevi düşer', async () => {
    const ds = await o.gir('ds'); const idr = await o.gir('idr');
    const t = ok(await o.ist('POST', '/api/seyahat', ds, { ...TALEP, varis: 'Atina', yurtDisi: true, mesafeKm: 900, gidis: ileri(10), donus: ileri(12) }));
    const k = await o.kart('Seyahat Talebi', t.kimlik);
    expect(k.zincir.at(-1)).toBe((await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik);
    // Onaydayken iptal: kart geri çekilir
    const t2 = ok(await o.ist('POST', '/api/seyahat', ds, { ...TALEP, gidis: ileri(20), donus: ileri(21), konaklamaGece: 1 }));
    expect((await o.ist('POST', `/api/seyahat/${t2.kimlik}/iptal`, ds, {})).statusCode).toBe(400);
    expect(ok(await o.ist('POST', `/api/seyahat/${t2.kimlik}/iptal`, ds, { gerekce: 'Toplantı ertelendi' }))).toEqual({ durum: 'İptal', iptalEdilecekRezervasyon: 0 });
    expect((await o.kart('Seyahat Talebi', t2.kimlik)).durum).toBe('Geri Çekildi');
    // Rezervasyondan sonra iptal: İdari İşlere görev, rezervasyon iptal edilince görev kapanır
    await onayla(t.kimlik);
    const r = ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon`, idr, { tur: 'Ulaşım', saglayici: 'Havayolu', rezervasyonNo: 'PNR-A', baslangic: `${ileri(10)}T08:00:00Z`, tutar: 240 }));
    ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/rezervasyon-tamam`, idr));
    expect(ok(await o.ist('POST', `/api/seyahat/${t.kimlik}/iptal`, ds, { gerekce: 'Müşteri iptal etti' })).iptalEdilecekRezervasyon).toBe(1);
    expect((await o.kart('Seyahat Rezervasyon İptali', t.kimlik)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/seyahat-rezervasyon/${r.kimlik}/iptal`, ds, { gerekce: 'x' })).statusCode).toBe(403);
    ok(await o.ist('POST', `/api/seyahat-rezervasyon/${r.kimlik}/iptal`, idr, { gerekce: 'Havayolunda iptal edildi' }));
    expect((await o.kart('Seyahat Rezervasyon İptali', t.kimlik)).durum).toBe('Tamamlandı');
  });
});

describe('veritabanı girdi hataları (DNT-2)', () => {
  it('bozuk kimlik 500 değil 400 döner; iç hata metni kullanıcıya gitmez', async () => {
    const r = await o.ist('GET', '/api/dosya/bozuk-kimlik', await o.gir('opm'));
    expect([400, 404]).toContain(r.statusCode); expect(r.body).not.toContain('invalid input syntax');
    const opm = await o.gir('opm');
    for (const u of ['/api/destek/bozuk', '/api/garanti-sikayet/bozuk/gecmis', '/api/form-kaydi/bozuk', '/api/is-emri/bozuk/ilerlemeler', '/api/belge/bozuk/surum/x/indir']) {
      const x = await o.ist('GET', u, opm); expect(x.statusCode, `${u} ${x.body}`).toBeLessThan(500); expect(x.body).not.toContain('invalid input syntax');
    }
  });
});
