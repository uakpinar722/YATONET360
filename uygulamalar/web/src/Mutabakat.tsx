import { useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Talimat } from './BolumAciklama';

const eur = (x: number) => `${x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
type Hesap = { hesap_turu: string; anahtar: string; ad: string; bakiye: number; mutabakat: { karsiBakiye: number; fark: number; farkSinifi: string | null; aciklama: string | null; zaman: string } | null };

/** YG-917: aylık mutabakat (banka, kasa, cari); fark varsa sınıflandırılır. */
export function AylikMutabakat() {
  const onceki = new Date(Date.now() + 3 * 3_600_000); onceki.setUTCDate(1); onceki.setUTCMonth(onceki.getUTCMonth() - 1); // DNT-97: önceki ay İstanbul takvimiyle
  const [donem, setDonem] = useState(onceki.toISOString().slice(0, 7));
  const [v, setV] = useState<{ siniflar: string[]; hesaplar: Hesap[] } | null>(null); const [f, setF] = useState<Record<string, { karsi: string; sinif: string; aciklama: string }>>({}); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>(`/on-muhasebe/mutabakat?donem=${donem}`).then(setV).catch(() => setV(null));
  useEffect(yk, [donem]);
  const [giris, setGiris] = useState(false); // ONM-1: mutabakatı Muhasebe ve Finans Uzmanı girer; diğer roller izler
  useEffect(() => { void istek<{ giris: boolean }>('/on-muhasebe/yetki').then((r) => setGiris(r.giris)).catch(() => setGiris(false)); }, []);
  const { gorunen, tumu } = useIlkOn(v?.hesaplar); // EKS-6: ilk 10 hesap
  if (!v) return null;
  const kaydet = (h: Hesap) => { const x = f[h.anahtar] ?? { karsi: '', sinif: '', aciklama: '' };
    void istek<{ fark: number }>('/on-muhasebe/mutabakat', { donem, hesapTuru: h.hesap_turu, anahtar: h.anahtar, karsiBakiye: sayiOku(x.karsi), farkSinifi: x.sinif || undefined, aciklama: x.aciklama || undefined })
      .then((r) => { setM(r.fark ? `Mutabakat kaydedildi; fark ${eur(r.fark)} sınıflandırıldı.` : 'Mutabakat kaydedildi; fark yok.'); yk(); }).catch((e) => setM(e.message)); };
  return (
    <details><summary><span className="oz-bas">Aylık Mutabakat</span><span className="oz-ek">{v.hesaplar.filter((h) => h.mutabakat).length}/{v.hesaplar.length}</span></summary><Talimat b="Aylık Mutabakat" />
      <label htmlFor="mt-d">Dönem</label><input id="mt-d" type="month" value={donem} onChange={(e) => setDonem(e.target.value)} />
      {m && <div className="not" role="status">{m}</div>}
      <div className="ozet">{v.hesaplar.length === 0 ? <>Bu dönemde hareket gören hesap bulunmamaktadır.<div className="ilk-adim">İlk adım: Banka, kasa veya cari hareketlerini Ön Muhasebe'den girdikten sonra ay kapanınca mutabakatı yapınız.</div></> : gorunen.map((h) => {
        const x = f[h.anahtar] ?? { karsi: '', sinif: '', aciklama: '' }; const set = (y: Partial<typeof x>) => setF({ ...f, [h.anahtar]: { ...x, ...y } });
        return <div key={`${h.hesap_turu}|${h.anahtar}`}><strong>{h.hesap_turu}</strong> · {h.ad} · Sistem: {eur(h.bakiye)}
          {h.mutabakat ? ` · Karşı: ${eur(h.mutabakat.karsiBakiye)} · Fark: ${eur(h.mutabakat.fark)}${h.mutabakat.farkSinifi ? ` (${h.mutabakat.farkSinifi})` : ''} · Tamamlandı` : !giris ? ' · Mutabakat Bekleniyor' : <>
            <label htmlFor={`mt-k-${h.anahtar}`}>Karşı Bakiye (EUR)</label><input id={`mt-k-${h.anahtar}`} value={x.karsi} onChange={(e) => set({ karsi: e.target.value })} />
            <label htmlFor={`mt-s-${h.anahtar}`}>Fark Sınıfı</label><select id={`mt-s-${h.anahtar}`} value={x.sinif} onChange={(e) => set({ sinif: e.target.value })}><option value="">Fark yok</option>{v.siniflar.map((s) => <option key={s}>{s}</option>)}</select>
            <label htmlFor={`mt-a-${h.anahtar}`}>Açıklama</label><input id={`mt-a-${h.anahtar}`} value={x.aciklama} onChange={(e) => set({ aciklama: e.target.value })} />
            <button type="button" className="btn2 kucuk birincil" disabled={!x.karsi.trim()} onClick={() => kaydet(h)}>Mutabakatı Kaydet</button></>}
        </div>; })}{tumu}</div>
    </details>
  );
}

/** YG-443: sigortalı dosyada Ek-2/Ek-3 onay yetkilisinin dosyaya aktarılmış e-postasıyla teslim onayı. */
export function TeslimKurumsalEposta({ id, yenile }: { id: string; yenile?: () => void }) {
  const [l, setL] = useState<{ kimlik: string; gonderen: string; konu: string | null; alinma_zamani: string }[]>([]); const [s, setS] = useState(''); const [m, setM] = useState('');
  useEffect(() => void istek<typeof l>(`/dosya/${id}/epostalar`).then(setL).catch(() => setL([])), [id]);
  if (l.length === 0) return null;
  return (
    <div>
      <label htmlFor={`tke-${id}`}>Kurumsal E-postayla Teslim Onayı (Sigorta Şirketinin Onay Adresi)</label>
      <select id={`tke-${id}`} value={s} onChange={(e) => setS(e.target.value)}><option value="">Dosyaya aktarılmış e-postayı seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.gonderen} · {x.konu ?? '(konusuz)'}</option>)}</select>
      <button type="button" className="btn2 kucuk evet" disabled={!s} onClick={() => void istek(`/dosya/${id}/teslim-kurumsal-eposta`, { eposta: s }).then(() => { setM('Teslim, sigortanın kurumsal e-posta onayıyla kaydedildi.'); yenile?.(); }).catch((e) => setM(e.message))}>Teslim Onayı Olarak Kaydet</button>
      {m && <div className="not" role="status">{m}</div>}
    </div>
  );
}
