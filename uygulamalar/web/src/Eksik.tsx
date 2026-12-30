/**
 * ZOR-1 (CEO kuralı, programın tamamı): "zorunlu alanları tamamlayınız" gibi genel ileti yazılmaz; eksik alanlar adıyla sayılır.
 * Zorunlu alanın etiketinde kırmızı * bulunur (stil.css: label + [required] kendiliğinden; Zorunlu bileşeni elle). Birden çok koşula bağlı
 * düğmenin yanında canlı "Eksik: …" satırı durur; eksikle basılınca ilk eksik alana kaydırılır ve imleç oraya konur.
 */
export type EksikAlan = { ad: string; id: string; dolu: boolean };

/** Etiketin yanındaki kırmızı yıldız (required özniteliği verilemeyen alanlar için: belge seçici, liste). */
export function Zorunlu() { return <span className="zorunlu-yildiz" aria-hidden="true"> *</span>; }

/** Eksik alanların adları; boşsa hiçbir şey çizilmez. */
export function EksikSatiri({ eksik, onek = 'Eksik' }: { eksik: string[]; onek?: string }) {
  if (!eksik.length) return null;
  return <div className="eksik-satiri" role="status" aria-live="polite"><b>{onek}:</b> {eksik.join(', ')}</div>;
}

/** Doldurulmamış alanlar (sırayla). */
export const eksikAlanlar = (l: EksikAlan[]) => l.filter((a) => !a.dolu);

/** İlk eksik alana kaydırır ve odaklar; eksik yoksa false döner (işlem sürer). */
export function ilkEksigeGit(l: EksikAlan[]): boolean {
  const e = eksikAlanlar(l)[0];
  if (!e) return false;
  const el = document.getElementById(e.id) as HTMLElement | null;
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const odak = el.matches('input, select, textarea, button, [tabindex]') ? el : el.querySelector<HTMLElement>('input, select, textarea, button');
    odak?.focus({ preventScroll: true });
  }
  return true;
}

/** API yanıtındaki eksik alan adları (hata gövdesinde eksik: string[]); yoksa boş liste. */
export const yanitEksikleri = (h: unknown): string[] => {
  const e = (h as { eksik?: unknown } | null)?.eksik;
  return Array.isArray(e) ? e.filter((x): x is string => typeof x === 'string') : [];
};

/** RNK-1 (CEO 30.12.2026): etiketteki "(İsteğe Bağlı)" eki küçük gri yazıyla gösterilir (label .istege-bagli). */
export function EtiketMetni({ metin }: { metin: string }) {
  const n = metin.indexOf(' (İsteğe Bağlı)');
  return n < 0 ? <>{metin}</> : <>{metin.slice(0, n)} <span className="istege-bagli">(İsteğe Bağlı)</span>{metin.slice(n + 15)}</>;
}
