import { useEffect, useState } from 'react';
import { AD } from './AlanDeger';
import { istek } from './api';
import { Oncelik } from './Dosya';
import { dosyaEt } from './bicim';
import { noBolme } from './DosyaNo';

/** YG-735: rapor ve özet satırından ilgili dosyaya geri ulaşım; dosya numarası aranır ve açılır. */
export function DosyaBag({ no, yat }: { no: string; yat?: string | null }) {
  return <button type="button" className="baglanti" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: no }))}>{dosyaEt(no, yat)}</button>;
}

type Ozet = { kimlik: string; dosya_no: string; statu: string; asama: string | null; oncelik: string; konum: string; yat_adi: string; dosya_sorumlusu: string | null;
  kisa_teknik_tanim?: string; sigorta?: { sigortaci_adi: string | null; sigorta_hasar_dosya_no: string | null; yat_adi?: string | null } | null; yapilacaklar?: { bilgi?: boolean; is: string; sorumlu: string }[] };

/** CEO 14.12.2026: kartlarda dosya numarasına tıklanınca altta dosya bilgileri ve özeti açılır, yeniden tıklanınca kapanır. */
export function DosyaOzetAc({ id, no, yat, ek, children }: { id?: string; no: string; yat?: string | null; ek?: string | null; children?: React.ReactNode }) {
  const [ac, setAc] = useState(false);
  return <>
    <div className="ust2"><b><button type="button" className="baglanti dosya-no" aria-expanded={ac} title="Dosya özetini açar veya kapatır" onClick={() => setAc(!ac)}>{no}</button>{yat?.trim() ? ` (${yat.trim()})` : ''}{ek ? <> · {noBolme(ek)}</> : ''}</b>{children}</div>
    {ac && <DosyaOzetPaneli id={id} no={no} />}
  </>;
}

function DosyaOzetPaneli({ id, no }: { id?: string; no: string }) {
  const [v, setV] = useState<Ozet | null | 'yok'>(null);
  useEffect(() => {
    const al = async () => {
      const kimlik = id ?? (await istek<{ kimlik: string; dosya_no: string; yat_adi?: string | null }[]>(`/dosya?ara=${encodeURIComponent(no)}`)).find((x) => x.dosya_no === no)?.kimlik;
      if (!kimlik) { setV('yok'); return; }
      setV(await istek<Ozet>(`/dosya/${kimlik}`));
    };
    al().catch(() => setV('yok'));
  }, [id, no]);
  if (v === null) return <div className="dosya-ozet not">Dosya özeti yükleniyor…</div>;
  if (v === 'yok') return <div className="dosya-ozet not">Bu dosyanın özetini görme yetkiniz bulunmamaktadır.</div>;
  return <div className="dosya-ozet">
    <AD et="Yat">{v.yat_adi}</AD>
    <AD et="Statü">{v.statu}{v.asama ? ` · ${v.asama}` : ''}</AD>
    <AD et="Öncelik"><Oncelik o={v.oncelik} /></AD>
    <AD et="Konum">{v.konum}</AD>
    <AD et="Dosya Sorumlusu">{v.dosya_sorumlusu ?? '—'}</AD>
    {v.kisa_teknik_tanim && <AD et="Kısa Teknik Tanım">{v.kisa_teknik_tanim.split(/\s·\s(?=(?:Bildirim Türü|Sigorta Durumu)\s*:)/u)[0] /* U2-041 (K41): iç ekler yazılmaz */}</AD>}
    {v.sigorta?.sigortaci_adi && <AD et="Sigorta">{v.sigorta.sigortaci_adi}{v.sigorta.sigorta_hasar_dosya_no ? ` · ${v.sigorta.sigorta_hasar_dosya_no}` : ''}</AD>}
    {(v.yapilacaklar ?? []).filter((x) => !x.bilgi).length > 0 && <AD et="Yapılacaklar">{v.yapilacaklar!.filter((x) => !x.bilgi /* U6-Y06 (K42): izleme kartı iş değildir */).slice(0, 4).map((x) => `${x.is} (${x.sorumlu})`).join(' · ')}</AD>}
    <div className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: v.dosya_no }))}>Dosyayı Aç</button></div>
  </div>;
}

/** CEO 14.12.2026: kartta atıf yapılan yere kolay ulaşım; dosyayı açar ve sayfayı başlığı `bolum` ile başlayan bölüme kaydırır. */
export function hedefeGit(no: string, bolum?: string) {
  window.dispatchEvent(new CustomEvent('dosya-git', { detail: no }));
  if (!bolum) return;
  let n = 0;
  const t = window.setInterval(() => {
    const el = [...document.querySelectorAll('.bolum')].find((e) => (e.textContent ?? '').trim().startsWith(bolum));
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); window.clearInterval(t); } else if (++n > 40) window.clearInterval(t);
  }, 250);
}
export function GitDugmesi({ no, bolum, children }: { no: string; bolum?: string; children: React.ReactNode }) {
  return <button type="button" className="btn2 kucuk git" onClick={() => hedefeGit(no, bolum)}>{children}</button>;
}

/** CEO 14.12.2026: aynı sayfada atıf yapılan bölüme kaydırır. */
export const bolumeKaydir = (bolum: string) => [...document.querySelectorAll('.bolum')].find((e) => (e.textContent ?? '').trim().startsWith(bolum))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
export function BolumeGit({ bolum, children }: { bolum: string; children: React.ReactNode }) {
  return <button type="button" className="btn2 kucuk git" onClick={() => bolumeKaydir(bolum)}>{children}</button>;
}

/** CEO 14.12.2026: başka sayfadaki bölüme git (sayfa açılınca bölüm başlığına kaydırır). */
export function sayfaBolumeGit(sayfa: string, bolum: string) {
  window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }));
  let n = 0;
  const t = window.setInterval(() => {
    const el = [...document.querySelectorAll('.bolum')].find((e) => (e.textContent ?? '').trim().startsWith(bolum));
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); window.clearInterval(t); } else if (++n > 40) window.clearInterval(t);
  }, 150);
}

/** Henüz dosyaya dönüşmemiş ihbarı (talep) Dosyalar sayfasında açar; Dosyalar sonradan yüklenirse bekleyen kimliği okur. */
export let bekleyenIhbar: string | null = null;
export function ihbaraGit(id: string) {
  bekleyenIhbar = id;
  window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'dosya' }));
  window.dispatchEvent(new CustomEvent('ihbar-git', { detail: id }));
}
export const ihbarAlindi = () => { bekleyenIhbar = null; };

/**
 * K34 (U1-056): dış kullanıcıda bildirim kartı ve arama sonucu işin kendisini açar (arama listesine, çıkmaza gitmez).
 * Çözüm ortağında iş emri, yat sahibinde dosya özeti ana ekranda açılır; ana ekran sonradan yüklenirse bekleyen hedefi okur.
 */
export type DisHedef = { isEmri?: string | null; dosya?: string | null; /** U2-005 (K37): yat sahibinin bekleyen onayı (onay talebi kimliği); onay ekranı doğrudan açılır */ onay?: string | null };
let bekleyenDis: DisHedef | null = null;
export function disAc(h: DisHedef) {
  bekleyenDis = h;
  window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' }));
  window.dispatchEvent(new CustomEvent('dis-ac', { detail: h }));
}
/** Ana ekran bekleyen hedefi alır (alınınca silinir). */
export function disHedefAl(tur: keyof DisHedef): string | null { const v = bekleyenDis?.[tur] ?? null; if (v) bekleyenDis = null; return v; }
/** Ana ekran kanca: açıkken gelen ve yüklenmeden önce bekleyen hedef için `ac` çağrılır. */
export function useDisHedef(tur: keyof DisHedef, ac: (id: string) => void, etkin = true) {
  useEffect(() => {
    if (!etkin) return undefined;
    const b = disHedefAl(tur); if (b) ac(b);
    const f = (e: Event) => { const d = (e as CustomEvent<DisHedef>).detail; const id = d?.[tur]; if (id) { disHedefAl(tur); ac(id); } };
    window.addEventListener('dis-ac', f); return () => window.removeEventListener('dis-ac', f);
  }, [etkin]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * CEO 16.12.2026: kart düğmesi işlemin yapılacağı yere götürür: sayfayı (dosya ise dosyayı) açar, bölüm başlığına kaydırır;
 * bölüm açılır kutuysa (details) açar. Bölüm bulunamazsa sayfa açık kalır.
 */
/** EKS-6 (CEO 19.12.2026): kişinin ekranında bir bölümün yeri değiştiyse (Muhasebe ve Finans sekmeleri) hedef sayfa buradan yeniden bulunur; Panel kurar. */
let konumYonlendirici: ((sayfa: string, bolum: string | null) => string) | null = null;
export const konumYonlendiriciKur = (f: typeof konumYonlendirici) => { konumYonlendirici = f; };
export const hedefSayfa = (sayfa: string, bolum: string | null) => (konumYonlendirici ? konumYonlendirici(sayfa, bolum) : sayfa);
export function konumaGit(sayfa0: string, bolum: string | null, dosyaNo?: string | null) {
  const sayfa = hedefSayfa(sayfa0, bolum);
  if (dosyaNo && bolum === 'Çözüm Ortağı Ödemeleri') { try { sessionStorage.setItem('yatonet_odeme_ara', dosyaNo); } catch { /* depo kapalı */ } window.dispatchEvent(new CustomEvent('odeme-ara', { detail: dosyaNo })); } // TST-02: dosyanın talimatı süzülü açılır; K32: sayfa açıksa da süzülür
  if (sayfa === 'dosya') { if (dosyaNo) window.dispatchEvent(new CustomEvent('dosya-git', { detail: dosyaNo })); }
  else window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }));
  if (!bolum) return;
  let n = 0;
  const t = window.setInterval(() => { if (bolumAc(bolum) || ++n > 60) window.clearInterval(t); }, 200);
}

/**
 * EKS-3 (CEO 19.12.2026): bölümü anahtarından (data-bolum) veya tam başlığından bulur (BLG-4: "ile başlayan" eşleşme yok). Bölüm açılır kutuysa kendisini ve
 * içinde bulunduğu kapalı kutuları açar, sonra kaydırır. Bulursa true döner (Sıradaki Adım, aşamanın bölümleri ve kart düğmeleri kullanır).
 */
export function bolumAc(bolum: string): boolean {
  const ad = (e: Element) => ((e.querySelector(':scope > .kt-ad, :scope > .oz-bas')?.textContent ?? e.firstChild?.textContent ?? '').trim());
  const adaylar = [...document.querySelectorAll('.bolum, details > summary')];
  // EKS3-T6: görünen ad koddan arındırılmış olabilir; bölüm anahtarı (data-bolum) önce aranır.
  // BLG-4 (CEO 30.12.2026): yalnız tam anahtar (data-bolum) veya tam başlık (baştaki sıra numarası hariç); "ile başlayan" gevşek eşleşme ilgisiz bölüme götürüyordu.
  const sade = (x: string) => x.replace(/^(✓\s*)?(\d+\.\s*)?/, '').trim();
  const el = adaylar.find((e) => (e as HTMLElement).dataset.bolum === bolum) ?? adaylar.find((e) => sade(ad(e)) === sade(bolum));
  // EKS-10: İdari Talebim'de form yalnız türü seçilince açılır; bölüm henüz yoksa türün seçim düğmesine basılır, sonraki denemede açılan form bulunur.
  // TST-11: bölüm dosya sayfasında "Diğer Bölümleri Göster" altında gizliyse önce tüm bölümler açılır, sonraki denemede bölüm bulunur.
  if (!el) { const tum = document.querySelector<HTMLElement>('[data-tumu-bolum][aria-pressed="false"]'); if (tum) { tum.dataset.otomatik = '1'; tum.click(); return false; } /* GOR-1: kendiliğinden açıldığı kullanıcıya yazılır */ [...document.querySelectorAll<HTMLElement>('[data-secim]')].find((e) => e.dataset.secim === bolum && e.getAttribute('aria-pressed') !== 'true')?.click(); return false; }
  for (let p: HTMLDetailsElement | null = el.closest('details'); p; p = p.parentElement?.closest('details') ?? null) p.open = true;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600); // TST2-21: bölüm içeriği yüklenince başlık yeniden üste kaydırılır
  return true;
}
