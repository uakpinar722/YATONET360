import { useContext, useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { eur, tarih } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { Bos } from './Bos';
import { durumRenk } from './SiraliTablo';
import { TALEP_DEGISTI } from './CeoAdina';
import { OturumBaglami, bekleyenSayilari, bolumKimligi } from './SiradakiAdim';

type Talep = { tur: string; no: string | null; ozet: string; tutar_eur: string | null; durum: string; zaman: string; bekledigi: string | null };

/**
 * EKS-10 (CEO 19.12.2026): İdari Talebim sayfasındaki tek "Taleplerim" tablosu. Kişinin tüm idari talepleri tür, no, konu, durum ve
 * talebin beklediği makamla (rol adı) tek listede; önce açık talepler. Veri GET /idari-talebim; CEO adına seçimi açıkken CEO'nun kayıtları.
 */
export function Taleplerim({ adina, yenile = 0 }: { adina: boolean; yenile?: number }) {
  const [l, setL] = useState<Talep[] | null>(null); const [n, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); window.addEventListener(TALEP_DEGISTI, f); return () => window.removeEventListener(TALEP_DEGISTI, f); }, []);
  useEffect(() => { void istek<{ talepler: Talep[] }>(`/idari-talebim${adina ? '?adina=CEO' : ''}`).then((r) => setL(r.talepler)).catch(() => setL(null)); }, [adina, yenile, n]);
  if (!l) return null;
  return <><Bolum b="İdari Taleplerim" ad="Taleplerim" />
    {l.length === 0 ? <Bos m="Henüz talebiniz bulunmamaktadır." adim="Yukarıdan talep türünü seçip formu doldurunuz; gönderdiğiniz talep burada görünür." />
      : <div className="talep-kartlari">{/* CEO 30.12.2026: tablo yerine okunur talep kartları: tür ve no üstte, konu ortada, durum ve nerede beklediği altta */}{l.map((x, i) => <div key={i} className="talep-kart">
        <div className="tk-ust"><em className="rozet lac">{x.tur}</em>{x.no && <span className="tk-no">{x.no}</span>}<span className="tk-tarih">{tarih(x.zaman)}</span></div>
        <div className="tk-konu">{x.ozet}{x.tutar_eur !== null && <b className="tk-tutar">{eur(x.tutar_eur)}</b>}</div>
        <div className="tk-alt"><span className="tk-et">Durum</span><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em><span className="tk-et">Nerede Bekliyor</span><span className="tk-bekler">{x.bekledigi ?? '—'}</span></div>
      </div>)}</div>}</>;
}

/** Kutudaki bölümlerden iş kartı bekleyenler (KART_HEDEFI eşlemesi); Belge Onayları kendi listesinden sayılır (aynı iş iki kez sayılmaz). */
const KUTU_KART_BOLUMLERI = ['Erişim İncelemesi', 'Bildirimler', 'Karnem', 'Sosyal Medya Bildirimi'];
const KUTU = 'Diğer Kişisel İşlemlerim';

/**
 * EKS10-T1 (CEO 21.12.2026): İdari Talebim sayfasında puantaj, zimmet, belge onayı, karne, istifa ve diğer kişisel bölümler tek kapalı "Diğer Kişisel İşlemlerim" kutusunda.
 * Süreli iş gizlenmesin diye kişiden işlem bekleyen kayıtlar (onay bekleyen belge veya zimmet, süresi işleyen disiplin savunması, ayrılış beyanı ve kutudaki bölümlerin iş kartları)
 * başlıkta "n Bekleyen İş" rozetiyle sayılır; bekleyen iş varsa kutu açık gelir. Sayım mevcut okuma uçlarından yapılır; yeni uç yoktur.
 */
export function DigerKisiselIslemlerim({ yenile = 0, children }: { yenile?: number; children: ReactNode }) {
  const c = useContext(OturumBaglami);
  const [n, setN] = useState(0); const [nb, setNb] = useState({ belge: 0, disiplin: 0, ayrilis: 0 });
  useEffect(() => {
    let iptal = false;
    void Promise.all([
      istek<{ kayitlar: { bana: boolean; durum: string }[] }>('/imza-beyanlari').then((r) => r.kayitlar.filter((x) => x.bana && x.durum === 'Onay Bekliyor').length).catch(() => 0),
      istek<{ karar: string | null; savunma: string | null; savunma_son: string | null }[]>('/disiplin/benim').then((l) => l.filter((x) => !x.karar && !x.savunma && x.savunma_son).length).catch(() => 0),
      istek<{ benim: boolean; cihaz_beyan_zamani: string | null; gizlilik_okundu_zamani: string | null }[]>('/ayrilis').then((l) => l.filter((x) => x.benim && (!x.cihaz_beyan_zamani || !x.gizlilik_okundu_zamani)).length).catch(() => 0),
    ]).then((s) => { if (!iptal) { setN(s.reduce((a, x) => a + x, 0)); setNb({ belge: s[0]!, disiplin: s[1]!, ayrilis: s[2]! }); } });
    return () => { iptal = true; };
  }, [yenile]);
  const kart = c ? bekleyenSayilari(c.kartlar, 'idari') : {};
  const top = n + KUTU_KART_BOLUMLERI.reduce((t, b) => t + (kart[b] ?? 0), 0);
  // EKSD-42 (CEO 22.12.2026): bekleyen işi olan alt bölüm adıyla işaretlenir.
  const hangi = [...(nb.belge ? [['Belge Onayları', nb.belge] as const] : []), ...(nb.disiplin ? [['Disiplin Savunması', nb.disiplin] as const] : []), ...(nb.ayrilis ? [['Ayrılış Beyanı', nb.ayrilis] as const] : []), ...KUTU_KART_BOLUMLERI.filter((b) => (kart[b] ?? 0) > 0).map((b) => [b, kart[b]!] as const)];
  return <details className={`katla${top ? ' bekleyenli' : ''}`} id={bolumKimligi(KUTU)} open={top > 0}>
    <summary data-bolum={KUTU}><span className="kt-ad">{KUTU}</span>{top > 0 && <em className="rozet kirmizi">{top} Bekleyen İş</em>}</summary>
    <Talimat b={KUTU} />{hangi.length > 0 && <div className="uyari" role="note">Bekleyen iş: {hangi.map(([b, x], i) => <span key={b}>{i ? ' · ' : ''}<b>{b}</b> <em className="rozet kirmizi">{x}</em></span>)}</div>}{children}
  </details>;
}
