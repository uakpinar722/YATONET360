import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eksikSayisi, etiketAdi, tamamlanacakSatirlari, veIle } from '../../web/src/tamamlanacak.js';
import { etkinDil, sozlukYukle, virgulle, yerel } from '../../web/src/ceviri.js';
import { isEmriAdi, kayitAdi } from '../../web/src/Yazim.js';
import { kadar } from '../../web/src/bicim.js';

/** EKP-1 ve NET-1 (CEO 30.12.2026): Dosya sayfasındaki tek "Tamamlanacak Bilgiler" paneli ve eksik satırı dili. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');

describe('EKP-1 Tamamlanacak Bilgiler', () => {
  it('süresi geçen önce, sonra engelleyen, sonra diğerleri; hedef bölümler mevcut yönlendirmelerle aynı', () => {
    const l = tamamlanacakSatirlari({ eksikDosya: ['Olay tarihi', 'Yat sahibi kaydı'], eksikBelge: ['Ruhsat'], eksikYat: ['marka', 'boy', 'gövde malzemesi', 'tahrik'], eksikKlas: ['Bayrak'],
      acilAcilis: { gerekce: 'Acil kısa kayıt', hedef: '2026-12-19', asildi: true }, eksikMalik: ['Yat belgesindeki malik taraf olarak eklenmedi'] });
    expect(l.map((x) => [x.grup, x.tur, x.bolum])).toEqual([
      ['Acil açılış', 'gecmis', 'Yat'], ['Yat bilgisi', 'engel', 'Yat'], ['Belgeler', 'diger', 'Belgeler'], ['Klas ve kullanım', 'diger', 'Yat'], ['Malik', 'diger', 'Taraflar'], ['Dosya bilgisi', 'diger', 'Taraflar']]);
    expect(l[0]!.eksik).toBe('Süre 19.12.2026 tarihinde doldu');
    expect(l[1]!.eksik).toBe('Marka, Boy, Gövde Malzemesi ve Tahrik');
    expect(l[1]!.neden).toMatch(/^Teknik Uzman ataması ve Teklif aşamasına geçiş bunu bekler/);
    expect(l[5]!.eksik).toBe('Olay Tarihi ve Yat Sahibi Kaydı');
    expect(eksikSayisi({ eksikYat: ['boy'], eksikDosya: ['Olay tarihi'] })).toBe(2);
  });
  it('yalnız tahrik eksikse Teknik Uzman atamasından söz edilmez; eksik yoksa satır yok', () => {
    expect(tamamlanacakSatirlari({ eksikYat: ['tahrik'] })[0]!.neden).toBe('Teklif aşamasına geçiş bunu bekler.');
    expect(tamamlanacakSatirlari({})).toEqual([]);
  });
  it('cümle dili: alan adı etiket biçiminde (kısaltmalar korunur) ve "ve" ile birleştirme', () => {
    expect(etiketAdi('fatura PDF')).toBe('Fatura PDF'); expect(etiketAdi('olay tarihi ve olay yeri')).toBe('Olay Tarihi ve Olay Yeri');
    expect(veIle(['a', 'b', 'c'])).toBe('a, b ve c'); expect(veIle(['a'])).toBe('a');
    // Çip etiketi kelimelere boşluktan bölünür (s harfinden değil: "malzemesi" bozulmaz)
    expect(readFileSync(join(import.meta.dirname, '..', '..', 'web', 'src', 'DurumSatiri.tsx'), 'utf8')).toContain('x.trim().split(/\\s+/)');
  });
  it('dosya sayfasında eski ayrı eksik satırları kalmadı; panel ve tamam satırı kullanılır', () => {
    const d = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    expect(d).toContain('<TamamlanacakBilgiler d={d} git={bolumeGit} />');
    expect(d).not.toMatch(/>Eksik belge: \{|>Eksik yat bilgisi: \{|>Eksik klas ve kullanım bilgisi: \{|>Eksik dosya bilgisi: \{/);
    expect(readFileSync(join(WEB, 'TamamlanacakBilgiler.tsx'), 'utf8')).toContain('bas="Dosya bilgileri tam."');
  });
  it('NET-1: eksik satırı işlemin tamamlanamadığını ve sayısını söyler, düğmesi Eksikleri Tamamla', () => {
    const e = readFileSync(join(WEB, 'Eksik.tsx'), 'utf8');
    expect(e).toMatch(/<DurumSatiri tur="dikkat"/);
    expect(e).toContain('Bilgi Eksik`'); expect(e).toContain('alanlar={kucuk ? eksik : undefined}'); // NET-1 B: eksikler çip
    expect(e).toContain('>Eksikleri Tamamla</button>');
    expect(readFileSync(join(WEB, 'Dosya.tsx'), 'utf8')).toContain('eylem={`${karar} kaydedilemez`}');
  });
  it('EKP-1: Daralt / Göster tercihi oturumdaki kullanıcının kimliğiyle ayrı saklanır', () => {
    expect(readFileSync(join(WEB, 'TamamlanacakBilgiler.tsx'), 'utf8')).toContain("yatonet_tb_daralt_${kullanici ?? oturum?.kullanici ?? 'ortak'}");
    expect(readFileSync(join(WEB, 'Panel.tsx'), 'utf8')).toContain('const oturum = { kullanici: ben.kimlik, roller:');
  });
  it('ÇEV-2 A (K44, karar 130): İngilizce ekranda tarih ifadesi ve eksik alan listesi İngilizce; Türkçe ekran aynen', async () => {
    const KOK = join(import.meta.dirname, '..', '..', '..');
    const s = Object.fromEntries(readFileSync(join(KOK, 'veri', 'sablon', 'arayuz_metinleri.tsv'), 'utf8').split(/\r?\n/).slice(1).map((l) => l.split('\t')).filter((p) => p[0] && p[1]).map((p) => [p[0], p[1]]));
    try {
      sozlukYukle(s); expect(etkinDil()).toBe('en');
      expect(veIle(['Boy', 'Marka', 'Tahrik'])).toBe('Length, Make and Propulsion'); expect(veIle(['Marka'])).toBe('Make');
      expect(veIle(['Boy', 'Marka'], 'tr')).toBe('Boy ve Marka'); // açık dil parametresi önceliklidir
      expect(virgulle(['Boy', 'Marka'])).toBe('Length, Make'); expect(yerel('Poyraz')).toBe('Poyraz'); // karşılığı olmayan değer (ör. yat adı) aynen
      const l = tamamlanacakSatirlari({ eksikYat: ['marka', 'boy'], acilAcilis: { gerekce: null, hedef: '2026-12-19', asildi: true } });
      expect(l[0]!.eksik).toBe('Deadline passed on 19.12.2026'); expect(l[1]!.eksik).toBe('Make and Length');
      expect(tamamlanacakSatirlari({ acilAcilis: { gerekce: null, hedef: '2027-01-05', asildi: false } })[0]!.eksik).toBe('To be completed by 05.01.2027');
      // ÇEV-K44-Ö3 A (K45): grup adları ve neden cümleleri İngilizce; acil açılış gerekçesi (serbest metin) aynen
      expect(l.map((x) => x.grup)).toEqual(['Emergency opening', 'Yacht information']);
      expect(l[0]!.neden).toBe('This line is removed once the other missing items in the panel are entered.'); expect(l[1]!.neden).toMatch(/^Technical Specialist assignment and transition to the Quotation stage wait for this/);
      expect(tamamlanacakSatirlari({ acilAcilis: { gerekce: 'acil kısa kayıt', hedef: null, asildi: false }, eksikYat: ['tahrik'], eksikMalik: ['x'] }).map((x) => [x.grup, x.neden])).toEqual([
        ['Yacht information', 'Transition to the Quotation stage waits for this.'], ['Emergency opening', 'Acil kısa kayıt; this line is removed once the other missing items in the panel are entered.'], ['Owner', undefined]]);
      expect(isEmriAdi('LGM-2027-01-0001-KN02')).toBe('Survey Work Order (No: 2)'); expect(kayitAdi('LGM-2027-01-0001-HK01')).toBe('Progress Payment');
      // ÇEV-K44-Ö2 (K45): kadar() saf yardımcı olarak bicim.ts'te; İngilizce ekranda "by GG.AA.YYYY · SS:DD".
      expect(kadar('2027-01-05T13:01:00Z')).toBe('by 05.01.2027 · 16:01');
      // ÇEV-K44-Ö4 (K45): İngilizcede "Expected from you:" öneki yok; öneksiz yazılan beklenen cümleler büyük harfle başlar. Türkçe önek aynen.
      expect(readFileSync(join(WEB, 'DisAna.tsx'), 'utf8')).toContain("{x.yalin || etkinDil() === 'en' ? null : <>{'Sizden beklenen:'}{' '}</>}");
      for (const m of ['yatınıza erişim ve kurtarma için izninizi rica ediyoruz.', 'teslim randevunuzu belirleyip yatınızı teslim almanızı rica ederiz.']) expect(yerel(m)).toMatch(/^We kindly ask /);
    } finally { sozlukYukle({}); }
    expect(etkinDil()).toBe('tr');
    expect(veIle(['Boy', 'Marka'])).toBe('Boy ve Marka'); expect(virgulle(['Boy', 'Marka'])).toBe('Boy, Marka');
    expect(tamamlanacakSatirlari({ acilAcilis: { gerekce: null, hedef: '2027-01-05', asildi: false } })[0]!.eksik).toBe('05.01.2027 tarihine kadar tamamlanır');
    expect(tamamlanacakSatirlari({ acilAcilis: { gerekce: null, hedef: null, asildi: false }, eksikYat: ['boy'] }).map((x) => [x.grup, x.neden])).toEqual([
      ['Yat bilgisi', 'Teknik Uzman ataması ve Teklif aşamasına geçiş bunu bekler; ruhsattan, ruhsat yoksa kaptana veya yat sahibine telefonla sorunuz.'], ['Acil açılış', 'Paneldeki diğer eksikler girilince bu satır kalkar.']]);
    expect(isEmriAdi('LGM-2027-01-0001-KN02')).toBe('Keşif İş Emri (No: 2)');
    // ÇEV-K44-Ö2 (K45): K28 biçimi "…'e kadar"; ek saatin okunuşuna göre ünlü uyumlu (dakika sıfırsa saat, değilse dakika). Önceki düzenli ifade hatası "tarihine kadar" yazdırıyordu.
    const saat = (ss: string) => kadar(`2027-01-05T${ss}:00+03:00`);
    expect(saat('16:00')).toBe("05.01.2027 · 16:00'ya kadar"); expect(saat('16:01')).toBe("05.01.2027 · 16:01'e kadar"); expect(saat('16:30')).toBe("05.01.2027 · 16:30'a kadar");
    expect(saat('10:40')).toBe("05.01.2027 · 10:40'a kadar"); expect(saat('12:00')).toBe("05.01.2027 · 12:00'ye kadar"); expect(saat('09:30')).toBe("05.01.2027 · 09:30'a kadar");
    expect(saat('10:00')).toBe("05.01.2027 · 10:00'a kadar"); expect(saat('20:00')).toBe("05.01.2027 · 20:00'ye kadar"); expect(saat('00:00')).toBe("05.01.2027 · 00:00'a kadar");
    expect(saat('17:50')).toBe("05.01.2027 · 17:50'ye kadar"); expect(saat('08:07')).toBe("05.01.2027 · 08:07'ye kadar"); expect(saat('13:09')).toBe("05.01.2027 · 13:09'a kadar");
    expect(saat('14:02')).toBe("05.01.2027 · 14:02'ye kadar"); expect(saat('11:06')).toBe("05.01.2027 · 11:06'ya kadar"); expect(saat('15:45')).toBe("05.01.2027 · 15:45'e kadar");
    expect(kadar('2027-01-05T16:01:00+03:00', 'en')).toBe('by 05.01.2027 · 16:01');
    expect(readFileSync(join(WEB, 'DisAna.tsx'), 'utf8')).toContain("export { kadar } from './bicim';"); // mevcut çağıranlar (Ticari, Portallar) DisAna'dan alır
  });
});
