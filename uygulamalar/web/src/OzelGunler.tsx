import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/**
 * YG-1633: Özel Günler; yalnız rıza veren personel, yaş ve yıl yok.
 * GMYB-T12 (CEO 21.12.2026): yaklaşan özel günler Bugün sayfasında Duyuru Panosunun altında tek satırdır (Bugun.tsx); doğum günü kaydı Profil sayfasındadır.
 * Bölüm yalnız doğum günü paylaşım rızası olan LGM personelinde görünür.
 */
export function DogumGunum() {
  const [v, setV] = useState<{ dogumGunuGirebilir: boolean; dogumGunu: string | null } | null>(null); const [g, setG] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/ozel-gunler').then((x) => { setV(x); setG(x.dogumGunu ?? ''); }).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v?.dogumGunuGirebilir) return null;
  return <><Bolum b="Doğum Günüm" /><div className="ozet">{m && <div className="not" role="status">{m}</div>}
    <div className="yan"><label htmlFor="og-ay">Ay</label><select id="og-ay" value={g.slice(0, 2)} onChange={(e) => setG(`${e.target.value}-${g.slice(3) || '01'}`)}><option value="">Seçiniz</option>{AY.map((a, i) => <option key={a} value={String(i + 1).padStart(2, '0')}>{a}</option>)}</select>
    <label htmlFor="og-gun">Gün</label><select id="og-gun" value={g.slice(3)} onChange={(e) => setG(`${g.slice(0, 2) || '01'}-${e.target.value}`)}><option value="">Seçiniz</option>{Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => <option key={d} value={d}>{Number(d)}</option>)}</select></div>
    <button className="btn2 kucuk birincil" onClick={() => void istek('/ozel-gunler/dogum-gunu', { gun: g }).then(() => { setM('Kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div></>;
}
