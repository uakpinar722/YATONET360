import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KOK } from '../src/ayarlar.js';
import { onayMakami } from '../src/makam.js';
import { silsileUstleri } from '../src/silsile.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** ORG-B1 A (CEO 24.12.2026): birim yalnız direktörlüklerden oluşur; Operasyon ve Teknik ekipleri Teknik ve Operasyon Direktörlüğü birimindedir. */
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tm: 'Teknik Müdür', tu: 'Teknik Uzman', sk: 'Saha Koordinatörü', tdu: 'Tedarik Uzmanı', tod: 'Teknik ve Operasyon Direktörü', ceoa: 'CEO Asistanı', mfm: 'Muhasebe ve Finans Uzmanı' };
const TOD = 'Teknik ve Operasyon Direktörlüğü';
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_org_b1', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });
const rol = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const ad = async (k: string) => (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k])).rows[0].rol_adi as string;

describe('ORG-B1 birim modeli', () => {
  it('iç rollerin birimi yalnız direktörlük veya Üst Yönetim; eski müdürlük adı birim değildir', async () => {
    const b = (await o.sup.query(`SELECT DISTINCT rol_sahibi_birim b FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' ORDER BY 1`)).rows.map((r) => r.b);
    expect(b).toEqual(['Hukuk, Risk ve Uyum Direktörlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü', TOD, 'Ticari İşler Direktörlüğü', 'Üst Yönetim']);
    for (const r of ['Operasyon Müdürü', 'Dosya Sorumlusu', 'Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü']) expect((await o.sup.query(`SELECT rol_sahibi_birim FROM rol WHERE rol_adi = $1`, [r])).rows[0].rol_sahibi_birim).toBe(TOD);
    expect(readFileSync(join(KOK, 'veri', 'roller.tsv'), 'utf8')).not.toMatch(/\t(Operasyon Müdürlüğü|Teknik Müdürlük)/);
  });

  it('onay makamı ve silsile eski müdürlük bağını korur', async () => {
    expect(await ad(await onayMakami(o.db, await rol('Dosya Sorumlusu')))).toBe('Operasyon Müdürü');
    expect(await ad(await onayMakami(o.db, await rol('Teknik Uzman')))).toBe('Teknik Müdür');
    expect(await ad(await onayMakami(o.db, await rol('Saha Koordinatörü')))).toBe('Teknik Müdür');
    expect(await ad(await onayMakami(o.db, await rol('Operasyon Müdürü')))).toBe('Teknik ve Operasyon Direktörü');
    expect(await ad(await onayMakami(o.db, await rol('Teknik Müdür')))).toBe('Teknik ve Operasyon Direktörü');
    expect(await ad(await onayMakami(o.db, await rol('Tedarik Uzmanı')))).toBe('Teknik ve Operasyon Direktörü');
    expect(await ad(await onayMakami(o.db, await rol('Muhasebe ve Finans Uzmanı')))).toBe('Ticari İşler Direktörü');
    expect((await silsileUstleri(o.db, await rol('Dosya Sorumlusu'))).sort()).toEqual([o.K.opm, o.K.tod].sort());
    expect((await silsileUstleri(o.db, await rol('Teknik Uzman'))).sort()).toEqual([o.K.tm, o.K.tod].sort());
  });

  it('konum planını Teknik ve Operasyon Direktörlüğü personeli ve CEO Asistanı genel görür; diğer birim yalnız kendini', async () => {
    const n = async (k: string) => (await o.ist('GET', '/api/konum-plani', await o.gir(k))).json().kisiler.length as number;
    const tum = await n('ceoa');
    expect(tum).toBeGreaterThanOrEqual(Object.keys(KADRO).length);
    for (const k of ['ds', 'tu', 'opm', 'tm', 'tod']) expect(await n(k)).toBe(tum);
    expect(await n('mfm')).toBeLessThan(tum);
  });

  it('e-posta kutuları ekip rolleriyle; operasyon@ Operasyon, teknik@ Teknik ekibine açık', async () => {
    const k = Object.fromEntries((await o.sup.query(`SELECT kod, birimler, ek_roller FROM eposta_kutusu WHERE kod IN ('operasyon', 'teknik')`)).rows.map((r) => [r.kod, r]));
    expect(k.operasyon.birimler).toEqual([]); expect(k.operasyon.ek_roller).toEqual(expect.arrayContaining(['Operasyon Müdürü', 'Dosya Sorumlusu']));
    expect(k.operasyon.ek_roller).not.toContain('Teknik Uzman');
    expect(k.teknik.ek_roller).toEqual(expect.arrayContaining(['Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü'])); expect(k.teknik.ek_roller).not.toContain('Dosya Sorumlusu');
  });

  it('göç eski kayıtları yeni adlara taşır; eski değer saklanır, silinmez', async () => {
    const K = join(KOK, 'veritabani', 'gocler');
    await o.sup.query(readFileSync(join(K, 'geri', '0666_birim_direktorluk.sql'), 'utf8'));
    // Kurulu sistemdeki 0646 sonrası durum: roller ve kutular eski müdürlük adlarıyla.
    await o.sup.query(`UPDATE rol SET rol_sahibi_birim = CASE WHEN rol_adi IN ('Operasyon Müdürü', 'Dosya Sorumlusu') THEN 'Operasyon Müdürlüğü' ELSE 'Teknik Müdürlük' END WHERE rol_adi IN ('Operasyon Müdürü', 'Dosya Sorumlusu', 'Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü')`);
    await o.sup.query(`UPDATE eposta_kutusu SET birimler = CASE kod WHEN 'operasyon' THEN ARRAY['Operasyon Müdürlüğü'] ELSE ARRAY['Teknik Müdürlük'] END, ek_roller = '{}' WHERE kod IN ('operasyon', 'teknik')`);
    await o.sup.query(`INSERT INTO butce_donemi (yil, durum) VALUES (2040, 'Hazırlık') ON CONFLICT DO NOTHING`);
    const ek = (b: string) => o.sup.query(`INSERT INTO butce_talebi (yil, birim, kategori, aciklama, tutar_eur, gerekce, giren_ref) VALUES (2040, $1, 'Diğer', 'A', 10, 'G', $2) RETURNING kimlik`, [b, o.K.mfm]);
    const t1 = (await ek('Teknik ve Operasyon Direktörü')).rows[0].kimlik; const t2 = (await ek('Operasyon Müdürlüğü')).rows[0].kimlik;
    const t3 = (await ek('İnsan Kaynakları Uzmanı')).rows[0].kimlik; const t4 = (await ek('Genel Müdür Yardımcısı')).rows[0].kimlik;
    await o.sup.query('BEGIN'); await o.sup.query(readFileSync(join(K, '0666_birim_direktorluk.sql'), 'utf8')); await o.sup.query('COMMIT');
    const b = Object.fromEntries((await o.sup.query(`SELECT kimlik, birim FROM butce_talebi WHERE yil = 2040`)).rows.map((r) => [r.kimlik, r.birim]));
    expect([b[t1], b[t2], b[t3], b[t4]]).toEqual([TOD, TOD, 'Ticari İşler Direktörlüğü', 'Genel Müdür Yardımcısı']);
    expect((await o.sup.query(`SELECT eski FROM birim_gocu_0666 WHERE tablo = 'butce_talebi' AND kimlik = $1`, [t1])).rows[0].eski).toBe('Teknik ve Operasyon Direktörü');
    expect((await o.sup.query(`SELECT count(*)::int n FROM rol WHERE rol_sahibi_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük')`)).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT birimler FROM eposta_kutusu WHERE kod = 'operasyon'`)).rows[0].birimler).toEqual([]);
  });
});
