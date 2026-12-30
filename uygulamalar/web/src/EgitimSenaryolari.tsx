import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { istek } from './api';
import { Bos } from './Bos';
import { Bolum } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { ZenginSecim } from './ZenginSecim';

type S = { kod: string; ad: string; ozet: string; sure_dk: number; adim: number; roller: string[]; en_iyi: number | null; basarili: boolean; suren: string | null; zorunlu: boolean };
type L = { ortam: string; kapiAcik: boolean; kapi: number; zorunluBasarili: number; basarili: number; rollerim: string[]; senaryolar: S[] };
type A = { no: number; toplam: number; rol: string; durum: string; soru: string; puan: number; secenekler: string[] };
type D = { deneme: string; ad: string; dosya: Record<string, string>; sureDk: number; baslangic: string; puan: number; durdurma: number; adim: A | null };
type C = { dogru: boolean; durduruldu: boolean; sistemMesaji: string | null; dogruCevap: string | null; aciklama: string; puan: number; durdurma: number; adim: A | null; sonuc: null | { durum: string; puan: number; azami: number; sureSn: number; sureAsildi: boolean } };

const dk = (sn: number) => `${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')}`;

/** YG-1398, YG-1399, YG-1400: puanlı ve süreli eğitim senaryoları; rol değiştirerek sanal dosyada oynanır, engellenecek işlemde sistem durdurur, senaryo sıfırlanabilir. Canlı ortamda görünmez. */
export function EgitimSenaryolari() {
  const [l, setL] = useState<L | null>(null); const [d, setD] = useState<D | null>(null); const [c, setC] = useState<C | null>(null); const [m, setM] = useState(''); const [an, setAn] = useState(Date.now());
  // SIM-1: süzgeçler (Rolüme Uygun varsayılan), arama, durum ve kademeli gösterim
  const [kapsam, setKapsam] = useState<'zorunlu' | 'benim' | 'tum'>('zorunlu'); const [rolS, setRolS] = useState(''); const [ara, setAra] = useState(''); const [durumS, setDurumS] = useState(''); const [adet, setAdet] = useState(24);
  const yk = () => istek<L>('/egitim/senaryolar').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  useEffect(() => { if (!d) return; const t = setInterval(() => setAn(Date.now()), 1000); return () => clearInterval(t); }, [d]);
  if (!l) return null;
  const basla = (kod: string) => void istek<D>(`/egitim/senaryo/${kod}/basla`, {}).then((x) => { setD(x); setC(null); setM(''); }).catch((e) => setM(e.message));
  const sifirla = (kod: string) => void istek(`/egitim/senaryo/${kod}/sifirla`, {}).then(() => { setD(null); setC(null); setM('Senaryo sıfırlandı.'); return yk(); }).catch((e) => setM(e.message));
  const cevap = (secim: number) => d && void istek<C>(`/egitim/deneme/${d.deneme}/cevap`, { secim }).then((x) => { setC(x); setD({ ...d, puan: x.puan, durdurma: x.durdurma }); if (x.sonuc) void yk(); }).catch((e) => setM(e.message));
  const kod = (ad: string) => l.senaryolar.find((x) => x.ad === ad)?.kod ?? '';
  if (d) {
    const gecen = Math.max(0, Math.round((an - new Date(d.baslangic).getTime()) / 1000));
    const a = c ? c.adim : d.adim;
    return <><Bolum b="Eğitim Senaryosu" ad={`Eğitim Senaryosu · ${d.ad}`} />{m && <div className="not" role="status">{m}</div>}
      <p className="ince">Dosya {d.dosya.no} · {d.dosya.yat} · {d.dosya.olay}</p>
      <p>Puan: <b>{d.puan}</b> · Sistemin durdurduğu adım: <b>{d.durdurma}</b> · Süre: <b className={gecen > d.sureDk * 60 ? 'kirmizi' : ''}>{dk(gecen)}</b> / {d.sureDk}:00</p>
      {c && <div className={c.dogru ? 'not' : 'hata'} role="status">
        {c.durduruldu && <p><b>Sistem durdurdu:</b> {c.sistemMesaji}</p>}
        <p><b>{c.dogru ? 'Doğru.' : 'Yanlış.'}</b> {c.aciklama}</p>
        {!c.dogru && c.dogruCevap && <p>Doğru adım: {c.dogruCevap}</p>}
      </div>}
      {c?.sonuc ? <div className="kart"><p><b>Sonuç: {c.sonuc.durum}</b> · {c.sonuc.puan} / {c.sonuc.azami} puan · {dk(c.sonuc.sureSn)}{c.sonuc.sureAsildi ? ' (süre aşıldı)' : ''}</p>
          <button className="btn2" onClick={() => { setD(null); setC(null); }}>Senaryolara Dön</button></div>
        : a && <div className="kart">
          <p className="ince">Adım {a.no} / {a.toplam} · Rolünüz: <b className="koyu">{a.rol}</b></p>
          <p>{a.durum}</p><p><b>{a.soru}</b></p>
          <div className="sn-secenekler">{a.secenekler.map((x, n) => <button key={n} type="button" className="sn-secenek" onClick={() => cevap(n)}><span className="sn-harf">{String.fromCharCode(65 + n)}</span>{x}</button>)}</div>
        </div>}
      {!c?.sonuc && <p><button className="btn2 hayir kucuk" onClick={() => sifirla(kod(d.ad))}>Senaryoyu Sıfırla</button> <button className="btn2 kucuk ertele" onClick={() => { setD(null); setC(null); }}>Ara Ver</button></p>}
    </>;
  }
  return <><Bolum b="Eğitim Senaryoları" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 11.12.2026: başlangıç hedefi ilerleme çubuğu ve senaryo kartları */}
    {/* SIM-K1 (CEO 15.12.2026): hedef tek sayı değil; rolünüzün ana rol olduğu senaryoların tamamı */}
    {l.kapi > 0 && <div className="sn-hedef">{/* CEO 15.12.2026: hedef kutusu; roller rozet, sayılar gösterge, açıklama kısa */}
      <div className="sn-hedef-ust"><b>Başlangıç Hedefi</b><span>{l.kapi} zorunlu senaryoyu başarıyla tamamladığınızda gerçek çalışmaya geçersiniz{l.kapiAcik ? '; tamamlanmadan ilk gerçek dosyaya atanamazsınız' : ''}.</span></div>
      <div className="sn-hedef-roller"><span className="sn-et">{l.rollerim.length > 1 ? 'Rolleriniz' : 'Rolünüz'}</span><span className="ye-rozetler">{l.rollerim.map((r) => <em key={r} className="rozet lac">{r}</em>)}</span></div>
      <div className="kpi-satiri sn-kpi"><div className="kpi"><div className="kpi-et">Zorunlu Senaryo</div><div className="kpi-deger">{l.kapi}</div></div><div className="kpi kpi-yesil"><div className="kpi-et">Tamamlanan</div><div className="kpi-deger">{l.zorunluBasarili}</div></div><div className="kpi kpi-sari"><div className="kpi-et">Kalan</div><div className="kpi-deger">{Math.max(0, l.kapi - l.zorunluBasarili)}</div></div></div>
      <div className="sn-hedef-cubuk"><span style={{ width: `${Math.min(100, (l.zorunluBasarili / l.kapi) * 100)}%` }} className={l.zorunluBasarili >= l.kapi ? 'tamam' : ''} /></div><div className="sn-hedef-sayi"><b>{l.zorunluBasarili} / {l.kapi}</b> Tamamlandı{l.zorunluBasarili >= l.kapi ? ' · Gerçek Çalışmaya Hazırsınız' : ` · Kalan Süre Yaklaşık ${Math.ceil(l.senaryolar.filter((x) => x.zorunlu && !x.basarili).reduce((t, x) => t + x.sure_dk, 0) / 60)} Saat`}</div></div>}
    <RolZorunlu />
    {(() => { const tumRoller = [...new Set(l.senaryolar.flatMap((x) => x.roller))].sort((a, c) => a.localeCompare(c, 'tr')); const benimVar = l.senaryolar.some((x) => x.roller.some((r) => l.rollerim.includes(r)));
      return <div className="sn-suzgec">
        {benimVar && <div className="bd-suzgec" role="tablist">{([...(l.kapi > 0 ? [['zorunlu', 'Zorunlu Senaryolarım']] as const : []), ['benim', 'Rolüme Uygun'], ['tum', 'Tüm Senaryolar']] as const).map(([k, e]) => <button key={k} type="button" role="tab" aria-selected={kapsam === k} className={kapsam === k ? 'cs-oge secili' : 'cs-oge'} onClick={() => { setKapsam(k); setAdet(24); }}>{e}</button>)}</div>}
        <select aria-label="Rol" value={rolS} onChange={(e) => { setRolS(e.target.value); setAdet(24); }}><option value="">Tüm Roller</option>{tumRoller.map((r) => <option key={r} value={r}>{r}</option>)}</select>
        <select aria-label="Durum" value={durumS} onChange={(e) => { setDurumS(e.target.value); setAdet(24); }}><option value="">Tüm Durumlar</option><option>Başlanmadı</option><option>Sürüyor</option><option>Geçti</option></select>
        <input type="search" placeholder="Senaryo Ara" value={ara} onChange={(e) => { setAra(e.target.value); setAdet(24); }} />
      </div>; })()}
    {(() => { const benimVar = l.senaryolar.some((x) => x.roller.some((r) => l.rollerim.includes(r))); const q = ara.trim().toLocaleLowerCase('tr');
      const g = l.senaryolar.filter((x) => (kapsam === 'zorunlu' && l.kapi > 0 ? x.zorunlu : kapsam === 'tum' || !benimVar || x.roller.some((r) => l.rollerim.includes(r))) && (!rolS || x.roller.includes(rolS))
        && (!durumS || (durumS === 'Geçti' ? x.basarili : durumS === 'Sürüyor' ? Boolean(x.suren) && !x.basarili : !x.basarili && !x.suren))
        && (!q || `${x.ad} ${x.ozet}`.toLocaleLowerCase('tr').includes(q)));
      return <><p className="ince">{g.length} Senaryo</p>
      {g.length === 0 && <Bos m="Süzgece uyan senaryo bulunmamaktadır." adim="Rol, durum veya arama süzgecini değiştiriniz ya da Tüm Senaryolar seçeneğine geçiniz." />}
    <div className="sn-kartlar">{g.slice(0, adet).map((x) => <div key={x.kod} className={`sn-kart${x.basarili ? ' gecti' : x.suren ? ' suruyor' : ''}`}>
      <div className="sn-ust"><b>{x.ad}</b><span>{x.zorunlu && <span className="rozet kirmizi">Zorunlu</span>} <span className={`rozet ${x.basarili ? 'yesil' : x.suren ? 'sari' : 'gri'}`}>{x.basarili ? 'Geçti' : x.suren ? 'Sürüyor' : 'Başlanmadı'}</span></span></div>
      <div className="sn-ozet">{x.ozet}</div>
      <div className="sn-bilgi"><span><i>Adım</i>{x.adim}</span><span><i>Süre</i>{x.sure_dk} dk</span><span><i>En İyi</i>{x.en_iyi != null ? `%${x.en_iyi}` : '—'}</span></div>
      <div className="sn-roller">{x.roller.map((r) => <span key={r} className={`rozet ${l.rollerim.includes(r) ? 'lac' : 'gri'}`}>{r}</span>)}</div>
      <div className="dugmeler"><button className="btn2 kucuk btn-olumlu" onClick={() => basla(x.kod)}>{x.suren ? 'Devam Et' : 'Başla'}</button>{x.suren && <button className="btn2 kucuk" onClick={() => sifirla(x.kod)}>Sıfırla</button>}</div>
    </div>)}</div>
      {g.length > adet && <div className="dugmeler orta"><button className="btn2 kucuk" onClick={() => setAdet(adet + 24)}>Daha Fazla Göster ({g.length - adet})</button></div>}</>; })()}</>;
}

/** SIM-K1: rollere göre zorunlu senaryo sayısı ve toplam süresi; yeni personelin hazırlık süresini planlamaya yarar. */
function RolZorunlu() {
  const [l, setL] = useState<{ rol: string; adet: number; sureDk: number; senaryolar: { kod: string; ad: string }[] }[] | null>(null);
  return <details className="ozet" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !l) void istek<NonNullable<typeof l>>('/egitim/rol-zorunlu').then(setL).catch(() => setL([])); }}>
    <summary><b>Rollere Göre Zorunlu Senaryolar</b></summary>
    <p className="not">Her senaryonun ana rolü, o senaryoda en çok adımı yanıtlayan roldür. Bir rolün zorunlu senaryoları ana rolü olduğu senaryolardır; ikiz görevli personel tüm rollerinin zorunlu senaryolarını tamamlar. Yeni senaryo eklendikçe liste kendiliğinden güncellenir.</p>
    {l && (l.length === 0 ? <Bos m="Rol bilgisi alınamadı." adim="Sayfayı yenileyip tekrar açınız." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Rol</th><th className="tutar">Zorunlu Senaryo</th><th className="tutar">Toplam Süre</th><th>Senaryolar</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.rol}><td>{x.rol}</td><td className="tutar">{x.adet}</td><td className="tutar">{(x.sureDk / 60).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} Saat</td><td><details><summary>{x.adet} Senaryoyu Göster</summary><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Senaryo</th></tr></thead><tbody>{x.senaryolar.map((s) => <tr key={s.kod}><td data-ad="Kod" className="sut-dar"><b>{s.kod}</b></td><td data-ad="Senaryo">{s.ad}</td></tr>)}</tbody></STablo></div></details></td></tr>)}</tbody></STablo></div>)}
  </details>;
}

type OtL = { egitmen: boolean; oturumlar: { kimlik: string; ad: string; durum: string; adim: number; toplam: number; baslangic: string; kuran: string; benim: boolean; katilimcilar: string | null }[]; senaryolar: { kod: string; ad: string; roller: string[] }[]; personel: { kimlik: string; ad_soyad: string }[] };
type Ot = { kimlik: string; ad: string; dosya: Record<string, string>; sureDk: number; durum: string; baslangic: string; kuran: string; benimOturumum: boolean;
  katilimcilar: { rol: string; ad: string; ben: boolean; puan: number; azami: number; gecti: boolean | null }[]; adim: A | null; siraBende: boolean; siradaki: { rol: string; ad: string } | null;
  gecmis: { adim: number; rol: string; ad_soyad: string; soru: string; secim: string; dogru: boolean; durduruldu: boolean; dogruCevap: string | null; aciklama: string; sistemMesaji: string | null }[] };
const DURUM_RENK: Record<string, string> = { 'Sürüyor': 'sari', 'Tamamlandı': 'yesil' };

/** SIM-2 (CEO 11.12.2026): çoklu simülasyon. Eğitmen senaryodaki her rolü bir personele atar; sıra kimdeyse o yanıtlar, diğerleri akışı canlı izler. */
export function CokluSimulasyon() {
  const [l, setL] = useState<OtL | null>(null); const [ac, setAc] = useState<string | null>(null); const [ot, setOt] = useState<Ot | null>(null); const [m, setM] = useState('');
  const [kur, setKur] = useState(false); const [sn, setSn] = useState(''); const [at, setAt] = useState<Record<string, string>>({});
  const yk = () => istek<OtL>('/egitim/oturumlar').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  useEffect(() => {
    if (!ac) { setOt(null); return; }
    const al = () => void istek<Ot>(`/egitim/oturum/${ac}`).then(setOt).catch((e) => setM(e.message));
    al(); const t = setInterval(al, 3000); return () => clearInterval(t); // canlı izleme
  }, [ac]);
  if (!l) return null;
  const secili = l.senaryolar.find((x) => x.kod === sn);
  const kurGonder = () => void istek<{ kimlik: string }>('/egitim/oturum', { senaryo: sn, atamalar: at }).then((r) => { setKur(false); setSn(''); setAt({}); setM('Oturum kuruldu; katılımcılara bildirim gönderildi.'); setAc(r.kimlik); void yk(); }).catch((e) => setM(e.message));
  const cevap = (secim: number) => ot && void istek(`/egitim/oturum/${ot.kimlik}/cevap`, { secim }).then(() => istek<Ot>(`/egitim/oturum/${ot.kimlik}`).then(setOt)).then(() => yk()).catch((e) => setM(e.message));
  const iptal = (id: string) => void istek(`/egitim/oturum/${id}/iptal`, {}).then(() => { setM('Oturum iptal edildi.'); setAc(null); void yk(); }).catch((e) => setM(e.message));

  if (ot) {
    const son = ot.gecmis[ot.gecmis.length - 1];
    return <><Bolum b="Çoklu Simülasyon Oturumu" ad={`Çoklu Simülasyon · ${ot.ad}`} />{m && <div className="not" role="status">{m}</div>}
      <p className="ince">Dosya {ot.dosya.no} · {ot.dosya.yat} · {ot.dosya.olay} · Eğitmen: {ot.kuran}</p>
      <div className="cs-katilim">{ot.katilimcilar.map((k) => <div key={k.rol} className={`cs-kisi${ot.siradaki?.rol === k.rol ? ' sira' : ''}${k.ben ? ' ben' : ''}`}>
        <span className="cs-rol">{k.rol}</span><b>{k.ad}{k.ben ? ' (Siz)' : ''}</b>
        <span className="cs-puan">{k.puan} / {k.azami} Puan{k.gecti != null && <span className={`rozet ${k.gecti ? 'yesil' : 'kirmizi'}`}>{k.gecti ? 'Geçti' : 'Kaldı'}</span>}</span></div>)}</div>
      {son && <div className={son.dogru ? 'not' : 'hata'} role="status"><p><b>Adım {son.adim} · {son.rol} ({son.ad_soyad}):</b> {son.secim}</p>
        {son.sistemMesaji && <p><b>Sistem Durdurdu:</b> {son.sistemMesaji}</p>}<p><b>{son.dogru ? 'Doğru.' : 'Yanlış.'}</b> {son.aciklama}</p>{!son.dogru && son.dogruCevap && <p>Doğru Adım: {son.dogruCevap}</p>}</div>}
      {ot.durum === 'Sürüyor' && ot.adim && <div className="kart">
        <p className="ince">Adım {ot.adim.no} / {ot.adim.toplam} · Sıradaki Rol: <b className="koyu">{ot.adim.rol}</b> ({ot.siradaki?.ad})</p>
        <p>{ot.adim.durum}</p><p><b>{ot.adim.soru}</b></p>
        {ot.siraBende ? <div className="sn-secenekler">{ot.adim.secenekler.map((x, n) => <button key={n} type="button" className="sn-secenek" onClick={() => cevap(n)}><span className="sn-harf">{String.fromCharCode(65 + n)}</span>{x}</button>)}</div>
          : <div className="cs-bekle">Sıra {ot.siradaki?.ad} kişisinde; yanıtladığında akış burada kendiliğinden ilerler.</div>}
      </div>}
      {ot.durum !== 'Sürüyor' && <div className="kart"><p><b>Oturum {ot.durum}.</b> {ot.durum === 'Tamamlandı' ? 'Kendi adımlarında geçme oranını tutturan katılımcılara başarı kaydı yazıldı.' : ''}</p></div>}
      <div className="dugmeler"><button className="btn2 kucuk" onClick={() => setAc(null)}>Oturumlara Dön</button>{ot.benimOturumum && ot.durum === 'Sürüyor' && <button className="btn2 hayir kucuk" onClick={() => iptal(ot.kimlik)}>Oturumu İptal Et</button>}</div>
    </>;
  }
  return <><Bolum b="Çoklu Simülasyon" />{m && <div className="not" role="status">{m}</div>}
    
    {l.egitmen && !kur && <div className="dugmeler"><button className="btn kucuk" onClick={() => setKur(true)}>Yeni Oturum Kur</button></div>}
    {kur && <div className="form-kutu"><div className="alt-baslik">Yeni Çoklu Simülasyon</div>
      <div className="zs-alan"><label htmlFor="cs-sn">Senaryo <span className="zorunlu">*</span></label><ZenginSecim id="cs-sn" deger={sn} sec={(d) => { setSn(d); setAt({}); }} secenekler={l.senaryolar.filter((x) => x.roller.length > 1).map((x) => ({ deger: x.kod, ad: x.ad, etiketler: x.roller }))} /></div>
      {secili && <div className="form-iki">{secili.roller.map((r) => <label key={r}>{r} <span className="zorunlu">*</span><select value={at[r] ?? ''} onChange={(e) => setAt({ ...at, [r]: e.target.value })}><option value="">Seçiniz</option>{l.personel.map((p) => <option key={p.kimlik} value={p.kimlik}>{p.ad_soyad}</option>)}</select></label>)}</div>}
      <div className="dugmeler sag"><button className="btn2 kucuk" onClick={() => setKur(false)}>Vazgeç</button><button className="btn kucuk" disabled={!secili || secili.roller.some((r) => !at[r])} onClick={kurGonder}>Oturumu Kur</button></div></div>}
    {l.oturumlar.length === 0 ? <Bos m="Katıldığınız çoklu simülasyon oturumu bulunmamaktadır." adim={l.egitmen ? 'Yeni Oturum Kur düğmesiyle senaryo seçip rolleri personele atayınız.' : 'Eğitmeniniz sizi bir oturuma atadığında bildirim alırsınız ve oturum burada görünür.'} />
      : <div className="sn-kartlar">{l.oturumlar.map((x) => <div key={x.kimlik} className={`sn-kart${x.durum === 'Tamamlandı' ? ' gecti' : x.durum === 'Sürüyor' ? ' suruyor' : ''}`}>
        <div className="sn-ust"><b>{x.ad}</b><span className={`rozet ${DURUM_RENK[x.durum] ?? durumRenk(x.durum)}`}>{x.durum}</span>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</div>
        <div className="sn-ozet">Katılımcılar: {x.katilimcilar ?? '—'}</div>
        <div className="sn-bilgi"><span><i>Adım</i>{Math.min(x.adim, x.toplam)} / {x.toplam}</span><span><i>Eğitmen</i>{x.kuran}</span><span><i>Başlangıç</i>{new Date(x.baslangic).toLocaleDateString('tr-TR')}</span></div>
        <div className="dugmeler"><button className="btn2 kucuk btn-olumlu" onClick={() => { setM(''); setAc(x.kimlik); }}>{x.durum === 'Sürüyor' ? 'Oturuma Katıl' : 'Sonucu Gör'}</button></div></div>)}</div>}
  </>;
}
