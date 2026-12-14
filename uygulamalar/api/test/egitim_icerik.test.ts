import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KURAL } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// EGT-1 (CEO 14.12.2026): Akademi dersleri sistem içeriğidir. Değişiklik yayılımı: derslerdeki süre, tutar ve rol bilgisi kodla çelişmez.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_egtic', { ds: 'Dosya Sorumlusu', tid: 'Ticari İşler Direktörü' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
const KOK = join(__dirname, '..', '..', '..');
type Ders = { kod: string; ad: string; tur: string; roller: string[]; icerik: string };
const dersler = JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'akademi_dersleri.json'), 'utf8')) as Ders[];
const kaynak = (f: string) => readFileSync(join(KOK, 'uygulamalar', 'api', 'src', f), 'utf8');

describe('Akademi dersleri (EGT-1)', () => {
  it('dersler kurulumda yüklenir; her iç rolün oryantasyon dersi vardır; anılan roller sistemde vardır', async () => {
    expect((await o.sup.query(`SELECT count(*)::int n FROM akademi_ders WHERE kod IS NOT NULL`)).rows[0].n).toBe(dersler.length);
    const roller = new Set((await o.sup.query(`SELECT rol_adi FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif'`)).rows.map((x) => x.rol_adi as string));
    const oryantasyon = new Set(dersler.filter((d) => d.tur === 'Oryantasyon').flatMap((d) => d.roller));
    expect([...roller].filter((r) => !oryantasyon.has(r))).toEqual([]);
    expect(dersler.flatMap((d) => d.roller).filter((r) => !roller.has(r))).toEqual([]);
  });

  it('tutar işaretçileri mevcut parametredir ve ekranda o anki değerle doldurulur', async () => {
    const kodlar = [...new Set(dersler.flatMap((d) => [...d.icerik.matchAll(/\{\{p:([a-z0-9_]+)\}\}/g)].map((m) => m[1]!)))];
    const var_ = new Set((await o.sup.query(`SELECT kod FROM sistem_parametresi WHERE kod = ANY($1)`, [kodlar])).rows.map((x) => x.kod as string));
    expect(kodlar.filter((k) => !var_.has(k))).toEqual([]);
    const tid = await o.gir('tid');
    const oku = async () => { const r = await o.ist('GET', '/api/akademi', tid); expect(r.statusCode, r.body.slice(0, 300)).toBe(200); return r.json().dersler.find((d: { ad: string }) => d.ad === 'Ticari İşler Direktörü · Rol Oryantasyonu').icerik as string; };
    const once = await oku(); expect(once).not.toContain('{{p:'); expect(once).toContain('5.000,00 EUR');
    await o.sup.query(`UPDATE sistem_parametresi SET deger = 6000 WHERE kod = 'limit_tid_eur'`);
    try { expect(await oku()).toContain('6.000,00 EUR'); } finally { await o.sup.query(`UPDATE sistem_parametresi SET deger = 5000 WHERE kod = 'limit_tid_eur'`); }
  });

  it('görev tanımlarındaki tutarlar Mali Parametrelerden gelir; işaretçi ekrana çıkmaz (CEO 15.12.2026)', async () => {
    const gt = readFileSync(join(KOK, 'veri', 'sablon', 'rol_gorev_tanimlari.json'), 'utf8');
    const kodlar = [...new Set([...gt.matchAll(/\{\{p:([a-z0-9_]+)\}\}/g)].map((m) => m[1]!))];
    expect(kodlar.length).toBeGreaterThan(5);
    const var_ = new Set((await o.sup.query(`SELECT kod FROM sistem_parametresi WHERE kod = ANY($1)`, [kodlar])).rows.map((x) => x.kod as string));
    expect(kodlar.filter((k) => !var_.has(k))).toEqual([]);
    const tid = await o.gir('tid');
    const metin = async () => JSON.stringify((await o.ist('GET', '/api/gorev-tanimim', tid)).json());
    const once = await metin(); expect(once).not.toContain('{{p:'); expect(once).toContain('5.000,00 EUR');
    await o.sup.query(`UPDATE sistem_parametresi SET deger = 6000 WHERE kod = 'limit_tid_eur'`);
    try { expect(await metin()).toContain('6.000,00 EUR'); } finally { await o.sup.query(`UPDATE sistem_parametresi SET deger = 5000 WHERE kod = 'limit_tid_eur'`); }
  });

  it('oturum süreleri kod sabitleriyle aynıdır (YG-1153)', () => {
    const bg = dersler.find((d) => d.kod === 'AKD-ZOR-02')!.icerik; const ky = dersler.find((d) => d.kod === 'AKD-ZOR-04')!.icerik;
    for (const t of [bg, ky]) { expect(t).toContain(`${KURAL.hareketsizlikDk} dakika işlem yapılmayan oturum kapanır`); expect(t).toContain(`en fazla ${KURAL.azamiOturumSaat} saat`); }
    expect(bg).toContain(`bu süre ${KURAL.ayricalikliHareketsizlikDk} dakikadır`);
    // BH-1: hatırlama süresi ve iptal kuralları kodla aynı (hatirlanan_cihaz.test.ts).
    expect(bg).toContain(`"Bu cihazı ${KURAL.hatirlananCihazGun} gün hatırla"`);
    expect(bg).toContain('Ayrıcalıklı hesaplarda bu seçenek sunulmaz'); expect(bg).toContain('Parolanız değişince veya hesabınız kurtarılınca');
  });

  it('nöbet dört katmandır; ders ve senaryolarda tek "yönetici nöbetçisi" kalmaz (NBT-1)', async () => {
    const { NOBET_KATMANLARI } = await import('../src/acil.js');
    expect(NOBET_KATMANLARI).toEqual(['Dosya Sorumlusu', 'Teknik Uzman', 'Operasyon Yöneticisi', 'Teknik Yönetici', 'BT']);
    const senaryo = readFileSync(join(KOK, 'veri', 'sablon', 'egitim_senaryolari.json'), 'utf8');
    for (const t of [...dersler.map((d) => d.icerik), senaryo]) expect(t).not.toMatch(/yönetici nöbetçisi|(?<!Teknik )Yönetici katmanı|(?<!Teknik )yönetici katmanı/);
  });

  it('derste sabit yazılan her tutar kodda karşılığı olan bir iş kuralıdır', () => {
    // Mali Parametreler'deki tutarlar işaretçiyle yazılır; kalan sabitler koddaki kural sabitiyle eşleşmelidir.
    const IZINLI: [RegExp, () => boolean][] = [
      [/Acil ödeme istisnası[^.]*5\.000,00 EUR|acil ödeme istisnası \(en çok 5\.000,00 EUR/, () => /ACIL_SINIR = 5000\b/.test(kaynak('odeme.ts'))],
      [/Düzeltme maliyeti 5\.000,00 EUR/, () => /maliyet \?\? 0\) > 5000/.test(kaynak('saha.ts'))],
      [/tutar 10\.000,00 EUR üstündeyse/, () => /Number\(g\.maliyet\) <= 10000/.test(kaynak('saha.ts'))],
    ];
    const sorunlu: string[] = [];
    for (const d of dersler) for (const m of d.icerik.matchAll(/[^\n]{0,80}\d{1,3}(?:\.\d{3})*,\d{2} (?:EUR|TL)[^\n]{0,20}/g)) {
      const kural = IZINLI.find(([re]) => re.test(m[0]));
      if (!kural || !kural[1]()) sorunlu.push(`${d.kod}: ${m[0]}`);
    }
    expect(sorunlu).toEqual([]);
  });

  it('dersten sonra açılan hesaptan ilk girişte zorunlu dersler ve kendi rol oryantasyonu istenir (YG-1396)', async () => {
    const { gerekliEgitimler } = await import('../src/adimlar.js');
    const { davetOlustur } = await import('../src/ilk_giris.js');
    await davetOlustur(o.db, { adSoyad: 'Yeni Dosya Sorumlusu', eposta: 'yeni.ds@deneme.yatonet.local', grup: 'LGM İç Rolü', rol: 'Dosya Sorumlusu', ilkKurulum: true });
    const k = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'yeni.ds@deneme.yatonet.local'`)).rows[0].kimlik as string;
    const ad = (await gerekliEgitimler(o.db, k)).map((d) => d.ad).sort();
    expect(ad).toEqual([...dersler.filter((d) => d.tur === 'Zorunlu').map((d) => d.ad), 'Dosya Sorumlusu · Rol Oryantasyonu'].sort());
  });
});
