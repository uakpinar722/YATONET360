import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy } from './metin.js';
import { pdfUret, type BelgeTanim } from './pdf.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const GORUR = ['Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü']; // EKS-9: karar veren Direktör de görür
const DEGERLENDIRME = ['Onaylı', 'Koşullu Onaylı', 'Reddedildi'];
type Sablon = { ad: string; sutunlar: string[]; satirlar: string[][] };
let sablon: Sablon | undefined;

/**
 * YG-1430: İş Birliği Firması Çerçeve Sözleşmesi Ek-1 (Firma Bilgileri ve Ön Yeterlilik Kontrol Listesi) sicilden otomatik doldurulur.
 * Satır başlıkları onaylı sözleşme metninden aynen alınır; sicilde karşılığı olmayan satır boş bırakılır (veri uydurulmaz). Sigorta satırı sicilden doldurulmaz.
 */
export async function cerceveEk1(db: Baglam['db'], kurulus: string) {
  const k = (await db.query(`SELECT * FROM kurulus WHERE kimlik = $1 AND 'Çözüm Ortağı' = ANY(kayit_rolleri)`, [kurulus])).rows[0];
  if (!k) return null;
  const yb = (await db.query(`SELECT gecerlilik_bitis FROM sicil_belgesi WHERE kurulus_ref = $1 AND tur = 'Temsil ve İmza Yetkisi Belgesi' ORDER BY olusturma_zamani DESC LIMIT 1`, [kurulus])).rows[0];
  const br = (await db.query(`SELECT ana_brans, durum FROM brans_yetkinligi WHERE kurulus_ref = $1 ORDER BY ana_brans`, [kurulus])).rows;
  sablon ??= JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'ib_cerceve_ek1.json'), 'utf8')) as Sablon;
  const bos = '……………';
  const j = (l: (string | null | undefined)[]) => l.filter((x) => x && String(x).trim()).join(' · ') || null;
  const deger: (string | null)[] = [
    k.ticari_unvan,
    j([k.mersis_no && `MERSİS ${k.mersis_no}`, k.vergi_no && `Vergi No ${k.vergi_no}`, k.vergi_dairesi && `Vergi Dairesi ${k.vergi_dairesi}`]),
    j([j([k.adres, k.mahalle, k.ilce && k.il ? `${k.ilce} / ${k.il}` : k.il]), k.kurumsal_eposta, k.kurumsal_telefon]),
    j([k.yetkili_kisi, yb && `Temsil ve İmza Yetkisi Belgesi${yb.gecerlilik_bitis ? ` (geçerlilik ${gunAy(yb.gecerlilik_bitis)})` : ''}`]), // FR-SCL-003
    j([...br.map((x) => `${x.ana_brans} (${x.durum})`), ...(k.tali_branslar ?? [])]),
    j([...(k.hizmet_bolgeleri ?? [])]),
    k.calisan_sayisi ? `${k.calisan_sayisi} çalışan` : null,
  ];
  const satirlar = sablon.satirlar.map((s, i) => {
    let d = deger[i] ?? null;
    if (s[0] === 'LİMİT GLOBAL MARINE Değerlendirme Durumu') d = DEGERLENDIRME.includes(k.kayit_asamasi) ? k.kayit_asamasi : null;
    if (s[0] === 'Koşullar / Yetkili Onay / Değerlendirme Tarihi') d = k.kabul_karar_zamani ? gunAy(k.kabul_karar_zamani) : null;
    return [s[0]!, d ?? bos];
  });
  const t: BelgeTanim = {
    ad: sablon.ad, no: `${k.sicil_no}-EK1`, tarih: gunAy(new Date()), surum: 'Rev.1', dil: 'tr',
    bolumler: [{ baslik: sablon.ad, tur: 'tablo', sutunlar: sablon.sutunlar.map((ad) => ({ ad })), satirlar }],
  } as unknown as BelgeTanim;
  return { sicilNo: k.sicil_no as string, t, satirlar };
}

export function firmaEk1Yollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // Sicil birimi ve firmanın kendi kullanıcısı görür.
  const erisir = async (k: string, kurulus: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, GORUR])).rowCount)
    || Boolean((await b.db.query(`SELECT 1 FROM kurulus_kullanici WHERE kurulus_ref = $1 AND kullanici_ref = $2`, [kurulus, k])).rowCount);
  s.get('/firma/:id/cerceve-ek1', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await erisir(o.kullanici, id))) return yok(y);
    const r = await cerceveEk1(b.db, id); if (!r) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Çerçeve Sözleşme Ek-1 Üretildi', nesneTuru: 'Kuruluş', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="${encodeURIComponent(`${r.sicilNo}-EK1.pdf`)}"`).send(await pdfUret(r.t));
  });
}
