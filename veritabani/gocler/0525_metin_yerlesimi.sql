-- YG-692, YG-1443: bildirim kataloğundaki matbu yerleşim (ör. "sonda M6, M8, M9I") metinle birlikte tutulur; e-postada kapanış blokları buna göre eklenir.
ALTER TABLE sablon_metni ADD COLUMN yerlesim text;
