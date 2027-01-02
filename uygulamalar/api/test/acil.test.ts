import { sahaSorumlusuGerekceleri, sahaSorumlusuIhtiyacIsle } from '../src/dosya.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { acilIsle, acilSinir, cagriGonder, ilkIsGunu12, nobetci } from '../src/acil.js';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { sigortaSureIsle } from '../src/sigorta.js';
import { musteriGostergeleri } from '../src/portal.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', omy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', isg: 'Risk Uzmanı' };
let o: Ortam; let f1: string; let f2: string; let firmaC: string; let sigortaC: string; let baskaSigortaC: string;
const PAROLA = 'Sinama-Parolasi-2026!';
const disGir = async (ep: string) => {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } }));
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
};
const disHesap = async (ad: string, grup: string, rol: string) => {
  const ep = `${ad}@deneme.yatonet.local`;
  const r = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Müşteri/Kurum',$1,$2,$3,$3,$4,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [grup, ad, ep, await parolaOzetle(PAROLA)])).rows[0];
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [r.kimlik, rol]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [r.kimlik, aydinlatmaKodu(grup)]);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [r.kimlik]);
  return { kimlik: r.kimlik as string, ep };
};
const firmaKur = async (unvan: string, sira: number) => {
  const f = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan, rol: 'Çözüm Ortağı' })).json().kimlik as string;
  await o.agaKabul(f);
  await o.sup.query(`UPDATE kurulus SET acil_hizmet_verir = true, acil_arama_sirasi = $2 WHERE kimlik = $1`, [f, sira]);
  return f;
};
const CAGRI = { telefon: '+905550007777', yatAdi: 'Acil Yat', konum: 'Göcek', olay: 'Su alıyor', olayTuru: 'Su Alma veya Batma' };
const cagri = async (x: object = {}) => { const r = await o.ist('POST', '/api/acil/cagri', await o.gir('ds'), { ...CAGRI, ...x }); expect(r.statusCode, r.body).toBe(200); return r.json(); };
const firmaCagriId = async () => (await o.ist('GET', '/api/firma-portal/acil-cagrilar', firmaC)).json()[0].kimlik as string;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test15', KADRO);
  f1 = await firmaKur('Birinci Servis', 1); f2 = await firmaKur('İkinci Servis', 2);
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
  await o.ist('POST', `/api/firma/${f1}/kullanici`, await o.gir('fym'), { kullanici: fk });
  firmaC = await disGir('firma@deneme.yatonet.local');
  const s1 = await disHesap('sigorta1', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı'); const s2 = await disHesap('sigorta2', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı');
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'Deneme Sigorta'), ($2,'Başka Sigorta')`, [s1.kimlik, s2.kimlik]);
  sigortaC = await disGir(s1.ep); baskaSigortaC = await disGir(s2.ep);
}, 120_000);
afterAll(async () => { await o.kapat(); });
beforeEach(async () => { await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); await o.sup.query(`UPDATE acil_gorev_cagrisi SET durum = 'İptal' WHERE durum = 'Gönderildi'`); await o.sup.query(`UPDATE kurulus SET acil_musaitlik = true`); });

describe('kurallar (YG-256, YG-1473)', () => {
  it('×1,3; 2.000,00 ön uyarı, 2.500,00 sınır; can ve çevrede sınır yok', () => {
    expect(acilSinir(1000, 1.3, 2000, 2500, false)).toEqual({ yansiyan: 1300, durum: 'Sınır Altında' });
    expect(acilSinir(1538.46, 1.3, 2000, 2500, false).durum).toBe('Ön Uyarı');
    expect(acilSinir(1538.45, 1.3, 2000, 2500, false).durum).toBe('Sınır Altında');
    expect(acilSinir(1923.08, 1.3, 2000, 2500, false).durum).toBe('Onay Bekliyor');
    expect(acilSinir(1923.07, 1.3, 2000, 2500, false).durum).toBe('Ön Uyarı');
    expect(acilSinir(99999, 1.3, 2000, 2500, true).durum).toBe('Sınırsız');
  });
  it('ilk iş günü 12:00: cumartesi akşamı pazartesi, sabah aynı gün', () => {
    expect(ilkIsGunu12(new Date('2026-11-07T17:00:00Z')).toISOString()).toBe('2026-11-09T09:00:00.000Z'); // Cumartesi 20:00
    expect(ilkIsGunu12(new Date('2026-11-09T05:00:00Z')).toISOString()).toBe('2026-11-09T09:00:00.000Z'); // Pazartesi 08:00
    expect(ilkIsGunu12(new Date('2026-11-09T16:00:00Z')).toISOString()).toBe('2026-11-10T09:00:00.000Z'); // Pazartesi 19:00
  });
});

describe('nöbet (YG-244, YG-246, YG-1517)', () => {
  const v = (k: string, kat: string) => ({ katman: kat, kullanici: o.K[k], baslangic: '2020-01-01T00:00:00Z', bitis: '2099-01-01T00:00:00Z' });
  it('yetki; 10 gün kuralı; onayla yürürlüğe girer, çizelgeden nöbetçi okunur, ay başına tek yürürlükte', async () => {
    const c = await o.gir('omy');
    expect((await o.ist('POST', '/api/nobet/cizelge', await o.gir('ds'), { donem: '2099-01', vardiyalar: [v('ds', 'Dosya Sorumlusu')] })).statusCode).toBe(403);
    const buAy = new Date().toISOString().slice(0, 7);
    expect((await o.ist('POST', '/api/nobet/cizelge', c, { donem: buAy, vardiyalar: [v('ds', 'Dosya Sorumlusu')] })).statusCode).toBe(409);
    { // T-YG244-TEKNIK: teknik taraf (Nöbetçi Teknik Uzman branş nöbetleri; NBT-1) Teknik Müdürce hazırlanır, Operasyon Müdürüne görev açılır; geç iletim işaretlenir
      const tm = await o.gir('tm');
      expect((await o.ist('POST', '/api/nobet/teknik-taraf', await o.gir('ds'), { donem: '2099-01', vardiyalar: [v('tu', 'Teknik Uzman')] })).statusCode).toBe(404);
      expect((await o.ist('POST', '/api/nobet/teknik-taraf', tm, { donem: '2099-01', vardiyalar: [v('ds', 'Teknik Uzman')] })).statusCode).toBe(400);
      expect((await o.ist('POST', '/api/nobet/teknik-taraf', tm, { donem: '2099-01', vardiyalar: [v('ty', 'Teknik Müdür')] })).statusCode).toBe(400); // NBT-1: Teknik Müdür nöbeti yok
      const r = await o.ist('POST', '/api/nobet/teknik-taraf', tm, { donem: '2099-01', vardiyalar: [{ ...v('tu', 'Teknik Uzman'), brans: 'Makine' }, v('tu', 'Teknik Uzman')] });
      expect(r.statusCode, r.body).toBe(200); expect(r.json().gec).toBe(false);
      expect(await o.kart('Nöbet Çizelgesi Teknik Taraf', r.json().kimlik)).toBeDefined();
      expect((await o.ist('GET', '/api/nobet/teknik-taraf?donem=2099-01', c)).json().vardiyalar).toHaveLength(2);
      expect((await o.ist('POST', '/api/nobet/teknik-taraf', tm, { donem: buAy, vardiyalar: [v('tu', 'Teknik Uzman')] })).json().gec).toBe(true);
    }
    { // YG-241: katmana uymayan kişi alınmaz; adaylar katman bilgisiyle gelir
      const r0 = await o.ist('POST', '/api/nobet/cizelge', c, { donem: buAy, degisiklik: true, vardiyalar: [v('ds', 'Teknik Uzman')] }); expect(r0.statusCode).toBe(400);
      const ad = (await o.ist('GET', '/api/nobet/adaylar', c)).json() as { kimlik: string; katmanlar: string[] }[];
      expect(ad.find((x) => x.kimlik === o.K.tu)?.katmanlar).toContain('Teknik Uzman'); expect(ad.find((x) => x.kimlik === o.K.oy)?.katmanlar ?? []).not.toContain('Operasyon Müdürü'); // NBT-1
      expect((await o.ist('POST', '/api/nobet/cizelge', c, { donem: buAy, degisiklik: true, vardiyalar: [v('ds', 'Dosya Sorumlusu'), v('tu', 'Teknik Uzman'), v('oy', 'Operasyon Müdürü')] })).statusCode).toBe(400);
    }
    const r = await o.ist('POST', '/api/nobet/cizelge', c, { donem: buAy, degisiklik: true, vardiyalar: [v('ds', 'Dosya Sorumlusu'), v('tu', 'Teknik Uzman')] });
    expect(r.statusCode, r.body).toBe(200);
    expect(await nobetci(o.db, 'Dosya Sorumlusu')).toBeNull();
    { const nk = (await o.kart('Nöbet Çizelgesi', r.json().kimlik)).kimlik; // T-YG1584-NOBET
      const ay = (await o.ist('GET', `/api/is/${nk}/nobet-cizelgesi`, await o.gir('opm'))).json(); expect(ay.vardiyalar).toHaveLength(2); expect(ay.kontroller[0].sonuc).toBe(true); expect(ay.kontroller[3].ad).toBe('Haftalık dönüşüm'); // YG242-DONUSUM
      expect((await o.ist('GET', `/api/is/${nk}/nobet-cizelgesi`, await o.gir('ds'))).statusCode).toBe(404); }
    await o.karar((await o.kart('Nöbet Çizelgesi', r.json().kimlik)).kimlik, 'opm', 'Onayla');
    expect(await nobetci(o.db, 'Dosya Sorumlusu')).toBe(o.K.ds);
    expect(await nobetci(o.db, 'Teknik Uzman')).toBe(o.K.tu);
    { // YG-241: branş verilirse o branşta nöbet tutan Teknik Uzman öne alınır
      const cz = (await o.sup.query(`SELECT cizelge_ref FROM nobet_vardiyasi WHERE kullanici_ref = $1 AND katman = 'Teknik Uzman' AND baslangic = '2020-01-01T00:00:00Z'`, [o.K.tu])).rows[0].cizelge_ref;
      const ek = (await o.sup.query(`INSERT INTO nobet_vardiyasi (cizelge_ref, katman, kullanici_ref, baslangic, bitis, brans) VALUES ($1,'Teknik Uzman',$2,'2019-01-01T00:00:00Z','2099-01-01T00:00:00Z','Branş Deneme') RETURNING kimlik`, [cz, o.K.ty])).rows[0].kimlik;
      expect(await nobetci(o.db, 'Teknik Uzman', new Date(), 'Branş Deneme')).toBe(o.K.ty); expect(await nobetci(o.db, 'Teknik Uzman')).toBe(o.K.tu);
      expect((await o.ist('POST', '/api/acil/cagri', await o.gir('ds'), { ...CAGRI, brans: 'Olmayan Branş' })).statusCode).toBe(400);
      await o.sup.query(`DELETE FROM nobet_vardiyasi WHERE kimlik = $1`, [ek]);
    }
    { // T-YG250-NOBET: olağan ihbar yolundan mesai dışında açılan Kritik dosyaya nöbetçi Teknik Uzman atanır
      vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-15T20:00:00Z')); // Pazar 23.00
      try {
        const dk = await o.dosyaAc({ oncelik: 'Kritik', oncelikGerekcesi: 'Su alıyor' });
        expect((await o.sup.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman'`, [dk.kimlik])).rows.map((x) => x.kullanici_ref)).toEqual([o.K.tu]);
        expect(await o.kart('Nöbetçi Uzman Teyidi', dk.kimlik)).toBeDefined();
      } finally { vi.useRealTimers(); }
    }
    const r2 = await o.ist('POST', '/api/nobet/cizelge', c, { donem: buAy, degisiklik: true, vardiyalar: [v('ds', 'Dosya Sorumlusu'), v('tu', 'Teknik Uzman')] });
    await o.karar((await o.kart('Nöbet Çizelgesi', r2.json().kimlik)).kimlik, 'opm', 'Onayla');
    expect((await o.sup.query(`SELECT count(*)::int n FROM nobet_cizelgesi WHERE donem = $1 AND durum = 'Yürürlükte'`, [buAy])).rows[0].n).toBe(1);
    { // T-YG244-TAKVIM: günlük nöbet takvimi ayın her gününü kapsar
      const tk = (await o.ist('GET', `/api/nobet/takvim?donem=${buAy}`, await o.gir('ds'))).json();
      expect(tk.length).toBeGreaterThanOrEqual(28); expect(tk[0].gun).toBe(`${buAy}-01`);
      expect((await o.ist('GET', '/api/nobet/takvim?donem=2026-13', await o.gir('ds'))).statusCode).toBe(400);
    }
  });
  it('devir kontrol listesi eksiksiz olmalı; devralan onaylar', async () => {
    const c = await o.gir('ds');
    expect((await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste: ['Telefon, şarj ve batarya'] })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste: ['Telefon, şarj ve batarya', 'SIM PIN ve ekran kilidi', 'WhatsApp Business ve kurumsal e-posta oturumu', 'YATONET oturumu'] })).json().hata).toContain('disk şifrelemesi'); // YG-245
    { // EKSD-36 (CEO 22.12.2026): devralan listesi yalnız nöbet rotasındaki kişiler, rolüyle
      const k = (await o.ist('GET', '/api/nobet/devir', c)).json().kisiler as { kimlik: string; rol: string }[];
      expect(k.length).toBeGreaterThan(0); expect(k.every((x) => /Dosya Sorumlusu|Teknik Uzman|Ticari İşler Direktörü|Bilgi İşlem Uzmanı/.test(x.rol))).toBe(true);
    }
    const r = await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste: (await o.ist('GET', '/api/nobet/devir', c)).json().liste });
    expect((await o.ist('POST', `/api/nobet/devir/${r.json().kimlik}/onayla`, c)).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/nobet/devir/${r.json().kimlik}/onayla`, await o.gir('oy'))).statusCode).toBe(200);
    { // T-YG245: zimmetteki nöbet cihazı devralan onaylayınca devralanın zimmetine geçer
      const v = (await o.sup.query(`INSERT INTO varlik (varlik_no, tur, ad, durum, kaydeden_ref) VALUES ('LGM-VR-90245','Cihaz','Nöbet Telefonu','Zimmette',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO personel_zimmet (personel_ref, ekipman, teslim_tarihi, varlik_ref) VALUES ($1,'Nöbet Telefonu',current_date,$2)`, [o.K.ds, v]);
      const g = (await o.ist('GET', '/api/nobet/devir', c)).json(); expect(g.cihazlarim.map((x: { kimlik: string }) => x.kimlik)).toContain(v);
      expect((await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste: g.liste, cihazlar: ['11111111-1111-4111-8111-111111111111'] })).statusCode).toBe(400);
      const dv = (await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste: g.liste, cihazlar: [v] })).json().kimlik;
      const oy = await o.gir('oy'); expect((await o.ist('GET', '/api/nobet/devir', oy)).json().bekleyen.find((x: { kimlik: string }) => x.kimlik === dv).cihazlar).toEqual(['LGM-VR-90245 Nöbet Telefonu']);
      expect((await o.ist('POST', `/api/nobet/devir/${dv}/onayla`, oy)).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT personel_ref FROM personel_zimmet WHERE varlik_ref = $1 AND iade_zamani IS NULL`, [v])).rows).toEqual([{ personel_ref: o.K.oy }]);
      expect((await o.sup.query(`SELECT tur FROM varlik_hareketi WHERE varlik_ref = $1 ORDER BY kimlik`, [v])).rows.map((x) => x.tur)).toEqual(['İade', 'Teslim']);
    }
    { // YG-246: devirde gelen ihbarlar süreli aktarım görevine dönüşür
      const liste = (await o.ist('GET', '/api/nobet/devir', c)).json().liste;
      expect((await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste, ihbarlar: [{ ozet: 'X', oncelik: 'Acil', kanal: 'Telefon' }] })).statusCode).toBe(400);
      const d2 = (await o.ist('POST', '/api/nobet/devir', c, { devralan: o.K.oy, liste, ihbarlar: [{ ozet: 'Gece e-postası', oncelik: 'Yüksek', kanal: 'E-posta' }, { ozet: 'Telefon notu', oncelik: 'Normal', kanal: 'Telefon' }] })).json().kimlik;
      expect((await o.ist('POST', `/api/nobet/devir/${d2}/onayla`, await o.gir('oy'))).statusCode).toBe(200);
      const k = (await o.sup.query(`SELECT oncelik, extract(epoch FROM son_zaman - olusturma_zamani) / 3600 AS saat FROM is_karti WHERE tur = 'Devir İhbar Aktarımı' AND nesne_kimligi = $1 ORDER BY son_zaman`, [d2])).rows;
      expect(k.length).toBe(2); expect(Number(k[0].saat)).toBeLessThanOrEqual(2.1); expect(Math.round(Number(k[1].saat))).toBe(24);
    }
  });
});

describe('acil çağrıda bilinmeyen müşteri türü (MT-3)', () => {
  it('Diğer açıklamasız reddedilir; açıklamalı dosya Belirlenmedi açılır, teklif kapalı, Dosya Sorumlusu türü bir kez belirler', async () => {
    const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/acil/cagri', ds, { ...CAGRI, musteriTuru: 'Diğer' })).statusCode).toBe(400);
    const r = await cagri({ musteriTuru: 'Diğer', musteriAciklama: 'Marina görevlisi aradı, sahibi bilinmiyor' });
    expect((await o.sup.query(`SELECT musteri_turu, musteri_turu_aciklama FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ musteri_turu: 'Belirlenmedi', musteri_turu_aciklama: 'Marina görevlisi aradı, sahibi bilinmiyor' });
    expect((await o.ist('GET', `/api/dosya/${r.kimlik}`, ds)).json().yapilacaklar.some((x: { is: string; engel?: boolean }) => x.is === 'Müşteri Türünü Belirle' && x.engel)).toBe(true);
    const t = await o.ist('POST', `/api/dosya/${r.kimlik}/teklif`, await o.gir('ts'), {}); expect(t.statusCode).toBe(409); expect(t.body).toContain('Müşteri türü belirlenmeden');
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/musteri-turu`, ds, { tur: 'Diğer' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/musteri-turu`, ds, { tur: 'Sigorta Şirketi' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT musteri_turu, dosya_niteligi, odeme_sorumlusu FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ musteri_turu: 'Sigorta Şirketi', dosya_niteligi: 'Sigorta bağlantılı', odeme_sorumlusu: ['Sigorta'] });
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/musteri-turu`, ds, { tur: 'Kurumsal Müşteri' })).statusCode).toBe(409);
  });
  it('eşzamanlı iki tür seçiminden yalnız biri işler; ikincisi ilkini ezmez', async () => {
    const ds = await o.gir('ds');
    for (let tekrar = 0; tekrar < 10; tekrar++) {
    const r = await cagri({ musteriTuru: 'Diğer', musteriAciklama: 'Eşzamanlılık denemesi' });
    const [a, b] = await Promise.all([o.ist('POST', `/api/dosya/${r.kimlik}/musteri-turu`, ds, { tur: 'Sigorta Şirketi' }), o.ist('POST', `/api/dosya/${r.kimlik}/musteri-turu`, ds, { tur: 'Kurumsal Müşteri' })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const kazanan = a.statusCode === 200 ? 'Sigorta Şirketi' : 'Kurumsal Müşteri';
    expect((await o.sup.query(`SELECT musteri_turu FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0].musteri_turu).toBe(kazanan);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Müşteri Türü Belirlendi' AND nesne_kimligi = $1`, [r.kimlik])).rows[0].n).toBe(1);
    }
  });
});

describe('acil çağrı (YG-253, YG-255, YG-263, YG-266)', () => {
  it('kısa kayıtla dosya açılır, Kritik, tedbir bildirimi silsilesiz gider, sıradaki sağlayıcıya çağrı düşer', async () => {
    const r = await cagri();
    expect(r.cagri).toBe(`${r.dosyaNo}-CA01`); expect(r.uyari112).toContain('112');
    const d = (await o.sup.query(`SELECT statu, asama, oncelik, acil_gecici_acilis, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0];
    expect(d).toMatchObject({ statu: 'Aktif', oncelik: 'Kritik', acil_gecici_acilis: true, dosya_sorumlusu_ref: o.K.ds });
    for (const k of ['opm', 'tm', 'tod', 'gmy']) expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K[k], `Acil İlk Tedbir: ${r.dosyaNo}`])).rowCount).toBe(1);
    { const oz = (await o.sup.query(`SELECT ozet FROM bildirim WHERE baslik = $1 LIMIT 1`, [`Acil İlk Tedbir: ${r.dosyaNo}`])).rows[0].ozet; for (const s of ['Can/Çevre Riski:', 'Alınan Tedbir:', 'Tahmini Tutar:', 'Eşiğe Kalan:', 'Olay Yöneticisi:', 'Sonraki Adım:']) expect(oz).toContain(s); } // T-YG255-OZET
    expect((await o.sup.query(`SELECT kurulus_ref FROM acil_gorev_cagrisi WHERE dosya_ref = $1`, [r.kimlik])).rows[0].kurulus_ref).toBe(f1);
    expect((await o.sup.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' AND kullanici_ref = $2`, [r.kimlik, o.K.tu])).rowCount).toBe(1);
  });
  it('tür ve zorunlu alan; firma ekranı fiyatsız, müşterisiz', async () => {
    expect((await o.ist('POST', '/api/acil/cagri', await o.gir('ds'), { ...CAGRI, olayTuru: 'Yanlış' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/acil/cagri', await o.gir('ds'), { ...CAGRI, konum: '' })).statusCode).toBe(400);
    await cagri();
    const l = (await o.ist('GET', '/api/firma-portal/acil-cagrilar', firmaC)).json()[0];
    expect(Object.keys(l).sort()).toEqual(['cagri_no', 'durum', 'erisim', 'erisim_konumu', 'hizmet_turu', 'kimlik', 'konum', 'olay_turu', 'son_zaman', 'tehlike', 'yat_tipi']); // YG-267: fiyat yok, hizmet türü ve erişim var
  });
  it('30 dakikada yanıt yoksa Yanıtsız, sıradakine; hepsi tükenince Kaynak Bulunamadı', async () => {
    const r = await cagri();
    await o.sup.query(`UPDATE acil_gorev_cagrisi SET son_zaman = now() - interval '1 minute' WHERE dosya_ref = $1`, [r.kimlik]);
    await acilIsle(o.db);
    const c = (await o.sup.query(`SELECT kurulus_ref, durum FROM acil_gorev_cagrisi WHERE dosya_ref = $1 ORDER BY gonderim`, [r.kimlik])).rows;
    expect(c.map((x) => x.durum)).toEqual(['Yanıtsız', 'Gönderildi']); expect(c[1].kurulus_ref).toBe(f2);
    await o.sup.query(`UPDATE acil_gorev_cagrisi SET son_zaman = now() - interval '1 minute' WHERE dosya_ref = $1 AND durum = 'Gönderildi'`, [r.kimlik]);
    await acilIsle(o.db);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K.opm, `Kaynak Bulunamadı: ${r.dosyaNo}`])).rowCount).toBe(1);
  });
  it('müsait değil yanıtı sıradakine geçirir; müsait olmayan atlanır', async () => {
    await cagri();
    const y = await o.ist('POST', `/api/firma-portal/acil-cagri/${await firmaCagriId()}/yanit`, firmaC, { yanit: 'Müsait Değil' });
    expect(y.json().durum).toBe('Müsait Değil'); expect(y.json().siradaki).toContain('CA02');
    await o.sup.query(`UPDATE kurulus SET acil_musaitlik = false WHERE kimlik = $1`, [f1]);
    const r = await cagri();
    expect((await o.sup.query(`SELECT kurulus_ref FROM acil_gorev_cagrisi WHERE dosya_ref = $1`, [r.kimlik])).rows[0].kurulus_ref).toBe(f2);
  });
  it('kabul AC iş emri açar, tutar sayılır; 2.000 uyarı, 2.500 ONY-29; 30 dakikada GMY', async () => {
    const r = await cagri({ yatAdi: 'Tutar Yat' });
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [r.kimlik, o.K.ds]);
    const y = await o.ist('POST', `/api/firma-portal/acil-cagri/${await firmaCagriId()}/yanit`, firmaC, { yanit: 'Kabul', tahmini: 1000 });
    expect(y.statusCode, y.body).toBe(200);
    expect(y.json()).toMatchObject({ durum: 'Kabul', isEmriNo: `${r.dosyaNo}-AC01`, yansiyan: 1300, sinirDurumu: 'Sınır Altında' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Acil Kabul Teyidi' AND nesne_kimligi = $1`, [r.kimlik])).rows[0].n).toBe(1); // T-YG268-TEYIT
    const u = `/api/firma-portal/is-emri/${y.json().isEmri}/acil-tutar`;
    expect((await o.ist('POST', u, firmaC, { tahmini: 1600 })).json().sinirDurumu).toBe('Ön Uyarı');
    expect((await o.ist('POST', u, firmaC, { tahmini: 2000 })).json()).toMatchObject({ yansiyan: 2600, sinirDurumu: 'Onay Bekliyor' });
    const t = (await o.sup.query(`SELECT metin FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-29'`, [r.kimlik])).rows[0];
    expect(t.metin).toContain('2.600,00'); expect(t.metin).toContain('Tutar Yat');
    expect((await o.ist('POST', u, firmaC, { tahmini: 2100 })).json().sinirDurumu).toBe('Onay Bekliyor');
    expect((await o.sup.query(`SELECT count(*)::int n FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-29'`, [r.kimlik])).rows[0].n).toBe(1);
    await o.sup.query(`UPDATE acil_mudahale SET sinir_onay_son = now() - interval '1 minute' WHERE dosya_ref = $1`, [r.kimlik]);
    await acilIsle(o.db);
    const k = await o.kart('Acil Tutar Onayı', r.kimlik);
    expect((await o.karar(k.kimlik, 'gmy', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT sinir_durumu FROM acil_mudahale WHERE dosya_ref = $1`, [r.kimlik])).rows[0].sinir_durumu).toBe('Onaylandı');
  });
  it('can ve çevrede sınır yok; sigortalıda aşım onayı istenmez', async () => {
    const r = await cagri({ olayTuru: 'Can Güvenliği' });
    const y = await o.ist('POST', `/api/firma-portal/acil-cagri/${await firmaCagriId()}/yanit`, firmaC, { yanit: 'Kabul', tahmini: 50000 });
    expect(y.json().sinirDurumu).toBe('Sınırsız');
    expect((await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1`, [r.kimlik])).rowCount).toBe(0);
    await o.sup.query(`UPDATE acil_gorev_cagrisi SET durum = 'İptal' WHERE durum = 'Gönderildi'`);
    const s = await cagri({ musteriTuru: 'Sigorta Şirketi', sigortaci: 'Deneme Sigorta' });
    const y2 = await o.ist('POST', `/api/firma-portal/acil-cagri/${await firmaCagriId()}/yanit`, firmaC, { yanit: 'Kabul', tahmini: 50000 });
    expect(y2.statusCode, y2.body).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-29'`, [s.kimlik])).rowCount).toBe(0);
  });
  it('sigortalı dosyada kapanış BLD-74 taslağı açar; tutar ve firma adı yok; teyitsiz gitmez (YG-445)', async () => {
    const s = await cagri({ musteriTuru: 'Sigorta Şirketi', sigortaci: 'Deneme Sigorta' });
    expect((await o.ist('POST', `/api/acil/${s.kimlik}/kapat`, await o.gir('ds'), { sonuc: 'Sızıntı kesildi', risk: 'Kontrol altında' })).statusCode).toBe(200);
    const g = (await o.sup.query(`SELECT metin, durum FROM sigorta_gonderim WHERE tur = 'BLD-74' AND nesne_kimligi = $1`, [s.kimlik])).rows[0];
    expect(g.durum).toBe('Teyit Bekliyor'); expect(g.metin).toContain('Deneme Sigorta'); expect(g.metin).toContain('Sızıntı kesildi'); expect(g.metin).not.toMatch(/\d[\d.,]* EUR/); expect(g.metin).not.toContain('[');
  });
  it('elle kabul sıralı aramayı durdurur; kapanış BLD-55 gönderir, tutar yazmaz', async () => {
    const r = await cagri(); const c = await o.gir('ds');
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [r.kimlik, o.K.ds]);
    expect((await o.ist('POST', `/api/acil/${r.kimlik}/elle-kabul`, c, { firma: f2 })).statusCode).toBe(400);
    { // YG-272: onaylı olmayan firmaya elle acil iş verilmez
      const ad = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Aday Acil','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-AA${Date.now()}`, o.K.ds])).rows[0].kimlik;
      const e0 = await o.ist('POST', `/api/acil/${r.kimlik}/elle-kabul`, c, { firma: ad, kanal: 'Telefon', kisi: 'Usta', talimat: 'Pompa', tahmini: 500 });
      expect(e0.statusCode).toBe(409); expect(e0.json().hata).toContain('onaylı Çözüm Ortağı');
    }
    const ts = new Date(Date.now() - 1_800_000).toISOString(); const ks = new Date(Date.now() - 1_200_000).toISOString(); // YG1456-SAAT
    expect((await o.ist('POST', `/api/acil/${r.kimlik}/elle-kabul`, c, { firma: f2, kanal: 'Telefon', kisi: 'Usta', talimat: 'Pompa', temasSaati: ks, kabulSaati: ts })).statusCode).toBe(400);
    const e = await o.ist('POST', `/api/acil/${r.kimlik}/elle-kabul`, c, { firma: f2, kanal: 'Telefon', kisi: 'Usta', talimat: 'Pompa', tahmini: 500, temasSaati: ts, kabulSaati: ks });
    expect(e.statusCode, e.body).toBe(200); expect(e.json().isEmriNo).toBe(`${r.dosyaNo}-AC01`);
    { const fk = (await o.sup.query(`SELECT count(*)::int n FROM kurulus_kullanici WHERE kurulus_ref = $1`, [f2])).rows[0].n; // YG-1456 BLD-25F
      const bl = (await o.sup.query(`SELECT ozet FROM bildirim WHERE olay_anahtari = $1`, [`bld25f:${e.json().isEmri}`])).rows;
      expect(bl.length).toBe(fk); if (fk) expect(bl[0].ozet).toContain(`${r.dosyaNo}-AC01`); }
    expect(new Date((await o.sup.query(`SELECT firma_kabul_zamani FROM is_emri WHERE kimlik = $1`, [e.json().isEmri])).rows[0].firma_kabul_zamani).toISOString()).toBe(ks);
    expect((await o.sup.query(`SELECT count(*)::int n FROM acil_gorev_cagrisi WHERE dosya_ref = $1 AND durum = 'Gönderildi'`, [r.kimlik])).rows[0].n).toBe(0);
    expect((await o.ist('POST', `/api/acil/${r.kimlik}/kapat`, c, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/acil/${r.kimlik}/kapat`, c, { sonuc: 'Sızıntı kesildi', risk: 'Kontrol altında' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`bld55:${r.kimlik}`])).rows[0].metin).not.toContain('EUR');
    expect((await o.ist('POST', `/api/acil/${r.kimlik}/kapat`, c, { sonuc: 'x', risk: 'y' })).statusCode).toBe(409);
    // DNT-38: kapanmış acilde ve acil kaydı olmayan dosyada elle kabul yeni AC iş emri açmaz.
    const P = { firma: f2, kanal: 'Telefon', kisi: 'Usta', talimat: 'Pompa', tahmini: 100 };
    const k1 = await o.ist('POST', `/api/acil/${r.kimlik}/elle-kabul`, c, P); expect(k1.statusCode).toBe(409); expect(k1.json().hata).toContain('kapalı');
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'AC'`, [r.kimlik])).rows[0].n).toBe(1);
    const nd = await o.dosyaAc(); await o.ekipKur(nd.kimlik);
    expect((await o.ist('POST', `/api/acil/${nd.kimlik}/elle-kabul`, c, P)).statusCode).toBe(409);
  });
  it('acil birim fiyatı, kartela bandı ve ön değer (T-YG1473-ONDEGER)', async () => {
    const sc = await o.gir('sc');
    const { ekipSaatReferansi } = await import('../src/acil_fiyat.js'); const ref = await ekipSaatReferansi(o.db);
    if (ref !== null) expect((await o.ist('POST', `/api/firma/${f1}/acil-birim-fiyat`, sc, { cikis: 150, ekipSaat: ref * 3, ekipman: 50 })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/firma/${f1}/acil-birim-fiyat`, sc, { cikis: 150, ekipSaat: ref ?? 40, ekipman: 50 }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().onDeger).toBe(Math.round((200 + (ref ?? 40)) * 100) / 100);
    expect((await o.ist('GET', '/api/firma-portal/acil-on-deger', firmaC)).json().onDeger).toBe(r.json().onDeger);
    expect((await o.ist('GET', `/api/firma/${f1}/acil-birim-fiyat`, await o.gir('ds'))).statusCode).toBe(403);
  });
  it('Risk Uzmanı ana ekrandan işi durdurur (T-YG1670-DURDUR)', async () => {
    const r = await cagri(); const isg = await o.gir('isg');
    expect((await o.ist('GET', '/api/isg/sahadaki-isler', isg)).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/isg/sahadaki-isler', await o.gir('sc'))).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-durdur`, await o.gir('sc'), { neden: 'Gaz' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-durdur`, isg, { neden: 'Kaynak işi sırasında yakıt buharı', konum: { enlem: 36.85, boylam: 28.27 } })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT enlem::float e FROM saha_konum_kaydi WHERE dosya_ref = $1`, [r.kimlik])).rows[0]?.e).toBe(36.85); // YG1022-KONUM
    expect((await o.sup.query(`SELECT calisma_durduruldu d FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0].d).toBe(true);
  });
  it('emniyet durdurması işi durdurur, tüm makamlara gider; yeniden başlatma yalnız Teknik Müdür', async () => {
    const r = await cagri(); const c = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-durdur`, c, { neden: 'Gaz kaçağı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT calisma_durduruldu d FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0].d).toBe(true);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE 'Emniyet Olayı%'`, [o.K.tod])).rowCount).toBeGreaterThan(0);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-baslat`, c, { gerekce: 'x' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-baslat`, await o.gir('tm'), {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${r.kimlik}/is-baslat`, await o.gir('tm'), { gerekce: 'Ölçüm temiz' })).statusCode).toBe(200);
  });
  it('portal acil düğmesi Diğer için açıklama ister, 112 uyarısı döner; LGM kullanamaz', async () => {
    expect((await o.ist('POST', '/api/portal/acil', await o.gir('ds'), { tur: 'Yangın' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/portal/acil', firmaC, { tur: 'Diğer', yatAdi: 'Y', konum: 'K' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/portal/acil', firmaC, { tur: 'Yangın', yatAdi: 'Y', konum: 'K' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().uyari112).toContain('112');
    // YG-1656 (T-YG1656): bildiren türü kullanıcı grubundan
    const gr = (await o.sup.query(`SELECT h.kullanici_grubu g, t.talep_sahibi_turu tr FROM talep t JOIN kullanici_hesabi h ON h.e_posta = 'firma@deneme.yatonet.local' WHERE t.kimlik = $1`, [r.json().talep])).rows[0];
    if (gr.g === 'İş Birliği Firması') expect(gr.tr).toBe('Diğer');
    // YG-259: nöbetçinin açmasını beklemeden Kritik dosya açılır, acil müdahale kaydı ve ihbar eden yat sahibi tarafı oluşur.
    const d = (await o.sup.query(`SELECT d.kimlik, d.oncelik, d.statu, d.asama FROM dosya d JOIN talep t ON t.dosya_ref = d.kimlik WHERE t.kimlik = $1`, [r.json().talep])).rows[0];
    expect(d).toMatchObject({ oncelik: 'Kritik', statu: 'Aktif', asama: 'Keşif' });
    expect((await o.sup.query(`SELECT olay_turu FROM acil_mudahale WHERE dosya_ref = $1`, [d.kimlik])).rows[0].olay_turu).toBe('Yangın');
    // Müşteri grubunda olmayan ihbar eden yat sahibi olarak bağlanmaz.
    expect((await o.sup.query(`SELECT taraf_rolu, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND talep_sahibi_mi`, [d.kimlik])).rows[0]).toMatchObject({ taraf_rolu: 'Kaptan', kullanici_ref: null });
  });
});

describe('sigorta portalı (YG-438, YG-1568, YG-444)', () => {
  const dosyaVeTeklif = async (ad = 'Deneme Sigorta') => {
    const d = await o.dosyaAc({ sigortaci: ad, hasarNo: `H-${Math.random()}`, sahibiTuru: 'Sigorta Şirketi', eposta: 'sg@deneme.yatonet.local' }, { musteriTuru: 'Sigorta Şirketi' });
    await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, sigorta_karar_son) VALUES ($1,$2,'Sigorta Şirketi',20,'Gönderildi',300,360,300,$3,now() + interval '5 days') RETURNING kimlik`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ts])).rows[0];
    for (const [n, a] of [[1, 'A'], [2, 'B']] as const) await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur) VALUES ($1,$2,$3,'Onarım','İşçilik',1,'saat',115.38,150,150)`, [t.kimlik, n, a]);
    return { d, t: t.kimlik as string };
  };
  it('garanti portalda yalnız durum; geçerli garanti kararından sonraki teklif sigortaya faturalanmaz (YG-1421)', async () => {
    const { d } = await dosyaVeTeklif(); const no = `GS-${Date.now()}`;
    const g = (await o.sup.query(`INSERT INTO garanti_sikayet (kayit_no, dosya_ref, kayit_turu, kanal, bildirim_zamani, oncelik, karar, statu, yanit_zamani, karar_gerekcesi, olusturan_ref) VALUES ($1,$2,'{Garanti bildirimi}','Telefon',now(),'Normal','Garanti','Uygulamada',now() - interval '1 day','Gizli Gerekçe',$3) RETURNING kimlik`, [no, d.kimlik, o.K.ds])).rows[0].kimlik;
    const ana = async () => { const r = await o.ist('GET', '/api/sigorta/ana', sigortaC); return { b: r.body, k: r.json().dosyalar.find((x: any) => x.dosyaNo === d.dosyaNo) }; };
    const a1 = await ana(); expect(a1.k.garanti).toBe('İnceleme Açıldı'); expect(a1.b).not.toContain(no); expect(a1.b).not.toContain('Gizli Gerekçe');
    const { garantiFaturaEngeli } = await import('../src/garanti_sigorta.js'); const E = (m: string, z: string) => garantiFaturaEngeli(o.db, { dosya_ref: d.kimlik, teklif_muhatabi: m, olusturma_zamani: z });
    const sonra = new Date().toISOString(); const once = new Date(Date.now() - 10 * 86_400_000).toISOString();
    expect(await E('Sigorta Şirketi', sonra)).toContain('faturalanmaz'); expect(await E('Yat Sahibi', sonra)).toBeNull(); expect(await E('Sigorta Şirketi', once)).toBeNull();
    await o.sup.query(`UPDATE garanti_sikayet SET statu = 'Kapalı' WHERE kimlik = $1`, [g]);
    expect((await ana()).k.garanti).toBe('İnceleme Kapandı'); expect(await E('Sigorta Şirketi', sonra)).toBeNull();
  });
  it('yalnız kendi dosyası; firma ve maliyet görünmez; hasar no ayrı', async () => {
    const { d, t } = await dosyaVeTeklif();
    const a = (await o.ist('GET', '/api/sigorta/ana', sigortaC)).json();
    { // YG-854: kartela sigorta şirketine menü; birim fiyat = maliyet x katsayı, maliyet görünmez
      const kr = (await o.ist('GET', '/api/sigorta/kartela?q=HAVUZ', sigortaC)); expect(kr.statusCode, kr.body).toBe(200);
      const x = kr.json().kalemler[0]; expect(x).toBeTruthy(); expect(x.maliyet_eur).toBeUndefined();
      const m = (await o.sup.query(`SELECT k.maliyet_eur * p.deger::numeric f FROM kartela_kalemi k, sistem_parametresi p WHERE k.kod = $1 AND k.surum = $2 AND p.kod = 'fiyat_katsayisi'`, [x.kod, kr.json().surum])).rows[0].f;
      expect(Number(x.birim_fiyat_eur)).toBeCloseTo(Number(m), 2);
      expect((await o.ist('GET', '/api/sigorta/kartela?q=HAVUZ', await o.gir('ds'))).statusCode).toBe(403);
    }
    const k = a.dosyalar.find((x: any) => x.dosyaNo === d.dosyaNo);
    expect(k.hasarNo).toMatch(/^H-/); expect(a.bekleyen.some((x: any) => x.kimlik === t)).toBe(true);
    expect(k.ilerleme).toBe(0); expect(k.fotograflar).toEqual([]); expect(k.raporlar).toEqual([]); // YG-460, YG-440
    expect((await o.ist('GET', `/api/sigorta/rapor/${d.kimlik}`, sigortaC)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/sigorta/ana', baskaSigortaC)).json().dosyalar.find((x: any) => x.dosyaNo === d.dosyaNo)).toBeUndefined();
    expect((await o.ist('GET', `/api/sigorta/teklif/${t}`, baskaSigortaC)).statusCode).toBe(404);
    const j = (await o.ist('GET', `/api/sigorta/teklif/${t}`, sigortaC)).json();
    expect(j.kalemler[0].birim_maliyet_eur).toBeUndefined(); expect(j.kalemler[0].isin_niteligi).toBe('Onarım');
    // YG-1076: dosyada çalışan firmanın unvanı ve iş emri numarası sigorta portalına çıkmaz.
    const fu = `Gizli Onarım Firması ${Date.now()}`; const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-GZ${Date.now()}`, fu, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4)`, [`${d.dosyaNo}-ON09`, d.kimlik, f, o.K.ds]);
    { // YG-438: salt okunur dosya ayrıntısı; yalnız taraf olunan dosya, gönderilmiş teklif ve aşama tarihleri
      expect((await o.ist('GET', `/api/sigorta/dosya/${d.kimlik}`, baskaSigortaC)).statusCode).toBe(404);
      const sd = await o.ist('GET', `/api/sigorta/dosya/${d.kimlik}`, sigortaC); expect(sd.statusCode, sd.body).toBe(200);
      expect(sd.json().hasarNo).toMatch(/^H-/); expect(sd.json().teklifler.map((x: any) => x.kimlik)).toEqual([t]); { const as = sd.json().asamalar as { ad: string; tarih: string | null }[]; /* U6-Y05 (K42): yalnız dolu tarih satırları, sıra aynen */ const SIRA = ['İhbar', 'Keşif', 'Onarım Başlangıcı', 'Tahmini Teslim', 'Teslim']; expect(as[0]!.ad).toBe('İhbar'); expect(as.every((x) => x.tarih)).toBe(true); expect(as.map((x) => SIRA.indexOf(x.ad))).toEqual([...as.map((x) => SIRA.indexOf(x.ad))].sort((m, n) => m - n)); expect(as.map((x) => x.ad)).not.toContain('---'); }
      expect(sd.json().asamalar[0].tarih).toBeTruthy(); expect(sd.body).not.toContain('maliyet');
    }
    for (const u of ['/api/sigorta/ana', `/api/sigorta/teklif/${t}`, `/api/sigorta/dosya/${d.kimlik}`]) { const b = (await o.ist('GET', u, sigortaC)).body; expect(b).not.toContain(fu); expect(b).not.toContain('-ON09'); }
    // YG-1564 (T-YG1564): başlamış iş, ek bulguyla durdurma ve açık iş göstergeleri
    expect(await musteriGostergeleri(o.db, d.kimlik, [])).toMatchObject({ isBasladi: true, acikIs: true, ekBulgu: false, yasalBekleme: false });
    const ie = (await o.sup.query(`UPDATE is_emri SET statu = 'Durduruldu' WHERE is_emri_no = $1 RETURNING kimlik`, [`${d.dosyaNo}-ON09`])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO zamanlanmis_is (ad, anahtar) VALUES ('bld04', $1)`, [ie]);
    expect((await musteriGostergeleri(o.db, d.kimlik, [])).ekBulgu).toBe(true);
    await o.sup.query(`UPDATE is_emri SET statu = 'Aktif' WHERE kimlik = $1`, [ie]);
    expect((await o.ist('GET', '/api/sigorta/ana', await o.gir('ds'))).statusCode).toBe(403);
  });
  it('sigorta adına ihbar dosya açılmadan portalda görünür; başka sigortaya görünmez (YG-017)', async () => {
    const r = await o.ist('POST', '/api/ihbar', await o.gir('ds'), { kanal: 'Telefon', sahibiAdi: 'Sigorta', sahibiTuru: 'Sigorta Şirketi', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Bodrum', yatDurumu: 'Bağlı', ihtiyac: 'Hasar', sigortaci: 'Deneme Sigorta', hasarNo: 'H-017', yat: { adi: `Yat İhbar ${Date.now()}`, markaDiger: 'M', modelDiger: 'N', boy: 14, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, yatSahibi: { ad: 'Sahip', telefon: '+905550002222', eposta: `sahip017${Date.now()}@deneme.yatonet.local` }, cevaplar: {} });
    expect(r.statusCode).toBe(200); const no = r.json().talepNo;
    const k = (await o.ist('GET', '/api/sigorta/ana', sigortaC)).json().ihbarlar.find((x: any) => x.talepNo === no);
    expect(k).toMatchObject({ hasarNo: 'H-017', durum: 'İhbar Alındı' });
    expect((await o.ist('GET', '/api/sigorta/ana', baskaSigortaC)).json().ihbarlar.find((x: any) => x.talepNo === no)).toBeUndefined();
  });
  it('seçilen kalemler onaylanır, seçilmeyen onaylanmaz; sürüm uyuşmazlığı reddedilir; ikinci karar olmaz', async () => {
    const { t } = await dosyaVeTeklif();
    expect((await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, sigortaC, { siralar: [] })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, sigortaC, { siralar: [1], surum: 9 })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, baskaSigortaC, { siralar: [1] })).statusCode).toBe(404);
    const r = await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, sigortaC, { siralar: [1], surum: 1 });
    expect(r.json()).toMatchObject({ karar: 'Kısmi Onay', tutar: 150, onaylanmayan: 1, onaylayan: 'Sigorta Şirketi' }); // F2b: onaylayan taraf yanıtta
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Fiyat Teklifi Hazırla' AND nesne_kimligi = $1`, [t])).rows[0].n).toBe(1); // YG-455
    expect((await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, sigortaC, { siralar: [2] })).statusCode).toBe(409);
  });
  it('görevlendirmedeki yetki sınırını aşan portal kararı durur; talimat değişikliği kayda yetkili kaynak olarak düşer (YG-446)', async () => {
    const { d, t } = await dosyaVeTeklif();
    await o.sup.query(`INSERT INTO sigorta_gorevlendirme (talep_ref, sigortaci_adi, hasar_no, yetki_siniri_eur, kaydeden_ref) SELECT talep_ref, 'Deneme Sigorta', 'HS-Y', 100, $2 FROM dosya WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const r = await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, sigortaC, { siralar: [1] }); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('yetki sınırı');
    expect((await o.ist('POST', `/api/sigorta/dosya/${d.kimlik}/talimat-degisikligi`, baskaSigortaC, { metin: 'X' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/sigorta/dosya/${d.kimlik}/talimat-degisikligi`, sigortaC, { metin: 'Onarım yeri değişti' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT tur, kaynak_yetkili, ozgun_metin FROM talimat_kaydi WHERE dosya_ref = $1 ORDER BY kayit_zamani DESC LIMIT 1`, [d.kimlik])).rows[0]).toEqual({ tur: 'Talimat', kaynak_yetkili: true, ozgun_metin: 'Onarım yeri değişti' });
  });
  it('ek iş teklifinde 1. iş günü hatırlatma, 3. iş günü telefon görevi (YG-447)', async () => {
    const { d, t } = await dosyaVeTeklif();
    await o.sup.query(`UPDATE fiyat_teklifi SET teklif_turu = 'Ek Fiyat Teklifi', gonderim_zamani = now() - interval '10 days', sigorta_karar_son = now() + interval '5 days' WHERE kimlik = $1`, [t]);
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await sigortaSureIsle(o.db); await sigortaSureIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM sigorta_gonderim WHERE tur = 'BLD-72' AND nesne_kimligi = $1`, [t])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Sigorta Telefon Takibi' AND nesne_kimligi = $1`, [t])).rows[0].n).toBe(1);
  });
  it('süre dolmadan 24 saat kala tek hatırlatma; dolunca kalemler karşılanacak sayılır, onay kaydı ayrı; çerçevesizde süre işlemez', async () => {
    const { d, t } = await dosyaVeTeklif();
    await o.sup.query(`UPDATE fiyat_teklifi SET sigorta_karar_son = now() + interval '10 hours' WHERE kimlik = $1`, [t]);
    await sigortaSureIsle(o.db); await sigortaSureIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM sigorta_gonderim WHERE tur = 'BLD-72' AND nesne_kimligi = $1 AND durum = 'Gönderildi' AND otomatik` /* SDL-K1: şablon hatırlatma kendiliğinden gider, tek sefer */, [t])).rows[0].n).toBe(1);
    await o.sup.query(`UPDATE fiyat_teklifi SET sigorta_karar_son = now() - interval '1 minute' WHERE kimlik = $1`, [t]);
    await sigortaSureIsle(o.db);
    // SGT-1: kalemler sigortaca karşılanacak sayılır (YG-444) ama karar sigorta onayı olarak kaydedilmez (YG-162, YG-1494).
    expect((await o.sup.query(`SELECT karar FROM fiyat_teklifi WHERE kimlik = $1`, [t])).rows[0].karar).toBe('Süre Dolumu Kabulü');
    expect((await o.sup.query(`SELECT count(*)::int n FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu <> 'Onaylandı'`, [t])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT karar FROM sigorta_onayi WHERE teklif_ref = $1`, [t])).rows[0].karar).toBe('Süre Dolumu Kabulü');
    expect((await o.sup.query(`SELECT onay_kanali FROM sigorta_onayi WHERE teklif_ref = $1`, [t])).rows[0].onay_kanali).toBe('Çerçeve Sözleşme Süresi');
    const m73 = (await o.sup.query(`SELECT metin FROM sigorta_gonderim WHERE tur = 'BLD-73' AND nesne_kimligi = $1`, [t])).rows[0]?.metin as string; // YG-1505
    expect(m73).toContain('onarım planlamasına başlanmıştır'); expect(m73).not.toMatch(/süre(si)? dol/i);
    void d;
    const b = await dosyaVeTeklif();
    await o.sup.query(`UPDATE dosya_sigorta_kaydi SET cerceve_sozlesme_yok = true WHERE dosya_ref = $1`, [b.d.kimlik]);
    await o.sup.query(`UPDATE fiyat_teklifi SET sigorta_karar_son = now() - interval '1 minute' WHERE kimlik = $1`, [b.t]);
    await sigortaSureIsle(o.db);
    expect((await o.sup.query(`SELECT statu FROM fiyat_teklifi WHERE kimlik = $1`, [b.t])).rows[0].statu).toBe('Gönderildi');
  });
  it('görevlendirmede hasar no zorunlu; yalnız sigorta kullanıcısı', async () => {
    expect((await o.ist('POST', '/api/sigorta/gorevlendirme', sigortaC, { yatAdi: 'Y', konum: 'K', ozet: 'O' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sigorta/gorevlendirme', await o.gir('ds'), { hasarNo: 'H', yatAdi: 'Y', konum: 'K', ozet: 'O' })).statusCode).toBe(403);
    const r = await o.ist('POST', '/api/sigorta/gorevlendirme', sigortaC, { hasarNo: 'HS-1', yatAdi: 'Y', konum: 'K', ozet: 'O' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().talepNo).toMatch(/^LGM-/);
    // YG-446: yetki sınırı ve onay kanalı görevlendirmeyle kaydedilir; kullanıcı kapatma talebi Müşteri ve Paydaş Gelişim Uzmanına düşer.
    expect((await o.ist('POST', '/api/sigorta/gorevlendirme', sigortaC, { hasarNo: 'HS-2', yatAdi: 'Y', konum: 'K', ozet: 'O', onayKanali: 'Telefon' })).statusCode).toBe(400);
    const r2 = await o.ist('POST', '/api/sigorta/gorevlendirme', sigortaC, { hasarNo: 'HS-2', yatAdi: 'Y', konum: 'K', ozet: 'O', yetkili: 'Hasar Uzmanı', yetkiSiniri: 5000, onayKanali: 'Sözleşmede Tanımlı Kurumsal E-posta' }); expect(r2.statusCode, r2.body).toBe(200);
    expect((await o.sup.query(`SELECT yetki_siniri_eur::float y, onay_kanali FROM sigorta_gorevlendirme WHERE hasar_no = 'HS-2'`)).rows[0]).toEqual({ y: 5000, onay_kanali: 'Sözleşmede Tanımlı Kurumsal E-posta' });
    const s2 = (await o.sup.query(`SELECT kullanici_ref FROM sigorta_kullanici WHERE sigortaci_adi = 'Başka Sigorta'`)).rows[0].kullanici_ref;
    expect((await o.ist('POST', '/api/sigorta/kullanici-kapatma-talebi', sigortaC, { kullanici: s2, gerekce: 'Ayrıldı' })).statusCode).toBe(404);
    const s1 = (await o.sup.query(`SELECT kullanici_ref FROM sigorta_kullanici WHERE sigortaci_adi = 'Deneme Sigorta'`)).rows[0].kullanici_ref;
    expect((await o.ist('POST', '/api/sigorta/kullanici-kapatma-talebi', sigortaC, { kullanici: s1, gerekce: 'Görev değişikliği' })).statusCode).toBe(200);
    expect((await o.kart('Sigorta Kullanıcısı Kapatma Talebi', s1)).durum).toBe('Bekliyor');
  });
});

describe('Saha Koordinatörü zorunluluğu (YG-050)', () => {
  it('iki firma ve 5.000 EUR üstü işte gerekçe çıkar; K32 (U1-065): kart açılmaz, Dosya Sorumlusu yürütür (T-YG050)', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET oncelik = 'Normal' WHERE kimlik = $1`, [d.kimlik]);
    expect(await sahaSorumlusuGerekceleri(o.db, d.kimlik)).toEqual([]);
    for (const [n, b] of [['01', 3000], ['02', 2500]] as const) {
      const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-SS${n}${Date.now()}`, `Saha Firma ${n} ${Date.now()}`, o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, firma_bedeli_eur) VALUES ($1,'ON',$2,$3,'M','Boya','Aktif',$4,$5)`, [`${d.dosyaNo}-ON${n}`, d.kimlik, f, o.K.ds, b]);
    }
    expect(await sahaSorumlusuGerekceleri(o.db, d.kimlik)).toEqual(['Aynı Sahada Birden Fazla Firma', '5.000,00 EUR Üzerinde İş']);
    await sahaSorumlusuIhtiyacIsle(o.db); await sahaSorumlusuIhtiyacIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Saha Koordinatörü Ataması' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(0);
  });
});

describe('çerçevesiz sağlayıcı (YG-271, YG-1667)', () => {
  it('sözleşmeli kaynak yoksa can/çevre riskinde Teknik ve Operasyon Direktörü onayıyla çerçevesiz sağlayıcı çağrılır (T-YG271-CERCEVESIZ)', async () => {
    await o.sup.query(`UPDATE sistem_parametresi SET deger = 1 WHERE kod = 'sozlesme_kapisi'`);
    try {
      await o.sup.query(`UPDATE kurulus SET acil_musaitlik = false WHERE acil_hizmet_verir`);
      const d = await o.dosyaAc();
      await o.sup.query(`INSERT INTO acil_mudahale (dosya_ref, olay_turu, can_cevre_riski, tehlike, talimat_veren_ref) VALUES ($1,'Batma Riski',true,'Su alıyor',$2)`, [d.kimlik, o.K.opm]);
      const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref, ag_statusu, kayit_asamasi, acil_hizmet_verir, acil_musaitlik) VALUES ($1,'Sözleşmesiz Dalgıç','Çözüm Ortağı',$2,'Aktif','Onaylı',true,true) RETURNING kimlik`, [`S-CS${Date.now()}`, o.K.ds])).rows[0].kimlik;
      const c = await o.db.connect(); try { expect(await cagriGonder(c, d.kimlik, new Date())).toBeNull(); } finally { c.release(); }
      const k = await o.kart('Çerçevesiz Sağlayıcı Onayı', d.kimlik); expect(k).toBeDefined();
      expect((await o.karar(k.kimlik, 'tod', 'Onayla')).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT 1 FROM acil_gorev_cagrisi WHERE dosya_ref = $1 AND kurulus_ref = $2`, [d.kimlik, f])).rowCount).toBe(1);
    } finally { await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sozlesme_kapisi'`); await o.sup.query(`UPDATE kurulus SET acil_musaitlik = true WHERE acil_hizmet_verir`); }
  });
});


describe('katmanlı genişleme (YG-271)', () => {
  it('bölgede yanıt yoksa çağrı komşu → mobil ekip → ulusal sırasıyla geçer; başka bölgenin bölge kapsamlı sağlayıcısı çağrılmaz; gerekçe sistemce', async () => {
    await o.sup.query(`UPDATE kurulus SET acil_musaitlik = false WHERE acil_hizmet_verir`);
    try {
      const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET secilen_bolge = 'Bodrum' WHERE kimlik = $1`, [d.kimlik]);
      const firma = async (ad: string, kapsama: string, bolge: string | null) => { const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref, ag_statusu, kayit_asamasi, acil_hizmet_verir, acil_musaitlik) VALUES ($1,$2,'Çözüm Ortağı',$3,'Aktif','Onaylı',true,true) RETURNING kimlik`, [`S-K${Date.now()}${Math.random()}`.slice(0, 30), ad, o.K.opm])).rows[0].kimlik as string;
        await o.sup.query(`INSERT INTO brans_yetkinligi (kurulus_ref, ana_brans, kapsama, bolge, durum) VALUES ($1,'MAKINE-01',$2,$3,'Aktif')`, [f, kapsama, bolge]); return f; };
      const uzak = await firma('Başka Bölge', 'Bölge', 'Antalya'); const ulusal = await firma('Ulusal Ekip', 'Ulusal', null); const mobil = await firma('Mobil Ekip', 'Mobil Ekip', null);
      const c = await o.db.connect();
      try {
        const yanitsiz = () => c.query(`UPDATE acil_gorev_cagrisi SET durum = 'Yanıtsız' WHERE dosya_ref = $1 AND durum = 'Gönderildi'`, [d.kimlik]);
        await cagriGonder(c, d.kimlik, new Date()); await yanitsiz(); await cagriGonder(c, d.kimlik, new Date()); await yanitsiz(); expect(await cagriGonder(c, d.kimlik, new Date())).toBeNull();
      } finally { c.release(); }
      const l = (await o.sup.query(`SELECT kurulus_ref, katman, genisleme_gerekcesi FROM acil_gorev_cagrisi WHERE dosya_ref = $1 ORDER BY gonderim, cagri_no`, [d.kimlik])).rows;
      expect(l.map((x) => x.kurulus_ref)).toEqual([mobil, ulusal]); expect(l.map((x) => x.katman)).toEqual(['Mobil Ekip', 'Ulusal']);
      expect(l.every((x) => x.genisleme_gerekcesi === 'Bölgede yanıt yok')).toBe(true); expect(l.some((x) => x.kurulus_ref === uzak)).toBe(false);
    } finally { await o.sup.query(`UPDATE kurulus SET acil_musaitlik = true WHERE acil_hizmet_verir`); }
  });
});

describe('operasyon haritasında sigorta görünürlüğü (YG-439)', () => {
  it('sigorta kullanıcısı haritada yalnız kendi şirketinin dosyalarını sayar; Dosya Sorumlusu adı dış kullanıcıya gitmez (T-YG439)', async () => {
    const say = async (c: string) => ((await o.ist('GET', '/api/dosya-haritasi', c)).json().bolgeler as { devamEden: number }[]).reduce((a, x) => a + x.devamEden, 0);
    const [a0, b0] = [await say(sigortaC), await say(baskaSigortaC)];
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET statu = 'Aktif' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi) VALUES ($1,'Deneme Sigorta') ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = 'Deneme Sigorta'`, [d.kimlik]);
    expect(await say(sigortaC)).toBe(a0 + 1); expect(await say(baskaSigortaC)).toBe(b0);
    expect(((await o.ist('GET', '/api/dosya-haritasi', sigortaC)).json().dosyalar as { sorumlu: string | null }[]).every((x) => x.sorumlu === null)).toBe(true);
    // DNT12-K2 (CEO 23.12.2026, A): altlık (kıyı çizgisi) Sigorta kullanıcısına açık; firma katmanı iç role kalır.
    const al = await o.ist('GET', '/api/harita/altlik', sigortaC); expect(al.statusCode).toBe(200); expect(al.json().halkalar.length).toBeGreaterThan(10);
    expect((await o.ist('GET', '/api/firma-haritasi', sigortaC)).statusCode).toBe(404);
  });
});
