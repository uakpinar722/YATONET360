import { useEffect, useState } from 'react';
import { tarih } from './bicim';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type K = { kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string | null; tur: string; deger: string; kaynak: string; amac: string; dogrulama_zamani: string | null; gecerli: boolean; bildirim_hedefi: boolean };
/** YG-518: iletişim bilgisi geçmişi; eski bilgi kanıt olarak kalır, bildirim hedefi ayrıca seçilir. */
export function IletisimBilgisi({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ kaynaklar: string[]; amaclar: string[]; kayitlar: K[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${dosya}/iletisim-bilgisi`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v || !v.kayitlar.length) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>İletişim Bilgisi Geçmişi</summary><Talimat b="İletişim Bilgisi Geçmişi" />{m && <div className="not" role="status">{m}</div>}
    {v.kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Ad Soyad</th><th className="sut-dar">Tür</th><th>Değer</th><th>Kaynak</th><th>Amaç</th><th className="sut-dar">Doğrulama</th><th className="sut-dar">Hedef</th><th>İşlem</th></tr></thead>
    <tbody>{v.kayitlar.map((x) => <tr key={x.kimlik}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{x.taraf_rolu}</em></td><td data-ad="Ad Soyad">{x.kisi_adi_soyadi || '—'}</td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Değer"><b>{x.deger}</b></td><td data-ad="Kaynak">{x.kaynak}</td><td data-ad="Amaç">{x.amac}</td><td data-ad="Doğrulama" className="sut-dar">{x.dogrulama_zamani ? <em className="rozet yesil">Doğrulandı {tarih(x.dogrulama_zamani)}</em> : <em className="rozet sari">Doğrulanmadı</em>}</td><td data-ad="Hedef" className="sut-dar">{x.bildirim_hedefi ? <em className="rozet yesil">Bildirim Hedefi</em> : <em className="rozet gri">Eski (Kanıt)</em>}</td><td data-ad="İşlem">
      <div className="tam"><label htmlFor={`ib-k-${x.kimlik}`}>Kaynak</label><select required id={`ib-k-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.kaynaklar.map((k) => <option key={k}>{k}</option>)}</select><button className="btn2 kucuk evet" disabled={!g[x.kimlik]} onClick={() => is(istek(`/iletisim-bilgisi/${x.kimlik}/dogrula`, { kaynak: g[x.kimlik] }), 'Doğrulama kaydedildi.')}>Doğrula</button>
        {!x.bildirim_hedefi && <button className="btn2 kucuk birincil" onClick={() => is(istek(`/iletisim-bilgisi/${x.kimlik}/hedef`, {}), 'Bildirim hedefi değiştirildi.')}>Bildirim Hedefi Yap</button>}</div></td></tr>)}</tbody></STablo></div>}</details>;
}
