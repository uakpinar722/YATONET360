import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { OnayaGonder } from './Dugme';
import { istek } from './api';
import { AraDuraklar, YerSecimi } from './YerSecimi';
import { RotaOzeti, useRota } from './Rota';
import { BelgeSec } from './Kalite';
import { sayiOku, isoZaman, tarihSaat } from './bicim';
import { useCeoAdina, talepDegisti } from './CeoAdina';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

/** SEY-1: personel seyahat talebi; birim amiri (yurt dışında GMY) onayı; İdari İşler rezervasyonu ve belgesi; masraf bağlama ve tamamlama. */
type T = { kimlik: string; talep_no: string; cikis: string; duraklar?: string[]; varis: string; gidis: string; donus: string; yurt_disi: boolean; ulasim_turu: string; konaklama_gece: number; tahmini_eur: string; gerceklesen_eur: string | null; durum: string; personel: string; benim: boolean; rezervasyon: number };
type L = { idari: boolean; ulasimTurleri: string[]; rezervasyonTurleri: string[]; talepler: T[] };
type R = { kimlik: string; tur: string; saglayici: string; rezervasyon_no: string; baslangic: string; bitis: string | null; tutar_eur: string; belge_ref: string | null; durum: string; degisiklik_gerekcesi: string | null };
type M = { kimlik: string; masraf_turu: string; fis_tarihi: string; odenecek_eur: string; durum?: string };
type D = { talep: T; rezervasyonlar: R[]; masraflar: M[]; adayMasraflar: M[]; benim: boolean; idari: boolean };
const BOS = { cikis: '', varis: '', gidis: '', donus: '', mesafeKm: '', ulasim: '', konaklamaGece: '0', ulasimTahminiEur: '', yurtDisi: false, gerekce: '' };
const REZ = { tur: 'Ulaşım', saglayici: '', rezervasyonNo: '', baslangic: '', bitis: '', tutar: '', belge: '', degistirilen: '', gerekce: '' };
const t = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('.') : '---');
const eur = (x: string | number | null) => (x === null ? '---' : `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`);

function Ayrinti({ id, bitti }: { id: string; bitti: (m: string) => void }) {
  const [d, setD] = useState<D | null>(null); const [r, setR] = useState(REZ); const [g, setG] = useState<Record<string, string>>({});
  const yk = () => void istek<D>(`/seyahat/${id}`).then(setD).catch(() => setD(null));
  useEffect(yk, [id]);
  if (!d) return null;
  const x = d.talep; const is = (p: Promise<unknown>, m: string) => void p.then(() => { bitti(m); setR(REZ); setG({}); yk(); }).catch((e) => bitti((e as Error).message));
  const gecerli = d.rezervasyonlar.filter((z) => z.durum === 'Geçerli');
  return (<div className="tam">
    {d.rezervasyonlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Sağlayıcı</th><th className="sut-dar">Rezervasyon No</th><th className="sut-dar">Zaman</th><th className="tutar">Tutar</th><th className="sut-dar">Durum</th><th className="sut-dar">Belge</th><th>İşlem</th></tr></thead>
    <tbody>{d.rezervasyonlar.map((z) => <tr key={z.kimlik}><td data-ad="Tür" className="sut-dar"><b>{z.tur}</b></td><td data-ad="Sağlayıcı">{z.saglayici}</td><td data-ad="Rezervasyon No" className="sut-dar">{z.rezervasyon_no}</td><td data-ad="Zaman" className="sut-dar">{tarihSaat(z.baslangic)}{z.bitis ? ` – ${tarihSaat(z.bitis)}` : ''}</td><td data-ad="Tutar" className="tutar">{eur(z.tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${z.durum === 'Geçerli' ? 'yesil' : durumRenk(z.durum)}`}>{z.durum}</em>{z.degisiklik_gerekcesi ? ` (${z.degisiklik_gerekcesi})` : ''}</td><td data-ad="Belge" className="sut-dar">{z.belge_ref ? <em className="rozet yesil">Belge Var</em> : '—'}</td><td data-ad="İşlem">
      {d.idari && z.durum === 'Geçerli' && <span><label htmlFor={`sr-ig-${z.kimlik}`}>İptal Gerekçesi</label><input id={`sr-ig-${z.kimlik}`} value={g[z.kimlik] ?? ''} onChange={(e) => setG({ ...g, [z.kimlik]: e.target.value })} />
        <button className="btn hayir kucuk" disabled={!g[z.kimlik]?.trim()} onClick={() => is(istek(`/seyahat-rezervasyon/${z.kimlik}/iptal`, { gerekce: g[z.kimlik] }), 'Rezervasyon iptal edildi.')}>Rezervasyonu İptal Et</button></span>}</td></tr>)}</tbody></STablo></div>}
    {d.masraflar.length > 0 && <div className="not">Bağlı masraflar: {d.masraflar.map((m) => `${m.masraf_turu} ${t(m.fis_tarihi)} ${eur(m.odenecek_eur)}`).join(' · ')}</div>}
    {d.idari && ['Rezervasyonda', 'Rezerve Edildi'].includes(x.durum) && <div className="izgara"><b>Rezervasyon Kaydı</b>
      <div className="yan"><label htmlFor="sr-t">Rezervasyon Türü</label><select id="sr-t" value={r.tur} onChange={(e) => setR({ ...r, tur: e.target.value })}>{['Ulaşım', 'Konaklama', 'Araç Kiralama'].map((k) => <option key={k}>{k}</option>)}</select>
      <label htmlFor="sr-s">Sağlayıcı (Havayolu, Otel Vb.)</label><input id="sr-s" value={r.saglayici} onChange={(e) => setR({ ...r, saglayici: e.target.value })} />
      <label htmlFor="sr-n">Rezervasyon Numarası</label><input id="sr-n" value={r.rezervasyonNo} onChange={(e) => setR({ ...r, rezervasyonNo: e.target.value })} /></div>
      <div className="yan"><label htmlFor="sr-b">Başlangıç (Kalkış / Giriş)</label><input id="sr-b" type="datetime-local" value={r.baslangic} onChange={(e) => setR({ ...r, baslangic: e.target.value })} />
      <label htmlFor="sr-bt">Bitiş (Varış / Çıkış, İsteğe Bağlı)</label><input id="sr-bt" type="datetime-local" value={r.bitis} onChange={(e) => setR({ ...r, bitis: e.target.value })} />
      <label htmlFor="sr-u">Tutar (EUR)</label><input id="sr-u" inputMode="decimal" value={r.tutar} onChange={(e) => setR({ ...r, tutar: e.target.value })} /></div>
      <BelgeSec ad="Rezervasyon Belgesi (Bilet, Otel Onayı)" bagTuru="Seyahat" bagKimligi={x.kimlik} deger={r.belge} sec={(k) => setR({ ...r, belge: k })} kabul=".pdf,.doc,.docx,.jpg,.jpeg,.png" />
      {gecerli.length > 0 && <><label htmlFor="sr-d">Değiştirilen Rezervasyon (Varsa)</label><select id="sr-d" value={r.degistirilen} onChange={(e) => setR({ ...r, degistirilen: e.target.value })}><option value="">Yok (yeni rezervasyon)</option>{gecerli.map((z) => <option key={z.kimlik} value={z.kimlik}>{z.tur} · {z.rezervasyon_no}</option>)}</select>
        {r.degistirilen && <><label htmlFor="sr-g">Değişiklik Gerekçesi</label><input id="sr-g" value={r.gerekce} onChange={(e) => setR({ ...r, gerekce: e.target.value })} /></>}</>}
      <button className="btn2 kucuk birincil" disabled={!r.saglayici.trim() || !r.rezervasyonNo.trim() || !r.baslangic || r.tutar === ''} onClick={() => is(istek(`/seyahat/${x.kimlik}/rezervasyon`, { ...r, baslangic: isoZaman(r.baslangic), bitis: r.bitis ? new Date(r.bitis).toISOString() : undefined, tutar: sayiOku(r.tutar), belge: r.belge || undefined, degistirilen: r.degistirilen || undefined, gerekce: r.gerekce || undefined }), 'Rezervasyon kaydedildi.')}>Rezervasyonu Kaydet</button>
      {x.durum === 'Rezervasyonda' && <button className="btn evet kucuk" onClick={() => is(istek(`/seyahat/${x.kimlik}/rezervasyon-tamam`), 'Rezervasyonlar tamamlandı; personele bildirildi.')}>Rezervasyonu Tamamla ve Bildir</button>}</div>}
    {d.benim && x.durum === 'Rezerve Edildi' && <div className="izgara">
      {d.adayMasraflar.length > 0 && <><label htmlFor="sm-m">Bağlanacak Masraf Fişi</label><select id="sm-m" value={g.masraf ?? ''} onChange={(e) => setG({ ...g, masraf: e.target.value })}><option value="">Seçiniz</option>{d.adayMasraflar.map((m) => <option key={m.kimlik} value={m.kimlik}>{m.masraf_turu} · {t(m.fis_tarihi)} · {eur(m.odenecek_eur)}</option>)}</select>
        <button className="btn2 kucuk birincil" disabled={!g.masraf} onClick={() => is(istek(`/seyahat/${x.kimlik}/masraf`, { masraf: g.masraf }), 'Masraf seyahate bağlandı.')}>Masrafı Bağla</button></>}
      <button className="btn evet kucuk" onClick={() => void istek<{ tahmini: number; gerceklesen: number; fark: number }>(`/seyahat/${x.kimlik}/tamamla`).then((s) => { bitti(`Seyahat tamamlandı. Tahmini ${eur(s.tahmini)}, gerçekleşen ${eur(s.gerceklesen)}, fark ${eur(s.fark)}.`); yk(); }).catch((e) => bitti((e as Error).message))}>Seyahati Tamamla</button></div>}
    {(d.benim || d.idari) && ['Onayda', 'Rezervasyonda', 'Rezerve Edildi'].includes(x.durum) && <div className="izgara">
      <label htmlFor="si-g">Vazgeçme Gerekçesi</label><input id="si-g" value={g.iptal ?? ''} onChange={(e) => setG({ ...g, iptal: e.target.value })} />
      <button className="btn hayir kucuk" disabled={!g.iptal?.trim()} onClick={() => is(istek(`/seyahat/${x.kimlik}/iptal`, { gerekce: g.iptal }), 'Seyahat iptal edildi; varsa rezervasyon iptali İdari İşlere iletildi.')}>Seyahati İptal Et</button></div>}
  </div>);
}

/** EKS-10: acik verilirse (İdari Talebim seçiminden açılınca) kutu açık başlar. */
export function Seyahat({ acik = false }: { acik?: boolean } = {}) {
  const [v, setV] = useState<L | null>(null); const [f, setF] = useState(BOS); const [duraklar, setDuraklar] = useState<string[]>([]); const rota = useRota(f.cikis && f.varis ? [f.cikis, ...duraklar.filter(Boolean), f.varis] : [], f.yurtDisi); const [m, setM] = useState(''); const [ac, setAc] = useState('');
  const yk = () => void istek<L>('/seyahat').then(setV).catch(() => setV(null));
  const { ek, adina } = useCeoAdina(); // CEO-1
  useEffect(yk, []);
  if (!v) return null;
  const gonder = () => void istek<{ talepNo: string; tahmini: number; uyari?: string }>('/seyahat', { ...f, duraklar: duraklar.filter(Boolean), gecisTl: rota?.hizmet ? rota.gecisTl : undefined, mesafeKm: (rota?.hizmet ? rota.km : sayiOku(f.mesafeKm)) || undefined, konaklamaGece: Number(f.konaklamaGece) || 0, ulasimTahminiEur: sayiOku(f.ulasimTahminiEur) || 0, ...ek })
    .then((r) => { talepDegisti(); setM(`${r.talepNo} onaya gönderildi. Tahmini tutar ${eur(r.tahmini)}.${r.uyari ? ` ${r.uyari}` : ''}`); setF(BOS); setDuraklar([]); yk(); }).catch((e) => setM((e as Error).message));
  return (<details open={acik || undefined}><summary><span className="oz-bas">Seyahat Talepleri</span><span className="oz-ek">{v.talepler.filter((x) => !['Tamamlandı', 'Reddedildi', 'İptal'].includes(x.durum)).length} açık</span></summary><Talimat b="Seyahat Talepleri" />
    
    {m && <div className="not" role="status">{m}</div>}
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th>Güzergâh</th><th className="sut-dar">Tarih</th><th className="sut-dar">Yurt Dışı</th><th className="sut-dar">Ulaşım</th><th className="tutar">Konaklama (Gece)</th><th className="sut-dar">Durum</th><th>Personel</th><th className="tutar">Tahmini</th><th className="tutar">Gerçekleşen</th><th className="tutar">Geçerli Rezervasyon</th><th>İşlem</th></tr></thead>
    <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Talep No"><b>{x.talep_no}</b></td><td data-ad="Güzergâh">{[x.cikis, ...(x.duraklar ?? []), x.varis].join(' → ')}</td><td data-ad="Tarih" className="sut-dar">{t(x.gidis)}–{t(x.donus)}</td><td data-ad="Yurt Dışı" className="sut-dar">{x.yurt_disi ? <em className="rozet lac">Yurt Dışı</em> : '—'}</td><td data-ad="Ulaşım" className="sut-dar">{x.ulasim_turu}</td><td data-ad="Konaklama (Gece)" className="tutar">{x.konaklama_gece || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Personel">{x.benim ? '—' : x.personel}</td><td data-ad="Tahmini" className="tutar">{eur(x.tahmini_eur)}</td><td data-ad="Gerçekleşen" className="tutar">{x.gerceklesen_eur !== null ? eur(x.gerceklesen_eur) : '—'}</td><td data-ad="Geçerli Rezervasyon" className="tutar">{x.rezervasyon}</td><td data-ad="İşlem">
      <button className="btn2 kucuk" onClick={() => setAc(ac === x.kimlik ? '' : x.kimlik)}>{ac === x.kimlik ? 'Gizle' : 'Ayrıntı'}</button>
      {ac === x.kimlik && <Ayrinti id={x.kimlik} bitti={(s) => { setM(s); yk(); }} />}</td></tr>)}</tbody></STablo></div>}
    <div className="izgara"><b>Yeni Seyahat Talebi</b>
      {/* CEO 15.12.2026: çıkış, varış ve ara duraklar sözlükten seçilir (yurt dışında serbest); tarihler yan yana; kısa alanlar aynı satırda */}
      <label className="kutu"><input type="checkbox" checked={f.yurtDisi} onChange={(e) => setF({ ...f, yurtDisi: e.target.checked })} /><span>Yurt Dışı</span></label>
      <div className="form-iki"><YerSecimi id="sy-c" et="Çıkış Yeri" zorunlu deger={f.cikis} serbest={f.yurtDisi} sec={(x) => setF({ ...f, cikis: x })} /><YerSecimi id="sy-v" et="Varış Yeri" zorunlu deger={f.varis} serbest={f.yurtDisi} sec={(x) => setF({ ...f, varis: x })} /></div>
      <AraDuraklar on="sy" l={duraklar} setL={setDuraklar} serbest={f.yurtDisi} />
      <RotaOzeti r={rota} />
      <div className="form-uc"><div><label htmlFor="sy-g">Gidiş Tarihi</label><input id="sy-g" type="date" value={f.gidis} onChange={(e) => setF({ ...f, gidis: e.target.value })} /></div>
      <div><label htmlFor="sy-d">Dönüş Tarihi</label><input id="sy-d" type="date" value={f.donus} onChange={(e) => setF({ ...f, donus: e.target.value })} /></div>
      <div><label htmlFor="sy-u">Ulaşım Türü</label><select id="sy-u" value={f.ulasim} onChange={(e) => setF({ ...f, ulasim: e.target.value })}><option value="">Seçiniz</option>{v.ulasimTurleri.map((k) => <option key={k}>{k}</option>)}</select></div></div>
      <div className="form-uc"><div><label htmlFor="sy-k">Mesafe (km)</label><input id="sy-k" inputMode="numeric" readOnly={Boolean(rota?.hizmet)} value={rota?.hizmet ? String(rota.km) : f.mesafeKm} onChange={(e) => setF({ ...f, mesafeKm: e.target.value })} /></div>
      <div><label htmlFor="sy-ut">Tahmini Ulaşım Tutarı (EUR)</label><input id="sy-ut" inputMode="decimal" value={f.ulasimTahminiEur} onChange={(e) => setF({ ...f, ulasimTahminiEur: e.target.value })} /></div>
      <div><label htmlFor="sy-n">Konaklama (Gece)</label><input id="sy-n" inputMode="numeric" value={f.konaklamaGece} onChange={(e) => setF({ ...f, konaklamaGece: e.target.value })} /></div></div>
      <label htmlFor="sy-r">Gerekçe (Dosya, Görev)</label><textarea id="sy-r" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <OnayaGonder rol={adina ? 'CEO' : 'Birim Amiri'} className="btn kucuk" disabled={!f.cikis.trim() || !f.varis.trim() || !f.gidis || !f.donus || !f.ulasim || !f.gerekce.trim()} onClick={gonder}>Talebi Onaya Gönder</OnayaGonder></div>
  </details>);
}

/** EKS-10: İdari İşler Uzmanının Bekleyen Talepler listesinde rezervasyon işlemleri aynı ayrıntıdan yapılır. */
export { Ayrinti as SeyahatAyrinti };
