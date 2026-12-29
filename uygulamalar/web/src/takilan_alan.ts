/**
 * YG-1386: sunucu takılan adım için hedef vermediğinde, "X zorunludur", "X giriniz", "X seçiniz" türü tek cümlelik hatada X etiketli alan
 * ekranda aranır; bulunursa aynı "takılan adım" düğmesi o alanı açıp odaklar. Böylece her ekranın zorunlu alan hatası tek kuralla işlem düğmesi alır.
 */
const KALIP: [RegExp, string][] = [
  [/^(.+?) zorunludur\b/i, 'Alanı Doldur'],
  [/^(.+?) için listedeki değerlerden birini seçiniz/i, 'Listeden Seç'],
  [/^(.+?) seçiniz\b/i, 'Seç'],
  [/^(.+?) giriniz\b/i, 'Alanı Doldur'],
  [/^(.+?) (sayı|tarih) olmalıdır/i, 'Alanı Düzenle'],
];
const sade = (s: string) => s.replace(/\s*\*\s*$/, '').replace(/\s*\(.*?\)\s*$/, '').trim().toLocaleLowerCase('tr-TR');

export function alanBul(hata: string): { islem: string; hedef: string } | null {
  for (const [r, islem] of KALIP) {
    const m = r.exec(hata.trim()); if (!m) continue;
    const ad = sade(m[1]!.replace(/^(lütfen|en az bir)\s+/i, ''));
    const etiketler = [...document.querySelectorAll<HTMLLabelElement>('label[for]')].filter((l) => { const e = document.getElementById(l.htmlFor); return e && !(e as HTMLInputElement).disabled; });
    if (/,| ve | veya /.test(ad)) return null; // birden çok alan sayılıyorsa tek alana yönlendirilmez
    const l = etiketler.filter((x) => sade(x.textContent ?? '') === ad); if (l.length !== 1) return null;
    return { islem, hedef: l[0]!.htmlFor };
  }
  return null;
}
(window as { __yatonetAlanBul?: typeof alanBul }).__yatonetAlanBul = alanBul; // tarayıcı testi için
