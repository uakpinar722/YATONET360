/**
 * IND-1 (CEO 30.12.2026, #6): ortak indirme ızgarası. Düğmeler satıra tam yayılır; her biçim kendi renginde ve simgeli:
 * PDF kırmızı, Word mavi, Excel yeşil. Ayrı düz "btn2" indirme bağlantısı yerine bu kullanılır.
 */
export type IndirmeBicimi = 'pdf' | 'word' | 'excel';
export type IndirmeOgesi = { ad: string; href: string; bicim: IndirmeBicimi; /** Yeni sekmede aç (PDF önizleme) */ yeniSekme?: boolean; title?: string };

const RENK: Record<IndirmeBicimi, string> = { pdf: '#B3261E', word: '#1F5BB5', excel: '#1D6F42' };
const ETIKET: Record<IndirmeBicimi, string> = { pdf: 'PDF', word: 'DOC', excel: 'XLS' };
const ALT: Record<IndirmeBicimi, string> = { pdf: 'PDF İndir', word: 'Word İndir', excel: 'Excel İndir' };

/** Belge simgesi: sayfa şekli ve üzerinde biçim etiketi. */
export function BelgeSimge({ b }: { b: IndirmeBicimi }) {
  const r = RENK[b];
  return <svg className="ind-simge" width="30" height="36" viewBox="0 0 30 36" aria-hidden="true"><path d="M3 1h17l7 7v25a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="#fff" stroke={r} strokeWidth="1.6" /><path d="M20 1v7h7" fill="none" stroke={r} strokeWidth="1.6" /><rect x="3" y="19" width="24" height="11" rx="2" fill={r} /><text x="15" y="27.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff">{ETIKET[b]}</text></svg>;
}

export function IndirmeIzgara({ ogeler }: { ogeler: IndirmeOgesi[] }) {
  if (!ogeler.length) return null;
  return <div className="indirme-izgara">{ogeler.map((o) => <a key={`${o.href}${o.bicim}`} className={`indirme ind-${o.bicim}`} href={o.href} title={o.title} {...(o.yeniSekme ? { target: '_blank', rel: 'noreferrer' } : {})}>
    <BelgeSimge b={o.bicim} /><span><b>{o.ad}</b><small>{ALT[o.bicim]}</small></span></a>)}</div>;
}
