import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { Talimat, SoruIpucu } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type P = { alanlar: { ad: string; deger: string }[]; tablolar: { ad: string; sutunlar: string[]; satirlar: string[][] }[] };
/** YG-733: [●] alanları satır satır "Alan: Değer"; tablolar "Tablo Adı" satırı, ardından "Sütun1 | Sütun2" ve veri satırları; tablolar boş satırla ayrılır. */
const pYaz = (p: P) => [p.alanlar.map((x) => `${x.ad}: ${x.deger}`).join('\n'), p.tablolar.map((x) => [x.ad, x.sutunlar.join(' | '), ...x.satirlar.map((r) => r.join(' | '))].join('\n')).join('\n\n')];
const pOku = (alan: string, tablo: string): P => ({
  alanlar: alan.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf(':'); return { ad: i < 0 ? x : x.slice(0, i).trim(), deger: i < 0 ? '' : x.slice(i + 1).trim() }; }),
  tablolar: tablo.split(/\n\s*\n/).map((b) => b.split('\n').map((x) => x.trim()).filter(Boolean)).filter((l) => l.length).map((l) => ({ ad: l[0]!, sutunlar: (l[1] ?? '').split('|').map((x) => x.trim()), satirlar: l.slice(2).map((r) => r.split('|').map((x) => x.trim())) })),
});
function Parametreler({ s, bitti }: { s: { kimlik: string; parametreler?: P; durum: string }; bitti: (m: string) => void }) {
  const [ac, setAc] = useState(false); const p = { alanlar: s.parametreler?.alanlar ?? [], tablolar: s.parametreler?.tablolar ?? [] }; /* parametre kaydı eksik alanla gelirse sayfa çökmez */ const [a0, t0] = pYaz(p); const [a, setA] = useState(a0!); const [tb, setTb] = useState(t0!);
  return <div className="tam"><button className="btn2 kucuk birincil cerceve" onClick={() => setAc(!ac)}>Sözleşme Parametreleri ({p.alanlar.length} alan, {p.tablolar.length} tablo)</button>
    {ac && <><label htmlFor={`sp-a-${s.kimlik}`}>[●] Alanları (Her Satır "Alan: Değer")</label><textarea id={`sp-a-${s.kimlik}`} value={a} onChange={(e) => setA(e.target.value)} />
      <label htmlFor={`sp-t-${s.kimlik}`}>Tablolar</label><SoruIpucu metin='Örnek: Hizmet Seviyesi. İlk satır tablo adı, ikinci satır sütunlar ("A | B"), sonra veri satırları; tablolar boş satırla ayrılır.' /><textarea id={`sp-t-${s.kimlik}`} value={tb} onChange={(e) => setTb(e.target.value)} />
      {s.durum !== 'Sona Erdi' && <button className="btn2 kucuk birincil" onClick={() => void istek(`/sozlesme-takip/${s.kimlik}/parametre`, pOku(a, tb)).then(() => bitti('Parametreler kaydedildi.')).catch((e) => bitti((e as Error).message))}>Parametreleri Kaydet</button>}</>}</div>;
}

type S = { parametreler?: P; duzenler?: boolean; kimlik: string; sozlesme_no: string | null; sozlesme_turu: string; taraf: string | null; sozlesme_sahibi_rolu: string | null; yururluk: string; bitis: string | null; otomatik_yenileme: boolean; fesih_bildirim_son: string | null; durum: string; imzali: boolean; imza_turu: string | null; kurumsal_kanal: string | null; yenileme_karari: string | null; kendiliginden_yenilendi: boolean; ek_sayisi: number };
const t = (x: string | null) => (x ? x.slice(0, 10).split('-').reverse().join('.') : '---');
const BOS = { tur: '', tarafAdi: '', sahipRol: '', yururluk: '', bitis: '', otomatikYenileme: false, yenilemeAy: '12', fesihGun: '', kanal: '', yetkililer: '' };
/** YG-614: sözleşme takip; Sözleşme Sahibi türden önerilir, imzalı nüsha olmadan yürürlüğe girmez. */
export function SozlesmeTakip() {
  const [v, setV] = useState<{ tum: boolean; kayitAcar?: boolean; kayitlar: S[] } | null>(null); const [turler, setTurler] = useState<{ tur: string; sahip: string | null }[]>([]);
  const [f, setF] = useState(BOS); const [m, setM] = useState(''); const [g, setG] = useState<Record<string, string>>({});
  const yk = () => void istek<NonNullable<typeof v>>('/sozlesme-takip').then(setV).catch(() => setV(null));
  useEffect(() => { yk(); void istek<typeof turler>('/sozlesme-turleri').then(setTurler).catch(() => setTurler([])); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); setG({}); yk(); }).catch((e) => setM(e.message));
  const oneri = turler.find((x) => x.tur === f.tur)?.sahip;
  // YG-1055: Sözleşme Süre Uyarısı; bitişi veya fesih bildirimi son günü 90 gün içinde olan yürürlükteki sözleşmeler (15 gün kırmızı, 45 gün sarı).
  const kalan = (d: string | null) => (d ? Math.ceil((Date.parse(`${d.slice(0, 10)}T12:00:00Z`) - Date.now()) / 86_400_000) : null);
  const uyari = v.kayitlar.filter((x) => x.durum === 'Yürürlükte').flatMap((x) => [['Bitiş', x.bitis], ['Fesih Bildirimi Son Günü', x.fesih_bildirim_son]].map(([ad, d]) => ({ x, ad: ad!, d, g: kalan(d ?? null) })))
    .filter((u) => u.g !== null && u.g <= 90).sort((a, c) => a.g! - c.g!);
  return <details open={uyari.length > 0}><summary><span className="oz-bas">Sözleşme Takibi</span><span className="oz-ek">{v.kayitlar.filter((x) => x.durum === 'Yürürlükte').length} yürürlükte{uyari.length ? ` · ${uyari.length} süre uyarısı` : ''}</span></summary><Talimat b="Sözleşme Takibi" />{m && <div className="not" role="status">{m}</div>}
    {uyari.length > 0 && <div className="ozet"><b>Sözleşme Süre Uyarısı</b>{uyari.map((u) => <div key={`${u.x.kimlik}-${u.ad}`}><em className={`rozet ${u.g! < 0 || u.g! <= 15 ? 'kirmizi' : u.g! <= 45 ? 'sari' : 'gri'}`}>{u.g! < 0 ? `${-u.g!} Gün Geçti` : `${u.g} Gün`}</em> {u.x.sozlesme_turu} · {u.x.taraf ?? '---'} · {u.ad}: {t(u.d ?? null)} · Sahip: {u.x.sozlesme_sahibi_rolu ?? '---'}</div>)}</div>}
    {v.kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sözleşme No</th><th>Tür</th><th>Taraf</th><th>Sahip</th><th className="sut-dar">Durum</th><th className="sut-dar">Yürürlük</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Otomatik Yenileme</th><th className="sut-dar">Fesih Bildirimi Son Gün</th><th className="sut-dar">İmza</th><th className="tutar">Ek</th><th>Karar</th><th>İşlem</th></tr></thead>
    <tbody>{v.kayitlar.map((x) => <tr key={x.kimlik}><td data-ad="Sözleşme No" className="sut-dar">{x.sozlesme_no || '—'}</td><td data-ad="Tür"><b>{x.sozlesme_turu}</b></td><td data-ad="Taraf">{x.taraf ?? '—'}</td><td data-ad="Sahip">{x.sozlesme_sahibi_rolu ?? '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Yürürlükte' ? 'yesil' : x.durum === 'Sona Erdi' ? 'gri' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Yürürlük" className="sut-dar">{t(x.yururluk)}</td><td data-ad="Bitiş" className="sut-dar">{t(x.bitis)}</td><td data-ad="Otomatik Yenileme" className="sut-dar">{x.otomatik_yenileme ? <em className="rozet lac">Otomatik Yenileme</em> : '—'}</td><td data-ad="Fesih Bildirimi Son Gün" className="sut-dar">{t(x.fesih_bildirim_son)}</td><td data-ad="İmza" className="sut-dar">{x.imzali ? <em className="rozet yesil">İmzalı ({x.imza_turu ?? '—'})</em> : <em className="rozet sari">İmzalı Nüsha Yok</em>}</td><td data-ad="Ek" className="tutar">{x.ek_sayisi}</td><td data-ad="Karar">{x.yenileme_karari || '—'}{x.kendiliginden_yenilendi ? <> <em className="rozet kirmizi">Karar Olmadan Yenilendi</em></> : null}</td><td data-ad="İşlem">
      {x.duzenler !== false && <Parametreler s={x} bitti={(s) => { setM(s); yk(); }} />}{/* YG-733; GMY yalnız görür */}
      {x.duzenler !== false && x.durum === 'Taslak' && <div className="tam">{/* BLG-1: imzalı nüsha yüklenince sözleşme yürürlüğe girer */}
        <BelgeSec ad="İmzalı Nüsha" bagTuru="Sözleşme" bagKimligi={x.kimlik} tur="Sözleşme" belgeTarihi={x.yururluk} deger={g[`n${x.kimlik}`] ?? ''} sec={(b) => setG({ ...g, [`n${x.kimlik}`]: b })} kabul=".pdf,.doc,.docx,.xlsx,.jpg,.jpeg,.png" />
        <label htmlFor={`st-i-${x.kimlik}`}>İmza Türü</label><select id={`st-i-${x.kimlik}`} value={g[`i${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`i${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{['Güvenli Elektronik İmza', 'Islak İmza'].map((k) => <option key={k}>{k}</option>)}</select>
        <button className="btn evet kucuk" disabled={!g[`n${x.kimlik}`] || !g[`i${x.kimlik}`]} onClick={() => is(istek(`/sozlesme-takip/${x.kimlik}/yururluk`, { belge: g[`n${x.kimlik}`], imzaTuru: g[`i${x.kimlik}`] }), 'Sözleşme yürürlüğe alındı.')}>Yürürlüğe Al</button></div>}
      {x.duzenler !== false && x.durum !== 'Sona Erdi' && <div className="tam"><BelgeSec ad="Sözleşme Eki" bagTuru="Sözleşme" bagKimligi={x.kimlik} tur="Sözleşme" belgeTarihi={x.yururluk} deger={g[`e${x.kimlik}`] ?? ''} sec={(b) => setG({ ...g, [`e${x.kimlik}`]: b })} kabul=".pdf,.doc,.docx,.xlsx,.jpg,.jpeg,.png" />
        <button className="btn2 kucuk birincil" disabled={!g[`e${x.kimlik}`]} onClick={() => is(istek(`/sozlesme-takip/${x.kimlik}/ek`, { belge: g[`e${x.kimlik}`] }), 'Ek kaydedildi.')}>Eki Kaydet</button></div>}
      {x.duzenler !== false && x.durum === 'Yürürlükte' && <div className="tam"><label htmlFor={`st-k-${x.kimlik}`}>Karar</label><select id={`st-k-${x.kimlik}`} value={g[`k${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{['Yenileme', 'Fesih', 'Yeniden Görüşme'].map((k) => <option key={k}>{k}</option>)}</select>
        <label htmlFor={`st-g-${x.kimlik}`}>Gerekçe</label><input id={`st-g-${x.kimlik}`} value={g[`g${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`g${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => is(istek(`/sozlesme-takip/${x.kimlik}/karar`, { karar: g[`k${x.kimlik}`], gerekce: g[`g${x.kimlik}`] }), 'Karar kaydedildi.')}>Kararı Kaydet</button></div>}</td></tr>)}</tbody></STablo></div>}
    {v.kayitAcar !== false && <div className="izgara"><b>Yeni Sözleşme Kaydı</b>
      <label htmlFor="st-tur">Sözleşme Türü</label><select id="st-tur" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value, sahipRol: '' })}><option value="">Seçiniz</option>{turler.map((x) => <option key={x.tur}>{x.tur}</option>)}</select>
      {oneri && <Aciklama>{`Önerilen Sözleşme Sahibi: ${ay(oneri)}`}</Aciklama>}
      <div className="yan"><label htmlFor="st-taraf">Karşı Taraf</label><input id="st-taraf" value={f.tarafAdi} onChange={(e) => setF({ ...f, tarafAdi: e.target.value })} />
      <label htmlFor="st-y">Yürürlük Tarihi</label><input id="st-y" type="date" value={f.yururluk} onChange={(e) => setF({ ...f, yururluk: e.target.value })} />
      <label htmlFor="st-b">Bitiş Tarihi</label><input id="st-b" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div>
      <label className="kutu"><input type="checkbox" checked={f.otomatikYenileme} onChange={(e) => setF({ ...f, otomatikYenileme: e.target.checked })} /><span>Otomatik yenileme hükmü var</span></label>
      <label htmlFor="st-f">Fesih Bildirim Süresi (Gün)</label><input id="st-f" type="number" value={f.fesihGun} onChange={(e) => setF({ ...f, fesihGun: e.target.value })} />
      <label htmlFor="st-kanal">Kurumsal Kanal (KEP, E-posta, Adres)</label><input id="st-kanal" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })} />
      <label htmlFor="st-yet">Karşı Tarafın Yetkili Kişileri</label><textarea id="st-yet" value={f.yetkililer} onChange={(e) => setF({ ...f, yetkililer: e.target.value })} />
      <button className="btn kucuk" onClick={() => is(istek('/sozlesme-takip', { ...f, fesihGun: Number(f.fesihGun) || undefined, yenilemeAy: Number(f.yenilemeAy) }).then(() => setF(BOS)), 'Sözleşme taslak olarak kaydedildi; imzalı nüsha yüklenince yürürlüğe girer.')}>Kaydet</button></div>}</details>;
}
