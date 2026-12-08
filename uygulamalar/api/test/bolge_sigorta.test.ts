import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bolgeTuret, ilBaslik, telefonBicimi } from '../src/ana_veri.js';
import { paketAdi, pazarlamaAdimi, sigortaPortalFaturaGorevi, sigortaPortalGorevi } from '../src/sigorta_kurum.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', mpm: 'Müşteri ve Paydaş İlişkileri Müdürü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test81', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('telefon ve bölge (YG-1258, YG-1264, YG-1265)', () => {
  it('telefon biçimlenir, çözülemeyen null döner', () => {
    expect(telefonBicimi('5333516530')).toBe('0533 351 65 30'); expect(telefonBicimi('0 533 748 15 59')).toBe('0533 748 15 59'); expect(telefonBicimi('+90 212 555 11 22')).toBe('0212 555 11 22'); expect(telefonBicimi('1234')).toBeNull(); expect(telefonBicimi(null)).toBeNull();
    expect([ilBaslik('MUĞLA'), ilBaslik(' istanbul '), ilBaslik('İZMİR'), ilBaslik('ilica'), ilBaslik('BODRUM-GÜMBET'), ilBaslik('')]).toEqual(['Muğla', 'İstanbul', 'İzmir', 'İlica', 'Bodrum-Gümbet', null]); // YG-1338
  });
  it('firma ilçe eşleşmesinden, yoksa il varsayılanından bölge alır', async () => {
    await o.sup.query(`INSERT INTO bolge_eslesme (il, ilce, bolge, hizmet_kumesi, saha_merkezi) VALUES ('Çanakkale','Biga','1. Marmara','Saros','Tuzla')`);
    await o.sup.query(`INSERT INTO il_varsayilan (il, bolge, hizmet_kumesi) VALUES ('Çanakkale','1. Marmara','Varsayılan Küme')`);
    const ek = async (ilce: string, n: number) => (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, il, ilce, olusturan_ref) VALUES ($1,'F','Çözüm Ortağı','Çanakkale',$2,$3) RETURNING kimlik`, [`S-B${n}`, ilce, o.K.ds])).rows[0].kimlik as string;
    const a = await ek('BİGA', 1); const c = await ek('Bilinmeyen', 2);
    expect(await bolgeTuret(o.db)).toBeGreaterThanOrEqual(2);
    const g = async (k: string) => (await o.sup.query(`SELECT bolge, hizmet_kumesi, saha_merkezi FROM kurulus WHERE kimlik = $1`, [k])).rows[0];
    expect(await g(a)).toEqual({ bolge: '1. Marmara', hizmet_kumesi: 'Saros', saha_merkezi: 'Tuzla' }); expect((await g(c)).hizmet_kumesi).toBe('Varsayılan Küme');
  });
});

describe('sigorta kurum kartı (YG-441, YG-442)', () => {
  it('kendi portalında adres zorunlu; teklif gidince 8 saatlik yükleme görevi; kayıtla kapanır', async () => {
    const m = await o.gir('mpm'); expect((await o.ist('POST', '/api/sigorta-kurum', await o.gir('ds'), { ad: 'A', kanal: 'E-posta Şablonu' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/sigorta-kurum', m, { ad: 'SgP', kanal: 'Kendi Portalı' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sigorta-kurum', m, { ad: 'SgP', kanal: 'Kendi Portalı', portal: 'https://p.local', paket: 'PDF+ZIP' })).statusCode).toBe(200);
    const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2)`, [d, o.K.ds]);
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, olusturan_ref) VALUES ($1,'SGP',$2)`, [d, o.K.ds]);
    const t = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, hazirlayan_ref) VALUES ($1,1,$2) RETURNING kimlik`, [d, o.K.ds])).rows[0].kimlik;
    const f = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, cetvel_ref, teklif_muhatabi, teklif_dili, kdv_orani, odeme_vadesi, fatura_bilgisi, hazirlayan_ref, gonderim_zamani) VALUES ('T-P1',$1,$2,'Sigorta Şirketi','Türkçe',20,'30 gün','F',$3,now()) RETURNING kimlik`, [d, t, o.K.ds])).rows[0].kimlik as string;
    expect(await sigortaPortalGorevi(o.db)).toBe(1); expect(await sigortaPortalGorevi(o.db)).toBe(0);
    { const kk = (await o.kart('Sigorta Portalına Yükleme', f)).kimlik; expect((await o.ist('GET', `/api/is/${kk}/sigorta-portal`, await o.gir('ds'))).json().teklif).toBe(f); expect((await o.ist("GET", `/api/is/${crypto.randomUUID()}/sigorta-portal`, m)).statusCode).toBe(404); } // YG-442
    const ds = await o.gir('ds'); const u = `/api/dosya/${d}/sigorta-portal-yukleme`; expect((await o.ist('POST', u, ds, { teklif: f })).statusCode).toBe(400); expect((await o.ist('POST', u, ds, { teklif: f, referans: 'R1' })).statusCode).toBe(200); expect((await o.ist('POST', u, ds, { teklif: f, referans: 'R1' })).statusCode).toBe(409);
    expect((await o.kart('Sigorta Portalına Yükleme', f)).durum).toBe('Tamamlandı');
    { // YG-897: portal kanallı sigortacıya düzenlenen fatura için portala yükleme görevi ve referans kaydı
      const mf = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ('PF-P1','GIB-P1',current_date,$1,$2,'Sigorta Şirketi',100,20,120,'Faturalandı',current_date + 30,$3) RETURNING kimlik`, [d, f, o.K.ds])).rows[0].kimlik as string;
      expect(await sigortaPortalFaturaGorevi(o.db)).toBe(1); expect(await sigortaPortalFaturaGorevi(o.db)).toBe(0);
      const fu = `/api/fatura/${mf}/sigorta-portal-yukleme`; expect((await o.ist('POST', fu, m, { referans: 'P-9' })).statusCode).toBe(404); expect((await o.ist('POST', fu, ds, {})).statusCode).toBe(400);
      expect((await o.ist('POST', fu, ds, { referans: 'P-9' })).statusCode).toBe(200); expect((await o.kart('Sigorta Portalına Fatura Yükleme', mf)).durum).toBe('Tamamlandı');
    }
    // YG-442: paket şirketin biçimiyle; teklif belgesi üretilmeden hazırlanmaz
    const pu = `/api/dosya/${d}/sigorta-portal-paketi?teklif=${f}`;
    expect((await o.ist('GET', pu, ds)).json().hata).toMatch(/Teklif belgesi/);
    const bel = await o.belge(d, 'ds'); const sv = (await o.sup.query(`SELECT kimlik FROM belge_surum WHERE belge_ref = $1`, [bel])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO belge_uretim (tur, nesne, dosya_ref, durum, belge_ref, surum_ref) VALUES ('Fiyat Teklifi',$1,$2,'Üretildi',$3,$4)`, [f, d, bel, sv]);
    await o.ist('POST', '/api/sigorta-kurum', m, { ad: 'SgP', kanal: 'Kendi Portalı', portal: 'https://p.local', paket: '{HasarNo}-{Belge}{Sira}' });
    const pk = await o.ist('GET', pu, ds); expect(pk.statusCode, pk.body.slice(0, 200)).toBe(200); expect(pk.headers['content-type']).toContain('zip');
    expect(pk.rawPayload.subarray(0, 2).toString()).toBe('PK'); expect(pk.rawPayload.includes(Buffer.from('-Teklif01.pdf'))).toBe(true);
    await o.ist('POST', '/api/sigorta-kurum', m, { ad: 'SgP', kanal: 'E-posta Şablonu' }); expect((await o.ist('GET', pu, ds)).statusCode).toBe(409);
  });
});

describe('portal paket adı (YG-442)', () => {
  it('biçim yer tutucularla, yoksa varsayılanla', () => {
    const D = { hasarNo: 'H/12', dosyaNo: 'LGM-1', teklifNo: 'T-1-R2', belge: 'Rapor', sira: 3 };
    expect(paketAdi('{HasarNo} {Belge}{Sira}', D, 'pdf')).toBe('H_12_Rapor03.pdf'); expect(paketAdi(null, D, 'pdf')).toBe('LGM-1_Rapor_03.pdf'); expect(paketAdi('PDF+ZIP', D, 'pdf')).toBe('LGM-1_Rapor_03.pdf');
  });
});

describe('pazarlama sorusu (YG-1209)', () => {
  it('talepte sorulur; Şimdilik Geç ise teslimde bir kez daha; sonra sorulmaz', () => {
    const G = { izinVar: false, dosyaVar: true, teslimVar: false, talep: null, teslim: null };
    expect(pazarlamaAdimi(G)).toBe('Talep'); expect(pazarlamaAdimi({ ...G, dosyaVar: false })).toBeNull(); expect(pazarlamaAdimi({ ...G, izinVar: true })).toBeNull();
    expect(pazarlamaAdimi({ ...G, talep: 'Şimdilik Geç' })).toBeNull(); expect(pazarlamaAdimi({ ...G, talep: 'Şimdilik Geç', teslimVar: true })).toBe('Teslim');
    expect(pazarlamaAdimi({ ...G, talep: 'Şimdilik Geç', teslimVar: true, teslim: 'Şimdilik Geç' })).toBeNull(); expect(pazarlamaAdimi({ ...G, talep: 'Onay', teslimVar: true })).toBeNull();
  });
});
