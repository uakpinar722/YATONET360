import { useEffect, useState } from 'react';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';

type V = {
  direktor: boolean; hukuk: boolean; belgeler: string[]; sirketler: { tsb_kodu: string; tam_unvan: string }[];
  basvurular: { kimlik: string; tam_unvan: string; belgeler: string[]; durum: string; gonderim_zamani: string | null; not_metni: string | null; deneme: string | null }[];
  denetimler: { kimlik: string; tam_unvan: string; konu: string; son_tarih: string; durum: string; hukuk_gorusu: string | null; yanit_ozeti: string | null }[];
  itibar: { kimlik: string; konu: string; dosya_no: string | null; durum: string }[];
};
const gun = (x: string) => x.split('-').reverse().join('.');

/** YG-1702 (A54): Sigorta ve Panel; panel başvuruları ve deneme dosyaları, sigorta şirketi denetim talepleri, kurumsal itibar riski. Çözüm Ortağı kimliği hiçbir iletişimde yer almaz. */
export function SigortaPanel() {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/sigorta-panel').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setG({}); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const al = (k: string, et: string, tur = 'text') => <><label htmlFor={`sp-${k}`}>{et}</label><input id={`sp-${k}`} type={tur} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></>;
  const sirket = (k: string) => <><label htmlFor={`sp-${k}`}>Sigorta Şirketi</label><select id={`sp-${k}`} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })}><option value="">Seçiniz</option>{v.sirketler.map((s) => <option key={s.tsb_kodu} value={s.tsb_kodu}>{s.tam_unvan}</option>)}</select></>;
  return <details><summary>Sigorta ve Panel</summary><Talimat b="Sigorta ve Panel" /><SonucSatiri m={m} />
    <Bolum b="Kurumsal İtibar Riski" />
    {v.itibar.length === 0 && <Bos m="Açık itibar riski kaydı bulunmamaktadır." adim="Kurumun itibarını etkileyebilecek bir durum olduğunda aşağıdan bildiriniz; Strateji ve Paydaş İlişkileri Direktörüne acil kart düşer." />}
    {v.itibar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Konu</th><th className="sut-dar">Dosya</th><th className="sut-dar">Durum</th><th className="sut-dar" /></tr></thead>
    <tbody>{v.itibar.map((x) => <tr key={x.kimlik}><td data-ad="Konu"><b>{x.konu}</b></td><td data-ad="Dosya" className="sut-dar">{x.dosya_no || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Açık' ? 'kirmizi' : durumRenk(x.durum)}`}>{x.durum}</em></td><td className="sut-dar">{v.direktor && x.durum === 'Açık' && <button className="btn2 kucuk birincil" onClick={() => is(istek(`/kurumsal-itibar-riski/${x.kimlik}/ceoya-ilet`, { not: g[`in${x.kimlik}`] }), "CEO'ya iletildi.")}>CEO&apos;ya Gönder</button>}</td></tr>)}</tbody></STablo></div>}
    <div className="yan">{al('ik', 'Yeni İtibar Riski · Konu')}{al('id', 'Dosya No (varsa)')}</div><button className="btn2 kucuk ertele" disabled={!g.ik?.trim()} onClick={() => is(istek('/kurumsal-itibar-riski', { konu: g.ik, dosyaNo: g.id }), 'Kayıt açıldı; Strateji ve Paydaş İlişkileri Direktörüne acil kart düştü.')}>Bildir</button>
    <Bolum b="Sigorta Şirketi Denetim Talepleri" />
    {v.denetimler.length === 0 && <Bos m="Sigorta şirketi denetim talebi bulunmamaktadır." adim={v.direktor ? 'Sigorta şirketinden denetim talebi geldiğinde aşağıdaki formla kaydediniz.' : 'Sigorta şirketinden denetim talebi geldiğinde burada izlenir.'} />}
    {v.denetimler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigorta Şirketi</th><th>Konu</th><th className="sut-dar">Son</th><th className="sut-dar">Durum</th><th>Hukuk ve Uyum</th><th>Yanıt</th><th>İşlem</th></tr></thead>
    <tbody>{v.denetimler.map((x) => <tr key={x.kimlik}><td data-ad="Sigorta Şirketi"><b>{x.tam_unvan}</b></td><td data-ad="Konu">{x.konu}</td><td data-ad="Son" className="sut-dar">{gun(x.son_tarih)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Yanıtlandı' ? 'yesil' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Hukuk ve Uyum">{x.hukuk_gorusu || '—'}</td><td data-ad="Yanıt">{x.yanit_ozeti || '—'}</td><td data-ad="İşlem">
      {x.durum !== 'Yanıtlandı' && <div className="tam">{al(`dm${x.kimlik}`, v.hukuk && !v.direktor ? 'Görüşünüz' : 'Yanıt Özeti / Görüş')}
        {v.direktor && x.durum === 'Açık' && <button className="btn2 kucuk birincil" onClick={() => is(istek(`/sigorta-denetim-talebi/${x.kimlik}`, { islem: 'Hukuk ve Uyum Görüşü İste' }), 'Hukuk ve Uyum görüşü istendi.')}>Hukuk ve Uyum Görüşü İste</button>}
        {v.hukuk && x.durum === 'Hukuk Görüşünde' && <button className="btn2 kucuk birincil" disabled={!g[`dm${x.kimlik}`]?.trim()} onClick={() => is(istek(`/sigorta-denetim-talebi/${x.kimlik}`, { islem: 'Görüşü Gönder', metin: g[`dm${x.kimlik}`] }), 'Görüş gönderildi.')}>Görüşü Gönder (Strateji ve Paydaş İlişkileri Direktörü)</button>}
        {v.direktor && <button className="btn2 kucuk birincil" disabled={!g[`dm${x.kimlik}`]?.trim()} onClick={() => is(istek(`/sigorta-denetim-talebi/${x.kimlik}`, { islem: 'Yanıtı Gönder', metin: g[`dm${x.kimlik}`] }), 'Yanıt kaydedildi.')}>Yanıtı Gönder</button>}</div>}</td></tr>)}</tbody></STablo></div>}
    {v.direktor && <><div className="yan">{sirket('ds')}{al('dk', 'Denetim Konusu')}{al('dt', 'Yanıt Son Tarihi', 'date')}</div><button className="btn2 kucuk birincil" disabled={!g.ds || !g.dk?.trim() || !g.dt} onClick={() => is(istek('/sigorta-denetim-talebi', { tsbKodu: g.ds, konu: g.dk, sonTarih: g.dt }), 'Denetim talebi kaydedildi.')}>Denetim Talebini Kaydet</button></>}
    {v.direktor && <><Bolum b="Panel Başvuruları" />
      {v.basvurular.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigorta Şirketi</th><th className="sut-dar">Durum</th><th className="sut-dar">Deneme</th><th>Not</th><th>İşlem</th></tr></thead>
      <tbody>{v.basvurular.map((x) => <tr key={x.kimlik}><td data-ad="Sigorta Şirketi"><b>{x.tam_unvan}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Deneme" className="sut-dar">{x.deneme || '—'}</td><td data-ad="Not">{x.not_metni || '—'}</td><td data-ad="İşlem">
        {x.durum === 'Hazırlanıyor' && <div className="tam">{v.belgeler.map((b) => <label key={b}><input type="checkbox" checked={x.belgeler.includes(b)} onChange={(e) => is(istek(`/sigorta-panel/basvuru/${x.kimlik}`, { islem: 'Belgeler', belgeler: e.target.checked ? [...x.belgeler, b] : x.belgeler.filter((y) => y !== b) }), 'Başvuru dosyası güncellendi.')} /> {b}</label>)}
          <button className="btn2 kucuk birincil" onClick={() => is(istek(`/sigorta-panel/basvuru/${x.kimlik}`, { islem: 'Başvuruyu Gönder' }), 'Başvuru gönderildi olarak kaydedildi; sigorta şirketine yalnız e-postayla iletilir.')}>Başvuruyu Gönder</button></div>}
        {['Gönderildi', 'Deneme Dosyasında'].includes(x.durum) && <div className="tam">{al(`dd${x.kimlik}`, 'Deneme Dosyası No')}<button className="btn2 kucuk evet" onClick={() => is(istek(`/sigorta-panel/basvuru/${x.kimlik}`, { islem: 'Deneme Dosyasını Kabul Et', dosyaNo: g[`dd${x.kimlik}`] }), 'Deneme dosyası kabul edildi.')}>Deneme Dosyasını Kabul Et</button>
          <button className="btn2 kucuk evet" onClick={() => is(istek(`/sigorta-panel/basvuru/${x.kimlik}`, { islem: 'Sonuç', sonuc: 'Panele Alındı' }), 'Kaydedildi.')}>Panele Alındı</button><button className="btn2 kucuk hayir" onClick={() => is(istek(`/sigorta-panel/basvuru/${x.kimlik}`, { islem: 'Sonuç', sonuc: 'Kabul Edilmedi' }), 'Kaydedildi.')}>Kabul Edilmedi</button></div>}</td></tr>)}</tbody></STablo></div>}
      {sirket('ps')}<button className="btn2 kucuk birincil" disabled={!g.ps} onClick={() => is(istek('/sigorta-panel/basvuru', { tsbKodu: g.ps }), 'Panel başvurusu açıldı.')}>Panel Başvurusu Aç</button></>}
  </details>;
}
