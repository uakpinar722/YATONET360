import { virgulle } from './ceviri';
import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { tarihSaat, dosyaEt } from './bicim';

type Ozet = { kod: string; yeni: number; cevapsiz: number; en_eski: string | null; son_esitleme: string | null; baglanti_hatasi: boolean; tam: boolean; yonetici: boolean; roller?: string[] };
type Oneri = { kimlik: string; dosyaNo: string; yat?: string | null };
export type GelenPosta = { kimlik: string; gonderen: string; gonderen_adi: string | null; gonderen_turu: string; konu: string | null; metin: string | null; ekler: { ad: string; red: string | null }[]; alinma_zamani: string; oncelik: string; kritik_sozcuk: string | null; guvenlik_olayi: boolean; durum: string; aktarim_son_zamani: string; yanitlandi: boolean; oneriler: Oneri[]; gecikti: boolean };
const zaman = (z: string) => tarihSaat(z);

/** Tek e-posta satırı: dosyaya aktarma (önerilen dosya düğmesi veya dosya no) ve gerekçeyle kapatma. */
export function PostaSatiri({ x, yenile, mesaj }: { x: GelenPosta; yenile: () => void; mesaj: (m: string) => void }) {
  const [no, setNo] = useState(''); const [gerekce, setGerekce] = useState('');
  const aktar = (g: { dosya?: string; dosyaNo?: string }) => void istek<{ sureAsimi: boolean }>(`/gelen-eposta/${x.kimlik}/aktar`, g).then((r) => { mesaj(r.sureAsimi ? 'E-posta dosyaya aktarıldı (aktarım süresi geçmişti).' : 'E-posta ve ekleri dosyaya aktarıldı.'); yenile(); }).catch((e) => mesaj(e.message));
  const talimat = (dosya: string) => void istek<{ dosya: string }>(`/gelen-eposta/${x.kimlik}/aktar`, { dosya }) // YG-108
    .then((r) => istek(`/dosya/${r.dosya}/talimat`, { kanal: 'E-posta', tur: 'Talimat', gonderen: x.gonderen, zaman: x.alinma_zamani, metin: `${x.konu ?? ''}\n${x.metin ?? ''}`.trim() || '[içerik]' }))
    .then(() => { mesaj('E-posta dosyaya aktarıldı ve talimat olarak kaydedildi.'); yenile(); }).catch((e) => mesaj(e.message));
  const kapat = () => void istek(`/gelen-eposta/${x.kimlik}/kapat`, { gerekce }).then(() => { mesaj('E-posta kapatıldı.'); yenile(); }).catch((e) => mesaj(e.message));
  return (
    <div className={`kart${x.oncelik === 'Kritik' || x.guvenlik_olayi ? ' kritik' : ''}`}>
      <div className="not">E-posta · {zaman(x.alinma_zamani)} · {x.gonderen_adi ? `${x.gonderen_adi} <${x.gonderen}>` : x.gonderen} · {x.gonderen_turu} · <Oncelik o={x.oncelik} />{x.guvenlik_olayi ? ' · Güvenlik olayı' : ''}{x.yanitlandi ? ' · Yanıtlandı' : ' · Cevapsız'} · {x.durum}{x.gecikti ? ' · Süre geçti' : ''}</div>
      <div><strong>{x.konu || '(konusuz)'}</strong></div>
      {x.metin && <div className="ozet">{x.metin.slice(0, 600)}</div>}
      {x.ekler.length > 0 && <div className="not">Ekler: {x.ekler.map((e) => (e.red ? `${e.ad} (Alınmadı: ${e.red})` : e.ad)).join(', ')}</div>}
      {x.durum === 'Bekliyor' && <>
        {x.oneriler.map((d) => <span key={d.kimlik}><button type="button" onClick={() => aktar({ dosya: d.kimlik })}>{dosyaEt(d.dosyaNo, d.yat)} Dosyasına Aktar</button><button type="button" className="btn2 kucuk" onClick={() => talimat(d.kimlik)}>{dosyaEt(d.dosyaNo, d.yat)} · Talimat Olarak Kaydet</button></span>)}
        <label htmlFor={`ep-no-${x.kimlik}`}>Dosya No</label><input id={`ep-no-${x.kimlik}`} value={no} onChange={(e) => setNo(e.target.value)} />
        <button type="button" disabled={!no.trim()} onClick={() => aktar({ dosyaNo: no })}>Aktar</button>
        <label htmlFor={`ep-g-${x.kimlik}`}>Kapatma Gerekçesi</label><input id={`ep-g-${x.kimlik}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
        <button type="button" disabled={!gerekce.trim()} onClick={kapat}>Dosya İşi Değil · Kapat</button>
      </>}
    </div>
  );
}

function KutuListesi({ kod, yonetici }: { kod: string; yonetici: boolean }) {
  const [l, setL] = useState<GelenPosta[]>([]); const [cevapsiz, setCevapsiz] = useState(false); const [m, setM] = useState('');
  const yk = () => void istek<GelenPosta[]>(`/eposta-kutusu/${kod}${cevapsiz ? '?cevapsiz=1' : ''}`).then(setL).catch(() => setL([]));
  useEffect(yk, [kod, cevapsiz]);
  return (
    <div>
      {yonetici && <label><input type="checkbox" checked={cevapsiz} onChange={(e) => setCevapsiz(e.target.checked)} /> Yalnız cevapsız e-postalar</label>}
      {m && <div className="not" role="status">{m}</div>}
      {l.length === 0 ? <div className="not">Bekleyen e-posta bulunmamaktadır.<div className="ilk-adim">İlk adım: Kutuya gelen e-posta burada görünür; dosyaya aktarınız veya dosya işi değilse gerekçeyle kapatınız.</div></div> : l.map((x) => <PostaSatiri key={x.kimlik} x={x} yenile={yk} mesaj={setM} />)}
    </div>
  );
}

/** Aynı Bugün sayfasındaki rol panolarının kutu özetini tek istekle alması için kısa süreli ortak istek. */
let kutuIstegi: { zaman: number; p: Promise<Ozet[]> } | null = null;
export const kutulariAl = () => { if (!kutuIstegi || Date.now() - kutuIstegi.zaman > 3000) kutuIstegi = { zaman: Date.now(), p: istek<Ozet[]>('/eposta-kutulari') }; return kutuIstegi.p; };

/**
 * YG-1538, YG-1668: kişinin birim e-posta kutuları; yeni, cevapsız ve en eski bekleyen özetiyle. Salt okunur kutuda liste açılmaz.
 * GMYB-T11 (CEO 21.12.2026): rolSirasi verilirse (çok rollü kişi) yalnız erişimi rol sırasındaki ilk olarak rol'den gelen kutular gösterilir; rol null ise
 * erişimi rol sırasındaki bir rolden gelmeyen kutular (ortak). Yeni ileti sayısı data-pano-sayi ile pano başlığına yazar.
 */
export function PostaKutulari({ haric = [], rolSirasi, rol = null }: { haric?: string[]; rolSirasi?: string[]; rol?: string | null }) {
  const [l, setL] = useState<Ozet[]>([]); const [acik, setAcik] = useState('');
  useEffect(() => void kutulariAl().then(setL).catch(() => setL([])), []);
  const sahip = (x: Ozet) => rolSirasi?.find((r) => x.roller?.includes(r)) ?? null;
  // EKSD-38 (CEO 22.12.2026): tablo yalnız kutunun sahibi birim rolünde (tam erişim) ve yeni ya da cevapsız ileti varken görünür; salt okunur ve boş kutu satırı gösterilmez.
  const g = l.filter((x) => x.tam && x.yeni + x.cevapsiz > 0 && !haric.includes(x.kod) && (!rolSirasi || sahip(x) === rol));
  if (g.length === 0) return null;
  return (
    <div data-pano-sayi={g.reduce((t, x) => t + (x.tam ? x.yeni : 0), 0)}>
      <Bolum b="Birim E-posta Kutuları" />
      {/* CEO 14.12.2026: tablo; sayılar sağa yaslı, bağlantı durumu rozette, açılan kutu tablonun altında. */}
      <div className="tablo"><STablo className="kartli esit-sutun"><thead><tr><th className="sut-dar">Kutu</th><th className="sut-dar tutar">Yeni</th><th className="sut-dar tutar">Cevapsız</th><th className="sut-dar">En Eski</th><th>Durum</th><th className="sut-dar" /></tr></thead>
        <tbody>{g.map((x) => <tr key={x.kod}>
          <td data-ad="Kutu" className="sut-dar"><em className="rozet lac">{x.kod}@</em></td>
          <td data-ad="Yeni" className="sut-dar tutar">{x.yeni}</td>
          <td data-ad="Cevapsız" className="sut-dar tutar">{x.cevapsiz > 0 ? <em className="rozet kirmizi">{x.cevapsiz}</em> : x.cevapsiz}</td>
          <td data-ad="En Eski" className="sut-dar">{x.en_eski ? zaman(x.en_eski) : '—'}</td>
          <td data-ad="Durum">{x.baglanti_hatasi ? <em className="rozet kirmizi">Bağlantı Hatası</em> : !x.son_esitleme ? <em className="rozet sari">Bağlantı Kurulmadı</em> : <em className="rozet yesil">Bağlı</em>}{!x.tam && <> <em className="rozet gri">Salt Okunur</em></>}</td>
          <td className="sut-dar">{x.tam && <button type="button" className="btn2 kucuk" onClick={() => setAcik(acik === x.kod ? '' : x.kod)}>{acik === x.kod ? 'Kapat' : 'Aç'}</button>}</td>
        </tr>)}</tbody></STablo></div>
      {g.filter((x) => acik === x.kod).map((x) => <KutuListesi key={x.kod} kod={x.kod} yonetici={x.yonetici} />)}
    </div>
  );
}

/** YG-568: dosyaya aktarılmış e-postalar; alındığı ve aktarıldığı saat ayrı gösterilir. */
export function DosyaPostalari({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; kutu: string; gonderen: string; konu: string | null; metin: string | null; alinma_zamani: string; aktarim_zamani: string | null; aktaran: string | null }[]>([]);
  useEffect(() => void istek<typeof l>(`/dosya/${id}/epostalar`).then(setL).catch(() => setL([])), [id]);
  if (l.length === 0) return null;
  return (
    <div>
      <Bolum b="E-postalar" />
      <div className="ozet">{l.map((x) => <div key={x.kimlik}><div className="not">{x.kutu}@ · Alındı {zaman(x.alinma_zamani)} · Aktarıldı {x.aktarim_zamani ? zaman(x.aktarim_zamani) : '—'}{x.aktaran ? ` · ${x.aktaran}` : ''} · {x.gonderen}</div><div><strong>{x.konu || '(konusuz)'}</strong></div>{x.metin && <div>{x.metin.slice(0, 600)}</div>}</div>)}</div>
    </div>
  );
}

type Taslak = { kimlik: string; gonderen_alan_adi: string; alanlar: Record<string, string>; eksik_alanlar: string[]; konu: string | null; gonderen: string; alinma_zamani: string };
/** YG-013: sigorta bildirim e-postasından ayrıştırılan dosya açılış taslakları; Operasyon Müdürü şablon kurallarını tanımlar. */
export function IhbarTaslaklari() {
  const [l, setL] = useState<Taslak[] | null>(null); const [k, setK] = useState<{ alanlar: string[]; duzenler: boolean; kurallar: { kimlik: string; gonderen_alan_adi: string; alan: string; desen: string; aktif: boolean }[] } | null>(null);
  const [desenAcik, setDesenAcik] = useState<string[]>([]); // CEO 11.12.2026: teknik desen sistem alanıdır; istenince açılır
  const [f, setF] = useState({ gonderenAlanAdi: '', alan: '', desen: '' }); const [s, setS] = useState<Record<string, { talepNo: string; gerekce: string }>>({}); const [m, setM] = useState('');
  const yk = () => { void istek<Taslak[]>('/ihbar-taslaklari').then(setL).catch(() => setL(null)); void istek<NonNullable<typeof k>>('/eposta-sablon-kurallari').then(setK).catch(() => setK(null)); };
  useEffect(yk, []);
  if (!l || !k) return null;
  const sonuc = (id: string) => void istek(`/ihbar-taslagi/${id}/sonuc`, s[id] ?? {}).then(() => { setM('Taslak işlendi.'); yk(); }).catch((e) => setM(e.message));
  return (
    <details><summary><span className="oz-bas">Sigorta Bildirimi Dosya Açılış Taslakları</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Sigorta Bildirimi Dosya Açılış Taslakları" />
      {m && <div className="not" role="status">{m}</div>}
      {l.length === 0 ? <div className="not">Taslak bulunmamaktadır.<div className="ilk-adim">İlk adım: Sigorta şirketinin bildirim e-postası için gönderen alan adı ve alan desenlerini Şablon Kurallarına tanımlayınız.</div></div> : l.map((x) => {
        const v = s[x.kimlik] ?? { talepNo: '', gerekce: '' };
        return <div key={x.kimlik} className="kart"><div className="not">{zaman(x.alinma_zamani)} · {x.gonderen} · {x.konu ?? '(konusuz)'}{x.eksik_alanlar.length ? ` · Eksik: ${virgulle(x.eksik_alanlar)}` : ''}</div>
          {Object.entries(x.alanlar).map(([a, d]) => <div key={a}>{a}: <strong>{d}</strong></div>)}
          <label htmlFor={`it-t-${x.kimlik}`}>Açılan İhbarın Talep No</label><input id={`it-t-${x.kimlik}`} value={v.talepNo} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, talepNo: e.target.value } })} />
          <label htmlFor={`it-g-${x.kimlik}`}>veya Kapatma Gerekçesi</label><input id={`it-g-${x.kimlik}`} value={v.gerekce} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, gerekce: e.target.value } })} />
          <button type="button" className="btn2 kucuk birincil" disabled={!v.talepNo.trim() && !v.gerekce.trim()} onClick={() => sonuc(x.kimlik)}>Kaydet</button></div>; })}
      <Bolum b="Şablon Kuralları" />
      {/* CEO 11.12.2026: kurallar tabloda; desen sola yaslı kod yazısıyla, "*" açık adıyla. */}
      {k.kurallar.length === 0 ? <Bos m="Tanımlı şablon kuralı bulunmamaktadır." adim="Sigorta şirketinin e-posta alan adını ve okunacak alanın desenini aşağıdaki formdan tanımlayınız." /> : <div className="tablo"><STablo className="sablon-tablo"><thead><tr><th>Gönderen</th><th>Alan</th><th>Durum</th><th>Teknik Desen</th></tr></thead>
        <tbody>{k.kurallar.map((x) => <tr key={x.kimlik}><td>{x.gonderen_alan_adi === '*' ? 'Tüm Sigorta Şirketleri' : x.gonderen_alan_adi}</td><td className="sb-alan">{x.alan}</td><td><span className={`rozet ${x.aktif ? 'yesil' : 'gri'}`}>{x.aktif ? 'Etkin' : 'Pasif'}</span></td>
          <td className="sb-desen">{desenAcik.includes(x.kimlik) ? <><code className="desen">{x.desen}</code><button type="button" className="baglanti" onClick={() => setDesenAcik(desenAcik.filter((y) => y !== x.kimlik))}>Deseni Gizle</button></> : <button type="button" className="baglanti" onClick={() => setDesenAcik([...desenAcik, x.kimlik])}>Deseni Göster</button>}</td></tr>)}</tbody></STablo></div>}
      {k.duzenler && <div className="form-kutu"><div className="fk-baslik">Yeni Şablon Kuralı</div>
        <div className="yan"><label htmlFor="sk-a">Gönderen Alan Adı (* = Bilinen Tüm Sigorta Şirketleri)</label><input id="sk-a" value={f.gonderenAlanAdi} onChange={(e) => setF({ ...f, gonderenAlanAdi: e.target.value })} placeholder="sigorta.com.tr" />
        <label htmlFor="sk-l">Alan</label><select id="sk-l" value={f.alan} onChange={(e) => setF({ ...f, alan: e.target.value })}><option value="">Seçiniz</option>{k.alanlar.map((a) => <option key={a}>{a}</option>)}</select>
        <label htmlFor="sk-d">Desen (Düzenli İfade; İlk Grup Değerdir)</label><input id="sk-d" value={f.desen} onChange={(e) => setF({ ...f, desen: e.target.value })} placeholder="Hasar Dosya No:\s*(\S+)" /></div>
        <button type="button" className="btn2 kucuk birincil" disabled={!f.gonderenAlanAdi.trim() || !f.alan || !f.desen.trim()} onClick={() => void istek('/eposta-sablon-kurali', f).then(() => { setM('Kural kaydedildi.'); setF({ gonderenAlanAdi: '', alan: '', desen: '' }); yk(); }).catch((e) => setM(e.message))}>Kuralı Kaydet</button>
      </div>}
    </details>
  );
}
