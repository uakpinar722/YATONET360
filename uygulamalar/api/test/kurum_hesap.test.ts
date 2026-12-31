import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', ds: 'Dosya Sorumlusu', sc: 'Paydaş Yönetimi Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', mfm: 'Muhasebe ve Finans Uzmanı', mfy: 'Muhasebe ve Finans Uzmanı', fmy: 'Paydaş Yönetimi Uzmanı', hd: 'Hukuk, Risk ve Uyum Direktörü', tu: 'Teknik Uzman', btd: 'Strateji ve Paydaş İlişkileri Direktörü', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', ty: 'Teknik Müdür', tm: 'Teknik Müdür', gmy: 'Genel Müdür Yardımcısı' };
const P = 'Sinama-Parolasi-2026!'; const H = { 'x-yatonet': '1' };
let o: Ortam; let fir: string; let ted: string; let firC: string; let firK: string; let ikiC: string; let ikiK: string; let tedC: string;
const disGir = async (ad: string, grup: string, rol: string, kurulus: string) => {
  const oz = await parolaOzetle(P); const ep = `${ad}@deneme.yatonet.local`;
  const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani, portal_rehberi_beyani) VALUES ('Dış Kullanıcı',$1,$2,$3,$3,$4,'Doğrulama uygulaması (6 haneli kod)',now(),now()) RETURNING kimlik`, [grup, ad, ep, oz])).rows[0].kimlik as string;
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [k, rol]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [k, grup === 'İş Birliği Firması' ? 'KVKK-03' : 'KVKK-04']);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [k]);
  await o.sup.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2)`, [kurulus, k]);
  const ck = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
  const c = ck(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: ep, parola: P } }));
  const g = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli as string;
  return { c: ck(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(g, suankiAdim()) })), k };
};
const kuruluş = async (u: string, r: string) => (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: u, rol: r })).json().kimlik as string;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test27', KADRO);
  fir = await kuruluş('Kurum Firma', 'Çözüm Ortağı'); ted = await kuruluş('Kurum Tedarik', 'Tedarikçi');
  const a = await disGir('kf1', 'İş Birliği Firması', 'Firma Yetkilisi', fir); firC = a.c; firK = a.k;
  const b = await disGir('kf2', 'İş Birliği Firması', 'Firma Yetkilisi', fir); ikiC = b.c; ikiK = b.k;
  tedC = (await disGir('kt1', 'Tedarikçi', 'Tedarikçi Kullanıcısı', ted)).c;
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('kurum kullanıcıları (YG-1004, YG-425)', () => {
  it('kurum yalnız kendi bilgi ve kullanıcılarını görür; LGM personeline açık değildir', async () => {
    const r = (await o.ist('GET', '/api/kurum/hesap', firC)).json();
    expect(r.kurum.ticari_unvan).toBe('Kurum Firma'); expect(r.kullanicilar.map((x: { e_posta: string }) => x.e_posta).sort()).toEqual(['kf1@deneme.yatonet.local', 'kf2@deneme.yatonet.local']);
    expect(JSON.stringify((await o.ist('GET', '/api/kurum/hesap', tedC)).json())).not.toContain('kf1@');
    expect((await o.ist('GET', '/api/kurum/hesap', await o.gir('ds'))).statusCode).toBe(404);
  });
  it('talep LGM teyidine gider, hesap teyitten önce açılmaz; onayda davet e-postayla gider ve kuruma bağlanır', async () => {
    const ep = 'yeni@firma.local';
    expect((await o.ist('POST', '/api/kurum/kullanici', firC, { ad: 'Y', eposta: 'gecersiz' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kurum/kullanici', firC, { ad: 'Yeni Kişi', eposta: 'kf1@deneme.yatonet.local' })).statusCode).toBe(409);
    const r = await o.ist('POST', '/api/kurum/kullanici', firC, { ad: 'Yeni Kişi', eposta: ep }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', '/api/kurum/kullanici', firC, { ad: 'Yeni Kişi', eposta: ep.toUpperCase() })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = $1`, [ep])).rowCount).toBe(0);
    const k = await o.kart('Kurum Kullanıcı Teyidi', r.json().talep);
    // EKS6-T1 (CEO 20.12.2026, R01): Paydaş Yönetimi Uzmanı teyit eder, son onay Strateji ve Paydaş İlişkileri Direktöründe.
    expect((await o.karar(k.kimlik, 'sc', 'Onaya Gönder')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = $1`, [ep])).rowCount).toBe(0);
    expect((await o.karar(k.kimlik, 'fym', 'Onayla')).statusCode).toBe(200);
    const h = (await o.sup.query(`SELECT h.kimlik, h.kullanici_grubu FROM kullanici_hesabi h JOIN kurulus_kullanici x ON x.kullanici_ref = h.kimlik WHERE h.e_posta = $1 AND x.kurulus_ref = $2`, [ep, fir])).rows[0];
    expect(h.kullanici_grubu).toBe('İş Birliği Firması');
    const m = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`kurum-davet:${r.json().talep}`])).rows[0].metin as string;
    expect(m).toContain('Kurum Firma'); expect(m).toMatch(/\/#davet=/);
    expect((await o.sup.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1`, [h.kimlik])).rows[0].rol_adi).toBe('Firma Yetkilisi');
  });
  it('tedarikçi talebi Tedarik Uzmanına yönlenir (YG-1660; R01, CEO 19.12.2026: Direktör ilk işlemi yapmaz)', async () => {
    const r = await o.ist('POST', '/api/kurum/kullanici', tedC, { ad: 'Tedarik Kişi', eposta: 'yeni@tedarik.local' }); expect(r.statusCode, r.body).toBe(200);
    const k = await o.kart('Kurum Kullanıcı Teyidi', r.json().talep);
    expect((await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k.zincir[0]])).rows[0].rol_adi).toBe('Tedarik Uzmanı'); // R01 (CEO 19.12.2026): tedarikçi talebi Tedarik Uzmanına
  });
  it('red hesap açmaz; talep sahibine bildirim gider', async () => {
    const r = await o.ist('POST', '/api/kurum/kullanici', firC, { ad: 'Red Kişi', eposta: 'red@firma.local' });
    const k = await o.kart('Kurum Kullanıcı Teyidi', r.json().talep); await o.karar(k.kimlik, 'sc', 'Onaya Gönder'); await o.karar(k.kimlik, 'fym', 'Reddet', 'Kimlik teyit edilemedi'); // EKS6-T1
    expect((await o.sup.query(`SELECT durum FROM kurum_kullanici_talebi WHERE kimlik = $1`, [r.json().talep])).rows[0].durum).toBe('Reddedildi');
    expect((await o.sup.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = 'red@firma.local'`)).rowCount).toBe(0);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [firK, `kurum-kullanici:${r.json().talep}`])).rowCount).toBe(1);
  });
  it('kapatma oturumu hemen bitirir, Sicile 24 saatlik görev açar; kendi hesabı ve başka kurum kapatılamaz', async () => {
    expect((await o.ist('POST', `/api/kurum/kullanici/${firK}/kapat`, firC, { gerekce: 'G' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/kurum/kullanici/${ikiK}/kapat`, tedC, { gerekce: 'G' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/kurum/kullanici/${ikiK}/kapat`, firC, {})).statusCode).toBe(400);
    expect((await o.ist('GET', '/api/kurum/hesap', ikiC)).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/kurum/kullanici/${ikiK}/kapat`, firC, { gerekce: 'Ayrıldı' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/kurum/hesap', ikiC)).statusCode).toBe(401);
    expect((await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: 'kf2@deneme.yatonet.local', parola: P } })).statusCode).not.toBe(200);
    expect(await o.kart('Çalışan Ayrıldı Bildirimi', ikiK)).toBeDefined();
    expect((await o.ist('POST', `/api/kurum/kullanici/${ikiK}/kapat`, firC, { gerekce: 'Tekrar' })).statusCode).toBe(409);
  });
});

describe('firma bilgi, banka, itiraz, cari (YG-425, YG-422, K-178)', () => {
  const IB = 'TR33 0006 1005 1978 6457 8413 26';
  it('bilgi değişikliği Sicil teyidiyle işlenir, reddedilince işlenmez; önceki değer saklanır', async () => {
    expect((await o.ist('POST', '/api/kurum/bilgi-degisikligi', firC, { alan: 'vergi_no', yeni: '1' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kurum/bilgi-degisikligi', firC, { alan: 'kurumsal_eposta', yeni: 'gecersiz' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/kurum/bilgi-degisikligi', firC, { alan: 'il', yeni: 'Muğla' }); expect(r.statusCode, r.body).toBe(200);
    const il = async () => (await o.sup.query(`SELECT il FROM kurulus WHERE kimlik = $1`, [fir])).rows[0].il;
    expect(await il()).not.toBe('Muğla');
    // EKS6-T1 (CEO 20.12.2026, R01): Paydaş Yönetimi Uzmanı teyit eder (Onaya Gönder), son onay bağlı olduğu Strateji ve Paydaş İlişkileri Direktöründedir.
    const k1 = (await o.kart('Kurum Bilgi Değişikliği', r.json().talep)).kimlik;
    expect((await o.karar(k1, 'sc', 'Onayla')).statusCode).toBe(400);
    await o.karar(k1, 'sc', 'Onaya Gönder'); expect(await il()).not.toBe('Muğla');
    await o.karar(k1, 'fym', 'Onayla'); expect(await il()).toBe('Muğla');
    const r2 = await o.ist('POST', '/api/kurum/bilgi-degisikligi', firC, { alan: 'il', yeni: 'İzmir' });
    const k2 = (await o.kart('Kurum Bilgi Değişikliği', r2.json().talep)).kimlik;
    await o.karar(k2, 'sc', 'Onaya Gönder'); await o.karar(k2, 'fym', 'Reddet', 'Belge yok'); expect(await il()).toBe('Muğla');
    expect((await o.sup.query(`SELECT eski_deger FROM kurum_bilgi_talebi WHERE kimlik = $1`, [r2.json().talep])).rows[0].eski_deger).toBe('Muğla');
  });
  it('IBAN karantinada başlar, firmaya maskeli görünür, teyit olmadan geçerli olmaz', async () => {
    expect((await o.ist('POST', '/api/kurum/banka', firC, { iban: 'TR00' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kurum/banka', firC, { iban: IB })).json().durum).toBe('Karantina');
    expect((await o.ist('POST', '/api/kurum/banka', firC, { iban: IB })).statusCode).toBe(409);
    const v = (await o.ist('GET', '/api/kurum/hesap', firC)).json(); expect(v.bankalar[0].durum).toBe('Karantina'); expect(v.bankalar[0].iban).toBe('TR33 •••• 1326');
    expect((await o.ist('GET', '/api/banka-hesabi/bekleyen', await o.gir('ds'))).statusCode).toBe(403); // R01: Muhasebe kademeleri birleşti; birim dışı rol göremez
    // SDL-M2 (CEO 31.12.2026): tek kademe (Ticari İşler Direktörü); geri arama teyidi ayrı görev değil, onay kartında zorunlu alan.
    const h = (await o.sup.query(`SELECT h.kimlik FROM banka_hesabi h JOIN kurulus k ON k.kimlik = h.kurulus_ref WHERE k.ticari_unvan = 'Kurum Firma' AND h.durum = 'Karantina'`)).rows[0];
    expect((await o.ist('GET', '/api/banka-hesabi/bekleyen', await o.gir('mfy'))).json().some((x: { kimlik: string }) => x.kimlik === h.kimlik)).toBe(false);
    const kart = await o.kart('Banka Hesabı Onayı', h.kimlik); expect(kart.zincir).toHaveLength(1);
    expect(Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Banka Geri Arama Teyidi' AND nesne_kimligi = $1`, [h.kimlik])).rows[0].n)).toBe(0);
    const durum = async () => (await o.sup.query(`SELECT durum FROM banka_hesabi WHERE kimlik = $1`, [h.kimlik])).rows[0].durum;
    expect((await o.karar(kart.kimlik, 'fym', 'Onayla')).statusCode).not.toBe(200);
    const tid = await o.gir('tid'); const karar = (alanlar?: object) => o.ist('POST', `/api/is/${kart.kimlik}/karar`, tid, { karar: 'Onayla', alanlar });
    const once = await karar(); expect(once.statusCode).toBe(400); expect(once.json().hata).toContain('Geri arama teyidi zorunludur');
    expect((await karar({ arananNumara: '02524120000', arananKisi: 'Firma Yetkilisi', aramaZamani: new Date(Date.now() + 86_400_000).toISOString() })).statusCode).toBe(400);
    expect(await durum()).toBe('Karantina');
    const r = await karar({ arananNumara: '0252 412 00 00', arananKisi: 'Firma Yetkilisi', aramaZamani: new Date(Date.now() - 600_000).toISOString() }); expect(r.statusCode, r.body).toBe(200);
    expect(await durum()).toBe('Geçerli');
    const sat = (await o.sup.query(`SELECT onaylayan_ref, teyit_eden_ref, teyit_kanali FROM banka_hesabi WHERE kimlik = $1`, [h.kimlik])).rows[0];
    expect(sat).toMatchObject({ onaylayan_ref: o.K.tid, teyit_eden_ref: o.K.tid }); expect(sat.teyit_kanali).toMatch(/Numara: 0252 412 00 00 · Kişi: Firma Yetkilisi/);
    // Yeni hesap önceki hesabı silmez, onayda yerine geçer; red yeni hesabı iptal eder.
    const ik = 'TR200006100519786457849999'; expect((await o.ist('POST', '/api/kurum/banka', firC, { iban: ik })).statusCode).toBe(200);
    const yeni = (await o.sup.query(`SELECT kimlik FROM banka_hesabi WHERE iban = $1 AND kurulus_ref = $2`, [ik, fir])).rows[0].kimlik; const ky = await o.kart('Banka Hesabı Onayı', yeni);
    await o.karar(ky.kimlik, 'tid', 'Gerekçeyle İade Et', 'Belge yok'); // SDL-M2: tek makam Ticari İşler Direktörü
    expect((await o.sup.query(`SELECT durum FROM banka_hesabi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani`, [fir])).rows.map((x) => x.durum)).toEqual(['Geçerli', 'İptal']);
  });
  it('itiraz yalnız ret/koşullu kararda, 15 gün içinde, bir kez; Direktör kabul edince yeniden incelemeye döner', async () => {
    const f2 = await kuruluş('İtiraz Firma', 'Çözüm Ortağı'); const c = (await disGir('if1', 'İş Birliği Firması', 'Firma Yetkilisi', f2)).c;
    expect((await o.ist('POST', '/api/kurum/kabul-itiraz', c, { gerekce: 'G' })).statusCode).toBe(409);
    const st = () => o.agaKabul(f2, { asama: 'Reddedildi', gerekce: 'Eksik' }, { incele: false }); // YG-3048: ret kararı kart onayıyla (Firma Karar Önerisi)
    const y1 = await st(); expect(y1.statusCode).toBe(409); expect(y1.json().hata).toContain('Hukuk ve Uyum');
    expect((await o.ist('POST', `/api/firma/${f2}/hukuk-gorusu`, await o.gir('sc'), { oneri: 'Onaylı' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma/${f2}/hukuk-gorusu`, await o.gir('sc'), { oneri: 'Reddedildi' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/firma/${f2}/hukuk-gorusu`, await o.gir('sc'), { oneri: 'Reddedildi' })).statusCode).toBe(409);
    expect((await st()).statusCode).toBe(409);
    const hg = (await o.sup.query(`SELECT kimlik FROM firma_hukuk_gorusu WHERE kurulus_ref = $1`, [f2])).rows[0].kimlik;
    { // T-YG1651: Teknik Müdürlük ve İSG birim görüşü; sahte belge şüphesi acil kartı
      await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Başvuru' WHERE kimlik = $1`, [f2]);
      const r = await o.ist('POST', `/api/firma/${f2}/birim-gorusu`, await o.gir('sc'), { birim: 'Teknik Müdürlük' }); expect(r.statusCode, r.body).toBe(200);
      expect((await o.ist('POST', `/api/firma/${f2}/birim-gorusu`, await o.gir('sc'), { birim: 'Teknik Müdürlük' })).statusCode).toBe(409);
      expect((await o.kart('Firma Başvurusu Birim Görüşü', r.json().kimlik)).durum).toBe('Bekliyor');
      expect((await o.ist('POST', `/api/firma-birim-gorusu/${r.json().kimlik}/gonder`, await o.gir('fym'), { sonuc: 'Uygun' })).statusCode).toBe(404);
      const sh = await o.ist('POST', `/api/firma/${f2}/sahte-belge-suphesi`, await o.gir('sc'), { aciklama: 'Ticaret sicil gazetesi tarihi tutarsız' }); expect(sh.statusCode, sh.body).toBe(200);
      expect((await o.kart('Sahte Belge Şüphesi', f2)).oncelik).toBe('Kritik');
    }
    // YG-1697 (T-YG1697): görüş onay kademesi değil, "Görüşü Gönder"
    expect((await o.kart('Firma Hukuk Görüşü', hg)).kategori).toBe('gorev');
    expect((await o.ist('GET', '/api/firma-hukuk-gorusu/bekleyen', await o.gir('hd'))).json().some((x: { kimlik: string }) => x.kimlik === hg)).toBe(true);
    expect((await o.ist('POST', `/api/firma-hukuk-gorusu/${hg}/gonder`, await o.gir('hd'), { gorus: 'Uygun Değil' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma-hukuk-gorusu/${hg}/gonder`, await o.gir('fym'), { gorus: 'Uygun' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/firma-hukuk-gorusu/${hg}/gonder`, await o.gir('hd'), { gorus: 'Uygun Değil', not: 'Sözleşme uygun değil' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT gorus FROM firma_hukuk_gorusu WHERE kimlik = $1`, [hg])).rows[0].gorus).toBe('Uygun Değil');
    expect((await o.kart('Firma Hukuk Görüşü', hg)).durum).toBe('Tamamlandı');
    expect((await st()).statusCode).toBe(200); // görüş bağlayıcı değildir
    { const bl = (await o.sup.query(`SELECT b.ozet FROM bildirim b JOIN kurulus_kullanici k ON k.kullanici_ref = b.kullanici_ref WHERE k.kurulus_ref = $1 AND b.baslik LIKE '%Başvuru Sonucu' ORDER BY b.zaman DESC LIMIT 1`, [f2])).rows[0]; if (bl) { expect(bl.ozet).toContain('kabul edilememiştir'); expect(bl.ozet).not.toContain('['); } } // MTN-4 BLD-104R
    expect((await st()).statusCode).toBe(409); // her karar için yeni görüş
    expect((await o.ist('POST', '/api/kurum/kabul-itiraz', c, {})).statusCode).toBe(400);
    expect((await o.ist('GET', '/api/kurum/hesap', c)).json().itirazEdilebilir).toBe(true);
    await o.sup.query(`UPDATE kurulus SET kabul_karar_zamani = now() - interval '16 days' WHERE kimlik = $1`, [f2]);
    expect((await o.ist('POST', '/api/kurum/kabul-itiraz', c, { gerekce: 'G' })).json().hata).toContain('15.');
    await o.sup.query(`UPDATE kurulus SET kabul_karar_zamani = now() - interval '14 days' WHERE kimlik = $1`, [f2]);
    expect((await o.ist('POST', '/api/kurum/kabul-itiraz', c, { gerekce: 'Belgeler tamam' })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/kurum/kabul-itiraz', c, { gerekce: 'Yine' })).statusCode).toBe(409);
    const id = (await o.sup.query(`SELECT kimlik FROM kurum_kabul_itirazi WHERE kurulus_ref = $1`, [f2])).rows[0].kimlik;
    expect(await o.kart('Firma Kabul İtirazı', id)).toBeDefined();
    const r = (await o.sup.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[1] WHERE k.tur = 'Firma Kabul İtirazı' AND k.nesne_kimligi = $1`, [id])).rows[0]; expect(r.rol_adi).toBe('Genel Müdür Yardımcısı'); // R01: ilk kararı Direktör verdiği için itiraz GMY'de
    expect((await o.sup.query(`SELECT kayit_asamasi FROM kurulus WHERE kimlik = $1`, [f2])).rows[0].kayit_asamasi).toBe('Reddedildi');
    await o.karar((await o.kart('Firma Kabul İtirazı', id)).kimlik, 'gmy', 'Onayla');
    expect((await o.sup.query(`SELECT kayit_asamasi FROM kurulus WHERE kimlik = $1`, [f2])).rows[0].kayit_asamasi).toBe('İncelemede');
    expect((await o.sup.query(`SELECT itiraz_karari FROM kurum_kabul_itirazi WHERE kimlik = $1`, [id])).rows[0].itiraz_karari).toBe('Kabul');
    { // T-YG1662: Kabul / Kısmi Kabul / Ret
      await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Reddedildi' WHERE kimlik = $1`, [f2]);
      const i2 = (await o.sup.query(`INSERT INTO kurum_kabul_itirazi (kurulus_ref, karar_asamasi, gerekce, itiraz_eden_ref) SELECT kurulus_ref, karar_asamasi, 'İkinci', itiraz_eden_ref FROM kurum_kabul_itirazi WHERE kimlik = $1 RETURNING kimlik`, [id])).rows[0].kimlik;
      const btd = await o.gir('gmy'); const u = `/api/kurum-kabul-itirazi/${i2}/karar`; // R01: itiraz kararı GMY'de
      expect((await o.ist('POST', u, await o.gir('fym'), { karar: 'Kabul', gerekce: 'G' })).statusCode).toBe(404);
      expect((await o.ist('GET', '/api/kurum-kabul-itirazlari', btd)).json().map((x: any) => x.kimlik)).toContain(i2);
      expect((await o.ist('POST', u, btd, { karar: 'Onayla', gerekce: 'G' })).statusCode).toBe(400);
      expect((await o.ist('POST', u, btd, { karar: 'Kısmi Kabul', gerekce: 'G' })).json().hata).toContain('kabul edilen kısmını');
      const r2 = await o.ist('POST', u, btd, { karar: 'Kısmi Kabul', gerekce: 'Sigorta belgesi yeniden değerlendirilecek', kabulEdilen: 'Sorumluluk sigortası' }); expect(r2.statusCode, r2.body).toBe(200);
      expect((await o.sup.query(`SELECT kayit_asamasi FROM kurulus WHERE kimlik = $1`, [f2])).rows[0].kayit_asamasi).toBe('İncelemede');
      expect((await o.sup.query(`SELECT itiraz_karari, kabul_edilen_kisim FROM kurum_kabul_itirazi WHERE kimlik = $1`, [i2])).rows[0]).toEqual({ itiraz_karari: 'Kısmi Kabul', kabul_edilen_kisim: 'Sorumluluk sigortası' });
      expect((await o.kart('İtiraz Sonrası Yeniden İnceleme', f2)).ozet).toContain('Sorumluluk sigortası');
      expect((await o.ist('POST', u, btd, { karar: 'Ret', gerekce: 'G' })).statusCode).toBe(409);
    }
  });
  it('cari ekstre firmaya kendi hakedişini verir, müşteri adı ve maliyet dışı bilgi yazmaz; başka kuruma kapalı', async () => {
    const d = await o.dosyaAc();
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K',1000,$4) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, fir, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, kesinti, net, statu, giren_ref) VALUES ($1,$2,$3,1,1000,1000,50,950,'Doğrulandı',$4)`, [`${d.dosyaNo}-HK01`, e, d.kimlik, firK]);
    const r = await o.ist('GET', '/api/firma-portal/cari', firC); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().satirlar[0]).toMatchObject({ hakedis_no: `${d.dosyaNo}-HK01`, statu: 'Doğrulandı' }); expect(r.json().acikNet).toBe(950);
    expect(r.body).not.toContain('Sahip');
    expect((await o.ist('GET', '/api/firma-portal/cari', tedC)).json().satirlar).toHaveLength(0);
    expect((await o.ist('GET', '/api/firma-portal/cari', await o.gir('ds'))).statusCode).toBe(404);
  });
});

describe('parça tedarik süresi (YG-202)', () => {
  it('kabul edilen teslimlerden ortalama gün; yetkisiz ve kısa aramaya kapalı', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const s = (await o.sup.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kabul_olcutu, secim_gerekcesi, statu, hazirlayan_ref, olusturma_zamani) VALUES ($1,$2,$3,'T','Y',100,20,120,'2026-12-01','M','K','G','Verildi',$4, now() - interval '10 days') RETURNING kimlik`, [`SP-S${Date.now()}`, d.kimlik, ted, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO tedarik_siparisi_kalemi (siparis_ref, satir_no, urun_tanimi, uretici_parca_no, miktar, birim, birim_bedel_eur, toplam_eur) VALUES ($1,1,'Şaft Kovanı','PN-777',1,'adet',100,100)`, [s]);
    await o.sup.query(`INSERT INTO malzeme_giris_kabulu (kayit_no, siparis_ref, satir_no, miktar, lot_no, irsaliye_no, bekletme_yeri_ref, bekletme_baslangic, kontrol_eden_ref, hazirlayan_ref, kabul_karari) VALUES ($1,$2,1,1,'L','I',$3, now() - interval '4 days',$4,$4,'Kabul')`, [`MG-${Date.now()}`, s, ted, o.K.ds]);
    const u = `/api/dosya/${d.kimlik}/tedarik-suresi`;
    expect((await o.ist('GET', `${u}?parca=P`, await o.gir('ds'))).statusCode).toBe(400);
    const r = await o.ist('GET', `${u}?parca=PN-777`, await o.gir('ds')); expect(r.statusCode, r.body).toBe(200);
    expect(r.json()[0]).toMatchObject({ parcaNo: 'PN-777', adet: 1, gun: 6 });
    expect((await o.ist('GET', `${u}?parca=YOK-1`, await o.gir('ds'))).json()).toHaveLength(0);
    expect((await o.ist('GET', `${u}?parca=PN-777`, firC)).statusCode).toBe(404);
  });
});

describe('tedarikçi ödeme durumu (YG-298, YG-845)', () => {
  const fatura = async (no: string, sonuc: string | null) => {
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Fatura','Gizli','Kuruluş',$2,'Sistem',current_date,$3) RETURNING kimlik`, [`F ${no}`, ted, o.K.ds])).rows[0].kimlik;
    const d = await o.dosyaAc();
    const s = (await o.sup.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kabul_olcutu, secim_gerekcesi, statu, hazirlayan_ref) VALUES ($1,$2,$3,'T1','Y',100,20,120,'2026-12-01','Marmaris','K','G','Verildi',$4) RETURNING kimlik`, [`SP-${no}`, d.kimlik, ted, o.K.ds])).rows[0].kimlik;
    const f = (await o.sup.query(`INSERT INTO tedarikci_faturasi (siparis_ref, kurulus_ref, fatura_no, tarih, tutar_eur, belge_ref, giren_ref) VALUES ($1,$2,$3,'2026-11-01',100,$4,$5) RETURNING kimlik`, [s, ted, no, be, o.K.ds])).rows[0].kimlik as string;
    if (sonuc) await o.sup.query(`INSERT INTO uclu_eslestirme (siparis_ref, kurulus_ref, fatura_no, fatura_tarihi, fatura_tutari, miktar_farki, fiyat_farki, sonuc, kontrol_eden_ref) VALUES ($1,$2,$3,'2026-11-01',100,0,0,$4,$5)`, [s, ted, no, sonuc, o.K.ds]);
    return f;
  };
  const durum = async (no: string) => (await o.ist('GET', '/api/tedarikci-portal/ana', tedC)).json().faturalar.find((x: { fatura_no: string }) => x.fatura_no === no);
  it('durum eşleşmeye göre gösterilir, vade 60 gündür; ödeme yalnız muhasebede ve eşleşmeden, teyitli hesap varken', async () => {
    const a = await fatura('F1', null); const c = await fatura('F2', 'Fiyat Farkı'); const e = await fatura('F3', 'Eşleşti');
    expect((await durum('F1')).odeme_durumu).toBe('Kontrol Bekleniyor'); expect((await durum('F2')).odeme_durumu).toBe('Fark İnceleniyor');
    expect(await durum('F3')).toMatchObject({ odeme_durumu: 'Ödeme Planlandı', vade: '2026-12-31' });
    const m = await o.gir('mfm'); const u = (x: string) => `/api/tedarikci-odemeleri/${x}/odendi`;
    expect((await o.ist('GET', '/api/tedarikci-odemeleri', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('POST', u(e), tedC, {})).statusCode).toBe(404);
    expect((await o.ist('POST', u(a), m, {})).statusCode).toBe(409); expect((await o.ist('POST', u(c), m, {})).statusCode).toBe(409);
    const h = await o.ist('POST', u(e), m, {}); expect(h.statusCode).toBe(409); expect(h.json().hata).toContain('banka hesabı');
    await o.sup.query(`INSERT INTO banka_hesabi (kurulus_ref, iban, durum, giren_ref) VALUES ($1,'TR330006100519786457841326','Geçerli',$2)`, [ted, o.K.ds]);
    expect((await o.ist('GET', '/api/tedarikci-odemeleri', m)).json().map((x: { fatura_no: string }) => x.fatura_no)).toContain('F3');
    expect((await o.ist('POST', u(e), m, {})).json().hata).toContain('Ödeme Listesi'); // YG-830
    const ts = await o.gir('ts'); const l = await o.ist('POST', '/api/odeme-listesi', ts, { faturalar: [e] }); expect(l.statusCode, l.body).toBe(200);
    const k = await o.kart('Ödeme Listesi', l.json().kimlik); await o.karar(k.kimlik, 'mfy', 'Onaya Gönder'); await o.karar(k.kimlik, 'tid', 'Onayla');
    expect((await o.ist('POST', u(e), ts, {})).json().hata).toContain('hazırlayan');
    // DNT-157: banka referansı zorunlu ve tekil; haciz blokesi tedarikçi ödemesini de durdurur
    expect((await o.ist('POST', u(e), m, {})).statusCode).toBe(400);
    await o.sup.query(`UPDATE kurulus SET cari_bloke = true WHERE kimlik = $1`, [ted]);
    expect((await o.ist('POST', u(e), m, { referans: 'BNK-T1' })).json().hata).toContain('haciz');
    await o.sup.query(`UPDATE kurulus SET cari_bloke = false WHERE kimlik = $1`, [ted]);
    expect((await o.ist('POST', u(e), m, { referans: 'BNK-T1' })).statusCode).toBe(200);
    expect((await durum('F3')).odeme_durumu).toBe('Ödendi');
    expect((await o.ist('POST', u(e), m, { referans: 'BNK-T2' })).statusCode).toBe(409);
  });
});

describe('firma personeli ve Görevli Ekip Kartı (YG-304, YG-424, YG-339)', () => {
  it('firma personelini kaydeder; süresi geçen belge uyarı olur; kart firma unvanı taşımaz; ayrılınca kart ve hesap kapanır', async () => {
    const { gorevlendirmeKontrolu } = await import('../src/firma_ek.js');
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const once = await gorevlendirmeKontrolu(o.db, { firma: fir, dosya: d.kimlik, brans: 'Yok' });
    expect(once.uyarilar.some((x) => x.includes('aktif personeli yoktur'))).toBe(true);
    const u = '/api/firma-portal/personel';
    expect((await o.ist('POST', u, firC, { ad: 'A' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, firC, { ad: 'KVKK Yok', gorev: 'Usta' })).statusCode).toBe(400);
    const uc = await disGir('kf3', 'İş Birliği Firması', 'Firma Yetkilisi', fir);
    const p1 = (await o.ist('POST', u, firC, { kvkk03: true, ad: 'Usta Bir', gorev: 'Laminasyon Ustası', isgBitis: '2099-01-01', kullanici: uc.k })).json().kimlik;
    await o.ist('POST', u, firC, { kvkk03: true, ad: 'Usta İki', gorev: 'Kaynakçı', belge: 'Kaynak Sertifikası', belgeBitis: '2020-01-01' });
    expect((await o.ist('POST', u, tedC, { kvkk03: true, ad: 'X', gorev: 'Y', kullanici: uc.k })).statusCode).toBe(400);
    const sonra = await gorevlendirmeKontrolu(o.db, { firma: fir, dosya: d.kimlik, brans: 'Yok' });
    expect(sonra.uyarilar.find((x) => x.includes('süresi geçmiş personel'))).toContain('Usta İki');
    expect((await o.ist('GET', `/api/firma/${fir}/personel`, await o.gir('fym'))).json()).toHaveLength(2);
    expect((await o.ist('GET', u, tedC)).json()).toHaveLength(0);
    { // YG-938: saha oryantasyonu
      const ders = (await o.sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, olusturan_ref) VALUES ('Saha Kuralları', 'Saha Oryantasyonu', 'Marina kuralları', $1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
      const k1 = await gorevlendirmeKontrolu(o.db, { firma: fir, dosya: d.kimlik, brans: 'Yok' }); expect(k1.uyarilar.some((x) => x.includes('oryantasyon'))).toBe(true);
      const l = (await o.ist('GET', '/api/firma-portal/oryantasyon', firC)).json(); expect(l.find((x: { kimlik: string }) => x.kimlik === ders)).toBeTruthy();
      const ps = (await o.ist('GET', u, firC)).json().filter((x: { aktif: boolean }) => x.aktif).map((x: { kimlik: string }) => x.kimlik);
      expect((await o.ist('POST', `/api/firma-portal/oryantasyon/${ders}`, firC, { personel: ps })).statusCode).toBe(200);
      const k2 = await gorevlendirmeKontrolu(o.db, { firma: fir, dosya: d.kimlik, brans: 'Yok' }); expect(k2.uyarilar.some((x) => x.includes('oryantasyon'))).toBe(false);
      await o.sup.query(`UPDATE akademi_ders SET aktif = false WHERE kimlik = $1`, [ders]);
    }
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, fir, o.K.ds])).rows[0].kimlik;
    const k = await o.ist('POST', `/api/firma-portal/is-emri/${e}/ekip-karti`, firC, { personel: [p1] }); expect(k.statusCode, k.body).toBe(200);
    const kod = k.json().kartlar[0].kod as string;
    const dg = await o.s.inject({ method: 'GET', url: `/api/ekip-karti/${kod}`, headers: { 'x-yatonet': '1' } }); expect(dg.statusCode, dg.body).toBe(200);
    expect(dg.json()).toMatchObject({ ifade: 'LİMİT GLOBAL MARINE adına görevli', ad: 'Usta Bir', gorev: 'Laminasyon Ustası', dosyaNo: d.dosyaNo, gecerli: true });
    expect(dg.body).not.toContain('Kurum Firma');
    { // YG-340: kritik personelin yerine geçen kişi eşdeğer belgeyle; kişi onayı yok.
      const kp = (await o.ist('POST', u, firC, { kvkk03: true, ad: 'Kritik Kaynakçı', gorev: 'Kaynakçı', belge: 'Kaynak Sertifikası', belgeBitis: '2099-01-01', kritik: true })).json().kimlik;
      const fk = firK;
      const bl = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, olusturan_ref) VALUES ('Kritik Sertifika', 'Diğer', 'Kurumsal', 'Kuruluş', $1, 'Firma Portalı', $2) RETURNING kimlik`, [fir, fk])).rows[0].kimlik;
      expect((await o.ist('POST', u, firC, { kvkk03: true, ad: 'Yeni', gorev: 'Kaynakçı', yerine: kp })).json().hata).toContain('yeterlilik belgesini');
      expect((await o.ist('POST', u, firC, { kvkk03: true, ad: 'Yeni', gorev: 'Kaynakçı', yerine: kp, yeterlilikBelgesi: bl, belge: 'Boya Belgesi', belgeBitis: '2099-01-01' })).statusCode).toBe(409);
      const yn = await o.ist('POST', u, firC, { kvkk03: true, ad: 'Yeni', gorev: 'Kaynakçı', yerine: kp, yeterlilikBelgesi: bl, belge: 'kaynak sertifikası', belgeBitis: '2099-01-01' }); expect(yn.statusCode, yn.body).toBe(200);
      expect((await o.sup.query(`SELECT kritik, esdegerlik_sonucu FROM firma_personeli WHERE kimlik = $1`, [yn.json().kimlik])).rows[0]).toEqual({ kritik: true, esdegerlik_sonucu: 'Eşdeğer (sistem doğruladı)' });
      await o.sup.query(`UPDATE firma_personeli SET aktif = false WHERE kimlik = ANY($1)`, [[kp, yn.json().kimlik]]); }
    expect((await o.ist('POST', `/api/firma-portal/personel/${p1}/ayrildi`, firC, {})).statusCode).toBe(200);
    expect((await o.s.inject({ method: 'GET', url: `/api/ekip-karti/${kod}`, headers: { 'x-yatonet': '1' } })).json().gecerli).toBe(false);
    expect((await o.sup.query(`SELECT hesap_durumu FROM kullanici_hesabi WHERE kimlik = $1`, [uc.k])).rows[0].hesap_durumu).toBe('Kapalı');
  });
});

const TS = { yerlesim: 'Merkez', konumTuru: 'Diğer adres', adres: 'Liman Cad. 1', mahalle: 'Merkez', il: 'Muğla', ilce: 'Bodrum' }; // YG-348
describe('firma tesisi ve -Tnn kodu (TSK-1, YG-010)', () => {
  it('tesis kuruluşu T01 ile açılır; yeni şube sıradaki kodu alır; başka kurum göremez', async () => {
    { // YG-345: MERSİS mükerrerlik anahtarı; telefon/unvan benzerliği mükerrer kararına düşer
      const sc = await o.gir('sc'); const z = Date.now(); const m = String(z).padStart(16, '1').slice(-16);
      expect((await o.ist('POST', '/api/firma', sc, { unvan: `Mavi ${z}`, rol: 'Tedarikçi', mersis: '123' })).statusCode).toBe(400);
      const a1 = (await o.ist('POST', '/api/firma', sc, { unvan: `Mavi ${z} A.Ş.`, rol: 'Tedarikçi', mersis: m, telefon: `+90 555 ${String(z).slice(-7)}` })).json();
      expect(a1.benzerKayit).toBe(0);
      expect((await o.ist('POST', '/api/firma', sc, { unvan: `Başka ${z}`, rol: 'Tedarikçi', mersis: m })).statusCode).toBe(409);
      const a2 = (await o.ist('POST', '/api/firma', sc, { unvan: `MAVİ ${z} A.Ş`, rol: 'Tedarikçi', telefon: `+90555${String(z).slice(-7)}` })).json();
      expect(a2.benzerKayit).toBe(1);
      const g = (await o.sup.query(`SELECT DISTINCT mukerrer_grubu g, mukerrer_karari k FROM kurulus WHERE kimlik = ANY($1::uuid[])`, [[a1.kimlik, a2.kimlik]])).rows;
      expect(g).toHaveLength(1); expect(g[0].k).toBe('Karar bekliyor');
    }
    const r = await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Deneme Marina', rol: 'Tesis' }); expect(r.statusCode, r.body).toBe(200);
    const { kimlik, sicilNo } = r.json();
    const l = (await o.ist('GET', `/api/firma/${kimlik}/tesis`, await o.gir('sc'))).json(); expect(l[0].tesis_kodu).toBe(`${sicilNo}-T01`);
    expect((await o.ist('POST', `/api/firma/${fir}/tesis`, await o.gir('ds'), { ad: 'Şube' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/firma/${fir}/tesis`, await o.gir('sc'), {})).statusCode).toBe(400);
    const a = (await o.ist('POST', `/api/firma/${fir}/tesis`, await o.gir('sc'), { ad: 'Bodrum Atölyesi', ...TS })).json();
    const b2 = (await o.ist('POST', `/api/firma/${fir}/tesis`, await o.gir('sc'), { ad: 'Göcek Atölyesi', ...TS })).json();
    expect(b2.tesisKodu).toBe(a.tesisKodu.replace(/T\d\d$/, (x: string) => `T${String(Number(x.slice(1)) + 1).padStart(2, '0')}`));
    expect((await o.ist('GET', `/api/firma/${fir}/tesis`, firC)).json()).toHaveLength(2);
    expect((await o.ist('GET', `/api/firma/${fir}/tesis`, tedC)).statusCode).toBe(404);
    { // YG-348: yerleşim türüne göre koşullu zorunlu alanlar; koordinat yalnız Firma Yönetimi ve kuruluşun kendisine
      const sc = await o.gir('sc'); const T = { ...TS, ad: 'Ana Atölye', yerlesim: 'Teknik Tesis', kullanimDayanagi: 'Kira', tesisSinifi: 'Korunaklı atölye', kapaliAlan: 400, acikAlan: 1200 };
      expect((await o.ist('POST', `/api/firma/${fir}/tesis`, sc, { ...TS, ad: 'X', yerlesim: 'Şube' })).json().hata).toMatch(/kullanım dayanağı/);
      expect((await o.ist('POST', `/api/firma/${fir}/tesis`, sc, T)).json().hata).toMatch(/koordinat/);
      expect((await o.ist('POST', `/api/firma/${fir}/tesis`, sc, { ...T, enlem: 37.03, boylam: 27.43 })).json().hata).toMatch(/doğruluk/);
      const r = await o.ist('POST', `/api/firma/${fir}/tesis`, sc, { ...T, enlem: 37.0312, boylam: 27.4301, konumDogrulugu: 'GPS ±10 m', hassasKonum: true }); expect(r.statusCode, r.body).toBe(200);
      const bul = async (c: string) => ((await o.ist('GET', `/api/firma/${fir}/tesis`, c)).json() as any[]).find((x) => x.kimlik === r.json().kimlik);
      expect((await bul(sc)).enlem).toBe(37.0312); expect((await bul(firC)).enlem).toBe(37.0312); expect((await bul(await o.gir('ds'))).enlem).toBeNull();
      expect((await bul(sc)).kullanim_dayanagi).toBe('Kira');
      expect((await o.ist('POST', `/api/firma-tesis/${r.json().kimlik}/yerlesim`, await o.gir('ds'), { ...TS })).statusCode).toBe(404);
      expect((await o.ist('POST', `/api/firma-tesis/${r.json().kimlik}/yerlesim`, sc, { ...TS, yerlesim: 'Merkez' })).statusCode).toBe(200);
      const m = await bul(sc); expect(m.yerlesim_turu).toBe('Merkez'); expect(m.kapali_alan_m2).toBeNull(); expect(m.kullanim_dayanagi).toBeNull(); // kapasite yalnız teknik tesiste
    }
  });
  it('dış tarafın e-posta ile bildirdiği ayrılışta hesap hemen kapanır (YG-1053)', async () => {
    const uc = await disGir(`kf9${Date.now()}`, 'İş Birliği Firması', 'Firma Yetkilisi', fir);
    const u = `/api/dis-kullanici/${uc.k}/ayrilis-bildirimi`;
    expect((await o.ist('POST', u, await o.gir('ds'), { tur: 'Ayrılış', kanal: 'E-posta', bildirimZamani: new Date().toISOString() })).statusCode).toBe(404);
    const sc = await o.gir('sc'); expect((await o.ist('POST', u, sc, { tur: 'Ayrılış', kanal: 'Faks' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, sc, { tur: 'Ayrılış', kanal: 'E-posta', bildirimZamani: new Date().toISOString(), aciklama: 'Firma yetkilisi bildirdi' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT hesap_durumu FROM kullanici_hesabi WHERE kimlik = $1`, [uc.k])).rows[0].hesap_durumu).toBe('Kapalı');
  });
});

describe('COS-3 A: Firma Yetkilisi Hesabı Aç (CEO 30.12.2026)', () => {
  it('sicil yetkilisi Onaylı çözüm ortağına ilk kullanıcıyı açar; davet gider, kuruluşa bağlanır; yetkisiz, aday, tedarikçi ve mükerrer adres reddedilir', async () => {
    const yeni = await kuruluş('Cos3 Firma', 'Çözüm Ortağı');
    const sc = await o.gir('sc');
    expect((await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, await o.gir('ds'), { adSoyad: 'Ali Veli', eposta: 'cos3@firma.local' })).statusCode).toBe(403);
    const once = (await o.ist('GET', `/api/firma/${yeni}/yetkili-hesaplar`, sc)).json(); expect(once.acilabilir).toBe(false); expect(once.neden).toMatch(/Onaylı veya Aktif/);
    expect((await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, { adSoyad: 'Ali Veli', eposta: 'cos3@firma.local' })).statusCode).toBe(409);
    await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Onaylı' WHERE kimlik = $1`, [yeni]);
    const bos = await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, {}); expect(bos.statusCode).toBe(400); expect(bos.json().eksik).toEqual(['Ad Soyad', 'E-posta']);
    expect((await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, { adSoyad: 'Ali Veli', eposta: 'cos3@firma.' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, { adSoyad: 'Ali Veli', eposta: 'KF1@deneme.yatonet.local' })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, { adSoyad: ' Ali  Veli ', eposta: 'Cos3@Firma.local', telefon: '0532 000 00 00' }); expect(r.statusCode, r.body).toBe(200);
    const h = (await o.sup.query(`SELECT h.kimlik, h.kullanici_grubu, h.ad_soyad FROM kullanici_hesabi h JOIN kurulus_kullanici x ON x.kullanici_ref = h.kimlik WHERE h.e_posta = 'cos3@firma.local' AND x.kurulus_ref = $1`, [yeni])).rows[0];
    expect(h.kullanici_grubu).toBe('İş Birliği Firması'); expect(h.ad_soyad).toBe('Ali Veli');
    expect((await o.sup.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1`, [h.kimlik])).rows.map((x) => x.rol_adi)).toEqual(['Firma Yetkilisi']);
    const m = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`firma-yetkili-davet:${h.kimlik}`])).rows[0].metin as string;
    expect(m).toContain('Cos3 Firma'); expect(m).toMatch(/\/#davet=/);
    expect((await o.ist('POST', `/api/firma/${yeni}/yetkili-hesap`, sc, { adSoyad: 'Ali Veli', eposta: 'cos3@firma.local' })).statusCode).toBe(409);
    const l = (await o.ist('GET', `/api/firma/${yeni}/yetkili-hesaplar`, sc)).json(); expect(l.acilabilir).toBe(true);
    expect(l.kullanicilar.map((x: { e_posta: string; giris_yapti: boolean }) => [x.e_posta, x.giris_yapti])).toEqual([['cos3@firma.local', false]]);
    await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Onaylı' WHERE kimlik = $1`, [ted]);
    expect((await o.ist('POST', `/api/firma/${ted}/yetkili-hesap`, sc, { adSoyad: 'Ted Kişi', eposta: 'cos3t@firma.local' })).json().hata).toMatch(/Çözüm Ortağı/);
  });
});

describe('COS-5 A: firma kaydında 11 haneli TC Kimlik No (şahıs işletmesi)', () => {
  it('geçerli TCKN ile firma kaydı açılır, kontrol hanesi bozuk numara alan adıyla reddedilir', async () => {
    const ilk9 = '300000003'; const h = [...ilk9].map(Number);
    const d10 = (((h[0]! + h[2]! + h[4]! + h[6]! + h[8]!) * 7 - (h[1]! + h[3]! + h[5]! + h[7]!)) % 10 + 10) % 10; const t = `${ilk9}${d10}${(h.reduce((a, x) => a + x, 0) + d10) % 10}`;
    const sc = await o.gir('sc');
    const kotu = await o.ist('POST', '/api/firma', sc, { unvan: 'Cos5 Kötü', rol: 'Çözüm Ortağı', vergiNo: t.slice(0, 10) + String((Number(t[10]) + 1) % 10) });
    expect(kotu.statusCode).toBe(400); expect(kotu.json().eksik).toEqual(['Vergi No / TC Kimlik No (Şahıs İşletmesi)']);
    const r = await o.ist('POST', '/api/firma', sc, { unvan: 'Cos5 Şahıs İşletmesi', rol: 'Çözüm Ortağı', vergiNo: t }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT vergi_no FROM kurulus WHERE kimlik = $1`, [r.json().kimlik])).rows[0].vergi_no).toBe(t);
  });
});
