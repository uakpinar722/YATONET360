import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK } from './ayarlar.js';
import { sirketAltBilgisi, UNVAN } from './pdf.js';

/**
 * DSY-1 (CEO 01.01.2027, K26): giden e-postanın kurumsal HTML gövdesi. Düz metin (text) aynen kalır, HTML onun biçimli eşidir.
 * Düzen antetli kâğıtla aynıdır: üstte solda logo (özgün oranında, 44 px yükseklik), altında ince bronz çizgi; gövde Calibri/Segoe UI 15 px,
 * lacivert olmayan koyu metin (#262626); altta gri küçük yazıyla unvan ve şirket iletişim bilgileri. Mühür e-posta gövdesine konmaz,
 * yalnız PDF ekindedir. Logo iletiye gömülü ek (cid) olarak gider; uzak görsel indirilmediği için alıcıda engellenmez.
 */
export const LOGO_CID = 'lgm-logo@yatonet360';
const LOGO_YOL = join(KOK, 'uygulamalar', 'web', 'public', 'lgm_yatay_tr.png');
let logoVar: boolean | null = null;
export function epostaLogoEki(): { filename: string; path: string; cid: string } | null {
  if (logoVar === null) { try { readFileSync(LOGO_YOL); logoVar = true; } catch { logoVar = false; } }
  return logoVar ? { filename: 'limit-global-marine.png', path: LOGO_YOL, cid: LOGO_CID } : null;
}

const kac = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Bağlantılar tıklanabilir olur; metnin kendisi değişmez. */
const baglanti = (s: string) => s.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#162442;text-decoration:underline">${u}</a>`);

export function epostaHtml(metin: string, logo = true): string {
  const paragraflar = metin.replace(/\r\n/g, '\n').trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${baglanti(kac(p)).replace(/\n/g, '<br>')}</p>`).join('');
  const ek = sirketAltBilgisi();
  const bas = logo ? `<img src="cid:${LOGO_CID}" alt="LİMİT GLOBAL MARINE" height="44" style="display:block;height:44px;width:auto;border:0">` : '<div style="font:20px Cambria,Georgia,serif;color:#162442">LİMİT GLOBAL MARINE</div>';
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#F9F7F3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F9F7F3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #D6D2CB">
<tr><td style="padding:24px 32px 16px;border-bottom:2px solid #A6743E">${bas}</td></tr>
<tr><td style="padding:24px 32px 10px;font:15px/1.55 Calibri,'Segoe UI',Arial,sans-serif;color:#262626">${paragraflar}</td></tr>
<tr><td style="padding:14px 32px 22px;border-top:1px solid #D6D2CB;font:11px/1.5 Calibri,'Segoe UI',Arial,sans-serif;color:#6B6B6B">${kac(UNVAN)}${ek ? `<br>${kac(ek)}` : ''}</td></tr>
</table></td></tr></table></body></html>`;
}
