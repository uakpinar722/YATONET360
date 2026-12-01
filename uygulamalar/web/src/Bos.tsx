/** YG-1401: boş liste ilk adımı gösterir; sayfa verilirse ilgili sayfaya götüren düğme çıkar. */
export const Bos = ({ m, adim, sayfa, etiket }: { m: string; adim?: string; sayfa?: string; etiket?: string }) => <div className="ozet bos">{m}
  {adim && <div className="ilk-adim">İlk adım: {adim}{sayfa && <> <button className="btn2 kucuk" onClick={() => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }))}>{etiket ?? 'Aç'}</button></>}</div>}</div>;
