import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama } from './Aciklama';
import { istek } from './api';
import { STablo, durumRenk } from './SiraliTablo';
import { Bolum, Talimat } from './BolumAciklama';

type Atama = { kimlik: string; rol_adi: string; rol_sahibi_birim: string; atama_turu: string; ad_soyad: string; benim: boolean; baslangic: string; bagli: string | null };
type Devir = { kimlik: string; rol_adi: string; eski: string; yeni: string | null; neden: string; durum: string; kalem: number };
type V = { yonetici: boolean; uygular: boolean; atamalar: Atama[]; devirler: Devir[] };

/**
 * ROL-1, ROL-2 (CEO 10.12.2026): ikiz görev ve geçici vekille yürüyen roller. Kişi kendi rollerini, CEO, GMY ve Direktörler tamamını görür.
 * Rolün asıl sahibi atanınca ikiz görev kendiliğinden kapanır; açık işler "Rol Devri" göreviyle aktarılır.
 */
/** CEO 14.12.2026: Profil'de kişinin kendi ikiz görevleri; tüm atamalar ve plan uygulama İnsan Kaynakları ve İdari İşler sayfasında (tum). Tablo, tür rozette. */
export function IkizGorevler({ tum = false }: { tum?: boolean }) {
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  const yk = () => istek<V>('/ikiz-gorev').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const atamalar = tum ? v.atamalar : v.atamalar.filter((a) => a.benim);
  if (tum ? !v.yonetici && !v.uygular : !atamalar.length) return null;
  const uygula = () => void istek<{ atanan: string[]; atlanan: string[]; eksikKisi: string[]; kapanan?: string[]; duzeltilen?: string[] }>('/ikiz-gorev/uygula', {}).then((r) => {
    setM(`${r.atanan.length} rol atandı, ${r.atlanan.length} rol atlandı.${r.kapanan?.length ? ` Planda olmadığı için kapanan ${r.kapanan.length} atama Rol Devri ile aktarıldı.` : ''}${r.duzeltilen?.length ? ` Atama türü düzeltilen: ${r.duzeltilen.length}.` : ''}${r.eksikKisi.length ? ` Sahibi bulunamayan asıl rol: ${r.eksikKisi.join(', ')}` : ''}`); void yk();
  }).catch((e: Error) => setM(e.message));
  const tur = (t: string) => <em className={`rozet ${t === 'Geçici Vekil' ? 'sari' : t === 'İkiz Görev' ? 'mavi' : 'lac'}`}>{t}</em>;
  return <details open={!tum}><summary>{tum ? 'İkiz Görev ve Geçici Vekil Atamaları' : 'İkiz Görevlerim'}{atamalar.length ? ` · ${atamalar.length}` : ''}</summary><Talimat b={tum ? 'İkiz Görev ve Geçici Vekil Atamaları' : 'İkiz Görevlerim'} />
    {m && <div className="not" role="status">{m}</div>}
    <Aciklama>Geçici Vekil ve İkiz Görev rolleri, rolün asıl sahibi atanınca kendiliğinden kapanır; açık işler Rol Devri göreviyle aktarılır.</Aciklama>
    {atamalar.length > 0 && <div className="tablo"><STablo className={`kartli ikiz-tablo${tum ? " ikiz-tum" : ""}`}><thead><tr>{tum && <th className="sut-dar">Kişi</th>}<th>Rol</th><th className="sut-dar">Atama Türü</th><th>Bağlı Roller</th><th className="sut-dar">Başlangıç</th></tr></thead>
      <tbody>{atamalar.map((a) => <tr key={a.kimlik}>{tum && <td data-ad="Kişi" className="sut-dar"><b>{a.ad_soyad}</b></td>}<td data-ad="Rol">{a.rol_adi}</td><td data-ad="Atama Türü" className="sut-dar">{tur(a.atama_turu)}</td><td data-ad="Bağlı Roller">{a.bagli ?? '—'}</td><td data-ad="Başlangıç" className="sut-dar">{a.baslangic ? a.baslangic.split('-').reverse().join('.') : '—'}</td></tr>)}</tbody></STablo></div>}
    {tum && v.devirler.length > 0 && <><Bolum b="Rol Devirleri" />
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Rol</th><th>Eski</th><th>Yeni</th><th className="sut-dar">Durum</th><th className="sut-dar tutar">Açık Kalem</th></tr></thead>
        <tbody>{v.devirler.map((d) => <tr key={d.kimlik}><td data-ad="Rol">{d.rol_adi}</td><td data-ad="Eski">{d.eski}</td><td data-ad="Yeni">{d.yeni ?? '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(d.durum)}`}>{d.durum}</em>{onaydaMi(d.durum) && <OnayBekleyen kimlik={d.kimlik} />}</td><td data-ad="Açık Kalem" className="sut-dar tutar">{d.kalem}</td></tr>)}</tbody></STablo></div></>}
    {tum && v.uygular && <button className="btn2 kucuk evet" onClick={uygula}>İkiz Görev Planını Uygula</button>}
  </details>;
}
