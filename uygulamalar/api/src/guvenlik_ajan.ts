import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { birKez, bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import type { Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';

/**
 * Sunucu ajanı uçları (altyapi/yatonet-ajan.sh). Ajan, "altyapi" izinli hizmet hesabı anahtarıyla (X-Yatonet-Anahtar) bağlanır.
 * YG-1190: onaylı (Aktif) acil erişim sunucuda kişinin hesabına süreli yetki olarak açılır; erişim kapatılınca yetki kaldırılır. Sonuç erişim kaydına yazılır.
 * YG-1042, YG-1197: sunucunun işletim sistemi hesapları ve sudo yetkileri her gün bildirilir; onaylı yönetici rolü veya açık acil erişimi olmayan yetki,
 * parolası açık yetkili hesap, ortak hesap adı, root ile SSH girişi ve parola ile SSH girişi aykırılıktır; aykırılık Bilgi İşlem Müdürüne görev açar.
 */
const BTM = 'Bilgi İşlem Müdürü';
export const SUNUCU_YONETICI_ROLLERI = ['Sistem Yöneticisi', 'Bilgi İşlem Müdürü'];
const ORTAK = new Set(['root', 'admin', 'administrator', 'ubuntu', 'debian', 'yonetici', 'destek', 'ortak']);
const SISTEM_GRUPLARI = new Set(['sudo', 'admin', 'wheel', 'yatonet-yonetici']);

/** Kullanıcı adından (e-posta) sunucu hesap adı: yerel kısım, Türkçe harfler sadeleşir, izinli karakterler kalır. */
export function sunucuHesapAdi(kullaniciAdi: string): string {
  const tr: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  const y = kullaniciAdi.split('@')[0]!.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => tr[h] ?? h).replace(/[^a-z0-9._-]/g, '');
  return (/^[a-z]/.test(y) ? y : `k${y}`).slice(0, 32);
}

type Hesap = { ad: string; gruplar: string[]; parolaKilitli: boolean; sshAnahtari: boolean };
export type Envanter = { sunucu: string; hesaplar: Hesap[]; sudo: string[]; rootSsh: boolean; parolaSsh: boolean };

/** Bildirilen envanteri onaylı yönetici rolleri ve açık acil erişimlerle karşılaştırır. */
export async function envanterKarsilastir(db: Baglam['db'], e: Envanter): Promise<string[]> {
  const yonetici = new Set((await db.query(`SELECT DISTINCT h.kullanici_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif' AND r.rol_adi = ANY($1::text[])`, [SUNUCU_YONETICI_ROLLERI])).rows.map((r) => sunucuHesapAdi(r.kullanici_adi)));
  const acil = new Set((await db.query(`SELECT h.kullanici_adi FROM kir_cam_erisim e JOIN kullanici_hesabi h ON h.kimlik = e.kullanan_ref WHERE e.durum = 'Aktif'`)).rows.map((r) => sunucuHesapAdi(r.kullanici_adi)));
  const a: string[] = [];
  if (e.rootSsh) a.push('root ile SSH girişi açık');
  if (e.parolaSsh) a.push('Parola ile SSH girişi açık');
  const sudoHesap = new Set(e.sudo.filter((x) => !x.startsWith('%')));
  for (const h of e.hesaplar) {
    const yetkili = sudoHesap.has(h.ad) || h.gruplar.some((g) => SISTEM_GRUPLARI.has(g));
    if (ORTAK.has(h.ad) && !h.parolaKilitli) a.push(`Ortak hesap açık: ${h.ad}`);
    if (!yetkili || h.ad === 'root') continue;
    if (!yonetici.has(h.ad) && !acil.has(h.ad)) a.push(`Onay kaydı olmayan yönetici yetkisi: ${h.ad}`);
    if (!h.parolaKilitli) a.push(`Yetkili hesapta parola açık: ${h.ad}`);
  }
  return a;
}

export function guvenlikAjanYollari(s: FastifyInstance, b: Baglam) {
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ajan = async (i: FastifyRequest, y: FastifyReply) => {
    const a = await (await import('./api_surum.js')).entegrasyonKimligi(b.db, i, y);
    return a && a.izinler.includes('altyapi') ? a : null;
  };

  s.get('/altyapi/kir-cam', async (i, y) => {
    if (!(await ajan(i, y))) return y.sent ? y : yok(y);
    const l = (await b.db.query(`SELECT e.kimlik, h.kullanici_adi FROM kir_cam_erisim e JOIN kullanici_hesabi h ON h.kimlik = e.kullanan_ref WHERE e.durum = 'Aktif' ORDER BY e.onay_zamani`)).rows;
    return { acik: l.map((r) => ({ kimlik: r.kimlik, hesap: sunucuHesapAdi(r.kullanici_adi) })) };
  });
  s.post('/altyapi/kir-cam/:id/uygulandi', async (i, y) => {
    const a = await ajan(i, y); if (!a) return y.sent ? y : yok(y);
    const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { durum?: string; not?: string };
    if (!UUID.test(id) || !['Açıldı', 'Kapatıldı', 'Hata'].includes(g.durum ?? '')) return y.code(400).send({ hata: 'Durum Açıldı, Kapatıldı veya Hata olmalıdır.' });
    const e = (await b.db.query(`UPDATE kir_cam_erisim SET sunucu_sonucu = $2, sunucu_zamani = now(), sunucu_notu = $3 WHERE kimlik = $1 RETURNING kapsam`, [id, g.durum, g.not?.slice(0, 300) ?? null])).rows[0];
    if (!e) return yok(y);
    if (g.durum === 'Hata') await bildir(b.db, { olay: `kir-cam-sunucu:${id}:${Date.now()}`, kullanicilar: await rolSahipleri(b.db, await rolId(b.db, BTM)), baslik: 'Acil Erişim Sunucuda Açılamadı', ozet: `${e.kapsam} · ${g.not ?? ''}`.slice(0, 200), oncelik: 'Kritik' });
    await izYaz(b.db, { aktor: null, eylem: `Acil Erişim Sunucuda ${g.durum}`, nesneTuru: 'Acil Erişim', nesneKimligi: id, gerekce: `Sunucu ajanı: ${a.ad}`, sonuc: g.durum === 'Hata' ? 'Başarısız' : 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/altyapi/izin-envanteri', async (i, y) => {
    const a = await ajan(i, y); if (!a) return y.sent ? y : yok(y);
    const g = (i.body ?? {}) as Partial<Envanter>;
    if (typeof g.sunucu !== 'string' || !g.sunucu.trim() || !Array.isArray(g.hesaplar) || !Array.isArray(g.sudo) || g.hesaplar.length > 2000) return y.code(400).send({ hata: 'sunucu, hesaplar ve sudo zorunludur.' });
    const e: Envanter = { sunucu: g.sunucu.trim().slice(0, 200), hesaplar: g.hesaplar.filter((h) => h && typeof h.ad === 'string').map((h) => ({ ad: h.ad, gruplar: Array.isArray(h.gruplar) ? h.gruplar.map(String) : [], parolaKilitli: h.parolaKilitli === true, sshAnahtari: h.sshAnahtari === true })), sudo: g.sudo.map(String), rootSsh: g.rootSsh === true, parolaSsh: g.parolaSsh === true };
    const aykirilik = await envanterKarsilastir(b.db, e);
    await b.db.query(`INSERT INTO guvenlik_sunucu_envanteri (sunucu, veri, aykirilik) VALUES ($1,$2,$3)`, [e.sunucu, JSON.stringify(e), aykirilik]);
    if (aykirilik.length && (await birKez(b.db, 'sunucu-izin-aykiriligi', `${e.sunucu}:${new Date().toISOString().slice(0, 10)}`)))
      await kartAc(b.db, { tur: 'Sunucu İzin Aykırılığı', kategori: 'gorev', baslik: `${e.sunucu} · Sunucu İzin Aykırılığı (${aykirilik.length})`, ozet: aykirilik.join('; ').slice(0, 300), oncelik: 'Yüksek', sahipRol: await rolId(b.db, BTM), nesneTuru: 'Sunucu', nesneKimligi: e.sunucu });
    return { aykirilik };
  });
}
