import { tabloAdlari } from './rapor_katalogu.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Tanim = { kayitTuru: string; durum: string; isAnlami: string; girisKosulu: string; cikisKosulu: string; yetkiliRol: string; izinliGecisler: string[]; zorunluAciklama: boolean; sureDurur: boolean; otomatikBildirim: string | null; musteriAdi: string | null };
/** YG-634: onaylı tanım sözlüğe işlenir; belgelerin uyarlanması öneren kişiye görev olur. */
async function sozlugeIsle(c: Pool | PoolClient, t: Tanim, yapan: string, oneren: string) {
  await c.query(`INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (kayit_turu, durum) DO UPDATE SET is_anlami = EXCLUDED.is_anlami, giris_kosulu = EXCLUDED.giris_kosulu, cikis_kosulu = EXCLUDED.cikis_kosulu, yetkili_rol = EXCLUDED.yetkili_rol, izinli_gecisler = EXCLUDED.izinli_gecisler, zorunlu_aciklama = EXCLUDED.zorunlu_aciklama, sure_durur = EXCLUDED.sure_durur, otomatik_bildirim = EXCLUDED.otomatik_bildirim, musteri_adi = EXCLUDED.musteri_adi, guncelleyen_ref = EXCLUDED.guncelleyen_ref`,
    [t.kayitTuru, t.durum, t.isAnlami, t.girisKosulu, t.cikisKosulu, t.yetkiliRol, t.izinliGecisler, t.zorunluAciklama, t.sureDurur, t.otomatikBildirim, t.musteriAdi, yapan]);
  await kartAc(c, { tur: 'Sözlük Belge Uyarlaması', kategori: 'gorev', baslik: `Durum Sözlüğü · ${t.kayitTuru} · ${t.durum}`, ozet: `Onaylı tanım: ${t.isAnlami}. Bu durumu anlatan belge ve formları uyarlayınız.`.slice(0, 300), sahipKullanici: oneren, nesneTuru: 'Durum Sözlüğü', nesneKimligi: `${t.kayitTuru}:${t.durum}` });
}
const ONERI = 'Durum Sözlüğü Önerisi';
kapanisKaydet(ONERI, async (c, k, karar, yapan) => {
  if (karar !== 'Onayla' && karar !== 'Reddet') return;
  const o = (await c.query(`UPDATE durum_sozlugu_onerisi SET durum = $2, karar_zamani = now() WHERE kimlik = $1::uuid AND durum = 'Onayda' RETURNING veriler, oneren_ref`, [k.nesne_kimligi, karar === 'Onayla' ? 'Uygulandı' : 'Reddedildi'])).rows[0];
  if (o && karar === 'Onayla') await sozlugeIsle(c, o.veriler as Tanim, yapan, o.oneren_ref);
});

const ROLLER = ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'Hukuk, Risk ve Uyum Direktörü', 'CEO'];
const dolu = (x?: string) => typeof x === 'string' && x.trim().length > 0;

/** YG-1365: her kayıt türünün durum değerleri CHECK kısıtlarından okunur. */
export async function durumKaynagi(db: Pool): Promise<{ kayit_turu: string; alan: string; durumlar: string[] }[]> {
  return (await db.query(`SELECT kayit_turu, alan, tanim FROM durum_kaynagi ORDER BY kayit_turu, alan`)).rows
    .map((r) => ({ kayit_turu: r.kayit_turu as string, alan: r.alan as string, durumlar: [...(r.tanim as string).matchAll(/'((?:[^']|'')*)'::text/g)].map((m) => (m[1] ?? '').replace(/''/g, "'")) }))
    .filter((r) => r.durumlar.length > 1);
}

export function durumSozluguYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const icKullanici = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü'`, [k])).rowCount);
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, ROLLER])).rowCount);

  // Tüm LGM personeli okur; tanımsız durumlar ve aynı adın farklı anlamları ayrıca listelenir.
  s.get('/durum-sozlugu', oturumlu, async (i, y) => {
    if (!(await icKullanici(i.oturum!.kullanici))) return yok(y);
    const kaynak = await durumKaynagi(b.db);
    const kayit = (await b.db.query(`SELECT kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi FROM durum_sozlugu`)).rows;
    const bul = (t: string, d: string) => kayit.find((x) => x.kayit_turu === t && x.durum === d) ?? null;
    const turler = kaynak.map((k) => ({ ...k, tanimlar: k.durumlar.map((d) => ({ durum: d, tanim: bul(k.kayit_turu, d) })) }));
    const anlam = new Map<string, Set<string>>();
    for (const x of kayit) { const s2 = anlam.get(x.durum) ?? new Set(); s2.add(x.is_anlami.trim()); anlam.set(x.durum, s2); }
    return { tabloAdlari: tabloAdlari(), // DS-1 (CEO 24.12.2026): kayıt türleri ekranda Türkçe adıyla
      turler, yetkili: await yetkili(i.oturum!.kullanici),
      ozet: { tur: kaynak.length, durum: kaynak.reduce((a, k) => a + k.durumlar.length, 0), tanimli: kayit.length },
      cakisma: [...anlam].filter(([, v]) => v.size > 1).map(([d, v]) => ({ durum: d, anlamlar: [...v] })),
      // YG-060: son 90 günde sözlükteki izinli geçişler dışında yapılan durum değişiklikleri.
      ihlaller: (await b.db.query(`SELECT kayit_turu, eski, yeni, count(*)::int sayi, max(zaman) son FROM durum_gecis_ihlali WHERE zaman > now() - interval '90 days' GROUP BY kayit_turu, eski, yeni ORDER BY count(*) DESC LIMIT 100`)).rows,
    };
  });
  // Aynı durum adı başka bir kayıt türünde farklı anlamla tanımlıysa kayıt reddedilir.
  s.post('/durum-sozlugu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kayitTuru?: string; durum?: string; isAnlami?: string; girisKosulu?: string; cikisKosulu?: string; yetkiliRol?: string; izinliGecisler?: string[]; zorunluAciklama?: boolean; sureDurur?: boolean; otomatikBildirim?: string; musteriAdi?: string };
    if (!(await yetkili(o.kullanici))) return yok(y);
    const k = (await durumKaynagi(b.db)).find((x) => x.kayit_turu === g.kayitTuru);
    if (!k || !k.durumlar.includes(g.durum ?? '')) return y.code(400).send({ hata: 'Kayıt türü veya durum sistemde tanımlı değildir.' });
    if (!dolu(g.isAnlami) || !dolu(g.girisKosulu) || !dolu(g.cikisKosulu) || !dolu(g.yetkiliRol)) return y.code(400).send({ hata: 'İş anlamı, giriş koşulu, çıkış koşulu ve yetkili rol zorunludur.' });
    const gecis = (g.izinliGecisler ?? []).filter(dolu);
    const yanlis = gecis.filter((x) => !k.durumlar.includes(x) || x === g.durum); if (yanlis.length) return y.code(400).send({ hata: `Geçişler aynı kayıt türünün diğer durumları olmalıdır: ${yanlis.join(', ')}` });
    if (g.yetkiliRol!.trim() !== 'Sistem' && !(await b.db.query(`SELECT 1 FROM rol WHERE rol_adi = $1`, [g.yetkiliRol!.trim()])).rowCount) return y.code(400).send({ hata: 'Yetkili rol, Rol Kataloğundaki bir rol veya otomatik geçişlerde "Sistem" olmalıdır.' });
    const baska = (await b.db.query(`SELECT kayit_turu, is_anlami FROM durum_sozlugu WHERE durum = $1 AND kayit_turu <> $2 AND lower(trim(is_anlami)) <> lower(trim($3)) LIMIT 1`, [g.durum, g.kayitTuru, g.isAnlami])).rows[0];
    if (baska) return y.code(409).send({ hata: `"${g.durum}" durumu ${baska.kayit_turu} kaydında "${baska.is_anlami}" anlamıyla tanımlıdır; aynı ad farklı anlam taşıyamaz.` });
    // YG-634: değişiklik CEO onayıyla uygulanır; CEO'nun kendi kaydı doğrudan işlenir. Her iki yolda belgelerin uyarlanması görevi doğar.
    const t: Tanim = { kayitTuru: g.kayitTuru!, durum: g.durum!, isAnlami: g.isAnlami!.trim(), girisKosulu: g.girisKosulu!.trim(), cikisKosulu: g.cikisKosulu!.trim(), yetkiliRol: g.yetkiliRol!.trim(), izinliGecisler: gecis, zorunluAciklama: g.zorunluAciklama === true, sureDurur: g.sureDurur === true, otomatikBildirim: g.otomatikBildirim?.trim() || null, musteriAdi: g.musteriAdi?.trim() || null };
    const ceo = (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'CEO'`, [o.kullanici])).rowCount;
    if (!ceo) {
      const c = await b.db.connect();
      try {
        await c.query('BEGIN');
        const r = (await c.query(`INSERT INTO durum_sozlugu_onerisi (kayit_turu, hedef_durum, veriler, oneren_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [t.kayitTuru, t.durum, JSON.stringify(t), o.kullanici])).rows[0];
        await kartAc(c, { tur: ONERI, baslik: `Durum Sözlüğü Önerisi · ${t.kayitTuru} · ${t.durum}`, ozet: `${t.isAnlami} · Giriş: ${t.girisKosulu} · Çıkış: ${t.cikisKosulu} · Yetkili: ${t.yetkiliRol}`.slice(0, 300), hazirlayan: o.kullanici, zincir: [await rolId(c, 'CEO')], nesneTuru: 'Durum Sözlüğü Önerisi', nesneKimligi: r.kimlik });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Durum Sözlüğü Önerisi', nesneTuru: 'Durum Sözlüğü', nesneKimligi: `${t.kayitTuru}:${t.durum}`, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
        return { oneri: r.kimlik };
      } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
    }
    await sozlugeIsle(b.db, t, o.kullanici, o.kullanici);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Durum Sözlüğü Güncellendi', nesneTuru: 'Durum Sözlüğü', nesneKimligi: `${g.kayitTuru}:${g.durum}`, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
