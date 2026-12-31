import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hatirlatilabilir, isCumlesi, isDugmesi, isSirala } from '../../web/src/isListesi.js';

/** BAY-1, SAD-1 ve GOR-1 (CEO 30.12.2026): Bu Aşamada Yapılacaklar iş listesi dili, düğmesi, sırası ve bölüm görünümü anahtarı. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');

describe('BAY-1 iş listesi', () => {
  it('teknik satır adları düz cümleye çevrilir', () => {
    expect(isCumlesi('Form Bekleniyor: Görev Kabul ve Açılış Onayı', true).cumle).toBe('Görev Kabul ve Açılış Onayı formunu doldurunuz.');
    expect(isCumlesi('Onay Bekliyor: Keşif Paketi', true).cumle).toBe('Keşif Paketi onayınızı bekliyor.');
    expect(isCumlesi('Onay Bekliyor: Keşif Paketi', false).cumle).toBe('Keşif Paketi onay bekliyor.');
    expect(isCumlesi('Saha Koordinatörünü Ata (Zorunlu: Kritik Öncelik)', true)).toEqual({ cumle: 'Saha Koordinatörünü atayınız.', alt: 'Kritik öncelikli dosyada zorunludur.' });
    expect(isCumlesi('Boy ve Gövde Malzemesini Tamamla', true).cumle).toBe('Boy ve Gövde Malzemesini tamamlayınız.');
  });
  it('düğme işin türüne uyar; dış tarafın işinde düğme yok', () => {
    expect(isDugmesi({ is: 'Form Bekleniyor: Teknik Rapor', sorumlu: 'Teknik Uzman', form: { hedef: 'tr-form' } })).toBe('Formu Aç');
    expect(isDugmesi({ is: 'Saha Koordinatörünü Ata', sorumlu: 'Operasyon Müdürü', form: { hedef: 'x', rol: 'Saha Koordinatörü' } })).toBe('Ata');
    expect(isDugmesi({ is: 'Onay Bekliyor: Keşif Paketi', sorumlu: 'Teknik Müdür' })).toBe('Onaya Git');
    expect(isDugmesi({ is: 'Form Bekleniyor: Hakediş', sorumlu: 'Çözüm Ortağı', git: { dis: 'Çözüm Ortağı', yer: 'iş emri' } })).toBeNull();
    expect(isDugmesi({ is: 'Keşfi Planla', sorumlu: 'Teknik Uzman', git: { bolum: 'Keşif' } })).toBe('Keşfe Git');
  });
  it('sıra: gecikmiş, sizin işleriniz, diğerleri', () => {
    const simdi = Date.parse('2026-12-30T10:00:00Z');
    const l = [{ is: 'A', sorumlu: 'X' }, { is: 'B', sorumlu: 'Ben' }, { is: 'C', sorumlu: 'X', hedef: '2026-12-29T10:00:00Z' }];
    expect(isSirala(l, new Set(['Ben']), simdi).map((x) => x.is)).toEqual(['C', 'B', 'A']);
  });
  it('dosya sayfasında eski tablo, Bu Aşamanın Bölümleri ve eski anahtar metni yok; GOR-1 anahtarı data-tumu-bolum taşır', () => {
    const d = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    expect(d).not.toContain('Bu Aşamanın Bölümleri'); expect(d).not.toContain('Yalnız Bu Aşamayı Göster'); expect(d).not.toContain('<th className="sut-dar">Kişi</th>');
    expect(d).toContain('Bu aşamada sık kullanılan bölümler (basınca o bölüme gidilir):');
    expect(d).toContain('className="ga-bag" data-tumu-bolum aria-pressed={tumu}'); // GOR-2 (CEO 31.12.2026): tek bağlantı düğmesi, çerçeveli bant yok
    expect(d).toContain("'Tüm bölümler gösteriliyor.'"); expect(d).toContain('bölümü gösteriliyor.'); expect(d).toContain('Tüm Bölümleri Göster ('); expect(d).toContain("'Yalnız Bu Aşama'"); expect(d).not.toContain('ga-bant');
    expect(d).toContain('✓ Sizin işiniz');
    expect(readFileSync(join(WEB, 'DosyaBag.tsx'), 'utf8')).toContain("tum.dataset.otomatik = '1'");
  });
  it('BAY-1: başkasının gecikmiş görev kartına Sorumluya Hatırlat yalnız üst roldeki kişiye; 24 saatte bir', () => {
    const r = new Set(['Operasyon Müdürü']); const simdi = Date.parse('2026-12-30T12:00:00Z');
    const y = { is: 'İlerleme Özetini Gönder', sorumlu: 'Dosya Sorumlusu', kart: 'k1', ustRol: 'Operasyon Müdürü', hedef: '2026-12-29T12:00:00Z' };
    expect(hatirlatilabilir(y, r, simdi)).toBe('dugme');
    expect(hatirlatilabilir({ ...y, hatirlatma: '2026-12-30T08:00:00Z' }, r, simdi)).toBe('hatirlatildi');
    expect(hatirlatilabilir({ ...y, hatirlatma: '2026-12-29T08:00:00Z' }, r, simdi)).toBe('dugme');
    expect(hatirlatilabilir({ ...y, hedef: '2026-12-31T12:00:00Z' }, r, simdi)).toBeNull();
    expect(hatirlatilabilir({ ...y, kart: undefined }, r, simdi)).toBeNull();
    expect(hatirlatilabilir(y, new Set(['Teknik Müdür']), simdi)).toBeNull();
    expect(readFileSync(join(import.meta.dirname, '..', 'src', 'dosya.ts'), 'utf8')).toContain("...(k.kategori === 'onay' ? {} : kartBag(k))");
  });
});
