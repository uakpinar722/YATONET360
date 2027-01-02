// İŞE-1 (CEO 02.01.2027, karar 116): ekranda "KN02 ·", "ON01 ·" gibi iş emri ekleri yerine iş emri türünün adı yazılır; dosya numarası kuralı (dosya no + yat adı) aynen kalır.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isEmriAdi, isEmriAdli, isEmriTurAdi } from '../../web/src/Yazim.js';

const WEB = join(__dirname, '..', '..', 'web', 'src');

describe('İŞE-1 iş emri türünün adı', () => {
  it('kart başlığında tür eki türün adına çevrilir, dosya numarası kalır', () => {
    expect(isEmriAdli('LGM-2027-01-0022-KN02 · İşe Başlama Kontrolü')).toBe('LGM-2027-01-0022 · Keşif İş Emri (No: 2) · İşe Başlama Kontrolü'); // İŞE-Ö1
    expect(isEmriAdli('LGM-2027-01-0022-ON01 · Firma İşi Durdurdu')).toBe('LGM-2027-01-0022 · Onarım İş Emri · Firma İşi Durdurdu');
    expect(isEmriAdli('Yeni İş Emri: LGM-2027-01-0024-EK01')).toBe('Yeni İş Emri: LGM-2027-01-0024 · Ek İş İş Emri');
    expect(isEmriAdli('KN02 · Teknik Rapor Gecikti')).toBe('Keşif İş Emri (No: 2) · Teknik Rapor Gecikti');
    expect(isEmriAdli('KN01 · Teknik Rapor Gecikti')).toBe('Keşif İş Emri · Teknik Rapor Gecikti');
    // Dosya numarası değişmez.
    expect(isEmriAdli('LGM-2027-01-0020-HK01 · Ödeme Talimatı')).toBe('LGM-2027-01-0020 · Hakediş · Ödeme Talimatı'); // KOD-Ö1 (karar 125): hakediş eki de tür adıyla
    expect(isEmriAdli('LGM-2027-01-0020 · Fatura ve Tahsilat')).toBe('LGM-2027-01-0020 · Fatura ve Tahsilat');
  });
  it('tek iş emrinin adı ve türü', () => {
    expect(isEmriAdi('LGM-2027-01-0022-AC01')).toBe('Acil İş Emri');
    expect(isEmriAdi('LGM-2027-01-0022-GR01')).toBe('Garanti ve Düzeltme İş Emri');
    expect(isEmriTurAdi('LGM-2027-01-0022-PH03')).toBe('Planlı Hizmet');
    // İŞE-Ö1 (karar 122): aynı türden ikinci ve sonraki iş emri sıra ekiyle; ilkinde ek yok
    expect(isEmriAdi('LGM-2027-01-0022-KN01')).toBe('Keşif İş Emri'); expect(isEmriAdi('LGM-2027-01-0022-KN02')).toBe('Keşif İş Emri (No: 2)'); expect(isEmriAdi('LGM-2027-01-0022-ON03')).toBe('Onarım İş Emri (No: 3)');
    expect(isEmriAdli('Yeni İş Emri: LGM-2027-01-0024-KN10')).toBe('Yeni İş Emri: LGM-2027-01-0024 · Keşif İş Emri (No: 10)');
    expect(isEmriAdi('Bilinmeyen')).toBe('Bilinmeyen');
    expect(isEmriTurAdi(null)).toBeNull();
  });
  it('Bugün kart başlığı ve İş gitti iletisi tür adını kullanır', () => {
    expect(readFileSync(join(WEB, 'Bugun.tsx'), 'utf8')).toContain('basHarfBuyuk(kodsuz(isEmriAdli(m)))');
    expect(readFileSync(join(WEB, 'IsGonderim.tsx'), 'utf8')).toContain('const b = isEmriAdli(b0);');
  });
});
