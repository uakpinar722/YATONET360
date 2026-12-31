import { Bolum } from './BolumAciklama';
import { DigerGirdi } from './DigerGirdi';
import { Aciklama, ay } from './Aciklama';
import { SonucSatiri } from './DurumSatiri';
import { useEffect, useState, type ReactNode } from 'react';
import { STablo } from './SiraliTablo';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { eur, sayiOku, digerAd, digerEksik } from './bicim';

const Blok = ({ baslik, children }: { baslik: string; children: ReactNode }) => <><Bolum b={baslik} /><div className="ozet">{children}</div></>; // CEO 14.12.2026: başlıkta ? talimatı
function useYap(yenile: () => unknown) {
  const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const yap = async (f: () => Promise<any>, tamam?: string) => { setHata(''); setNot(''); try { const r = await f(); if (tamam) setNot(tamam); await yenile(); return r; } catch (x) { setHata((x as Error).message); } };
  const Mesaj = () => <SonucSatiri hata={hata} m={not} />; // DRM-1: hata kırmızı engel, sonuç yeşil tamam
  return { yap, Mesaj };
}

type Satir = { kaynak: string; tur_diger?: string | null; aciklama: string; tutar_eur: number | null; tutar_tl: number | null; vade: string; kimlik?: string };
const tr = (t: string) => t.split('-').reverse().join('.');

/** YG-918: ön muhasebe ödeme takvimi; masraf 7'si/21'i, maaş izleyen ayın ilk iş günü; vergi, SGK ve diğer ödemeler elle girilir. */
export function OdemeTakvimi() {
  const [v, setV] = useState<{ satirlar: Satir[]; oneri: { masraf: string; maas: string } } | null>(null);
  const [f, setF] = useState({ tur: 'Vergi', turDiger: '', aciklama: '', tutarTl: '', vade: '' });
  const yukle = () => istek<NonNullable<typeof v>>('/odeme-takvimi').then(setV);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  const { gorunen, tumu } = useIlkOn(v?.satirlar); // EKS-6: en yakın vadeli ilk 10 satır
  if (!v) return null;
  return (
    <Blok baslik="Ödeme Takvimi"><Mesaj />
      <Aciklama>{`Önerilen vade · Personel masrafı: ${ay(tr(v.oneri.masraf))} · Maaş: ${ay(tr(v.oneri.maas))}`}</Aciklama>
      <div className="tablo" data-t="odeme-takvimi"><STablo className="kartli"><thead><tr><th>Vade</th><th>Tür</th><th>Açıklama</th><th>Tutar</th><th></th></tr></thead>
        <tbody>{gorunen.map((s, n) => <tr key={`${s.kaynak}-${s.kimlik ?? n}`}><td data-ad="Vade">{tr(s.vade)}</td><td data-ad="Tür">{digerAd(s.kaynak, s.tur_diger)}</td><td data-ad="Açıklama">{s.aciklama}</td>
          <td data-ad="Tutar">{s.tutar_eur !== null ? eur(s.tutar_eur) : s.tutar_tl !== null ? `${s.tutar_tl.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL` : '—'}</td>
          <td>{['Vergi', 'SGK', 'Maaş', 'Masraf', 'Diğer'].includes(s.kaynak) && s.kimlik && <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/odeme-takvimi/kalem/${s.kimlik}/odendi`, {}), 'Ödeme kaydedildi.')}>Ödendi</button>}</td></tr>)}</tbody></STablo></div>{tumu}
      <label htmlFor="ot-t">Ödeme Türü</label><select id="ot-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Vergi', 'SGK', 'Maaş', 'Masraf', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="ot-td" secim={f.tur} deger={f.turDiger} degis={(v) => setF({ ...f, turDiger: v })} ad="Ödeme Türü" />
      <label htmlFor="ot-a">Ödeme Açıklaması</label><input required id="ot-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <div className="yan"><label htmlFor="ot-u">Tutar (TL)</label><input id="ot-u" inputMode="decimal" value={f.tutarTl} onChange={(e) => setF({ ...f, tutarTl: e.target.value })} />
      <label htmlFor="ot-v">Vade</label><input required id="ot-v" type="date" value={f.vade} onChange={(e) => setF({ ...f, vade: e.target.value })} /></div>
      <button className="btn2 birincil" disabled={!f.aciklama.trim() || !f.vade || digerEksik(f.tur, f.turDiger)} onClick={() => void yap(() => istek('/odeme-takvimi/kalem', { tur: f.tur, turDiger: f.turDiger, aciklama: f.aciklama, vade: f.vade, tutarTl: f.tutarTl ? sayiOku(f.tutarTl) : undefined }).then(() => setF({ tur: f.tur, turDiger: '', aciklama: '', tutarTl: '', vade: '' })), 'Ödeme takvime eklendi.')}>Takvime Ekle</button>
    </Blok>
  );
}
