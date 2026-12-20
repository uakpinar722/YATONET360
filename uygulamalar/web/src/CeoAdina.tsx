import { createContext, useContext, type ReactNode } from 'react';

/**
 * CEO-1 (CEO 14.12.2026): CEO kişisel kayıt formu doldurmaz; izin, masraf, özel araç ve seyahat kayıtlarını CEO Asistanı "CEO adına" girer.
 * İdari Talebim'deki tek seçim formlara bu bağlamla geçer; seçiliyken istek gövdesine adina: 'CEO' eklenir ve kayıt CEO'nun onayına gider.
 */
/** EKS-10: bir talep formu kaydedince İdari Talebim'deki Taleplerim tablosu yenilenir. */
export const TALEP_DEGISTI = 'idari-talep-degisti';
export const talepDegisti = () => window.dispatchEvent(new Event(TALEP_DEGISTI));
const Baglam = createContext(false);
export const CeoAdinaSaglayici = ({ adina, children }: { adina: boolean; children: ReactNode }) => <Baglam.Provider value={adina}>{children}</Baglam.Provider>;
/** Seçiliyse istek gövdesine eklenecek alan. */
export function useCeoAdina(): { adina: boolean; ek: { adina?: 'CEO' } } {
  const adina = useContext(Baglam);
  return { adina, ek: adina ? { adina: 'CEO' } : {} };
}
