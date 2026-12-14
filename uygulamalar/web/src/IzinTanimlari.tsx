import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

interface Izin { izin: string; hak_turu: string; nesne: string; aciklama: string }
interface RolIzni { rol_adi: string; izin: string; hak_turu: string; bolgeler: string[]; dosya_durumlari: string[]; gecerlilik_bitis: string | null }

/** YG-991: izinlerin hak türü (görme, oluşturma, düzenleme, teknik/mali kontrol, onay, paylaşma, kapatma) ve rollerdeki bölge, durum ve süre sınırları. */
export function IzinTanimlari() {
  const [v, setV] = useState<{ izinler: Izin[]; roller: RolIzni[] } | null>(null);
  useEffect(() => { void istek<{ izinler: Izin[]; roller: RolIzni[] }>('/yetki/izin-tanimlari').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const ad = (i: string) => v.izinler.find((x) => x.izin === i)?.aciklama ?? i;
  return <>
    <Bolum b="İzinler ve Hak Türleri" />
    <div className="not">Yetki yalnız role verilen izinden doğar; unvan veya kademe tek başına izin vermez. Görüntüleme ve değiştirme ayrı izindir.</div>
    {v.izinler.map((x) => <div key={x.izin} className="ozet"><b>{x.aciklama}</b> · {x.nesne} · {x.hak_turu}</div>)}
    <Bolum b="Rollerdeki İzin Sınırları" />
    {v.roller.length === 0 ? <Bos m="Role verilmiş izin bulunmamaktadır." adim="Role izin, yetki matrisi talebi onaylandığında eklenir." /> : v.roller.map((r) => <div key={`${r.rol_adi}-${r.izin}`} className="ozet">
      <b>{r.rol_adi}</b> · {ad(r.izin)} ({r.hak_turu})
      <div className="not">Bölge: {r.bolgeler.length ? r.bolgeler.join(', ') : 'Tümü'} · Dosya durumu: {r.dosya_durumlari.length ? r.dosya_durumlari.join(', ') : 'Tümü'} · Bitiş: {r.gecerlilik_bitis ? new Date(`${r.gecerlilik_bitis}T00:00:00`).toLocaleDateString('tr-TR') : 'Süresiz'}</div>
    </div>)}
  </>;
}
