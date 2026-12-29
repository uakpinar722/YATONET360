/**
 * BRN-1 (CEO 29.12.2026): keşif iş emrinde firma araması için olası ana branşların ön seçimi. Kaynak: ihbar özeti (ihtiyaç tanımı, özgün bildirim), keşif bulguları ve
 * hasar bölgesi kayıtları. Basit anahtar kelime eşlemesi (Türkçe harf farkı önemsiz, kelime başı) ve branş adındaki ayırt edici kelimeler; kullanıcı seçimi değiştirebilir.
 * Saf işlev: veritabanına dokunmaz (test edilebilir). Sonuç en çok 3 branş kodudur (LST_ANA_BRANS).
 */
const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[h] ?? h);

/** Anahtar kelime kökü → ana branş kodu (kelime başıyla eşleşir). */
export const BRANS_ANAHTARLARI: Record<string, string[]> = {
  'TAHRIK-01': ['pervane', 'saft', 'sanziman', 'kaplin', 'kesik yatak', 'cutless'],
  'MAKINE-01': ['motor', 'makine', 'ana makine', 'turbo', 'piston', 'silindir'],
  'MANEVRA-01': ['dumen', 'stabilizer', 'stabilizator', 'thruster', 'pruva itici', 'kic itici', 'flap'],
  'JENERATOR-01': ['jenerator', 'generator'],
  'AKISKAN-01': ['yakit', 'egzoz', 'yag kacagi', 'deniz suyu sogutma', 'esanjor'],
  'POMPA-01': ['pompa'],
  'HIDROLIK-01': ['hidrolik', 'pnomatik', 'piston kolu'],
  'IKLIMLENDIRME-01': ['klima', 'havalandirma', 'iklimlendirme'],
  'ELEKTRIK-01': ['elektrik', 'kablo', 'pano', 'kisa devre', 'sigorta atti', 'aydinlatma'],
  'AKU-01': ['aku', 'batarya'],
  'SEYIR-01': ['radar', 'gps', 'plotter', 'telsiz', 'seyir', 'otopilot', 'sonar', 'iskandil'],
  'YANGIN-01': ['yangin sondurme', 'yangin alarm', 'duman dedektor'],
  'HASARSONRASI-01': ['yangin', 'su basmasi', 'su aldi', 'su alma', 'sel baskini', 'duman hasari', 'is lekesi'],
  'BOYA-01': ['boya', 'jelkot', 'cizik', 'cizil', 'polisaj', 'vernik'],
  'KOMPOZIT-01': ['govde', 'catlak', 'kompozit', 'fiber', 'cam elyaf', 'karbon', 'delik', 'yarik'],
  'CELIK-01': ['celik'],
  'ALUMINYUM-01': ['aluminyum'],
  'AHSAP-01': ['ahsap govde', 'kaplama tahta'],
  'TIK-01': ['tik guverte', 'tik kaplama', 'teak'],
  'CAMKAPI-01': ['cam kiril', 'cam catla', 'pencere', 'lumbuz', 'kapak', 'kapi', 'ambar kapagi'],
  'ARMA-01': ['yelken', 'direk', 'arma', 'bumba', 'ciarma'],
  'KALDIRMA-01': ['vinc', 'matafora', 'platform', 'passerelle', 'iskele'],
  'YARDIMCITEKNE-01': ['tender', 'rib', 'bot', 'jet ski', 'su oyuncak'],
  'SUALTI-01': ['karaya oturma', 'karaya oturdu', 'kayaya', 'karina', 'osmoz', 'anot'],
  'KURTARMA-01': ['batma', 'batti', 'kurtarma', 'yedege', 'yuzdurme'],
  'MARANGOZLUK-01': ['mobilya', 'dolap', 'marangoz'],
  'DOSEME-01': ['doseme', 'minder', 'kumas', 'perde'],
  'MUTFAK-01': ['mutfak', 'firin', 'bulasik'],
  'ATIK-01': ['sintine', 'yagli su'],
  'TEMIZSU-01': ['temiz su', 'hidrofor', 'su yapici', 'watermaker', 'sicak su'],
  'SANITASYON-01': ['tuvalet', 'wc', 'pis su', 'gri su'],
  'GUVERTE-01': ['irgat', 'capa', 'babalar', 'korkuluk', 'kupeste', 'halat'],
};

/** Branş adında ayırt edici sayılmayan kelimeler. */
const SIRADAN = new Set(['sistemi', 'sistemleri', 'isler', 'yonetimi', 'alanlari', 'genel', 'teknik', 'ozel', 'yat', 'ile', 've', 'gore', 'diger']);

export function bransOner(metinler: (string | null | undefined)[], branslar: { kod: string; ad: string }[], azami = 3): string[] {
  const m = ` ${norm(metinler.filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, ' ')} `;
  if (!m.trim()) return [];
  const puan = new Map<string, number>();
  const ekle = (kod: string, p: number) => { if (branslar.some((b) => b.kod === kod)) puan.set(kod, (puan.get(kod) ?? 0) + p); };
  for (const [kod, l] of Object.entries(BRANS_ANAHTARLARI)) for (const a of l) if (m.includes(` ${a}`)) ekle(kod, a.includes(' ') ? 3 : 2);
  // Branş adındaki ayırt edici kelimeler (en az 5 harf) metinde kelime başıyla geçiyorsa düşük puan.
  for (const b of branslar) for (const w of norm(b.ad).split(/[^a-z0-9]+/)) if (w.length >= 5 && !SIRADAN.has(w) && m.includes(` ${w.slice(0, Math.max(5, w.length - 2))}`)) ekle(b.kod, 1);
  return [...puan.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, azami).map(([k]) => k);
}
