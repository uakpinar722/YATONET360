import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bos } from './Bos';
import { Bolum, Talimat, SoruIpucu } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { Cubuklar, IlerlemeCubugu, KpiKutu } from './Grafik';

type P = { kimlik: string; ad: string; rol: string; yuk: number; esik: number; kullanilabilir: number; doluluk: number | null; kritikDosya: number; ortalamaZorluk: number | null; izinGunu: number; nobetVardiyasi: number; planliKesif: string[] };
type F = { firma: string; kapasite: number | null; aktifIs: number; doluluk: number | null; kritikIs: number; branslar: string[]; kullanilabilirEkipman: number; suresiGecenEkipman: number; isgSuresiGecenPersonel: number; teyitEski: boolean };

/** Doluluk çubuğu: %100 ve üstü kırmızı (eşik aşıldı); firmada %80–99 sarı (operasyon haritası kapasite eşiğiyle aynı). */
function Doluluk({ d, sari = false }: { d: number | null; sari?: boolean }) {
  if (d === null) return <em className="rozet gri">Kapasite Tanımsız</em>;
  const ton = d >= 100 ? 'kirmizi' : sari && d >= 80 ? 'sari' : 'yesil';
  return <span className={'kp-doluluk ' + ton}><span className="kp-iz"><span style={{ width: `${Math.min(100, d)}%` }} /></span><b>%{d}</b></span>;
}

/** YG-749: kapasite analizi. CEO 15.12.2026: personel ve çözüm ortakları tabloda, doluluk çubukla, uyarılar rozetle. */
export function Kapasite() {
  const [v, setV] = useState<{ ufukGun: number; personel: P[]; firmalar: F[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/kapasite').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const dolu = v.personel.filter((p) => (p.doluluk ?? 0) >= 100).length; const firmaDolu = v.firmalar.filter((f) => (f.doluluk ?? 0) >= 100).length; const tanimsiz = v.firmalar.filter((f) => f.kapasite === null).length;
  return <details><summary><span className="oz-bas">Kapasite Analizi</span><span className="oz-ek">Önümüzdeki {v.ufukGun} gün</span></summary><Talimat b="Kapasite Analizi" />
    {/* CEO 15.12.2026: önce tek cümlelik özet ve doluluk bantları grafiği; ayrıntı tablolar aşağıda */}
    {(() => { const ort = (l: (number | null)[]) => { const x = l.filter((d): d is number => d !== null); return x.length ? Math.round(x.reduce((t, d) => t + d, 0) / x.length) : null; };
      const bant = (l: (number | null)[]) => [
        { et: 'Boşta (%50 Altı)', deger: l.filter((d) => d !== null && d < 50).length, renk: '#9DB4D6' },
        { et: 'Uygun (%50–79)', deger: l.filter((d) => d !== null && d >= 50 && d < 80).length, renk: '#2E7D4F' },
        { et: 'Yoğun (%80–99)', deger: l.filter((d) => d !== null && d >= 80 && d < 100).length, renk: '#C9861A' },
        { et: 'Aşırı Yüklü (%100+)', deger: l.filter((d) => d !== null && d >= 100).length, renk: '#C0392B' },
        { et: 'Kapasite Tanımsız', deger: l.filter((d) => d === null).length, renk: '#B8B2A7' },
      ];
      const pOrt = ort(v.personel.map((x) => x.doluluk)); const fOrt = ort(v.firmalar.map((x) => x.doluluk));
      const enYuklu = [...v.personel].filter((x) => x.doluluk !== null).sort((x, y) => (y.doluluk ?? 0) - (x.doluluk ?? 0)).slice(0, 3);
      return <>{/* CEO 30.12.2026: özet cümlesi yerine üç kutu: ortalamalar çubuklu, en yüklü personel sıralı */}<div className="kpi-satiri kp-ozet-kutular">
        <KpiKutu et={`Personel Ortalama Doluluk · ${v.ufukGun} Gün`} deger={pOrt === null ? '—' : `%${pOrt}`} oran={pOrt} hedef={80} ton={pOrt === null ? 'lac' : pOrt >= 100 ? 'kirmizi' : pOrt >= 80 ? 'sari' : 'yesil'} alt="Çizgi: %80 yoğunluk sınırı" />
        <KpiKutu et={`Çözüm Ortağı Ortalama Doluluk · ${v.ufukGun} Gün`} deger={fOrt === null ? '—' : `%${fOrt}`} oran={fOrt} hedef={80} ton={fOrt === null ? 'lac' : fOrt >= 100 ? 'kirmizi' : fOrt >= 80 ? 'sari' : 'yesil'} alt={fOrt === null ? 'Firma kapasitesi girilmemiş' : 'Çizgi: %80 yoğunluk sınırı'} />
        <div className="kpi kpi-brz"><div className="kpi-et">En Yüklü Personel</div>{enYuklu.length ? <ol className="kp-enyuklu">{enYuklu.map((x) => <li key={x.kimlik + x.rol}><span>{x.ad}<small>{x.rol}</small></span><b>%{x.doluluk}</b></li>)}</ol> : <div className="kpi-alt">Doluluğu hesaplanan personel yok</div>}</div></div>
        <div className="grafik-kart"><div className="gk-sol"><div className="alt-baslik">Personel Doluluk Dağılımı</div><div className="kp-grafik"><IlerlemeCubugu et="Ortalama Doluluk" oran={pOrt} aciklama="Personelin ortalama iş yükü doluluğu." /><Cubuklar veri={bant(v.personel.map((x) => x.doluluk))} /></div></div>
          <div className="gk-sol"><div className="alt-baslik">Çözüm Ortağı Doluluk Dağılımı</div><div className="kp-grafik"><IlerlemeCubugu et="Ortalama Doluluk" oran={fOrt} aciklama="Çözüm ortaklarının ortalama iş yükü doluluğu." /><Cubuklar veri={bant(v.firmalar.map((x) => x.doluluk))} /></div></div></div></>; })()}
    <div className="kpi-satiri">
      <div className={`kpi ${dolu ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">Eşiği Aşan Personel</div><div className="kpi-deger">{dolu} / {v.personel.length}</div><div className="kpi-alt">Doluluk %100 ve üstü</div></div>
      <div className={`kpi ${firmaDolu ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">Dolu Çözüm Ortağı</div><div className="kpi-deger">{firmaDolu} / {v.firmalar.length}</div><div className="kpi-alt">Aktif iş kapasiteye ulaştı</div></div>
      <div className={`kpi ${tanimsiz ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Kapasitesi Tanımsız</div><div className="kpi-deger">{tanimsiz}</div><div className="kpi-alt">Firma kapasitesi girilmemiş</div></div>
    </div>
    <Bolum b="Personel" />
    {v.personel.length === 0 ? <Bos m="Kapasite hesaplanacak personel bulunmamaktadır." adim="Dosya rollerine personel atandığında burada iş yükü görünür." />
      : <div className="tablo"><STablo className="kartli kp-personel"><thead><tr><th>Personel</th><th className="sut-dar">Rol</th><th className="tutar">Yük</th><th className="tutar">Kullanılabilir</th><th className="tutar">Eşik</th><th className="kp-sut">Doluluk</th><th className="tutar">Kritik / Yüksek</th><th>Durum</th></tr></thead>
        <tbody>{v.personel.map((p) => <tr key={`${p.kimlik}${p.rol}`}><td data-ad="Personel"><b>{p.ad}</b></td><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{p.rol}</em></td><td data-ad="Yük" className="tutar">{Number(p.yuk).toLocaleString('tr-TR')}</td><td data-ad="Kullanılabilir" className="tutar">{p.kullanilabilir}</td><td data-ad="Eşik" className="tutar">{p.esik}</td><td data-ad="Doluluk" className="kp-sut"><Doluluk d={p.doluluk} /></td><td data-ad="Kritik / Yüksek" className="tutar">{p.kritikDosya}</td>
          <td data-ad="Durum"><span className="ye-rozetler">{p.ortalamaZorluk !== null && <em className="rozet gri">Ortalama Zorluk {Number(p.ortalamaZorluk).toLocaleString('tr-TR')}</em>}{p.izinGunu > 0 && <em className="rozet sari">İzin {p.izinGunu} Gün</em>}{p.nobetVardiyasi > 0 && <em className="rozet lac">Nöbet {p.nobetVardiyasi}</em>}{p.planliKesif.length > 0 && <><em className="rozet gri">Planlı Keşif {p.planliKesif.length}</em><SoruIpucu metin={p.planliKesif.join(', ')} /></>}{p.ortalamaZorluk === null && !p.izinGunu && !p.nobetVardiyasi && !p.planliKesif.length && '—'}</span></td></tr>)}</tbody></STablo></div>}
    <Bolum b="Çözüm Ortakları" />
    {v.firmalar.length === 0 ? <Bos m="Kapasite hesaplanacak Çözüm Ortağı bulunmamaktadır." adim="Çözüm Ortağına iş emri verildiğinde burada aktif iş ve kapasite görünür." />
      : <div className="tablo"><STablo className="kartli kp-firma"><thead><tr><th>Çözüm Ortağı</th><th className="tutar">Aktif İş / Kapasite</th><th className="kp-sut">Doluluk</th><th className="tutar">Kritik</th><th className="tutar">Ekipman</th><th>Uyarılar</th></tr></thead>
        <tbody>{v.firmalar.map((f) => <tr key={f.firma}><td data-ad="Çözüm Ortağı"><b>{f.firma}</b>{f.branslar.length > 0 && <div className="not">{f.branslar.join(', ')}</div>}</td><td data-ad="Aktif İş / Kapasite" className="tutar">{f.aktifIs} / {f.kapasite ?? '—'}</td><td data-ad="Doluluk" className="kp-sut"><Doluluk d={f.doluluk} sari /></td><td data-ad="Kritik" className="tutar">{f.kritikIs}</td><td data-ad="Ekipman" className="tutar">{f.kullanilabilirEkipman}</td>
          <td data-ad="Uyarılar"><span className="ye-rozetler">{f.suresiGecenEkipman > 0 && <em className="rozet kirmizi">Bakım/Kalibrasyonu Geçen Ekipman {f.suresiGecenEkipman}</em>}{f.isgSuresiGecenPersonel > 0 && <em className="rozet kirmizi">İSG Eğitimi Geçen {f.isgSuresiGecenPersonel}</em>}{f.teyitEski && <em className="rozet sari">Kapasite Teyidi Eski</em>}{!f.suresiGecenEkipman && !f.isgSuresiGecenPersonel && !f.teyitEski && <em className="rozet yesil">Uyarı Yok</em>}</span></td></tr>)}</tbody></STablo></div>}
  </details>;
}
