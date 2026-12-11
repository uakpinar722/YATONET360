/** CEO 11.12.2026: nöbet vardiyaları hizalı tablo; katman başlık gibi kalın, kişi ve tarih aralığı kendi sütunlarında aynı hizadan başlar, satırlar sırayla renkli. */
export function VardiyaTablosu({ satirlar }: { satirlar: { katman: string; kisi: string; aralik: string }[] }) {
  if (!satirlar.length) return null;
  return <div className="vardiya-tablo" role="table" aria-label="Vardiyalar">
    {satirlar.map((x, n) => <div key={n} role="row" className="vt-satir">
      <span role="rowheader" className="vt-katman">{x.katman}</span><span role="cell" className="vt-kisi">{x.kisi}</span><span role="cell" className="vt-aralik">{x.aralik}</span>
    </div>)}
  </div>;
}
