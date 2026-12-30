import { useEffect, useState, type FormEvent } from 'react';
import { Aciklama } from './Aciklama';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

interface Secenek { kimlik: string; ad: string; rol: string; rolAdi: string; vekiller: { kimlik: string; ad: string; rol: string }[] }
interface Kayit { kimlik: string; baslangic: string; bitis: string; durum: string; neden: string; asil: string; vekil: string; rol: string; benim: boolean }
const NEDEN = ['İzin', 'Hastalık', 'Görev değişikliği', 'Ayrılık', 'Ulaşım veya olağanüstü durum', 'Diğer'];
const gun = (s: string) => s.split('-').reverse().join('.');

/** YG-1056, YG-1478: vekili birim amiri atar; vekâlet süreli ve en fazla 30 gündür. */
export function VekaletSayfasi() {
  const [v, setV] = useState<{ secenek: Secenek[]; kayitlar: Kayit[] } | null>(null);
  const [tb, setTb] = useState<{ tur: string; asil: string; vekil: string; kapsam: string; baslangic: string; bitis: string }[]>([]);
  const [sec, setSec] = useState(''); const [vekil, setVekil] = useState(''); const [neden, setNeden] = useState('İzin'); const [nedenAciklamasi, setNedenAciklamasi] = useState(''); const [kapsam, setKapsam] = useState('');
  const [bas, setBas] = useState(''); const [bit, setBit] = useState(''); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const yukle = () => istek<{ secenek: Secenek[]; kayitlar: Kayit[] }>('/vekalet').then(setV).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); void istek<typeof tb>('/vekalet/tablo').then(setTb).catch(() => setTb([])); }, []);
  const asil = v?.secenek.find((s) => `${s.kimlik}|${s.rol}` === sec);
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata(''); setNot('');
    try {
      const r = await istek<{ kimlik: string }>('/vekalet', { asil: asil!.kimlik, rol: asil!.rol, vekil, neden, nedenAciklamasi: neden === 'Diğer' ? nedenAciklamasi : undefined, kapsam, baslangic: bas, bitis: bit });
      setNot(`${r.kimlik} numaralı vekâlet tanımlanmıştır; asıl görevliye ve vekile bildirim gönderilmiştir.`);
      setSec(''); setVekil(''); setKapsam(''); setBas(''); setBit(''); void yukle();
    } catch (x) { setHata((x as Error).message); }
  };
  const bitir = (id: string) => istek(`/vekalet/${id}/bitir`, {}).then(yukle).catch((e) => setHata(e.message));
  return (
    <>
      <h1>Vekâlet</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <div className="basari">{not}</div>}
      {v && v.secenek.length > 0 && (
        <form className="ozet" onSubmit={(e) => void gonder(e)}>
          <label htmlFor="v-a">Asıl Görevli</label>
          <select id="v-a" value={sec} onChange={(e) => { setSec(e.target.value); setVekil(''); }}><option value="">Seçiniz</option>{v.secenek.map((s) => <option key={`${s.kimlik}|${s.rol}`} value={`${s.kimlik}|${s.rol}`}>{s.ad} · {s.rolAdi}</option>)}</select>
          <label htmlFor="v-v">Vekil</label>
          <select required id="v-v" value={vekil} disabled={!asil} onChange={(e) => setVekil(e.target.value)}><option value="">Seçiniz</option>{asil?.vekiller.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad} · {k.rol}</option>)}</select>
          {asil && asil.vekiller.length === 0 && <div className="not">Bu role vekâlet edebilecek uygun kişi bulunmamaktadır.<div className="ilk-adim">İlk adım: Bu role uygun kişi tanımlandığında vekil olarak seçilebilir; İnsan Kaynakları ile görüşünüz.</div></div>}
          <label htmlFor="v-n">Vekâlet Nedeni</label>
          <select id="v-n" value={neden} onChange={(e) => setNeden(e.target.value)}>{NEDEN.map((n) => <option key={n}>{n}</option>)}</select>
          {neden === 'Diğer' && <><label htmlFor="v-na">Vekâlet Gerekçesi</label><input required id="v-na" maxLength={300} value={nedenAciklamasi} onChange={(e) => setNedenAciklamasi(e.target.value)} placeholder="Vekâlet nedenini yazınız" /></>}{/* CEO 11.12.2026 */}
          <label htmlFor="v-k">Kapsam</label>
          <textarea required id="v-k" rows={2} value={kapsam} onChange={(e) => setKapsam(e.target.value)} />
          <div className="iki-tarih">
            <div><label htmlFor="v-b">Başlangıç Tarihi</label><input required id="v-b" type="date" value={bas} onChange={(e) => setBas(e.target.value)} /></div>
            <div><label htmlFor="v-s">Bitiş Tarihi</label><input required id="v-s" type="date" value={bit} onChange={(e) => setBit(e.target.value)} /></div>
          </div>
          <Aciklama>Vekâlet en fazla 30 gün olabilir; bitiş tarihinde kendiliğinden kapanır.</Aciklama>
          <button className="btn" disabled={!asil || !vekil || !kapsam.trim() || !bas || !bit || (neden === 'Diğer' && nedenAciklamasi.trim().length < 5)}>Vekâlet Tanımla</button>
        </form>
      )}
      {v && v.secenek.length === 0 && <Bos m="Vekil atayabileceğiniz bağlı personel bulunmamaktadır." adim="Size bağlı personel tanımlandığında vekil seçebilirsiniz; İnsan Kaynakları ile görüşünüz." />}
      <Bolum b="Vekâlet Tablosu" />{/* YG-1057: kim kime vekâlet ediyor */}
      {tb.length === 0 ? <Bos m="Yürürlükte vekâlet bulunmamaktadır." adim="Yokluğunuz için vekili Vekâlet Tanımla ile atayınız." /> : <div className="tablo"><STablo className="kartli">
        <thead><tr><th>Asıl Görevli</th><th>Vekil</th><th>Tür</th><th>Kapsam</th><th>Tarih</th></tr></thead>
        <tbody>{tb.map((k, n) => <tr key={n}><td data-ad="Asıl Görevli">{k.asil}</td><td data-ad="Vekil">{k.vekil}</td><td data-ad="Tür">{k.tur}</td><td data-ad="Kapsam">{k.kapsam}</td><td data-ad="Tarih">{gun(k.baslangic)} – {gun(k.bitis)}</td></tr>)}</tbody>
      </STablo></div>}
      <Bolum b="Vekâlet Kayıtları" />
      {v?.kayitlar.length === 0 && <Bos m="Vekâlet kaydı bulunmamaktadır." adim="Tanımladığınız vekâletler burada geçmişiyle görünür." />}
      {v && v.kayitlar.length > 0 && (
        <div className="tablo"><STablo className="kartli">
          <thead><tr><th>No</th><th>Asıl Görevli</th><th>Vekil</th><th>Rol</th><th>Tarih</th><th>Durum</th><th /></tr></thead>
          <tbody>{v.kayitlar.map((k) => (
            <tr key={k.kimlik}>
              <td data-ad="No">{k.kimlik}</td><td data-ad="Asıl Görevli">{k.asil}</td><td data-ad="Vekil">{k.vekil}</td><td data-ad="Rol">{k.rol}</td>
              <td data-ad="Tarih">{gun(k.baslangic)} – {gun(k.bitis)}</td><td data-ad="Durum">{k.durum}</td>
              <td data-ad="İşlem">{k.benim && k.durum === 'Aktif' ? <button className="btn2 kucuk hayir" onClick={() => void bitir(k.kimlik)}>Sonlandır</button> : '—'}</td>
            </tr>
          ))}</tbody>
        </STablo></div>
      )}
    </>
  );
}
