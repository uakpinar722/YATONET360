import { useState, type ReactNode } from 'react';
import { Bolum } from './BolumAciklama';

/**
 * EKS-7 (CEO 19.12.2026, ekran sadeliği hayati kuralı): dış kullanıcı ana sayfasının en üstündeki tek büyük "Sıradaki Adım" kartı.
 * En acil bekleyen işi tek cümle ve tek düğmeyle gösterir; bekleyen iş yoksa bunu açıkça söyler ve portalın ana işini önerir.
 */
export function SiradakiAdim({ metin, dugme, tikla, acil = false, bos = false, baslik = 'Sıradaki Adım', ilkAdim }: { metin: string; dugme: string; tikla: () => void; acil?: boolean; bos?: boolean; baslik?: string; ilkAdim?: string }) {
  // EKS-2 (CEO 19.12.2026): LGM Bugün sayfasında aynı kart "Sıradaki Adımınız" başlığıyla; bekleyen iş yoksa İlk Adım yönlendirmesi kartın içinde.
  return <><Bolum b={baslik} />
    <div className={`sirada${acil ? ' sirada-acil' : ''}${bos ? ' sirada-bos' : ''}`} role="status">
      <p className="sirada-metin">{metin}</p>
      {ilkAdim && <div className="ilk-adim"><span className="ia-et">İlk Adım</span><span className="ia-metin">{ilkAdim}</span></div>}
      <button type="button" className={['btn', acil ? 'hayir' : 'birincil', 'sirada-dugme'].join(' ')} onClick={tikla}>{dugme}</button>
    </div></>;
}

/** Sayfa içindeki bölüme kaydırır (Sıradaki Adım düğmesi listedeki işe götürür). */
export const bolumeGit = (id: string) => { const e = document.getElementById(id); if (e) { e.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (e instanceof HTMLDetailsElement) e.open = true; } };
/** Menüdeki başka sayfaya geçer (Panel "sayfa-git" olayını dinler). */
export const sayfayaGit = (sayfa: string) => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }));

export type Adim = { ad: string; durum: 'bitti' | 'simdi' | 'sonra'; ozet?: string; gelecek: string; icerik: ReactNode | null };

/**
 * EKS-7: iş emri ayrıntısı adım adım ilerler. Yalnız sıradaki adım açık gelir; tamamlanan adım kısa özetle kapalı durur,
 * gelecek adım gri ve tek satırla ne olacağını söyler. Şu an işlem yapılabilen her adım dokununca açılır; hiçbir işlem kaybolmaz.
 */
export function AdimAdim({ adimlar }: { adimlar: Adim[] }) {
  const [acik, setAcik] = useState(() => adimlar.findIndex((a) => a.durum === 'simdi'));
  return <><Bolum b="İş Emri Adımları" />
    <ol className="adimlar">{adimlar.map((a, i) => {
      const ac = acik === i && Boolean(a.icerik);
      const not = a.durum === 'bitti' ? a.ozet ?? 'Tamamlandı' : a.durum === 'simdi' ? 'Sıradaki Adım' : a.gelecek;
      return <li key={a.ad} className={['adim', `adim-${a.durum}`, ac ? 'acik' : ''].join(' ').trim()}>
        <button type="button" className="adim-bas" disabled={!a.icerik} aria-expanded={ac} onClick={() => setAcik(ac ? -1 : i)}>
          <span className="adim-no" aria-hidden="true">{a.durum === 'bitti' ? '✓' : i + 1}</span>
          <span className="adim-yazi"><span className="adim-ad">{a.ad}</span><span className="adim-not">{not}</span></span>
          {a.icerik && <span className="adim-ok" aria-hidden="true">{ac ? '▴' : '▾'}</span>}
        </button>
        {ac && <div className="adim-govde">{a.icerik}</div>}
      </li>;
    })}</ol></>;
}

/** Adım içindeki zorunlu iş: kısa talimatla işaretli kutu (güvenlik gereği, menfaat bildirimi gibi). */
export const Zorunlu = ({ metin, children }: { metin: string; children: ReactNode }) => <div className="zorunlu-is"><div className="zorunlu-et"><b>Zorunlu</b> · {metin}</div>{children}</div>;
