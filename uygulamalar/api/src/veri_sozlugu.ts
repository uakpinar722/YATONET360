import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { KISISEL, saklamaKapsami } from './saklama_kapsami.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HUKUK = ['Hukuk, Risk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı'];
type Alan = { modul: string; varlik: string; alan: string; teknik: string; aciklama: string; tip: string; bicim: string; zorunlu: string; liste: string; dogrulama: string; kaynak: string; sahip: string; sinif: string; kisisel: string; saklama: string; grup: string; ekran: string };
let onbellek: Alan[] | null = null;
const oku = (f: string) => JSON.parse(readFileSync(join(KOK, 'veri/sablon', f), 'utf-8')) as Alan[];
export const alanlar = () => (onbellek ??= [...oku('alan_sozlugu.json'), ...oku('alan_sozlugu_ek.json')]);
/** YG-1173: her alanın ekran gösterim durumu alan tanımında tutulur; sistem alanları gösterilmez. */
export const GOSTERIM = /^(Gösterilir|Gösterilmez|Yalnız |Yat sahibine )/;
export const SISTEM_ALANLARI = ['kimlik', 'olusturma_zamani', 'guncelleme_zamani'];
export function gosterimDenetimi(l = alanlar()): string[] {
  return l.filter((a) => !GOSTERIM.test(a.ekran ?? '') || (SISTEM_ALANLARI.includes(a.teknik) && !a.ekran.startsWith('Gösterilmez'))).map((a) => `${a.varlik} · ${a.alan}`);
}
const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR');

/**
 * YG-1243: kalite eşiği zorunluluk tanımından, paylaşım bilgi sınıfından türetilir. Paylaşım, sistemin bilgi sınıfına göre uyguladığı
 * davranıştır (belge.ts: Kurumsal dış kullanıcıya gösterilmez, Kritik yalnız isim bazlı erişim grubunda ve bağlantıyla paylaşılmaz).
 */
export const PAYLASIM: Record<string, string> = {
  'Kamuya Açık': 'Herkese açık',
  Kurumsal: 'Yalnız LGM içi; dış kullanıcıya gösterilmez',
  Gizli: 'Yetkili LGM rolleri ve dosyanın ilgili tarafları',
  Kritik: 'Yalnız isim bazlı erişim grubu; bağlantıyla paylaşılmaz',
};
export function kaliteEsigi(zorunlu: string): string {
  if (zorunlu === 'Zorunlu' || zorunlu.startsWith('Sistem')) return 'Doluluk %100; doğrulama kuralına uyum %100';
  if (zorunlu.startsWith('Koşullu')) return 'Koşul sağlandığında doluluk %100; doğrulama kuralına uyum %100';
  return 'Doluluk eşiği yok; girilen değerde doğrulama kuralına uyum %100';
}
export const sozlukSatiri = (a: Alan) => ({ ...a, kaliteEsigi: kaliteEsigi(a.zorunlu), paylasim: PAYLASIM[a.sinif] ?? 'Tanımsız' });
/** YG-1243: aynı teknik ad farklı varlıklarda farklı veri tipiyle tanımlanmışsa çelişki olarak listelenir (sistem alanları hariç). */
export function kavramCeliskileri(l = alanlar()) {
  const m = new Map<string, Map<string, Set<string>>>();
  for (const a of l) {
    if (SISTEM_ALANLARI.includes(a.teknik) || !a.tip) continue;
    const t = m.get(a.teknik) ?? new Map<string, Set<string>>(); t.set(a.tip, (t.get(a.tip) ?? new Set<string>()).add(a.varlik)); m.set(a.teknik, t);
  }
  return [...m.entries()].filter(([, t]) => t.size > 1).map(([teknik, t]) => ({ teknik, tanimlar: [...t.entries()].map(([tip, v]) => ({ tip, varliklar: [...v] })) })).sort((x, y) => x.teknik.localeCompare(y.teknik, 'tr'));
}

/**
 * CEO 15.12.2026: sözlük yalnız belgelerden (LGM-2026-014) değil, yazılımda tanımlanan veritabanı şemasından da okunur. Şema satırında tip, zorunluluk,
 * bağlı tablo ve izinli değerler doğrudan şemadan; saklama grubu saklama kapsamından (YG-1224); kişisel veri işareti sütun adından veya kişi bağından gelir.
 * Bilgi sınıfı, aynı teknik adlı alan belge sözlüğünde tek sınıfla tanımlıysa ondan alınır; değilse "Belirlenmedi" yazılır (tahmin yazılmaz).
 */
type SemaAlan = Alan & { kaynakTuru: 'Sistem Şeması' };
let semaOnbellek: { zaman: number; l: SemaAlan[]; tablo: number } | null = null;
const TIP: [RegExp, string][] = [[/^uuid/, 'Kimlik / Referans'], [/^(text|character varying)\[\]/, 'Liste'], [/^(text|character varying|citext)/, 'Metin'], [/^(integer|bigint|smallint)/, 'Tam Sayı'], [/^numeric/, 'Ondalık Sayı'], [/^boolean/, 'Evet / Hayır'], [/^date/, 'Tarih'], [/^timestamp/, 'Tarih ve Saat'], [/^jsonb?/, 'Yapılandırılmış Veri'], [/^bytea/, 'Dosya İçeriği'], [/^time/, 'Saat']];
const SAKLAMA_DAYANAK: Record<string, string> = { 'Belge Türüne Göre': 'Belge türünün saklama grubu', 'Tanım Verisi': 'Süreye tabi değil (tanım verisi)', 'Karar Bekliyor': 'Karar bekliyor' };
export async function semaAlanlari(db: Pool): Promise<{ l: SemaAlan[]; tablo: number }> {
  if (semaOnbellek && Date.now() - semaOnbellek.zaman < 600_000) return semaOnbellek;
  const kolon = (await db.query(`SELECT c.relname::text tablo, a.attname::text sutun, format_type(a.atttypid, a.atttypmod) tip, a.attnotnull zorunlu, a.atthasdef varsayilan,
      (SELECT k.confrelid::regclass::text FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum] LIMIT 1) bag,
      (SELECT string_agg(pg_get_constraintdef(k.oid), ' ') FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'c' AND k.conkey = ARRAY[a.attnum]) kontrol
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> 'sema_gocu' ORDER BY c.relname, a.attnum`)).rows as { tablo: string; sutun: string; tip: string; zorunlu: boolean; varsayilan: boolean; bag: string | null; kontrol: string | null }[];
  const saklama = new Map((await saklamaKapsami(db)).map((x) => [x.tablo, x.grup ?? SAKLAMA_DAYANAK[x.dayanak] ?? '']));
  const sinif = new Map<string, Set<string>>(); for (const a of alanlar()) if (a.teknik && a.sinif) sinif.set(a.teknik, (sinif.get(a.teknik) ?? new Set<string>()).add(a.sinif));
  const KISI = new Set(['kullanici_hesabi', 'taraf', 'dosya_tarafi']);
  const l = kolon.map((x): SemaAlan => {
    const sn = sinif.get(x.sutun); const degerler = x.kontrol ? [...x.kontrol.matchAll(/'((?:[^']|'')*)'::text/g)].map((m) => m[1]!.replace(/''/g, "'")) : [];
    return { kaynakTuru: 'Sistem Şeması', modul: 'YATONET 360 Veritabanı', varlik: x.tablo, alan: x.sutun, teknik: x.sutun, aciklama: '', tip: TIP.find(([re]) => re.test(x.tip))?.[1] ?? x.tip, bicim: x.tip,
      zorunlu: x.zorunlu ? (x.varsayilan ? 'Sistem (varsayılan değerle dolar)' : 'Zorunlu') : 'İsteğe bağlı', liste: degerler.length ? degerler.join(', ') : x.bag ? `Bağlı tablo: ${x.bag}` : '',
      dogrulama: '', kaynak: 'YATONET 360 veritabanı şeması', sahip: '', sinif: sn?.size === 1 ? [...sn][0]! : 'Belirlenmedi', kisisel: KISISEL.test(x.sutun) ? 'Evet' : x.bag && KISI.has(x.bag) ? 'Evet (kişiye bağ)' : 'Hayır',
      saklama: saklama.get(x.tablo) ?? '', grup: '', ekran: SISTEM_ALANLARI.includes(x.sutun) ? 'Gösterilmez (sistem alanı)' : '' };
  });
  semaOnbellek = { zaman: Date.now(), l, tablo: new Set(kolon.map((x) => x.tablo)).size };
  return semaOnbellek;
}

/** YG-1243: ortak veri sözlüğü LGM-2026-014'ten okunur. YG-1179: kişisel veri envanteri varlık bazında; amaç ve hukuki sebep Hukuk tarafından girilir. */
export function veriSozluguYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const hukuk = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, HUKUK])).rowCount);

  const celiskiYetkili = async (k: string) => (await hukuk(k)) || Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi IN ('Bilgi İşlem Uzmanı')`, [k])).rowCount);

  s.get('/veri-sozlugu', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const q = kucuk(String((i.query as { q?: string }).q ?? '').trim());
    if (q.length < 2) return y.code(400).send({ hata: 'En az iki harf yazınız.' });
    const ekran = String((i.query as { ekran?: string }).ekran ?? ''); const kaynak = String((i.query as { kaynak?: string }).kaynak ?? '');
    const belge = kaynak === 'Sistem Şeması' ? [] : alanlar().filter((a) => kucuk(`${a.alan} ${a.teknik} ${a.varlik}`).includes(q) && (!ekran || a.ekran.startsWith(ekran))).map((a) => ({ ...a, kaynakTuru: 'Belge Sözlüğü' }));
    const sema = kaynak === 'Belge Sözlüğü' || ekran ? [] : (await semaAlanlari(b.db)).l.filter((a) => kucuk(`${a.teknik} ${a.varlik}`).includes(q));
    const l = [...belge, ...sema];
    return { toplam: l.length, belge: belge.length, sema: sema.length, satirlar: l.slice(0, 150).map(sozlukSatiri) };
  });
  // CEO 15.12.2026: sözlüğün iki kaynağının büyüklüğü ve çelişki raporunu görme yetkisi (yetkisiz kullanıcıya düğme gösterilmez).
  s.get('/veri-sozlugu/ozet', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const sm = await semaAlanlari(b.db);
    return { belge: alanlar().length, belgeVarlik: new Set(alanlar().map((a) => a.varlik)).size, sema: sm.l.length, semaTablo: sm.tablo, celiskiYetkisi: await celiskiYetkili(o.kullanici) };
  });
  // Çelişki raporu alan adlarını (maliyet alanları dahil) listeler; yalnız veri sözlüğünü yöneten Hukuk ve Bilgi İşlem görür.
  s.get('/veri-sozlugu/celiskiler', oturumlu, async (i, y) => {
    if (!(await celiskiYetkili(i.oturum!.kullanici))) return yok(y);
    return kavramCeliskileri();
  });

  s.get('/veri-envanteri', oturumlu, async (i, y) => {
    if (!(await hukuk(i.oturum!.kullanici))) return yok(y);
    const grup = new Map<string, { varlik: string; alanlar: string[]; ozel: number; saklama: Set<string> }>();
    for (const a of alanlar()) {
      if (a.kisisel !== 'Evet' && a.kisisel !== 'Özel nitelikli') continue;
      const g = grup.get(a.varlik) ?? { varlik: a.varlik, alanlar: [], ozel: 0, saklama: new Set<string>() };
      g.alanlar.push(a.alan); if (a.kisisel === 'Özel nitelikli') g.ozel++; if (a.saklama) g.saklama.add(a.saklama); grup.set(a.varlik, g);
    }
    const kayit = new Map((await b.db.query(`SELECT * FROM kisisel_veri_envanteri`)).rows.map((r) => [r.varlik as string, r]));
    return [...grup.values()].sort((x, z) => x.varlik.localeCompare(z.varlik, 'tr')).map((g) => { const k = kayit.get(g.varlik); return { varlik: g.varlik, alanSayisi: g.alanlar.length, ozelNitelikli: g.ozel, saklama: [...g.saklama], ilgiliKisi: k?.ilgili_kisi_grubu ?? null, kategori: k?.veri_kategorisi ?? null, amac: k?.isleme_amaci ?? null, hukuki: k?.hukuki_sebep ?? null, alici: k?.alici ?? null, tedbir: k?.guvenlik_tedbiri ?? null, tamam: Boolean(k) }; });
  });

  s.post('/veri-envanteri', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { varlik?: string; ilgiliKisi?: string; kategori?: string; amac?: string; hukuki?: string; alici?: string; tedbir?: string };
    if (!(await hukuk(o.kullanici))) return yok(y);
    if (!g.varlik || !alanlar().some((a) => a.varlik === g.varlik && a.kisisel !== 'Hayır')) return y.code(400).send({ hata: 'Kişisel veri içeren bir varlık seçiniz.' });
    const D = [g.ilgiliKisi, g.kategori, g.amac, g.hukuki, g.alici, g.tedbir].map((x) => x?.trim());
    if (D.some((x) => !x)) return y.code(400).send({ hata: 'İlgili kişi grubu, kategori, amaç, hukuki sebep, alıcı ve güvenlik tedbiri zorunludur.' });
    await b.db.query(`INSERT INTO kisisel_veri_envanteri (varlik, ilgili_kisi_grubu, veri_kategorisi, isleme_amaci, hukuki_sebep, alici, guvenlik_tedbiri, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (varlik) DO UPDATE SET ilgili_kisi_grubu = $2, veri_kategorisi = $3, isleme_amaci = $4, hukuki_sebep = $5, alici = $6, guvenlik_tedbiri = $7, guncelleyen_ref = $8, zaman = now()`, [g.varlik, ...D, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kişisel Veri Envanteri', nesneTuru: 'Varlık', nesneKimligi: g.varlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
