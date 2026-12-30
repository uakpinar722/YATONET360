import { useEffect, useState, Fragment } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { Bos } from './Bos';
import { Bolum, Talimat, SoruIpucu } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type S = { kaynakTuru: string; varlik: string; alan: string; teknik: string; tip: string; zorunlu: string; liste: string; sinif: string; kisisel: string; saklama: string; kaliteEsigi: string; paylasim: string };
type C = { teknik: string; tanimlar: { tip: string; varliklar: string[] }[] };
type Oz = { belge: number; belgeVarlik: number; sema: number; semaTablo: number; celiskiYetkisi: boolean };
const sayi = (n: number) => n.toLocaleString('tr-TR');
/** YG-1243: ortak veri sözlüğü araması. CEO 15.12.2026: belge sözlüğü ve yazılımın veritabanı şeması birlikte aranır; sonuç tabloda, kaynak rozette. */
export function VeriSozlugu() {
  const [q, setQ] = useState(''); const [kaynak, setKaynak] = useState(''); const [v, setV] = useState<{ toplam: number; belge: number; sema: number; satirlar: S[] } | null>(null); const [m, setM] = useState(''); const [c, setC] = useState<C[] | null>(null);
  const [oz, setOz] = useState<Oz | null>(null);
  useEffect(() => { void istek<Oz>('/veri-sozlugu/ozet').then(setOz).catch(() => setOz(null)); }, []);
  const ara = () => void istek<NonNullable<typeof v>>(`/veri-sozlugu?q=${encodeURIComponent(q)}${kaynak ? `&kaynak=${encodeURIComponent(kaynak)}` : ''}`).then((x) => { setV(x); setM(''); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Veri Sözlüğü</span>{oz && <span className="oz-ek">{sayi(oz.belge + oz.sema)} alan</span>}</summary><Talimat b="Veri Sözlüğü" />{m && <div className="not" role="alert">{m}</div>}
    {oz && <div className="kpi-satiri">
      <div className="kpi"><div className="kpi-et">Belge Sözlüğü</div><div className="kpi-deger">{sayi(oz.belge)}</div><div className="kpi-alt">{sayi(oz.belgeVarlik)} varlık · LGM-2026-014 ve belge kataloğu</div></div>
      <div className="kpi kpi-brz"><div className="kpi-et">Sistem Şeması</div><div className="kpi-deger">{sayi(oz.sema)}</div><div className="kpi-alt">{sayi(oz.semaTablo)} tablo · YATONET 360 yazılımında tanımlanan alanlar</div></div>
    </div>}
    <div className="form-kutu"><div className="fk-baslik">Sözlükte Ara</div>
      <div className="vs-ara">
        <div><label htmlFor="vs-q">Alan, Teknik Ad veya Varlık</label><input id="vs-q" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim().length >= 2) ara(); }} /></div>
        <div><label htmlFor="vs-k">Kaynak</label><select id="vs-k" value={kaynak} onChange={(e) => setKaynak(e.target.value)}><option value="">Tümü</option><option>Belge Sözlüğü</option><option>Sistem Şeması</option></select></div>
        <button className="btn2 kucuk btn-olumlu" disabled={q.trim().length < 2} onClick={ara}>Ara</button>
      </div></div>
    {v && (v.toplam === 0 ? <Bos m="Aramaya uyan alan bulunmamaktadır." adim="Alanın Türkçe adını veya teknik adını (ör. dosya_no) en az iki harfle yazınız." />
      : <><p className="ince">{sayi(v.toplam)} alan bulundu · Belge Sözlüğü {sayi(v.belge)} · Sistem Şeması {sayi(v.sema)}{v.toplam > v.satirlar.length ? ` · ilk ${v.satirlar.length} gösteriliyor, aramayı daraltınız` : ''}</p>
        <div className="tablo"><STablo className="kartli vs-tablo"><thead><tr><th className="sut-dar">Kaynak</th><th>Varlık</th><th>Alan</th><th className="sut-dar">Tip</th><th className="sut-dar">Zorunluluk</th><th className="sut-dar">Sınıf</th><th className="sut-dar">Kişisel Veri</th><th className="sut-dar">Saklama</th><th>Kural</th></tr></thead>
          <tbody>{v.satirlar.map((x) => <tr key={`${x.kaynakTuru}:${x.varlik}:${x.teknik}:${x.alan}`}>
            <td data-ad="Kaynak" className="sut-dar"><em className={`rozet ${x.kaynakTuru === 'Sistem Şeması' ? 'brz' : 'lac'}`}>{x.kaynakTuru}</em></td>
            <td data-ad="Varlık">{x.varlik}</td>
            <td data-ad="Alan"><b>{x.alan}</b>{x.teknik && x.teknik !== x.alan && <div className="not">{x.teknik}</div>}{x.liste && <div className="not">{x.liste}</div>}</td>
            <td data-ad="Tip" className="sut-dar">{x.tip || '—'}</td>
            <td data-ad="Zorunluluk" className="sut-dar">{x.zorunlu || '—'}</td>
            <td data-ad="Sınıf" className="sut-dar">{x.sinif && x.sinif !== 'Belirlenmedi' ? <em className="rozet gri">{x.sinif}</em> : <em className="rozet sari">Belirlenmedi</em>}</td>
            <td data-ad="Kişisel Veri" className="sut-dar">{x.kisisel.startsWith('Evet') || x.kisisel === 'Özel nitelikli' ? <em className={`rozet ${x.kisisel === 'Özel nitelikli' ? 'kirmizi' : 'sari'}`}>{x.kisisel}</em> : x.kisisel || '—'}</td>
            <td data-ad="Saklama" className="sut-dar">{x.saklama || '—'}</td>
            <td data-ad="Kural"><Aciklama>{`Kalite: ${ay(x.kaliteEsigi)}`}</Aciklama><Aciklama>{`Paylaşım: ${ay(x.paylasim)}`}</Aciklama></td>
          </tr>)}</tbody></STablo></div></>)}
    {oz?.celiskiYetkisi && <div className="dugmeler"><button className="btn2 kucuk" onClick={() => void istek<C[]>('/veri-sozlugu/celiskiler').then(setC).catch((e) => setM(e.message))}>Çelişkili Tanımları Göster</button></div>}
    {c && (c.length === 0 ? <Bos m="Çelişkili tanım bulunmamaktadır." adim="Aynı teknik ad farklı tiple tanımlanınca burada listelenir." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Teknik Ad</th><th>Farklı Tanımlar</th></tr></thead>
        <tbody>{c.map((x) => <tr key={x.teknik}><td data-ad="Teknik Ad"><b>{x.teknik}</b></td><td data-ad="Farklı Tanımlar">{x.tanimlar.map((t) => <span key={t.tip}><em className="rozet gri">{t.tip} · {t.varliklar.length} Varlık</em><SoruIpucu metin={t.varliklar.join(', ')} /></span>)}</td></tr>)}</tbody></STablo></div>)}</details>;
}

type E = { varlik: string; alanSayisi: number; ozelNitelikli: number; saklama: string[]; ilgiliKisi: string | null; kategori: string | null; amac: string | null; hukuki: string | null; alici: string | null; tedbir: string | null; tamam: boolean };
const ALAN = [['ilgiliKisi', 'İlgili Kişi Grubu'], ['kategori', 'Veri Kategorisi'], ['amac', 'İşleme Amacı'], ['hukuki', 'Hukuki Sebep'], ['alici', 'Alıcı'], ['tedbir', 'Güvenlik Tedbiri']] as const;
/** VE-1 (CEO 25.12.2026): saklama süresindeki iç belge atfı (KVKK-07 ¶29-31 gibi) ekranda gösterilmez. */
const saklamaYaz = (x: string) => x.replace(/;?\s*[A-ZÇĞİÖŞÜ]+-\d+\s*¶[^;)]*/g, '').replace(/\(\s*\)/g, '').trim();
/** YG-1179: kişisel veri envanteri; Hukuk tamamlar. */
export function VeriEnvanteri() {
  const [l, setL] = useState<E[] | null>(null); const [s, setS] = useState(''); const [f, setF] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<E[]>('/veri-envanteri').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const sec = l.find((x) => x.varlik === s);
  return <details><summary><span className="oz-bas">Kişisel Veri Envanteri</span><span className="oz-ek">{l.filter((x) => x.tamam).length} / {l.length}</span></summary><Talimat b="Kişisel Veri Envanteri" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="ve-v">Varlık</label><select id="ve-v" value={s} onChange={(e) => { const x = l.find((z) => z.varlik === e.target.value); setS(e.target.value); setF({ ilgiliKisi: x?.ilgiliKisi ?? '', kategori: x?.kategori ?? '', amac: x?.amac ?? '', hukuki: x?.hukuki ?? '', alici: x?.alici ?? '', tedbir: x?.tedbir ?? '' }); }}><option value="">Seçiniz</option>{l.map((x) => <option key={x.varlik} value={x.varlik}>{x.tamam ? '' : '• '}{x.varlik}</option>)}</select>
    {sec && <><dl className="ozet ve-ozet"><dt>Kişisel Alan Sayısı</dt><dd>{sec.alanSayisi}{sec.ozelNitelikli ? ` · ${sec.ozelNitelikli} özel nitelikli` : ''}</dd><dt>Saklama Süresi</dt><dd>{sec.saklama.length ? sec.saklama.map(saklamaYaz).join(' · ') : '—'}</dd></dl>{ALAN.map(([k, et]) => <span key={k}><label htmlFor={`ve-${k}`}>{et}</label><input id={`ve-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}<button className="btn2 kucuk birincil" onClick={() => void istek('/veri-envanteri', { varlik: s, ...f }).then(() => { setM('Envanter kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></>}</details>;
}

type P = { kimlik: string; problem_no: string; kaynak: string; baslik: string; hedef_tarih: string; durum: string; sorumlu: string };
type B = { kimlik: string; bulgu_no: string; kosul: string; kok_neden: string; hedef_tarih: string; durum: string; sorumlu: string; iliskili: number };
type V = { problemler: P[]; bulgular: B[]; kisiler: { kimlik: string; ad_soyad: string }[] };
/** YG-1286, YG-1293: problem kaydı ve sistem denetimi bulguları. */
export function ProblemBulgu() {
  const [ac, setAc] = useState<Record<string, string>>({}); // CEO 16.12.2026: satır işlemi tabloda düğme, form satırın altında açılır
  const [v, setV] = useState<V | null>(null); const [p, setP] = useState<Record<string, string>>({ kaynak: 'Tekrarlayan Olay' }); const [b, setB] = useState<Record<string, string>>({}); const [n, setN] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/problem-kayitlari').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (x: Promise<unknown>, t: string) => void x.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  const K = (d: Record<string, string>, set: (x: Record<string, string>) => void, k: string, et: string, tip = 'text', on = 'pb-') => <span key={on + k}><label htmlFor={`${on}${k}`}>{et}</label><input id={`${on}${k}`} type={tip} value={d[k] ?? ''} onChange={(e) => set({ ...d, [k]: e.target.value })} /></span>;
  const S = (d: Record<string, string>, set: (x: Record<string, string>) => void, id: string) => <><label htmlFor={id}>Sorumlu</label><select id={id} value={d.sorumlu ?? ''} onChange={(e) => set({ ...d, sorumlu: e.target.value })}><option value="">Seçiniz</option>{v.kisiler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></>;
  return <details><summary>Problem ve Denetim Bulguları</summary><Talimat b="Problem ve Denetim Bulguları" />{m && <div className="not" role="status">{m}</div>}
    {v.problemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Problem No</th><th className="sut-dar">Kaynak</th><th>Başlık</th><th>Sorumlu</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{v.problemler.map((x) => <Fragment key={x.kimlik}><tr><td data-ad="Problem No" className="sut-dar nowrap"><b>{x.problem_no}</b></td><td data-ad="Kaynak" className="sut-dar"><em className="rozet lac">{x.kaynak}</em></td><td data-ad="Başlık">{x.baslik}</td><td data-ad="Sorumlu">{x.sorumlu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td>
      <td data-ad="İşlem" className="sut-dar">{x.durum === 'Açık' && <button type="button" className="btn2 kucuk birincil" aria-expanded={ac[x.kimlik] === 'kapat'} onClick={() => setAc({ ...ac, [x.kimlik]: ac[x.kimlik] === 'kapat' ? '' : 'kapat' })}>Kök Neden ve Çözümü Gir</button>}</td></tr>
      {ac[x.kimlik] === 'kapat' && <tr className="satir-form-satiri"><td colSpan={6}><div className="satir-acilir"><div className="yan">{K(n, setN, `k-${x.kimlik}`, 'Kök Neden')}{K(n, setN, `c-${x.kimlik}`, 'Kalıcı Çözüm')}</div>
        <div className="dugmeler"><button type="button" className="btn2 kucuk evet" disabled={!n[`k-${x.kimlik}`]?.trim() || !n[`c-${x.kimlik}`]?.trim()} onClick={() => is(istek(`/problem-kaydi/${x.kimlik}/kapat`, { kokNeden: n[`k-${x.kimlik}`], cozum: n[`c-${x.kimlik}`] }), 'Problem kapatıldı.')}>Problemi Kapat</button><button type="button" className="btn2 kucuk" onClick={() => setAc({ ...ac, [x.kimlik]: '' })}>Vazgeç</button></div></div></td></tr>}</Fragment>)}</tbody></STablo></div>}
    <label htmlFor="pb-kaynak">Problem Kaynağı</label><select id="pb-kaynak" value={p.kaynak} onChange={(e) => setP({ ...p, kaynak: e.target.value })}><option>Tekrarlayan Olay</option><option>Yüksek Etkili Olay</option><option>Denetim Bulgusu</option><option>Eğilim</option></select>
    {K(p, setP, 'baslik', 'Başlık')}{K(p, setP, 'aciklama', 'Açıklama')}{S(p, setP, 'pb-ps')}{K(p, setP, 'hedef', 'Hedef Tarih', 'date')}{K(p, setP, 'geciciCozum', 'Geçici Çözüm')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/problem-kaydi', p).then(() => setP({ kaynak: 'Tekrarlayan Olay' })), 'Problem kaydı açıldı.')}>Problem Aç</button>
    <Bolum b="Denetim Bulguları" />
    {v.bulgular.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bulgu No</th><th>Koşul</th><th>Sorumlu</th><th className="sut-dar">Durum</th><th className="tutar">İlişkili Bulgu</th><th>İşlem</th></tr></thead>
    <tbody>{v.bulgular.map((x) => <Fragment key={x.kimlik}><tr><td data-ad="Bulgu No" className="sut-dar nowrap"><b>{x.bulgu_no}</b></td><td data-ad="Koşul">{x.kosul}</td><td data-ad="Sorumlu">{x.sorumlu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="İlişkili Bulgu" className="tutar">{x.iliskili || '—'}</td>
      <td data-ad="İşlem" className="sut-dar">{x.durum !== 'Kapalı' && <div className="dugmeler dikey"><button type="button" className="btn2 kucuk evet" aria-expanded={ac[x.kimlik] === 'kapat'} onClick={() => setAc({ ...ac, [x.kimlik]: ac[x.kimlik] === 'kapat' ? '' : 'kapat' })}>Doğrulayıp Kapat</button><button type="button" className="btn2 kucuk ertele cerceve" aria-expanded={ac[x.kimlik] === 'istisna'} onClick={() => setAc({ ...ac, [x.kimlik]: ac[x.kimlik] === 'istisna' ? '' : 'istisna' })}>Süreli İstisna Ver</button></div>}</td></tr>
      {ac[x.kimlik] === 'kapat' && <tr className="satir-form-satiri"><td colSpan={6}><div className="satir-acilir">{K(n, setN, `d-${x.kimlik}`, 'Bağımsız Doğrulama Kanıtı')}
        <div className="dugmeler"><button type="button" className="btn2 kucuk evet" disabled={!n[`d-${x.kimlik}`]?.trim()} onClick={() => is(istek(`/sistem-bulgusu/${x.kimlik}/kapat`, { dogrulama: n[`d-${x.kimlik}`] }), 'Bulgu kapatıldı.')}>Bulguyu Kapat</button><button type="button" className="btn2 kucuk" onClick={() => setAc({ ...ac, [x.kimlik]: '' })}>Vazgeç</button></div></div></td></tr>}
      {ac[x.kimlik] === 'istisna' && <tr className="satir-form-satiri"><td colSpan={6}><div className="satir-acilir"><div className="yan">{K(n, setN, `b-${x.kimlik}`, 'İstisna Bitişi', 'date')}{K(n, setN, `r-${x.kimlik}`, 'Kalan Risk')}</div>
        <div className="dugmeler"><button type="button" className="btn2 kucuk ertele" disabled={!n[`b-${x.kimlik}`] || !n[`r-${x.kimlik}`]?.trim()} onClick={() => is(istek(`/sistem-bulgusu/${x.kimlik}/istisna`, { bitis: n[`b-${x.kimlik}`], kalanRisk: n[`r-${x.kimlik}`] }), 'İstisna kaydedildi.')}>İstisnayı Kaydet</button><button type="button" className="btn2 kucuk" onClick={() => setAc({ ...ac, [x.kimlik]: '' })}>Vazgeç</button></div></div></td></tr>}</Fragment>)}</tbody></STablo></div>}
    {K(b, setB, 'kosul', 'Koşul', 'text', 'bl-')}{K(b, setB, 'olcut', 'Ölçüt', 'text', 'bl-')}{K(b, setB, 'kanit', 'Kanıt', 'text', 'bl-')}{K(b, setB, 'neden', 'Neden / Risk', 'text', 'bl-')}{K(b, setB, 'kapsam', 'Kapsam', 'text', 'bl-')}{K(b, setB, 'kokNeden', 'Kök Neden', 'text', 'bl-')}{S(b, setB, 'pb-bs')}{K(b, setB, 'hedef', 'Hedef Tarih', 'date', 'bl-')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/sistem-bulgusu', b).then(() => setB({})), 'Bulgu kaydedildi.')}>Bulgu Ekle</button></details>;
}
