import { virgulle } from './ceviri';
import { useEffect, useState } from 'react';
import { noBolme } from './DosyaNo';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Bos } from './Bos';
import { tarihSaat } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { AD } from './AlanDeger';
import { STablo, durumRenk } from './SiraliTablo';
import { ParcaliSatir } from './ParcaliSatir';

type S = { kaynakAlan: string; hedefAlan: string; donusum: string; eslestirme: string; varsayilan: string; guncellenme: string };
type B = { kimlik: string; ad: string; gonderen_sistem: string; alan_sistem: string; yon: string | null; veri_akisi: string | null; kayit_sahibi: string; teknik_sahip: string | null; bilgi_sinifi: string; hizmet_hesabi: string | null; uc_nokta: string | null; surum: string | null; siklik: string; hizmet_beklentisi: string; destek_yolu: string | null; paylasim_amaci: string; durum: string; veri_sozlesmesi: S[]; son_dogrulama: string | null; son_veri: string | null };
type A = { kimlik: string; ad: string; donem: string; kaynak: string; gercek_sayi: number; sonuc: string; kabul_sayisi: number; red_sayisi: number; red_raporu: { sira: number; neden: string }[]; karantina_nedeni: string | null; zaman: string };
const z = (s: string | null) => (s ? tarihSaat(s) : 'Veri gelmedi');
/** YG-1297, 1298, 1300, 1315, 1317: entegrasyon envanteri, veri sözleşmesi ve toplu aktarım. */
export function EntegrasyonEnvanteri() {
  const [v, setV] = useState<{ duzenler: boolean; yukler: boolean; baglantilar: B[]; aktarimlar: A[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/entegrasyon-envanteri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); setG({}); return yk(); }).catch((e) => setM(e.message));
  const al = (k: string, et: string) => <span key={k}><label htmlFor={`ee-${k}`}>{et}</label><input id={`ee-${k}`} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></span>;
  return <details><summary><span className="oz-bas">Entegrasyon Envanteri</span><span className="oz-ek">{v.baglantilar.length} bağlantı</span></summary><Talimat b="Entegrasyon Envanteri" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 14.12.2026: bağlantı kartı etiket–değer satırları, durum ve sınıf rozeti, eksik bilgiye göre sıradaki adım */}
    {v.baglantilar.map((x) => { const eksik = [['Teknik Sahip', x.teknik_sahip], ['Hizmet Hesabı', x.hizmet_hesabi], ['Uç Nokta', x.uc_nokta], ['Sürüm', x.surum], ['Destek Yolu', x.destek_yolu]].filter(([, d]) => !d).map(([a]) => a as string);
      const adim = eksik.length ? `Düzenle ile eksik bilgileri giriniz: ${virgulle(eksik)}.` : !x.son_dogrulama ? 'Sahip ve amacı doğrulayınız.' : x.durum === 'Taslak' ? 'Taslak; üretime açma onayına gönderilmesi bekleniyor.' : 'Bilgiler tam; dönemsel doğrulamayı sürdürünüz.';
      return <div className={`ozet kart-sol${x.durum === 'İncelemede' || x.durum === 'Askıda' ? ' hata' : ''}`} key={x.kimlik}>
      <div className="ust2"><b>{noBolme(x.ad)}</b><span><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />} <em className="rozet lac">{x.bilgi_sinifi}</em></span></div>
      <AD et="Yön">{x.gonderen_sistem} → {x.alan_sistem}{x.yon ? ` (${x.yon})` : ''}</AD>
      <AD et="Amaç">{x.paylasim_amaci}</AD>
      {x.veri_akisi && <AD et="Veri Akışı">{x.veri_akisi}</AD>}
      <AD et="Süreç Sahibi">{x.kayit_sahibi}</AD>
      <AD et="Teknik Sahip">{x.teknik_sahip ?? <em className="rozet sari">Girilmedi</em>}</AD>
      <AD et="Hizmet Hesabı">{x.hizmet_hesabi ?? <em className="rozet sari">Girilmedi</em>}</AD>
      <AD et="Uç Nokta">{x.uc_nokta ?? <em className="rozet sari">Girilmedi</em>}</AD>
      <AD et="Sürüm">{x.surum ?? <em className="rozet sari">Girilmedi</em>}</AD>
      <AD et="Sıklık">{x.siklik}</AD>
      <AD et="Hizmet Seviyesi">{x.hizmet_beklentisi}</AD>
      <AD et="Destek">{x.destek_yolu ?? <em className="rozet sari">Girilmedi</em>}</AD>
      <AD et="Son Veri">{x.son_veri ? z(x.son_veri) : <em className="rozet gri">Veri gelmedi</em>}</AD>
      <AD et="Son Doğrulama">{x.son_dogrulama ? x.son_dogrulama.split('-').reverse().join('.') : <em className="rozet sari">Yapılmadı</em>}</AD>
      {x.veri_sozlesmesi.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kaynak Alan</th><th>Hedef Alan</th><th>Dönüşüm</th><th>Eşleştirme</th><th>Varsayılan</th><th>Güncellenme</th></tr></thead>
        <tbody>{x.veri_sozlesmesi.map((sz, i) => <tr key={i}><td data-ad="Kaynak Alan">{sz.kaynakAlan}</td><td data-ad="Hedef Alan">{sz.hedefAlan}</td><td data-ad="Dönüşüm">{sz.donusum}</td><td data-ad="Eşleştirme">{sz.eslestirme}</td><td data-ad="Varsayılan">{sz.varsayilan}</td><td data-ad="Güncellenme">{sz.guncellenme}</td></tr>)}</tbody></STablo></div>}
      <ParcaliSatir parcalar={[`Sıradaki Adım: ${adim}`]} />
      {v.duzenler && <div className="dugmeler"><button className="btn2 kucuk birincil cerceve" onClick={() => setG({ ac: x.kimlik, teknikSahip: x.teknik_sahip ?? '', hizmetHesabi: x.hizmet_hesabi ?? '', ucNokta: x.uc_nokta ?? '', surum: x.surum ?? '', destekYolu: x.destek_yolu ?? '' })}>Düzenle</button>
        <span className="yan">{al(`dg${x.kimlik}`, 'Doğrulama Gerekçesi')}</span><button className="btn2 kucuk evet" onClick={() => is(istek(`/entegrasyon-envanteri/${x.kimlik}/dogrula`, { gerekce: g[`dg${x.kimlik}`] }), 'Sahip ve amaç doğrulandı.')}>Sahip ve Amacı Doğrula</button></div>}
      {g.ac === x.kimlik && <>{al('teknikSahip', 'Teknik Sahip')}{al('hizmetHesabi', 'Hizmet Hesabı')}{al('ucNokta', 'Uç Nokta')}{al('surum', 'Sürüm / Şema')}{al('destekYolu', 'Destek Yolu')}
          <div className="not">Veri sözleşmesi satırı (isteğe bağlı)</div>{al('ka', 'Kaynak Alan')}{al('ha', 'Hedef Alan')}{al('do', 'Dönüşüm')}{al('es', 'Eşleştirme')}{al('va', 'Varsayılan Değer')}{al('gu', 'Güncellenme Zamanı')}
          <button className="btn2 kucuk birincil" onClick={() => is(istek(`/entegrasyon-envanteri/${x.kimlik}`, { teknikSahip: g.teknikSahip, hizmetHesabi: g.hizmetHesabi, ucNokta: g.ucNokta, surum: g.surum, destekYolu: g.destekYolu, ...(g.ka ? { veriSozlesmesi: [...x.veri_sozlesmesi, { kaynakAlan: g.ka, hedefAlan: g.ha, donusum: g.do, eslestirme: g.es, varsayilan: g.va, guncellenme: g.gu }] } : {}) }), 'Envanter güncellendi.')}>Kaydet</button></>}
    </div>; })}
    <Bolum b="Toplu Dosya Aktarımları" />{v.aktarimlar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Ad</th><th className="sut-dar">Dönem</th><th>Kaynak</th><th className="tutar">Kayıt</th><th className="sut-dar">Sonuç</th><th>Karantina Nedeni</th><th className="tutar">Kabul</th><th className="tutar">Red</th><th>Reddedilen Satırlar</th></tr></thead>
      <tbody>{v.aktarimlar.map((x) => <tr key={x.kimlik}><td data-ad="Zaman" className="sut-dar">{z(x.zaman)}</td><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Kaynak">{x.kaynak}</td><td data-ad="Kayıt" className="tutar">{x.gercek_sayi}</td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${durumRenk(x.sonuc)}`}>{x.sonuc}</em></td><td data-ad="Karantina Nedeni">{x.karantina_nedeni || '—'}</td><td data-ad="Kabul" className="tutar">{x.sonuc !== 'Karantina' ? x.kabul_sayisi : '—'}</td><td data-ad="Red" className="tutar">{x.sonuc !== 'Karantina' ? x.red_sayisi : '—'}</td><td data-ad="Reddedilen Satırlar">{x.red_raporu.length ? x.red_raporu.map((r) => `${r.sira} (${r.neden})`).join(', ') : '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Toplu aktarım bulunmamaktadır." adim="Toplu dosya aktarımı tanımlandığında burada sahip ve amacıyla izlenir." />}</details>;
}
