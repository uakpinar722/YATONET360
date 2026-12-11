import { useRef, useState } from 'react';

/**
 * CEO 11.12.2026: giriş ve parola yenilemede kimlik alanı. Kullanıcı önce E-posta veya Cep Telefonu seçer; e-posta düz metindir,
 * telefon üç kutuyla girilir (CEO 11.12.2026): ülke kodu, 5 ile başlayan 3 haneli kod ve 7 haneli numara (yalnız rakam). Değer e-posta veya "+90…" biçiminde döner.
 */
const ULKELER: [string, string, string][] = [
  ['+90', 'Türkiye', 'Türkiye'], ['+44', 'Birleşik Krallık', 'United Kingdom'], ['+49', 'Almanya', 'Germany'], ['+33', 'Fransa', 'France'],
  ['+39', 'İtalya', 'Italy'], ['+31', 'Hollanda', 'Netherlands'], ['+41', 'İsviçre', 'Switzerland'], ['+30', 'Yunanistan', 'Greece'],
  ['+7', 'Rusya', 'Russia'], ['+380', 'Ukrayna', 'Ukraine'], ['+971', 'Birleşik Arap Emirlikleri', 'United Arab Emirates'], ['+1', 'ABD / Kanada', 'USA / Canada'],
];
const TR_GRUP = [3, 7];
/** 7 haneli numara ekranda xxx xx xx biçiminde gösterilir; değer yalnız rakamdır. */
const bicimle = (r: string) => [r.slice(0, 3), r.slice(3, 5), r.slice(5, 7)].filter(Boolean).join(' ');
type Tur = 'eposta' | 'telefon';

export function KimlikAlani({ id, dil, deger, degisti, ilkTur }: { id: string; dil: 'tr' | 'en'; deger: string; degisti: (v: string) => void; ilkTur?: Tur }) {
  const [tur, setTur] = useState<Tur>(ilkTur ?? (deger && !deger.includes('@') && /\d/.test(deger) ? 'telefon' : 'eposta'));
  const [kod, setKod] = useState('+90');
  const [parca, setParca] = useState<string[]>(['', '']);
  const [yabanci, setYabanci] = useState('');
  const [dokundu, setDokundu] = useState(false);
  const kutu = useRef<(HTMLInputElement | null)[]>([]);
  const en = dil === 'en';
  const yayinla = (k: string, p: string[], yb: string) => { const n = k === '+90' ? p.join('') : yb; degisti(n ? k + n : ''); };
  const turSec = (t: Tur) => { if (t === tur) return; setTur(t); setDokundu(false); setParca(['', '']); setYabanci(''); degisti(''); };
  // Türkiye numarası: kutuya yazılan veya yapıştırılan rakamlar sırayla dağıtılır; başındaki 0 veya 90 atılır.
  const dagit = (i: number, ham: string) => {
    let r = ham.replace(/\D/g, '');
    if (r.length > TR_GRUP[i]!) { if (r.startsWith('90') && r.length >= 12) r = r.slice(2); else if (r.startsWith('0') && r.length >= 11) r = r.slice(1); }
    const p = [...parca]; let j = i;
    if (r.length <= TR_GRUP[i]!) p[i] = r; else { for (; j < TR_GRUP.length && r; j++) { p[j] = r.slice(0, TR_GRUP[j]); r = r.slice(TR_GRUP[j]); } j--; }
    setParca(p); yayinla(kod, p, yabanci);
    if (p[j]!.length === TR_GRUP[j] && j < TR_GRUP.length - 1) kutu.current[j + 1]?.focus();
  };
  const trTam = parca.join('').length === 10; const trBas5 = !parca[0] || parca[0].startsWith('5');
  const epostaGecerli = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(deger);
  return (
    <div className="kimlik-alani">
      <div className="kimlik-tur" role="group" aria-label={en ? 'Sign-in method' : 'Giriş yöntemi'}>
        <button type="button" className={tur === 'eposta' ? 'secili' : ''} aria-pressed={tur === 'eposta'} onClick={() => turSec('eposta')}>{en ? 'E-mail' : 'E-posta'}</button>
        <button type="button" className={tur === 'telefon' ? 'secili' : ''} aria-pressed={tur === 'telefon'} onClick={() => turSec('telefon')}>{en ? 'Mobile Phone' : 'Cep Telefonu'}</button>
      </div>
      {tur === 'eposta' ? (<>
        <input id={id} type="email" inputMode="email" autoComplete="username" spellCheck={false} placeholder={en ? 'name.surname@company.com' : 'ad.soyad@firma.com'} value={deger}
          onChange={(e) => degisti(e.target.value.replace(/\s/g, ''))} onBlur={() => setDokundu(true)} aria-describedby={`${id}-ip`} />
        <div id={`${id}-ip`} className={`kimlik-ipucu${dokundu && deger && !epostaGecerli ? ' uyar' : ''}`}>
          {dokundu && deger && !epostaGecerli ? (en ? 'Please check the e-mail address; it should look like name.surname@company.com.' : 'E-posta adresini kontrol ediniz; ad.soyad@firma.com biçiminde olmalıdır.')
            : (en ? 'Enter your full e-mail address, e.g. name.surname@company.com.' : 'E-posta adresinizi eksiksiz yazınız; örnek: ad.soyad@firma.com')}
        </div>
      </>) : (<>
        <div className="tel-satir">
          <label htmlFor={`${id}-kod`} className="gizli-etiket">{en ? 'Country code' : 'Ülke kodu'}</label>
          <select id={`${id}-kod`} className="tel-kod" value={kod} onChange={(e) => { setKod(e.target.value); setParca(['', '']); setYabanci(''); degisti(''); }}>
            {ULKELER.map(([k, tr, ad]) => <option key={k} value={k}>{`${k} ${en ? ad : tr}`}</option>)}
          </select>
          {kod === '+90'
            ? <span className="tel-kutular">{TR_GRUP.map((_n, i) => (
                <input key={i} id={i === 0 ? id : undefined} ref={(e) => { kutu.current[i] = e; }} className={i === 0 ? 'tel-kutu tel-on' : 'tel-kutu tel-no'} inputMode="numeric" autoComplete={i === 0 ? 'tel-national' : 'off'} maxLength={14}
                  aria-label={i === 0 ? (en ? 'Mobile prefix (3 digits, starts with 5)' : 'Operatör kodu (5 ile başlayan 3 hane)') : (en ? 'Phone number (7 digits)' : 'Telefon numarası (7 hane)')} placeholder={i === 0 ? '5xx' : 'xxx xx xx'} value={i === 0 ? parca[0] : bicimle(parca[1]!)}
                  onChange={(e) => dagit(i, e.target.value)} onBlur={() => setDokundu(true)}
                  onKeyDown={(e) => { if (e.key === 'Backspace' && !parca[i] && i > 0) kutu.current[i - 1]?.focus(); }} />))}</span>
            : <input id={id} className="tel-yabanci" inputMode="numeric" autoComplete="tel-national" placeholder={en ? 'Number without country code' : 'Ülke kodu olmadan numara'} value={yabanci}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 14); setYabanci(v); yayinla(kod, parca, v); }} onBlur={() => setDokundu(true)} />}
        </div>
        <div className={`kimlik-ipucu${dokundu && kod === '+90' && (!trBas5 || (parca.join('') && !trTam)) ? ' uyar' : ''}`}>
          {kod === '+90'
            ? (!trBas5 ? (en ? 'Turkish mobile numbers start with 5.' : 'Türkiye cep telefonu numarası 5 ile başlar.')
              : dokundu && parca.join('') && !trTam ? (en ? 'Please enter all 10 digits.' : 'Numaranın 10 hanesini eksiksiz yazınız.')
              : <>{en ? 'Enter the 10-digit number without the leading 0: ' : 'Numarayı başında 0 olmadan 10 hane olarak yazınız: '}<b className="tel-kalip">5xx · xxx xx xx</b></>)
            : (en ? 'Enter the number without the country code and without a leading 0.' : 'Numarayı ülke kodu ve baştaki 0 olmadan yazınız.')}
        </div>
      </>)}
    </div>
  );
}
