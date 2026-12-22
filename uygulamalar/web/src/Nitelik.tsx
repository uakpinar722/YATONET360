import { Blok } from './SiradakiAdim';
import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { eur, sayiOku } from './bicim';
import { Bolum } from './BolumAciklama';

type Nitelik = { rol: string; kademe: number | null; birim: string | null; limitEur: number | null; kaynak: string };
type OY = { duzenler: boolean; ben?: string; satirlar: { kullanici: string; ad: string | null; nitelik: Nitelik[] }[]; makamlar: { rol: string; limitEur: number | null }[] };

/** YG-164, YAP-2: onay makamı kullanıcı niteliğidir (kademe + birim + limit). Kişi kendi niteliğini görür; CEO kişiye özel limiti gerekçeyle tanımlar. */
/** CEO 14.12.2026: Profil'de yalnız kişinin kendi niteliği; herkesin tablosu ve limit tanımı (YAP-2) Sistem Ayarları ve Parametreler sayfasında (tum). */
export function OnayYetkisi({ tum = false }: { tum?: boolean }) {
  const [v, setV] = useState<OY | null>(null); const [f, setF] = useState({ kullanici: '', rol: 'Ticari İşler Direktörü', limit: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<OY>('/onay-yetkisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const satirlar = tum ? v.satirlar : v.satirlar.filter((s) => (v.ben ? s.kullanici === v.ben : v.satirlar.length === 1));
  if (tum && !v.duzenler) return null;
  if (!satirlar.some((s) => s.nitelik.length)) return null;
  const sinir = (n: Nitelik) => (n.kaynak === 'Limitsiz' ? 'Limitsiz' : n.kaynak === 'Parasal Yetki Yok' ? 'Parasal son onay yetkisi yok' : `${eur(n.limitEur)} (${n.kaynak})`);
  return <div className="blok"><Bolum b="Onay Yetkisi" />
    {/* CEO 14.12.2026: estetik tablo, renkli satırlar; limit rozette (yeşil: limitli, lacivert: limitsiz, gri: parasal yetki yok). */}
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kişi</th><th>Rol</th><th className="sut-dar">Kademe</th><th>Birim</th><th className="sut-dar">Parasal Son Onay</th></tr></thead>
      <tbody>{satirlar.flatMap((s) => s.nitelik.map((n, j) => <tr key={`${s.kullanici}-${n.rol}`}>
        <td data-ad="Kişi" className="sut-dar">{j === 0 ? <b>{s.ad ?? '—'}</b> : ''}</td>
        <td data-ad="Rol">{n.rol}</td>
        <td data-ad="Kademe" className="sut-dar">{n.kademe ?? '—'}</td>
        <td data-ad="Birim">{n.birim ?? '—'}</td>
        <td data-ad="Parasal Son Onay" className="sut-dar"><em className={`rozet ${n.kaynak === 'Limitsiz' ? 'lac' : n.kaynak === 'Parasal Yetki Yok' ? 'gri' : 'yesil'}`}>{n.kaynak === 'Parasal Yetki Yok' ? 'Yetki Yok' : sinir(n)}</em></td>
      </tr>))}</tbody></STablo></div>
    {tum && v.duzenler && <>
      <div className="not">Makam limitleri: {v.makamlar.map((x) => `${x.rol} ${x.limitEur === null ? 'limitsiz' : eur(x.limitEur)}`).join(' · ')}</div>
      {m && <div className="not" role="status">{m}</div>}
      <div className="yan"><label htmlFor="oy-k">Kişi</label><select id="oy-k" value={f.kullanici} onChange={(e) => setF({ ...f, kullanici: e.target.value })}><option value="">Seçiniz</option>{v.satirlar.map((s) => <option key={s.kullanici} value={s.kullanici}>{s.ad}</option>)}</select>
      <label htmlFor="oy-r">Makam</label><select id="oy-r" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}><option>Ticari İşler Direktörü</option><option>Genel Müdür Yardımcısı</option></select>
      <label htmlFor="oy-l">Limit (EUR, KDV Hariç)</label><input id="oy-l" inputMode="decimal" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /></div>
      <label htmlFor="oy-g">Gerekçe</label><input id="oy-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <button className="btn2 birincil" disabled={!f.kullanici || !f.limit} onClick={() => void istek('/onay-yetkisi', { kullanici: f.kullanici, rol: f.rol, limitEur: sayiOku(f.limit), gerekce: f.gerekce }).then(() => { setM('Onay yetkisi kaydedildi.'); setF({ ...f, limit: '', gerekce: '' }); return yk(); }).catch((e: Error) => setM(e.message))}>Kaydet</button>
    </>}</div>;
}

type Pol = { sinif: string; gosterim: string; indirme: string; paylasimGun: number; paylasimIzni: string[]; gunluk: string; sifreleme: string; yedek: string; imha: string };
/** YG-1176, TN-29: bilgi sınıfının gösterim, indirme, paylaşım, günlükleme, şifreleme, yedek ve imha davranışı ile kayıt türlerinin sınıf dağılımı. */
export function BilgiSinifiPolitikasi() {
  const [v, setV] = useState<{ politika: Pol[]; sayim: Record<string, number> } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/bilgi-sinifi/politika').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  // EKSD-24 (CEO 22.12.2026): teknik şifreleme ve yedek ayrıntısı tabloda değil, bölümün ? açıklamasındadır.
  return <div className="blok"><Bolum b="Bilgi Sınıfı Politikası" />
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Sınıf</th><th>Gösterim</th><th>İndirme</th><th>Bağlantıyla Paylaşım</th><th>Günlükleme</th><th>İmha</th><th>Kayıt Türü</th></tr></thead>
      <tbody>{v.politika.map((p) => <tr key={p.sinif}><td data-ad="Sınıf">{p.sinif}</td><td data-ad="Gösterim">{p.gosterim}</td><td data-ad="İndirme">{p.indirme}</td><td data-ad="Bağlantıyla Paylaşım">{p.paylasimGun ? `En çok ${p.paylasimGun} gün · ${p.paylasimIzni.join(', ')}` : 'Paylaşılmaz'}</td>
        <td data-ad="Günlükleme">{p.gunluk}</td><td data-ad="İmha">{p.imha}</td><td data-ad="Kayıt Türü">{v.sayim[p.sinif] ?? 0}</td></tr>)}</tbody></STablo></div></div>;
}

/** YG-099: yabancı bayraklı yatta gümrük müşaviri görevlendirme talimatı (BLD-109); önizleme, gönderim ve gönderim geçmişi. */
export function GumrukTalimati({ dosya }: { dosya: string }) {
  const [on, setOn] = useState<string | null | undefined>(undefined); const [f, setF] = useState({ ad: '', eposta: '', dil: 'tr' }); const [m, setM] = useState('');
  const [l, setL] = useState<{ kimlik: string; musavir_adi: string; eposta: string; zaman: string; gonderen: string }[]>([]);
  const onizle = (g = f) => istek<{ metin: string }>(`/dosya/${dosya}/gumruk-musaviri/onizleme`, { ad: g.ad, dil: g.dil }).then((r) => setOn(r.metin)).catch(() => setOn(null));
  const yk = () => istek<typeof l>(`/dosya/${dosya}/gumruk-musaviri`).then(setL).catch(() => setL([]));
  useEffect(() => { void onizle(); void yk(); }, [dosya]);
  if (!on) return null; // yalnız yabancı bayraklı yatta
  return <div className="blok"><Bolum b="Gümrük Müşaviri Talimatı" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Gümrük Müşaviri</th><th>E-posta</th><th>Gönderen</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Zaman" className="sut-dar"><b>{new Date(x.zaman).toLocaleString('tr-TR')}</b></td><td data-ad="Gümrük Müşaviri">{x.musavir_adi}</td><td data-ad="E-posta">{x.eposta}</td><td data-ad="Gönderen">{x.gonderen}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="gm-a">Gümrük Müşaviri</label><input id="gm-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} onBlur={() => void onizle()} />
    <label htmlFor="gm-e">E-posta</label><input id="gm-e" type="email" value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
    <label htmlFor="gm-d">Dil</label><select id="gm-d" value={f.dil} onChange={(e) => { const g = { ...f, dil: e.target.value }; setF(g); void onizle(g); }}><option value="tr">Türkçe</option><option value="en">İngilizce</option></select></div>
    <div className="ozet tam-metin">{on}</div>
    <button className="btn2 birincil" disabled={!f.ad || !f.eposta} onClick={() => void istek(`/dosya/${dosya}/gumruk-musaviri`, f).then(() => { setM('Talimat gümrük müşavirine gönderildi.'); return yk(); }).catch((e: Error) => setM(e.message))}>Talimatı Gönder</button></div>;
}

/** YG-1161: dosyanın erişim düzeyi (bilgi sınıfı); Kritik düzeyde dosyayı yalnız erişim grubu ile CEO ve GMY görür. */
export function ErisimSeviyesi({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ seviye: string; secenekler: string[]; duzenler: boolean } | null>(null); const [f, setF] = useState({ seviye: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${dosya}/erisim-seviyesi`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v) return null;
  return <Blok anahtar="Erişim Düzeyi" baslik={`Erişim Düzeyi: ${v.seviye}`} sade><div className="blok">{m && <div className="not" role="status">{m}</div>}
    {v.duzenler && <><label htmlFor="es-s">Yeni Erişim Düzeyi</label><select id="es-s" value={f.seviye} onChange={(e) => setF({ ...f, seviye: e.target.value })}><option value="">Seçiniz</option>{v.secenekler.filter((x) => x !== v.seviye).map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="es-g">Gerekçe</label><input id="es-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.seviye || !f.gerekce.trim()} onClick={() => void istek(`/dosya/${dosya}/erisim-seviyesi`, f).then(() => { setM('Erişim düzeyi değiştirildi.'); setF({ seviye: '', gerekce: '' }); return yk(); }).catch((e: Error) => setM(e.message))}>Kaydet</button></>}</div></Blok>;
}
