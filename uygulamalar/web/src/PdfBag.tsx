/** YG-665, YG-667: kendi kayıt tablosu olan Ek II formunun kaydı kutu düzeninde PDF olarak indirilir. */
export const PdfBag = ({ kod, id }: { kod: string; id: string }) => <a className="lnk" href={`/api/form-pdf/${encodeURIComponent(kod)}/${id}`} download aria-label="Kaydı PDF Olarak İndir">PDF</a>;
