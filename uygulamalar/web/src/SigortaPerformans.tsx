import { OnayaGonder } from './Dugme';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { Bos } from './Bos';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarihSaat } from './bicim';

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** CEO 30.12.2026: dönem "2026-11" yerine "Kasım 2026". */
const donemAd = (d: string) => { const [y, a] = d.split('-'); const i = Number(a) - 1; return AYLAR[i] ? `${AYLAR[i]} ${y}` : d; };
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type R = { kimlik: string; sigortaci_adi: string; donem: string; durum: string; veri_son: string; hazir_son: string; mudur_notu: string | null; veri: { dosyaSayisi: number; kapananDosya: number; ortalamaDosyaSuresiGun: number | null; sureUyumuYuzde: number | null; sikayet: number } | null };
/** YG-767: sigortacı aylık performans raporu (RP-TIC-001 ile birlikte). */
export function SigortaPerformans() {
  const [v, setV] = useState<{ raporlar: R[]; my: boolean; mudur: boolean } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/sigorta-performans').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const z = (s: string) => tarihSaat(s); // CEO 30.12.2026: programın tarih biçimi (gg.aa.yyyy · ss:dd)
  return <details><summary>Sigortacı Aylık Performans Raporları</summary><Talimat b="Sigortacı Aylık Performans Raporları" /><SonucSatiri m={m} />
    {v.raporlar.length ? <div className="tablo"><STablo className="kartli sp-tablo"><thead><tr><th>Sigortacı</th><th className="sut-dar">Dönem</th><th className="sut-dar">Durum</th><th className="sut-dar">Veri Son</th><th className="sut-dar">Rapor Son</th><th className="tutar">Dosya</th><th className="tutar">Kapanan</th><th className="tutar">Ortalama Süre (Gün)</th><th className="tutar">Süre Uyumu</th><th className="tutar">Şikâyet</th><th>Müdür Notu</th><th>İşlem</th></tr></thead>
      <tbody>{v.raporlar.map((r) => <tr key={r.kimlik}><td data-ad="Sigortacı"><b>{r.sigortaci_adi}</b></td><td data-ad="Dönem" className="sut-dar">{donemAd(r.donem)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${r.durum === 'Veri Bekleniyor' ? 'sari' : durumRenk(r.durum)}`}>{r.durum}</em></td><td data-ad="Veri Son" className="sut-dar">{z(r.veri_son)}</td><td data-ad="Rapor Son" className="sut-dar">{z(r.hazir_son)}</td><td data-ad="Dosya" className="tutar">{r.veri ? r.veri.dosyaSayisi : '—'}</td><td data-ad="Kapanan" className="tutar">{r.veri ? r.veri.kapananDosya : '—'}</td><td data-ad="Ortalama Süre (Gün)" className="tutar">{r.veri ? r.veri.ortalamaDosyaSuresiGun ?? '—' : '—'}</td><td data-ad="Süre Uyumu" className="tutar">{r.veri && r.veri.sureUyumuYuzde !== null ? `%${r.veri.sureUyumuYuzde}` : '—'}</td><td data-ad="Şikâyet" className="tutar">{r.veri ? r.veri.sikayet : '—'}</td><td data-ad="Müdür Notu">{r.mudur_notu || '—'}</td><td data-ad="İşlem">
      <div className="tam">{v.my && r.durum === 'Veri Bekleniyor' && <button className="btn2 kucuk birincil" onClick={() => is(istek(`/sigorta-performans/${r.kimlik}/veri`, {}), 'Veri kaydedildi; Müdüre iletildi.')}>Veriyi Kaydet</button>}
        {v.mudur && r.durum === 'Hazırlanıyor' && <><label htmlFor={`sp-${r.kimlik}`}>Değerlendirme Notu</label><input id={`sp-${r.kimlik}`} value={g[r.kimlik] ?? ''} onChange={(e) => setG({ ...g, [r.kimlik]: e.target.value })} /><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" onClick={() => is(istek(`/sigorta-performans/${r.kimlik}/onaya`, { not: g[r.kimlik] }), 'Direktör onayına gönderildi.')}>Onaya Gönder</OnayaGonder></>}</div></td></tr>)}</tbody></STablo></div> : <Bos m="Rapor bulunmamaktadır." adim="Aylık performans raporu, sigortacı verisi kaydedilince burada oluşur." />}</details>;
}
