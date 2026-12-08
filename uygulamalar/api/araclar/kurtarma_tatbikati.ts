// YG-1273, YG-1279: kurtarma tatbikatı. En son başarılı yedek ayrı veritabanına (yatonet360_tatbikat) geri yüklenir; süre, veri kaybı ve
// tutarlılık denetimleri JSON olarak yazılır (altyapi/05_kurtarma_tatbikati.sh sonucu YATONET 360'a bildirir). Canlı veritabanına yazılmaz.
// Kullanım: tsx araclar/kurtarma_tatbikati.ts <yedek arşiv klasörü>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { yedekGeriYukle } from '../src/yedek.js';

const e = ortamOku(); const arsiv = process.argv[2]; const parola = e.POSTGRES_SUPER_PAROLA; const KAYNAK = 'yatonet360'; const HEDEF = 'yatonet360_tatbikat';
if (!arsiv || !parola || !e.YATONET_SIFRELEME_ANAHTARI) { console.error('Arşiv klasörü, POSTGRES_SUPER_PAROLA ve YATONET_SIFRELEME_ANAHTARI gerekir.'); process.exit(2); }
const baglan = async (v: string) => { const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: parola, database: v }); await c.connect(); return c; };

const canli = await baglan(KAYNAK);
const y = (await canli.query(`SELECT kimlik, dosya, ozet_sha256, satir_sayisi, baslangic FROM yedek_kaydi WHERE durum = 'Başarılı' AND dosya IS NOT NULL ORDER BY baslangic DESC LIMIT 1`)).rows[0];
if (!y) { console.error('Başarılı yedek kaydı yok.'); process.exit(1); }
const dosya = join(arsiv, basename(y.dosya)); if (!existsSync(dosya)) { console.error(`Yedek dosyası arşivde yok: ${dosya}`); process.exit(1); }
const kayipDk = Math.round((Date.now() - new Date(y.baslangic).getTime()) / 60_000); // tatbikat anındaki veri kaybı: son yedeğin yaşı

const bas = Date.now();
await canli.query(`DROP DATABASE IF EXISTS ${HEDEF}`); await canli.query(`CREATE DATABASE ${HEDEF}`);
const ortam = { ...process.env, PGPASSWORD: parola };
const sema = execFileSync('pg_dump', ['-h', 'localhost', '-U', 'postgres', '--schema-only', '--no-owner', KAYNAK], { env: ortam, maxBuffer: 1 << 28 });
execFileSync('psql', ['-h', 'localhost', '-U', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1', HEDEF], { env: ortam, input: sema });
const yuklenen = await yedekGeriYukle(dosya, { hedefVeritabani: HEDEF, superParola: parola, anahtar: e.YATONET_SIFRELEME_ANAHTARI });
const kurtarmaDk = Math.ceil((Date.now() - bas) / 60_000);

const h = await baglan(HEDEF); const notlar: string[] = [];
const toplam = Object.values(yuklenen).reduce((a, n) => a + n, 0);
const kayitTutarli = y.satir_sayisi === null || toplam === Number(y.satir_sayisi); if (!kayitTutarli) notlar.push(`Satır ${toplam}, yedekte ${y.satir_sayisi}`);
const butunluk = !y.ozet_sha256 || createHash('sha256').update(readFileSync(dosya)).digest('hex') === y.ozet_sha256; if (!butunluk) notlar.push('Dosya özeti uyuşmuyor');
// İlişki: her yabancı anahtar için hedefi olmayan satır aranır.
let yetim = 0;
for (const f of (await h.query(`SELECT c.conrelid::regclass::text t, c.confrelid::regclass::text r, (SELECT string_agg(quote_ident(a.attname), ',' ORDER BY k.o) FROM unnest(c.conkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n) ks,
    (SELECT string_agg(quote_ident(a.attname), ',' ORDER BY k.o) FROM unnest(c.confkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n) rs FROM pg_constraint c WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`)).rows) {
  const n = Number((await h.query(`SELECT count(*) n FROM ${f.t} x WHERE (${f.ks.split(',').map((k: string) => `x.${k}`).join(',')}) IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${f.r} y WHERE (${f.rs.split(',').map((k: string) => `y.${k}`).join(',')}) = (${f.ks.split(',').map((k: string) => `x.${k}`).join(',')}))`)).rows[0].n);
  if (n) { yetim += n; notlar.push(`${f.t}: ${n} yetim kayıt`); }
}
const depo = e.YATONET_DEPO; const ornek = (await h.query(`SELECT depo_anahtari FROM belge_surum WHERE depo_anahtari IS NOT NULL ORDER BY random() LIMIT 20`)).rows;
const belge = !depo || ornek.every((r) => existsSync(join(depo, r.depo_anahtari))); if (!belge) notlar.push('Örnek belge içeriği depoda bulunamadı');
const yetki = Number((await h.query(`SELECT count(*) n FROM rol_atamasi WHERE atama_durumu = 'Aktif'`)).rows[0].n) > 0;
const entegrasyon = Number((await h.query(`SELECT count(*) n FROM entegrasyon_tanimi`)).rows[0].n) === Number((await canli.query(`SELECT count(*) n FROM entegrasyon_tanimi`)).rows[0].n);
let ornekAkis = true;
try { await h.query(`SELECT d.dosya_no, t.taraf_rolu, e.is_emri_no, k.tur FROM dosya d LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik LEFT JOIN is_emri e ON e.dosya_ref = d.kimlik LEFT JOIN is_karti k ON k.nesne_kimligi = d.kimlik::text ORDER BY d.olusturma_zamani DESC LIMIT 50`); } catch (x) { ornekAkis = false; notlar.push(`Örnek akış: ${(x as Error).message}`); }
await h.end(); await canli.query(`DROP DATABASE IF EXISTS ${HEDEF}`); await canli.end();

console.log(JSON.stringify({ tur: 'Felaket Tatbikatı', yedek: y.kimlik, kurtarma: kurtarmaDk, kayip: kayipDk, kayitTutarli, belge, yetki, iliski: yetim === 0, butunluk, entegrasyon, ornekAkis, not: notlar.join('; ').slice(0, 500) || 'Otomatik tatbikat' }));
