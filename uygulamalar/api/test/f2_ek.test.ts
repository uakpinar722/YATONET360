import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

/**
 * F2 ek partisi (CEO 26.12.2026, AÇ-1…6).
 * AÇ-1: ruhsat ve kimlik (Genel grup) Onay aşamasını engellemez; Klas Sertifikası, Vekâletname ve Sigorta Hasar Dosya No engeller. Görev açık dosyalarda geriye dönük açılır.
 * AÇ-2: firma onarım iş emrinde kendi birim fiyatını ve tutarı görür; LGM satış fiyatı, katsayı ve pay firma yanıtına girmez.
 * AÇ-3: birden çok Muhasebe ve Finans Uzmanında en az açık dosyası olan, bugün yok olmayan uzman kendiliğinden atanır; uygun uzman yoksa kart Direktörde kalır.
 * AÇ-4: firma keşif kabulünde "Keşifte söküm veya numune alma gerekir" derse plan izinli işlemlerine Söküm ve Numune alma girer, Teknik Müdüre bilgi gider.
 * AÇ-5: yat sahibine teklif gönderiminde de dosya kendiliğinden Onay aşamasına geçer.
 * AÇ-6: "Sigortaya Gönderim Teyidi" kart türü "Dış Gönderim Teyidi" adını alır; başlıkta alıcılar yazar.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', ts2: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local'; const EKSPER_EP = 'eksper.f2ek@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01';
let o: Ortam; let firma: string; let firmaC: string; let firmaGizli: string;
const S: { dosya?: string; kn?: string; teklif?: string; taslak?: string; ticari?: string } = {};

async function firmaGir() {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: PAROLA } }));
  firmaGizli = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli;
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(firmaGizli, suankiAdim()) }));
}
const firmaKodu = async () => { await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, [FIRMA_EP]); return totpKodu(firmaGizli, suankiAdim()); };
async function eksperGir() {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: EKSPER_EP, parola: PAROLA } }));
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
const asama = async (id = S.dosya) => (await o.sup.query(`SELECT asama FROM dosya WHERE kimlik = $1`, [id])).rows[0].asama as string;
const ticariAnahtar = (k: string) => (k === o.K.ts ? 'ts' : 'ts2');
/** Kapıyı işlem içinde dener ve geri alır: Onay aşamasına geçiş engeli (yoksa null). */
async function onayEngeli(dosya: string): Promise<string | null> {
  const { onayAsamasinaGec } = await import('../src/teklif.js');
  const c = await o.db.connect();
  try { await c.query('BEGIN'); return await onayAsamasinaGec(c, dosya, null); } finally { await c.query('ROLLBACK'); c.release(); }
}

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f2_ek', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'SG')`, [o.K.sc]);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Ek Parti Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: fk })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('AÇ-3: Muhasebe ve Finans Uzmanı kendiliğinden ataması', () => {
  const ata = async (dosya: string) => {
    const { ticariAtamaAc, ticariSorumluKendiliginden } = await import('../src/ticari_atama.js');
    const c = await o.db.connect();
    try { await c.query('BEGIN'); await ticariAtamaAc(c, dosya); const r = await ticariSorumluKendiliginden(c, dosya); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  };
  it('görevde iki uzman: en az açık dosyası olan atanır, iz kaydına gerekçe düşer; eşitlikte ad sırası', async () => {
    const uzmanlar = (await o.sup.query(`SELECT DISTINCT a.kullanici_ref k FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'Muhasebe ve Finans Uzmanı' AND a.atama_durumu = 'Aktif'`)).rows.map((r) => r.k).sort();
    expect(uzmanlar).toEqual([o.K.ts, o.K.ts2].sort());
    // Eşitlik (ikisi de 0 açık dosya): ad soyad sırasında önce gelen atanır.
    const d1 = await o.dosyaAc(); await o.ekipKur(d1.kimlik);
    const once = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE kimlik = ANY($1) ORDER BY ad_soyad, kimlik LIMIT 1`, [uzmanlar])).rows[0].kimlik;
    const acikOnce = Number((await o.sup.query(`SELECT count(*) n FROM dosya WHERE ticari_sorumlu_ref = ANY($1) AND statu NOT IN ('Kapalı', 'Teknik Kapalı', 'İptal')`, [uzmanlar])).rows[0].n);
    expect(acikOnce).toBe(0);
    expect(await ata(d1.kimlik)).toBe(once);
    // Şimdi "once" 1 açık dosyalı; diğeri 0: sıradaki dosya diğerine gider.
    const diger = uzmanlar.find((x) => x !== once)!;
    const d2 = await o.dosyaAc(); await o.ekipKur(d2.kimlik);
    expect(await ata(d2.kimlik)).toBe(diger);
    expect((await o.kart('Muhasebe ve Finans Uzmanı Ataması', d2.kimlik)).durum).toBe('Tamamlandı');
    const iz = (await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'Muhasebe ve Finans Uzmanı Kendiliğinden Atandı' AND nesne_kimligi = $1`, [d2.kimlik])).rows;
    expect(iz.length).toBe(1); expect(iz[0].gerekce).toContain('Kendiliğinden (en az açık dosya)');
  });

  it('izinli (onaylı izin talebi bugünü kapsıyor) uzmana atama yapılmaz; ikisi de yoksa kart Ticari İşler Direktöründe açık kalır', async () => {
    // ts2 izinde: daha az dosyası olsa bile ts atanır.
    await o.sup.query(`INSERT INTO izin_talebi (personel_ref, izin_turu, baslangic, bitis, gun, durum) VALUES ($1,'Yıllık',current_date - 1,current_date + 2,4,'Onaylandı')`, [o.K.ts2]);
    await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = NULL WHERE ticari_sorumlu_ref = $1`, [o.K.ts2]);
    const d3 = await o.dosyaAc(); await o.ekipKur(d3.kimlik);
    expect(await ata(d3.kimlik)).toBe(o.K.ts);
    // ts de izinde: atama yapılmaz, kart Direktörde kalır.
    await o.sup.query(`INSERT INTO izin_talebi (personel_ref, izin_turu, baslangic, bitis, gun, durum) VALUES ($1,'Yıllık',current_date,current_date,1,'Onaylandı')`, [o.K.ts]);
    const d4 = await o.dosyaAc(); await o.ekipKur(d4.kimlik);
    expect(await ata(d4.kimlik)).toBeNull();
    const k = await o.kart('Muhasebe ve Finans Uzmanı Ataması', d4.kimlik);
    expect(k.durum).toBe('Bekliyor');
    expect(k.sahip_rol_ref).toBe((await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik);
    // Sonraki testler için izinler geri çekilir (kayıt silinmez, İptal edilir).
    await o.sup.query(`UPDATE izin_talebi SET durum = 'İptal' WHERE personel_ref = ANY($1)`, [[o.K.ts, o.K.ts2]]);
  });

  it('AÇ3-K2: açık dosya eşitliğinde ad sırasından önce rolün asıl sahibi atanır; İkiz Görev sonra gelir', async () => {
    const uzmanlar = [o.K.ts, o.K.ts2];
    const once = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE kimlik = ANY($1) ORDER BY ad_soyad, kimlik LIMIT 1`, [uzmanlar])).rows[0].kimlik as string;
    const sonra = uzmanlar.find((x) => x !== once)!;
    // Eşitlik kurulur (ikisi de 0 açık dosya); ad sırasında önce gelen İkiz Görev ile atanmış olur.
    await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = NULL WHERE ticari_sorumlu_ref = ANY($1)`, [uzmanlar]);
    const ikiz = `UPDATE rol_atamasi SET atama_turu = $2 WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Muhasebe ve Finans Uzmanı')`;
    await o.sup.query(ikiz, [once, 'İkiz Görev']);
    try {
      const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
      expect(await ata(d.kimlik)).toBe(sonra);
      const iz = (await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'Muhasebe ve Finans Uzmanı Kendiliğinden Atandı' AND nesne_kimligi = $1`, [d.kimlik])).rows;
      expect(iz[0].gerekce).toContain('önce asıl görev sahibi');
    } finally { await o.sup.query(ikiz, [once, 'Olağan']); }
  });
});

describe('AÇ-1: ruhsat ve kimlik Onay aşamasını engellemez; görev geriye dönük açılır', () => {
  it('Genel grup (Ruhsat, Kimlik; tüzel kişide İmza Sirküleri ve Vergi Levhası) engellemez; Klas Sertifikası, Vekâletname ve Sigorta Hasar Dosya No engeller', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-AC1', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' }); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE yat SET klas_durumu = 'Evet' WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_hasar_dosya_no = NULL WHERE dosya_ref = $1`, [d.kimlik]);
    await o.sup.query(`UPDATE talep SET sigorta_hasar_dosya_no_beyan = NULL WHERE dosya_ref = $1`, [d.kimlik]);
    await o.sup.query(`UPDATE talep SET talep_sahibi_turu = 'Kaptan' WHERE dosya_ref = $1`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya SET asama = 'Teklif' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, hazirlayan_ref, gonderim_zamani) VALUES ($1,$2,'Sigorta Şirketi',20,'Gönderildi',$3,now())`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ts]);
    const { belgeListesi } = await import('../src/portal.js');
    const l = await belgeListesi(o.db, d.kimlik);
    expect(l.filter((x) => x.durum === 'Eksik').map((x) => x.belge)).toEqual(expect.arrayContaining(['Ruhsat / Tonilato veya Tescil Belgesi', 'Klas Sertifikası', 'Vekâletname veya Yetkili Temsilci Beyanı', 'Sigorta Hasar Dosya No']));
    let e = await onayEngeli(d.kimlik);
    expect(e).toContain('Klas Sertifikası'); expect(e).toContain('Vekâletname'); expect(e).toContain('Sigorta Hasar Dosya No');
    expect(e).not.toContain('Ruhsat'); expect(e).not.toContain('Kimlik');
    await o.belge(d.kimlik, 'ds', 'Klas Sertifikası');
    e = await onayEngeli(d.kimlik); expect(e).not.toContain('Klas'); expect(e).toContain('Vekâletname');
    await o.belge(d.kimlik, 'ds', 'Vekaletname');
    e = await onayEngeli(d.kimlik); expect(e).toContain('Sigorta Hasar Dosya No'); expect(e).not.toContain('Vekâletname');
    await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_hasar_dosya_no = 'H-AC1' WHERE dosya_ref = $1`, [d.kimlik]);
    expect(await onayEngeli(d.kimlik)).toBeNull(); // ruhsat ve kimlik hâlâ eksik, engel değil
    // Tüzel kişi yat sahibinde İmza Sirküleri ve Vergi Levhası Genel gruptadır; eksik olmaları da engellemez.
    await o.sup.query(`UPDATE taraf SET kisi_turu = 'Tüzel kişi' WHERE kimlik = (SELECT y.yat_sahibi_ref FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1)`, [d.kimlik]);
    const t = await belgeListesi(o.db, d.kimlik);
    expect(t.filter((x) => x.grup === 'Genel' && x.durum === 'Eksik').map((x) => x.belge)).toEqual(expect.arrayContaining(['İmza Sirküleri', 'Vergi Levhası']));
    expect(await onayEngeli(d.kimlik)).toBeNull();
  });

  it('RK2-A: eşitleme kart açmaz; bekleyen eski ruhsat ve kimlik kartlarını Yerine Geçti ile kapatır (silmez, iz kaydı RK2-A); tekrar çalıştırılabilir', async () => {
    const { ruhsatKimlikGorevleriniEsitle } = await import('../src/portal.js');
    const { kartAc } = await import('../src/is_motoru.js');
    const d = await o.dosyaAc(); const k = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = ANY($1)`, [[d.kimlik, k.kimlik], o.K.ds]);
    const say = async (id: string) => (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Ruhsat ve Kimlik Belgelerini Yükle' AND nesne_kimligi = $1`, [id])).rows[0].n as number;
    // Eski düzenden (F2b, AÇ-1) kalmış bekleyen kart benzetimi; k dosyasında kart yok.
    await kartAc(o.db, { tur: 'Ruhsat ve Kimlik Belgelerini Yükle', kategori: 'gorev', baslik: 'Eski · Ruhsat ve Kimlik Belgelerini Yükle', sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    expect(await ruhsatKimlikGorevleriniEsitle(o.db)).toBeGreaterThanOrEqual(1);
    const kart = await o.kart('Ruhsat ve Kimlik Belgelerini Yükle', d.kimlik);
    expect(kart.durum).toBe('Yerine Geçti'); expect(kart.kapanma_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'İş Kartı Yerine Geçti' AND nesne_kimligi = $1`, [kart.kimlik])).rows[0].gerekce).toContain('RK2-A');
    expect(await say(k.kimlik)).toBe(0); // eksik belgeli dosyada yeni kart açılmaz
    expect(await ruhsatKimlikGorevleriniEsitle(o.db)).toBe(0); // tekrar çalıştırılabilir
    expect(await say(d.kimlik)).toBe(1); // kayıt silinmez
  });
});

describe('AÇ-4, AÇ-6, AÇ-2: keşiften onarım iş emrine', () => {
  it('keşif iş emri: iki uzmandan en az açık dosyalı atanır; firma kabulde söküm/numune beyan eder, plan izinli işlemlerine girer, Teknik Müdüre bilgi gider', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-F2EK', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
    S.dosya = d.kimlik; await o.ekipKur(d.kimlik);
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/eksper`, ds, { ad: 'Ek Eksper', eposta: EKSPER_EP, unvan: 'Ek Ekspertiz' })).statusCode).toBe(200);
    const h = (await o.sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = (SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $2), izin_adimi_zamani = now() WHERE e_posta = $1 RETURNING kimlik`, [EKSPER_EP, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [h, aydinlatmaKodu('Sigorta Şirketi / Eksper')]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [h]);
    let st = (await o.sup.query(`SELECT sigorta_taraf_ref FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.sigorta_taraf_ref as string | null;
    if (!st) { st = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kurulus_unvani, kisi_adi_soyadi, olusturan_ref) VALUES ($1,'Sigorta Şirketi','SG','Hasar Birimi',$2) RETURNING kimlik`, [S.dosya, o.K.ds])).rows[0].kimlik; await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_taraf_ref = $2 WHERE dosya_ref = $1`, [S.dosya, st]); }
    await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'hasar.f2ek@sg-sigorta.com.tr' WHERE kimlik = $1`, [st]);
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, await o.gir('oy'), { tur: 'KN', firma, yer: 'Bodrum Marina', kapsam: 'Pervane hasarının keşfi', bedel: 0 });
    expect(r.statusCode, r.body).toBe(200); S.kn = r.json().kimlik;
    S.ticari = (await o.sup.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].ticari_sorumlu_ref;
    expect([o.K.ts, o.K.ts2]).toContain(S.ticari);
    expect((await o.kart('Muhasebe ve Finans Uzmanı Ataması', S.dosya!)).durum).toBe('Tamamlandı');
    // Firma kabul ekranı: söküm/numune kutusu isteğe bağlı; işaretlenince beyan iş emrine yazılır.
    const zaman = new Date(Date.now() + 2 * 86_400_000); zaman.setUTCMinutes(0, 0, 0);
    const y = await o.ist('POST', `/api/firma-portal/is-emri/${S.kn}/yanit`, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: zaman.toISOString(), sokumNumune: true, sokumAciklama: 'Pervane şaftı sökülecek, yağ numunesi alınacak' });
    expect(y.statusCode, y.body).toBe(200);
    expect((await o.sup.query(`SELECT kesif_sokum_numune, kesif_sokum_aciklamasi FROM is_emri WHERE kimlik = $1`, [S.kn])).rows[0]).toEqual({ kesif_sokum_numune: true, kesif_sokum_aciklamasi: 'Pervane şaftı sökülecek, yağ numunesi alınacak' });
    const k = (await o.sup.query(`SELECT izinli_islemler FROM kesif WHERE dosya_ref = $1`, [S.dosya])).rows;
    expect(k.length).toBe(1); expect([...k[0].izinli_islemler].sort()).toEqual(['Numune alma', 'Söküm']);
    const tm = (await o.sup.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL`, [S.dosya])).rows.map((x) => x.kullanici_ref);
    const bl = (await o.sup.query(`SELECT kullanici_ref, ozet FROM bildirim WHERE baslik LIKE '%Keşifte Söküm veya Numune Alma Gerekir'`)).rows;
    expect(bl.length).toBeGreaterThanOrEqual(1);
    if (tm.length) expect(bl.map((x) => x.kullanici_ref)).toEqual(expect.arrayContaining(tm));
    expect(bl[0].ozet).toContain('Pervane şaftı');
    // YG-056: izin plana girdiği için keşifte söküm kaydı engellenmez.
    const { kesifIzinEngeli } = await import('../src/saha.js');
    expect(await kesifIzinEngeli(o.db, S.dosya!, 'Söküm')).toBeNull();
    expect(await kesifIzinEngeli(o.db, S.dosya!, 'Çalıştırma')).toContain('izni yoktur');
  });

  it('işaretlenmezse bugünkü gibi: izinli işlem eklenmez, Teknik Müdüre bildirim gitmez', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('oy'), { tur: 'KN', firma, yer: 'Marmaris', kapsam: 'Keşif', bedel: 0 }); expect(r.statusCode, r.body).toBe(200);
    const zaman = new Date(Date.now() + 3 * 86_400_000); zaman.setUTCMinutes(0, 0, 0);
    const y = await o.ist('POST', `/api/firma-portal/is-emri/${r.json().kimlik}/yanit`, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: zaman.toISOString() });
    expect(y.statusCode, y.body).toBe(200);
    expect((await o.sup.query(`SELECT kesif_sokum_numune FROM is_emri WHERE kimlik = $1`, [r.json().kimlik])).rows[0].kesif_sokum_numune).toBe(false);
    expect((await o.sup.query(`SELECT izinli_islemler FROM kesif WHERE dosya_ref = $1`, [d.kimlik])).rows[0].izinli_islemler).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`kesif-sokum:${r.json().kimlik}`])).rows[0].n).toBe(0);
  });

  it('AÇ-6: randevu ve teklif gönderimi "Dış Gönderim Teyidi" kartıyla iki teyitten geçer; başlıkta alıcılar yazar; eski adla kart açılmaz', async () => {
    const rg = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE dosya_ref = $1 AND tur = 'Randevu Bildirimi'`, [S.dosya])).rows;
    expect(rg.length).toBe(1);
    const kt = await o.kart('Dış Gönderim Teyidi', rg[0].kimlik);
    expect(kt).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds });
    expect(kt.baslik).toContain('Alıcı: Sigorta ve Eksper'); expect(kt.baslik).toMatch(/· Dış Gönderim Teyidi$/);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Sigortaya Gönderim Teyidi'`)).rows[0].n).toBe(0);
    const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/sigorta-gonderim/${rg[0].kimlik}/teyit`, ds, { adim: 1 })).json().durum).toBe('Birinci Teyit');
    expect((await o.ist('POST', `/api/sigorta-gonderim/${rg[0].kimlik}/teyit`, ds, { adim: 2 })).json().durum).toBe('Gönderildi');
    expect((await o.kart('Dış Gönderim Teyidi', rg[0].kimlik)).durum).toBe('Tamamlandı');
    // Paket, ortak onay ve teklif.
    const p = await o.ist('POST', `/api/firma-portal/is-emri/${S.kn}/kesif-paketi`, firmaC, { tarih: '2026-12-20', bulgular: 'Pervane kanadında eğilme', sure: 4, degerlendirme: 'Yerinde onarılabilir', kalemler: [{ kartela: KARTELA, miktar: 10, fiyat: 55 }, { aciklama: 'Pervane sökme ve takma', birim: 'set', miktar: 1, fiyat: 400 }] });
    expect(p.statusCode, p.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s.kimlik, olcut: 'Kanat düz, balans uygun' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'B' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
    const on = await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(on.statusCode, on.body).toBe(200);
    S.teklif = on.json().teklif.kimlik;
    const ts = ticariAnahtar(S.ticari!);
    if ((await o.sup.query(`SELECT statu FROM fiyat_teklifi WHERE kimlik = $1`, [S.teklif])).rows[0].statu === 'Taslak') {
      expect((await o.ist('POST', `/api/teklif/${S.teklif}/odeme-bilgisi`, await o.gir(ts), { odemeVadesi: '30 gün', faturaBilgisi: 'SG vergi bilgileri' })).statusCode).toBe(200);
      const g = await o.ist('POST', `/api/teklif/${S.teklif}/onaya-gonder`, await o.gir(ts), {}); expect(g.statusCode, g.body).toBe(200);
    }
    await o.zincirYurut((await o.kart('Fiyat Teklifi', S.teklif!)).kimlik);
    await o.belge(S.dosya!, 'ds', 'Vekaletname');
    const g = await o.ist('POST', `/api/teklif/${S.teklif}/gonder`, ds); expect(g.json().durum, g.body).toBe('Teyit Bekliyor');
    const tk = await o.kart('Dış Gönderim Teyidi', g.json().gonderim);
    expect(tk.baslik).toContain('Alıcı: Sigorta ve Eksper'); expect(tk.baslik).toMatch(/· Dış Gönderim Teyidi$/);
    expect((await o.sup.query(`SELECT konu FROM sigorta_gonderim WHERE kimlik = $1`, [g.json().gonderim])).rows[0].konu).not.toContain('Alıcı'); // e-posta konusu değişmez
    expect((await o.ist('POST', `/api/sigorta-gonderim/${g.json().gonderim}/teyit`, ds, { adim: 1 })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/sigorta-gonderim/${g.json().gonderim}/teyit`, ds, { adim: 2 })).json().durum).toBe('Gönderildi');
    expect(await asama()).toBe('Onay');
  });

  it('AÇ-2: firma onarım iş emrinde kendi birim fiyatını ve tutarı görür; LGM satış fiyatı, katsayı ve pay yanıtta yoktur', async () => {
    const e = await eksperGir();
    const tk = (await o.ist('GET', `/api/sigorta/teklif/${S.teklif}`, e)).json();
    const r = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, e, { siralar: tk.kalemler.map((k: { sira_no: number }) => k.sira_no), surum: tk.surum_no });
    expect(r.statusCode, r.body).toBe(200);
    expect(await asama()).toBe('Uygulama');
    S.taslak = (await o.sup.query(`SELECT kimlik FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [S.dosya])).rows[0].kimlik;
    const bas = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10); const bit = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    void bas; void bit; // F4 (CEO 26.12.2026): iş emri tekliften dolu oluşup doğrudan onay kartına gider; Operasyon Müdürünün ayrı kontrol ve gönderim adımı yoktur
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [S.taslak])).rows[0].statu).toBe('İç Onayda');
    await o.zincirYurut((await o.kart('İş Emri', S.taslak!)).kimlik);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [S.taslak])).rows[0].statu).toBe('Kabul Bekliyor');
    const a = await o.ist('GET', `/api/firma-portal/is-emri/${S.taslak}`, firmaC); expect(a.statusCode, a.body).toBe(200);
    const j = a.json();
    const fiyat = Object.fromEntries(j.kalemler.map((k: { aciklama: string; birim_fiyat: number; tutar: number }) => [k.birim_fiyat, k.tutar]));
    expect(fiyat).toEqual({ 55: 550, 400: 400 });
    expect(j.bedel === null ? null : Number(j.bedel)).toBe(950);
    // LGM satış fiyatı, katsayı ve pay firma yanıtına hiç girmez (anahtar ve değer olarak).
    const metin = JSON.stringify(j);
    for (const yasak of ['satis', 'katsayi', 'marj', 'kar_payi', 'lgm_pay', 'genel_toplam', 'birim_maliyet']) expect(metin.toLowerCase()).not.toContain(yasak);
    const satis = (await o.sup.query(`SELECT birim_satis_fiyati_eur::float s, tutar_eur::float t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [S.teklif])).rows;
    for (const s of j.kalemler) for (const x of satis) { if (x.s !== 55 && x.s !== 400) expect(s.birim_fiyat).not.toBe(x.s); if (x.t !== 550 && x.t !== 400) expect(s.tutar).not.toBe(x.t); }
    // Başka firma bu iş emrini göremez (fiyat sızmaz).
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${S.taslak}`, await o.gir('ds'))).statusCode).toBe(404);
  });
});

describe('AÇ-5: yat sahibine teklif gönderiminde dosya Onay aşamasına geçer', () => {
  it('onaylı yat sahibi teklifi gönderilince dosya kendiliğinden Onay aşamasına geçer', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya SET asama = 'Teklif' WHERE kimlik = $1`, [d.kimlik]);
    if (!(await o.sup.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [d.kimlik])).rowCount)
      await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [d.kimlik, o.K.ds]);
    const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Onaylı',150,180,150,$3) RETURNING kimlik`, [`${d.dosyaNo}-TK05`, d.kimlik, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur) VALUES ($1,1,'Boya','Onarım','İşçilik',1,'saat',115.38,150,150)`, [t]);
    await o.belge(d.kimlik, 'ds', 'Vekaletname'); // ihbarı kaptan yaptığından Yata Özel belge Onay kapısında aranır (AÇ-1)
    expect(await asama(d.kimlik)).toBe('Teklif');
    const g = await o.ist('POST', `/api/teklif/${t}/gonder`, await o.gir('ts')); expect(g.statusCode, g.body).toBe(200);
    expect(g.json().durum).toBe('Gönderildi');
    expect(await asama(d.kimlik), (await o.kart('Aşama Kapısı Eksiği', d.kimlik))?.ozet).toBe('Onay');
    expect((await o.sup.query(`SELECT count(*)::int n FROM sigorta_gonderim WHERE nesne_kimligi = $1`, [t])).rows[0].n).toBe(0); // yat sahibine gönderim ikili teyide girmez
  });
});
