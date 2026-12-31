import type { FastifyInstance, FastifyReply } from 'fastify';
import { digerDenetle } from './metin.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-961 (GÖS-1), CEO Asistanı "Yazışma aktarım süresi": CEO'ya gelen yazışma (e-posta, posta, elden, telefon) geliş zamanıyla YATONET 360 kaydına aktarılır;
 * gösterge 24 saat içinde aktarılanları sayar. İlgili dosya ve belge bağlanabilir.
 */
const ROLLER = ['CEO Asistanı', 'CEO'];
const KANALLAR = ['E-posta', 'Posta', 'Elden', 'Telefon', 'Diğer'];

export function ceoYazismaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, ROLLER])).rowCount);

  s.get('/ceo-yazisma', oturumlu, async (i, y) => {
    if (!(await yetkili(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT c.kimlik, c.gelis_zamani, c.kayit_zamani, c.kanal, c.kanal_diger, c.gonderen, c.konu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, (c.kayit_zamani <= c.gelis_zamani + interval '24 hours') zamaninda
      FROM ceo_yazisma c LEFT JOIN dosya d ON d.kimlik = c.dosya_ref ORDER BY c.gelis_zamani DESC LIMIT 100`)).rows;
  });
  s.post('/ceo-yazisma', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { gelisZamani?: string; kanal?: string; kanalDiger?: string; gonderen?: string; konu?: string; dosyaNo?: string; belge?: string };
    if (!(await yetkili(o.kullanici))) return yok(y);
    const gelis = new Date(g.gelisZamani ?? '');
    if (Number.isNaN(gelis.getTime()) || gelis.getTime() > Date.now() + 60_000) return y.code(400).send({ hata: 'Yazışmanın geliş zamanını giriniz (gelecek zaman olamaz).' });
    if (!KANALLAR.includes(g.kanal ?? '') || !g.gonderen?.trim() || !g.konu?.trim()) return y.code(400).send({ hata: 'Kanal, gönderen ve konu zorunludur.' });
    const dg = digerDenetle(g.kanal, g.kanalDiger, 'Kanal'); if (dg.hata) return y.code(400).send({ hata: dg.hata }); // DGR-1
    const dosya = g.dosyaNo?.trim() ? (await b.db.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1`, [g.dosyaNo.trim()])).rows[0]?.kimlik as string | undefined : undefined;
    if (g.dosyaNo?.trim() && !dosya) return y.code(400).send({ hata: 'Bu numarada dosya bulunamadı.' });
    if (g.belge && !UUID.test(g.belge)) return y.code(400).send({ hata: 'Belge geçersizdir.' });
    const k = (await b.db.query(`INSERT INTO ceo_yazisma (gelis_zamani, kanal, gonderen, konu, dosya_ref, belge_ref, kaydeden_ref, kanal_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [gelis, g.kanal, g.gonderen.trim(), g.konu.trim(), dosya ?? null, g.belge ?? null, o.kullanici, dg.deger])).rows[0].kimlik;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'CEO Yazışması Kaydı', nesneTuru: 'CEO Yazışması', nesneKimligi: k, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: k };
  });
}
