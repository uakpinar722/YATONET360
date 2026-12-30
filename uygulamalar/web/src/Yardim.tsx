import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { IletisimKutusu } from './IletisimKutusu';
import { Bos } from './Bos';
import { belgeGonder, istek, type Ben } from './api';
import { STablo } from './SiraliTablo';
import { Bolum, Talimat } from './BolumAciklama';
import { lgmMenusu, type MenuOgesi } from './menuKurgusu';
import { SAYFA_ACIKLAMA } from './Yonlendirme';

type Icerik = { kimlik: string; tur: string; baslik: string; metin: string | null; dil: string; hedef: string; sira: number; durum: string; dosya: { uzanti: string; surum: number } | null };
type V = { yonetici: 'Tam' | 'SSS' | null; hedefler: string[]; icerik: Icerik[] };

async function dosyaYukle(f: File, kimlik: string) {
  const q = new URLSearchParams({ ad: f.name, tur: 'Yardım İçeriği', bagTuru: 'Yardım İçeriği', bagKimligi: kimlik, kaynak: 'Sistem', dosya: f.name, sinif: 'Kamuya Açık', gerekce: 'Güncel sürüm' });
  const r = await belgeGonder(q, f);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
}

/** YG-1502, YG-1503, YG-1581: Yardım sayfası ve Akademide videolar (izlemek zorunlu değil), sıkça sorulan sorular ve kılavuzlar; sayfa içi arama. */
export function YardimIcerigi({ yalnizVideo = false, videoBasligi = 'Eğitim Videoları' }: { yalnizVideo?: boolean; videoBasligi?: string }) {
  const [v, setV] = useState<V | null>(null); const [q, setQ] = useState(''); const [m, setM] = useState('');
  const [f, setF] = useState({ tur: 'Sıkça Sorulan Soru', baslik: '', metin: '', dil: 'Türkçe', hedef: 'Tüm Kullanıcılar' });
  const yk = (ara = q) => istek<V>(`/yardim?${new URLSearchParams({ q: ara, ...(yalnizVideo ? { tur: 'Video' } : {}) })}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(''); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM((e as Error).message));
  const grup = (tur: string, baslik: string) => { const l = v.icerik.filter((x) => x.tur === tur); return l.length > 0 && <><Bolum b={`Yardım · ${tur}`} ad={baslik} />{l.map((x) => <div className="ozet" key={x.kimlik}>
    {tur === 'Sıkça Sorulan Soru' ? <details><summary>{x.baslik}</summary><div className="not">{x.metin}</div></details> : <b>{x.baslik}</b>}
    {tur !== 'Sıkça Sorulan Soru' && x.metin && <div className="not">{x.metin}</div>}
    {x.dosya && (x.dosya.uzanti === 'pdf' ? <a href={`/api/yardim-icerigi/${x.kimlik}/dosya`} target="_blank" rel="noreferrer">Kılavuzu Aç</a> : <video controls preload="metadata" src={`/api/yardim-icerigi/${x.kimlik}/dosya`} style={{ width: '100%', maxWidth: 640 }} />)}
    {v.yonetici && <Aciklama>{`${ay(x.hedef)} · ${ay(x.dil)} · ${ay(x.durum)}${ay(tur === 'Video' && !x.dosya ? ' · Video yüklenmedi' : '')}`}</Aciklama>}
    {v.yonetici && (v.yonetici === 'Tam' || tur === 'Sıkça Sorulan Soru') && <div className="dugmeler">
      <button className="btn2 kucuk" onClick={() => is(istek(`/yardim-icerigi/${x.kimlik}`, { durum: x.durum === 'Aktif' ? 'Pasif' : 'Aktif' }), x.durum === 'Aktif' ? 'İçerik yayından kaldırıldı.' : 'İçerik yayımlandı.')}>{x.durum === 'Aktif' ? 'Yayından Kaldır' : 'Yayımla'}</button>
      {v.yonetici === 'Tam' && tur !== 'Sıkça Sorulan Soru' && <><label htmlFor={`yd-f-${x.kimlik}`}>{tur === 'Video' ? 'Video Dosyası (MP4)' : 'Kılavuz Dosyası (PDF)'}</label><input id={`yd-f-${x.kimlik}`} type="file" accept={tur === 'Video' ? '.mp4,.mov' : '.pdf'} onChange={(e) => { const d = e.target.files?.[0]; if (d) is(dosyaYukle(d, x.kimlik), 'Dosya yüklendi.'); }} /></>}</div>}
  </div>)}</>; };
  return <>{!yalnizVideo && <IletisimKutusu />}{/* CEO 11.12.2026: Akademide (yalnız video) iletişim kutusu gösterilmez */}{m && <div className="not" role="status">{m}</div>}
    {/* EKSD-21 (CEO 22.12.2026): yardım içeriği yayımlanana kadar arama kutusu ve boş içerik kutusu gizlenir (içerik yöneticisi boş durumu görür). */}
    {!yalnizVideo && (v.icerik.length > 0 || q) && <><label htmlFor="yd-q">Yardımda Ara</label><input id="yd-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); void yk(e.target.value); }} /></>}
    {grup('Video', videoBasligi)}
    {!yalnizVideo && grup('Sıkça Sorulan Soru', 'Sıkça Sorulan Sorular')}
    {!yalnizVideo && grup('Kılavuz', 'Kılavuzlar')}
    {!yalnizVideo && v.icerik.length === 0 && (q || v.yonetici) && <Bos m={q ? 'Aramanıza uyan içerik bulunamadı.' : 'Henüz yardım içeriği eklenmemiştir.'} adim={q ? 'Aramayı farklı bir sözcükle yeniden deneyiniz.' : 'Yardım içerikleri yayımlandığında burada konu başlıklarıyla görünür.'} />}
    {!yalnizVideo && v.yonetici && <details><summary>Yardım İçeriği Ekle</summary><Talimat b="Yardım İçeriği Ekle" />
      <label htmlFor="yd-t">İçerik Türü</label><select id="yd-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{(v.yonetici === 'Tam' ? ['Video', 'Sıkça Sorulan Soru', 'Kılavuz'] : ['Sıkça Sorulan Soru']).map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="yd-b">{f.tur === 'Sıkça Sorulan Soru' ? 'Soru' : 'Başlık'}</label><input id="yd-b" value={f.baslik} onChange={(e) => setF({ ...f, baslik: e.target.value })} />
      <label htmlFor="yd-m">{f.tur === 'Sıkça Sorulan Soru' ? 'Yanıt' : 'Açıklama'}</label><textarea id="yd-m" rows={3} value={f.metin} onChange={(e) => setF({ ...f, metin: e.target.value })} />
      <div className="yan"><label htmlFor="yd-d">Dil</label><select id="yd-d" value={f.dil} onChange={(e) => setF({ ...f, dil: e.target.value })}><option>Türkçe</option><option>İngilizce</option></select>
      <label htmlFor="yd-h">Hedef Kitle</label><select id="yd-h" value={f.hedef} onChange={(e) => setF({ ...f, hedef: e.target.value })}>{v.hedefler.map((x) => <option key={x}>{x}</option>)}</select></div>
      <button className="btn2 kucuk birincil" disabled={!f.baslik.trim()} onClick={() => is(istek('/yardim-icerigi', f).then((r) => { setF({ ...f, baslik: '', metin: '' }); return r; }), 'İçerik eklendi.')}>Ekle</button>
    </details>}
  </>;
}

type Kart = { ekran: string; ad: string; sekmeler: { kod: string; ad: string; aciklama: string }[]; dugmeler: Record<string, string | { g: string; d: string }>; tur: { baslik: string; metin: string }[] };
const kacis = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dugmeMetni = (v: string | { g: string; d: string }) => (typeof v === 'string' ? [v] : [v.g, `Gönderen kişiye iade edilirken: ${v.d}`]);
/** CEO 14.12.2026: "A10-5|Onayla" gibi iç anahtar gösterilmez; düğme adı ve bulunduğu sayfanın adı yazılır. */
const dugmeAdi = (k: Kart, d: string) => { const [kod, ad] = d.includes('|') ? d.split('|') as [string, string] : ['', d]; const sekme = k.sekmeler.find((x) => x.kod === kod)?.ad ?? (kod && !/^A\d/.test(kod) ? kod : ''); return { ad, sekme }; };

/** A4 çıktı yalnız istenince (YG-1364): kart yeni pencerede yazdırılır. */
function kartYazdir(k: Kart) {
  const w = window.open('', '_blank'); if (!w) return;
  w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${kacis(`${k.ad} Hızlı Başvuru Kartı`)}</title><style>body{font:11pt Arial,sans-serif;margin:16mm}h1{font-size:15pt}h2{font-size:12pt;margin:12px 0 4px}li{margin:2px 0}</style></head><body>
    <h1>YATONET 360 · ${kacis(k.ad)} · Hızlı Başvuru Kartı</h1><h2>Sayfalar</h2><ul>${k.sekmeler.map((s) => `<li><b>${kacis(s.ad)}</b>: ${kacis(s.aciklama)}</li>`).join('')}</ul>
    <h2>Düğmeler: Basınca Ne Olur</h2><ul>${Object.entries(k.dugmeler).map(([d, v]) => { const x = dugmeAdi(k, d); return `<li><b>${kacis(x.ad)}</b>${x.sekme ? ` (${kacis(x.sekme)})` : ''}: ${dugmeMetni(v).map(kacis).join('<br>')}</li>`; }).join('')}</ul></body></html>`);
  w.document.close(); w.focus(); w.print();
}

/**
 * EKS-11 (CEO 19.12.2026): rol kartının ekran bölümü koddan gelir; LGM kullanıcısının sol menüsü ve İdari Talebim altındaki sayfaları
 * (menuKurgusu.ts lgmMenusu, Panel.tsx ile aynı sıra) ve her sayfanın "?" açıklaması. Vekâlet edilen rolün sayfaları vekâlet süresince menüye eklenir.
 */
function MenuKarti() {
  const [ben, setBen] = useState<Ben | null>(null);
  useEffect(() => { void istek<Ben>('/ben').then(setBen).catch(() => setBen(null)); }, []);
  if (!ben || ben.grup !== 'LGM İç Rolü') return null;
  const m = lgmMenusu({ roller: ben.roller, izinler: ben.izinler });
  const ana = [...m.ana].sort((x, z) => (x.s === 'ana' ? -1 : z.s === 'ana' ? 1 : x.ad.localeCompare(z.ad, 'tr')));
  const satir = (x: MenuOgesi, yer: string) => <tr key={x.s}><td data-ad="Sayfa" className="sut-dar"><b>{x.ad}</b></td><td data-ad="Nerede" className="sut-dar">{yer}</td><td data-ad="Ne Yapılır">{SAYFA_ACIKLAMA[x.s] ?? '—'}</td></tr>;
  return <details className="ozet rol-karti" open><summary>Menünüz</summary>
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sayfa</th><th className="sut-dar">Nerede</th><th>Ne Yapılır</th></tr></thead>
      <tbody>{ana.map((x) => satir(x, 'Sol Menü'))}{m.idari.map((x) => satir(x, 'İdari Talebim · Diğer Sayfalarım'))}</tbody></STablo></div>
  </details>;
}

/** YG-628, YG-1397: rol kılavuzu ve hızlı başvuru kartı; onaylı ana ekranın sekme listesi, sekme açıklamaları, düğme sonuçları ve ilk kullanım turu adımları. */
export function RolKarti() {
  const [v, setV] = useState<{ kartlar: Kart[]; ekranlar: { ekran: string; ad: string }[]; rolsuz: string[] } | null>(null); const [e, setE] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/yardim/rol-karti?${new URLSearchParams(e ? { ekran: e } : {})}`).then(setV).catch(() => setV(null)); }, [e]);
  if (!v) return null;
  return <><Bolum b="Rol Kılavuzu ve Hızlı Başvuru Kartı" />
    <MenuKarti />
    {v.ekranlar.length > 0 && <><label htmlFor="rk-e">Ekran (İçerik Yöneticisi Görünümü)</label><select id="rk-e" value={e} onChange={(x) => setE(x.target.value)}><option value="">Kendi rollerim</option>{v.ekranlar.map((x) => <option key={x.ekran} value={x.ekran}>{x.ad}</option>)}</select></>}
    {v.kartlar.length === 0 && <Bos m="Rolünüz için onaylı ekran kartı bulunmamaktadır." adim="Sayfa başlıklarının yanındaki ? simgesiyle her sayfanın kısa açıklamasını açabilirsiniz." />}
    {/* CEO 14.12.2026: ekran kodu gösterilmez; sayfalar ve düğmeler tabloda, renkli satırlı; iç başlıklar ana numaralandırmaya girmez. */}
    {v.kartlar.map((k) => <details className="ozet rol-karti" key={k.ekran}><summary>{k.ad}</summary>
      <h3 className="kart-alt">Sayfalar</h3>
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sayfa</th><th>Ne Yapılır</th></tr></thead>
        <tbody>{k.sekmeler.map((x) => <tr key={x.kod}><td data-ad="Sayfa" className="sut-dar"><b>{x.ad}</b></td><td data-ad="Ne Yapılır">{x.aciklama}</td></tr>)}</tbody></STablo></div>
      <h3 className="kart-alt">Düğmeler: Basınca Ne Olur</h3>
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Düğme</th><th className="sut-dar">Sayfa</th><th>Basınca Ne Olur</th></tr></thead>
        <tbody>{Object.entries(k.dugmeler).map(([d, x]) => { const a = dugmeAdi(k, d); return <tr key={d}><td data-ad="Düğme" className="sut-dar"><em className="rozet lac">{a.ad}</em></td><td data-ad="Sayfa" className="sut-dar">{a.sekme || '—'}</td><td data-ad="Basınca Ne Olur">{dugmeMetni(x).map((t, n) => <span key={n}>{n > 0 && <br />}{t}</span>)}</td></tr>; })}</tbody></STablo></div>
      {k.tur.length > 0 && <><h3 className="kart-alt">İlk Kullanım Turu</h3><ol className="kart-tur">{k.tur.map((t, n) => <li key={n}><b>{t.baslik}</b>: {t.metin}</li>)}</ol></>}
      <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => kartYazdir(k)}>Kartı Yazdır</button></div>
    </details>)}
  </>;
}
