/**
 * U2-036 (K37): aynı düğmeye art arda (çift tıklama) basılınca ikinci tık işlenmez. İlk tıktan sonra düğme 0,7 saniye kilitli sayılır; böylece kabul, onay ve
 * yükleme ikinci kez gönderilmez ("Onay kodu eşleşmedi" ya da 409 iletisi çıkmaz). Yeni bir kontrol ya da onay adımı eklemez; yalnız yinelenen tıkı yutar.
 * Açılır/kapanır düğmeler (aria-expanded) ve sayfa içi gezinme düğmeleri bu kurala girmez.
 */
const KILIT_MS = 700;
const son = new WeakMap<Element, number>();
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b || b.hasAttribute('aria-expanded') || b.closest('[role="tablist"], nav') || b.getAttribute('type') === 'button' && !b.matches('.btn, .btn2')) return;
    const t = Date.now(); const o = son.get(b);
    // U2-036 (K38): çift tıklamanın ikinci tıkı (detail ≥ 2) her durumda yutulur; ilk tıkla düğme yeniden çizilip yeni öğe olunca öğeye bağlı kilit tutmuyordu (ikinci yükleme 409, iki başarı iletisi).
    if ((e instanceof MouseEvent && e.detail >= 2) || (o !== undefined && t - o < KILIT_MS)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    son.set(b, t);
  }, true);
}
export {};
