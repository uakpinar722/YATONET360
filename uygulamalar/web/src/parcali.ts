/**
 * YG-496: parçalı ve sürdürülebilir yükleme mantığı (platformdan bağımsız; web ve mobil aynı kodu kullanır).
 * Bağlantı kesilirse sunucudaki alınan bayttan devam edilir. Aynı dosya yeniden seçilirse yarım kalan yükleme sürer.
 * "Wi-Fi bekle" seçiliyken büyük dosya mobil veride gönderilmez, Wi-Fi gelene kadar bekler.
 */
export type Ag = 'Wi-Fi' | 'Mobil Veri' | 'Bilinmiyor' | 'Yok';
export interface ParcaliBaglanti {
  baslat(dosya: string, boyut: number): Promise<{ kimlik: string; alinan: number; parca: number }>;
  durum(kimlik: string): Promise<{ alinan: number } | null>;
  gonder(kimlik: string, ofset: number, veri: Blob): Promise<number>;
  ag(): Ag;
  bekle(ms: number): Promise<void>;
  /** Yarım kalan yüklemenin kimliği dosya anahtarıyla cihazda tutulur. */
  hatirla?: { oku(a: string): string | null; yaz(a: string, k: string): void; unut(a: string): void };
}
export interface Secenek { wifiBekle?: boolean; buyukEsik?: number; azamiDeneme?: number; durum?: (m: string) => void }

/** Mobil veride Wi-Fi beklenecek "büyük dosya" sınırı. */
export const BUYUK_DOSYA = 10 * 1024 * 1024;

export async function parcaliYukle(d: { ad: string; boyut: number; anahtar: string; dilim: (bas: number, son: number) => Blob }, b: ParcaliBaglanti, s: Secenek = {}): Promise<string> {
  const bildir = s.durum ?? (() => {});
  if (s.wifiBekle && d.boyut >= (s.buyukEsik ?? BUYUK_DOSYA)) {
    while (b.ag() === 'Mobil Veri') { bildir(`${d.ad}: Wi-Fi bağlantısı bekleniyor.`); await b.bekle(5_000); }
  }
  let kimlik = b.hatirla?.oku(d.anahtar) ?? null; let ofset = 0; let parca = 4 * 1024 * 1024;
  if (kimlik) { const x = await b.durum(kimlik).catch(() => null); if (x) ofset = x.alinan; else kimlik = null; }
  if (!kimlik) { const x = await b.baslat(d.ad, d.boyut); kimlik = x.kimlik; ofset = x.alinan; parca = x.parca; b.hatirla?.yaz(d.anahtar, kimlik); }
  let deneme = 0;
  while (ofset < d.boyut) {
    if (b.ag() === 'Yok') { bildir(`${d.ad}: bağlantı bekleniyor (%${Math.floor((100 * ofset) / d.boyut)}).`); await b.bekle(5_000); continue; }
    try {
      ofset = await b.gonder(kimlik, ofset, d.dilim(ofset, Math.min(d.boyut, ofset + parca))); deneme = 0;
      bildir(`${d.ad}: %${Math.floor((100 * ofset) / d.boyut)} yüklendi.`);
    } catch {
      if (++deneme > (s.azamiDeneme ?? 8)) throw new Error(`${d.ad} yüklenemedi; bağlantı geldiğinde aynı dosyayı yeniden seçerek kaldığı yerden sürdürebilirsiniz.`);
      bildir(`${d.ad}: bağlantı kesildi, kaldığı yerden yeniden deneniyor.`);
      await b.bekle(Math.min(30_000, 1_000 * 2 ** deneme));
      const x = await b.durum(kimlik).catch(() => null); if (x) ofset = x.alinan;
    }
  }
  return kimlik;
}
