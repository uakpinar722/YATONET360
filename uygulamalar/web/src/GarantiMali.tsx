import { OnayaGonder } from './Dugme';
import { DigerGirdi } from './DigerGirdi';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { eur, tarih, digerAd, digerEksik } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type M = { kimlik: string; kayit_no: string; kalem: string; kalem_diger?: string | null; tutar_eur: string; karsilayan: string; mahsup_referansi: string | null; durum: string; garanti_no: string | null };
type B = { kanal?: string | null; kanal_diger?: string | null; kimlik: string; basvuru_no: string; marka: string; model: string | null; seri_no: string | null; parca_no: string | null; ariza_tanimi: string; uretici: string; durum: string; karar_tarihi: string | null; karsilanan_eur: string | null; sonuc_notu: string | null };
const SONRAKI: Record<string, string[]> = { Hazırlanıyor: ['Gönderildi'], Gönderildi: ['Üretici İncelemesinde', 'Kabul', 'Kısmen Kabul', 'Ret'], 'Üretici İncelemesinde': ['Kabul', 'Kısmen Kabul', 'Ret'] };

/** YG-899: Garanti Maliyet Kaydı ve Üretici Garanti Başvurusu (dosya ekranı). */
export function GarantiMali({ id }: { id: string }) {
  const [v, setV] = useState<{ maliyetGirer?: boolean; maliyetler: M[]; basvurular: B[]; garantiKayitlari: { kimlik: string; kayit_no: string }[] } | null>(null);
  const [m, setM] = useState(''); const [gm, setGm] = useState({ garanti: '', kalem: 'Parça', kalemDiger: '', tutar: '', karsilayan: 'Çözüm Ortağı', mahsup: '', aciklama: '' });
  const [ub, setUb] = useState({ marka: '', model: '', seriNo: '', parcaNo: '', ariza: '', arizaTarihi: '', garantiBitis: '', uretici: '' });
  const [dg, setDg] = useState<Record<string, Record<string, string>>>({});
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${id}/garanti-maliyet`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  const al = (o: Record<string, string>, set: (x: Record<string, string>) => void, k: string, ad: string, tur = 'text') => <><label htmlFor={`gm-${k}`}>{ad}</label><input id={`gm-${k}`} type={tur} value={o[k]} onChange={(e) => set({ ...o, [k]: e.target.value })} /></>;
  return <details><summary>Garanti Maliyeti ve Üretici Başvurusu ({v.maliyetler.length + v.basvurular.length})</summary><Talimat b="Garanti Maliyeti ve Üretici Başvurusu" />{m && <div className="not" role="status">{m}</div>}
    <Bolum b="Garanti Maliyet Kaydı" />
    {v.maliyetler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th className="sut-dar">Kalem</th><th className="tutar">Tutar</th><th>Karşılayan</th><th className="sut-dar">Mahsup</th><th className="sut-dar">Garanti No</th><th className="sut-dar">Durum</th></tr></thead>
    <tbody>{v.maliyetler.map((x) => <tr key={x.kimlik}><td data-ad="Kayıt No"><b>{x.kayit_no}</b></td><td data-ad="Kalem" className="sut-dar">{digerAd(x.kalem, x.kalem_diger)}</td><td data-ad="Tutar" className="tutar">{eur(Number(x.tutar_eur))}</td><td data-ad="Karşılayan">{x.karsilayan}</td><td data-ad="Mahsup" className="sut-dar">{x.mahsup_referansi || '—'}</td><td data-ad="Garanti No" className="sut-dar">{x.garanti_no || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div>}
    {v.maliyetGirer && <div className="ozet">
      <div className="yan"><label htmlFor="gm-g">Garanti Kaydı</label><select id="gm-g" value={gm.garanti} onChange={(e) => setGm({ ...gm, garanti: e.target.value })}><option value="">Seçiniz</option>{v.garantiKayitlari.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.kayit_no}</option>)}</select>
      <label htmlFor="gm-k">Maliyet Kalemi</label><select id="gm-k" value={gm.kalem} onChange={(e) => setGm({ ...gm, kalem: e.target.value })}>{['İşçilik', 'Parça', 'Malzeme', 'Ulaşım', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="gm-kd" secim={gm.kalem} deger={gm.kalemDiger} degis={(v) => setGm({ ...gm, kalemDiger: v })} ad="Maliyet Kalemi" /></div>
      {al(gm, (x) => setGm(x as typeof gm), 'tutar', 'Garanti Maliyeti Tutarı (EUR)')}
      <label htmlFor="gm-c">Karşılayan</label><select id="gm-c" value={gm.karsilayan} onChange={(e) => setGm({ ...gm, karsilayan: e.target.value })}>{['Çözüm Ortağı', 'Tedarikçi', 'Üretici', 'LGM'].map((x) => <option key={x}>{x}</option>)}</select>
      {gm.karsilayan !== 'LGM' && al(gm, (x) => setGm(x as typeof gm), 'mahsup', 'Mahsup / Rücu Referansı')}
      {al(gm, (x) => setGm(x as typeof gm), 'aciklama', 'Garanti Maliyeti Açıklaması')}
      <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" disabled={!gm.tutar || (gm.karsilayan !== 'LGM' && !gm.mahsup.trim()) || digerEksik(gm.kalem, gm.kalemDiger)} onClick={() => is(istek(`/dosya/${id}/garanti-maliyet`, { ...gm, garanti: gm.garanti || undefined }), 'Garanti maliyeti Ticari İşler Direktörü onayına gönderildi.')}>Onaya Gönder</OnayaGonder>
    </div>}
    <Bolum b="Üretici Garanti Başvurusu" />
    {v.basvurular.map((x) => { const s = dg[x.kimlik] ?? {}; const set = (o: Record<string, string>) => setDg({ ...dg, [x.kimlik]: o }); return <div key={x.kimlik} className="ozet kart-sol"><b>{x.basvuru_no} · {x.marka}{x.model ? ` ${x.model}` : ''} · {x.durum}</b>
      <div>{x.ariza_tanimi} · {x.uretici}{x.seri_no ? ` · Seri ${x.seri_no}` : ''}{x.parca_no ? ` · Parça ${x.parca_no}` : ''}{x.karar_tarihi ? ` · Karar ${tarih(x.karar_tarihi)}` : ''}{x.karsilanan_eur !== null ? ` · Karşılanan ${eur(Number(x.karsilanan_eur))}` : ''}{x.sonuc_notu ? ` · ${x.sonuc_notu}` : ''}{x.kanal ? ` · Kanal: ${digerAd(x.kanal, x.kanal_diger)}` : ''}</div>
      {SONRAKI[x.durum] && <div className="tam">
        <label htmlFor={`ud-${x.kimlik}`}>Başvuru Durumu</label><select id={`ud-${x.kimlik}`} value={s.durum ?? ''} onChange={(e) => set({ ...s, durum: e.target.value })}><option value="">Seçiniz</option>{SONRAKI[x.durum]!.map((z) => <option key={z}>{z}</option>)}</select>
        {s.durum === 'Gönderildi' && <><label htmlFor={`ut-${x.kimlik}`}>Üreticiye Başvuru Tarihi</label><input id={`ut-${x.kimlik}`} type="date" value={s.basvuruTarihi ?? ''} onChange={(e) => set({ ...s, basvuruTarihi: e.target.value })} />
          <label htmlFor={`uk-${x.kimlik}`}>Başvuru Kanalı</label><select id={`uk-${x.kimlik}`} value={s.kanal ?? ''} onChange={(e) => set({ ...s, kanal: e.target.value })}><option value="">Seçiniz</option>{['E-posta', 'Üretici Portalı', 'Yetkili Servis', 'Posta', 'Diğer'].map((z) => <option key={z}>{z}</option>)}</select><DigerGirdi id={`ukd-${x.kimlik}`} secim={s.kanal} deger={s.kanalDiger ?? ''} degis={(v) => set({ ...s, kanalDiger: v })} ad="Başvuru Kanalı" /></>}
        {s.durum && s.durum !== 'Gönderildi' && <><label htmlFor={`ur-${x.kimlik}`}>Üretici Referans No</label><input id={`ur-${x.kimlik}`} value={s.referansNo ?? ''} onChange={(e) => set({ ...s, referansNo: e.target.value })} /></>}
        {['Kabul', 'Kısmen Kabul', 'Ret'].includes(s.durum ?? '') && <><label htmlFor={`uka-${x.kimlik}`}>Üretici Karar Tarihi</label><input id={`uka-${x.kimlik}`} type="date" value={s.kararTarihi ?? ''} onChange={(e) => set({ ...s, kararTarihi: e.target.value })} />
          {s.durum !== 'Ret' && <><label htmlFor={`uks-${x.kimlik}`}>Karşılanan Tutar (EUR)</label><input id={`uks-${x.kimlik}`} inputMode="decimal" value={s.karsilanan ?? ''} onChange={(e) => set({ ...s, karsilanan: e.target.value })} /></>}
          <label htmlFor={`un-${x.kimlik}`}>Üretici Sonuç Notu</label><input id={`un-${x.kimlik}`} value={s.sonucNotu ?? ''} onChange={(e) => set({ ...s, sonucNotu: e.target.value })} /></>}
        <button className="btn2 kucuk birincil" disabled={!s.durum || (s.durum === 'Gönderildi' && digerEksik(s.kanal, s.kanalDiger))} onClick={() => is(istek(`/uretici-garanti-basvurusu/${x.kimlik}/durum`, s), 'Başvuru durumu güncellendi.')}>Kaydet</button></div>}</div>; })}
    <div className="ozet">
      {al(ub, (x) => setUb(x as typeof ub), 'marka', 'Ekipman Markası')}{al(ub, (x) => setUb(x as typeof ub), 'model', 'Ekipman Modeli')}{al(ub, (x) => setUb(x as typeof ub), 'seriNo', 'Ekipman Seri No')}{al(ub, (x) => setUb(x as typeof ub), 'parcaNo', 'Ekipman Parça No')}
      {al(ub, (x) => setUb(x as typeof ub), 'ariza', 'Arıza Tanımı')}{al(ub, (x) => setUb(x as typeof ub), 'arizaTarihi', 'Arıza Tarihi', 'date')}{al(ub, (x) => setUb(x as typeof ub), 'garantiBitis', 'Garanti Bitişi', 'date')}{al(ub, (x) => setUb(x as typeof ub), 'uretici', 'Üretici veya Yetkili Servis')}
      <button className="btn2 kucuk birincil" disabled={!ub.marka.trim() || !ub.ariza.trim() || !ub.arizaTarihi || !ub.uretici.trim() || (!ub.seriNo.trim() && !ub.parcaNo.trim())} onClick={() => is(istek(`/dosya/${id}/uretici-garanti-basvurusu`, { ...ub, garantiBitis: ub.garantiBitis || undefined }), 'Üretici garanti başvurusu açıldı.')}>Başvuru Aç</button>
    </div>
  </details>;
}

/** YG-899: KDV İade Dosyası (Muhasebe ve Finans). */
export function KdvIade() {
  const [l, setL] = useState<{ kimlik: string; donem: string; iade_nedeni: string | null; fatura_sayisi: number; iade_tutari_tl: string; vergi_dairesi_basvuru_no: string | null; sonuc_tutari_tl: string | null; durum: string }[] | null>(null);
  const [f, setF] = useState({ donem: '', neden: '', faturalar: '', tutar: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/kdv-iade').then(setL).catch(() => setL(null));
  const { gorunen, tumu } = useIlkOn(l && [...l].sort((a, b) => Number(a.durum === 'Sonuçlandı') - Number(b.durum === 'Sonuçlandı'))); // EKS-6: açık dosyalar önce, ilk 10
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const tl = (x: string) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
  const ilerlet = (x: (typeof l)[number]) => void istek(`/kdv-iade/${x.kimlik}/ilerlet`, x.durum === 'Hazırlanıyor' ? { gonderim: g[x.kimlik] } : x.durum === 'Mali Müşavirde' ? { basvuruNo: g[x.kimlik] } : { sonucTutari: g[x.kimlik] }).then(() => { setM('Dosya ilerletildi.'); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>KDV İade Dosyaları ({l.filter((x) => x.durum !== 'Sonuçlandı').length} açık)</summary><Talimat b="KDV İade Dosyaları" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dönem</th><th className="tutar">İade Tutarı</th><th className="tutar">Fatura</th><th className="sut-dar">Durum</th><th className="sut-dar">Başvuru</th><th className="tutar">Sonuç</th><th>İade Nedeni</th><th>İşlem</th></tr></thead>
    <tbody>{gorunen.map((x) => <tr key={x.kimlik}><td data-ad="Dönem"><b>{x.donem}</b></td><td data-ad="İade Tutarı" className="tutar">{tl(x.iade_tutari_tl)}</td><td data-ad="Fatura" className="tutar">{x.fatura_sayisi}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Başvuru" className="sut-dar">{x.vergi_dairesi_basvuru_no || '—'}</td><td data-ad="Sonuç" className="tutar">{x.sonuc_tutari_tl !== null ? tl(x.sonuc_tutari_tl) : '—'}</td><td data-ad="İade Nedeni">{x.iade_nedeni || '—'}</td><td data-ad="İşlem">
      {x.durum !== 'Sonuçlandı' && <div className="tam"><label htmlFor={`ki-${x.kimlik}`}>{x.durum === 'Hazırlanıyor' ? 'Mali Müşavire Gönderim Tarihi' : x.durum === 'Mali Müşavirde' ? 'Vergi Dairesi Başvuru No' : 'Sonuç Tutarı (TL)'}</label>
        <input id={`ki-${x.kimlik}`} type={x.durum === 'Hazırlanıyor' ? 'date' : 'text'} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!g[x.kimlik]} onClick={() => ilerlet(x)}>İlerlet</button></div>}</td></tr>)}</tbody></STablo></div>}{tumu}
    <div className="ozet">
      <div className="yan"><label htmlFor="kd-d">Dönem (YYYY-AA)</label><input id="kd-d" value={f.donem} onChange={(e) => setF({ ...f, donem: e.target.value })} />
      <label htmlFor="kd-n">İade Nedeni</label><input id="kd-n" value={f.neden} onChange={(e) => setF({ ...f, neden: e.target.value })} />
      <label htmlFor="kd-f">Fatura Kayıtları (Virgülle)</label><input id="kd-f" value={f.faturalar} onChange={(e) => setF({ ...f, faturalar: e.target.value })} /></div>
      <label htmlFor="kd-t">İade Tutarı (TL)</label><input id="kd-t" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.donem || !f.faturalar.trim() || !f.tutar} onClick={() => void istek('/kdv-iade', { donem: f.donem, neden: f.neden || undefined, faturalar: f.faturalar.split(',').map((x) => x.trim()).filter(Boolean), tutar: f.tutar }).then(() => { setM('KDV iade dosyası açıldı.'); return yk(); }).catch((e) => setM(e.message))}>Dosya Aç</button>
    </div>
  </details>;
}
