// EKS-10 (CEO 19.12.2026): herkes için tek "İdari Talebim" girişi; kişinin bütün idari talepleri tek "Taleplerim" tablosunda (GET /idari-talebim).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tod: 'Teknik ve Operasyon Direktörü', idr: 'İdari İşler Uzmanı', ust: 'CEO', asi: 'CEO Asistanı', mfm: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_eks10', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const ileri = (g: number) => new Date(Date.now() + g * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
const isGunu = (g: number) => { let n = g; while ([0, 6].includes(new Date(`${ileri(n)}T12:00:00Z`).getUTCDay())) n++; return ileri(n); };
type Satir = { tur: string; no: string | null; ozet: string; tutar_eur: string | null; durum: string; bekledigi: string | null };
const liste = async (k: string, q = '') => { const r = await o.ist('GET', `/api/idari-talebim${q}`, await o.gir(k)); expect(r.statusCode, r.body).toBe(200); return { satirlar: r.json().talepler as Satir[], govde: r.body as string }; };
const rolAdi = async (kart: { zincir: string[]; kademe: number }) => (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [kart.zincir[kart.kademe]])).rows[0].rol_adi as string;

describe('EKS-10 İdari Talebim: tek Taleplerim tablosu', () => {
  it('izin, masraf (taslak), özel araç, seyahat ve malzeme veya hizmet talepleri tek listede; durum ve beklediği rol; kişi adı dönmez', async () => {
    const ds = await o.gir('ds');
    const iz = await o.ist('POST', '/api/izin', ds, { tur: 'Mazeret', baslangic: isGunu(30), bitis: isGunu(30) }); expect(iz.statusCode, iz.body).toBe(200);
    const ms = await o.ist('POST', '/api/masraf', ds, { tur: 'Yemek', tarih: ileri(0), tutarTl: 400, kur: 40, belgeOzeti: 'EKS10-F1', taslak: true }); expect(ms.statusCode, ms.body).toBe(200);
    const oa = await o.ist('POST', '/api/ozel-arac-onayi', ds, { tarih: ileri(10), guzergah: 'Bodrum → Göcek', gerekce: 'Saha ziyareti' }); expect(oa.statusCode, oa.body).toBe(200);
    const sy = await o.ist('POST', '/api/seyahat', ds, { cikis: 'İstanbul', varis: 'Bodrum', gidis: ileri(20), donus: ileri(21), ulasim: 'Uçak (Ekonomi)', mesafeKm: 700, gerekce: 'Müşteri ziyareti' }); expect(sy.statusCode, sy.body).toBe(200);
    const it_ = await o.ist('POST', '/api/idari-talep', ds, { konu: 'Toner', gerekce: 'Bitti' }); expect(it_.statusCode, it_.body).toBe(200);

    const { satirlar, govde } = await liste('ds');
    expect(satirlar.map((x) => x.tur).sort()).toEqual(['Malzeme veya Hizmet', 'Masraf', 'Seyahat', 'Özel Araç', 'İzin'].sort());
    // Taslak masraf kişide bekler; açık talepler önce gelir.
    const masraf = satirlar.find((x) => x.tur === 'Masraf')!; expect(masraf.durum).toBe('Taslak'); expect(masraf.bekledigi).toBe('Sizde (Onaya Gönderilmedi)'); expect(Number(masraf.tutar_eur)).toBe(10);
    // Onaydaki talep, iş kartının sıradaki makamının rol adıyla görünür.
    for (const [tur, kartTuru, nesne] of [['İzin', 'İzin Talebi', iz.json().kimlik], ['Özel Araç', 'Özel Araç Kullanımı', oa.json().kimlik], ['Seyahat', 'Seyahat Talebi', sy.json().kimlik], ['Malzeme veya Hizmet', 'İdari Talep', it_.json().kimlik]] as const) {
      const k = await o.kart(kartTuru, nesne); expect(k, tur).toBeTruthy();
      expect(satirlar.find((x) => x.tur === tur)!.bekledigi, tur).toBe(await rolAdi(k));
    }
    expect(satirlar.find((x) => x.tur === 'Malzeme veya Hizmet')!.no).toMatch(/^LGM-ID-\d{4}-\d{4}$/);
    expect(satirlar.find((x) => x.tur === 'Seyahat')!.no).toMatch(/^LGM-SY-\d{4}-\d{4}$/);
    // Kişi adı ve kimlik dönmez (yalnız rol adı).
    const adlar = (await o.sup.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = ANY($1)`, [Object.values(o.K)])).rows.map((r) => r.ad_soyad as string).filter(Boolean);
    for (const a of adlar) expect(govde, a).not.toContain(a);
    for (const k of Object.values(o.K)) expect(govde).not.toContain(k);
    // Başkasının talepleri görünmez.
    expect((await liste('opm')).satirlar).toEqual([]);
  });

  it('iade edilen talep "Sizde (Düzeltme)" olarak görünür; amir kararıyla durum güncellenir', async () => {
    const t = (await o.ist('POST', '/api/idari-talep', await o.gir('ds'), { konu: 'Sandalye', gerekce: 'Kırık' })).json().kimlik as string;
    const k = await o.kart('İdari Talep', t);
    const karar = await o.karar(k.kimlik, 'opm', 'Gerekçeyle İade Et', 'Adet yazınız'); expect(karar.statusCode, karar.body).toBe(200);
    const s = (await liste('ds')).satirlar.find((x) => x.ozet === 'Sandalye')!;
    expect(s.durum).toBe('İade Edildi'); expect(s.bekledigi).toBe('Sizde (Düzeltme)');
  });

  it('CEO Asistanı adina=CEO ile CEO adına girdiği kayıtları görür; başkası CEO adına göremez; CEO kendi listesini okur', async () => {
    const asi = await o.gir('asi');
    const r = await o.ist('POST', '/api/izin', asi, { tur: 'Mazeret', baslangic: isGunu(40), bitis: isGunu(40), adina: 'CEO' }); expect(r.statusCode, r.body).toBe(200);
    const ceo = (await liste('asi', '?adina=CEO')).satirlar; expect(ceo.some((x) => x.tur === 'İzin')).toBe(true);
    expect((await liste('asi')).satirlar.some((x) => x.tur === 'İzin')).toBe(false); // asistanın kendi listesi ayrı
    expect((await o.ist('GET', '/api/idari-talebim?adina=CEO', await o.gir('ds'))).statusCode).toBe(403);
    // CEO kendi listesini okur (CEO-1: kayıt giremez ama izler); CEO adına kayıt ilk etkin CEO hesabına yazılır.
    const sahip = (await o.sup.query(`SELECT personel_ref FROM izin_talebi WHERE kimlik = $1`, [r.json().kimlik])).rows[0].personel_ref as string;
    const ust = await liste('ust'); expect(ust.satirlar.some((x) => x.tur === 'İzin')).toBe(sahip === o.K.ust);
  });
});
