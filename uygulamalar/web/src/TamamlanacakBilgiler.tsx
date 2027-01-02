import { useContext, useState } from 'react';
import { OturumBaglami } from './SiradakiAdim';
import { DurumSatiri, etiketDuzeni } from './DurumSatiri';
import { eksikSayisi, tamamlanacakSatirlari, type EksikGirdisi } from './tamamlanacak';

/* CEO 31.12.2026: bütün satırlar aynı türden eksik bilgidir; hepsi aynı ⚠ simgesini taşır. Geçişi engelleyen satır simgeyle değil, satırdaki
   "… geçiş bunu bekler" notu ve kırmızımsı sol çizgiyle (tb-engel), süresi geçen satır kırmızı simge rengi ve sol çizgiyle (tb-gecmis) ayırt edilir. */
const SIMGE = '⚠';
const OKUNUR = { gecmis: 'Süresi geçti', engel: 'Bir geçişi engelliyor', diger: 'Tamamlanmalı' } as const;

/**
 * EKP-1 (CEO 30.12.2026): Dosya sayfasının üstündeki ayrı ayrı eksik satırları (belge, yat, klas ve kullanım, acil açılış, dosya bilgisi, malik) yerine tek panel.
 * Başlık "Tamamlanacak Bilgiler · n eksik"; süresi geçen varsa kırmızı ve "· 1'inin süresi geçti", yoksa sarı. Daralt / Göster tercihi kullanıcı başına tarayıcıda
 * saklanır. Satırlar: simge, grup, eksikler, sağda Tamamla düğmesi (ilgili bölüm); yalnız gerektiğinde altta kısa gri neden cümlesi. Eksik yoksa tek yeşil satır.
 */
export function TamamlanacakBilgiler({ d, git, kullanici }: { d: EksikGirdisi; git: (bolum: string) => void; kullanici?: string }) {
  // EKP-1: Daralt / Göster tercihi oturumdaki kullanıcının kimliğiyle ayrılır (aynı tarayıcıda başka kullanıcı kendi tercihini görür).
  const oturum = useContext(OturumBaglami);
  const anahtar = `yatonet_tb_daralt_${kullanici ?? oturum?.kullanici ?? 'ortak'}`;
  // U2-048 (K37): yalnız işi durdurmayan eksik varsa panel (kullanıcı tercihi yoksa) daralmış gelir.
  const l0 = tamamlanacakSatirlari(d); const durdurur = l0.some((x) => x.tur !== 'diger');
  const [dar, setDar] = useState(() => { try { const t = localStorage.getItem(anahtar); return t === null ? !durdurur : t === '1'; } catch { return !durdurur; } });
  const degis = () => { const y = !dar; setDar(y); try { localStorage.setItem(anahtar, y ? '1' : '0'); } catch { /* depo kapalı */ } };
  const l = l0;
  if (!l.length) return <DurumSatiri tur="tamam" bas="Dosya bilgileri tam." />;
  const n = eksikSayisi(d); const gecmis = l.filter((x) => x.tur === 'gecmis').length;
  return <section className={`tb-panel ${gecmis ? 'tb-engel' : 'tb-dikkat'}`} aria-labelledby="tb-bas">
    <div className="tb-ust">
      <span className="tb-simge" aria-hidden="true">{gecmis ? '⛔' : '⚠'}</span>
      {/* ÇEV-K44-Ö3 (K45): başlık iki metin düğümü; İngilizce ekranda kalıpla çevrilir (önceden "Tamamlanacak Bilgiler · " ayrı düğümde kaldığı için Türkçe kalıyordu). Türkçe görünüm aynı. */}
      <h2 id="tb-bas" className="tb-baslik">{`Tamamlanacak Bilgiler · ${n || l.length} eksik`}{gecmis ? ` · ${gecmis}'inin süresi geçti` : ''}</h2>
      <button type="button" className="secim-cip tb-daralt" aria-expanded={!dar} onClick={degis}>{dar ? 'Göster' : 'Daralt'}</button>
    </div>
    {/* U2-048 (K37): geçişi durduran ve süresi geçen satırlar görünür; işi durdurmayan eksikler (ruhsat, bayrak vb.) altta kapalı satırda. */}
    {!dar && [l.filter((x) => x.tur !== 'diger'), l.filter((x) => x.tur === 'diger')].map((grup, gi) => grup.length === 0 ? null : gi === 1 && durdurur ? <details key="diger" className="tb-diger"><summary>İşi Durdurmayan Eksikler ({grup.length})</summary>{satirlar(grup)}</details> : <div key={gi}>{satirlar(grup)}</div>)}
  </section>;
  function satirlar(g: typeof l) { return <ul className="tb-liste">{g.map((x) => <li key={`${x.grup}-${x.eksik}`} className={`tb-satir tb-${x.tur}`}>
      <span className="tb-isaret" aria-hidden="true">{SIMGE}</span><span className="gizli">{OKUNUR[x.tur]}: </span>
      <b className="tb-grup">{x.grup}</b>
      {x.alanlar ? <ul className="tb-eksik ds-cipler" aria-label={`${x.grup}: eksik alanlar`}>{x.alanlar.map((a) => <li key={a} className="ds-cip">{etiketDuzeni(a)}</li>)}</ul> : <span className="tb-eksik">{x.eksik}</span>}
      <button type="button" className="btn2 kucuk birincil tb-dugme" onClick={() => git(x.bolum)} aria-label={`${x.grup}: Tamamla`}>Tamamla</button>
      {x.neden && <small className="tb-neden">{x.neden}</small>}
    </li>)}</ul>; }
}
