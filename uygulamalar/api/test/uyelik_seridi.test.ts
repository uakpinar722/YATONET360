import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { pdfKapat, pdfUret } from '../src/pdf.js';
import { BELGE_GECERLILIK, isoGecerli, ISO_BELGELERI, pdfSeritParcalari } from '../src/uyelik_seridi.js';

/** BLG-1 (CEO 24.12.2026, BLG-K1 A, BLG-K2 A): Üyelik ve Belge Şeridi giriş ekranında ve programın ürettiği her PDF'in alt bilgisinde. */
const KOK = join(import.meta.dirname, '..', '..', '..');
const WEB = join(KOK, 'uygulamalar', 'web');
const svgCoz = (uri: string) => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64').toString('utf8');

afterAll(async () => { await pdfKapat(); });

describe('BLG-1 Üyelik ve Belge Şeridi', () => {
  it('altı ISO belgesi onaylı yıllarıyla; rehber standartlar ve Doğaya Saygı yok', () => {
    expect(ISO_BELGELERI.map((m) => `${m.no}:${m.yil}`)).toEqual(['9001:2026', '14001:2026', '45001:2018', '27001:ISO/IEC', '22301:2019', '10002:2018']);
    const s = readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'uyelik_seridi.ts'), 'utf8') + readFileSync(join(WEB, 'src', 'UyelikSeridi.tsx'), 'utf8');
    expect(s).not.toMatch(/26000|31000|Doğaya|BELCERT|figcaption/);
  });

  it('geçerlilik 04.12.2027; tarih geçince madalyonlar gizlenir, üyelik logoları kalır', () => {
    expect(BELGE_GECERLILIK).toBe('2027-12-04');
    expect(isoGecerli(new Date('2027-12-04T20:00:00Z'))).toBe(true); // İstanbul 04.12.2027 23:00
    expect(isoGecerli(new Date('2027-12-04T21:30:00Z'))).toBe(false); // İstanbul 05.12.2027 00:30
    const once = pdfSeritParcalari(178, 0.78, new Date('2026-12-24T09:00:00Z'));
    const sonra = pdfSeritParcalari(178, 0.78, new Date('2027-12-06T09:00:00Z'));
    const o = svgCoz(once.sol), s = svgCoz(sonra.sol);
    for (const m of ISO_BELGELERI) expect(o).toContain(`>${m.no}<`);
    expect(o).toContain('BELGELİ YÖNETİM SİSTEMLERİ');
    expect(s).not.toContain('9001'); expect(s).not.toContain('BELGELİ');
    expect(o).toContain('data:image/png;base64'); expect(s).toContain('data:image/png;base64'); // ABYC her iki durumda
    expect(svgCoz(sonra.sag)).toContain('data:image/png;base64'); // SCMS her iki durumda
    expect(once.boyMm).toBeLessThan(16); // ince şerit
  });

  it('logo dosyaları web ve sunucu tarafında; özgün oranında', () => {
    for (const d of [join(WEB, 'public', 'uyelik'), join(KOK, 'veri', 'sablon', 'uyelik')]) {
      const a = readFileSync(join(d, 'ABYC_ABYC-member_Logo.png')), s = readFileSync(join(d, 'SCMS-member-logo-RGB.png'));
      expect([a.readUInt32BE(16), a.readUInt32BE(20)]).toEqual([1418, 459]);
      expect([s.readUInt32BE(16), s.readUInt32BE(20)]).toEqual([1000, 758]);
    }
  });

  it('üretilen PDF her sayfada şeridi taşır (ABYC ve SCMS görsel izi)', async () => {
    const satirlar = Array.from({ length: 70 }, (_, i) => [`Kalem ${i + 1}`, '100,00']);
    const pdf = await pdfUret({ ad: 'Fiyat Teklifi', no: 'LGM-2026-12-0001-TK01', tarih: '24.12.2026', surum: 'Rev.0', dil: 'tr', bolumler: [{ baslik: 'Kalemler', tur: 'tablo', sutunlar: [{ ad: 'Kalem' }, { ad: 'Tutar (EUR)' }], satirlar }] });
    const m = pdf.toString('latin1');
    expect(m).toMatch(/\/Width 1418\s*\/Height 459/); // ABYC Member
    expect(m).toMatch(/\/Width 1000\s*\/Height 758/); // SCMS Member
    const sayfa = (m.match(/\/Type\s*\/Page\b/g) ?? []).length;
    expect(sayfa).toBeGreaterThan(1);
  });

  it('giriş ekranı şeridi alt kısımda gösterir', () => {
    const g = readFileSync(join(WEB, 'src', 'Giris.tsx'), 'utf8');
    expect(g).toContain("import { UyelikSeridi } from './UyelikSeridi';");
    expect(g.indexOf('<UyelikSeridi />')).toBeGreaterThan(g.lastIndexOf('</div></div>'));
    const u = readFileSync(join(WEB, 'src', 'UyelikSeridi.tsx'), 'utf8');
    expect(u).toContain(`BELGE_GECERLILIK = '${BELGE_GECERLILIK}'`);
    expect(u).toMatch(/us-sol[^\n]*ABYC_ABYC-member_Logo\.png/); expect(u).toMatch(/us-sag[^\n]*SCMS-member-logo-RGB\.png/);
    expect(u).toContain('Belgeli Yönetim Sistemleri');
    const css = readFileSync(join(WEB, 'src', 'stil_kabuk.css'), 'utf8');
    expect(css).toMatch(/BLG-1 \(CEO 24\.12\.2026\)/);
    expect(existsSync(join(WEB, 'public', 'uyelik', 'ABYC_ABYC-member_Logo.png'))).toBe(true);
  });
  it('ABK-1 (CEO 31.12.2026): alt bilgide YATONET 360 logosu yok; gizlilik ve dosya no üst bilgide, damga sağ üstte; sayfa no sağ altta', () => {
    const p = readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'pdf.ts'), 'utf8');
    const alt = p.slice(p.indexOf('@bottom-left'), p.indexOf('@page :first'));
    expect(alt).not.toContain('altLogo'); expect(alt).toContain('counter(page) " / " counter(pages)');
    expect(p).toContain('@top-right { content: "${css(isaret)}'); expect(p).toContain('url("${damga}")');
    expect(p).toContain('pdfSeritParcalari(178, SOL_ORAN, new Date(), false)');
  });
});
