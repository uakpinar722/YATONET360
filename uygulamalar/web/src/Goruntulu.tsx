import { useEffect, useState } from 'react';
import { istek } from './api';
import { guvenliAdres } from './bicim';
import { Talimat } from './BolumAciklama';

/** YG-1483, YG-1585: dosyadan görüntülü görüşme başlatma; bağlantı seçilen dosya ekibi ve firma kullanıcılarına sistem içi bildirimle gider. */
export function GoruntuluGorusme({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ tanimli: boolean; kisiler: { kimlik: string; ad_soyad: string; rol: string }[] } | null>(null);
  const [sec, setSec] = useState<string[]>([]); const [bag, setBag] = useState(''); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/dosya/${dosya}/goruntulu-katilimcilar`).then(setV).catch(() => setV(null)); }, [dosya]);
  if (!v || !v.tanimli) return null;
  const baslat = () => void istek<{ baglanti: string }>(`/dosya/${dosya}/goruntulu-gorusme`, { kullanicilar: sec }).then((r) => { setBag(r.baglanti); setM('Bağlantı katılımcılara gönderildi.'); }).catch((e) => setM(e.message));
  return <details><summary>Görüntülü Görüşme</summary><Talimat b="Görüntülü Görüşme" />{m && <div className="not" role="status">{m}</div>}
    {v.kisiler.length === 0 ? <div className="not">Katılımcı bulunmamaktadır.<div className="ilk-adim">İlk adım: Dosya ekibini atayınız.</div></div> : v.kisiler.map((k) => <label key={k.kimlik} className="kutu"><input type="checkbox" checked={sec.includes(k.kimlik)} onChange={(e) => setSec(e.target.checked ? [...sec, k.kimlik] : sec.filter((x) => x !== k.kimlik))} /><span>{k.ad_soyad} · {k.rol}</span></label>)}
    <button type="button" className="btn2 kucuk evet" disabled={!sec.length} onClick={baslat}>Görüşmeyi Başlat</button>
    {bag && <div className="not"><a href={guvenliAdres(bag)} target="_blank" rel="noreferrer">Görüşmeye katıl</a></div>}
  </details>;
}
