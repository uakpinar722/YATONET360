import { Aciklama } from './Aciklama';
/**
 * YG-1452: yönlendirmeli fotoğrafta çekim yönü yat silüeti (üstten görünüş, baş yukarıda) üzerinde okla gösterilir.
 * Ok, fotoğrafçının durduğu yerden yata bakış yönünü gösterir; güvertede tepeden çekim, bölge karelerinde bölgeye yakın çekim işaretlenir.
 */
const YON: Record<string, { x1: number; y1: number; x2: number; y2: number; metin: string }> = {
  'Genel – Baş': { x1: 60, y1: 6, x2: 60, y2: 30, metin: 'Baştan, yatın önünden' },
  'Genel – Kıç': { x1: 60, y1: 174, x2: 60, y2: 150, metin: 'Kıçtan, yatın arkasından' },
  'Genel – Sancak': { x1: 114, y1: 90, x2: 88, y2: 90, metin: 'Sancak tarafından (baş yukarıdayken sağ)' },
  'Genel – İskele': { x1: 6, y1: 90, x2: 32, y2: 90, metin: 'İskele tarafından (baş yukarıdayken sol)' },
  'Genel – Güverte': { x1: 110, y1: 20, x2: 70, y2: 80, metin: 'Güverteye yukarıdan' },
  'Bölge – Geniş Plan': { x1: 112, y1: 130, x2: 76, y2: 104, metin: 'Bölgenin tamamı görünecek uzaklıktan' },
  'Bölge – Yakın Plan (Ölçekli)': { x1: 96, y1: 118, x2: 74, y2: 102, metin: 'Bölgeye yakından, ölçek referansıyla' },
};

export function FotoYonu({ kalem, bolge }: { kalem: string; bolge?: string }) {
  const y = YON[kalem];
  if (!y) return <Aciklama>Kimlik karesi: yat adı, sicil / ruhsat no veya tekne kimlik no (HIN) okunaklı çekilir.</Aciklama>;
  const etiket = `Çekim yönü: ${y.metin}${bolge && kalem.startsWith('Bölge') ? ` · Bölge ${bolge}` : ''}`;
  return <figure className="foto-yonu" style={{ margin: '8px 0' }}>
    <svg viewBox="0 0 120 180" width="120" height="180" role="img" aria-label={etiket}>
      <path d="M60 30 C82 52 88 80 88 110 L86 150 L34 150 L32 110 C32 80 38 52 60 30 Z" fill="#F0E4D4" stroke="#162442" strokeWidth="2" />
      <rect x="46" y="88" width="28" height="30" rx="4" fill="none" stroke="#162442" strokeWidth="1.5" />
      {kalem.startsWith('Bölge') && <circle cx="70" cy="100" r="7" fill="none" stroke="#B3261E" strokeWidth="2" />}
      <defs><marker id="ok-ucu" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#B3261E" /></marker></defs>
      <line x1={y.x1} y1={y.y1} x2={y.x2} y2={y.y2} stroke="#B3261E" strokeWidth="3" markerEnd="url(#ok-ucu)" />
    </svg>
    <figcaption className="not">{etiket}</figcaption>
  </figure>;
}
