import { Bos } from './Bos';
import { istek } from './api';
import { ZenginSecim, type ZsOge } from './ZenginSecim';

type BosBilgi = { m: string; adim: string };

/**
 * EKS4-T3 (CEO 20.12.2026): kullanıcının sistem kodu (kimlik) yazdığı alanların yerine seçim kutusu. Ekranda ad ve rol, dosya no ve yat adı gibi okunur
 * bilgi görünür; forma önceki kimlik değeri gider, sunucu ucu değişmez. Liste yalnız kullanıcının mevcut yetkisiyle görebildiği kayıtlardır.
 * Kısa ve ek bilgisiz listede düz seçim kutusu; uzun veya rozetli listede yazdıkça süzülen kutu; ara verilirse arama sunucuda yapılır.
 * Seçilecek kayıt yoksa ne yapılacağını söyleyen boş durum gösterilir.
 */
export function KayitSecici({ id, deger, sec, secenekler, ara, bos, ipucu }: { id: string; deger: string; sec: (d: string) => void; secenekler?: ZsOge[] | null; ara?: (q: string) => Promise<ZsOge[]>; bos: BosBilgi; ipucu?: string }) {
  if (ara) return <ZenginSecim id={id} deger={deger} secenekler={[]} sec={sec} ara={ara} bosYazi="Seçiniz veya yazarak arayınız" ipucu={ipucu} bosBilgi={bos} />;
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

/**
 * EKS4-T3-TN1 (CEO 21.12.2026): Taraf No yazımı yerine müşteri kaydı seçimi. Müşteri Ana Kaydı aramasıyla aynı arama (ad, unvan, vergi no veya TCKN);
 * liste her ekranın kendi yetkisiyle sunucudan gelir (yol). Ad veya unvan kalın; taraf no, müşteri türü ve pasif durumu rozet. Forma taraf no gider.
 * İsteğe bağlı alanda Seçimi Temizle ile seçim kaldırılır.
 */
export type TarafOge = { taraf_no: string; unvan_ad_soyad: string; musteri_turu: string | null; pasif: boolean };
const tarafOge = (x: TarafOge): ZsOge => ({ deger: x.taraf_no, ad: x.unvan_ad_soyad, etiketler: [x.taraf_no, ...(x.musteri_turu ? [x.musteri_turu] : []), ...(x.pasif ? ['Pasif'] : [])] });
const TARAF_BOS: BosBilgi = { m: 'Seçilebilecek müşteri kaydı bulunmamaktadır.', adim: 'Müşteri kaydı ihbar veya dosya açılışında oluşur; oluşunca burada ad, unvan veya vergi numarasıyla aranır.' };
export function TarafSecici({ id, deger, sec, yol, bos = TARAF_BOS, temizlenir }: { id: string; deger: string; sec: (d: string) => void; yol: string; bos?: BosBilgi; temizlenir?: boolean }) {
  return <><KayitSecici id={id} deger={deger} sec={sec} ara={(q) => istek<TarafOge[]>(`${yol}?q=${encodeURIComponent(q)}`).then((l) => l.map(tarafOge))} bos={bos} ipucu="Ad Soyad, Unvan, Vergi No veya TCKN" />
    {temizlenir && deger && <button type="button" className="btn2 kucuk" onClick={() => sec('')}>Seçimi Temizle</button>}</>;
}

/** EKS4-T3-RL1 (CEO 21.12.2026): "Roller (virgülle)" yazımı yerine rol adlarının onay kutuları; hiçbiri işaretlenmezse kayıt tüm personele uygulanır. Forma rol adları dizisi gider. */
export function RolSecici({ id, degerler, sec, roller }: { id: string; degerler: string[]; sec: (d: string[]) => void; roller?: string[] | null }) {
  return <CokluKayitSecici id={id} degerler={degerler} sec={sec} secenekler={roller ? roller.map((r) => ({ deger: r, ad: r })) : null} bos={{ m: 'Seçilebilecek rol bulunmamaktadır.', adim: 'Rol işaretlemeden kaydederseniz kayıt tüm personele uygulanır.' }} />;
}

/** Personel seçeneği: ad soyad kalın, etkin rolleri rozet. */
export const personelOge = (x: { kimlik: string; ad_soyad: string; roller?: string[] }): ZsOge => ({ deger: x.kimlik, ad: x.ad_soyad, etiketler: x.roller?.length ? x.roller : undefined });
