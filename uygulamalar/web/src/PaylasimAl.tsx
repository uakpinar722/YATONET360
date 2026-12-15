import { useEffect, useState } from 'react';
import { belgeGonder, istek, type Ben } from './api';
import { Bolum } from './BolumAciklama';

interface Gelen { ad: string; tur: string; veri: string }
interface Secenek { kimlik: string; no: string; yat: string }

const dosyaYap = (g: Gelen) => { const b = atob(g.veri); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new File([u], g.ad, { type: g.tur }); };
const sohbetMi = (g: Gelen) => /\.txt$/i.test(g.ad) && g.tur.startsWith('text/');

/**
 * YG-501: telefonun paylaş menüsünden YATONET 360'a gönderilen fotoğraf, belge ve WhatsApp "Sohbeti dışa aktar" dökümü burada karşılanır.
 * Birinci dokunuş paylaş menüsünde YATONET 360'ı seçmek, ikincisi dosyayı seçmektir; döküm kimin yazdığı ve saatiyle aktarılır (V-1168).
 */
export function PaylasimAl({ ben }: { ben: Ben }) {
  const [gelen, setGelen] = useState<Gelen[] | null>(null); const [l, setL] = useState<Secenek[] | null>(null); const [m, setM] = useState(''); const [calisiyor, setCalisiyor] = useState(false);
  useEffect(() => {
    const al = (e: Event) => { setM(''); setGelen((e as CustomEvent<Gelen[]>).detail); };
    window.addEventListener('yatonet-paylasim', al); return () => window.removeEventListener('yatonet-paylasim', al);
  }, []);
  useEffect(() => {
    if (!gelen) return;
    const ic = ben.grup === 'LGM İç Rolü';
    (ic ? istek<{ kimlik: string; dosya_no: string; yat_adi: string; statu: string }[]>('/dosya?kapsam=benim').then((x) => x.filter((d) => d.statu !== 'Kapalı').map((d) => ({ kimlik: d.kimlik, no: d.dosya_no, yat: d.yat_adi })))
      : istek<{ dosyalar: { kimlik: string; dosyaNo: string; yat: string }[] }>('/portal/ana').then((x) => x.dosyalar.map((d) => ({ kimlik: d.kimlik, no: d.dosyaNo, yat: d.yat }))))
      .then(setL).catch(() => setL([]));
  }, [gelen]);
  if (!gelen) return null;
  const gonder = async (d: Secenek) => {
    setCalisiyor(true); setM(''); let ok = 0; const hata: string[] = [];
    for (const g of gelen) {
      try {
        const f = dosyaYap(g);
        if (sohbetMi(g)) {
          const r = await fetch(`/api/dosya/${d.kimlik}/whatsapp-sohbet?${new URLSearchParams({ dosya: f.name })}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Yatonet': '1' }, body: f, credentials: 'same-origin' });
          const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.hata ?? 'Döküm aktarılamadı.');
        } else {
          const q = new URLSearchParams({ ad: f.name, tur: f.type.startsWith('image/') ? 'Fotoğraf' : 'Dosya Belgesi', bagTuru: 'Dosya', bagKimligi: d.kimlik, kaynak: 'Elden', dosya: f.name });
          const r = await belgeGonder(q, f); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
        }
        ok++;
      } catch (e) { hata.push(`${g.ad}: ${(e as Error).message}`); }
    }
    setCalisiyor(false);
    if (!hata.length) { setGelen(null); setL(null); }
    setM(`${d.no} dosyasına ${ok} öğe gönderildi.${hata.length ? ` Gönderilemeyen: ${hata.join('; ')}` : ''}`);
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pa-b" className="ozet" style={{ position: 'fixed', inset: '10% 4% auto 4%', zIndex: 60, maxHeight: '80vh', overflowY: 'auto' }}>
      <Bolum b="Paylaşılanı Dosyaya Gönder" id="pa-b" />
      <div className="not">{gelen.length} öğe: {gelen.map((g) => (sohbetMi(g) ? `${g.ad} (WhatsApp sohbeti)` : g.ad)).join(', ')}</div>
      {m && <div className="not" role="status">{m}</div>}
      {l === null ? <div className="not">Dosyalarınız yükleniyor…</div> : l.length === 0
        ? <div className="ozet bos">Açık dosyanız bulunmamaktadır.<div className="ilk-adim">İlk adım: Dosyanız açıldığında paylaştığınız belgeyi buradan gönderebilirsiniz.</div></div>
        : l.map((d) => <button key={d.kimlik} className="btn2" disabled={calisiyor} onClick={() => void gonder(d)}>{d.no} · {d.yat}</button>)}
      <div className="dugmeler"><button className="btn2 hayir" disabled={calisiyor} onClick={() => { setGelen(null); setL(null); setM(''); }}>Vazgeç</button></div>
    </div>
  );
}
