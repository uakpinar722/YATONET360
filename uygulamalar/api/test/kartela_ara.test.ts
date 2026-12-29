import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { tu: 'Teknik Uzman', tm: 'Teknik Müdür', ds: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test106', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('işlem araması (YG-1372)', () => {
  it('eş anlamlı terimle bulunur; eş anlamlıyı yalnız teknik veya ticari yönetim ekler', async () => {
    let sur = (await o.sup.query(`SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`)).rows[0]?.surum as string | undefined;
    if (!sur) { sur = 'T-ARA'; await o.sup.query(`INSERT INTO kartela_surumu (surum, durum, yururluk) VALUES ($1,'Yürürlükte',current_date)`, [sur]); }
    await o.sup.query(`INSERT INTO kartela_kalemi (kod, surum, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur) VALUES ('ARA-01.01.01-I01',$1,'ŞAFT','Yatak','Kesik','Cutless yatak değişimi','adet',100) ON CONFLICT DO NOTHING`, [sur]);
    const tu = await o.gir('tu');
    const r = (await o.ist('GET', `/api/kartela/ara?q=${encodeURIComponent('kesik yatak')}`, tu)).json();
    expect(r.some((x: { kod: string }) => x.kod === 'ARA-01.01.01-I01')).toBe(true);
    expect((await o.ist('POST', '/api/kartela/es-anlam', await o.gir('ds'), { terim: 'şaft', karsilik: 'shaft' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/kartela/es-anlam', await o.gir('tm'), { terim: 'yatak', karsilik: 'bearing' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/kartela/ara?q=bearing', tu)).json().some((x: { kod: string }) => x.kod === 'ARA-01.01.01-I01')).toBe(true);
  });
  it('branş kutuları isteğe bağlı süzer; seçilen işlem üst branşlarını taşır (T-YG1371)', async () => {
    const tu = await o.gir('tu');
    const r = (await o.ist('GET', `/api/kartela/ara?q=ARA-01&ana=${encodeURIComponent('ŞAFT')}`, tu)).json();
    expect(r.find((x: { kod: string }) => x.kod === 'ARA-01.01.01-I01')).toMatchObject({ ana_brans: 'ŞAFT', alt_brans: 'Yatak', tali_brans: 'Kesik' });
    expect((await o.ist('GET', `/api/kartela/ara?q=ARA-01&ana=${encodeURIComponent('YOK-BRANŞ')}`, tu)).json()).toEqual([]);
    expect((await o.ist('GET', '/api/kartela/branslar', tu)).json()).toEqual(expect.arrayContaining([{ ana_brans: 'ŞAFT', alt_brans: 'Yatak' }]));
  });
});

// ISA-1 (CEO 29.12.2026): tek akıllı arama kutusu. Kelimeler herhangi bir sırada, kelime başı veya kelime içi, Türkçe harf farkı önemsiz; eş anlamlı kelime kelime.
describe('ISA-1 kelime kelime işlem araması (LGM)', () => {
  it('"perv sök" ve "pervane sokme" aynı kalemi bulur; sıra önemsiz; kod başıyla bulunur; tam ifade önce gelir', async () => {
    let sur = (await o.sup.query(`SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`)).rows[0]?.surum as string | undefined;
    if (!sur) { sur = 'T-ARA'; await o.sup.query(`INSERT INTO kartela_surumu (surum, durum, yururluk) VALUES ($1,'Yürürlükte',current_date)`, [sur]); }
    await o.sup.query(`INSERT INTO kartela_kalemi (kod, surum, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur) VALUES ('ISA-01.01.01-01',$1,'TAHRİK','Pervane','Sökme','Pervane sökme ve takma (ISA deneme)','adet',90), ('ISA-01.01.01-02',$1,'TAHRİK','Pervane','Kontrol','Dıştan takma motor pervanesinin sökülüp kontrolü (ISA deneme)','adet',70) ON CONFLICT DO NOTHING`, [sur]);
    const tu = await o.gir('tu');
    const ara = async (q: string) => (await o.ist('GET', `/api/kartela/ara?q=${encodeURIComponent(q + ' isa')}`, tu)).json() as { kod: string; islem: string }[];
    for (const q of ['perv sök', 'pervane sokme', 'SÖKME PERVANE', 'takma pervane sok']) expect((await ara(q)).map((x) => x.kod), q).toContain('ISA-01.01.01-01');
    expect((await ara('perv sök')).map((x) => x.kod)).toEqual(expect.arrayContaining(['ISA-01.01.01-01', 'ISA-01.01.01-02'])); // kelime içi: "pervanesinin", "sökülüp"
    expect((await ara('pervane sökme'))[0]!.kod).toBe('ISA-01.01.01-01'); // tam ifade önce
    expect((await ara('pervane kaynak')).map((x) => x.kod)).not.toContain('ISA-01.01.01-01'); // her kelime geçmeli
    const k = (await o.ist('GET', `/api/kartela/ara?q=${encodeURIComponent('isa 01 01 01')}`, tu)).json() as { kod: string }[];
    expect(k.map((x) => x.kod)).toContain('ISA-01.01.01-02'); // LGM kod başıyla (tire ve nokta farkı önemsiz)
    expect(Object.keys((await ara('perv sök'))[0]!)).not.toContain('maliyet_eur');
  });
});
