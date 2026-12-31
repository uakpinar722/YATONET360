import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** FTG-2 / FOT-2 (CEO 31.12.2026): yönlendirmeli fotoğraf kutucukları, gösterim adları, çoklu fotoğraf ve sınır parametresi. */
const KOK = join(import.meta.dirname, '..', '..', '..');
const oku = (...p: string[]) => readFileSync(join(KOK, ...p), 'utf8');
describe('FTG-2 yönlendirmeli fotoğraf', () => {
  const d = oku('uygulamalar', 'web', 'src', 'Dosya.tsx');
  it('ayrı Kalem açılır listesi yok; seçili çekim tek satırda; kutucuk klavyeyle seçilebilir düğme', () => {
    expect(d).not.toContain('<select id="gr-k"');
    expect(d).toContain('<span className="ftg-secili-et">Seçili Çekim:</span> <b>{kalemEt(gKalem)}</b>');
    expect(d).toContain('<button type="button" key={x.k} aria-pressed={x.k === gKalem}');
  });
  it('sıradaki kutucuk genel .sirada sınıfını almaz; seçili/sıradaki iç gölgeyle', () => {
    expect(d).toContain("' ftg-sirada'"); expect(d).not.toContain("x.k === siradaki ? ' sirada'");
    const css = oku('uygulamalar', 'web', 'src', 'stil_kabuk.css');
    expect(css).toContain('.ftg-kutu.ftg-sirada { background: #FBF3E8; border-color: #B07D42; box-shadow: inset 0 0 0 2px #B07D42; }');
    expect(css).toContain('.ftg-kutu.secili { background: #DCE7F5; border-color: var(--lac); box-shadow: inset 0 0 0 2px var(--lac); outline: 0; }');
  });
  it('gösterim adları yalnız arayüzde; kayıt değerleri aynı', () => {
    expect(d).toContain("'Kimlik – HIN': 'Tekne Kimlik No (HIN)', 'Kimlik – Sicil': 'Sicil / Ruhsat No'");
    expect(d).toContain("'Kimlik – HIN': 'Kıç aynalığındaki 14 haneli tekne numarası.'");
    expect(d).toContain("'Kimlik – Sicil', 'Kimlik – HIN']");
  });
  it('sayaç büyük harfle; kutucukta fotoğraf sayısı; çoklu çekim ve kayıt döngüsü', () => {
    expect(d).toContain('</b> Fotoğraf Tamam<'); expect(d).not.toContain('</b> fotoğraf tamam');
    expect(d).toContain('`${nolar.length} Fotoğraf`');
    expect(d).toContain('capture="environment" multiple');
    expect(d).toContain('while (bekleyen.length) { const r = await istek<{ gorselNo: string }>(`/dosya/${id}/gorsel`');
  });
  it('kalem başına sınır sistem parametresi (0702, varsayılan 10) ve API denetimi', () => {
    expect(oku('veritabani', 'gocler', '0702_fot2_kalem_foto_siniri.sql')).toContain("('foto_kalem_siniri', 10,");
    expect(oku('veritabani', 'gocler', 'geri', '0702_fot2_kalem_foto_siniri.sql')).toContain("DELETE FROM sistem_parametresi WHERE kod = 'foto_kalem_siniri'");
    expect(oku('veritabani', 'gocler', 'dogrula', '0702_fot2_kalem_foto_siniri.sql')).toContain("kod = 'foto_kalem_siniri'");
    const s = oku('uygulamalar', 'api', 'src', 'saha.ts');
    expect(s).toContain('fotoKalemSiniri: await fotoKalemSiniri(b.db)');
    expect(s).toContain('fotoğraf eklenir.` });');
  });
});
