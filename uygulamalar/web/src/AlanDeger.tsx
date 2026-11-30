import type { ReactNode } from 'react';

/** YG-1567: alan–değer satırı; etiketler ve ":" işaretleri aynı sütunda hizalanır (telefonda etiket genişliği daralır). */
export const AD = ({ et, children }: { et: string; children: ReactNode }) => <div className="ad"><span className="ad-et">{et}</span><span className="ad-ay">: </span><span className="ad-d">{children}</span></div>;
