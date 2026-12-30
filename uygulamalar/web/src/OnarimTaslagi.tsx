import { EksikSatiri } from './Eksik';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { TaslakNotu, taslakTemizle, taslakVar, useTaslakDurum } from './taslak'; // TST-E
import { eur, miktar as miktarYaz } from './bicim';
import { Blok } from './SiradakiAdim';
import { STablo } from './SiraliTablo';

/**
 * F2b (CEO 26.12.2026): onarım iş emri onaylı tekliften dolu gelir. Program eksper veya sigorta onayından sonra taslağı hazırlar (firma, onaylanan kalemler,
 * miktar, kabul ölçütü, firma bedeli, beklenen teknik sonuç) ve F4 ile doğrudan onaya gönderir; bu bölüm yalnız gönderim engelde kalınca görünür. Teknik Müdür (İSE-1) burada kontrol eder, gerekirse kapsamı, teknik sonucu ve tarihleri düzeltir ve
 * tek düğmeyle onay zincirine gönderir. Ruhsat ve kimlik belgesi eksikse uyarı görünür; gönderimi engellemez. Taslak yoksa bölüm hiç görünmez.
 */
type Taslak = { kimlik: string; isEmriNo: string; firma: string; teklif: string; yer: string; kapsam: string; teknikSonuc: string | null; bedel: number | null; kalemler: { sira: number; aciklama: string; miktar: number; birim: string; kabulOlcutu: string | null; satir: string | null }[] };
type Yanit = { taslak: Taslak | null; belgeUyarisi?: string | null; kontrolEder?: boolean; engel?: string | null };

export function OnarimTaslagi({ id, yenile }: { id: string; yenile: () => unknown }) {
  const [v, setV] = useState<Yanit | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const TK = `onarim-taslagi:${id}`; const [f, setF] = useTaslakDurum(TK, 'f', { kapsam: '', ts: '', yer: '', bas: '', bit: '' }); // TST-E
  const yukle = () => istek<Yanit>(`/dosya/${id}/onarim-taslagi`).then((r) => { setV(r); if (r.taslak && !taslakVar(TK)) setF({ kapsam: r.taslak.kapsam, ts: r.taslak.teknikSonuc ?? '', yer: r.taslak.yer, bas: '', bit: '' }); });
  useEffect(() => { void yukle().catch(() => setV(null)); }, [id]);
  if (!v?.taslak) return null;
  const t = v.taslak;
  const olcutsuz = t.kalemler.filter((k) => !k.kabulOlcutu?.trim()).length;
  const eksik = [!f.kapsam.trim() && 'Kapsam', !f.ts.trim() && 'Beklenen Teknik Sonuç', !f.yer.trim() && 'Uygulama Yeri', f.bas && f.bit && f.bit < f.bas && 'Hedef Bitiş başlangıçtan önce olamaz'].filter(Boolean) as string[];
  const gonder = async () => {
    setHata(''); setNot('');
    try {
      const r = await istek<{ uyarilar?: string[] }>(`/dosya/${id}/is-emri`, { taslak: t.kimlik, kapsam: f.kapsam, teknikSonuc: f.ts, yer: f.yer, baslangic: f.bas || undefined, bitis: f.bit || undefined });
      taslakTemizle(TK); setNot(`İş emri onaya gönderildi.${r?.uyarilar?.length ? ` ${r.uyarilar.join(' ')}` : ''}`); await yukle(); await yenile();
    } catch (x) { setHata((x as Error).message); }
  };
  return <Blok baslik="Onarım İş Emri Taslağı">
    {hata && <div className="hata" role="alert">{hata}</div>}{not && <div className="not" role="status">{not}</div>}<TaslakNotu onek={TK} />
    {/* F4 (CEO 26.12.2026): iş emri normalde kendiliğinden onaya gider; bu bölüm yalnız program gönderemediğinde (engel) görünür. */}
    <div className="not" role="status">{v.engel ? `Program iş emrini kendiliğinden onaya gönderemedi: ${v.engel} ` : ''}{v.kontrolEder ? ((v.engel ?? '').startsWith('Bu işlem için kanıt bekleniyor') ? 'Teknik Müdür Uyum Görevleri bölümünde kanıtı yükler, Operasyon Müdürü doğrular; ardından Kontrol Ettim, Onaya Gönder deyiniz.' : 'Eksiği giderip Kontrol Ettim, Onaya Gönder deyiniz.') : 'Dosyanın Teknik Müdürü eksiği giderip onaya gönderir.'}</div>
    {v.belgeUyarisi && <div className="uyari" role="note">⚠ {v.belgeUyarisi}</div>}
    <div className="not">{t.isEmriNo} · Firma: {t.firma} · Teklif: {t.teklif}{t.bedel !== null ? ` · Firma Bedeli: ${eur(t.bedel)}` : ''}</div>
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sıra</th><th>Kalem</th><th className="sut-dar">Miktar</th><th>Kabul Ölçütü</th></tr></thead>
      <tbody>{t.kalemler.map((k) => <tr key={k.sira}><td data-ad="Sıra" className="sut-dar">{k.sira}</td><td data-ad="Kalem"><b>{k.aciklama}</b></td><td data-ad="Miktar" className="sut-dar">{miktarYaz(k.miktar)} {k.birim}</td><td data-ad="Kabul Ölçütü">{k.kabulOlcutu?.trim() || '—'}</td></tr>)}</tbody></STablo></div>
    {olcutsuz > 0 && <div className="uyari" role="note">{olcutsuz} kalemde kabul ölçütü yok; Beklenen Teknik Sonuç alanında yazınız.</div>}
    {v.kontrolEder && <>
      <label htmlFor="ot-k">Kapsam</label><textarea id="ot-k" rows={4} value={f.kapsam} onChange={(e) => setF({ ...f, kapsam: e.target.value })} />
      <label htmlFor="ot-ts">Beklenen Teknik Sonuç</label><textarea id="ot-ts" rows={4} value={f.ts} onChange={(e) => setF({ ...f, ts: e.target.value })} />
      <label htmlFor="ot-y">Uygulama Yeri</label><input id="ot-y" value={f.yer} onChange={(e) => setF({ ...f, yer: e.target.value })} />
      <div className="iki-tarih"><div><label htmlFor="ot-bs">Planlanan Başlangıç</label><input id="ot-bs" type="date" value={f.bas} onChange={(e) => setF({ ...f, bas: e.target.value })} /></div><div><label htmlFor="ot-bt">Hedef Bitiş</label><input id="ot-bt" type="date" value={f.bit} onChange={(e) => setF({ ...f, bit: e.target.value })} /></div></div>
      <EksikSatiri eksik={eksik} eylem="Onaya gönderilemez" />
      <button type="button" className="btn2 birincil" disabled={eksik.length > 0} onClick={() => void gonder()}>Kontrol Ettim, Onaya Gönder</button>
    </>}
  </Blok>;
}
