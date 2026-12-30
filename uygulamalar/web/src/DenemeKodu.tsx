import { useEffect, useState } from 'react';
import { istek } from './api';

/** ONK-1, ONK-2 (CEO 25.12.2026): onay kodunun nereden alınacağı alanın altında yazılır; deneme ortamında kod tek dokunuşla gösterilir ve alana yazılır. */
export function OnayKoduYardim({ yaz }: { yaz: (kod: string) => void }) {
  const [deneme, setDeneme] = useState(false); const [k, setK] = useState<{ kod: string; saniye: number } | null>(null); const [hata, setHata] = useState('');
  useEffect(() => { void istek('/deneme/giris').then((r) => setDeneme(Boolean((r as { acik?: boolean }).acik))).catch(() => setDeneme(false)); }, []);
  useEffect(() => { if (!k) return undefined; const z = setTimeout(() => setK(null), Math.max(1, k.saniye) * 1000); return () => clearTimeout(z); }, [k]);
  const goster = () => { setHata(''); void istek<{ kod: string; saniye: number }>('/deneme/onay-kodu').then((r) => { setK(r); yaz(r.kod); }).catch((e) => setHata((e as Error).message)); };
  return <div className="not onay-kodu-yardim">Onay kodu, hesabınızı açarken telefonunuza kurduğunuz doğrulama uygulamasındaki (Google Authenticator, Microsoft Authenticator gibi) 6 haneli koddur. Uygulamayı açıp YATONET 360 satırındaki kodu yazınız; kod 30 saniyede bir yenilenir.
    {deneme && <div className="deneme-kod">Deneme ortamı: deneme hesaplarında telefon olmadığından kodu buradan alabilirsiniz. <button type="button" className="btn2 kucuk git cerceve" onClick={goster}>Deneme Kodunu Göster</button>{k && <> <b className="rozet lac">{k.kod}</b> <span>{k.saniye} saniye geçerli, alana yazıldı.</span></>}{hata && <span className="hata-metin"> {hata}</span>}</div>}
  </div>;
}
