import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { sayac } from './sure.js';
import { UUID } from './yat.js';
import { koru, kurulusGuncelle, kurulusOlustur } from './firma_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

export type Satir = Record<string, string | undefined>;
const SICIL = ['Paydaş Yönetimi Uzmanı'];
const dolu = (x?: string) => (x?.trim() ? x.trim() : null);
const sayi = (x?: string) => (x?.trim() && !Number.isNaN(Number(x.replace(',', '.'))) ? Number(x.replace(',', '.')) : null);

/** YG-1258: 0XXX XXX XX XX; çözülemeyen null döner, kayıt Kontrol edilmeli işaretlenir. */
export function telefonBicimi(s: string | null | undefined): string | null {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('90') && d.length === 12) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  if (d.length !== 10 || !/^[2-5]/.test(d)) return null;
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}

/** YG-1338: il ve ilçe adı Türkçe başlık harfiyle (her sözcüğün ilk harfi büyük); boşsa null. */
export function ilBaslik(s: string | null | undefined): string | null {
  const t = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return null;
  return t.toLocaleLowerCase('tr-TR').split(/([ -])/).map((p) => (p === ' ' || p === '-' ? p : p.charAt(0).toLocaleUpperCase('tr-TR') + p.slice(1))).join('');
}

/** YG-1264, YG-1265: bölge tabloları ana veriden yüklenir (dosya depoya alınmaz). */
export async function bolgeYukle(c: PoolClient, g: { bolgeler: Satir[]; iller: Satir[] }): Promise<{ bolge: number; il: number }> {
  let bolge = 0; let il = 0;
  for (const r of g.bolgeler) { if (!dolu(r['İl']) || !dolu(r['İlçe'])) continue; await c.query(`INSERT INTO bolge_eslesme (il, ilce, bolge, hizmet_kumesi, saha_merkezi, kalici_saha, destek) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (il, ilce) DO UPDATE SET bolge = $3, hizmet_kumesi = $4, saha_merkezi = $5, kalici_saha = $6, destek = $7`, [r['İl'], r['İlçe'], r['Bölge'], r['Hizmet Kümesi'], dolu(r['Saha Merkezi']), r['Kalıcı Saha Koordinatörü'] === 'Evet', dolu(r['Destek'])]); bolge++; }
  for (const r of g.iller) { if (!dolu(r['İl'])) continue; await c.query(`INSERT INTO il_varsayilan (il, bolge, hizmet_kumesi) VALUES ($1,$2,$3) ON CONFLICT (il) DO UPDATE SET bolge = $2, hizmet_kumesi = $3`, [r['İl'], r['Bölge'], r['Varsayılan Hizmet Kümesi']]); il++; }
  return { bolge, il };
}
/** Bölgesi boş firma ve bağlama noktasını önce ilçeden, yoksa il varsayılanından bağlar. */
export async function bolgeTuret(db: Pool): Promise<number> {
  let n = 0;
  for (const t of ['kurulus', 'baglama_noktasi', 'firma_tesisi']) { // YG-348: tesis kaydı da
    const sm = t === 'kurulus' ? ', saha_merkezi = b.saha_merkezi' : '';
    n += (await db.query(`UPDATE ${t} x SET bolge = b.bolge, hizmet_kumesi = b.hizmet_kumesi${sm} FROM bolge_eslesme b WHERE x.bolge IS NULL AND lower(x.il) = lower(b.il) AND lower(x.ilce) = lower(b.ilce)`)).rowCount ?? 0;
    n += (await db.query(`UPDATE ${t} x SET bolge = v.bolge, hizmet_kumesi = v.hizmet_kumesi FROM il_varsayilan v WHERE x.bolge IS NULL AND lower(x.il) = lower(v.il)`)).rowCount ?? 0;
  }
  return n;
}

/**
 * YG-1259, TZ-4 (CEO 26.11.2026): test kaydı şüphesi — adında test/deneme/örnek/xxx geçen, telefonu veya vergi numarası 0000… ya da 123456… örüntülü,
 * e-postası test/example alan adlı kayıt. İşaretlenen kayıt Paydaş Yönetimi Uzmanı kararına kadar listede "Şüpheli Test Kaydı" görünür; silinmez.
 */
export function testKaydiSuphesi(g: { ad?: string | null; telefon?: string | null; vergiNo?: string | null; eposta?: string | null }): boolean {
  const ad = (g.ad ?? '').toLocaleLowerCase('tr');
  if (/(^|[^a-zçğıöşü])(test|deneme|örnek|ornek|xxx+)([^a-zçğıöşü]|$)/.test(ad)) return true;
  for (const n of [g.telefon, g.vergiNo]) { const d = (n ?? '').replace(/\D/g, '').replace(/^(90|0)/, ''); const ayni = (s: string) => s.length >= 6 && /^(\d)\1+$/.test(s); if (ayni(d) || ayni(d.slice(3)) || d.includes('1234567')) return true; }
  if (/@(test|example|deneme|ornek)\./i.test(g.eposta ?? '')) return true;
  return false;
}

/**
 * YG-1288: ilk yüklemenin kaynak sütun → hedef alan eşlemesi (alan sözlüğündeki teknik adlarla). Yükleyicinin okuduğu her kaynak sütun bu tabloda olmalıdır;
 * hedefi null olan sütun yalnız denetimde kullanılır (kayda yazılmaz).
 */
export const ALAN_ESLEMESI: { kaynak: 'Firmalar' | 'Bağlama Noktaları'; sutun: string; hedef: string | null; not?: string }[] = [
  { kaynak: 'Firmalar', sutun: 'Sıra', hedef: 'kurulus.ana_veri_no' },
  { kaynak: 'Firmalar', sutun: 'Firma Adı', hedef: 'kurulus.ticari_unvan' },
  { kaynak: 'Firmalar', sutun: 'Kayıt Rolü', hedef: null, not: 'Yalnız "İB Firması adayı" alınır; paydaşlar alınmaz' },
  { kaynak: 'Firmalar', sutun: 'Mükerrer Grubu', hedef: 'kurulus.mukerrer_grubu' },
  { kaynak: 'Firmalar', sutun: 'Telefon', hedef: 'kurulus.kurumsal_telefon', not: 'Biçim uymazsa telefon_kontrol işaretlenir' },
  { kaynak: 'Firmalar', sutun: 'Konum İl', hedef: 'kurulus.il' },
  { kaynak: 'Firmalar', sutun: 'Konum İlçe', hedef: 'kurulus.ilce' },
  { kaynak: 'Firmalar', sutun: 'Adres', hedef: 'kurulus.adres' },
  { kaynak: 'Firmalar', sutun: 'Web', hedef: 'kurulus.web' },
  { kaynak: 'Firmalar', sutun: 'Bölge', hedef: 'kurulus.bolge' },
  { kaynak: 'Firmalar', sutun: 'Hizmet Kümesi', hedef: 'kurulus.hizmet_kumesi' },
  { kaynak: 'Firmalar', sutun: 'Eski Liste: Bağlama Eşleşmesi', hedef: 'kurulus.eski_liste_eslesme' },
  { kaynak: 'Firmalar', sutun: 'Eski Liste Notu', hedef: 'kurulus.eski_liste_notu' },
  { kaynak: 'Firmalar', sutun: 'Veri Notu', hedef: 'kurulus.veri_notu' },
  { kaynak: 'Firmalar', sutun: 'Vergi No', hedef: null, not: 'Test kaydı şüphesi denetimi (kaynakta çoğunlukla boş)' },
  { kaynak: 'Firmalar', sutun: 'E-Posta', hedef: null, not: 'Test kaydı şüphesi denetimi' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Nokta No', hedef: 'baglama_noktasi.nokta_no' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Tesis / Nitelik', hedef: 'baglama_noktasi.ad' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Belde / Yerleşim', hedef: 'baglama_noktasi.belde', not: 'Tesis adı yoksa ad olarak da kullanılır' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Tür', hedef: 'baglama_noktasi.tur' },
  { kaynak: 'Bağlama Noktaları', sutun: 'İl', hedef: 'baglama_noktasi.il' },
  { kaynak: 'Bağlama Noktaları', sutun: 'İlçe', hedef: 'baglama_noktasi.ilce' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Bölge', hedef: 'baglama_noktasi.bolge' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Hizmet Kümesi', hedef: 'baglama_noktasi.hizmet_kumesi' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Teyit Durumu', hedef: 'baglama_noktasi.teyit_durumu' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Enlem', hedef: 'baglama_noktasi.enlem' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Boylam', hedef: 'baglama_noktasi.boylam' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Olası Mükerrer Grubu', hedef: 'baglama_noktasi.mukerrer_grubu' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Mükerrer Kararı', hedef: 'baglama_noktasi.mukerrer_karari' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Telefon', hedef: null, not: 'Test kaydı şüphesi denetimi' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Uyarı', hedef: 'baglama_noktasi.uyari' },
  { kaynak: 'Bağlama Noktaları', sutun: 'Son Teyit Tarihi', hedef: 'baglama_noktasi.son_teyit_tarihi' },
];

/** ANV-1, YG-367: adaylar sicile Aday ve Pasif girer, paydaşlar alınmaz; yeniden çalıştırmak mevcut kaydı değiştirmez. */
export async function anaVeriYukle(c: PoolClient, g: { firmalar: Satir[]; noktalar: Satir[] }): Promise<{ firma: number; atlanan: number; paydas: number; nokta: number; mukerrerFirma: number; mukerrerNokta: number }> {
  let firma = 0; let atlanan = 0; let paydas = 0; let nokta = 0; let mukerrerFirma = 0; let mukerrerNokta = 0;
  for (const f of g.firmalar) {
    const no = sayi(f['Sıra']); const ad = dolu(f['Firma Adı']);
    if (no === null || !ad) continue;
    if (f['Kayıt Rolü']?.trim() !== 'İB Firması adayı') { paydas++; continue; }
    if ((await c.query(`SELECT 1 FROM kurulus WHERE ana_veri_no = $1`, [no])).rowCount) { atlanan++; continue; }
    const grup = dolu(f['Mükerrer Grubu']); if (grup) mukerrerFirma++;
    await kurulusOlustur(c, { sicil_no: `LGM-SC-${String(await sayac(c, 'sicil')).padStart(5, '0')}`, ticari_unvan: ad, kayit_rolu: 'Çözüm Ortağı', kayit_asamasi: 'Aday', ag_statusu: 'Pasif', kurumsal_telefon: dolu(f['Telefon']), il: ilBaslik(f['Konum İl']), ilce: ilBaslik(f['Konum İlçe']),
      ana_veri_no: no, adres: dolu(f['Adres']), web: /^https?:|^www\./i.test(f['Web'] ?? '') ? dolu(f['Web']) : null, mukerrer_grubu: grup, mukerrer_karari: grup ? 'Karar bekliyor' : null });
    { const tel = telefonBicimi(f['Telefon']); await kurulusGuncelle(c, { ana_veri_no: no }, { bolge: dolu(f['Bölge']), hizmet_kumesi: dolu(f['Hizmet Kümesi']), kurumsal_telefon: koru(tel), telefon_kontrol: Boolean(dolu(f['Telefon'])) && !tel, eski_liste_eslesme: dolu(f['Eski Liste: Bağlama Eşleşmesi']), eski_liste_notu: dolu(f['Eski Liste Notu']), veri_notu: dolu(f['Veri Notu']) }); }
    if (testKaydiSuphesi({ ad, telefon: f['Telefon'], vergiNo: f['Vergi No'], eposta: f['E-Posta'] })) await kurulusGuncelle(c, { ana_veri_no: no }, { test_suphesi: true }); // TZ-4
    firma++;
  }
  for (const n of g.noktalar) {
    const no = sayi(n['Nokta No']); const ad = dolu(n['Tesis / Nitelik']) ?? dolu(n['Belde / Yerleşim']);
    if (no === null || !ad) continue;
    const karar = dolu(n['Mükerrer Kararı']); const grup = dolu(n['Olası Mükerrer Grubu']);
    const r = await c.query(`INSERT INTO baglama_noktasi (nokta_no, tur, il, ilce, belde, ad, bolge, hizmet_kumesi, teyit_durumu, enlem, boylam, mukerrer_grubu, mukerrer_karari) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (nokta_no) DO NOTHING`,
      [no, dolu(n['Tür']) ?? 'Belirsiz', ilBaslik(n['İl']), ilBaslik(n['İlçe']), dolu(n['Belde / Yerleşim']), ad, dolu(n['Bölge']), dolu(n['Hizmet Kümesi']), dolu(n['Teyit Durumu']), sayi(n['Enlem']), sayi(n['Boylam']), grup, karar === 'Karar bekliyor' ? karar : null]);
    if (r.rowCount) { nokta++; if (karar === 'Karar bekliyor') mukerrerNokta++; }
    if (r.rowCount && testKaydiSuphesi({ ad, telefon: n['Telefon'] })) await c.query(`UPDATE baglama_noktasi SET test_suphesi = true WHERE nokta_no = $1`, [no]); // TZ-4
    await c.query(`UPDATE baglama_noktasi SET uyari = $2, son_teyit_tarihi = $3 WHERE nokta_no = $1 AND uyari IS NULL`, [no, dolu(n['Uyarı']), /^\d{4}-\d{2}-\d{2}$/.test(n['Son Teyit Tarihi'] ?? '') ? n['Son Teyit Tarihi'] : null]); // YG-1266
  }
  if ((mukerrerFirma || mukerrerNokta) && await birKez(c, 'ana_veri_mukerrer', 'ilk')) await kartAc(c, { tur: 'Ana Veri Mükerrer Kararı', kategori: 'gorev', baslik: 'Ana Veri · Mükerrer Kararları', ozet: `${mukerrerFirma} firma ve ${mukerrerNokta} bağlama noktası karar bekliyor.`, sahipRol: await rolId(c, 'Paydaş Yönetimi Uzmanı'), nesneTuru: 'Ana Veri', nesneKimligi: 'mukerrer' });
  await (await import('./firma_arayuz.js')).anaVeriTesisleriAc(c); // FRM-1: firmalar haritada tesisle görünür
  await (await import('./ana_konum.js')).konumlariDoldur(c); // GEO-1: koordinatsız noktalar il, ilçe, belde ve tesis adından konumlanır
  return { firma, atlanan, paydas, nokta, mukerrerFirma, mukerrerNokta };
}

export function anaVeriYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const sicilci = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, SICIL])).rowCount);

  s.get('/ana-veri/alan-eslemesi', oturumlu, async (i, y) => (await sicilci(i.oturum!.kullanici)) ? ALAN_ESLEMESI : yok(y)); // YG-1288

  s.get('/ana-veri/mukerrer', oturumlu, async (i, y) => {
    if (!(await sicilci(i.oturum!.kullanici))) return yok(y);
    return {
      firmalar: (await b.db.query(`SELECT kimlik, mukerrer_grubu grup, sicil_no no, ticari_unvan ad, il FROM kurulus WHERE mukerrer_karari = 'Karar bekliyor' ORDER BY mukerrer_grubu, ticari_unvan`)).rows,
      noktalar: (await b.db.query(`SELECT kimlik, mukerrer_grubu grup, nokta_no::text no, ad, il FROM baglama_noktasi WHERE mukerrer_karari = 'Karar bekliyor' ORDER BY mukerrer_grubu, ad`)).rows,
    };
  });

  s.post('/ana-veri/mukerrer', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; kimlik?: string; karar?: string; ana?: string };
    if (!(await sicilci(o.kullanici))) return yok(y);
    if (!['firma', 'nokta'].includes(g.tur ?? '') || !g.kimlik || !UUID.test(g.kimlik) || !['Ayrı Kayıt', 'Birleştirildi'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kayıt ve karar zorunludur.' });
    const [tablo, ref] = g.tur === 'firma' ? ['kurulus', 'ana_kayit_ref'] : ['baglama_noktasi', 'ana_nokta_ref'];
    const k = (await b.db.query(`SELECT mukerrer_grubu g FROM ${tablo} WHERE kimlik = $1 AND mukerrer_karari = 'Karar bekliyor'`, [g.kimlik])).rows[0];
    if (!k) return yok(y);
    if (g.karar === 'Birleştirildi' && (!g.ana || !UUID.test(g.ana) || g.ana === g.kimlik || !(await b.db.query(`SELECT 1 FROM ${tablo} WHERE kimlik = $1 AND mukerrer_grubu = $2`, [g.ana, k.g])).rowCount)) return y.code(400).send({ hata: 'Birleştirmede aynı gruptan ana kaydı seçiniz.' });
    await b.db.query(`UPDATE ${tablo} SET mukerrer_karari = $2, ${ref} = $3 WHERE kimlik = $1`, [g.kimlik, g.karar, g.karar === 'Birleştirildi' ? g.ana : null]);
    if (!(await b.db.query(`SELECT 1 FROM kurulus WHERE mukerrer_karari = 'Karar bekliyor' UNION ALL SELECT 1 FROM baglama_noktasi WHERE mukerrer_karari = 'Karar bekliyor' LIMIT 1`)).rowCount) await kartlariKapat(b.db, { tur: 'Ana Veri Mükerrer Kararı', durum: ['Bekliyor'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ana Veri Mükerrer Kararı', nesneTuru: g.tur!, nesneKimligi: g.kimlik, yeni: { karar: g.karar }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  s.get('/baglama-noktalari', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const q = i.query as { il?: string; ara?: string };
    return (await b.db.query(`SELECT n.kimlik, n.nokta_no, n.tur, n.il, n.ilce, n.ad, n.teyit_durumu, n.son_teyit_tarihi::text, n.enlem::float8, n.boylam::float8, n.uyari, n.mukerrer_grubu, n.mukerrer_karari, t.tesis_kodu FROM baglama_noktasi n LEFT JOIN firma_tesisi t ON t.kimlik = n.tesis_ref WHERE n.mukerrer_karari IS DISTINCT FROM 'Birleştirildi' AND ($1 = '' OR n.il = $1) AND ($2 = '' OR tr_norm(n.ad) LIKE '%' || tr_norm($2) || '%') ORDER BY n.il, n.ad LIMIT 200`, [q.il ?? '', q.ara ?? ''])).rows;
  });

  // ANV-1: yalnız sözleşmeli tesis kaydına bağlanır; bağlama noktası tek başına iş alan kayıt değildir.
  s.post('/baglama-noktasi/:id/tesis', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tesis?: string };
    if (!UUID.test(id) || !(await sicilci(o.kullanici))) return yok(y);
    if (!g.tesis || !UUID.test(g.tesis) || !(await b.db.query(`SELECT 1 FROM firma_tesisi t JOIN kurulus k ON k.kimlik = t.kurulus_ref WHERE t.kimlik = $1 AND 'Tesis' = ANY(k.kayit_rolleri)`, [g.tesis])).rowCount) return y.code(400).send({ hata: 'Tesis kaydını seçiniz.' });
    const r = await b.db.query(`UPDATE baglama_noktasi SET tesis_ref = $2 WHERE kimlik = $1 AND tesis_ref IS NULL`, [id, g.tesis]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu nokta bir tesise bağlıdır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bağlama Noktası Tesise Bağlandı', nesneTuru: 'Bağlama Noktası', nesneKimligi: id, yeni: { tesis: g.tesis }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
