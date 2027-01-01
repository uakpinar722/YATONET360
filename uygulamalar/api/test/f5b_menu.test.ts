// F5b (CEO 27.12.2026, hepsi A): menü sadeleşti, tedarikçi ve eksper tek ekran.
// M1 Nöbet ve Acil yalnız nöbet rotasında ve Operasyon Müdüründe; M2 rollerin birleşiminde sol menü en çok 10 öğe; M3 CEO'da Diğer İşlerim Bugün içinde;
// M4 Sözleşme Şartları ve Karne Parametreleri Sistem Ayarları altında; D1 tedarikçi Ana Sayfa ile Siparişler tek ekran; D2 Sigorta Eksperinin kendi ekranı ve
// yalnız kendi dosyalarını döndüren uç (/eksper/ana dosyalar). Menü web/src/menuKurgusu.ts'ten, izinler başlangıç yetki matrisinden (kurulum.ts) okunur.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MENU_SINIRI, NOBET_MENU_ROLLERI, lgmMenusu, type MenuGirdisi } from '../../web/src/menuKurgusu.js';
import { IC_ROLLER } from '../araclar/kilavuz.js';
import { IZINLER, kademeBul } from '../araclar/kurulum.js';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

const oku = (f: string) => readFileSync(new URL(`../../web/src/${f}`, import.meta.url), 'utf8');
type Atama = [rol: string, tur: string];
const girdi = (l: Atama[], vekalet: string[] = []): MenuGirdisi => ({
  roller: l.map(([r, t]) => ({ rol_adi: r, kademe: kademeBul(r), atama_turu: t })),
  izinler: [...new Set(IZINLER.filter(([r]) => l.some(([x]) => x === r) || vekalet.includes(r)).map(([, i]) => i))],
  vekaletRolleri: vekalet,
});
const tek = (r: string) => lgmMenusu(girdi([[r, 'Asıl']]));
const s = (l: { s: string }[]) => l.map((x) => x.s);

describe('F5-M1: Nöbet ve Acil sol menüde yalnız nöbet rotasında ve Operasyon Müdüründe', () => {
  it('rota rolleri ve Operasyon Müdürü sol menüde görür; diğer roller sayfaya Diğer Sayfalarım ve Bildir menüsünden ulaşır', () => {
    expect([...NOBET_MENU_ROLLERI].sort()).toEqual(['Bilgi İşlem Uzmanı', 'Dosya Sorumlusu', 'Operasyon Müdürü', 'Teknik Uzman', 'Ticari İşler Direktörü']);
    // Web nöbet rotası (Ticari.tsx NOBET_ROTA_ROLLERI) menü listesinin Operasyon Müdürü dışındaki kısmıyla aynıdır.
    const rota = /const NOBET_ROTA_ROLLERI = \[([^\]]*)\]/.exec(oku('Ticari.tsx'))![1]!.split(',').map((x) => x.trim().slice(1, -1));
    expect([...rota, 'Operasyon Müdürü'].sort()).toEqual([...NOBET_MENU_ROLLERI].sort());
    for (const r of IC_ROLLER) {
      const m = tek(r);
      if (NOBET_MENU_ROLLERI.includes(r)) expect(s(m.ana), r).toContain('nobet');
      else { expect(s(m.ana), r).not.toContain('nobet'); expect(s(m.idari), r).toContain('nobet'); }
    }
    // İkiz görevle rota rolü taşıyan kişide sol menüde kalır.
    expect(s(lgmMenusu(girdi([['Teknik ve Operasyon Direktörü', 'Asıl'], ['Teknik Uzman', 'İkiz Görev']])).ana)).toContain('nobet');
    // Nöbetçinin kim olduğu herkes için üst çubuktaki Bildir menüsünden tek dokunuş uzaklıkta.
    expect(oku('Panel.tsx')).toMatch(/git\('nobet'\);[^\n]*Nöbetçiye Ulaş/);
  });
});

describe('F5-M2: rollerin birleşiminde sol menü en çok 10 öğe', () => {
  it('her iki ve üç rollü birleşimde sol menü ≤ 10; hiçbir sayfa kaybolmaz, çift yok, Bugün ilk sırada kalır', () => {
    const kontrol = (g: MenuGirdisi, ad: string) => {
      const m = lgmMenusu(g);
      expect(m.ana.length, ad).toBeLessThanOrEqual(MENU_SINIRI);
      expect(s(m.ana), ad).toContain('ana');
      const hepsi = [...s(m.ana), ...s(m.idari)];
      expect(new Set(hepsi).size, `${ad}: çift öğe`).toBe(hepsi.length);
      // Birleşimdeki her rolün tek başına erişebildiği her sayfa birleşimde de erişilebilir (sol menüde ya da Diğer Sayfalarım'da).
      for (const r of g.roller) for (const x of [...s(tek(r.rol_adi).ana), ...s(tek(r.rol_adi).idari)]) expect(hepsi, `${ad}: ${x}`).toContain(x);
      return m;
    };
    let asan = 0;
    for (const a of IC_ROLLER) for (const b of IC_ROLLER) if (a !== b) {
      const m = kontrol(girdi([[a, 'Asıl'], [b, 'İkiz Görev']]), `${a} + ${b}`);
      // Asıl rolün kendi sol menüsü (≤ 10) birleşimde aynen kalır; inen öğeler ikiz rolündür.
      expect(s(m.ana), `${a} + ${b}`).toEqual(expect.arrayContaining(s(tek(a).ana)));
      if (s(tek(a).ana).length + s(tek(b).ana).filter((x) => !s(tek(a).ana).includes(x)).length > MENU_SINIRI) asan++;
    }
    expect(asan, 'sınırı aşan birleşim bulunmalı (kural gerçekten çalışıyor)').toBeGreaterThan(0);
    for (let i = 0; i < IC_ROLLER.length; i++) for (let j = i + 1; j < IC_ROLLER.length; j++) for (let k = j + 1; k < IC_ROLLER.length; k++) {
      kontrol(girdi([[IC_ROLLER[i]!, 'Asıl'], [IC_ROLLER[j]!, 'İkiz Görev'], [IC_ROLLER[k]!, 'İkiz Görev']]), `${IC_ROLLER[i]} + ${IC_ROLLER[j]} + ${IC_ROLLER[k]}`);
    }
  });

  it('ROL-1 ikiz dağıtımı: Ticari İşler Direktörü + dört ikiz rolde kendi on öğesi kalır, ikiz rolün izinle gelen sayfaları Diğer Sayfalarım\'a iner', () => {
    const g = girdi([['Ticari İşler Direktörü', 'Asıl'], ['Bilgi İşlem Uzmanı', 'İkiz Görev'], ['İdari İşler Uzmanı', 'İkiz Görev'], ['Tedarik Uzmanı', 'İkiz Görev'], ['Kalite Uzmanı', 'İkiz Görev']]);
    const m = lgmMenusu(g);
    expect(m.ana).toHaveLength(MENU_SINIRI);
    expect(s(m.ana).sort()).toEqual(s(tek('Ticari İşler Direktörü').ana).sort());
    expect(s(m.idari)).toEqual(expect.arrayContaining(['erisimrol', 'roller']));
    // Vekâlet rolü en son önceliktedir: asıl ve ikiz öğeleri yerinden itmez.
    const v = lgmMenusu(girdi([['Teknik ve Operasyon Direktörü', 'Asıl'], ['Teknik Uzman', 'İkiz Görev'], ['Saha Koordinatörü', 'İkiz Görev']], ['Operasyon Müdürü', 'Teknik Müdür']));
    expect(v.ana.length).toBeLessThanOrEqual(MENU_SINIRI);
    expect(s(v.ana)).toEqual(expect.arrayContaining(s(tek('Teknik ve Operasyon Direktörü').ana)));
  });
});

describe('F5-M3: CEO Diğer İşlerim Bugün sayfasında', () => {
  it('menü öğesi kalktı, içerik Bugün altında kapalı bölüm; eski ceodiger bağlantısı çalışır', () => {
    for (const r of IC_ROLLER) expect([...s(tek(r).ana), ...s(tek(r).idari)], r).not.toContain('ceodiger');
    const p = oku('Panel.tsx');
    expect(p).toMatch(/<KapaliBolum b="Diğer İşlerim"[^\n]*<Bugun [^\n]*diger \/><\/KapaliBolum>/);
    expect(p).toMatch(/\n    ceodiger: <Bugun [^\n]*diger \/>/);
    // Aynı sayfada iki Bugün bölümü: Diğer İşlerim bölüm kimlikleri ekli, yükselen çağrı bir kez.
    const b = oku('Bugun.tsx');
    expect(b).toContain(`const sid = (x: string) => (diger ? x.replace('bugun-', 'bugun-diger-') : x);`);
    expect(b).toContain(`...(!aranan && lgm && !diger ? [{ anahtar: 'cagri', n: ust.cagri ?? 0, el: <YukselenCagri varsa={bildir('cagri')} /> }] : [])`); // İş 7: çağrı Sıradaki İşlerim acil satırı; Diğer İşlerim'de yok
  });
});

describe('F5-M4: Sözleşme Şartları ve Karne Parametreleri Sistem Ayarları altında', () => {
  it('sol menüde yok; Sistem Ayarlarına erişen rolde Diğer Sayfalarım\'da da yok, bölüm olarak sayfadadır; erişim değişmedi', () => {
    for (const r of IC_ROLLER) { const m = tek(r); expect(s(m.ana), r).not.toContain('sozsure'); expect(s(m.ana), r).not.toContain('karnepar'); }
    for (const r of ['Müşteri ve Paydaş Gelişim Uzmanı', 'Ticari İşler Direktörü']) { const m = tek(r); expect(s(m.idari), r).not.toContain('sozsure'); expect([...s(m.ana), ...s(m.idari)], r).toContain('ayarlar'); }
    expect([...s(tek('Teknik ve Operasyon Direktörü').ana), ...s(tek('Teknik ve Operasyon Direktörü').idari)]).toEqual(expect.arrayContaining(['ayarlar']));
    expect(s(tek('Teknik ve Operasyon Direktörü').idari)).not.toContain('karnepar');
    // Bugün iki sayfanın erişim rolleri (Müşteri ve Paydaş Gelişim Uzmanı, Ticari İşler Direktörü; Teknik ve Operasyon Direktörü) Sistem Ayarlarına da erişir;
    // erişimi olmayan bir rol eklenirse sayfa kendiliğinden Diğer Sayfalarım'a iner (menuKurgusu.ts ayarAlti).
    const t = oku('Ticari.tsx');
    expect(t).toContain(`{ b: 'Sözleşme Şartları', el: <SozlesmeSureleri />, roller: [MPG, TID] }`);
    expect(t).toContain(`{ b: 'Karne Parametreleri', el: <KarneParametreleri />, roller: [TOD] }`);
    const p = oku('Panel.tsx'); expect(p).toMatch(/\n    karnepar: <KarneParametreleri \/>/); expect(p).toMatch(/\n    sozsure: <SozlesmeSureleri \/>/);
  });
});

describe('F5-D1: tedarikçi Ana Sayfa ile Siparişler tek ekran (statik)', () => {
  it('Siparişler ve Teklifler menü öğesi yok; ana ekranda sıra kabul, sevk, teklif; düğme adları aynı; eski bağlantılar çalışır', () => {
    const p = oku('Panel.tsx');
    expect(p).not.toMatch(/s: 'tedsiparis' as Sayfa/); expect(p).not.toMatch(/s: 'tedteklif' as Sayfa/);
    expect(p).toMatch(/\n    tedsiparis: <TedarikciAna /); expect(p).toMatch(/\n    tedteklif: <TedarikciAna /);
    const t = oku('Portallar.tsx'); const a = t.slice(t.indexOf('// F5-D1 (CEO 27.12.2026, A)'), t.indexOf('interface TesisTalep {'));
    const sira = ['Kabulünüzü Bekleyen Siparişler', 'Sevk Bekleyen Siparişler', 'Teklif Talepleri', 'Fatura Bekleyen Siparişler'].map((x) => a.indexOf(`<Blok baslik="${x}">`));
    expect(sira.every((x) => x > 0)).toBe(true); expect([...sira].sort((x, y) => x - y)).toEqual(sira);
    expect(a).toContain('Şu an yapmanız gereken bir iş yok.');
    for (const d of ['>Siparişi Kabul Ediyorum<', '>Sevk Bildir<', '>Teklifi Gönder<', '>Fatura Gönder<']) expect(t, d).toContain(d);
  });
});

// ── Uç doğrulaması: tedarikçi portalı ve eksperin kendi dosyaları ──
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', ty: 'Teknik Müdür', sc: 'Paydaş Yönetimi Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_f5b', KADRO); }, 180_000);
afterAll(async () => { await o?.kapat(); });

const giris = async (ep: string) => {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } }));
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
};
/** Dosya Sorumlusu eksperi dosyaya ekler (davetle hesap açılır); ilk giriş adımları tamamlanmış sayılır. */
const eksperEkle = async (ep: string, dosya: string) => {
  const r = await o.ist('POST', `/api/dosya/${dosya}/eksper`, await o.gir('ds'), { ad: ep.split('@')[0], eposta: ep, unvan: 'F5b Ekspertiz' }); expect(r.statusCode, r.body).toBe(200);
  const h = (await o.sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = (SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $2), izin_adimi_zamani = now() WHERE e_posta = $1 RETURNING kimlik`, [ep, o.K.ds])).rows[0].kimlik;
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [h, aydinlatmaKodu('Sigorta Şirketi / Eksper')]);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [h]);
  await o.sup.query(`UPDATE davet SET kullanildi = now() WHERE kullanici_ref = $1`, [h]).catch(() => {});
  return giris(ep);
};

describe('F5-D2: Sigorta Eksperinin kendi ekranı', () => {
  it('/eksper/ana yalnız eksperin kendi dosyalarını aşamasıyla döner; başka eksper, sigorta şirketi kullanıcısı ve LGM rolü göremez', async () => {
    const d1 = await o.dosyaAc(); const d2 = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = ANY($1)`, [[d1.kimlik, d2.kimlik], o.K.ds]);
    const e1 = await eksperEkle('f5b-eksper1@deneme.yatonet.local', d1.kimlik);
    const e2 = await eksperEkle('f5b-eksper2@deneme.yatonet.local', d2.kimlik);
    const beklenen = async (id: string) => (await o.sup.query(`SELECT CASE WHEN statu IN ('Kapalı', 'Teknik Kapalı') THEN 'Tamamlandı' WHEN statu = 'Açılış Kontrolünde' THEN 'Açılış' ELSE asama END a FROM dosya WHERE kimlik = $1`, [id])).rows[0].a;
    const a1 = (await o.ist('GET', '/api/eksper/ana', e1)).json();
    expect(a1.eksper).toBe(true);
    expect(a1.dosyalar).toEqual([{ kimlik: d1.kimlik, dosya_no: d1.dosyaNo, yat: expect.any(String), hasar_no: null, asama: await beklenen(d1.kimlik) }]);
    expect(JSON.stringify(a1.dosyalar)).not.toContain(d2.kimlik);
    expect((await o.ist('GET', '/api/eksper/ana', e2)).json().dosyalar.map((x: { kimlik: string }) => x.kimlik)).toEqual([d2.kimlik]);
    // Aşama değişince listede güncel aşama; kapanan dosya "Tamamlandı" yazar.
    await o.sup.query(`UPDATE dosya SET asama = 'Teklif' WHERE kimlik = $1`, [d1.kimlik]);
    if ((await o.sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d1.kimlik])).rows[0].statu === 'Aktif') expect((await o.ist('GET', '/api/eksper/ana', e1)).json().dosyalar[0].asama).toBe('Teklif');
    // Eksper dosyadan çıkarılınca (taraf pasif) dosya listeden düşer.
    await o.sup.query(`UPDATE dosya_tarafi SET aktif = false WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper'`, [d2.kimlik]);
    expect((await o.ist('GET', '/api/eksper/ana', e2)).json().dosyalar).toEqual([]);
    // LGM rolü ve sigorta şirketi kullanıcısı eksper yanıtı almaz.
    expect((await o.ist('GET', '/api/eksper/ana', await o.gir('ds'))).json()).toEqual({});
    const oz = await parolaOzetle(PAROLA); const ep = 'f5b-sigorta@deneme.yatonet.local';
    const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Dış Kullanıcı','Sigorta Şirketi / Eksper','F5b Sigorta',$1,$1,$2,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [ep, oz])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Sigorta Şirketi Kullanıcısı'`, [k]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [k, aydinlatmaKodu('Sigorta Şirketi / Eksper')]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [k]);
    await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'F5b Sigorta')`, [k]);
    const sg = await giris(ep);
    expect((await o.ist('GET', '/api/eksper/ana', sg)).json()).toEqual({});
    expect((await o.ist('GET', '/api/sigorta/ana', sg)).json().sirketli).toBe(true); // şirket kullanıcısı kendi (değişmeyen) ekranında kalır
    expect((await o.ist('GET', '/api/sigorta/ana', e1)).json().sirketli).toBe(false);
  });

  it('web: eksper ekranı ayrı bileşen; kılavuzdaki düğme adları ve Parça İncelemesi bölümü korunur; sigorta şirketi ekranı aynı kalır', () => {
    const e = oku('Eksper.tsx'); const a = e.slice(e.indexOf('export function EksperAna'), e.indexOf('type DosyaEksper'));
    // K27 (CEO 01.01.2027): eksper ana ekranı dört bölüm (Sıradaki İşiniz, Dosyalarım, Destek); teklif, parça ve davet Sıradaki İşiniz listesinde, ekspertiz raporu dosya ayrıntısından yüklenir.
    expect(a).toContain('<SiradakiIsiniz ');
    for (const x of ["dugme: 'Teklifi İncele'", '<Bolum b="Parça İncelemesi" />', '>İnceleme Randevusu Talep Et<', '<Bolum b="Yanıt Bekleyen Davetler" />', 'Ekspertiz Raporu', '>Raporu Gönder<', '<DosyaListesi id="ek-dosyalar"']) expect(a, x).toContain(x);
    const sira = ['<SiradakiIsiniz ', '<Bolum b="Parça İncelemesi" />', '<Bolum b="Yanıt Bekleyen Davetler" />', '<DosyaListesi id="ek-dosyalar"'].map((x) => a.indexOf(x));
    expect(sira.every((x) => x > 0)).toBe(true); expect([...sira].sort((x, y) => x - y)).toEqual(sira);
    expect(a).not.toMatch(/SigortaIhbar|SigortaTalimat|SigortaMutabakat|SigortaKartela|DosyaHaritasi/); // şirket bölümleri eksper ekranında yok
    const t = oku('Ticari.tsx');
    expect(t).toContain('if (!sirket) return <EksperAna adSoyad={ben.adSoyad} dosyalar={v.dosyalar} bekleyen={v.bekleyen} teklifAc={setTk} />;');
    for (const x of ['{sirket && <SigortaMutabakat />}', '{sirket && <SigortaKartela />}', '<DosyaHaritasi ic={false} />']) expect(t, x).toContain(x);
  });
});

describe('F5-D1: tedarikçi portal ucu', () => {
  it('ana ekran verisi tek uçtan (kabul bekleyen sipariş, teklif talebi); tedarikçi dışı kullanıcı alamaz', async () => {
    const f = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'F5b Parça AŞ', rol: 'Tedarikçi' })).json().kimlik as string; await o.agaKabul(f);
    const oz = await parolaOzetle(PAROLA); const ep = 'f5b-ted@deneme.yatonet.local';
    const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Dış Kullanıcı','Tedarikçi','F5b Tedarikçi',$1,$1,$2,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [ep, oz])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Tedarikçi Kullanıcısı'`, [k]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan','KVKK-04',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-04')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [k]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [k]);
    await o.ist('POST', `/api/firma/${f}/kullanici`, await o.gir('fym'), { kullanici: k });
    const ted = await giris(ep);
    const a = await o.ist('GET', '/api/tedarikci-portal/ana', ted); expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({ siparisler: [], talepler: [], faturalar: [] });
    expect((await o.ist('GET', '/api/tedarikci-portal/ana', await o.gir('ds'))).statusCode).not.toBe(200);
  });
});
