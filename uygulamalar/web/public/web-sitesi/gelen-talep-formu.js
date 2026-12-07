/*
 * YG-1543: LİMİT GLOBAL MARINE web sitesi iletişim ve acil olmayan hasar bildirimi formunun YATONET 360 "Gelen Talep" kaydına bağlanması.
 * Site sağlayıcısı formu kendi onaylı metinleriyle kurar ve <form data-yatonet-gelen-talep="https://<YATONET 360 adresi>"> özniteliğini ekler.
 * Alan adları: konu (select; seçenekler /api/iletisim/gelen-talep-konulari'ndan doldurulur), adSoyad, eposta, telefon, mesaj, dosyaNo.
 * Konu "Garanti veya şikâyet bildirimi" seçilince dosyaNo zorunludur; "Basın" Genel Müdür Yardımcısına, "Kişisel veri başvurusu"
 * Hukuk ve Uyum Direktörlüğüne (30 gün sayacı), hasar içerikli talep Operasyona yönlenir (sunucu tarafında D-054).
 * Başarı ve hata metinleri formdaki data-basarili ve data-hata özniteliklerinden alınır (kodda metin yoktur); başarıda talep numarası {no} yerine konur.
 * YATONET 360 tarafında SITE_KOKENI ortam değeri sitenin kökenine (https://www.alanadi.com.tr) ayarlanır.
 */
(function () {
  'use strict';
  function bagla(f) {
    var kok = (f.getAttribute('data-yatonet-gelen-talep') || '').replace(/\/$/, ''); if (!/^https:\/\//.test(kok)) return;
    var konu = f.querySelector('[name="konu"]');
    if (konu && konu.tagName === 'SELECT' && konu.options.length <= 1) {
      fetch(kok + '/api/iletisim/gelen-talep-konulari', { credentials: 'omit' }).then(function (r) { return r.json(); }).then(function (l) {
        (l || []).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = k; konu.appendChild(o); });
      }).catch(function () { /* konu listesi alınamazsa sunucu 'Diğer' sayar */ });
    }
    var durum = f.querySelector('[data-yatonet-durum]') || (function () { var d = document.createElement('div'); d.setAttribute('role', 'status'); f.appendChild(d); return d; })();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = {}; ['konu', 'adSoyad', 'eposta', 'telefon', 'mesaj', 'dosyaNo'].forEach(function (a) { var x = f.querySelector('[name="' + a + '"]'); if (x && x.value) v[a] = x.value.trim(); });
      var b = f.querySelector('[type="submit"]'); if (b) b.disabled = true;
      fetch(kok + '/api/iletisim/gelen-talep', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify(v) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (s) {
          if (s.ok && s.j && s.j.talepNo) { durum.textContent = (f.getAttribute('data-basarili') || '{no}').replace('{no}', s.j.talepNo); f.reset(); }
          else durum.textContent = (s.j && s.j.hata) || f.getAttribute('data-hata') || '';
        })
        .catch(function () { durum.textContent = f.getAttribute('data-hata') || ''; })
        .then(function () { if (b) b.disabled = false; });
    });
  }
  function baslat() { var l = document.querySelectorAll('form[data-yatonet-gelen-talep]'); for (var i = 0; i < l.length; i++) bagla(l[i]); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
