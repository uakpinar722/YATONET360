// R01 düzeltme (CEO 22.12.2026 denetim, DNT-195…DNT-208): göç 0657_r01_duzeltme, 0646 düzeltmeleri ve metin taramaları.
// Kanıt testleri denetimin geçici dosyasından (zz_r01_denetim.test.ts) alınıp beklentileri düzeltilmiş davranışa çevrildi.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gocDogrula, IZINLER, sablonSahibi } from '../araclar/kurulum.js';
import { KOK } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

const K = join(KOK, 'veritabani', 'gocler');
const G = '0657_r01_duzeltme.sql';
const goc = (f: string) => readFileSync(join(K, f), 'utf8');
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tm: 'Teknik Müdür', kk: 'Kalite Uzmanı', kk2: 'Kalite Uzmanı', hrd: 'Hukuk, Risk ve Uyum Direktörü', ss: 'Saha Koordinatörü', tid: 'Ticari İşler Direktörü', spd: 'Strateji ve Paydaş İlişkileri Direktörü' };
const ESKI_KOK = /(Bilgi Teknolojileri ve Firma|BT ve Firma Yönetimi|Firma Yönetimi|Risk ve Kalite Direktör|Hukuk ve Uyum Direktör|Strateji ve Kurumsal|Muhasebe ve Finans (Müdür|Yönetici|Sorumlu)|İnsan Kaynakları (Müdür|Sorumlu)|İdari İşler (Müdür|Sorumlu)|Bilgi İşlem (Müdür|Destek)|Sistem Yönetici|Sicil Sorumlu|Kalite (Müdür|Yönetici|Kontrolör)|İSG Sorumlu|İç Denetim Müdür|İç Denetçi|Müşteri ve Paydaş İlişkileri Müdür|Operasyon (Müdür Yardımcı|Yönetici)|Teknik (Müdür Yardımcı|Yönetici)|Saha Sorumlu|Tedarik (Yönetimi|Müdür|Yönetici|Sorumlu))/;
let o: Ortam;
const rolId = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const uygula = () => o.sup.query(goc(G));
beforeAll(async () => { o = await ortamKur('yatonet360_test_r01duz', KADRO); }, 180_000);
afterAll(async () => { await o?.kapat(); });

describe('DNT-195: adı değişen kart türleri', () => {
  it('R01 öncesi açılmış "Saha Sorumlusu Talebi" kartı 0657 ile yeni türe geçer; onay talebi uygular, atama görevi açılır ve dosya kilitlenmez', async () => {
    const d = await o.dosyaAc({}, {}); const c = await o.gir('opm');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/saha-sorumlusu-talebi`, c, { gerekce: 'Yerinde koordinasyon' })).statusCode).toBe(200);
    const k = await o.kart('Saha Koordinatörü Talebi', d.kimlik);
    await o.sup.query(`UPDATE is_karti SET tur = 'Saha Sorumlusu Talebi', baslik = replace(baslik, 'Saha Koordinatörü', 'Saha Sorumlusu') WHERE kimlik = $1`, [k.kimlik]); // R01 öncesi kart (demo: LGM-2026-12-0160)
    await uygula();
    expect((await o.sup.query(`SELECT tur, baslik FROM is_karti WHERE kimlik = $1`, [k.kimlik])).rows[0]).toMatchObject({ tur: 'Saha Koordinatörü Talebi', baslik: expect.stringContaining('Saha Koordinatörü') });
    const r = await o.karar(k.kimlik, 'tm', 'Onayla'); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM saha_sorumlusu_talebi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].durum).not.toBe('Bekliyor');
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Saha Koordinatörü Ataması' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(1);
  });
  it('kapanmış eski türlü kart geçmiş olarak eski adla kalır', async () => {
    const k = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_rol_ref, durum) VALUES ('Kalite Kontrolör Ataması', 'islem', 'Eski', $1, 'Tamamlandı') RETURNING kimlik`, [await rolId('Kalite Uzmanı')])).rows[0].kimlik;
    await uygula();
    expect((await o.sup.query(`SELECT tur FROM is_karti WHERE kimlik = $1`, [k])).rows[0].tur).toBe('Kalite Kontrolör Ataması');
  });
});

describe('DNT-196, DNT-208: göç yolunda izin seti sıfırdan kurulumla aynıdır', () => {
  it('sıfırdan kurulumda iç rollerin izinleri IZINLER listesidir; uzmanda dosya atama izni yoktur', async () => {
    const l = (await o.sup.query(`SELECT r.rol_adi || ' :: ' || i.izin x FROM rol_izni i JOIN rol r ON r.kimlik = i.rol_ref WHERE r.kullanici_gruplari = 'LGM İç Rolü' AND r.rol_durumu = 'Aktif'`)).rows.map((x) => x.x as string);
    expect(new Set(l)).toEqual(new Set(IZINLER.map(([r, i]) => `${r} :: ${i}`)));
  });
  it('R01 öncesi kurulumda müdürün atama izni 0646 ile uzmana geçer; 0657 bu farkı kapatır ve izin seti IZINLER ile aynı olur', async () => {
    const izinler = async () => new Set((await o.sup.query(`SELECT r.rol_adi || ' :: ' || i.izin x FROM rol_izni i JOIN rol r ON r.kimlik = i.rol_ref WHERE r.kullanici_gruplari = 'LGM İç Rolü' AND r.rol_durumu = 'Aktif'`)).rows.map((x) => x.x as string));
    const once = await izinler();
    await o.sup.query('BEGIN');
    try {
      // R00 kurulumundaki iki müdür ve atama izinleri (0645'te durmuş kurulumun karşılığı).
      await o.sup.query(`INSERT INTO rol (kimlik, rol_adi, rol_sahibi_birim, kademe, kullanici_gruplari, katalog_rolu) VALUES ('ROL-901', 'Kalite Müdürü', 'Kalite Müdürlüğü', 'Müdür', 'LGM İç Rolü', true), ('ROL-902', 'Tedarik Yönetimi Müdürü', 'Tedarik Yönetimi Müdürlüğü', 'Müdür', 'LGM İç Rolü', true)`);
      await o.sup.query(`INSERT INTO rol_izni (rol_ref, izin) VALUES ('ROL-901', 'dosya.ata.kalite'), ('ROL-902', 'dosya.ata.tedarik'), ('ROL-901', 'dosya.tum')`);
      await o.sup.query(goc('0646_org_r01.sql'));
      const ara = await izinler();
      expect(ara.has('Kalite Uzmanı :: dosya.ata.kalite') && ara.has('Tedarik Uzmanı :: dosya.ata.tedarik')).toBe(true); // DNT-196 kusuru
      await o.sup.query(goc(G)); await gocDogrula(o.sup as never, K, G);
      expect(await izinler()).toEqual(once);
      expect(once).toEqual(new Set(IZINLER.map(([r, i]) => `${r} :: ${i}`)));
    } finally { await o.sup.query('ROLLBACK'); }
  });
  it('atama izni olmayan Kalite Uzmanı başka bir uzmanı dosyaya atayamaz (403)', async () => {
    const d = await o.dosyaAc({}, {});
    expect((await o.ata(d.kimlik, 'kk2', 'Kalite Uzmanı', 'kk')).statusCode).toBe(403);
  });
});

describe('DNT-197, DNT-198, DNT-200: tanım metinleri ve yetkili roller', () => {
  it('Durum Sözlüğünde eski rol kökü yok; hazırlık durumlarının yetkili rolü Uzman (iç denetim Risk Uzmanı)', async () => {
    const l = (await o.sup.query(`SELECT kayit_turu, durum, concat_ws(' | ', is_anlami, giris_kosulu, cikis_kosulu, otomatik_bildirim, yetkili_rol) m FROM durum_sozlugu`)).rows;
    expect(l.filter((x) => ESKI_KOK.test(x.m)).map((x) => `${x.kayit_turu}/${x.durum}`)).toEqual([]);
    const y = Object.fromEntries((await o.sup.query(`SELECT kayit_turu || '/' || durum k, yetkili_rol FROM durum_sozlugu WHERE (kayit_turu, durum) IN (('ic_denetim','Açık'),('tedarik_siparisi','Onay Bekliyor'),('sozlesme_kaydi','Taslak'),('degisiklik_bileti','Onayda'),('uygunsuzluk','İşlemde'),('dosya_performans','Onaylandı'))`)).rows.map((x) => [x.k, x.yetkili_rol]));
    expect(y).toMatchObject({ 'ic_denetim/Açık': 'Risk Uzmanı', 'tedarik_siparisi/Onay Bekliyor': 'Tedarik Uzmanı', 'sozlesme_kaydi/Taslak': 'Paydaş Yönetimi Uzmanı', 'degisiklik_bileti/Onayda': 'Bilgi İşlem Uzmanı', 'uygunsuzluk/İşlemde': 'Kalite Uzmanı' });
    expect(y['dosya_performans/Onaylandı']).toBe('Hukuk, Risk ve Uyum Direktörü'); // onay durumu Direktörde kalır
    const g = (await o.sup.query(`SELECT giris_kosulu FROM durum_sozlugu WHERE kayit_turu = 'ic_denetim' AND durum = 'Açık'`)).rows[0].giris_kosulu as string;
    expect(g).toMatch(/^Risk Uzmanı süreç/); expect(g).not.toMatch(/Risk Uzmanı veya Risk Uzmanı/);
  });
  it('form, entegrasyon, toplantı, harita ve parametre metinlerinde eski rol yok; süreç sahibi Direktör', async () => {
    const m = (await o.sup.query(`SELECT concat_ws(' | ', (SELECT string_agg(concat_ws(' ', dolduran, goren, onaylayan), ' ') FROM form_katalogu), (SELECT string_agg(concat_ws(' ', kayit_sahibi, hata_sorumlusu), ' ') FROM entegrasyon_tanimi),
      (SELECT string_agg(katilimcilar, ' ') FROM toplanti_katalogu), (SELECT string_agg(firma_adi_gorunur, ' ') FROM harita_katmani), (SELECT string_agg(aciklama, ' ') FROM sistem_parametresi)) m`)).rows[0].m as string;
    expect(m.match(ESKI_KOK)).toBeNull();
    expect((await o.sup.query(`SELECT ad, kayit_sahibi FROM entegrasyon_tanimi WHERE ad IN ('Banka', 'WhatsApp', 'KEP ve e-İmza') ORDER BY ad`)).rows).toEqual([
      { ad: 'Banka', kayit_sahibi: 'Ticari İşler Direktörü' }, { ad: 'KEP ve e-İmza', kayit_sahibi: 'Hukuk, Risk ve Uyum Direktörü' }, { ad: 'WhatsApp', kayit_sahibi: 'Strateji ve Paydaş İlişkileri Direktörü' }]);
    expect((await o.sup.query(`SELECT dolduran FROM form_katalogu WHERE kod = 'FR-KLT-004'`)).rows[0].dolduran).toBe('Kalite Uzmanı');
  });
  it('0657 ikinci kez uygulanınca hiçbir tanım satırı değişmez', async () => {
    const ozet = async () => (await o.sup.query(`SELECT md5(string_agg(d::text, '' ORDER BY kayit_turu, durum)) FROM durum_sozlugu d`)).rows[0].md5 as string;
    const a = await ozet(); await uygula(); expect(await ozet()).toBe(a);
  });
});

describe('DNT-199: metin kütüphanesinin sahibi', () => {
  it('sütun varsayılanı Ticari İşler Direktörü; kapalı rol sahibi yok; firma ve sicil metinleri Strateji ve Paydaş İlişkileri Direktöründe', async () => {
    const v = (await o.sup.query(`SELECT column_default d FROM information_schema.columns WHERE table_name = 'sablon_metni' AND column_name = 'sahip_rol'`)).rows[0].d;
    expect(v).toContain('Ticari İşler Direktörü');
    const n = (await o.sup.query(`SELECT count(*) FILTER (WHERE sahip_rol = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü')::int eski, count(*)::int top FROM sablon_metni`)).rows[0];
    expect(n.eski).toBe(0); expect(n.top).toBeGreaterThan(100);
    const s = Object.fromEntries((await o.sup.query(`SELECT DISTINCT kod, sahip_rol FROM sablon_metni WHERE kod IN ('BLD-103', 'BLD-10', 'BLD-93', 'M1')`)).rows.map((x) => [x.kod, x.sahip_rol]));
    expect(s).toEqual({ 'BLD-103': 'Strateji ve Paydaş İlişkileri Direktörü', 'BLD-10': 'Ticari İşler Direktörü', 'BLD-93': 'Ticari İşler Direktörü', M1: 'Ticari İşler Direktörü' });
  });
  it('kurulumdaki kural (sablonSahibi) göçteki SQL kuralıyla her metinde aynı sonucu verir', async () => {
    const tanim = /CREATE OR REPLACE FUNCTION pg_temp\.r01_sablon_sahip[\s\S]*?\$\$;/.exec(goc(G))![0];
    await o.sup.query(tanim);
    const l = (await o.sup.query(`SELECT DISTINCT kod, baslik, pg_temp.r01_sablon_sahip(kod, baslik) s FROM sablon_metni`)).rows;
    expect(l.filter((x) => sablonSahibi(x.kod, x.baslik) !== x.s).map((x) => x.kod)).toEqual([]);
    expect(l.filter((x) => x.s === 'Strateji ve Paydaş İlişkileri Direktörü').length).toBeGreaterThan(10);
  });
});

describe('DNT-201: Bilgi Teknolojileri ve Firma Yönetimi ayrımı (YG-3131)', () => {
  it('0646 r01_bt: bilgi güvenliği kapsamı Ticari İşler Direktörüne, Çözüm Ortakları paydaşa; iki konu birlikteyse metinde iki Direktör yazılır', async () => {
    const sql = goc('0646_org_r01.sql');
    for (const f of ['r01_bt', 'r01_bt_metin']) await o.sup.query(new RegExp(`CREATE OR REPLACE FUNCTION pg_temp\\.${f}\\([\\s\\S]*?\\$\\$;`).exec(sql)![0]);
    const bt = async (f: string, s: string) => (await o.sup.query(`SELECT pg_temp.${f}($1) r`, [s])).rows[0].r as string;
    expect(await bt('r01_bt', 'Bilgi Güvenliği Olayı Kapsam Onayı')).toBe('Ticari İşler Direktörü');
    expect(await bt('r01_bt', 'Çözüm Ortaklarının SGK ve vergi borcu yazısının alınması')).toBe('Strateji ve Paydaş İlişkileri Direktörü');
    expect(await bt('r01_bt', 'Firma Kapsama Raporu')).toBe('Strateji ve Paydaş İlişkileri Direktörü');
    expect(await bt('r01_bt_metin', 'Firma sicili ve bilgi işlem erişimi')).toBe('Strateji ve Paydaş İlişkileri Direktörü ile Ticari İşler Direktörü');
    expect(await bt('r01_bt_metin', 'Yedek ve bilgi işlem')).toBe('Ticari İşler Direktörü');
  });
  it('0646 ile yanlış Direktöre giden açık kart ve MUM-043 0657 ile düzelir', async () => {
    const spd = await rolId('Strateji ve Paydaş İlişkileri Direktörü'); const tid = await rolId('Ticari İşler Direktörü');
    const k = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, zincir) VALUES ('Bilgi Güvenliği Olayı Kapsam Onayı', 'onay', 'D2', $1) RETURNING kimlik`, [[spd]])).rows[0].kimlik;
    await o.sup.query(`UPDATE uyum_kurali SET sorumlu_rol = 'Ticari İşler Direktörü' WHERE mum_no = 'MUM-043'`); // demodaki 0646 sonucu
    await o.sup.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES ('MUM-043', 'Çözüm Ortaklarının SGK ve vergi borcu yazısının alınması (2 yılda bir)', 'Firma', 'F1', current_date + 30, 'Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Yazı')`);
    await uygula();
    expect((await o.sup.query(`SELECT zincir FROM is_karti WHERE kimlik = $1`, [k])).rows[0].zincir).toEqual([tid]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'R01 Makam Düzeltmesi' AND nesne_kimligi = $1`, [k])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT sorumlu_rol FROM uyum_kurali WHERE mum_no = 'MUM-043'`)).rows[0].sorumlu_rol).toBe('Strateji ve Paydaş İlişkileri Direktörü');
    expect((await o.sup.query(`SELECT DISTINCT sorumlu_rol FROM uyum_gorevi WHERE mum_no = 'MUM-043' AND durum <> 'Kapalı'`)).rows).toEqual([{ sorumlu_rol: 'Strateji ve Paydaş İlişkileri Direktörü' }]);
  });
});

describe('DNT-204: taşınan açık onayda görev ayrılığı yükseltmesi (YG-3043)', () => {
  it('makamın tek sahibi kaydı hazırlayansa karar bir üst makama çıkar ve iz yazılır; başkasının hazırladığı kart değişmez', async () => {
    const hrd = await rolId('Hukuk, Risk ve Uyum Direktörü'); const gmy = await rolId('Genel Müdür Yardımcısı'); // kadroda tek sahibi hrd
    const kart = async (h: string) => (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, hazirlayan_ref, zincir) VALUES ('Deneme', 'onay', 'DNT-204', $1, $2) RETURNING kimlik`, [h, [hrd]])).rows[0].kimlik as string;
    const a = await kart(o.K.hrd!); const b = await kart(o.K.ds!);
    await uygula();
    expect((await o.sup.query(`SELECT zincir, kademe FROM is_karti WHERE kimlik = $1`, [a])).rows[0]).toEqual({ zincir: [gmy], kademe: 0 });
    expect((await o.sup.query(`SELECT zincir FROM is_karti WHERE kimlik = $1`, [b])).rows[0].zincir).toEqual([hrd]);
    expect((await o.sup.query(`SELECT yeni_deger->'zincir' z FROM denetim_izi WHERE eylem = 'Görev Ayrılığı Makamı Yükseltildi' AND nesne_kimligi = $1`, [a])).rows).toEqual([{ z: [gmy] }]);
    const r = await o.karar(a, 'hrd', 'Onayla'); expect(r.statusCode).toBe(403); // hazırlayan karar veremez; kart üst makamda bekler
  });
});

describe('DNT-203: 0657 doğrulaması bozuk durumu yakalar', () => {
  it('uzmanda atama izni veya açık kartta eski tür kalırsa doğrulama düşer', async () => {
    for (const bozuk of [`INSERT INTO rol_izni (rol_ref, izin) SELECT kimlik, 'dosya.ata.kalite' FROM rol WHERE rol_adi = 'Kalite Uzmanı'`,
      `INSERT INTO is_karti (tur, kategori, baslik, sahip_rol_ref) SELECT 'Kalite Kontrolör Ataması', 'islem', 'Eski', kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı'`,
      `UPDATE durum_sozlugu SET giris_kosulu = 'Sistem Yöneticisi açınca' WHERE kayit_turu = 'yedek_islem_talebi' AND durum = 'Onay Bekliyor'`,
      `INSERT INTO rol (kimlik, rol_adi, rol_sahibi_birim, kademe, kullanici_gruplari, katalog_rolu) VALUES ('ROL-903', 'İç Denetçi', 'İç Denetim Müdürlüğü', 'Denetçi', 'LGM İç Rolü', true)`,
      `ALTER TABLE sablon_metni ALTER COLUMN sahip_rol SET DEFAULT 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü'`]) {
      await o.sup.query('BEGIN');
      try {
        await o.sup.query(bozuk);
        await expect(gocDogrula(o.sup as never, K, G)).rejects.toThrow('Göç doğrulaması başarısız');
      } finally { await o.sup.query('ROLLBACK'); }
    }
    await gocDogrula(o.sup as never, K, G);
  });
  it('0646 doğrulaması 38 eski rolün tamamını denetler; 0646 ikinci kez uygulanabilir (DNT-205)', () => {
    const d = goc(join('dogrula', '0646_org_r01.sql')); const s = goc('0646_org_r01.sql');
    const eski = [...(/INSERT INTO r01_esleme \(eski, yeni, direktor, mudur, temsilci\) VALUES([\s\S]*?);\r?\n/.exec(s)![1]!).matchAll(/^\s*\('([^']+)'/gm)].map((m) => m[1]!); // \r?: Windows çalışma kopyasında CRLF
    expect(eski).toHaveLength(38);
    for (const a of eski) expect(d, a).toContain(`'${a}'`);
    expect(s).toContain('ADD COLUMN IF NOT EXISTS aktif');
  });
});

/** DNT-202: aynı rolün yan yana iki kez geçtiği anlamsız cümleler ("X → X", "X ve X", "X Xnin"). */
const ROLLER = readFileSync(join(KOK, 'veri', 'roller.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t')[0]!);
const kac = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TEKRAR = new RegExp(`(?<![A-Za-zçğıöşüÇĞİÖŞÜ])(${ROLLER.map(kac).sort((a, b) => b.length - a.length).join('|')})(?!l[iüu]k|l[iüu]ğ| Asistanı| Yardımcısı)[a-zçğıöşü]*(?: *(?:,|ve|veya|ile|→|->|/|ya da) *| +)\\1(?! Asistanı| Yardımcısı)(?![a-zçğıöşü]* için)[a-zçğıöşü]*`, 'g');
/** "Direktör için Genel Müdür Yardımcısı, Genel Müdür Yardımcısı ve CEO Asistanı için CEO" gibi "… için X, X …" sıralaması meşrudur. */
function tekrarlar(s: string): string[] { return [...s.matchAll(TEKRAR)].filter((m) => !s.slice(0, m.index).endsWith('için ')).map((m) => m[0]); }

describe('DNT-202: ders, senaryo, yardım ve açıklama metinlerinde rol tekrarı yok', () => {
  it('tarayıcı örnekleri: tekrar yakalanır, meşru sıralar yakalanmaz', () => {
    expect(tekrarlar('kademe sayacı Risk Uzmanı → Risk Uzmanı → CEO biçimindedir')).toHaveLength(1);
    expect(tekrarlar('Teknik Müdür Teknik Müdürün sunduğu raporu')).toHaveLength(1);
    expect(tekrarlar('Bilgi İşlem Uzmanı veya Bilgi İşlem Uzmanının işidir')).toHaveLength(1);
    expect(tekrarlar('direktörler için Genel Müdür Yardımcısı; Genel Müdür Yardımcısı için CEO')).toEqual([]);
    expect(tekrarlar('CEO, CEO Asistanı, Genel Müdür Yardımcısı')).toEqual([]);
  });
  it('veri/sablon ve web açıklamalarında aynı rol yan yana iki kez geçmez', () => {
    const gez = (d: string, l: string[] = []) => { for (const f of readdirSync(d)) { const y = join(d, f); if (statSync(y).isDirectory()) gez(y, l); else if (/\.(json|tsv)$/.test(f)) l.push(y); } return l; };
    const dosyalar = [...gez(join(KOK, 'veri', 'sablon')), join(KOK, 'uygulamalar', 'web', 'src', 'BolumAciklama.tsx')];
    const bulgu = dosyalar.flatMap((f) => tekrarlar(readFileSync(f, 'utf8')).map((m) => `${f.slice(KOK.length)}: ${m}`));
    expect(bulgu).toEqual([]);
  });
  it('R01D-K4 (BNK-1): firma ödeme talimatında "ikili" ya da "birlikte" onay yazmaz; tek onay ve bankada çift imza yazılır', () => {
    const s = readFileSync(join(KOK, 'veri', 'sablon', 'akademi_dersleri.json'), 'utf8') + readFileSync(join(KOK, 'veri', 'sablon', 'ekran_yardim.json'), 'utf8');
    expect(s).not.toMatch(/Ticari İşler Direktörü ile Ticari İşler Direktörünün ikili onay|ödeme talimat[^"]{0,80}Ticari İşler Direktörüyle birlikte onay|Ödeme Talimatında Ortak Onay/);
    expect(s).toContain('Firma ödeme talimatını Ticari İşler Direktörü onaylar; bankada ödeme Ticari İşler Direktörü ile Genel Müdür Yardımcısının çift imzasıyla yapılır.');
  });
});

/**
 * DNT-15: R01 göçünden kalan anlamsız ders ve senaryo cümleleri.
 * "X; o atanmamışsa X" gibi kendine dönen geri dönüş, "[Birim Adı]" yer tutucusu ve R01'de olmayan "Müdür Yardımcısı" kademesi.
 * R00 (kapalı) rol dersleri aktif: false ile hiçbir ekranda gösterilmez; R00 katmanlarını anlattıkları için Müdür Yardımcısı taramasına girmez.
 */
const SUF = '[a-zçğıöşü]*';
const RG = `(?<![A-Za-zçğıöşüÇĞİÖŞÜ])(${ROLLER.map(kac).sort((a, b) => b.length - a.length).join('|')})`;
const OZ_DONUS = [
  new RegExp(`${RG}${SUF}[,;] *(?:o(?: da)? )?atanmamışsa,? \\1(?![a-zçğıöşü]* Asistanı| Yardımcısı)`, 'g'), // "Bilgi İşlem Uzmanıdır; o atanmamışsa Bilgi İşlem Uzmanıdır"
  new RegExp(`${RG}${SUF} (?:yoksa|atanmamışsa) (?:ve|veya) \\1${SUF} (?:atanmamışsa|yoksa)`, 'g'), // "Kalite Uzmanı yoksa ve Kalite Uzmanı atanmamışsa"
  new RegExp(`${RG} yoksa \\1n?[ae] (?:görev|kart)`, 'g'), // "Kalite Uzmanı yoksa Kalite Uzmanına görev açılır"
];
const YER_TUTUCU = /\[Birim Adı\]|\[[^\]\n"{}]{0,40}Müdürü\]/g;
const MUDUR_YARDIMCISI = /(?<!Genel )Müdür Yardımcı/g;
type Ders = { kod: string; ad: string; tur: string; roller: string[]; icerik: string; aktif?: boolean };
const DERSLER = () => JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'akademi_dersleri.json'), 'utf8')) as Ders[];
const SABLONLAR = () => { const gez = (d: string, l: string[] = []) => { for (const f of readdirSync(d)) { const y = join(d, f); if (statSync(y).isDirectory()) gez(y, l); else if (/\.(json|tsv)$/.test(f)) l.push(y); } return l; }; return [...gez(join(KOK, 'veri', 'sablon')), join(KOK, 'uygulamalar', 'web', 'src', 'BolumAciklama.tsx')]; };
/** Dersin kendi rolü için: "Tedarik Uzmanı atanmamışsa … size açılır" (okuyan zaten o roldedir). */
function kendineDonus(d: Ders): string[] {
  if (d.roller.length !== 1) return [];
  const r = kac(d.roller[0]!);
  return [...d.icerik.matchAll(new RegExp(`(?<![A-Za-zçğıöşüÇĞİÖŞÜ]|başka )${r}${SUF} (?:atanmamışsa|yoksa)[^.\\n]{0,60}\\b(?:size|siz)\\b`, 'g'))].map((m) => m[0]);
}

describe('DNT-15: ders ve senaryolarda kendine dönen geri dönüş, yer tutucu ve kapalı kademe yok', () => {
  it('tarayıcı örnekleri: kusurlu cümle yakalanır, meşru cümle yakalanmaz', () => {
    const oz = (s: string) => OZ_DONUS.flatMap((re) => [...s.matchAll(re)].map((m) => m[0]));
    expect(oz('Çözemediğiniz talepleri ilettiğiniz ilk üst kademe Bilgi İşlem Uzmanıdır; o atanmamışsa Bilgi İşlem Uzmanıdır.')).toHaveLength(1);
    expect(oz('"Kalite Uzmanı Ata" görevi Kalite Uzmanına, atanmamışsa Kalite Uzmanına açılır')).toHaveLength(1);
    expect(oz('Kabul sınıflı dosyada Kalite Uzmanı yoksa ve Kalite Uzmanı atanmamışsa görev size açılır.')).toHaveLength(1);
    expect(oz('dosyada Kalite Uzmanı yoksa Kalite Uzmanına görev açılır')).toHaveLength(1);
    expect(oz('Saha Koordinatörü; atanmamışsa Dosya Sorumlusu doğrular.')).toEqual([]);
    expect(oz('Şikâyet görüş talebi dosyaya atanmış Teknik Müdür yoksa Teknik Müdür rolüne düşer.')).toEqual([]);
    expect('Rol tanımı “[Birim Adı] Müdürü Kontrolünde” görünür'.match(YER_TUTUCU)).toHaveLength(1);
    expect('Durum “[Makam] Kontrolünde” görünür; [Ad Soyad], [Rol] sıfatıyla'.match(YER_TUTUCU)).toBeNull();
    expect('Müdür Yardımcısı kademesindesiniz'.match(MUDUR_YARDIMCISI)).toHaveLength(1);
    expect('Genel Müdür Yardımcısı onaylar'.match(MUDUR_YARDIMCISI)).toBeNull();
    expect(kendineDonus({ kod: 'x', ad: 'x', tur: 'Oryantasyon', roller: ['Tedarik Uzmanı'], icerik: '- Tedarik Uzmanı atanmamışsa şüpheli ürün kartı size açılır.' })).toHaveLength(1);
    expect(kendineDonus({ kod: 'x', ad: 'x', tur: 'Oryantasyon', roller: ['Risk Uzmanı'], icerik: 'Görevde başka Risk Uzmanı yoksa vekilinizi CEO görevlendirir.' })).toEqual([]);
  });
  it('veri/sablon ve web açıklamalarında "X; o atanmamışsa X" ve "[Birim Adı]" yok', () => {
    const bulgu = SABLONLAR().flatMap((f) => { const s = readFileSync(f, 'utf8'); return [...OZ_DONUS, YER_TUTUCU].flatMap((re) => [...s.matchAll(re)].map((m) => `${f.slice(KOK.length)}: ${m[0]}`)); });
    expect(bulgu).toEqual([]);
  });
  it('hiçbir derste okuyanın kendi rolü kendisine geri dönüş olarak yazılmaz', () => {
    expect(DERSLER().flatMap((d) => kendineDonus(d).map((m) => `${d.kod}: ${m}`))).toEqual([]);
  });
  it('etkin derslerde ve diğer şablonlarda tek başına "Müdür Yardımcısı" geçmez; geçen dersler R00 (kapalı) derslerdir', () => {
    const dersler = DERSLER();
    expect(dersler.filter((d) => d.aktif !== false && d.icerik.match(MUDUR_YARDIMCISI)).map((d) => d.kod)).toEqual([]);
    expect(dersler.filter((d) => d.aktif === false && !d.ad.endsWith('(R00, kapalı)')).map((d) => d.kod)).toEqual([]);
    const bulgu = SABLONLAR().filter((f) => !f.endsWith('akademi_dersleri.json')).flatMap((f) => (readFileSync(f, 'utf8').match(MUDUR_YARDIMCISI) ?? []).map((m) => `${f.slice(KOK.length)}: ${m}`));
    expect(bulgu).toEqual([]);
  });
  it('rol oryantasyon dersindeki senaryo listesi ve sayıları senaryo dosyasındaki adım rolleriyle aynıdır (SIM-K1)', () => {
    type Senaryo = { kod: string; ad: string; sira: number; aktif?: boolean; adimlar: { rol: string }[]; dosya?: { zorunluRoller?: string[] } };
    const sen = (JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'egitim_senaryolari.json'), 'utf8')) as Senaryo[]).filter((s) => s.aktif !== false);
    const ana = (s: Senaryo) => { if (Array.isArray(s.dosya?.zorunluRoller)) return s.dosya!.zorunluRoller!; /* U2-042 (K37): egitim.ts rolZorunluSenaryolari ile aynı */ const n: Record<string, number> = {}; for (const a of s.adimlar) n[a.rol] = (n[a.rol] ?? 0) + 1; const m = Math.max(...Object.values(n)); return Object.keys(n).filter((r) => n[r] === m); };
    for (const d of DERSLER().filter((x) => x.aktif !== false && x.tur === 'Oryantasyon')) {
      const rol = d.roller[0]!; const kat = sen.filter((s) => s.adimlar.some((a) => a.rol === rol)).sort((a, b) => a.sira - b.sira);
      const zor = new Set(kat.filter((s) => ana(s).includes(rol)).map((s) => s.kod));
      const bolum = d.icerik.slice(d.icerik.indexOf('## Eğitim Senaryolarınız'));
      expect(bolum, d.kod).toContain(`katıldığı ${kat.length} senaryo. "(Zorunlu)" işaretli ${zor.size} senaryoda`);
      expect(bolum.split('\n').filter((l) => l.startsWith('- ')), d.kod).toEqual(kat.map((s) => `- ${s.ad}${zor.has(s.kod) ? ' (Zorunlu)' : ''}`));
    }
  });
});

describe('DNT-206: kodda R01 kalıntısı (davranış değişmez)', () => {
  const kod = (d: string, l: string[] = []) => { for (const f of readdirSync(d)) { const y = join(d, f); if (statSync(y).isDirectory()) kod(y, l); else if (/\.(ts|tsx)$/.test(f)) l.push(y); } return l; };
  const dosyalar = () => [...kod(join(KOK, 'uygulamalar', 'api', 'src')), ...kod(join(KOK, 'uygulamalar', 'web', 'src'))];
  it("R01'de olmayan kademe ('Müdür Yardımcısı') ve var olmayan rol adı değer olarak kullanılmaz; aynı rol bir listede iki kez geçmez", () => {
    const bulgu: string[] = [];
    for (const f of dosyalar()) {
      const s = readFileSync(f, 'utf8');
      for (const m of s.matchAll(/'(Müdür Yardımcısı|Müşteri ve Paydaş İlişkileri Uzmanı)'/g)) bulgu.push(`${f.slice(KOK.length)}: ${m[1]}`);
      for (const m of s.matchAll(/IN \(('[^']+')(?:, ('[^']+'))+\)/g)) { const l = m[0].slice(4, -1).split(', '); if (new Set(l).size !== l.length) bulgu.push(`${f.slice(KOK.length)}: ${m[0]}`); }
    }
    expect(bulgu).toEqual([]);
  });
  it('açıklama satırlarında kapalı "BT ve Firma Yönetimi" ve "İK Müdürü/Sorumlusu" adları geçmez', () => {
    const bulgu = dosyalar().flatMap((f) => (readFileSync(f, 'utf8').match(/BT ve Firma Yönetimi|Bilgi Teknolojileri ve Firma Yönetimi|İK Müdürü|İK Sorumlusu/g) ?? []).map((m) => `${f.slice(KOK.length)}: ${m}`));
    expect(bulgu).toEqual([]);
  });
});

describe('DNT-208: kod ve veri dosyalarında eski rol adı', () => {
  it('uygulama kodundaki metin değerlerinde 38 eski rol adının hiçbiri geçmez', () => {
    const s = goc('0646_org_r01.sql');
    const eski = new Set([...(/INSERT INTO r01_esleme \(eski, yeni, direktor, mudur, temsilci\) VALUES([\s\S]*?);\r?\n/.exec(s)![1]!).matchAll(/^\s*\('([^']+)'/gm)].map((m) => m[1]!));
    const gez = (d: string, l: string[] = []) => { for (const f of readdirSync(d)) { const y = join(d, f); if (statSync(y).isDirectory()) gez(y, l); else if (/\.(ts|tsx|mjs)$/.test(f)) l.push(y); } return l; };
    const l = [...gez(join(KOK, 'uygulamalar', 'api', 'src')), ...gez(join(KOK, 'uygulamalar', 'web', 'src')), join(KOK, 'uygulamalar', 'web', 'tarayici_akis.mjs'), join(KOK, 'uygulamalar', 'web', 'tarayici_testi.mjs')];
    const bulgu = l.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'([^'\n]{3,80})'|"([^"\n]{3,80})"/g)].map((m) => m[1] ?? m[2]!).filter((v) => eski.has(v)).map((v) => `${f.slice(KOK.length)}: ${v}`));
    expect(bulgu).toEqual([]);
  });
  it('veri dosyalarında (alan sözlüğü, form kataloğu, değer listeleri) Bilgi Teknolojileri ve Firma Yönetimi geçmez', () => {
    for (const f of ['veri/sablon/alan_sozlugu.json', 'veri/form_katalogu.tsv', 'veri/deger_listeleri.tsv']) expect(readFileSync(join(KOK, f), 'utf8'), f).not.toMatch(/BT ve Firma Yönetimi|Bilgi Teknolojileri ve Firma Yönetimi/);
  });
});

describe('R01D-K1 (CEO 23.12.2026, A): kişisel veri kurallarının sahibi Ticari İşler Direktörü (YG-3131)', () => {
  const KVKK = `SELECT mum_no, sorumlu_rol, dogrulayan_rol FROM uyum_kurali WHERE mum_no IN ('MUM-023','MUM-024','MUM-025','MUM-028','MUM-029') ORDER BY 1`;
  const BEKLENEN = [
    { mum_no: 'MUM-023', sorumlu_rol: 'Hukuk, Risk ve Uyum Direktörü', dogrulayan_rol: 'Ticari İşler Direktörü' }, { mum_no: 'MUM-024', sorumlu_rol: 'Hukuk, Risk ve Uyum Direktörü', dogrulayan_rol: 'Ticari İşler Direktörü' },
    { mum_no: 'MUM-025', sorumlu_rol: 'Hukuk, Risk ve Uyum Direktörü', dogrulayan_rol: 'Ticari İşler Direktörü' }, { mum_no: 'MUM-028', sorumlu_rol: 'Ticari İşler Direktörü', dogrulayan_rol: 'Hukuk, Risk ve Uyum Direktörü' },
    { mum_no: 'MUM-029', sorumlu_rol: 'Hukuk, Risk ve Uyum Direktörü', dogrulayan_rol: 'Ticari İşler Direktörü' }];
  it('sıfırdan kurulum (veri/uyum_kurallari.tsv) beş kuralda Ticari İşler Direktörünü yazar', async () => {
    expect((await o.sup.query(KVKK)).rows).toEqual(BEKLENEN);
  });
  it('0657 eski değeri (Strateji ve Paydaş İlişkileri Direktörü) kurala, açık göreve ve iş kartına taşır; kayıt izi yazılır; doğrulama eski değeri yakalar', async () => {
    const spd = await rolId('Strateji ve Paydaş İlişkileri Direktörü'); const tid = await rolId('Ticari İşler Direktörü');
    await o.sup.query(`UPDATE uyum_kurali SET dogrulayan_rol = 'Strateji ve Paydaş İlişkileri Direktörü' WHERE mum_no IN ('MUM-023','MUM-024','MUM-025','MUM-029')`);
    await o.sup.query(`UPDATE uyum_kurali SET sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü' WHERE mum_no = 'MUM-028'`);
    await expect(gocDogrula(o.sup as never, K, G)).rejects.toThrow('R01D-K1');
    const g = (await o.sup.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES
      ('MUM-028', 'Saklama süresi dolan verinin silinmesi', 'Dosya', 'D1', current_date + 30, 'Strateji ve Paydaş İlişkileri Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'İmha tutanağı'),
      ('MUM-023', 'Aydınlatma', 'Dosya', 'D2', current_date + 30, 'Hukuk, Risk ve Uyum Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', 'Aydınlatma kaydı') RETURNING kimlik, mum_no`)).rows;
    const g28 = g.find((x) => x.mum_no === 'MUM-028')!.kimlik as string; const g23 = g.find((x) => x.mum_no === 'MUM-023')!.kimlik as string;
    const k = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_rol_ref, nesne_turu, nesne_kimligi) VALUES ('Uyum Görevi', 'islem', 'Uyum Görevi · Saklama', $1, 'Uyum Görevi', $2) RETURNING kimlik`, [spd, g28])).rows[0].kimlik as string;
    await uygula(); await gocDogrula(o.sup as never, K, G);
    expect((await o.sup.query(KVKK)).rows).toEqual(BEKLENEN);
    expect((await o.sup.query(`SELECT sorumlu_rol FROM uyum_gorevi WHERE kimlik = $1`, [g28])).rows[0].sorumlu_rol).toBe('Ticari İşler Direktörü');
    expect((await o.sup.query(`SELECT dogrulayan_rol FROM uyum_gorevi WHERE kimlik = $1`, [g23])).rows[0].dogrulayan_rol).toBe('Ticari İşler Direktörü');
    expect((await o.sup.query(`SELECT sahip_rol_ref FROM is_karti WHERE kimlik = $1`, [k])).rows[0].sahip_rol_ref).toBe(tid);
    for (const [tablo, nesne] of [['uyum_gorevi', g28], ['uyum_gorevi', g23], ['is_karti', k]]) expect((await o.sup.query(`SELECT count(*)::int n FROM kayit_degisikligi WHERE tablo = $1 AND nesne = $2`, [tablo, nesne])).rows[0].n, `${tablo} izi`).toBeGreaterThanOrEqual(1);
  });
});

describe('R01D-K2 (CEO 23.12.2026, A): 0646 geri dönüşü kapalı', () => {
  it('geri dönüş betiği "yedekten geri yükleyiniz" hatasıyla durur ve hiçbir şeyi değiştirmez', async () => {
    const g = goc(join('geri', '0646_org_r01.sql'));
    expect(g).toContain('RAISE EXCEPTION'); expect(g).not.toMatch(/^\s*(UPDATE|ALTER|DELETE|INSERT)/m);
    await o.sup.query('BEGIN');
    try { await expect(o.sup.query(g)).rejects.toThrow('R01 (0646) geri dönüşü desteklenmez; göç öncesi yedekten geri yükleyiniz'); } finally { await o.sup.query('ROLLBACK'); }
  });
});

describe('R01D-K3 (CEO 23.12.2026, A): R01 öncesinden kalan eski adlı tanım satırları silinmez, kapatılır', () => {
  const ozet = async () => (await o.sup.query(`SELECT (SELECT md5(string_agg(ad || aktif::text, ',' ORDER BY ad)) FROM periyodik_is) p, (SELECT md5(string_agg(periyodik_ad || soru || aktif::text, ',' ORDER BY periyodik_ad, soru)) FROM gozden_gecirme_sorusu) s,
    (SELECT md5(string_agg(liste_kodu || deger || coalesce(aciklama, ''), ',' ORDER BY liste_kodu, deger)) FROM deger_listesi) d, (SELECT md5(string_agg(kod || ad, ',' ORDER BY kod)) FROM brans_kodu) b,
    (SELECT count(*)::int FROM periyodik_is) np, (SELECT count(*)::int FROM deger_listesi) nd, (SELECT count(*)::int FROM brans_kodu) nb`)).rows[0];
  it('sıfırdan kurulumda adım boş geçer: 0657 bu tablolarda hiçbir şeyi değiştirmez', async () => {
    const a = await ozet(); await uygula(); expect(await ozet()).toEqual(a);
  });
  it('eski periyodik iş ve soruları pasif, eski değer listesi satırları kapalı işaretli, eski işlem adı yeni adla; ikinci uygulama bir şey değiştirmez, satır silinmez', async () => {
    const kaliteUzmani = await rolId('Kalite Uzmanı');
    const islem = (await o.sup.query(`SELECT ad FROM brans_kodu WHERE kod = 'HAVUZLAMA-01.05.04-I01'`)).rows[0].ad as string;
    await o.sup.query(`INSERT INTO periyodik_is (ad, sahip_rol_ref, periyot_turu, periyot_ay, sonraki_tarih) VALUES ('Kalite Kontrolör Yetkinlik ve Eğitim İhtiyacı', $1, 'Yıllık', 12, current_date + 10)`, [kaliteUzmani]);
    await o.sup.query(`INSERT INTO gozden_gecirme_sorusu (periyodik_ad, soru, sira) VALUES ('Kalite Kontrolör Yetkinlik ve Eğitim İhtiyacı', 'Yetkinlik belgesi süresi dolacak Kalite Kontrolör var mı?', 1)`);
    await o.sup.query(`INSERT INTO deger_listesi (liste_kodu, deger, aciklama, sira) VALUES ('LST_BIRIM', 'Kalite Müdürlüğü', 'Kapalı rol (R01, CEO 19.12.2026): Hukuk, Risk ve Uyum Direktörlüğü', 90),
      ('LST_ROL', 'Kalite Kontrolör', 'Kalite Müdürlüğü Kalite Uzmanı', 91), ('LST_PERSONEL_ROLU', 'Firma İSG Sorumlusu', 'Risk alanına uygun yeterlilik', 92)`);
    await o.sup.query(`UPDATE brans_kodu SET ad = replace(ad, 'Saha Koordinatörüyle', 'Saha Sorumlusuyla') WHERE kod = 'HAVUZLAMA-01.05.04-I01'`);
    await expect(gocDogrula(o.sup as never, K, G)).rejects.toThrow('R01D-K3');
    const say = async () => (await o.sup.query(`SELECT (SELECT count(*) FROM periyodik_is)::int + (SELECT count(*) FROM deger_listesi)::int + (SELECT count(*) FROM gozden_gecirme_sorusu)::int n`)).rows[0].n as number;
    const n = await say();
    await uygula(); await gocDogrula(o.sup as never, K, G);
    expect(await say()).toBe(n);
    expect((await o.sup.query(`SELECT aktif FROM periyodik_is WHERE ad = 'Kalite Kontrolör Yetkinlik ve Eğitim İhtiyacı'`)).rows[0].aktif).toBe(false);
    expect((await o.sup.query(`SELECT bool_or(aktif) a FROM gozden_gecirme_sorusu WHERE periyodik_ad = 'Kalite Kontrolör Yetkinlik ve Eğitim İhtiyacı'`)).rows[0].a).toBe(false);
    expect((await o.sup.query(`SELECT count(*)::int n FROM periyodik_is WHERE aktif AND ad = 'Kalite Uzmanı Yetkinlik ve Eğitim İhtiyacı'`)).rows[0].n).toBe(1); // yeni adlı iş çalışır
    expect(Object.fromEntries((await o.sup.query(`SELECT deger, aciklama FROM deger_listesi WHERE (liste_kodu, deger) IN (('LST_BIRIM','Kalite Müdürlüğü'),('LST_ROL','Kalite Kontrolör'),('LST_PERSONEL_ROLU','Firma İSG Sorumlusu'))`)).rows.map((x) => [x.deger, x.aciklama]))).toEqual({
      'Kalite Müdürlüğü': 'Kapalı (R01, CEO 19.12.2026): yerine Hukuk, Risk ve Uyum Direktörlüğü kullanılır; seçimde gösterilmez.',
      'Kalite Kontrolör': 'Kapalı (R01, CEO 19.12.2026): yerine Kalite Uzmanı kullanılır; seçimde gösterilmez.',
      'Firma İSG Sorumlusu': 'Kapalı (R01, CEO 19.12.2026): yerine Firma Risk Uzmanı kullanılır; seçimde gösterilmez.' });
    expect((await o.sup.query(`SELECT ad FROM brans_kodu WHERE kod = 'HAVUZLAMA-01.05.04-I01'`)).rows[0].ad).toBe(islem);
    const a = await ozet(); await uygula(); expect(await ozet()).toEqual(a);
  });
});
