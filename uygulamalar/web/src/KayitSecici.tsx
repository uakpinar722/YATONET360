import { Bos } from './Bos';
import { ZenginSecim, type ZsOge } from './ZenginSecim';

type BosBilgi = { m: string; adim: string };

/**
 * EKS4-T3 (CEO 20.12.2026): kullanıcının sistem kodu (kimlik) yazdığı alanların yerine seçim kutusu. Ekranda ad ve rol, dosya no ve yat adı gibi okunur
 * bilgi görünür; forma önceki kimlik değeri gider, sunucu ucu değişmez. Liste yalnız kullanıcının mevcut yetkisiyle görebildiği kayıtlardır.
 * Kısa ve ek bilgisiz listede düz seçim kutusu; uzun veya rozetli listede yazdıkça süzülen kutu; ara verilirse arama sunucuda yapılır.
 * Seçilecek kayıt yoksa ne yapılacağını söyleyen boş durum gösterilir.
 */
export function KayitSecici({ id, deger, sec, secenekler, ara, bos }: { id: string; deger: string; sec: (d: string) => void; secenekler?: ZsOge[] | null; ara?: (q: string) => Promise<ZsOge[]>; bos: BosBilgi }) {
  if (ara) return <ZenginSecim id={id} deger={deger} secenekler={[]} sec={sec} ara={ara} bosYazi="Seçiniz veya yazarak arayınız" />;
  if (!secenekler) return <select id={id} disabled><option>Liste yükleniyor.</option></select>;
  if (!secenekler.length) return <Bos m={bos.m} adim={bos.adim} />;
  if (secenekler.length <= 12 && !secenekler.some((x) => x.etiketler?.length)) return <select id={id} value={deger} onChange={(e) => sec(e.target.value)}><option value="">Seçiniz</option>{secenekler.map((x) => <option key={x.deger} value={x.deger}>{x.ad}</option>)}</select>;
  return <ZenginSecim id={id} deger={deger} secenekler={secenekler} sec={sec} />;
}

/** Birden çok kayıt seçimi (ör. yayın setinin değişiklik biletleri): her kayıt bir onay kutusu; no kalın, durum rozet, özet yanında. */
export function CokluKayitSecici({ id, degerler, sec, secenekler, bos }: { id: string; degerler: string[]; sec: (d: string[]) => void; secenekler?: (ZsOge & { aciklama?: string })[] | null; bos: BosBilgi }) {
  if (!secenekler) return <div id={id} className="not">Liste yükleniyor.</div>;
  if (!secenekler.length) return <Bos m={bos.m} adim={bos.adim} />;
  return <div id={id} role="group" className="zs-liste">{secenekler.map((x) => <label key={x.deger} className="kutu"><input type="checkbox" checked={degerler.includes(x.deger)} onChange={(e) => sec(e.target.checked ? [...degerler, x.deger] : degerler.filter((d) => d !== x.deger))} />
    <span><b>{x.ad}</b>{x.etiketler?.map((e) => <span key={e} className="rozet gri">{e}</span>)}{x.aciklama ? <span className="ince"> {x.aciklama}</span> : null}</span></label>)}</div>;
}

/** Personel seçeneği: ad soyad kalın, etkin rolleri rozet. */
export const personelOge = (x: { kimlik: string; ad_soyad: string; roller?: string[] }): ZsOge => ({ deger: x.kimlik, ad: x.ad_soyad, etiketler: x.roller?.length ? x.roller : undefined });
