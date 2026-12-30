import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type Oneri = { kimlik: string; oneri_konusu: string; oneri_icerigi: string; duzeltilmis_icerik: string | null; karar: string | null; karar_gerekcesi: string | null; karar_veren: string | null; duzeltme_sayisi: number; denetim: string[] };

/**
 * YG-1092, YG-1099, YG-1100: yapay zekâ önerileri iç kayıttır. Öneri düzeltilir (her düzeltme kayda geçer), gerekçeyle kabul veya reddedilir;
 * kaynakta olmayan sayı ya da teminat/sorumluluk yorumu varken kabul edilemez. Kabul edilen rapor taslağı rapor formunda seçilir.
 */
export function YzOneriler({ dosya, ihbar, sec }: { dosya?: string; ihbar?: string; sec?: (id: string) => void }) {
  const [l, setL] = useState<Oneri[]>([]); const [m, setM] = useState(''); const [d, setD] = useState<Record<string, string>>({}); const [g, setG] = useState<Record<string, string>>({});
  const [belgeler, setBelgeler] = useState<{ kimlik: string; ad: string; belge_turu: string | null }[]>([]); const [belge, setBelge] = useState('');
  const [bagli, setBagli] = useState(false);
  const yk = () => void istek<Oneri[]>(ihbar ? `/ihbar/${ihbar}/yz-oneriler` : `/dosya/${dosya}/yz-oneriler`).then(setL).catch(() => setL([]));
  useEffect(() => { if (dosya) void istek<typeof belgeler>(`/dosya/${dosya}/yz/belgeler`).then(setBelgeler).catch(() => setBelgeler([])); }, [dosya]);
  useEffect(yk, [dosya, ihbar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void istek<{ bagli: boolean }>('/yz/durum').then((x) => setBagli(x.bagli)).catch(() => setBagli(false)); }, []);
  if (!l.length && !bagli) return null;
  const yap = (p: Promise<unknown>, tamam: string) => void p.then(() => { setM(tamam); yk(); }).catch((e) => setM((e as Error).message));
  return <details><summary><span className="oz-bas">Yapay Zekâ Önerileri (İç Kayıt)</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Yapay Zekâ Önerileri (İç Kayıt)" />{m && <div className="not" role="status">{m}</div>}
    {bagli && ihbar && <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => yap(istek(`/ihbar/${ihbar}/yz/mukerrer`, {}), 'Olası mükerrer adaylar önerildi; Mükerrerlik Kontrolünde kararınızı veriniz.')}>Yapay Zekâ ile Mükerrer Tara</button>{/* YG-1106 */}</div>}
    {bagli && dosya && <div className="dugmeler"><button className="btn2 kucuk ertele" onClick={() => yap(istek(`/dosya/${dosya}/yz/eksik-kontrol`, {}), 'Eksik kanıt ve alan önerisi hazırlandı.')}>Eksik Kontrolü İste</button>{/* YG-1107 */}
      {belgeler.length > 0 && <><label htmlFor={`yz-b-${dosya}`}>Belge</label><select id={`yz-b-${dosya}`} value={belge} onChange={(e) => setBelge(e.target.value)}><option value="">Seçiniz</option>{belgeler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}{x.belge_turu ? ` (${x.belge_turu})` : ''}</option>)}</select>
      <button className="btn2 kucuk birincil cerceve" disabled={!belge} onClick={() => yap(istek(`/belge/${belge}/yz/siniflandir`, {}), 'Tür ve bilgi sınıfı önerisi hazırlandı.')}>Sınıflandırma Öner</button>{/* YG-1103 */}</>}</div>}
    {bagli && dosya && <div className="dugmeler">{/* YG-1098, YG-1105: öneri ister; sonuç aşağıda karar bekler */}<button className="btn2 kucuk birincil" onClick={() => yap(istek(`/dosya/${dosya}/yz/rapor-taslagi`, {}), 'Taslak önerisi hazırlandı; kontrol edip karar veriniz.')}>Rapor Taslağı İste</button><button className="btn2 kucuk birincil cerceve" onClick={() => yap(istek(`/dosya/${dosya}/yz/rapor-ozeti`, {}), 'Özet önerisi hazırlandı.')}>Rapor Özeti İste</button><button className="btn2 kucuk birincil cerceve" onClick={() => yap(istek(`/dosya/${dosya}/yz/islem-kodu`, {}), 'İşlem kodu önerisi hazırlandı; katalogdan kontrol edip karar veriniz.')}>İşlem Kodu Öner</button>{/* YG-1104 */}</div>}
    {l.map((x) => <div className="kart" key={x.kimlik}><b>{x.oneri_konusu}</b>{x.karar ? ` · ${x.karar} (${x.karar_veren ?? ''}: ${x.karar_gerekcesi ?? ''})` : ' · Karar Bekliyor'}{x.duzeltme_sayisi ? ` · ${x.duzeltme_sayisi} düzeltme` : ''}
      {x.denetim.map((u) => <div className="uyari" key={u}>{u}</div>)}
      {x.karar ? <div className="not">{x.duzeltilmis_icerik ?? x.oneri_icerigi}</div> : <>
        <label htmlFor={`yz-d-${x.kimlik}`}>Öneri Metni</label><textarea id={`yz-d-${x.kimlik}`} rows={6} value={d[x.kimlik] ?? x.duzeltilmis_icerik ?? x.oneri_icerigi} onChange={(e) => setD({ ...d, [x.kimlik]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={d[x.kimlik] === undefined} onClick={() => yap(istek(`/yz-oneri/${x.kimlik}/duzelt`, { icerik: d[x.kimlik] }), 'Düzeltme kaydedildi.')}>Düzeltmeyi Kaydet</button>
        <label htmlFor={`yz-g-${x.kimlik}`}>Karar Gerekçesi</label><input id={`yz-g-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
        <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!g[x.kimlik]?.trim() || x.denetim.length > 0} onClick={() => yap(istek(`/yz-oneri/${x.kimlik}/karar`, { karar: 'Kabul', gerekce: g[x.kimlik] }), 'Öneri kabul edildi.')}>Kabul Et</button>
          <button className="btn2 kucuk hayir cerceve" disabled={!g[x.kimlik]?.trim()} onClick={() => yap(istek(`/yz-oneri/${x.kimlik}/karar`, { karar: 'Ret', gerekce: g[x.kimlik] }), 'Öneri reddedildi.')}>Reddet</button></div></>}
      {x.karar === 'Kabul' && sec && <button className="btn2 kucuk birincil" onClick={() => { sec(x.kimlik); setM('Taslak rapora bağlanacak.'); }}>Rapora Taslak Olarak Bağla</button>}
    </div>)}</details>;
}
