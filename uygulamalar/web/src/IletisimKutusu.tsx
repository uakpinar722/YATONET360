import { useEffect, useState } from 'react';
import { istek } from './api';
import { DestekNumarasi } from './DestekHatti';
import { AD } from './AlanDeger';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { damga } from './bicim';

type B = { genelTelefon: string | null; destekHatti: string | null; genelEposta: string | null; portalEposta: string | null; webAdresi: string | null };

/** YG-1581: Yardım sayfası iletişim bloğu; şirket bilgileri girilmişse gösterilir (portal giriş ve kullanım soruları portal@, K-228 B1). */
export function IletisimKutusu() {
  const [v, setV] = useState<B | null>(null);
  useEffect(() => void istek<B>('/iletisim-bilgileri').then(setV).catch(() => setV(null)), []);
  if (!v || !(v.genelTelefon || v.destekHatti || v.portalEposta)) return null;
  const tel = (t: string) => <a href={`tel:${t.replace(/[^\d+]/g, '')}`}>{t}</a>;
  return (
    <div>
      <Bolum b="İletişim" />
      <div className="ozet">
        {/* CEO 14.12.2026: iki noktalar aynı hizada (AD bileşeni, YG-1567) */}
        {v.destekHatti && <AD et="7/24 Destek Hattı"><a href={`tel:${v.destekHatti.replace(/[^\d+]/g, '')}`}><DestekNumarasi t={v.destekHatti} /></a></AD>}
        {v.genelTelefon && <AD et="Kurumsal Hat">{tel(v.genelTelefon)}</AD>}
        {v.portalEposta && <AD et="Portal Giriş ve Kullanım"><a href={`mailto:${v.portalEposta}`}>{v.portalEposta}</a></AD>}
        {v.genelEposta && <AD et="Genel E-posta"><a href={`mailto:${v.genelEposta}`}>{v.genelEposta}</a></AD>}
        {v.webAdresi && <AD et="Web"><a href={`https://${v.webAdresi}`} target="_blank" rel="noreferrer">{v.webAdresi}</a></AD>}
      </div>
    </div>
  );
}

type Taraf = { kimlik: string; taraf_rolu: string; telefon: string; iletisim_dogrulandi: boolean; iletisim_dogrulama_zamani: string | null; bekleyen_istek: string | null };
/** YG-517: dosya taraflarının telefon numarası doğrulaması (BLD-110 bağlantısı). */
export function NumaraDogrulama({ id }: { id: string }) {
  const [l, setL] = useState<Taraf[]>([]); const [m, setM] = useState('');
  const yk = () => void istek<Taraf[]>(`/dosya/${id}/numara-dogrulama`).then(setL).catch(() => setL([]));
  useEffect(yk, [id]);
  if (l.length === 0) return null;
  return (
    <div>
      <Bolum b="Telefon Numarası Doğrulaması" />
      {m && <div className="not" role="status">{m}</div>}
      <div className="ozet">{l.map((x) => (
        <div key={x.kimlik}>{x.taraf_rolu} · {x.telefon} · {x.iletisim_dogrulandi ? `Doğrulandı (${new Date(x.iletisim_dogrulama_zamani!).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })})` : x.bekleyen_istek ? 'Doğrulama bağlantısı gönderildi' : 'Doğrulanmadı'}
          {!x.iletisim_dogrulandi && <button type="button" className="btn2 kucuk evet" onClick={() => void istek(`/dosya-tarafi/${x.kimlik}/numara-dogrula`, {}).then(() => { setM('Doğrulama bağlantısı SMS ile gönderildi (48 saat geçerli).'); yk(); }).catch((e) => setM(e.message))}>Numarayı Doğrula</button>}
        </div>
      ))}</div>
    </div>
  );
}

type Kayit = { kimlik: string; yon: string; karsi_taraf_rolu: string; gorusme_zamani: string; anons_yapildi: boolean; itiraz_edildi: boolean; kayit_durduruldu: boolean; gorusme_ozeti: string | null; saklama_bitis: string | null; dinlenme: number };
/** YG-1511, YG-1520: görüşme ses kayıtları; yetkili dinler (her dinleme loglanır), itirazda kayıt durdurulur, özet girilip karşı tarafa gönderilir. */
export function SesKayitlari({ id }: { id: string }) {
  const [l, setL] = useState<Kayit[]>([]); const [oz, setOz] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<Kayit[]>(`/dosya/${id}/ses-kayitlari`).then(setL).catch(() => setL([]));
  useEffect(yk, [id]);
  if (l.length === 0) return null;
  const yap = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); yk(); }).catch((e) => setM((e as Error).message));
  return (
    <div>
      <Bolum b="Görüşme Ses Kayıtları" />
      {m && <div className="not" role="status">{m}</div>}
      {l.map((x) => (
        <div key={x.kimlik} className="kart">
          <div className="not">{damga(x.gorusme_zamani)} · {x.yon} · {x.karsi_taraf_rolu}{x.anons_yapildi ? ' · Anons yapıldı' : ''}{x.kayit_durduruldu ? ' · Kayıt durduruldu (itiraz)' : ''} · Dinlenme: {x.dinlenme}{x.saklama_bitis ? ` · Saklama sonu: ${x.saklama_bitis.slice(0, 10)}` : ''}</div>
          <a href={`/api/ses-kaydi/${x.kimlik}/dinle`}>Dinle</a>
          {!x.kayit_durduruldu && <button type="button" className="btn2 kucuk hayir" onClick={() => yap(istek(`/ses-kaydi/${x.kimlik}/durdur`, {}), 'Kayıt durduruldu (itiraz).')}>Kaydı Durdur (İtiraz)</button>}
          {x.gorusme_ozeti ? <div>{x.gorusme_ozeti}</div> : <><label htmlFor={`sk-${x.kimlik}`}>Görüşme Özeti</label><textarea id={`sk-${x.kimlik}`} rows={3} value={oz[x.kimlik] ?? ''} onChange={(e) => setOz({ ...oz, [x.kimlik]: e.target.value })} />
            <button type="button" className="btn2 kucuk birincil" disabled={!oz[x.kimlik]?.trim()} onClick={() => yap(istek(`/ses-kaydi/${x.kimlik}/ozet`, { ozet: oz[x.kimlik] }), 'Özet dosyaya girildi ve karşı tarafa gönderildi.')}>Özeti Kaydet ve Gönder</button></>}
        </div>
      ))}
    </div>
  );
}

type Sablon = { kimlik: string; bld_kodu: string; dil: string; meta_adi: string; parametreler: string[]; durum: string; gerekce: string; oneren: string; onay_zamani: string | null };
/** YG-1330, YG-1662: WhatsApp onaylı şablon kütüphanesi; Bilgi İşlem Müdürü önerir ("Onaya Gönder"), Bilgi Teknolojileri ve Firma Yönetimi Direktörü onaylar. */
type Aday = { kod: string; dil: string; baslik: string; govde: string; parametreler: string[]; uygun: boolean; engel: string[]; sablon: string | null };
/**
 * YG-1662, YG-571: WhatsApp şablonları onaylı BLD metninden üretilir; Bilgi İşlem Müdürü önerir, Direktör onaylar, sistem Meta'ya gönderir ve
 * Meta inceleme sonucunu izler. Kod, tutar, teknik bulgu veya kişisel veri taşıyan metin WhatsApp'a uygun değildir.
 */
export function WhatsappSablonlari() {
  const [v, setV] = useState<{ oneriYetkisi: boolean; sablonlar: (Sablon & { meta_inceleme?: string | null; meta_red_nedeni?: string | null })[] } | null>(null);
  const [a, setA] = useState<Aday[]>([]); const [m, setM] = useState(''); const [sadeceEksik, setSadeceEksik] = useState(true);
  const yk = () => { void istek<NonNullable<typeof v>>('/whatsapp-sablonlari').then(setV).catch(() => setV(null)); void istek<Aday[]>('/whatsapp-sablonu-adaylari').then(setA).catch(() => setA([])); };
  useEffect(yk, []);
  if (!v) return null;
  const oner = (x: { kod: string; dil: string }) => void istek('/whatsapp-sablonu', { bldKodu: x.kod, dil: x.dil, gerekce: 'Onaylı bildirim metninden WhatsApp şablonu' }).then(() => { setM(`${x.kod} (${x.dil}) onaya gönderildi.`); yk(); }).catch((e) => setM(e.message));
  const liste = a.filter((x) => !sadeceEksik || !x.sablon);
  return (
    <details><summary><span className="oz-bas">WhatsApp Onaylı Şablonları</span><span className="oz-ek">{v.sablonlar.filter((x) => x.durum === 'Onaylandı').length}</span></summary><Talimat b="WhatsApp Onaylı Şablonları" />
      {m && <div className="not" role="status">{m}</div>}
      <div className="ozet">{v.sablonlar.length === 0 ? <>Şablon bulunmamaktadır.<div className="ilk-adim">İlk adım: Aşağıdaki onaylı metinlerden WhatsApp şablonu önerip onaya gönderiniz; GENEL şablonu oturum penceresi dışındaki diğer iletiler içindir.</div></> : v.sablonlar.map((x) => <div key={x.kimlik}>{x.bld_kodu} ({x.dil}) · {x.meta_adi} · {x.durum}{x.meta_inceleme ? ` · ${x.meta_inceleme}` : ''}{x.meta_red_nedeni ? ` · ${x.meta_red_nedeni}` : ''}</div>)}</div>
      {v.oneriYetkisi && <>
        <Bolum b="Onaylı Metinlerden Şablon Önerisi" />
        <label className="kutu"><input type="checkbox" checked={sadeceEksik} onChange={(e) => setSadeceEksik(e.target.checked)} /><span>Yalnız şablonu olmayanlar</span></label>
        <div className="gonderilecek">Gönderilecek: <b className="koyu">Bilgi Teknolojileri ve Firma Yönetimi Direktörü</b></div>
        <button type="button" className="btn2 kucuk birincil" onClick={() => oner({ kod: 'GENEL', dil: 'tr' })}>GENEL (tr) Öner</button><button type="button" className="btn2 kucuk birincil" onClick={() => oner({ kod: 'GENEL', dil: 'en' })}>GENEL (en) Öner</button>
        {liste.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Başlık</th><th className="sut-dar">Şablon</th><th>Metin</th><th className="sut-dar" /></tr></thead>
        <tbody>{liste.map((x) => <tr key={`${x.kod}-${x.dil}`}><td data-ad="Kod" className="sut-dar"><b>{x.kod} ({x.dil})</b></td><td data-ad="Başlık">{x.baslik}</td><td data-ad="Şablon" className="sut-dar">{x.sablon ? <em className="rozet yesil">{x.sablon}</em> : '—'}</td><td data-ad="Metin"><small>{x.govde}</small>{!x.uygun && <div className="uyari">WhatsApp'a uygun değil: {x.engel.join(', ')}</div>}</td>
          <td className="sut-dar">{x.uygun && !x.sablon && <button type="button" className="btn2 kucuk evet" onClick={() => oner(x)}>Onaya Gönder</button>}</td></tr>)}</tbody></STablo></div>}
      </>}
    </details>
  );
}
