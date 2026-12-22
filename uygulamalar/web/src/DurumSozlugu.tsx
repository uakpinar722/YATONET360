import { useEffect, useState } from 'react';
import { tarih } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type Tanim = { is_anlami: string; giris_kosulu: string; cikis_kosulu: string; yetkili_rol: string; izinli_gecisler: string[]; zorunlu_aciklama: boolean; sure_durur: boolean; otomatik_bildirim: string | null; musteri_adi: string | null };
type V = { turler: { kayit_turu: string; alan: string; durumlar: string[]; tanimlar: { durum: string; tanim: Tanim | null }[] }[]; yetkili: boolean; ozet: { tur: number; durum: number; tanimli: number }; cakisma: { durum: string; anlamlar: string[] }[]; ihlaller: { kayit_turu: string; eski: string; yeni: string | null; sayi: number; son: string }[] };
/** YG-1365: birleşik durum sözlüğü. */
export function DurumSozlugu() {
  const [v, setV] = useState<V | null>(null); const [q, setQ] = useState(''); const [f, setF] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/durum-sozlugu').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const k = q.trim().toLocaleLowerCase('tr');
  const liste = k.length < 2 ? [] : v.turler.filter((t) => t.kayit_turu.includes(k) || t.durumlar.some((d) => d.toLocaleLowerCase('tr').includes(k)));
  const al = (a: string, et: string) => <span key={a}><label htmlFor={`ds-${a}`}>{et}</label><input id={`ds-${a}`} value={f[a] ?? ''} onChange={(e) => setF({ ...f, [a]: e.target.value })} /></span>;
  const sec = (t: string, d: string, x: Tanim | null) => setF({ tur: t, durum: d, anlam: x?.is_anlami ?? '', giris: x?.giris_kosulu ?? '', cikis: x?.cikis_kosulu ?? '', rol: x?.yetkili_rol ?? '', gecis: (x?.izinli_gecisler ?? []).join(', '), aciklama: x?.zorunlu_aciklama ? '1' : '', sure: x?.sure_durur ? '1' : '', bildirim: x?.otomatik_bildirim ?? '', musteri: x?.musteri_adi ?? '' });
  return <details><summary><span className="oz-bas">Durum Sözlüğü</span><span className="oz-ek">{v.ozet.tanimli}/{v.ozet.durum} durum tanımlı{v.ihlaller.length ? ` · ${v.ihlaller.length} türde kurala aykırı durum değişikliği` : ''}</span></summary><Talimat b="Durum Sözlüğü" />{m && <div className="not" role="status">{m}</div>}
    {v.ihlaller.length > 0 && <><Bolum b="Sözlükte İzinli Olmayan Geçişler · Son 90 Gün" />{v.ihlaller.map((x) => <div key={`${x.kayit_turu}|${x.eski}|${x.yeni}`} className="not">{x.kayit_turu}: {x.eski} → {x.yeni ?? '---'} · {x.sayi} kez · Son Tarih: {tarih(x.son)}</div>)}</>}
    {v.cakisma.map((c) => <div className="soru hata" key={c.durum}><span>"{c.durum}" farklı anlamlarla tanımlı: {c.anlamlar.join(' | ')}</span></div>)}
    <label htmlFor="ds-ara">Kayıt Türü veya Durum Ara</label><input id="ds-ara" value={q} onChange={(e) => setQ(e.target.value)} />
    {liste.slice(0, 30).map((t) => <div key={`${t.kayit_turu}.${t.alan}`}><Bolum b="Kayıt Türü Durumları" ad={`${t.kayit_turu} · ${t.alan}`} />{t.tanimlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Durum</th><th>İş Anlamı</th><th>Yetkili</th><th>Geçiş</th><th className="sut-dar">Süre</th><th className="sut-dar">Açıklama</th><th>Müşteriye</th>{v.yetkili && <th className="sut-dar" />}</tr></thead>
      <tbody>{t.tanimlar.map(({ durum, tanim }) => <tr key={durum}><td data-ad="Durum"><b>{durum}</b>{!tanim && <> <em className="rozet kirmizi">Tanımsız</em></>}</td><td data-ad="İş Anlamı">{tanim?.is_anlami ?? '—'}</td><td data-ad="Yetkili">{tanim?.yetkili_rol ?? '—'}</td><td data-ad="Geçiş">{tanim?.izinli_gecisler.length ? tanim.izinli_gecisler.join(', ') : '—'}</td><td data-ad="Süre" className="sut-dar">{tanim?.sure_durur ? <em className="rozet sari">Süre Durur</em> : '—'}</td><td data-ad="Açıklama" className="sut-dar">{tanim?.zorunlu_aciklama ? <em className="rozet lac">Açıklama Zorunlu</em> : '—'}</td><td data-ad="Müşteriye">{tanim?.musteri_adi || '—'}</td>
      {v.yetkili && <td className="sut-dar"><button className="btn2 kucuk birincil" onClick={() => sec(t.kayit_turu, durum, tanim)}>Düzenle</button></td>}</tr>)}</tbody></STablo></div>}</div>)}
    {v.yetkili && f.tur && <div className="tam"><Bolum b="Durum Tanımını Düzenle" ad={`${f.tur} · ${f.durum}`} />{al('anlam', 'İş Anlamı')}{al('giris', 'Giriş Koşulu')}{al('cikis', 'Çıkış Koşulu')}{al('rol', 'Yetkili Rol')}{al('gecis', 'İzinli Geçişler (virgülle)')}{al('bildirim', 'Otomatik Bildirim')}{al('musteri', 'Müşteriye Görünen Ad')}
      <label className="kutu"><input type="checkbox" checked={f.aciklama === '1'} onChange={(e) => setF({ ...f, aciklama: e.target.checked ? '1' : '' })} /><span>Açıklama zorunlu</span></label>
      <label className="kutu"><input type="checkbox" checked={f.sure === '1'} onChange={(e) => setF({ ...f, sure: e.target.checked ? '1' : '' })} /><span>Bu durumda süre durur</span></label>
      <button className="btn2 kucuk birincil" onClick={() => void istek('/durum-sozlugu', { kayitTuru: f.tur, durum: f.durum, isAnlami: f.anlam, girisKosulu: f.giris, cikisKosulu: f.cikis, yetkiliRol: f.rol, izinliGecisler: (f.gecis ?? '').split(',').map((x) => x.trim()).filter(Boolean), zorunluAciklama: f.aciklama === '1', sureDurur: f.sure === '1', otomatikBildirim: f.bildirim, musteriAdi: f.musteri }).then((r) => { setM((r as { oneri?: string }).oneri ? 'Değişiklik CEO onayına gönderildi; onaylanınca sözlüğe işlenir ve belge uyarlama görevi açılır.' : 'Kaydedildi; belge uyarlama görevi açıldı.'); setF({}); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div>}</details>;
}
