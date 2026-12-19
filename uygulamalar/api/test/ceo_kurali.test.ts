import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO-1, IDT-1, ZMT-1, YDG-1 (CEO 14.12.2026): CEO kişisel/operasyonel giriş formu doldurmaz; CEO adına kaydı CEO Asistanı girer.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ceok', { ust: 'CEO', asi: 'CEO Asistanı', ds: 'Dosya Sorumlusu', tid: 'Ticari İşler Direktörü', mfm: 'Muhasebe ve Finans Uzmanı' }); }, 120_000);
afterAll(async () => { await o.kapat(); });
const G = { ulke: 'Yunanistan', baslangic: '2027-03-01', bitis: '2027-03-03' };

describe('CEO giriş formu doldurmaz (CEO-1)', () => {
  it('CEO kişisel ve operasyonel kayıt açamaz; ekran bayrakları buna göre gelir', async () => {
    const c = await o.gir('ust');
    for (const [u, p] of [['/api/zimmet', { ekipman: 'Dizüstü', tarih: '2026-12-01' }], ['/api/idari-talep', { konu: 'Kırtasiye', gerekce: 'Ofis' }], ['/api/izin', { tur: 'Mazeret', baslangic: '2027-02-01', bitis: '2027-02-01' }],
      ['/api/masraf', { tur: 'Yemek', tarih: '2026-12-01', tutarTl: 100, kur: 40, belgeOzeti: 'F1' }], ['/api/yurtdisi-gorev', G], ['/api/puantaj', { tarih: '2026-12-01', gunTuru: 'Çalışma' }]] as const) {
      const r = await o.ist('POST', u, c, p); expect(r.statusCode, u).toBe(403); expect(r.body, u + ' ' + JSON.stringify(r.headers)).toContain('CEO Asistanı');
    }
    expect((await o.ist('GET', '/api/idari-talep', c)).json().acabilir).toBe(false);
    expect((await o.ist('GET', '/api/personel-ek', c)).json().beyanEder).toBe(false);
    const d = await o.gir('ds');
    const it = (await o.ist('GET', '/api/idari-talep', d)).json(); expect(it.acabilir).toBe(true); expect(it.limitler).toEqual({ tid: 5000, gmy: 10000 });
    expect((await o.ist('GET', '/api/personel-ek', d)).json().beyanEder).toBe(true);
  });

  it('CEO Asistanı CEO adına yurt dışı görevlendirmeyi onaysız kaydeder; başkası CEO adına giremez (YDG-1)', async () => {
    const r = await o.ist('POST', '/api/yurtdisi-gorev', await o.gir('asi'), { ...G, adina: 'CEO' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().onaysiz).toBe(true);
    const k = (await o.sup.query(`SELECT personel_ref, durum FROM yurtdisi_gorev WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(k.durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif'`, [k.personel_ref])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE nesne_kimligi = $1`, [r.json().kimlik])).rowCount).toBe(0);
    expect((await o.sup.query(`SELECT aktor_ref FROM denetim_izi WHERE eylem = 'CEO Adına Yurt Dışı Görevlendirme' AND nesne_kimligi = $1`, [r.json().kimlik])).rows[0]?.aktor_ref).toBe(o.K.asi);
    expect((await o.ist('POST', '/api/yurtdisi-gorev', await o.gir('ds'), { ...G, adina: 'CEO' })).statusCode).toBe(403);
  });

  it('CEO Asistanı CEO adına izin, masraf, özel araç ve seyahat girer; kayıt CEO\'nun, hazırlayan asistan, onay CEO\'da; başkası giremez', async () => {
    const asi = await o.gir('asi'); const ds = await o.gir('ds');
    const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
    const ileri = (g: number) => new Date(Date.now() + g * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
    // İzin günü hafta sonuna düşerse 'çalışma günü yok' hatası alınır; ilk hafta içi güne kaydırılır (test tarihe bağlı kırılıyordu).
    const isGunu = (g: number) => { let n = g; while ([0, 6].includes(new Date(`${ileri(n)}T12:00:00Z`).getUTCDay())) n++; return ileri(n); };
    const ceoRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'CEO'`)).rows[0].kimlik as string;
    const istekler: [string, string, object][] = [
      ['/api/izin', 'izin_talebi', { tur: 'Mazeret', baslangic: isGunu(30), bitis: isGunu(30) }],
      ['/api/masraf', 'personel_masraf_fisi', { tur: 'Yemek', tarih: bugun, tutarTl: 400, kur: 40, belgeOzeti: 'CEO-F1' }],
      ['/api/ozel-arac-onayi', 'ozel_arac_onayi', { tarih: ileri(10), guzergah: 'Bodrum–Göcek', gerekce: 'Saha ziyareti' }],
      ['/api/seyahat', 'seyahat_talebi', { cikis: 'İstanbul', varis: 'Bodrum', gidis: ileri(20), donus: ileri(21), ulasim: 'Uçak (Ekonomi)', mesafeKm: 700, gerekce: 'Müşteri ziyareti' }],
    ];
    for (const [u, tablo, p] of istekler) {
      const r = await o.ist('POST', u, asi, { ...p, adina: 'CEO' }); expect(r.statusCode, u + ' ' + r.body).toBe(200);
      const kimlik = r.json().kimlik as string;
      const sahip = (await o.sup.query(`SELECT personel_ref FROM ${tablo} WHERE kimlik = $1`, [kimlik])).rows[0].personel_ref as string;
      expect((await o.sup.query(`SELECT 1 FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2 AND atama_durumu = 'Aktif'`, [sahip, ceoRol])).rowCount, u).toBe(1);
      const k = (await o.sup.query(`SELECT hazirlayan_ref, zincir FROM is_karti WHERE nesne_kimligi = $1`, [kimlik])).rows[0];
      expect(k.hazirlayan_ref, u).toBe(o.K.asi); expect(k.zincir.at(-1), u + ' son onay makamı').toBe(ceoRol); // R01: masrafta önce Muhasebe ve Finans Uzmanı belge kontrolü (YG-1621), karar CEO'da
      expect((await o.ist('POST', u, ds, { ...p, adina: 'CEO' })).statusCode, u).toBe(403);
    }
    // Fiş görselini hazırlayan asistan bağlar; ilgisiz personel bağlayamaz.
    const fis = (await o.sup.query(`SELECT kimlik FROM personel_masraf_fisi WHERE belge_ozeti = 'CEO-F1'`)).rows[0].kimlik as string;
    const yukle = async (k: string) => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=Fis&tur=Foto&bagTuru=Masraf&bagKimligi=${fis}&kaynak=Sistem&dosya=k.pdf`, headers: { 'x-yatonet': '1', 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: await o.gir(k) }, payload: Buffer.from(`%PDF-1.4\n${Math.random()}\n%%EOF`) }); return r.json().belge as string | undefined; };
    const be = await yukle('asi'); expect(be).toBeTruthy();
    expect((await o.ist('POST', `/api/masraf/${fis}/belge`, ds, { belge: be })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/masraf/${fis}/belge`, asi, { belge: be })).statusCode).toBe(200);
    // Taslak fişi yalnız sahibi onaya gönderir; CEO adına fiş taslak saklanmaz.
    expect((await o.ist('POST', '/api/masraf', asi, { tur: 'Yemek', tarih: bugun, tutarTl: 400, kur: 40, belgeOzeti: 'CEO-F2', taslak: true, adina: 'CEO' })).statusCode).toBe(400);
  });

  it('düğme altındaki onay makamı asıl rolden gelir (YDG-1)', async () => {
    const m = (await o.ist('GET', '/api/yurtdisi-gorev/makam', await o.gir('ds'))).json().makam;
    expect(typeof m).toBe('string'); expect(m).not.toBe('Birim Amiriniz');
  });

  it('Ön Muhasebe kaydını yalnız Muhasebe ve Finans Uzmanı girer; CEO ve TİD izler (ONM-1)', async () => {
    const G2 = { tarih: '2026-12-01', kalem: 'Kırtasiye', tutar: 50 };
    for (const k of ['ust', 'tid']) {
      const c = await o.gir(k);
      expect((await o.ist('GET', '/api/on-muhasebe/hesaplar', c)).statusCode, k).toBe(200);
      expect((await o.ist('GET', '/api/on-muhasebe/yetki', c)).json().giris, k).toBe(false);
      const r = await o.ist('POST', '/api/on-muhasebe/genel-gider', c, G2); expect(r.statusCode, k).toBe(403); expect(r.body).toContain('Muhasebe ve Finans Uzmanı yapar');
    }
    const m = await o.gir('mfm');
    expect((await o.ist('GET', '/api/on-muhasebe/yetki', m)).json().giris).toBe(true);
    expect((await o.ist('POST', '/api/on-muhasebe/genel-gider', m, G2)).statusCode).toBe(200);
  });
});
