import { describe, expect, it } from 'vitest';
import { epostaGecerli, epostaNormal } from '../src/eposta.js';

// EPS-1 (29.12.2026): ortak e-posta doğrulayıcısı. Demoda "eksper@deneme.yatonet.local." (sonda nokta) adresiyle hesap açılmıştı.
describe('EPS-1 e-posta doğrulayıcısı', () => {
  it('sonda nokta, ardışık nokta, kısa üst alan adı ve boşluk reddedilir; kırpılır ve küçük harfe çevrilir', () => {
    expect(epostaNormal('eksper@deneme.yatonet.local.')).toBeNull();
    expect(epostaNormal('ali..veli@ornek.com')).toBeNull();
    expect(epostaNormal('ali@ornek..com')).toBeNull();
    expect(epostaNormal('ali@ornek.c')).toBeNull();
    expect(epostaNormal('ali veli@ornek.com')).toBeNull();
    expect(epostaNormal('.ali@ornek.com')).toBeNull();
    expect(epostaNormal('ali.@ornek.com')).toBeNull();
    expect(epostaNormal('ali@-ornek.com')).toBeNull();
    expect(epostaNormal('')).toBeNull(); expect(epostaNormal(null)).toBeNull();
    expect(epostaNormal('  Ali.Veli@Ornek.COM ')).toBe('ali.veli@ornek.com');
    expect(epostaNormal('eksper@deneme.yatonet.local')).toBe('eksper@deneme.yatonet.local');
    expect(epostaGecerli('x+etiket@alt.ornek.com.tr')).toBe(true);
  });
});
