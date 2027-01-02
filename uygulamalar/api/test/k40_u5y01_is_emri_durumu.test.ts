// U5-Y01 (K40): firma bir iş emrinden ötekine geçince önceki iş emrinin ekran durumu (ön koşul seçimi, onay kodu, "gönderildi" adımı, başarı iletisi) taşınmaz.
// U5-Y02 (K40): "← Ana Sayfa" iş emrini kapatır; yükleme eski iş emrini yeniden açmaz.
// Aynı kural iç kullanıcının dosya/ihbar ekranında, yat sahibi portalında, sigorta teklif kararında ve toplantı ayrıntısında anahtarla (key) güvenceye alınır.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const oku = (d: string) => readFileSync(join(__dirname, '..', '..', 'web', 'src', d), 'utf8');
const t = oku('Ticari.tsx');
const firmaAna = t.slice(t.indexOf('export function FirmaAna('), t.indexOf('interface SigortaDosya'));

describe('U5-Y01 iş emri ekran durumu', () => {
  it('iş emri değişince iş emrine özgü durum ve ileti sıfırlanır', () => {
    expect(firmaAna).toContain('if ((acik?.kimlik ?? null) !== durumIe) {');
    const blok = firmaAna.slice(firmaAna.indexOf('if ((acik?.kimlik ?? null) !== durumIe) {'), firmaAna.indexOf('if ((acik?.kimlik ?? null) !== durumIe) {') + 400);
    for (const s of ["setKpAdim('rapor')", "setKod('')", "setOnKosulSecim('')", 'setSaglanmayan([])', "setKesifZ('')", "setBelge('')", "setHBelge('')", 'setTamamTeyit(false)', 'temizle()']) expect(blok).toContain(s);
    expect(t).toContain("const temizle = () => { setHata(''); setNot(''); setUy(''); setYer(''); };");
  });
  it('iş emri ayrıntısı anahtarla kurulur (alt bileşenler önceki iş emrinin durumunu taşımaz)', () => {
    expect(firmaAna).toContain('<Fragment key={acik.kimlik}>');
    expect(firmaAna).toMatch(/<AdimAdim key=\{`\$\{acik\.kimlik\}-\$\{s\}`\} adimlar=\{adimlar\} \/>\s*<\/Fragment>/);
  });
  it('geç dönen yanıt başka iş emrine geçilmişse yeni iş emrinin üstüne yazılmaz', () => {
    expect(firmaAna).toContain('const id = acikRef.current; if (id) { const x = await istek<FirmaAyrinti>(`/firma-portal/is-emri/${id}`); if (acikRef.current === id) setAcik(x); }');
    expect(firmaAna).not.toContain('if (acik) setAcik(await istek');
  });
});

describe('U5-Y02 ← Ana Sayfa', () => {
  it('iş emri ref ile kapatılır; yükleme iş emrini yeniden açmaz', () => {
    expect(firmaAna).toContain('onClick={() => { acikAta(null); void yukle(); window.scrollTo({ top: 0 }); }}>← Ana Sayfa</button>');
    expect(firmaAna).toContain('const acikAta = (x: FirmaAyrinti | null) => { acikRef.current = x?.kimlik ?? null; setAcik(x); };');
  });
});

describe('U5-Y01 tarama: diğer çok kayıtlı ekranlar', () => {
  it('dosya, ihbar, yat sahibi, sigorta ve toplantı ayrıntıları kayıt anahtarıyla açılır', () => {
    expect(oku('Dosya.tsx')).toContain('<DosyaEkrani key={dosyaId}');
    expect(oku('Dosya.tsx')).toContain('<IhbarEkrani key={ihbarId}');
    const p = oku('Portal.tsx');
    expect(p).toContain('<OnayEkrani key={onay}'); expect(p).toContain('<DosyaOzeti key={acik}'); expect(p).toContain('<TalepAyrintisi key={acikTalep}');
    expect(t).toContain('<SigortaTeklifKarari key={tk}');
    expect(oku('Toplanti.tsx')).toContain('<ToplantiAyrinti key={acik}');
  });
});
