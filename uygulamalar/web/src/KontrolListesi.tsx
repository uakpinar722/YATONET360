/** CEO 11.12.2026: kontrol listesi; geçen yeşil ✓, uyarı sarı !, başarısız kırmızı ✗; ad kalın, açıklama normal, satırlar sola hizalı. */
export function KontrolListesi({ kontroller, olumsuz, etiket }: { kontroller: { ad: string; sonuc: boolean; aciklama: string }[]; olumsuz: 'uyari' | 'hata'; etiket: string }) {
  return <ul className="kontrol-liste" aria-label={etiket}>{kontroller.map((x) => {
    const t = x.sonuc ? 'tamam' : olumsuz;
    return <li key={x.ad} className={`kl-${t}`}><span className="kl-simge" aria-hidden="true">{t === 'tamam' ? '✓' : t === 'uyari' ? '!' : '✗'}</span><b className="kl-ad">{x.ad}</b><span className="kl-aciklama">{x.aciklama}</span></li>; })}</ul>;
}
