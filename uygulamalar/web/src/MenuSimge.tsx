/**
 * CEO 11.12.2026: yan menü simgeleri tek takımdan, aynı çizgi kalınlığında SVG; her sayfa anlamına uygun simge alır.
 * Yol verileri 24×24 tuvalde çizgi (stroke) olarak çizilir; tanımsız sayfa genel belge simgesini alır.
 */
const Y: Record<string, string> = {
  bugun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moduller: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  dosya: 'M4 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z',
  nobet: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM12 9v6M9 12h6',
  atama: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11h6M19 8l3 3-3 3',
  gosterge: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  tahsilat: 'M9 4v16M9 8l6-2M9 12l6-2M13 20c3 0 6-2 6-6',
  sicil: 'M4 21V7l8-4 8 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01',
  roller: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  iz: 'M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  anahtar: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7zM16 9h.01',
  erisim: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4',
  vekalet: 'M4 8h13l-3-3M20 16H7l3 3',
  duyuru: 'M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11',
  toplanti: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  kvkk: 'M12 3v18M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0zM8 21h8',
  odeme: 'M3 7h18v10H3zM3 11h18M7 15h3',
  grafik: 'M4 19l5-6 4 3 7-9M20 7v4M20 7h-4',
  gecis: 'M5 12h14M13 6l6 6-6 6M5 6v12',
  eskalasyon: 'M12 19V5M6 11l6-6 6 6M5 21h14',
  sure: 'M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9 2h6',
  ayar: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  isemri: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5',
  gunluk: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  kartela: 'M7 7h.01M3 3h8l10 10-8 8L3 11z',
  siparis: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01',
  teklif: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4',
  belge: 'M7 3h7l5 5v13H7zM14 3v5h5',
  yeni: 'M12 5v14M5 12h14',
  bildirim: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  yetki: 'M5 12l4 4 10-10',
  acil: 'M12 3 2 20h20L12 3zM12 10v4M12 17h.01',
  nobetay: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  egitim: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6',
  deneme: 'M9 6h11M9 12h11M9 18h11M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5',
  simulasyon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8l6 4-6 4z',
  periyodik: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  saha: 'M12 21s-7-6.3-7-12a7 7 0 1 1 14 0c0 5.7-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
};
const ESLE: Record<string, string> = {
  ana: 'bugun', moduller: 'moduller', dosya: 'dosya', nobet: 'nobetay', acil: 'acil', egitim: 'egitim', simulasyon: 'simulasyon', deneme: 'deneme', periyodik: 'periyodik', atama: 'atama', ticgosterge: 'gosterge', tickapanis: 'tahsilat', sicil: 'sicil', roller: 'roller', iz: 'iz',
  erisimrol: 'anahtar', kurtarma: 'anahtar', erisim: 'erisim', vekalet: 'vekalet', duyuru: 'duyuru', toplanti: 'toplanti', kvkk: 'kvkk', tedodeme: 'odeme', mfteklif: 'tahsilat', teklifperf: 'grafik',
  teklifgecis: 'gecis', eskalasyon: 'eskalasyon', sozsure: 'sure', karnepar: 'ayar', firmaisemri: 'isemri', gunluk: 'gunluk', kartela: 'kartela', tedsiparis: 'siparis', tedteklif: 'teklif',
  ayarlar: 'ayar', kataloglar: 'roller', bt: 'anahtar', hukuk: 'kvkk', yonetim: 'grafik', ik: 'yetki', paydas: 'duyuru', // MOD-1
  belgelerim: 'belge', dosyalarim: 'dosya', isler: 'dosya', yenitalep: 'yeni', bildirim: 'bildirim', yetkilerim: 'yetki', yetkibelge: 'belge', saha: 'saha',
  kullanicilarim: 'atama', // EKSD-7 (CEO 22.12.2026): Kullanıcılarım Belgelerim ile aynı simgeyi taşımaz
};
export function MenuSimge({ sayfa }: { sayfa: string }) {
  return <svg className="ms" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={Y[ESLE[sayfa] ?? ''] ?? Y.belge} /></svg>;
}
