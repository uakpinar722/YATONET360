import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

type Kayit = { tur: string; kod: string; nesne: string; etiket: string; zaman: string };

/**
 * YG-1364: iç kayıtlar (Hasar İhbar ve İlk Kayıt, Ön Değerlendirme Raporu, Değişiklik Kaydı) ayrı belge olarak açılmaz; dosya ekranında listelenir.
 * A4 çıktı yalnız istenince (arşiv, denetim veya talep) üretilir ve dosyaya eklenmez; arşiv devrinde resmî sürüm olarak bağlanır.
 */
export function IcKayitlar({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Kayit[] | null>(null);
  useEffect(() => { void istek<Kayit[]>(`/dosya/${dosya}/ic-kayitlar`).then(setL).catch(() => setL(null)); }, [dosya]);
  if (!l || l.length === 0) return null;
  return <><Bolum b="İç Kayıtlar" /><div className="ozet">
    <div className="not">İç kayıttır, dışarıya gönderilmez. A4 çıktı yalnız istenince üretilir.</div>
    {l.map((k) => <div key={`${k.kod}-${k.nesne}`}>{k.tur} ({k.kod}) · {k.etiket}{k.zaman ? ` · ${new Date(k.zaman).toLocaleDateString('tr-TR')}` : ''} · <a className="lnk" href={`/api/dosya/${dosya}/ic-kayit/${k.kod}/${k.nesne}`} target="_blank" rel="noreferrer">A4 Çıktı</a></div>)}
  </div></>;
}
