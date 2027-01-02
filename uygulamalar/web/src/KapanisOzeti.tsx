import { virgulle } from './ceviri';
import { EksikSatiri } from './Eksik';
import { Aciklama, ay } from './Aciklama';
import { useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { OnayaGonder } from './Dugme';
import { Blok } from './SiradakiAdim';

/**
 * F4 (CEO 26.12.2026, GNL-1): Kapanış Özeti. Teknik kapanış, sigortaya kapanış e-postası ve dosyayı kapatma tek ekran ve tek onaydır.
 * Dosya Sorumlusu özeti kontrol eder, kontrol maddelerini (program önerisiyle işaretli gelir) ve üçüncü taraftan alınan bilgi sorusunu işaretler, Onaya Gönder der;
 * üst makam tek onay verir. Sigorta kapanış e-postası kendiliğinden gider (SDL-K1); gidemezse aynı ekranda teyitle gönderilir.
 * Tahsilat ve firma ödemesi bekleniyorsa dosya koşullar tamamlanınca kendiliğinden Kapalı olur ve arşive devredilir; ikinci kapanış onayı yoktur.
 */
type V = {
  durum: 'Hazırlanacak' | 'Onayda' | 'Onaylandı' | 'Kapalı' | 'Eski Akış'; statu: string; hazirlar: boolean; eksikler: string[]; maliBekleyen: string[]; acikKartlar?: { tur: string; baslik: string }[];
  ozet: { teslim: { durum: string } | null; isEmirleri: { is_emri_no: string; statu: string; teknik_kabul_sonucu: string | null }[]; nihaiKabul: boolean; garanti: { tanimli: boolean | null; sureAy: number | null }; faturalar: { proforma_no: string; durum: string }[]; hakedisler: { hakedis_no: string; statu: string }[]; formlar: string[] };
  kontroller: { kod: string; ad: string }[]; oneri: Record<string, boolean>; nedenler: string[]; bilgiIadesiSecenekleri: string[]; bilgiIadesi: string | null;
  sigortaEpostasi: { alici: string | null; konu: string; metin: string; portal: boolean } | null;
  gonderim: { kimlik: string; durum: string; benimBirinci: boolean; alici: string; konu: string; metin: string | null } | null; gonderildi: boolean; arsiv: boolean; yesil?: boolean;
};

export function KapanisOzeti({ id, yenile, eski }: { id: string; yenile: () => unknown; eski: ReactNode }) {
  const [v, setV] = useState<V | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [k, setK] = useState<Record<string, boolean>>({}); const [neden, setNeden] = useState('Tamamlandı'); const [bi, setBi] = useState(''); const [bia, setBia] = useState(''); const [hazir, setHazir] = useState(false);
  const yukle = () => istek<V>(`/dosya/${id}/kapanis-ozeti`).then((x) => { setV(x); setK((o) => (Object.keys(o).length ? o : x.oneri)); }).catch(() => setV(null));
  useEffect(() => { void yukle(); }, [id]);
  useEffect(() => { if (v?.gonderim?.durum !== 'Birinci Teyit') return; const t = setTimeout(() => setHazir(true), 2100); return () => clearTimeout(t); }, [v?.gonderim?.durum]); // metin okunduktan sonra ikinci düğme açılır
  const yap = async (f: () => Promise<unknown>, tamam?: string) => { setHata(''); setNot(''); try { await f(); if (tamam) setNot(tamam); await yukle(); await yenile(); } catch (x) { setHata((x as Error).message); } };
  if (!v) return null;
  if (v.durum === 'Eski Akış') return <>{eski}</>;
  const isaretsiz = v.kontroller.filter((x) => !k[x.kod]).map((x) => x.ad);
  const biAciklama = bi === 'İade Edildi' || bi === 'İmha Edildi';
  const acikK = v.acikKartlar ?? []; // T3-204: "Açık konu ve görev yok" maddesi hesaplanır; açık kart varken işaretlenemez
  const eksik = [...v.eksikler, ...(v.durum === 'Hazırlanacak' && !bi ? ['üçüncü taraftan alınan bilgi sorusu'] : []), ...(biAciklama && !bia.trim() ? ['iade/imha açıklaması'] : []), ...(v.durum === 'Hazırlanacak' ? isaretsiz.map((x) => `"${x}" işareti`) : [])];
  const siradaki = v.durum === 'Kapalı' ? `Dosya kapandı${v.arsiv ? ' ve arşive devredildi (5 yıl saklama)' : ''}.`
    : v.durum === 'Onayda' ? 'Kapanış Özeti üst makamın tek onayını bekliyor.'
    : v.durum === 'Onaylandı' ? (v.gonderim ? 'Kapanış onaylandı. Sigortaya kapanış e-postası kendiliğinden gidemedi; aşağıdan teyit edip gönderiniz.' : v.maliBekleyen.length ? `Kapanış onaylandı; dosya şu koşullar tamamlanınca kendiliğinden kapanır: ${v.maliBekleyen.join(', ')}.` : 'Kapanış onaylandı.')
    : v.hazirlar ? (v.eksikler.length ? 'Önce aşağıdaki eksikleri tamamlayınız; sonra özeti kontrol edip Onaya Gönder deyiniz.' : (v.yesil ? 'Program kontrollerinin hepsi yeşil. Üçüncü taraf bilgisi sorusunu işaretleyip Dosyayı Kapat deyiniz; ayrı onay istenmez.' : 'Özeti kontrol edip maddeleri ve üçüncü taraf bilgisi sorusunu işaretleyiniz; Onaya Gönder deyiniz.')) : 'Kapanış Özetini Dosya Sorumlusu hazırlar.';
  const o = v.ozet;
  return <Blok baslik="Dosya Kapanış Özeti">
    {hata && <div className="hata" role="alert">{hata}</div>}{not && <div className="not" role="status">{not}</div>}
    <div className="not" role="status"><b>Sıradaki Adım:</b> {siradaki}</div>
    {v.durum !== 'Kapalı' && <div className="tam ozet-liste">
      <div>Teslim: {o.teslim?.durum ?? 'Teslim kaydı yok'}</div>
      {o.isEmirleri.length > 0 && <div>İş Emirleri: {o.isEmirleri.map((e) => `${e.is_emri_no} (${e.statu}${e.teknik_kabul_sonucu ? ` · ${e.teknik_kabul_sonucu}` : ''})`).join(', ')}</div>}
      <div>Nihai Kabul: {o.nihaiKabul ? 'Kayıtlı' : 'Yok'} · Garanti: {o.garanti.tanimli ? `${o.garanti.sureAy} ay` : o.garanti.tanimli === false ? 'Tanımlanmadı' : 'Karar yok'}</div>
      {o.faturalar.length > 0 && <div>Faturalar: {o.faturalar.map((f) => `${f.proforma_no} (${f.durum})`).join(', ')}</div>}
      {o.hakedisler.length > 0 && <div>Firma Hakedişleri: {o.hakedisler.map((h) => `${h.hakedis_no} (${h.statu})`).join(', ')}</div>}
      {o.formlar.length > 0 && <Aciklama>{`Kayda geçecek eksik form: ${ay(o.formlar.join(', '))} (kapanışı durdurmaz).`}</Aciklama>}
    </div>}
    {v.durum === 'Hazırlanacak' && v.hazirlar && <>
      {v.eksikler.length > 0 && <div className="uyari" role="status">Kapanış için eksik: {virgulle(v.eksikler)}.{v.eksikler.some((x) => x.startsWith('Açık Doğan Görev')) && <> <button type="button" className="btn2 kucuk git" onClick={() => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' }))}>Görevlere Git</button></>}</div>}{/* TST2-02: doğan görevler Bugün sayfasındaki kartlarında kapatılır */}
      {acikK.length > 0 && <div className="uyari" role="status">Dosyada açık kart var: {acikK.map((x) => x.baslik).join('; ')}. Bu yüzden "Açık konu ve görev yok" maddesi işaretsiz geldi; kartları kapatınız ya da kapanışa bırakılabileceğini teyit ederek işaretleyiniz (dosya Kapalı olunca kalan kartlar kapanır). <button type="button" className="btn2 kucuk git" onClick={() => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' }))}>Bugün'e Git</button></div>}
      {v.kontroller.map((x) => <label key={x.kod} className="kutu"><input type="checkbox" checked={Boolean(k[x.kod])} onChange={(e) => setK({ ...k, [x.kod]: e.target.checked })} /><span>{x.ad}</span></label>)}
      <div className="yan"><label htmlFor="ko-n">Kapanma Nedeni</label><select id="ko-n" value={neden} onChange={(e) => setNeden(e.target.value)}>{v.nedenler.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="ko-b">Üçüncü Taraftan Alınan Bilgi</label><select id="ko-b" value={bi} onChange={(e) => setBi(e.target.value)}><option value="">Seçiniz</option>{v.bilgiIadesiSecenekleri.map((x) => <option key={x}>{x}</option>)}</select></div>
      {biAciklama && <><label htmlFor="ko-ba">İade veya İmha Edilen Bilgi ve Muhatap</label><input id="ko-ba" value={bia} onChange={(e) => setBia(e.target.value)} /></>}
      {v.sigortaEpostasi && <details><summary>Sigortaya Gidecek Kapanış E-postası (Onaydan Sonra Çift Teyitle)</summary><Aciklama>{`Alıcı: ${ay(v.sigortaEpostasi.alici ?? 'Sigorta Portalı')} · Konu: ${ay(v.sigortaEpostasi.konu)} · Ek: Nihai Kapanış Özeti`}</Aciklama><pre className="metin">{v.sigortaEpostasi.metin}</pre></details>}
      <EksikSatiri eksik={eksik} eylem="Kapanış özeti onaya gönderilemez" />
      {(() => { const gonder = () => void yap(() => istek(`/dosya/${id}/kapanis-ozeti`, { ...k, neden, bilgiIadesi: bi, bilgiIadesiAciklama: bia.trim() || undefined }), v.yesil ? 'Dosya teknik olarak kapatıldı.' : 'Kapanış Özeti onaya gönderildi.');
        return v.yesil ? <button type="button" className="btn2 evet" disabled={eksik.length > 0} onClick={gonder}>Dosyayı Kapat</button> : <OnayaGonder rol="Operasyon Müdürü" disabled={eksik.length > 0} onClick={gonder} />; })()}
    </>}
    {v.gonderim && <div className="tam">
      <b>Sigortaya Kapanış E-postası</b>
      <Aciklama>{`Alıcı: ${ay(v.gonderim.alici)} · Konu: ${ay(v.gonderim.konu)} · Ek: Nihai Kapanış Özeti`}</Aciklama>
      {v.gonderim.durum === 'Birinci Teyit' && v.gonderim.metin && <pre className="metin">{v.gonderim.metin}</pre>}
      <div className="dugmeler">
        {v.gonderim.durum === 'Teyit Bekliyor' && <button className="btn2 birincil" onClick={() => void yap(() => istek(`/sigorta-gonderim/${v.gonderim!.kimlik}/teyit`, { adim: 1 }))}>Birinci Teyit: İçeriği Gördüm</button>}
        {v.gonderim.durum === 'Birinci Teyit' && v.gonderim.benimBirinci && <button className="btn2 evet cerceve" disabled={!hazir} onClick={() => void yap(() => istek(`/sigorta-gonderim/${v.gonderim!.kimlik}/teyit`, { adim: 2 }), 'Kapanış e-postası sigortaya gönderildi.')}>İkinci Teyit: Gönder</button>}
      </div>
    </div>}
    {v.gonderildi && <div className="not">Kapanış e-postası sigortaya gönderildi.</div>}
  </Blok>;
}
