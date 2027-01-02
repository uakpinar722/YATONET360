// KOD-Ö1 (CEO 02.01.2027, karar 125): hakediş, teklif, ödeme vb. kartlardaki "HK01 ·", "FFT01 ·" gibi kod ekleri ekranda tür adıyla yazılır (İŞE-1 kuralı).
// Aynı dosyada aynı türden ikinci ve sonraki kayda "(No: 2)" eklenir; tek kayıtta ek yok. PDF, e-posta referansı, arama ve "… No" sütunları numarayla sürer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isEmriAdli, kayitAdi, kayitAdli, kayitSiraEki, kayitTurAdi, ozetAdli } from '../../web/src/Yazim.js';

const WEB = join(__dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');

describe('KOD-Ö1 kayıt eki yerine tür adı', () => {
  it('kart ve bildirim başlıklarında kayıt eki tür adına çevrilir; dosya numarası kalır; ikinci ve sonrakinde (No: n)', () => {
    expect(isEmriAdli('LGM-2026-11-0002-HK01 · Ödeme Talimatı 510,00 EUR')).toBe('LGM-2026-11-0002 · Hakediş · Ödeme Talimatı 510,00 EUR');
    expect(isEmriAdli('LGM-2026-11-0002-HK02 · Ödeme Talimatı')).toBe('LGM-2026-11-0002 · Hakediş (No: 2) · Ödeme Talimatı');
    expect(isEmriAdli('LGM-2026-11-0002-OT01 · Proforma Onayı 1.663,00 EUR (KDV hariç)')).toBe('LGM-2026-11-0002 · Ödeme Talebi · Proforma Onayı 1.663,00 EUR (KDV hariç)');
    expect(isEmriAdli('Eksper Kararı: LGM-2026-12-0168-TK01 Tam Onay · Onaylayan: Eksper')).toBe('Eksper Kararı: LGM-2026-12-0168 · Fiyat Teklifi Tam Onay · Onaylayan: Eksper');
    expect(isEmriAdli('LGM-2026-11-0003-NCR02 · Minör Uygunsuzluk')).toBe('LGM-2026-11-0003 · Uygunsuzluk Kaydı (No: 2) · Minör Uygunsuzluk');
    expect(isEmriAdli('Kapsam cetveli onaylandı. Firma fiyatı geldi: LGM-2026-11-0002-FFT01.')).toBe('Kapsam cetveli onaylandı. Firma fiyatı geldi: LGM-2026-11-0002 · Firma Fiyat Teklifi.');
    // Ekten hemen sonra aynı ad geliyorsa ad iki kez yazılmaz; sıra eki varsa ek kalır.
    expect(isEmriAdli('Bekleyen Onay Uyarısı: LGM-2026-12-0098-TR01 · Teknik Rapor')).toBe('Bekleyen Onay Uyarısı: LGM-2026-12-0098 · Teknik Rapor');
    expect(isEmriAdli('LGM-2026-11-0002-MT01 · Kapsam ve Metraj Cetveli Rev.1')).toBe('LGM-2026-11-0002 · Kapsam ve Metraj Cetveli Rev.1');
    expect(isEmriAdli('LGM-2026-11-0002-MT03 · Kapsam ve Metraj Cetveli Rev.3')).toBe('LGM-2026-11-0002 · Kapsam ve Metraj Cetveli (No: 3) · Kapsam ve Metraj Cetveli Rev.3');
    // Başta tek kalmış ek
    expect(kayitAdli('HK01 · Hakediş Doğrulama')).toBe('Hakediş Doğrulama');
    expect(kayitAdli('HK02 · Hakediş Doğrulama')).toBe('Hakediş (No: 2) · Hakediş Doğrulama');
    expect(kayitAdli('FFT01 · Fiyat Bekleniyor')).toBe('Firma Fiyat Teklifi · Fiyat Bekleniyor');
    // İş emri ve kayıt eki birlikte; tanınmayan ek ve dosya numarası değişmez
    expect(isEmriAdli('LGM-2027-01-0022-KN02 · LGM-2027-01-0022-FR01')).toBe('LGM-2027-01-0022 · Keşif İş Emri (No: 2) · LGM-2027-01-0022 · Firma Teknik Raporu');
    expect(isEmriAdli('LGM-2027-01-0020-XY01 · Diğer')).toBe('LGM-2027-01-0020-XY01 · Diğer');
    expect(isEmriAdli('LGM-2027-01-0020 · Fatura ve Tahsilat')).toBe('LGM-2027-01-0020 · Fatura ve Tahsilat');
  });
  it('özet metninde tür adı parantezle yazılır (özet " · " işaretinden bölünür; K41 yürüyüşünde bulundu)', () => {
    expect(ozetAdli('Kapsam cetveli onaylandı. Firma fiyatı geldi: LGM-2026-11-0002-FFT01.')).toBe('Kapsam cetveli onaylandı. Firma fiyatı geldi: LGM-2026-11-0002 (Firma Fiyat Teklifi).');
    expect(ozetAdli('LGM-2026-11-0002-HK02 · Ödeme Talimatı 510,00 EUR')).toBe('LGM-2026-11-0002 (Hakediş (No: 2)) · Ödeme Talimatı 510,00 EUR');
    expect(ozetAdli('Keşif: LGM-2027-01-0022-KN01 bekliyor')).toBe('Keşif: LGM-2027-01-0022 (Keşif İş Emri) bekliyor');
    expect(ozetAdli('LGM-2026-12-0098-TR01 · Teknik Rapor')).toBe('LGM-2026-12-0098 · Teknik Rapor');
    expect(ozetAdli('1.200,00 EUR brüt')).toBe('1.200,00 EUR brüt');
  });
  it('tek kaydın adı, türü ve sıra eki', () => {
    expect(kayitAdi('LGM-2027-01-0022-HK01')).toBe('Hakediş'); expect(kayitAdi('LGM-2027-01-0022-HK02')).toBe('Hakediş (No: 2)');
    expect(kayitAdi('LGM-2027-01-0022-TK01')).toBe('Fiyat Teklifi'); expect(kayitAdi('LGM-2027-01-0022-FR03')).toBe('Firma Teknik Raporu (No: 3)');
    expect(kayitTurAdi('LGM-2027-01-0022-NCR01')).toBe('Uygunsuzluk Kaydı'); expect(kayitTurAdi('LGM-2027-01-0022-KN01')).toBeNull();
    expect(kayitSiraEki('LGM-2027-01-0022-HK01')).toBe(''); expect(kayitSiraEki('LGM-2027-01-0022-HK02')).toBe(' (No: 2)');
    expect(kayitAdi('Bilinmeyen')).toBe('Bilinmeyen'); expect(kayitAdi(null)).toBe('');
  });
  it('Bugün kart ve bildirim özetleri, firma cümleleri, yat sahibi ve sigorta teklif başlıkları tür adını kullanır', () => {
    const b = oku('Bugun.tsx');
    expect(b).toContain('kartOzetParcalari(ozetAdli(k.ozet)'); expect(b).toContain('ozetBaglanti(ozetAdli(b.ozet)');
    const t = oku('Ticari.tsx');
    expect(t).toContain('Hakedişiniz${kayitSira(x.ek)}'); expect(t).toContain('Uygunsuzluk kaydına${kayitSira(x.ek)}');
    expect(t).not.toContain('${x.ek ?? x.baslik} hakedişi'); expect(t).toContain('Fatura Bilgisi · ${kayitAdi(h.hakedisNo)');
    expect(t).toContain('{kayitAdi(v.rapor.rapor_no)'); expect(t).toContain('{t.dosya_no} · {kayitAdi(t.teklif_no)');
    const p = oku('Portal.tsx'); expect(p).toContain('{kayitAdi(t.teklif_no)'); expect(p).not.toContain('Teklif Kalemleri · {t.teklif_no}');
  });
});
