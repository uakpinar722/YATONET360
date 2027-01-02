import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/400-italic.css';
import { createRoot } from 'react-dom/client';
import './stil.css';
import './stil_ilk.css';
import './stil_kabuk.css';
import './ciftTik'; // U2-036 (K37): çift tıklama kilidi
import { Bekleme } from './Bekleme';
import { EgitimSeridi, Uygulama } from './Uygulama';
import { dugmeRengiBaslat } from './dugme_renk';
import { oneriBaslat } from './oneri';

oneriBaslat(); // YG-1370: birleşik seçim alanı
createRoot(document.getElementById('kok')!).render(<><EgitimSeridi /><Uygulama /><Bekleme /></>);
dugmeRengiBaslat(); // YG-1567: onay yeşil, ret kırmızı
