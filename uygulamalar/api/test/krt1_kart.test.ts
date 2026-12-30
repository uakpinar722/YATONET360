import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kartAciklamaSatirlari, kartOzetMetni, sifirAyikla } from '../../web/src/metinSatir.js';

/** KRT-1 (CEO 24.12.2026): Bugün kartlarının ortak görünümü (Bugun.tsx KartUst ve IslemKarti). */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const bugun = readFileSync(join(WEB, 'Bugun.tsx'), 'utf8');
const govde = (ad: string) => bugun.slice(bugun.indexOf(`function ${ad}(`), bugun.indexOf('\n}\n', bugun.indexOf(`function ${ad}(`)));

describe('KRT-1 Bugün kartları', () => {
  it('sıfır ve boş bilgi gösterilmez', () => {
    expect(sifirAyikla('Açık 0 teklif ve 1 iş emrini değerlendirmenizi rica ederiz')).toBe('Açık 1 iş emrini değerlendirmenizi rica ederiz');
    expect(sifirAyikla('Açık 2 teklif ve 0 iş emrini değerlendirmenizi rica ederiz')).toBe('Açık 2 teklif değerlendirmenizi rica ederiz');
    expect(sifirAyikla('Açık 0 teklif ve 0 iş emrini değerlendirmenizi rica ederiz')).toBe('');
    expect(sifirAyikla('18.12.2026 22:49 itibarıyla değişti')).toBe('18.12.2026 22:49 itibarıyla değişti');
    const l = kartAciklamaSatirlari('Değişen Alanlar: bayrak. Değişiklik Zamanı: 18.12.2026 22:49. Açık 0 teklif ve 0 iş emrini değerlendirmenizi rica ederiz. Tutar: 0,00 · Not: Önceki değer kayıt izinde korunur');
    expect(l).toEqual([
      { etiket: 'Değişen Alanlar', deger: 'bayrak' }, { etiket: 'Değişiklik Zamanı', deger: '18.12.2026 22:49' },
      { etiket: 'Not', deger: 'Önceki değer kayıt izinde korunur' },
    ]);
    expect(kartAciklamaSatirlari('İlk Durum: Açılış Kontrolünde · Eksik Bilgi: konum · İhtiyaç: Pervane hasarı')).toEqual([
      { etiket: 'İlk Durum', deger: 'Açılış Kontrolünde' }, { etiket: 'Eksik Bilgi', deger: 'konum' }, { etiket: 'İhtiyaç', deger: 'Pervane hasarı' },
    ]);
  });

  it('KRT-2 A: başlık satırında dosya no · iş adı ve tek durum; Açık ve ayrı Gecikmiş rozeti yok; özet tek satır', () => {
    const k = govde('KartUst');
    expect(k).toMatch(/<DosyaOzetAc no=\{m\[1\]!\} ek=\{m\[2\] \?\? null\}>\{rozetler\}<\/DosyaOzetAc>/);
    expect(k).toMatch(/<div className="ust2"><b>\{b\}<\/b>\{rozetler\}<\/div>/);
    expect(k).toContain('<KartSonDurum k={k} />'); expect(k).toContain('<KartOzet k={k} />');
    expect(k).not.toContain('ortak_statu'); expect(k).not.toContain('c="Gecikmiş"');
    const d = govde('KartSonDurum'); expect(d).toContain('gecikti'); expect(d).toContain('Son: {kisa}');
    const o = govde('KartOzet'); expect(o).toContain('title={ozet}'); expect(o).toContain('className="kart-cipler"'); // KRT-2 C: özet ayrı satır, bilgiler çip expect(o).toContain('aria-expanded={ac}');
    expect(kartOzetMetni('İlk Durum: Eksik · Eksik Bilgi: olay tarihi, olay yeri · İhtiyaç: Pervane hasarı')).toBe('“Pervane hasarı” · Eksik: Olay Tarihi, Olay Yeri'); // KRT-2 B: önce özet
    expect(kartOzetMetni('İlk Durum: Eksik (Eksik: Olay Tarihi, Olay Yeri)')).toBe('Eksik: Olay Tarihi, Olay Yeri');
    expect(kartOzetMetni('Sigorta: Bildirildi · Not: Önceki değer korunur')).toBe('Sigorta: Bildirildi · Not: Önceki değer korunur');
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    expect(css).toMatch(/KRT-2 A \(CEO 30\.12\.2026/); expect(css).toContain('.ozet.kart-sol.kart-gec'); expect(css).toContain('text-overflow: ellipsis');
  });

  it('kartın altında tek eylem düğmesi; Tamamlandı ve Ertele küçük çerçeveli düğme (KRT-2 B)', () => {
    const i = govde('IslemKarti');
    const eylem = i.slice(i.indexOf('<div className="dugmeler kart-eylem">'));
    expect(eylem).toContain('kartHedefiVar(k) ? <KartHedefDugmesi k={k} />');
    expect((eylem.slice(0, eylem.indexOf('<span className="kart-ikincil">')).match(/<button className="btn2/g) ?? []).length).toBe(2); // İncelendi veya Tamamlandı: yalnız biri görünür (koşullu)
    const ikincil = eylem.slice(eylem.indexOf('<span className="kart-ikincil">')); expect(ikincil).toContain('className="hayalet evet"'); expect(ikincil).toContain('className="hayalet ertele"'); expect(ikincil).not.toContain('className="lnk"');
    expect(ikincil).toContain('>Tamamlandı</button>'); expect(ikincil).toContain('>Ertele</button>');
    expect(eylem).toContain("karar: 'Tamamlandı'"); expect(eylem).toContain('setEr(er ? null');
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    expect(css).toMatch(/KRT-1 \(CEO 24\.12\.2026\)/); expect(css).toContain('.ozet.kart-sol + .ozet.kart-sol');
  });

  it('NET-1 D: eksik bilgi tek gruplu sarı blokta (başlık ve maddeler aynı kutuda, en çok 3 + n diğer); diğer çipler ayrı satırda', () => {
    const b = readFileSync(join(WEB, 'Bugun.tsx'), 'utf8'); const e = readFileSync(join(WEB, 'Eksik.tsx'), 'utf8');
    expect(b).toContain('<EksikBlok alanlar={e} />'); expect(b).toContain('cipler.filter((x) => !x.l).map(');
    expect(b).not.toContain('kart-eksik-liste');
    expect(e).toMatch(/<div className="eksik-blok"[^>]*>\s*<b className="eb-baslik">/);
    expect(e).toContain('{alanlar.length} eksik bilgi:'); expect(e).toContain('diğer</li>');
    expect(readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8')).toMatch(/\.eksik-blok \{[^}]*border-left: 4px solid/);
  });
});
