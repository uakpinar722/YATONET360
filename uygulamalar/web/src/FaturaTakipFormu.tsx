import { AD } from './AlanDeger';
import { STablo } from './SiraliTablo';
import { useState } from 'react';
import { istek } from './api';
import { eur, tarih, tarihSaat, dosyaEt } from './bicim';
import { Bolum } from './BolumAciklama';

type N = string | number | boolean | null;
interface V { formKodu: string; dosyaNo: string; yat?: string | null; proforma: Record<string, N>; muhatap: Record<string, N> | null; teknikKabulZamani: string | null; fatura: Record<string, N>; vade: string | null; tahsilEdilenEur: string; kalanEur: number; gecikmeGun: number; tahsilatlar: { tarih: string; tutar_eur: string; kanal: string; referans: string | null }[]; alacakTakip: { basamak: string; sorumlu_rol: string; zaman: string }[] }
const S = (x: N | undefined) => (x === null || x === undefined || x === '' ? '---' : String(x));

/** YG-640: FR-TIC-010 Müşteri Faturası, Tahsilat ve Alacak Takip Formu; proforma formun içindedir. */
export function FaturaTakipFormu({ id }: { id: string }) {
  const [v, setV] = useState<V | null>(null); const [h, setH] = useState('');
  if (!v) return <button className="btn2 kucuk" onClick={() => void istek<V>(`/fatura/${id}/takip-formu`).then(setV).catch((e) => setH(e.message))}>Takip Formu{h ? ` (${h})` : ''}</button>;
  const p = v.proforma; const f = v.fatura; const m = v.muhatap;
  return <div className="ozet"><b>{v.formKodu} · Müşteri Faturası, Tahsilat ve Alacak Takip Formu · {dosyaEt(v.dosyaNo, v.yat)}</b>
    <Bolum b="Proforma" />
    <div>{S(p.proformaNo)} · {tarihSaat(p.tarih as string)} · Hazırlayan: {S(p.hazirlayan)} · Teklif: {S(p.teklif)}</div>
    <div>KDV Hariç: {eur(p.kdvHaricEur as string)} · KDV ({S(p.kdvDurumu)}{p.kdvOrani ? ` %${S(p.kdvOrani)}` : ''}): {eur(p.kdvEur as string)}{p.tevkifatEur ? ` · Tevkifat: ${eur(p.tevkifatEur as string)}` : ''} · Toplam: {eur(p.toplamEur as string)}</div>
    <Bolum b="Muhatap" />
    <div>{S(p.muhatapTuru)}{m ? ` · ${S(m.unvan)}${m.vergi_no ? ` · ${S(m.vergi_dairesi)} ${S(m.vergi_no)}` : ''}${m.hasar_no ? ` · Hasar Dosya No: ${S(m.hasar_no)}` : ''}${m.adres ? ` · ${S(m.adres)}` : ''}` : ''}</div>
    <AD et="Teknik Kabul">{v.teknikKabulZamani ? tarihSaat(v.teknikKabulZamani) : '---'}</AD>
    <Bolum b="Fatura" />
    <div>{S(f.durum)} · No: {S(f.faturaNo)} · Tarih: {tarih(f.faturaTarihi as string | null)} · Kur: {S(f.kur)} ({tarih(f.kurTarihi as string | null)}{f.kurKaynagi ? `, ${S(f.kurKaynagi)}` : ''}) · Toplam TL: {S(f.toplamTl)} · PDF: {f.pdf ? 'Var' : 'Yok'}</div>
    <div>Muhasebeye İletim: {f.muhasebeyeIletim ? tarihSaat(f.muhasebeyeIletim as string) : '---'}{f.gecIslendi ? ' · 8 saati aşarak işlendi' : ''}</div>
    <Bolum b="Tahsilat ve Alacak" />
    <div>Vade: {tarih(v.vade)} · Tahsil Edilen: {eur(v.tahsilEdilenEur)} · Kalan: {eur(v.kalanEur)}{v.gecikmeGun ? ` · ${v.gecikmeGun} gün gecikmede` : ''}</div>
    {v.tahsilatlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th className="tutar">Tutar</th><th>Kanal</th><th>Referans</th></tr></thead>
      <tbody>{v.tahsilatlar.map((x, n) => <tr key={n}><td data-ad="Tarih" className="sut-dar"><b>{tarih(x.tarih)}</b></td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td><td data-ad="Kanal">{x.kanal}</td><td data-ad="Referans">{x.referans || '—'}</td></tr>)}</tbody></STablo></div>}
    {v.alacakTakip.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Basamak</th><th>Sorumlu Rol</th></tr></thead>
      <tbody>{v.alacakTakip.map((x, n) => <tr key={`a${n}`}><td data-ad="Zaman" className="sut-dar"><b>{tarihSaat(x.zaman)}</b></td><td data-ad="Basamak">{x.basamak}</td><td data-ad="Sorumlu Rol">{x.sorumlu_rol}</td></tr>)}</tbody></STablo></div>}
    <button className="btn2 kucuk" onClick={() => setV(null)}>Kapat</button>
  </div>;
}
