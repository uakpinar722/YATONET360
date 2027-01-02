import { Aciklama } from './Aciklama';

/** YG-476, ONY-11: Mülkiyet ve Takyidat Beyanı seçenekleri (sunucudaki portal.ts listeleriyle aynı). */
export const MULKIYET = ['Malik', 'Finansal kiralama (leasing)', 'Kredi / ipotekli', 'Miras (elbirliği)', 'Paylı'];
export const TAKYIDAT = ['Yok', 'Rehin / ipotek', 'Haciz', 'İhtiyati tedbir / ihtiyati haciz', 'Diğer kısıt'];
export type MulkiyetBeyani = { mulkiyet: string; takyidat: string[]; lehtar: string; malikDegil: boolean; malikAdi: string; faturaBilgisi: string };
export const BOS_BEYAN: MulkiyetBeyani = { mulkiyet: '', takyidat: [], lehtar: '', malikDegil: false, malikAdi: '', faturaBilgisi: '' };
/** Sunucuya giden beyan; mülkiyet türü seçilmemişse beyan gönderilmez (beyan dosya açılınca ayrıca istenir). */
export const beyanGovdesi = (b: MulkiyetBeyani) => (b.mulkiyet ? { mulkiyet: b.mulkiyet, takyidat: b.takyidat, lehtar: b.lehtar, malikDegil: b.malikDegil, malikAdi: b.malikAdi, faturaBilgisi: b.faturaBilgisi.trim() || undefined } : undefined);

/**
 * SDL-K7 (CEO 31.12.2026): mülkiyet beyanı alanları tek bileşende; ONY-11 onay ekranı, yat sahibi portalındaki Hasar Bildirimi ve LGM ihbar formu aynı alanları kullanır.
 * ikinciKisi: LGM personeli yat sahibinin beyanını telefonla kaydeder (metinler üçüncü kişiye göre).
 */
export function MulkiyetAlanlari({ onek, b, degis, en, ikinciKisi }: { onek: string; b: MulkiyetBeyani; degis: (b: MulkiyetBeyani) => void; en?: boolean; ikinciKisi?: boolean }) {
  const m = b.mulkiyet; const d = (x: Partial<MulkiyetBeyani>) => degis({ ...b, ...x });
  return <>
    <label htmlFor={`${onek}-m`}>Mülkiyet Türü</label><select id={`${onek}-m`} value={m} onChange={(e) => d({ mulkiyet: e.target.value })}><option value="">Seçiniz</option>{MULKIYET.map((x) => <option key={x}>{x}</option>)}</select>
    {m !== '' && <><label>{en ? 'Restrictions on the Yacht (pledge, attachment, etc.)' : 'Yat Üzerindeki Kısıtlamalar (Rehin, Haciz vb.)'}</label>{/* U4 (K39): müşteriye hukuki terim (takyidat) yazılmaz; kayıt değerleri aynen */}{TAKYIDAT.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={b.takyidat.includes(x)} onChange={(e) => d({ takyidat: e.target.checked ? [...b.takyidat, x] : b.takyidat.filter((y) => y !== x) })} /><span>{x}</span></label>)}</>}
    {m !== 'Malik' && m !== '' && <><label htmlFor={`${onek}-l`}>{m === 'Finansal kiralama (leasing)' ? 'Kiralayan (Leasing) Şirketi · Lehtar' : 'Lehtar'}</label><input id={`${onek}-l`} value={b.lehtar} onChange={(e) => d({ lehtar: e.target.value })} /></>}
    {m === 'Finansal kiralama (leasing)' && <Aciklama>{ikinciKisi ? 'Leasingde yat sahibi kiracı olarak taraf olur; kiralayan şirket malik olarak ayrıca kaydedilir.' : 'Leasingde siz kiracı olarak taraf olursunuz; kiralayan şirket malik olarak ayrıca kaydedilir.'}</Aciklama>}
    {m !== '' && m !== 'Finansal kiralama (leasing)' && <><label className="kutu"><input type="checkbox" checked={b.malikDegil} onChange={(e) => d({ malikDegil: e.target.checked })} /><span>{ikinciKisi ? 'Yat belgesinde malik olarak yazılı değil (yatı kullanıyor)' : 'Yat belgesinde malik olarak ben yazılı değilim (yatı kullanıyorum)'}</span></label>
      {b.malikDegil && <><label htmlFor={`${onek}-ma`}>Yat Belgesindeki Malik</label><input id={`${onek}-ma`} value={b.malikAdi} onChange={(e) => d({ malikAdi: e.target.value })} /></>}</>}
    {m !== '' && <><label htmlFor={`${onek}-fb`}>{en ? 'Invoice Details (name or company, tax / ID no., tax office, address)' : 'Fatura Bilgileri (ad soyad veya unvan, vergi / kimlik no, vergi dairesi, adres)'} <span className="istege-bagli">(İsteğe Bağlı)</span></label><textarea id={`${onek}-fb`} maxLength={500} value={b.faturaBilgisi} onChange={(e) => d({ faturaBilgisi: e.target.value })} /></>}{/* YG-476 */}
  </>;
}
