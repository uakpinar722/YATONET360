import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarihSaat } from './bicim';

const VARYANT = ['Garanti Değerlendirme Sonucu', 'Şikâyet Yanıtı', 'İtiraz İnceleme Sonucu', 'Ara Bilgilendirme', 'Takip Kontrolü', 'Talep Yanıtı'];
interface Durum { sonucVerir?: boolean; sonucOnaya?: boolean; sonucOnayda?: string | null; teknikGorusler?: { kimlik: string; soru: string; gorus: string | null; veren: string | null }[]; gorusIster?: boolean; sorveyorler?: { kimlik: string; sorveyor_adi: string; kurum: string | null; gerekce: string; rapor_tarihi: string | null; sonuc: string | null }[]; sorveyorYetkili?: boolean; kaliteYonlendirir?: boolean; yazilar: { kimlik: string; yazi_no: string; varyant: string; durum: string }[]; hazirlar: boolean; itiraz: { zaman: string | null; son: string | null; makam: string | null; sonuc: string | null; no?: string | null }; itirazKarar: boolean; yanitVar: boolean; takipSon: string | null }

/** YG-728: FR-KLT-016 yanıt yazısı (6 varyant), itiraz kaydı ve üst kademe kararı. */
export function GarantiYanit({ id, yap }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> }) {
  const [v, setV] = useState<Durum | null>(null); const [f, setF] = useState({ varyant: '', inceleme: '', islemler: '', duzeltme: '' });
  const [sv, setSv] = useState({ ad: '', kurum: '', iletisim: '', gerekce: '', raporTarihi: '', sonuc: '' });
  const [tg, setTg] = useState(''); const [so, setSo] = useState({ sonuc: '', gerekce: '' });
  const [it, setIt] = useState(''); const [ky, setKy] = useState(''); const [ik, setIk] = useState({ sonuc: '', gerekce: '' });
  const yukle = () => void istek<Durum>(`/garanti-sikayet/${id}/yanit`).then(setV).catch(() => setV(null));
  useEffect(yukle, [id]);
  if (!v) return null;
  const tarih = (x: string | null) => (x ? tarihSaat(x) : '---');
  const islemler = f.islemler.split('\n').map((s) => s.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([islem, tarih, durum]) => ({ islem, tarih, durum }));
  return <div className="tam">
    <GarantiGecmis id={id} />
    {v.yazilar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Yazı No</th><th>Varyant</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.yazilar.map((x) => <tr key={x.kimlik}><td data-ad="Yazı No" className="sut-dar"><b>{x.yazi_no}</b></td><td data-ad="Varyant">{x.varyant}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div>}
    {v.itiraz.zaman && <div className="not">İtiraz{v.itiraz.no ? ` ${v.itiraz.no}` : ''}: {tarih(v.itiraz.zaman)} · İnceleyen: {v.itiraz.makam} · Son Tarih: {tarih(v.itiraz.son)}{v.itiraz.sonuc ? ` · Sonuç: ${v.itiraz.sonuc}` : ''}</div>}
    {v.takipSon && <Aciklama>{`Takip Kontrolü: ${ay(tarih(v.takipSon))}`}</Aciklama>}
    {v.sonucOnayda && <Aciklama>{`Şikâyet Sonucu (${ay(v.sonucOnayda)}) Strateji ve Paydaş İlişkileri Direktörü Kontrolünde`}</Aciklama>}
    {v.sonucVerir && <>{/* YG-1699 (A52-S3) */}
      <label htmlFor={`gy-so-${id}`}>Şikâyet Sonucu</label><select required id={`gy-so-${id}`} value={so.sonuc} onChange={(e) => setSo({ ...so, sonuc: e.target.value })}><option value="">Seçiniz</option>{['Haklı – Düzeltildi', 'Kısmen Haklı', 'Haklı Değil', 'Bilgilendirme'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor={`gy-sg-${id}`}>Sonuç Gerekçesi</label><input required id={`gy-sg-${id}`} value={so.gerekce} onChange={(e) => setSo({ ...so, gerekce: e.target.value })} />
      {v.sonucOnaya && <Aciklama>Şikâyeti siz takip ettiğiniz için sonuç Strateji ve Paydaş İlişkileri Direktörü onayına gider.</Aciklama>}
      {(() => { const k = () => void yap(() => istek(`/garanti-sikayet/${id}/karar`, { sikayetSonucu: so.sonuc, gerekce: so.gerekce }), v.sonucOnaya ? 'Şikâyet sonucu Direktör onayına gönderildi.' : 'Şikâyet sonucu kaydedildi.').then(yukle);
        return v.sonucOnaya ? <OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!so.sonuc || !so.gerekce.trim()} onClick={k} /> : <button className="btn2 kucuk birincil" disabled={!so.sonuc || !so.gerekce.trim()} onClick={k}>Kararı Kaydet</button>; })()}</>}
    {v.teknikGorusler?.map((x) => <div key={x.kimlik} className="not">Teknik Görüş Talebi: {x.soru} · {x.gorus ? `Görüş (${x.veren}): ${x.gorus}` : 'Teknik Müdür görüşü bekleniyor'}</div>)}
    {v.gorusIster && !v.teknikGorusler?.some((x) => !x.gorus) && <>{/* YG-1701 (A53-Z1) */}
      <label htmlFor={`gy-tg-${id}`}>Teknik Müdürden İstenen Görüş</label><input required id={`gy-tg-${id}`} value={tg} onChange={(e) => setTg(e.target.value)} />
      <button className="btn2 kucuk birincil" disabled={!tg.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/teknik-gorus-iste`, { soru: tg }), 'Teknik görüş talebi Teknik Müdüre gönderildi.').then(() => { setTg(''); yukle(); })}>Görüş İste</button></>}
    {v.sorveyorler?.map((x) => <div key={x.kimlik} className="not">Bağımsız Sörveyör: {x.sorveyor_adi}{x.kurum ? ` (${x.kurum})` : ''} · {x.gerekce}{x.sonuc ? ` · Rapor: ${x.rapor_tarihi?.split('-').reverse().join('.')} · Sonuç: ${x.sonuc}` : ' · Sonuç bekleniyor'}</div>)}
    {v.sorveyorYetkili && (v.sorveyorler?.some((x) => !x.sonuc) ? <>{/* YG-1424 */}
      <label htmlFor={`gs-rt-${id}`}>Sörveyör Rapor Tarihi</label><input required id={`gs-rt-${id}`} type="date" value={sv.raporTarihi} onChange={(e) => setSv({ ...sv, raporTarihi: e.target.value })} />
      <label htmlFor={`gs-so-${id}`}>Sörveyör Sonucu</label><input required id={`gs-so-${id}`} value={sv.sonuc} onChange={(e) => setSv({ ...sv, sonuc: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!sv.raporTarihi || !sv.sonuc.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/bagimsiz-sorveyor/sonuc`, { raporTarihi: sv.raporTarihi, sonuc: sv.sonuc }), 'Sörveyör sonucu kaydedildi.').then(yukle)}>Sörveyör Sonucunu Kaydet</button></> : <>
      <label htmlFor={`gs-ad-${id}`}>Bağımsız Sörveyör Adı</label><input required id={`gs-ad-${id}`} value={sv.ad} onChange={(e) => setSv({ ...sv, ad: e.target.value })} />
      <label htmlFor={`gs-ku-${id}`}>Kurumu</label><input id={`gs-ku-${id}`} value={sv.kurum} onChange={(e) => setSv({ ...sv, kurum: e.target.value })} />
      <label htmlFor={`gs-il-${id}`}>İletişim</label><input id={`gs-il-${id}`} value={sv.iletisim} onChange={(e) => setSv({ ...sv, iletisim: e.target.value })} />
      <label htmlFor={`gs-ge-${id}`}>Gerekçe</label><input required id={`gs-ge-${id}`} value={sv.gerekce} onChange={(e) => setSv({ ...sv, gerekce: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!sv.ad.trim() || !sv.gerekce.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/bagimsiz-sorveyor`, { ad: sv.ad, kurum: sv.kurum, iletisim: sv.iletisim, gerekce: sv.gerekce }), 'Bağımsız sörveyör kaydı açıldı.').then(yukle)}>Bağımsız Sörveyör Kaydı Aç</button></>)}
    {v.hazirlar && <>
      <label htmlFor={`gy-v-${id}`}>Yanıt Yazısı Varyantı</label><select required id={`gy-v-${id}`} value={f.varyant} onChange={(e) => setF({ ...f, varyant: e.target.value })}><option value="">Seçiniz</option>{VARYANT.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor={`gy-i-${id}`}>İnceleme</label><textarea id={`gy-i-${id}`} value={f.inceleme} onChange={(e) => setF({ ...f, inceleme: e.target.value })} />
      <label htmlFor={`gy-l-${id}`}>Yapılan ve Yapılacak İşlemler (Her Satır: İşlem | Tarih | Durum)</label><textarea id={`gy-l-${id}`} value={f.islemler} onChange={(e) => setF({ ...f, islemler: e.target.value })} />
      {f.varyant === 'Şikâyet Yanıtı' && <><label htmlFor={`gy-d-${id}`}>Düzeltmenin Tamamlandığı Tarih</label><input id={`gy-d-${id}`} type="date" value={f.duzeltme} onChange={(e) => setF({ ...f, duzeltme: e.target.value })} /></>}
      <OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!f.varyant} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/yanit-yazisi`, { varyant: f.varyant, inceleme: f.inceleme, islemler, duzeltmeTarihi: f.duzeltme || undefined }), 'Yanıt yazısı Strateji ve Paydaş İlişkileri Direktörü onayına gönderildi.').then(yukle)}>Yanıt Yazısını Onaya Gönder</OnayaGonder>
      {v.yanitVar && !v.itiraz.zaman && <><label htmlFor={`gy-it-${id}`}>Yat Sahibinin İtirazı</label><input required id={`gy-it-${id}`} value={it} onChange={(e) => setIt(e.target.value)} />
        <button className="btn2 kucuk ertele" disabled={!it.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/itiraz`, { aciklama: it }), 'İtiraz kaydedildi; üst kademe incelemesine gönderildi.').then(yukle)}>İtirazı Kaydet</button></>}
    </>}
    {v.kaliteYonlendirir && <>{/* YG-1701 (A53-S2): tekrarlayan şikâyette sistemsel neden incelemesi */}
      <label htmlFor={`gy-ky-${id}`}>Kaliteye Yönlendirme Gerekçesi</label><input required id={`gy-ky-${id}`} value={ky} onChange={(e) => setKy(e.target.value)} />
      <button className="btn2 kucuk birincil" disabled={!ky.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/kaliteye-yonlendir`, { aciklama: ky }), 'Kayıt sistemsel neden incelemesi için Kalite Uzmanına yönlendirildi.').then(() => setKy(''))}>Kaliteye Yönlendir</button></>}
    {v.itirazKarar && <>
      <label htmlFor={`gy-is-${id}`}>İtiraz Sonucu</label><select required id={`gy-is-${id}`} value={ik.sonuc} onChange={(e) => setIk({ ...ik, sonuc: e.target.value })}><option value="">Seçiniz</option>{['Kabul', 'Kısmen Kabul', 'Ret'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor={`gy-ig-${id}`}>İtiraz Gerekçesi</label><input required id={`gy-ig-${id}`} value={ik.gerekce} onChange={(e) => setIk({ ...ik, gerekce: e.target.value })} />
      <button className="btn2 kucuk ertele" disabled={!ik.sonuc || !ik.gerekce.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/itiraz-karar`, ik), 'İtiraz kararı kaydedildi.').then(yukle)}>İtiraz Kararını Kaydet</button></>}
  </div>;
}

interface Gecmis { dosya: { dosya_no: string; teslim_tarihi: string | null } | undefined; oncekiDosyalar: { kimlik: string; dosya_no: string; statu: string }[]; firmalar: { is_emri_no: string; is_emri_turu: string; statu: string; firma: string | null }[]; parcalar: { siparis_no: string; urun_tanimi: string; uretici_parca_no: string; tedarikci: string | null; lot: string | null }[]; testler: { test_no: string; test_grubu: string; durum: string; sonuc: string | null }[]; teslim: { durum: string; teslim_alan: string | null; karar: string | null }[]; belgeler: { kimlik: string; ad: string }[]; oncekiKayitlar: { kayit_no: string; statu: string; karar: string | null }[] }

/** YG-084: önceki dosya, parça, firma, test ve teslim kanıtları. */
function GarantiGecmis({ id }: { id: string }) {
  const [v, setV] = useState<Gecmis | null>(null); const [ac, setAc] = useState(false);
  useEffect(() => { if (ac && !v) void istek<Gecmis>(`/garanti-sikayet/${id}/gecmis`).then(setV).catch(() => setV(null)); }, [ac, id, v]);
  if (!ac) return <button className="btn2 kucuk birincil cerceve" onClick={() => setAc(true)}>Önceki Kanıtları Göster</button>;
  if (!v) return null;
  const s = (b: string, l: string[]) => l.length > 0 && <div><b>{b}</b>{l.map((x) => <div key={x}>{x}</div>)}</div>;
  return <div className="not">
    {s('Dosya', v.dosya ? [`${v.dosya.dosya_no}${v.dosya.teslim_tarihi ? ` · Teslim: ${v.dosya.teslim_tarihi.split('-').reverse().join('.')}` : ''}`] : [])}
    {s('Aynı Yatın Önceki Dosyaları', v.oncekiDosyalar.map((x) => `${x.dosya_no} · ${x.statu}`))}
    {s('Firmalar ve İş Emirleri', v.firmalar.map((x) => `${x.is_emri_no} · ${x.is_emri_turu} · ${x.firma ?? '—'} · ${x.statu}`))}
    {s('Parçalar', v.parcalar.map((x) => `${x.siparis_no} · ${x.urun_tanimi} · ${x.uretici_parca_no} · ${x.tedarikci ?? '—'}${x.lot ? ` · Lot: ${x.lot}` : ''}`))}
    {s('Testler', v.testler.map((x) => `${x.test_no} · ${x.test_grubu} · ${x.sonuc ?? x.durum}`))}
    {s('Teslim', v.teslim.map((x) => `${x.durum}${x.karar ? ` · ${x.karar}` : ''}${x.teslim_alan ? ` · ${x.teslim_alan}` : ''}`))}
    {s('Belgeler', v.belgeler.map((x) => x.ad))}
    {s('Önceki Garanti ve Şikâyet Kayıtları', v.oncekiKayitlar.map((x) => `${x.kayit_no} · ${x.statu}${x.karar ? ` · ${x.karar}` : ''}`))}
  </div>;
}
