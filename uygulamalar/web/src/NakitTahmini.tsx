import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { AD } from './AlanDeger';

const t = (x: number | string) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type V = { haftaSayisi?: number; haftalar: { baslangic: string; giris: number; cikis: number; firma: number; tedarik: number; gider: number; net: number; kumulatif: number }[]; karlilik: { sigortaci_adi: string; dosya: number; satis: string; maliyet: string; katki: string; oran: string | null }[]; giderPlani: { kimlik: string; kalem: string; tutar_eur: string; tekrar: string; ayin_gunu: number | null; tarih: string | null }[] };
/** YG-762: haftalık nakit tahmini (müşteri tahsilatı, firma ve tedarikçi ödemeleri, genel giderler) ve sigortacı kârlılığı; süre NKT-K1 A ile parametreden. */
/** YG-940: nakit akışı ve kapasite için "ya olursa" analizi. */
function YaOlursa({ hafta }: { hafta: number }) {
  const [f, setF] = useState({ tahsilatGecikmeGun: '0', tahsilatOrani: '100', hacimDegisimi: '0', giderDegisimi: '0' }); const [r, setR] = useState<{ haftaSayisi?: number; nakit: { enDusukHafta: string; enDusukKumulatif: number; eksiHaftaSayisi: number; temelSonKumulatif: number; senaryoSonKumulatif: number }; kapasite: { asanPersonel: { ad: string; rol: string; senaryoDoluluk: number }[]; asanFirma: { firma: string; senaryoDoluluk: number }[] } } | null>(null); const [m, setM] = useState('');
  const A = (k: keyof typeof f, et: string) => <><label htmlFor={`yo-${k}`}>{et}</label><input id={`yo-${k}`} inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <><Bolum b="Nakit Akışı Senaryo Analizi" />{m && <div className="not" role="status">{m}</div>}
    <div className="yan">{A('tahsilatGecikmeGun', 'Tahsilat Gecikmesi (Gün)')}{A('tahsilatOrani', 'Tahsil Edilen Oran (%)')}{A('hacimDegisimi', 'İş Hacmi Değişimi (%)')}{A('giderDegisimi', 'Genel Gider Değişimi (%)')}</div>
    <button className="btn2 kucuk birincil" onClick={() => { setM(''); void istek<NonNullable<typeof r>>('/ya-olursa', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v)]))).then(setR).catch((e) => setM(e.message)); }}>Analiz Et</button>
    {r && <><div className="kpi-satiri">
      <div className="kpi kpi-brz"><div className="kpi-et">{r.haftaSayisi ?? hafta}. Hafta · Temel</div><div className="kpi-deger">{t(r.nakit.temelSonKumulatif)} EUR</div><div className="kpi-alt">Bugünkü varsayımlarla kümülatif nakit.</div></div>
      <div className={`kpi ${r.nakit.senaryoSonKumulatif < 0 ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">{r.haftaSayisi ?? hafta}. Hafta · Senaryo</div><div className="kpi-deger">{t(r.nakit.senaryoSonKumulatif)} EUR</div><div className="kpi-alt">Girilen varsayımlarla kümülatif nakit.</div></div>
      <div className={`kpi ${r.nakit.enDusukKumulatif < 0 ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">En Düşük Nakit</div><div className="kpi-deger">{t(r.nakit.enDusukKumulatif)} EUR</div><div className="kpi-alt">{r.nakit.enDusukHafta.split('-').reverse().join('.')} haftası · eksi hafta {r.nakit.eksiHaftaSayisi}</div></div></div>
      <AD et="Kapasitesi Aşılan Personel">{r.kapasite.asanPersonel.length ? r.kapasite.asanPersonel.map((p) => `${p.ad} (${p.rol}) %${p.senaryoDoluluk}`).join(', ') : 'Yok'}</AD>
      <AD et="Kapasitesi Aşılan Firma">{r.kapasite.asanFirma.length ? r.kapasite.asanFirma.map((x) => `${x.firma} %${x.senaryoDoluluk}`).join(', ') : 'Yok'}</AD></>}</>;
}

/** NKT-K1 (CEO 24.12.2026): hafta sütunu Pazartesi–Pazar aralığıyla yazılır (ör. 21–27.12.2026). */
const haftaAralik = (b: string) => { const s = new Date(`${b}T12:00:00`); const e = new Date(s.getTime() + 6 * 86_400_000); const g = (d: Date) => String(d.getDate()).padStart(2, '0'); const a = (d: Date) => String(d.getMonth() + 1).padStart(2, '0'); return s.getMonth() === e.getMonth() ? `${g(s)}–${g(e)}.${a(e)}.${e.getFullYear()}` : s.getFullYear() === e.getFullYear() ? `${g(s)}.${a(s)}–${g(e)}.${a(e)}.${e.getFullYear()}` : `${g(s)}.${a(s)}.${s.getFullYear()}–${g(e)}.${a(e)}.${e.getFullYear()}`; };
export function NakitTahmini() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ kalem: '', tutar: '', tekrar: 'Aylık', ayinGunu: '1', tarih: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>('/nakit-tahmini').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const hafta = v.haftaSayisi ?? v.haftalar.length; // NKT-K1 A: görünen süre parametreden; Talimat anahtarı değişmez
  return <details><summary>{hafta} Haftalık Nakit Tahmini ve Sigortacı Kârlılığı</summary><Talimat b="13 Haftalık Nakit Tahmini ve Sigortacı Kârlılığı" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 14.12.2026: haftalık nakit tablosu; tutarlar sağa hizalı, eksi değer kırmızı */}
    
    <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th className="sut-dar">Hafta</th><th className="tutar">Giriş</th><th className="tutar">Firma</th><th className="tutar">Tedarikçi</th><th className="tutar">Genel Gider</th><th className="tutar">Net</th><th className="tutar">Kümülatif</th></tr></thead>
      <tbody>{v.haftalar.map((h) => <tr key={h.baslangic}><td data-ad="Hafta" className="sut-dar"><b>{haftaAralik(h.baslangic)}</b></td>
        <td data-ad="Giriş" className="tutar">{t(h.giris)}</td><td data-ad="Firma" className="tutar">{t(h.firma)}</td><td data-ad="Tedarikçi" className="tutar">{t(h.tedarik)}</td><td data-ad="Genel Gider" className="tutar">{t(h.gider)}</td>
        <td data-ad="Net" className={`tutar${h.net < 0 ? ' eksi' : ''}`}>{t(h.net)}</td><td data-ad="Kümülatif" className="tutar"><em className={`rozet ${h.kumulatif < 0 ? 'kirmizi' : 'yesil'}`}>{t(h.kumulatif)}</em></td></tr>)}</tbody></STablo></div>
    <Bolum b="Genel Gider Planı" />
    {v.giderPlani.length > 0 && <div className="tablo"><STablo className="kartli gg-plan"><thead><tr><th>Kalem</th><th className="tutar">Tutar (EUR)</th><th>Zaman</th><th className="sut-dar" /></tr></thead>
      <tbody>{v.giderPlani.map((g) => <tr key={g.kimlik}><td data-ad="Kalem"><b>{g.kalem}</b></td><td data-ad="Tutar (EUR)" className="tutar">{t(g.tutar_eur)}</td><td data-ad="Zaman">{g.tekrar === 'Aylık' ? `Her ayın ${g.ayin_gunu}. günü` : g.tarih?.split('-').reverse().join('.')}</td>
        <td className="sut-dar"><button className="btn2 kucuk hayir cerceve" onClick={() => void istek(`/nakit-gider-plani/${g.kimlik}/kapat`, {}).then(yk).catch((e) => setM(e.message))}>Kaldır</button></td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="ng-k">Kalem</label><input id="ng-k" value={f.kalem} onChange={(e) => setF({ ...f, kalem: e.target.value })} /><label htmlFor="ng-t">Tutar (EUR)</label><input id="ng-t" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} />
    <label htmlFor="ng-r">Tekrar</label><select id="ng-r" value={f.tekrar} onChange={(e) => setF({ ...f, tekrar: e.target.value })}><option>Aylık</option><option>Tek Sefer</option></select>
    {f.tekrar === 'Aylık' ? <><label htmlFor="ng-g">Ayın Günü</label><input id="ng-g" inputMode="numeric" value={f.ayinGunu} onChange={(e) => setF({ ...f, ayinGunu: e.target.value })} /></> : <><label htmlFor="ng-d">Tarih</label><input id="ng-d" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></>}</div>
    <div className="dugmeler orta"><button className="btn2 kucuk birincil" onClick={() => void istek('/nakit-gider-plani', { kalem: f.kalem, tutar: sayiOku(f.tutar), tekrar: f.tekrar, ayinGunu: Number(f.ayinGunu), tarih: f.tarih || undefined }).then(() => { setM('Gider eklendi.'); setF({ ...f, kalem: '', tutar: '' }); return yk(); }).catch((e) => setM(e.message))}>Gider Ekle</button></div>
    <YaOlursa hafta={hafta} />
    <Bolum b="Sigortacı Bazında Kârlılık (Son 12 Ay)" />
    {v.karlilik.length === 0 ? <Bos m="Kayıt bulunmamaktadır." adim="Son 12 ayda tahsil edilen sigortalı dosya oluştuğunda kârlılık burada hesaplanır." /> : <div className="tablo"><STablo className="kartli sg-karlilik"><thead><tr><th>Sigortacı</th><th className="sut-dar sayi">Dosya</th><th className="tutar">Satış (EUR)</th><th className="tutar">Maliyet (EUR)</th><th className="tutar">Katkı (EUR)</th><th className="sut-dar sayi">Katkı Oranı</th></tr></thead>
      <tbody>{v.karlilik.map((x) => <tr key={x.sigortaci_adi}><td data-ad="Sigortacı"><b>{x.sigortaci_adi}</b></td><td data-ad="Dosya" className="sut-dar sayi">{x.dosya}</td><td data-ad="Satış (EUR)" className="tutar">{t(x.satis)}</td><td data-ad="Maliyet (EUR)" className="tutar">{t(x.maliyet)}</td>
        <td data-ad="Katkı (EUR)" className={`tutar${Number(x.katki) < 0 ? ' eksi' : ''}`}>{t(x.katki)}</td><td data-ad="Katkı Oranı" className="sut-dar sayi">{x.oran ? <em className={`rozet ${Number(x.oran) < 0 ? 'kirmizi' : 'yesil'}`}>%{String(x.oran).replace('.', ',')}</em> : '—'}</td></tr>)}</tbody></STablo></div>}</details>;
}
