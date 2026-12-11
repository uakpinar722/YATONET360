/** YG-1401: boş liste ilk adımı gösterir; sayfa verilirse ilgili sayfaya götüren düğme çıkar. CEO 11.12.2026: bilgi simgesi ve "İlk Adım" etiketiyle. */
export const Bos = ({ m, adim, sayfa, etiket }: { m: string; adim?: string; sayfa?: string; etiket?: string }) => <div className="ozet bos">
  <div className="bos-ust"><span className="bos-simge" aria-hidden="true">i</span><span>{m}</span></div>
  {adim && <div className="ilk-adim"><span className="ia-et">İlk Adım</span><span className="ia-metin">{adim}</span>{sayfa && <button className="btn2 kucuk" onClick={() => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }))}>{etiket ?? 'Aç'}</button>}</div>}</div>;
