-- İKZ-2 uyumu (R01, CEO 19.12.2026): 0646 eski (R00) dağıtımın ikiz görev ve geçici vekil atamalarını yeni rol adlarına mekanik taşıdı.
-- İkiz görev planı uygulanırken (ikizPlaniUygula) planın asıl rol sahiplerinde ve CEO'da planda bulunmayan ikiz görev / geçici vekil atamaları kapanır;
-- kapanan her atama için rol devri kaydı "İkiz Planı Dışı" nedeniyle açılır ve açık işler Rol Devri göreviyle rolün plandaki sahibine aktarılır (ROL-2).
ALTER TABLE rol_devri DROP CONSTRAINT IF EXISTS rol_devri_neden_check;
ALTER TABLE rol_devri ADD CONSTRAINT rol_devri_neden_check CHECK (neden IN ('Rol Sahibine Geçti', 'Bağlı Görev Sona Erdi', 'İkiz Planı Dışı'));
