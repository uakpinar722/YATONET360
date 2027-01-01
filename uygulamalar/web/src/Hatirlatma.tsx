import { toplantiyaGit } from './Toplanti';
import { useCallback, useEffect, useState } from 'react';
import { istek } from './api';
import { SoruIpucu } from './BolumAciklama';
import { SonTarih, useSaat } from './SonTarih';
import { turAcikMi } from './Yonlendirme';
import { kodsuz } from './Yazim';
import { kartiGoster } from './Bugun';

type Kayit = { anahtar: string; tur: 'İş' | 'Toplantı'; baslik: string; zaman: string; kart?: string; toplanti?: string };
type Ayar = { acik: boolean; toplantiDk: number; isDk: number };

const DEPO = 'yatonet-hatirlatma';
/** Kapatılan ve ertelenen hatırlatmalar bu cihazda tutulur: anahtar → yeniden gösterilecek an (kapatılan için kaydın zamanı). */
const oku = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(DEPO) ?? '{}') as Record<string, number>; } catch { return {}; } };
const yaz = (v: Record<string, number>) => { try { localStorage.setItem(DEPO, JSON.stringify(v)); } catch { /* tarayıcı depolaması kapalı */ } };
const ERTELE = [5, 15, 60];
const TOPLANTI_SEC = [5, 10, 15, 30, 60];
const IS_SEC = [30, 60, 120, 240, 480, 1440];
const sure = (dk: number) => (dk >= 60 && dk % 60 === 0 ? `${dk / 60} saat` : `${dk} dakika`);
const ACIKLAMA = 'Yaklaşan toplantılarınız bu kutuda hatırlatılır; süresi yaklaşan işleriniz sağ alttaki iş kartında hatırlatılır. Kapat düğmesi o kaydın hatırlatmasını bu cihazda kapatır; Ertele seçilen süre sonra yeniden gösterir. Hatırlatma Ayarları ile hatırlatmayı kapatabilir, toplantıdan ve işin son tarihinden ne kadar önce hatırlatılacağını seçebilirsiniz.';

/**
 * CEO 16.12.2026: kısa süresi kalan iş ve toplantı kullanıcının ekranının ortasında hatırlatma kutusu olarak açılır; kapatılabilir, ertelenebilir, ayarlanabilir.
 * SDE-2 A (CEO 01.01.2027, karar 106): ekran ortasındaki kutu yalnız toplantı için açılır; süresi yaklaşan iş sağ alttaki iş kartına (IsGonderim, "is-hatirlatma" olayı) düşer.
 * Varsayılan: toplantıya 15 dakika, işin son tarihine 2 saat kala (süresi geçmiş iş de 24 saat boyunca hatırlatılır). Liste dakikada bir yenilenir.
 */
export function Hatirlatma() {
  const [v, setV] = useState<{ ayar: Ayar; kayitlar: Kayit[] } | null>(null);
  const [gizli, setGizli] = useState<Record<string, number>>(oku);
  const [ayarAcik, setAyarAcik] = useState(false); const [taslak, setTaslak] = useState<Ayar | null>(null); const [hata, setHata] = useState('');
  const [ertele, setErtele] = useState(15);
  // TST-18: aynı hatırlatma bir oturumda bir kez açılır (sayfa yenilense de); yeni oturumda süresi hâlâ yakınsa yeniden gösterilir.
  const [oturumda] = useState<Set<string>>(() => { try { return new Set(JSON.parse(sessionStorage.getItem('yatonet-hatirlatma-oturum') ?? '[]') as string[]); } catch { return new Set(); } });
  // EKS3-T: ilk kullanım turu açıkken pencere açılmaz (iki pencere üst üste binmesin); tur bitince veya atlanınca açılır.
  const [tur, setTur] = useState(turAcikMi);
  useEffect(() => { const f = (x: Event) => setTur(Boolean((x as CustomEvent<boolean>).detail)); window.addEventListener('ilk-tur-durum', f); setTur(turAcikMi()); return () => window.removeEventListener('ilk-tur-durum', f); }, []);
  useSaat(30_000);
  const yukle = useCallback(() => { void istek<{ ayar: Ayar; kayitlar: Kayit[] }>('/hatirlatmalar').then(setV).catch(() => undefined); }, []);
  useEffect(() => { yukle(); const t = setInterval(yukle, 60_000); return () => clearInterval(t); }, [yukle]);
  useEffect(() => { const f = () => { setTaslak(null); setAyarAcik(true); }; window.addEventListener('hatirlatma-ayar', f); return () => window.removeEventListener('hatirlatma-ayar', f); }, []);
  if (!v || (tur && !ayarAcik)) return null;
  const simdi = Date.now();
  const vadede = (x: Kayit) => {
    const z = +new Date(x.zaman); const esik = (x.tur === 'Toplantı' ? v.ayar.toplantiDk : v.ayar.isDk) * 60_000;
    return z - simdi <= esik && (x.tur === 'İş' || z > simdi - 30 * 60_000);
  };
  const anahtar = (x: Kayit) => `${x.anahtar}@${x.zaman}`;
  const vadeli = v.ayar.acik ? v.kayitlar.filter((x) => vadede(x) && !((gizli[anahtar(x)] ?? 0) > simdi) && !oturumda.has(anahtar(x))) : [];
  try { const l = new Set(JSON.parse(sessionStorage.getItem('yatonet-hatirlatma-oturum') ?? '[]') as string[]); vadeli.forEach((x) => { l.add(anahtar(x)); if (x.tur === 'İş') oturumda.add(anahtar(x)); }); sessionStorage.setItem('yatonet-hatirlatma-oturum', JSON.stringify([...l])); } catch { /* depo kapalı */ }
  // SDE-2: iş hatırlatması sağ alttaki iş kartına gider (kart kapatılana kadar kalır); kutuda yalnız toplantı kalır.
  const isler = vadeli.filter((x) => x.tur === 'İş');
  if (isler.length) window.setTimeout(() => window.dispatchEvent(new CustomEvent('is-hatirlatma', { detail: isler.map((x) => ({ anahtar: anahtar(x), baslik: x.baslik, zaman: x.zaman, kart: x.kart })) })), 0);
  const goster = vadeli.filter((x) => x.tur === 'Toplantı');
  if (!goster.length && !ayarAcik) return null;
  const sakla = (y: Record<string, number>) => { const t = Object.fromEntries(Object.entries(y).filter(([, z]) => z > simdi - 86_400_000)); setGizli(t); yaz(t); };
  const kapat = (x: Kayit) => sakla({ ...gizli, [anahtar(x)]: +new Date(x.zaman) + 86_400_000 });
  const ertelendi = (x: Kayit) => sakla({ ...gizli, [anahtar(x)]: simdi + ertele * 60_000 });
  const tumunuKapat = () => sakla({ ...gizli, ...Object.fromEntries(goster.map((x) => [anahtar(x), +new Date(x.zaman) + 86_400_000])) });
  const git = (x: Kayit) => {
    if (x.toplanti) toplantiyaGit(x.toplanti);
    else { window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' })); kartiGoster(x.kart!, 5000); } // EKS-2b: kart kapalı grupta olsa da açılır
    ertelendi(x);
  };
  const kaydet = () => { setHata(''); void istek<{ ayar: Ayar }>('/profil/hatirlatma', taslak ?? v.ayar).then((r) => { setV({ ...v, ayar: r.ayar }); setAyarAcik(false); }).catch((e) => setHata((e as Error).message)); };
  const t = taslak ?? v.ayar;
  return <div className="hat-ort" role="dialog" aria-modal="true" aria-labelledby="hat-baslik">
    <div className="hat-kutu">
      <h2 id="hat-baslik">Hatırlatma<SoruIpucu etiket="Hatırlatma" metin={ACIKLAMA} /></h2>
      {goster.length === 0 && <div className="not">Şu anda hatırlatılacak toplantı yok.</div>}
      {goster.map((x) => <div key={x.anahtar} className="hat-oge">
        <div className="ust2"><b>{x.tur === 'Toplantı' ? 'Toplantı · ' : ''}{kodsuz(x.baslik)}</b>{/* EKS3-T6: form kodu görüntüde gizli */}</div>
        <SonTarih zaman={x.zaman} etiket={x.tur === 'Toplantı' ? '' : 'Son Tarih'} />
        <div className="hat-dugmeler">
          <button type="button" className="btn2 kucuk git" onClick={() => git(x)}>{x.tur === 'Toplantı' ? 'Toplantıya Git' : 'İşe Git'}</button>
          <button type="button" className="btn2 kucuk" onClick={() => ertelendi(x)}>{ertele} Dakika Ertele</button>
          <button type="button" className="btn2 kucuk hayir" onClick={() => kapat(x)}>Kapat</button>
        </div>
      </div>)}
      {ayarAcik && <div className="hat-ayar">
        <label className="kutu"><input type="checkbox" checked={t.acik} onChange={(e) => setTaslak({ ...t, acik: e.target.checked })} /><span>Hatırlatma kutusu açılsın</span></label>
        <div className="yan">
          <div><label htmlFor="hat-top">Toplantıdan Önce</label><select id="hat-top" value={t.toplantiDk} onChange={(e) => setTaslak({ ...t, toplantiDk: Number(e.target.value) })}>{TOPLANTI_SEC.map((d) => <option key={d} value={d}>{sure(d)}</option>)}</select></div>
          <div><label htmlFor="hat-is">İşin Son Tarihinden Önce</label><select id="hat-is" value={t.isDk} onChange={(e) => setTaslak({ ...t, isDk: Number(e.target.value) })}>{IS_SEC.map((d) => <option key={d} value={d}>{sure(d)}</option>)}</select></div>
        </div>
        {hata && <div className="hata" role="alert">{hata}</div>}
        <div className="hat-dugmeler"><button type="button" className="btn2 kucuk evet" onClick={kaydet}>Ayarı Kaydet</button><button type="button" className="btn2 kucuk" onClick={() => { setAyarAcik(false); setTaslak(null); }}>Vazgeç</button></div>
      </div>}
      <div className="hat-alt">
        <span className="hat-dugmeler"><label htmlFor="hat-ertele" className="gizli">Erteleme Süresi</label><select id="hat-ertele" value={ertele} onChange={(e) => setErtele(Number(e.target.value))}>{ERTELE.map((d) => <option key={d} value={d}>{d} dakika sonra</option>)}</select>
          {goster.length > 1 && <button type="button" className="btn2 kucuk ertele" onClick={() => sakla({ ...gizli, ...Object.fromEntries(goster.map((x) => [anahtar(x), simdi + ertele * 60_000])) })}>Tümünü Ertele</button>}</span>
        <span className="hat-dugmeler">{!ayarAcik && <button type="button" className="btn2 kucuk" onClick={() => { setTaslak(v.ayar); setAyarAcik(true); }}>Hatırlatma Ayarları</button>}
          {goster.length > 0 && <button type="button" className="btn2 kucuk hayir" onClick={tumunuKapat}>Tümünü Kapat</button>}</span>
      </div>
    </div>
  </div>;
}

/** Profil sayfasından da açılabilen ayar düğmesi: kutu yokken ayar penceresini açar. */
export function hatirlatmaAyariAc() { window.dispatchEvent(new CustomEvent('hatirlatma-ayar')); }
