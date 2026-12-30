import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { OnayaGonder } from './Dugme';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

/** YG-1387: hukuki gerekçe ve ilgili belge bölümü yalnız "Neden?" bağlantısında; onaylı metin yoksa bağlantı görünmez. */
export function NedenBaglantisi({ tur }: { tur: string }) {
  const [m, setM] = useState<{ metin: string | null; belgeBolumu?: string | null } | null>(null); const [acik, setAcik] = useState(false);
  useEffect(() => { void istek<{ metin: string | null; belgeBolumu?: string | null }>(`/neden?tur=${encodeURIComponent(tur)}`).then(setM).catch(() => setM(null)); }, [tur]);
  if (!m?.metin) return null;
  return <div><button type="button" className="baglanti" aria-expanded={acik} onClick={() => setAcik(!acik)}>Neden?</button>
    {acik && <div className="not" style={{ whiteSpace: 'pre-wrap' }}>{m.metin}{m.belgeBolumu ? <div><b>İlgili Belge Bölümü:</b> {m.belgeBolumu}</div> : null}</div>}</div>;
}

type V = { turler: string[]; metinler: { kart_turu: string; surum: number; metin: string; belge_bolumu: string | null; durum: string }[] };
/** YG-1387, HG-1: Neden? metinlerini Hukuk ve Uyum hazırlar, CEO onaylar.
 *  NM-1 (CEO 25.12.2026): başlık "Onay Gerekçe Metinleri"; özet sayaçlar, renkli durum, satırdan açılan form. */
export function NedenMetinleri() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ tur: '', metin: '', belgeBolumu: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>('/neden-metinleri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const son = (t: string) => v.metinler.find((x) => x.kart_turu === t);
  const durum = (t: string) => { const d = son(t)?.durum; return !d || d === 'Yerine Geçti' ? 'Metin Yok' : d; };
  const RENK: Record<string, string> = { 'Yürürlükte': 'yesil', 'Onayda': 'sari', 'Taslak': 'mavi', 'Metin Yok': 'kirmizi' };
  const SIRA: Record<string, number> = { 'Metin Yok': 0, 'Taslak': 1, 'Onayda': 2, 'Yürürlükte': 3 };
  const turler = [...v.turler].sort((a, b) => (SIRA[durum(a)] ?? 9) - (SIRA[durum(b)] ?? 9) || a.localeCompare(b, 'tr'));
  const say = (d: string) => v.turler.filter((t) => durum(t) === d).length;
  const ac = (t: string) => { if (f.tur === t) { setF({ tur: '', metin: '', belgeBolumu: '' }); return; } const x = son(t); setF({ tur: t, metin: x?.metin ?? '', belgeBolumu: x?.belge_bolumu ?? '' }); };
  const kilitli = (t: string) => durum(t) === 'Onayda';
  return <><Bolum b="Onay Gerekçe Metinleri" />{m && <div className="not" role="status">{m}</div>}
    <div className="nm-sayac"><span className="kirmizi"><b>{say('Metin Yok')}</b>Metin Yok</span><span className="sari"><b>{say('Onayda')}</b>CEO Onayında</span><span className="yesil"><b>{say('Yürürlükte')}</b>Yürürlükte</span></div>
    <div className="tablo nm-tablo"><STablo className="kartli" kutu={false}><thead><tr><th>Onay İşi</th><th className="sut-dar">Durum</th><th className="sut-dar">Sürüm</th><th className="sut-dar">İşlem</th></tr></thead>
      <tbody>{turler.map((t) => { const d = durum(t); const x = son(t); return <tr key={t} className={f.tur === t ? 'secili-satir' : ''}><td data-ad="Onay İşi"><b>{t}</b>{x?.belge_bolumu && <Aciklama>{`Dayanak: ${ay(x.belge_bolumu)}`}</Aciklama>}</td>
        <td data-ad="Durum" className="sut-dar orta"><em className={`rozet ${RENK[d] ?? 'gri'}`}>{d === 'Onayda' ? 'CEO Onayında' : d}</em></td>
        <td data-ad="Sürüm" className="sut-dar orta">{x ? x.surum : '—'}</td>
        <td data-ad="İşlem" className="sut-dar orta">{kilitli(t) ? <span className="not">Onay Bekleniyor</span> : <button type="button" className={`btn2 kucuk ${f.tur === t ? 'hayir' : d === 'Metin Yok' ? 'birincil' : 'git'}`} onClick={() => ac(t)}>{f.tur === t ? 'Formu Kapat' : d === 'Metin Yok' ? 'Metni Yaz' : 'Güncelle'}</button>}</td></tr>; })}</tbody></STablo></div>
    {f.tur && <div className="hm-form">
      <div className="hm-form-bas">{f.tur} <em className="rozet lac">{son(f.tur) ? `Sürüm ${son(f.tur)!.surum} → Yeni Sürüm` : 'İlk Sürüm'}</em></div>
      <Aciklama>Bu metin, çalışan bu onay işini yaparken ekrandaki Neden? bağlantısına bastığında görünür. Onaylayan kişiye bu onayın neden istendiğini, hangi kural veya mevzuattan kaynaklandığını ve onay verilmezse ne olacağını iki üç cümleyle, sade bir dille anlatınız.</Aciklama>
      <label htmlFor="nm-m">Gerekçe Metni</label><textarea id="nm-m" rows={5} value={f.metin} placeholder="Örnek yapı: Bu onay … nedeniyle gereklidir. Dayanağı … kuralıdır. Onay verilmeden … yapılamaz." onChange={(e) => setF({ ...f, metin: e.target.value })} />
      <label htmlFor="nm-b">Dayanak Belge ve Bölüm</label><input id="nm-b" value={f.belgeBolumu} placeholder="Belge adı ve bölüm numarası" onChange={(e) => setF({ ...f, belgeBolumu: e.target.value })} />
      <div className="dugmeler orta"><button type="button" className="btn2" onClick={() => setF({ tur: '', metin: '', belgeBolumu: '' })}>Vazgeç</button>
        <OnayaGonder rol="CEO" className="btn2 birincil" disabled={!f.metin.trim()} onClick={() => void istek('/neden-metni', f).then(() => { setM(`${f.tur} gerekçe metni CEO onayına gönderildi.`); setF({ tur: '', metin: '', belgeBolumu: '' }); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div>
      {!f.metin.trim() && <div className="not orta">Gerekçe metnini yazınca Onaya Gönder düğmesi açılır.</div>}
    </div>}</>;
}
