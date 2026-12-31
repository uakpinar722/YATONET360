import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { Bos } from './Bos';
import { tarihSaat } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { BolumeGit } from './DosyaBag';
import { STablo } from './SiraliTablo';

type K = { oran: number | null; kesintiDakika: number | null };
type V = { uretim: string; kullanilabilirlik: { son24Saat: K; son7Gun: K }; akislar: { akis: string; adet: number; hata: number; hataOrani: number; ortalama_ms: number; azami_ms: number; hedefMs: number; ucGecikmeOrani: number }[]; kapasite: { vt_mb: number; baglanti: number; azami_baglanti: number; belge: number; acik_dosya: number }; kuyruk: { gonderim: number; gonderim_en_eski_dk: number | null; gonderim_tekrar: number; belge_uretim: number; geciken_is: number }; terk: { suresi_dolan_davet: number; bekleyen_talep: number; eski_taslak_teklif: number; ilk_girisi_bitmeyen: number } };
/** YG-778: kullanılabilirlik, yanıt süresi, kapasite, kuyruk ve terk edilen akışlar. */
export function SistemIzleme() {
  const [v, setV] = useState<V | null>(null);
  useEffect(() => { void istek<V>('/sistem-izleme').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  // CEO 14.12.2026: göstergeler kutucuk; renk yalnız sistemde tanımlı eşiklerden (kesinti var/yok, akışta hata %1 ve uç gecikme %5, bağlantıda %80 kapasite uyarısı); her kutucukta ne yapılacağı yazar.
  const tr = (n: number) => n.toLocaleString('tr-TR');
  const kul = (et: string, x: K) => <Kpi et={et} renk={x.oran === null ? 'brz' : x.kesintiDakika ? 'sari' : 'yesil'} deger={x.oran === null ? 'Ölçüm yok' : `%${tr(x.oran)}`}
    alt={x.oran === null ? 'Ölçüm birikince görünür.' : x.kesintiDakika ? `Kesinti ${tr(x.kesintiDakika)} dk · kesinti kayıtlarını inceleyiniz.` : 'Kesinti yok.'} />;
  const bagOran = v.kapasite.azami_baglanti ? v.kapasite.baglanti / v.kapasite.azami_baglanti : 0;
  const t = v.terk; const terkToplam = t.suresi_dolan_davet + t.bekleyen_talep + t.eski_taslak_teklif + t.ilk_girisi_bitmeyen;
  return <details><summary><span className="oz-bas">Sistem İzleme</span><span className="oz-ek">{v.akislar.some((x) => x.hataOrani > 1 || x.ucGecikmeOrani > 5) || v.kuyruk.gonderim_tekrar || v.kuyruk.geciken_is ? 'Dikkat gerektiren gösterge var' : 'Olağan'}</span></summary><Talimat b="Sistem İzleme" /><Aciklama>{`Üretim: ${ay(tarihSaat(v.uretim))}`}</Aciklama>
    <Bolum b="Kullanılabilirlik" /><div className="kpi-satiri">{kul('Son 24 Saat', v.kullanilabilirlik.son24Saat)}{kul('Son 7 Gün', v.kullanilabilirlik.son7Gun)}</div>
    <Bolum b="Kritik İş Akışları (Son 24 Saat)" />{v.akislar.length ? <><div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Akış</th><th className="sut-dar sayi">İstek</th><th className="sut-dar sayi">Hata</th><th className="sut-dar sayi">Ortalama</th><th className="sut-dar sayi">En Uzun</th><th className="sut-dar sayi">Hedef</th><th className="sut-dar sayi">Hedefi Aşan</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.akislar.map((x) => { const kotu = x.hataOrani > 1 || x.ucGecikmeOrani > 5; return <tr key={x.akis}><td data-ad="Akış"><b>{x.akis}</b></td><td data-ad="İstek" className="sut-dar sayi">{tr(x.adet)}</td>
        <td data-ad="Hata" className="sut-dar sayi">%{tr(x.hataOrani)}</td><td data-ad="Ortalama" className="sut-dar sayi">{tr(x.ortalama_ms)} ms</td><td data-ad="En Uzun" className="sut-dar sayi">{tr(x.azami_ms)} ms</td><td data-ad="Hedef" className="sut-dar sayi">{tr(x.hedefMs)} ms</td>
        <td data-ad="Hedefi Aşan" className="sut-dar sayi">%{tr(x.ucGecikmeOrani)}</td><td data-ad="Durum" className="sut-dar">{kotu ? <em className="rozet kirmizi">İnceleyiniz</em> : <em className="rozet yesil">Olağan</em>}</td></tr>; })}</tbody></STablo></div>
      <Aciklama>Hata oranı %1'i veya hedefi aşan istek oranı %5'i geçen akış kırmızıdır; ilgili akışın hata kayıtlarını Bilgi İşlem inceler.</Aciklama></> : <Bos m="Ölçüm bulunmamaktadır." adim="Kritik iş akışları çalıştıkça son 24 saatin ölçümleri burada görünür." />}
    <Bolum b="Kapasite" /><div className="kpi-satiri">
      <Kpi et="Veri Tabanı" renk="brz" deger={`${tr(v.kapasite.vt_mb)} MB`} alt="Büyüme eğilimini aylık izleyiniz." />
      <Kpi et="Bağlantı" renk={bagOran >= 0.8 ? 'sari' : 'yesil'} deger={`${v.kapasite.baglanti} / ${v.kapasite.azami_baglanti}`} alt={bagOran >= 0.8 ? 'Kapasitenin %80\'i aşıldı; bağlantı havuzunu gözden geçiriniz.' : 'Kapasite yeterli.'} />
      <Kpi et="Belge" renk="brz" deger={tr(v.kapasite.belge)} alt="Sistemde kayıtlı belge sayısı." />
      <Kpi et="Açık Dosya" renk="brz" deger={tr(v.kapasite.acik_dosya)} alt="Kapanmamış dosya sayısı." /></div>
    <Bolum b="Kuyruk" /><div className="kpi-satiri">
      <Kpi et="Bekleyen Gönderim" renk={v.kuyruk.gonderim ? 'sari' : 'yesil'} deger={tr(v.kuyruk.gonderim)} alt={v.kuyruk.gonderim_en_eski_dk !== null ? `En eski ${v.kuyruk.gonderim_en_eski_dk} dk bekliyor.` : 'Bekleyen yok.'} />
      <Kpi et="Tekrar Deneyen" renk={v.kuyruk.gonderim_tekrar ? 'kirmizi' : 'yesil'} deger={tr(v.kuyruk.gonderim_tekrar)} alt={v.kuyruk.gonderim_tekrar ? 'Sağlayıcı bağlantısını kontrol ediniz.' : 'Sorun yok.'} />
      <Kpi et="Belge Üretimi" renk={v.kuyruk.belge_uretim ? 'sari' : 'yesil'} deger={tr(v.kuyruk.belge_uretim)} alt="Kuyrukta bekleyen belge." />
      <Kpi et="Süresi Geçen İş" renk={v.kuyruk.geciken_is ? 'kirmizi' : 'yesil'} deger={tr(v.kuyruk.geciken_is)} alt={v.kuyruk.geciken_is ? 'Süresi geçen zamanlanmış iş var; son hata incelenmeli.' : 'Sorun yok.'} /></div>
    {v.kuyruk.geciken_is > 0 && <div className="dugmeler"><BolumeGit bolum="Zamanlanmış İşler">Zamanlanmış İşlere Git</BolumeGit></div>}
    <Bolum b="Terk Edilen Akışlar" /><div className="kpi-satiri">
      <Kpi et="Süresi Dolan Davet" renk={t.suresi_dolan_davet ? 'sari' : 'yesil'} deger={tr(t.suresi_dolan_davet)} alt={t.suresi_dolan_davet ? 'Daveti yenileyiniz veya kapatınız.' : 'Yok.'} />
      <Kpi et="24 Saatten Uzun Bekleyen Talep" renk={t.bekleyen_talep ? 'sari' : 'yesil'} deger={tr(t.bekleyen_talep)} alt={t.bekleyen_talep ? 'Operasyon Müdürlüğü talebi sonuçlandırmalıdır.' : 'Yok.'} />
      <Kpi et="7 Günden Eski Taslak Teklif" renk={t.eski_taslak_teklif ? 'sari' : 'yesil'} deger={tr(t.eski_taslak_teklif)} alt={t.eski_taslak_teklif ? 'Muhasebe ve Finans Uzmanı teklifi göndermeli veya iptal etmelidir.' : 'Yok.'} />
      <Kpi et="İlk Girişi Tamamlanmayan Dış Kullanıcı" renk={t.ilk_girisi_bitmeyen ? 'sari' : 'yesil'} deger={tr(t.ilk_girisi_bitmeyen)} alt={t.ilk_girisi_bitmeyen ? 'Kullanıcıya hatırlatma yapılmalı; destek gerekebilir.' : 'Yok.'} /></div>
    {terkToplam === 0 && <Bos m="Terk edilen akış bulunmamaktadır." adim="Yarım kalan davet, talep, teklif veya ilk giriş olduğunda burada sayılır." />}
  </details>;
}

/** Gösterge kutucuğu (CEO 14.12.2026). */
function Kpi({ et, deger, alt, renk }: { et: string; deger: string; alt: string; renk: 'yesil' | 'sari' | 'kirmizi' | 'brz' }) {
  return <div className={`kpi kpi-${renk}`}><div className="kpi-et">{et}</div><div className="kpi-deger">{deger}</div><div className="kpi-alt">{alt}</div></div>;
}
