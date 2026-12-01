import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeUret, degisiklikKaydiTanim, gizlilikIsareti, hasarIhbarTanim, onDegerlendirmeTanim, type UretimTuru } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { pdfUret, type BelgeTanim } from './pdf.js';
import { UUID } from './yat.js';

/**
 * YG-1364: iç kayıtlar kullanıcıya ayrı belge olarak açılmaz; kayıt dosya ekranındaki "İç Kayıtlar" bölümünde durur.
 * A4 çıktı yalnız talep (yazdırma, denetim) hâlinde anında üretilir ve dosyaya eklenmez; arşiv devrinde ise resmî sürüm olarak dosyaya bağlanır.
 * Kapsam: Hasar İhbar ve İlk Kayıt (FR-OPS-009, YG-715), Ön Değerlendirme Raporu (RP-OPS-001, YG-651), Değişiklik Kaydı (FR-UYG-003, YG-656).
 */
type Db = Pool | PoolClient;
type Tanim = { dosyaAdi: string; sinif: string; t: BelgeTanim };
type IcKayit = { tur: UretimTuru; kod: string; liste: string; tanim: (db: Db, nesne: string) => Promise<Tanim> };
export const IC_KAYITLAR: IcKayit[] = [
  { tur: 'Hasar İhbar ve İlk Kayıt', kod: 'FR-OPS-009', tanim: (db, n) => hasarIhbarTanim(db, n) as Promise<Tanim>,
    liste: `SELECT d.kimlik::text nesne, d.dosya_no etiket, a.karar_zamani zaman FROM dosya d JOIN dosya_acilis_karari a ON a.dosya_ref = d.kimlik WHERE d.kimlik = $1 AND d.talep_ref IS NOT NULL` },
  { tur: 'Ön Değerlendirme Raporu', kod: 'RP-OPS-001', tanim: (db, n) => onDegerlendirmeTanim(db, n) as Promise<Tanim>,
    liste: `SELECT kimlik::text nesne, 'Sürüm ' || surum etiket, olusturma_zamani zaman FROM on_degerlendirme WHERE dosya_ref = $1 ORDER BY surum` },
  { tur: 'Değişiklik Kaydı', kod: 'FR-UYG-003', tanim: (db, n) => degisiklikKaydiTanim(db, n) as Promise<Tanim>,
    liste: `SELECT kimlik::text nesne, degisiklik_no || ' · ' || tur etiket, olusturma_zamani zaman FROM degisiklik_protokolu WHERE dosya_ref = $1 ORDER BY olusturma_zamani` },
];

export async function icKayitlar(db: Db, dosya: string) {
  const l: { tur: string; kod: string; nesne: string; etiket: string; zaman: string }[] = [];
  for (const k of IC_KAYITLAR) for (const r of (await db.query(k.liste, [dosya])).rows) l.push({ tur: k.tur, kod: k.kod, ...r });
  return l;
}

/** Arşiv devrinde iç kayıtların A4 sürümü dosyaya resmî sürüm olarak bağlanır (kuyrukla üretilir). */
export async function arsivIcKayitlari(c: Db, dosya: string): Promise<void> {
  for (const k of await icKayitlar(c, dosya)) await belgeUret(c, { tur: k.tur as UretimTuru, nesne: k.nesne, dosya });
}

export function icKayitYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // İç kayıt yalnız LGM personeline ve dosyaya erişimi olana görünür.
  const erisir = async (k: string, grup: string, id: string) => grup === 'LGM İç Rolü' && UUID.test(id) && (await dosyaErisimi(b.db, k, id));

  s.get('/dosya/:id/ic-kayitlar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    return icKayitlar(b.db, id);
  });

  s.get('/dosya/:id/ic-kayit/:kod/:nesne', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, kod, nesne } = i.params as { id: string; kod: string; nesne: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    const k = IC_KAYITLAR.find((x) => x.kod === kod);
    if (!k || !(await icKayitlar(b.db, id)).some((x) => x.kod === kod && x.nesne === nesne)) return yok(y);
    const v = await k.tanim(b.db, nesne);
    v.t.isaret ??= gizlilikIsareti(v.sinif, v.t.dosyaNo, v.t.dil);
    const pdf = await pdfUret(v.t);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge İndirildi', nesneTuru: k.tur, nesneKimligi: nesne, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="${encodeURIComponent(v.dosyaAdi)}"`).send(pdf);
  });
}
