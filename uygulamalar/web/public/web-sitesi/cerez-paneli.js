/*
 * YG-1214: LİMİT GLOBAL MARINE web sitesi çerez tercih paneli (site sağlayıcısı sayfaya ekler).
 * Zorunlu dışı çerezler varsayılan KAPALI; "Tümünü kabul et" ve "Tümünü reddet" eşit görünürlükte; tercih 12 ay saklanır ve
 * sayfa altındaki "Çerez Tercihleri" bağlantısıyla (data-cerez-tercih) yeniden açılır.
 * Metinler kodda değildir: site, onaylı sayfa metinlerinden window.LGM_CEREZ ile verir:
 *   window.LGM_CEREZ = { metin, politikaBaglantisi, politikaAdi, kabul, ret, yonet, kaydet,
 *                        kategoriler: [{ ad: 'analiz', baslik, aciklama }, ...], zorunluBaslik, zorunluAciklama };
 * Onaya bağlı betikler <script type="text/plain" data-cerez="analiz" src="..."> biçiminde eklenir; yalnız o kategori kabul edilince çalışır.
 */
(function () {
  'use strict';
  var A = 'lgm_cerez_tercihi'; var SURE = 365 * 24 * 3600;
  var c = window.LGM_CEREZ; if (!c || !c.metin) return;
  function oku() { var m = document.cookie.match(new RegExp('(?:^|; )' + A + '=([^;]*)')); try { return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; } }
  function yaz(t) { document.cookie = A + '=' + encodeURIComponent(JSON.stringify(t)) + '; Max-Age=' + SURE + '; Path=/; SameSite=Lax; Secure'; }
  function uygula(t) {
    var l = document.querySelectorAll('script[type="text/plain"][data-cerez]');
    for (var i = 0; i < l.length; i++) {
      var s = l[i]; if (!t[s.getAttribute('data-cerez')] || s.getAttribute('data-calisti')) continue;
      var y = document.createElement('script'); if (s.src) y.src = s.src; else y.text = s.text; s.setAttribute('data-calisti', '1'); s.parentNode.insertBefore(y, s.nextSibling);
    }
    try { window.dispatchEvent(new CustomEvent('lgm-cerez', { detail: t })); } catch (e) { /* eski tarayıcı */ }
  }
  function el(ad, ozellik, metin) { var e = document.createElement(ad); for (var k in ozellik) e.setAttribute(k, ozellik[k]); if (metin) e.textContent = metin; return e; }
  function kapat(p) { if (p && p.parentNode) p.parentNode.removeChild(p); }
  function karar(t, p) { t.zaman = new Date().toISOString(); yaz(t); uygula(t); kapat(p); }
  function hepsi(deger) { var t = {}; (c.kategoriler || []).forEach(function (k) { t[k.ad] = deger; }); return t; }
  function panel(ayrinti) {
    var p = el('div', { role: 'dialog', 'aria-modal': 'false', 'aria-label': c.yonet || 'Çerez', 'class': 'lgm-cerez' });
    p.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;max-width:720px;margin:0 auto;background:#fff;color:#1a1a1a;border:1px solid #ccc;border-radius:8px;padding:16px;z-index:2147483000;box-shadow:0 4px 16px rgba(0,0,0,.15);font:14px/1.5 system-ui,sans-serif';
    var m = el('p', {}, c.metin + ' '); if (c.politikaBaglantisi) m.appendChild(el('a', { href: c.politikaBaglantisi }, c.politikaAdi || c.politikaBaglantisi)); p.appendChild(m);
    var t = oku() || hepsi(false); var kutular = {};
    if (ayrinti) {
      var z = el('label', {}); var zk = el('input', { type: 'checkbox', checked: 'checked', disabled: 'disabled' }); z.appendChild(zk); z.appendChild(document.createTextNode(' ' + (c.zorunluBaslik || '') + ' — ' + (c.zorunluAciklama || ''))); p.appendChild(z); p.appendChild(el('br', {}));
      (c.kategoriler || []).forEach(function (k) { var l = el('label', {}); var x = el('input', { type: 'checkbox' }); x.checked = Boolean(t[k.ad]); kutular[k.ad] = x; l.appendChild(x); l.appendChild(document.createTextNode(' ' + k.baslik + ' — ' + k.aciklama)); p.appendChild(l); p.appendChild(el('br', {})); });
    }
    var d = el('div', {}); d.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px';
    function dugme(yazi, f) { var b = el('button', { type: 'button' }, yazi); b.style.cssText = 'flex:1 1 160px;padding:10px 12px;border:1px solid #003366;border-radius:6px;background:#fff;color:#003366;font-weight:600;cursor:pointer'; b.onclick = f; d.appendChild(b); }
    if (ayrinti) dugme(c.kaydet, function () { var s = {}; for (var k in kutular) s[k] = kutular[k].checked; karar(s, p); });
    else dugme(c.yonet, function () { kapat(p); panel(true); });
    dugme(c.ret, function () { karar(hepsi(false), p); });
    dugme(c.kabul, function () { karar(hepsi(true), p); });
    p.appendChild(d); document.body.appendChild(p);
  }
  function baslat() {
    var t = oku(); if (t) uygula(t); else panel(false);
    var b = document.querySelectorAll('[data-cerez-tercih]'); for (var i = 0; i < b.length; i++) b[i].addEventListener('click', function (e) { e.preventDefault(); panel(true); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
