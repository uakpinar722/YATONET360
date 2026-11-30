/**
 * YG-1567: görsel kural bütün ekranlarda tek yerden uygulanır. Onay ve izin düğmeleri yeşil (evet), ret ve izin vermeme düğmeleri kırmızı (hayir);
 * erteleme, iade ve diğer nötr düğmeler renksiz kalır. Düğme metni sözlükteki karar adlarıyla eşleşir; ekran kendi sınıfını vermişse dokunulmaz.
 */
const RET = /^(Reddet|İzin Verme|Kabul Etmiyorum|Onaylamıyorum)\b/;
const ONAY = /^(Onayla|İzin Ver|Kabul Et|Kabul Ediyorum|Onaylıyorum|Teyit Et)\b/;

export function dugmeSinifi(metin: string): 'evet' | 'hayir' | null {
  const m = metin.trim();
  return RET.test(m) ? 'hayir' : ONAY.test(m) ? 'evet' : null;
}

function boya(kok: ParentNode) {
  for (const b of kok.querySelectorAll<HTMLButtonElement>('button.btn, button.btn2')) {
    if (b.classList.contains('evet') || b.classList.contains('hayir')) { if (!b.dataset.renk) continue; b.classList.remove('evet', 'hayir'); }
    const s = dugmeSinifi(b.textContent ?? '');
    if (s) { b.classList.add(s); b.dataset.renk = s; } else delete b.dataset.renk;
  }
}

export function dugmeRengiBaslat() {
  let bekliyor = false;
  const calis = () => { bekliyor = false; boya(document); };
  new MutationObserver(() => { if (!bekliyor) { bekliyor = true; requestAnimationFrame(calis); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
  calis();
}
