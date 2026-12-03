import { useEffect, useState } from 'react';
import { istek } from './api';

type B = { genelTelefon: string | null; destekHatti: string | null; genelEposta: string | null; portalEposta: string | null; webAdresi: string | null };

/** YG-1581: Yardım sayfası iletişim bloğu; şirket bilgileri girilmişse gösterilir (portal giriş ve kullanım soruları portal@, K-228 B1). */
export function IletisimKutusu() {
  const [v, setV] = useState<B | null>(null);
  useEffect(() => void istek<B>('/iletisim-bilgileri').then(setV).catch(() => setV(null)), []);
  if (!v || !(v.genelTelefon || v.destekHatti || v.portalEposta)) return null;
  const tel = (t: string) => <a href={`tel:${t.replace(/[^\d+]/g, '')}`}>{t}</a>;
  return (
    <div>
      <div className="bolum">İletişim</div>
      <div className="ozet">
        {v.destekHatti && <div><strong>7/24 Destek Hattı:</strong> {tel(v.destekHatti)}</div>}
        {v.genelTelefon && <div>Kurumsal hat: {tel(v.genelTelefon)}</div>}
        {v.portalEposta && <div>Portal giriş ve kullanım soruları: <a href={`mailto:${v.portalEposta}`}>{v.portalEposta}</a></div>}
        {v.genelEposta && <div>Genel e-posta: <a href={`mailto:${v.genelEposta}`}>{v.genelEposta}</a></div>}
        {v.webAdresi && <div>Web: <a href={`https://${v.webAdresi}`} target="_blank" rel="noreferrer">{v.webAdresi}</a></div>}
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
      <div className="bolum">Telefon Numarası Doğrulaması</div>
      {m && <div className="not" role="status">{m}</div>}
      <div className="ozet">{l.map((x) => (
        <div key={x.kimlik}>{x.taraf_rolu} · {x.telefon} · {x.iletisim_dogrulandi ? `Doğrulandı (${new Date(x.iletisim_dogrulama_zamani!).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })})` : x.bekleyen_istek ? 'Doğrulama bağlantısı gönderildi' : 'Doğrulanmadı'}
          {!x.iletisim_dogrulandi && <button type="button" className="btn2 kucuk" onClick={() => void istek(`/dosya-tarafi/${x.kimlik}/numara-dogrula`, {}).then(() => { setM('Doğrulama bağlantısı SMS ile gönderildi (48 saat geçerli).'); yk(); }).catch((e) => setM(e.message))}>Numarayı Doğrula</button>}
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
      <div className="bolum">Görüşme Ses Kayıtları</div>
      {m && <div className="not" role="status">{m}</div>}
      {l.map((x) => (
        <div key={x.kimlik} className="kart">
          <div className="not">{new Date(x.gorusme_zamani).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} · {x.yon} · {x.karsi_taraf_rolu}{x.anons_yapildi ? ' · Anons yapıldı' : ''}{x.kayit_durduruldu ? ' · Kayıt durduruldu (itiraz)' : ''} · Dinlenme: {x.dinlenme}{x.saklama_bitis ? ` · Saklama sonu: ${x.saklama_bitis.slice(0, 10)}` : ''}</div>
          <a href={`/api/ses-kaydi/${x.kimlik}/dinle`}>Dinle</a>
          {!x.kayit_durduruldu && <button type="button" className="btn2 kucuk" onClick={() => yap(istek(`/ses-kaydi/${x.kimlik}/durdur`, {}), 'Kayıt durduruldu (itiraz).')}>Kaydı Durdur (İtiraz)</button>}
          {x.gorusme_ozeti ? <div>{x.gorusme_ozeti}</div> : <><label htmlFor={`sk-${x.kimlik}`}>Görüşme Özeti</label><textarea id={`sk-${x.kimlik}`} rows={3} value={oz[x.kimlik] ?? ''} onChange={(e) => setOz({ ...oz, [x.kimlik]: e.target.value })} />
            <button type="button" className="btn2 kucuk" disabled={!oz[x.kimlik]?.trim()} onClick={() => yap(istek(`/ses-kaydi/${x.kimlik}/ozet`, { ozet: oz[x.kimlik] }), 'Özet dosyaya girildi ve karşı tarafa gönderildi.')}>Özeti Kaydet ve Gönder</button></>}
        </div>
      ))}
    </div>
  );
}

type Sablon = { kimlik: string; bld_kodu: string; dil: string; meta_adi: string; parametreler: string[]; durum: string; gerekce: string; oneren: string; onay_zamani: string | null };
/** YG-1330, YG-1662: WhatsApp onaylı şablon kütüphanesi; Bilgi İşlem Müdürü önerir ("Onaya Gönder"), Bilgi Teknolojileri ve Firma Yönetimi Direktörü onaylar. */
export function WhatsappSablonlari() {
  const [v, setV] = useState<{ oneriYetkisi: boolean; sablonlar: Sablon[] } | null>(null); const [f, setF] = useState({ bldKodu: '', dil: 'tr', metaAdi: '', parametreler: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/whatsapp-sablonlari').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const gonder = () => void istek('/whatsapp-sablonu', { ...f, parametreler: f.parametreler.split(',').map((x) => x.trim()).filter(Boolean) }).then(() => { setM('Şablon önerisi onaya gönderildi.'); setF({ bldKodu: '', dil: 'tr', metaAdi: '', parametreler: '', gerekce: '' }); yk(); }).catch((e) => setM(e.message));
  return (
    <details><summary>WhatsApp Onaylı Şablonları · {v.sablonlar.filter((x) => x.durum === 'Onaylandı').length}</summary>
      {m && <div className="not" role="status">{m}</div>}
      <div className="ozet">{v.sablonlar.length === 0 ? <>Şablon bulunmamaktadır.<div className="ilk-adim">İlk adım: Meta'da onaylanan şablonu BLD koduyla eşleyip onaya gönderiniz (GENEL şablonu oturum penceresi dışındaki tüm iletiler içindir).</div></> : v.sablonlar.map((x) => <div key={x.kimlik}>{x.bld_kodu} · {x.dil} · {x.meta_adi}{x.parametreler.length ? ` (${x.parametreler.join(', ')})` : ''} · {x.durum} · {x.oneren}</div>)}</div>
      {v.oneriYetkisi && <>
        <label htmlFor="ws-b">BLD Kodu (veya GENEL)</label><input id="ws-b" value={f.bldKodu} onChange={(e) => setF({ ...f, bldKodu: e.target.value })} />
        <label htmlFor="ws-d">Dil</label><select id="ws-d" value={f.dil} onChange={(e) => setF({ ...f, dil: e.target.value })}><option value="tr">Türkçe</option><option value="en">İngilizce</option></select>
        <label htmlFor="ws-m">Meta Şablon Adı</label><input id="ws-m" value={f.metaAdi} onChange={(e) => setF({ ...f, metaAdi: e.target.value })} />
        <label htmlFor="ws-p">Parametreler (virgülle, sırayla)</label><input id="ws-p" value={f.parametreler} onChange={(e) => setF({ ...f, parametreler: e.target.value })} />
        <label htmlFor="ws-g">Gerekçe</label><input id="ws-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
        <button type="button" className="btn2" disabled={!f.bldKodu.trim() || !f.metaAdi.trim() || !f.gerekce.trim()} onClick={gonder}>Onaya Gönder</button>
      </>}
    </details>
  );
}
