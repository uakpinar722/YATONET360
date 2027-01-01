import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', hd: 'Hukuk, Risk ve Uyum Direktörü', mpd: 'Müşteri ve Paydaş Gelişim Uzmanı', mpm: 'Strateji ve Paydaş İlişkileri Direktörü', tod: 'Teknik ve Operasyon Direktörü', gmy: 'Genel Müdür Yardımcısı' }; // R01: mpd = takip (Uzman), mpm = şikâyet sonucu (eski MPİ Müdürü → Direktör)
let o: Ortam;
const hazir = async (e: Record<string, unknown> = {}, ac: Record<string, unknown> = {}) => { const d = await o.dosyaAc(e, ac); await o.ekipKur(d.kimlik); return d; };
// YG-055: plan Teknik Müdür onayıyla tamamlanabilir olur.
let firmaK = '';
/** DMO-1: yurt içi dosyada LGM keşif planı, iptal edilmemiş keşif iş emri (KN) varken açılır; testte firmaya gitmiş KN iş emri doğrudan kurulur. */
const knKur = async (id: string) => { if ((await o.sup.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [id])).rowCount) return; const no = (await o.sup.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.dosya_no; if (!no) return; await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,$3,'Marmaris','Keşif','Kabul Bekliyor',$4)`, [`${no}-KN01`, id, firmaK, o.K.oy]); };
const kesifAc = async (id: string, e: object = {}, onayla = true, kn = true) => { if (kn) await knKur(id); const r = await o.ist('POST', `/api/dosya/${id}/kesif`, await o.gir('tu'), { amac: 'Hasar tespiti', baslangic: '2026-11-20T09:00:00Z', bitis: '2026-11-20T12:00:00Z', ...e }); if (onayla && r.statusCode === 200) await o.ist('POST', `/api/kesif/${r.json().kimlik}/plan-onay`, await o.gir('ty'), {}); return r; };
const bulgu = async (id: string, e: object = {}) => o.ist('POST', `/api/dosya/${id}/bulgu`, await o.gir('tu'), { konum: 'Baştan 8 m, sancak', aciklama: 'Çatlak', etiket: 'Hasar', bilgiTuru: 'İlk Gözlem', onem: 'Orta', yonlendirme: 'Onarım', sorumlu: o.K.tu, hedefTarih: '2026-12-01', ...e });
const genelFoto = async (id: string) => {
  for (const k of ['Genel – Baş', 'Genel – Kıç', 'Genel – Sancak', 'Genel – İskele', 'Genel – Güverte', 'Kimlik – Yat Adı']) {
    const r = await o.ist('POST', `/api/dosya/${id}/gorsel`, await o.gir('tu'), { asama: 'Keşif', kalem: k, cekilemedi: 'Erişim yok' });
    expect(r.statusCode, r.body).toBe(200);
  }
};
const TAMAM = { tarih: '2026-11-20T10:00:00Z', incelenen: 'Gövde', cikis: 'Hazır', supheli: 'Hayır', kanitSayimi: true };

beforeAll(async () => { o = await ortamKur('yatonet360_test13', KADRO); firmaK = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-DMO1', 'Keşif Firması DMO1 A.Ş.', 'Çözüm Ortağı', $1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik; }, 120_000);
afterAll(async () => { await o.kapat(); });
beforeEach(async () => { await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); });

describe('metin kataloğu', () => {
  it('onaylı BLD metinleri BLD-83e kadar yüklüdür', async () => {
    const r = (await o.sup.query(`SELECT count(*)::int n FROM sablon_metni WHERE tur = 'Bildirim' AND dil = 'tr' AND kod LIKE 'BLD-%'`)).rows[0].n;
    expect(r).toBeGreaterThanOrEqual(84);
    expect((await o.sup.query(`SELECT metin FROM sablon_metni WHERE kod = 'BLD-45' AND dil = 'tr'`)).rows[0].metin).toContain('vefatı nedeniyle');
  });
});

describe('keşif (YG-049, YG-056, YG-111)', () => {
  it('Teknik Uzman atanmadan ve ekip dışından keşif açılmaz; sigortasız dosyada ONY-01, sigortalıda yok', async () => {
    const d = await o.dosyaAc();
    expect((await kesifAc(d.kimlik)).statusCode).toBe(404);
    await o.ekipKur(d.kimlik);
    expect((await kesifAc(d.kimlik, { amac: '' })).statusCode).toBe(400);
    expect((await kesifAc(d.kimlik)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-01'`, [d.kimlik])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Randevu İletişimi'`, [d.kimlik])).rows[0].tamamlanma).not.toBeNull();
    expect((await o.sup.query(`SELECT 1 FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Keşif'`, [d.kimlik])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT baslangic_olayi, sure_birimi FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Keşif'`, [d.kimlik])).rows[0]).toMatchObject({ baslangic_olayi: expect.stringContaining('KSF-1'), sure_birimi: 'Saat' }); // YG-045
    const s = await hazir({ sigortaci: 'SG', hasarNo: 'H-1' }, { musteriTuru: 'Sigorta Şirketi' });
    expect((await kesifAc(s.kimlik)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-01'`, [s.kimlik])).rowCount).toBe(0);
  });
  it('DMO-1: yurt içinde keşif iş emri yokken LGM keşif planı açılmaz (409 ve İş Emrine Git yönlendirmesi); iptal edilmiş iş emri sayılmaz; yurt dışında açılır', async () => {
    const d = await hazir();
    const r = await kesifAc(d.kimlik, {}, false, false);
    expect(r.statusCode).toBe(409); expect(r.json()).toMatchObject({ hata: expect.stringContaining('Keşfi çözüm ortağı yapar'), islem: 'İş Emrine Git', hedef: 'e-t' });
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, await o.gir('tu'))).json().kesifIsEmriGerekir).toBe(true);
    expect((await o.sup.query(`SELECT count(*)::int n FROM kesif WHERE dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(0);
    await knKur(d.kimlik); await o.sup.query(`UPDATE is_emri SET statu = 'İptal' WHERE dosya_ref = $1`, [d.kimlik]);
    expect((await kesifAc(d.kimlik, {}, false, false)).statusCode).toBe(409);
    await o.sup.query(`UPDATE is_emri SET statu = 'Kabul Bekliyor' WHERE dosya_ref = $1`, [d.kimlik]);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, await o.gir('tu'))).json().kesifIsEmriGerekir).toBe(false);
    expect((await kesifAc(d.kimlik, {}, false, false)).statusCode).toBe(200);
    const y = await hazir(); await o.sup.query(`UPDATE dosya SET yurt_disi = true WHERE kimlik = $1`, [y.kimlik]);
    expect((await o.ist('GET', `/api/dosya/${y.kimlik}/saha`, await o.gir('tu'))).json().kesifIsEmriGerekir).toBe(false);
    expect((await kesifAc(y.kimlik, {}, false, false)).statusCode).toBe(200);
  });
  it('DMO-1 eşitleme: keşif iş emri yokken açılmış bekleyen plan ve plan onayı kartı Yerine Geçti ile kapanır; ikinci çalıştırmada 0; iş emirli plan dokunulmaz', async () => {
    const { dmo1KesifPlanlariniEsitle } = await import('../src/saha.js');
    await dmo1KesifPlanlariniEsitle(o.db);
    const d = await hazir(); const k = (await kesifAc(d.kimlik, {}, false)).json().kimlik;
    const yanlis = await hazir(); const y = (await kesifAc(yanlis.kimlik, {}, false)).json().kimlik;
    await o.sup.query(`UPDATE is_emri SET statu = 'İptal' WHERE dosya_ref = $1`, [yanlis.kimlik]); // planın dayandığı iş emri yok sayılır (eski veride iş emri hiç yoktu)
    expect(await dmo1KesifPlanlariniEsitle(o.db)).toEqual({ plan: 1, kart: 1 });
    expect((await o.sup.query(`SELECT durum FROM kesif WHERE kimlik = $1`, [y])).rows[0].durum).toBe('Yerine Geçti');
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1`, [y])).rows.map((x) => x.durum)).toEqual(['Yerine Geçti']);
    expect((await o.sup.query(`SELECT durum FROM kesif WHERE kimlik = $1`, [k])).rows[0].durum).toBe('Planlandı');
    expect(await dmo1KesifPlanlariniEsitle(o.db)).toEqual({ plan: 0, kart: 0 });
    expect((await o.ist('GET', `/api/dosya/${yanlis.kimlik}/saha`, await o.gir('tu'))).json().fotoEksik).toBeDefined();
  });
  it('keşif planı Teknik Müdür onayı olmadan tamamlanmaz; hazırlayan ve başkası onaylayamaz (YG-055)', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik, {}, false)).json().kimlik;
    expect(await o.kart('Keşif Planı Onayı', k)).toBeDefined();
    const r = await o.ist('POST', `/api/kesif/${k}/tamamla`, await o.gir('tu'), TAMAM); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Teknik Müdür');
    expect((await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('tu'), {})).statusCode).toBe(403);
    { // DNT-57: eşzamanlı iki onaydan yalnız biri yazılır.
      const ty = await o.gir('ty'); const r2 = await Promise.all([1, 2].map(() => o.ist('POST', `/api/kesif/${k}/plan-onay`, ty, {})));
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]); }
    expect((await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('ty'), {})).statusCode).toBe(409);
    expect((await o.kart('Keşif Planı Onayı', k)).durum).toBe('Tamamlandı');
  });
  it('ONY-1: plan onayı bekleyen kişinin adı sunucudan gelir; onay kendisine düşmeyene kimin onaylayacağı, önizleme hesabına onay verilemeyeceği bildirilir', async () => {
    const d = await hazir(); await kesifAc(d.kimlik, {}, false);
    const ad = async (k: string) => (await o.sup.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0].ad_soyad as string;
    const saha = async (k: string) => { const r = await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, await o.gir(k)); expect(r.statusCode, r.body).toBe(200); return r.json(); };
    const tu = await saha('tu'); expect(tu.onizlemede).toBe(false);
    expect(tu.kesifler[0]).toMatchObject({ onaylar: false, onayBekleyen: { ad: await ad(o.K.ty!), ben: false } });
    expect((await saha('ty')).kesifler[0]).toMatchObject({ onaylar: true, onayBekleyen: { ben: true } });
    // Dosyada Teknik Müdür yoksa kural rol sahipleridir (planOnayEngeli); önizleme hesabı rol sahibi sayılmaz, onay veremez.
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND rol = 'Teknik Müdür'`, [d.kimlik]);
    const tm = await saha('tm'); expect(tm.kesifler[0]).toMatchObject({ onaylar: true, onayBekleyen: { ben: true } }); expect(tm.kesifler[0].onayBekleyen.ad).toContain(await ad(o.K.tm!));
    const eski = (await o.sup.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.tm!])).rows[0].e_posta;
    await o.sup.query(`UPDATE kullanici_hesabi SET e_posta = 'rol-ony1-tm@deneme.yatonet.local' WHERE kimlik = $1`, [o.K.tm!]);
    try {
      const p = await saha('tm'); expect(p.onizlemede).toBe(true);
      expect(p.kesifler[0]).toMatchObject({ onaylar: false, onayBekleyen: { ben: false } }); expect(p.kesifler[0].onayBekleyen.ad).not.toContain(await ad(o.K.tm!));
      const r = await o.ist('POST', `/api/kesif/${p.kesifler[0].kimlik}/plan-onay`, await o.gir('tm'), {}); expect(r.statusCode).toBe(403); expect(r.json().hata).toContain('Önizlemede onay verilemez');
    } finally { await o.sup.query(`UPDATE kullanici_hesabi SET e_posta = $2 WHERE kimlik = $1`, [o.K.tm!, eski]); }
  });
  it('DNT-20f: dosyaya Teknik Müdür atanmamışsa keşif planı onay görevi Teknik Müdür rolüne (rol kimliğiyle) açılır', async () => {
    const d = await hazir(); await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND rol = 'Teknik Müdür'`, [d.kimlik]);
    const k = (await kesifAc(d.kimlik, {}, false)).json().kimlik;
    const c = await o.kart('Keşif Planı Onayı', k);
    expect(c.sahip_kullanici_ref).toBeNull();
    expect((await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [c.sahip_rol_ref])).rows[0]?.rol_adi).toBe('Teknik Müdür');
  });
  it('tamamlama: fotoğraf eksikse kapanmaz; erişilemeyen alan açık konu olur; keşif sayacı kapanır; teklife geçilir', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik)).json().kimlik; const c = await o.gir('tu');
    const t = (x: object) => o.ist('POST', `/api/kesif/${k}/tamamla`, c, { ...TAMAM, ...x });
    expect((await o.ist('POST', `/api/kesif/${k}/tamamla`, await o.gir('ty'), TAMAM)).statusCode).toBe(403);
    expect((await t({})).statusCode).toBe(409);
    await genelFoto(d.kimlik);
    expect((await t({ kanitSayimi: false })).statusCode).toBe(400);
    expect((await t({ erisilemeyen: 'Sintine' })).statusCode).toBe(400);
    // DNT-82: eşzamanlı iki tamamlama tek açık konu açar
    const r2 = await Promise.all([1, 2].map(() => t({ erisilemeyen: 'Sintine', hedefTarih: '2026-12-01' })));
    expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM acik_konu WHERE dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT baslik, konu_no FROM acik_konu WHERE dosya_ref = $1`, [d.kimlik])).rows[0]).toEqual({ baslik: 'Erişilemeyen Alan', konu_no: `${d.dosyaNo}-AK01` });
    expect((await o.sup.query(`SELECT tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Keşif'`, [d.kimlik])).rows[0].tamamlanma).not.toBeNull();
    const ds = await o.gir('ds');
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, ds, { tahrik: 'Dizel' });
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, ds, { asama: 'Teklif', gerekce: 'Keşif bitti' })).statusCode).toBe(200);
  });
  it('keşif bitmeden teklif aşamasına geçilmez', async () => {
    const d = await hazir(); const ds = await o.gir('ds');
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, ds, { tahrik: 'Dizel' });
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, ds, { asama: 'Teklif', gerekce: 'x' });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Teklif için önce keşfin tamamlanması gerekir'); // KŞF-1 (K34): ileti nazik ve yönlendirici
  });
  it('asbest/TBT şüphesi işi durdurur ve açık konu açar', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik)).json().kimlik; await genelFoto(d.kimlik);
    const r = await o.ist('POST', `/api/kesif/${k}/tamamla`, await o.gir('tu'), { ...TAMAM, supheli: 'Bilinmiyor' });
    expect(r.json().durum).toBe('Durduruldu');
    expect((await o.sup.query(`SELECT baslik FROM acik_konu WHERE dosya_ref = $1`, [d.kimlik])).rows[0].baslik).toContain('Asbest');
  });
  it('katalogdan gelen bilgi teyit edilmeden keşif kapanmaz', async () => {
    const m = (await o.sup.query(`SELECT kimlik FROM yat_marka_model WHERE boy_m IS NOT NULL AND govde_malzemesi IS NOT NULL LIMIT 1`)).rows[0].kimlik;
    await o.sup.query(`UPDATE yat_marka_model SET dogrulama = 'Doğrulandı' WHERE kimlik = $1`, [m]); // YMM-K2: katalogdan kopyalama yalnız doğrulanmış modelde
    const d = await hazir({ yat: { adi: 'Katalog Teyit', markaModelId: m, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } }); const k = (await kesifAc(d.kimlik)).json().kimlik; await genelFoto(d.kimlik); const c = await o.gir('tu');
    const r = await o.ist('POST', `/api/kesif/${k}/tamamla`, c, TAMAM);
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('teyit');
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { teyit: 'Teyit edildi' });
    expect((await o.ist('POST', `/api/kesif/${k}/tamamla`, c, TAMAM)).statusCode).toBe(200);
  });
});

describe('KSF-2: keşif planı onayında görev ayrılığı ve kartın kapanışı (R01 §9, CEO 24.12.2026)', () => {
  // Planı, dosyada hem Teknik Uzman hem Teknik Müdür olan kişi (ty) hazırlar; tm'nin Teknik Müdür rolü askıya alınınca ty rolün tek gerçek sahibidir.
  const tekTm = async () => {
    const d = await hazir();
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND rol = 'Teknik Uzman'`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1, $2, 'Teknik Uzman', $3)`, [d.kimlik, o.K.ty, o.K.tm]);
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Askıda' WHERE kullanici_ref = $1`, [o.K.tm]);
    await knKur(d.kimlik); // DMO-1
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kesif`, await o.gir('ty'), { amac: 'Hasar tespiti', baslangic: '2026-11-20T09:00:00Z', bitis: '2026-11-20T12:00:00Z' });
    expect(r.statusCode, r.body).toBe(200);
    return { d, k: r.json().kimlik as string };
  };
  // Test kurulumunda eklenen ikinci rol ataması geri alınır (test veri tabanı).
  const geriAl = async () => { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1`, [o.K.tm]); await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü')`, [o.K.ty]); };
  const rolAdi = async (id: string | null) => (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [id])).rows[0]?.rol_adi as string | undefined;

  it('hazırlayan dosyanın tek Teknik Müdürüyse onay Teknik ve Operasyon Direktörüne çıkar; kart, engel ve ONY-1 yazısı aynı makamı gösterir, Direktör onaylar', async () => {
    try {
      const { d, k } = await tekTm();
      const c = await o.kart('Keşif Planı Onayı', k);
      expect(c.durum).toBe('Bekliyor'); expect(c.sahip_kullanici_ref).toBeNull(); expect(await rolAdi(c.sahip_rol_ref)).toBe('Teknik ve Operasyon Direktörü');
      expect(c.ozet).toContain('Görev ayrılığı');
      const ds = (await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, await o.gir('ds'))).json();
      expect(ds.kesifler[0]).toMatchObject({ onaylar: false, onayBekleyen: { ben: false, rolun: 'Teknik ve Operasyon Direktörünün' } });
      expect(ds.kesifler[0].onayBekleyen.ad).toContain('tod');
      const r = await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('ty'), {}); expect(r.statusCode).toBe(403); expect(r.json().hata).toContain('Teknik ve Operasyon Direktörü');
      expect((await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, await o.gir('tod'))).json().kesifler[0]).toMatchObject({ onaylar: true, onayBekleyen: { ben: true } });
      const ok = await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('tod'), {}); expect(ok.statusCode, ok.body).toBe(200);
      expect((await o.kart('Keşif Planı Onayı', k)).durum).toBe('Tamamlandı');
      expect((await o.sup.query(`SELECT plan_onaylayan_ref FROM kesif WHERE kimlik = $1`, [k])).rows[0].plan_onaylayan_ref).toBe(o.K.tod);
    } finally { await geriAl(); }
  });
  it('hazırlayan Direktörlüğün de tek sahibiyse onay Genel Müdür Yardımcısına çıkar; Dosya Sorumlusu olan Genel Müdür Yardımcısı planı hazırlamadığından onaylar', async () => {
    try {
      await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü'`, [o.K.ty]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Askıda' WHERE kullanici_ref = $1`, [o.K.tod]);
      const { d, k } = await tekTm();
      await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1, $2, 'Dosya Sorumlusu', $3)`, [d.kimlik, o.K.gmy, o.K.opm]);
      expect(await rolAdi((await o.kart('Keşif Planı Onayı', k)).sahip_rol_ref)).toBe('Genel Müdür Yardımcısı');
      const { kesifPlanOnayMakami } = await import('../src/saha.js');
      expect(await kesifPlanOnayMakami(o.sup as never, { dosya_ref: d.kimlik, olusturan_ref: o.K.ty! })).toMatchObject({ kullanici: null, rolAdi: 'Genel Müdür Yardımcısı', ust: true, rolun: 'Genel Müdür Yardımcısının' });
      expect((await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('ty'), {})).statusCode).toBe(403);
      const ok = await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('gmy'), {}); expect(ok.statusCode, ok.body).toBe(200);
      expect((await o.kart('Keşif Planı Onayı', k)).durum).toBe('Tamamlandı');
    } finally { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1`, [o.K.tod]); await geriAl(); }
  });
  it('Keşif Planı Onayı kartı genel Tamamlandı kararıyla kapanmaz; yalnız Planı Onayla ile kapanır', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik, {}, false)).json().kimlik;
    const c = await o.kart('Keşif Planı Onayı', k);
    const r = await o.karar(c.kimlik, 'ty', 'Tamamlandı'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Planı Onayla');
    expect((await o.kart('Keşif Planı Onayı', k)).durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT plan_onay_zamani FROM kesif WHERE kimlik = $1`, [k])).rows[0].plan_onay_zamani).toBeNull();
    expect((await o.ist('POST', `/api/kesif/${k}/plan-onay`, await o.gir('ty'), {})).statusCode).toBe(200);
    expect((await o.kart('Keşif Planı Onayı', k)).durum).toBe('Tamamlandı');
  });
  it('eşitleme: plan onayı bekleyen keşfin kapanmış kartını kural makamına yeniden açar, hazırlayanda duran kartı taşır; tekrar çalıştırılabilir', async () => {
    const { kesifPlanKartlariniEsitle } = await import('../src/saha.js');
    const d = await hazir(); const k = (await kesifAc(d.kimlik, {}, false)).json().kimlik;
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1`, [k]); // eski hata: kart plan onaylanmadan kapanmıştı
    const acik = async () => (await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [k])).rows;
    expect(await acik()).toHaveLength(0);
    expect((await kesifPlanKartlariniEsitle(o.sup as never)).acilan).toBeGreaterThanOrEqual(1);
    expect(await acik()).toEqual([{ sahip_kullanici_ref: o.K.ty }]);
    await kesifPlanKartlariniEsitle(o.sup as never); expect(await acik()).toHaveLength(1);
    await o.sup.query(`UPDATE is_karti SET sahip_kullanici_ref = $2 WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [k, o.K.tu]); // planı hazırlayan (tu) üzerinde
    expect((await kesifPlanKartlariniEsitle(o.sup as never)).tasinan).toBeGreaterThanOrEqual(1);
    expect(await acik()).toEqual([{ sahip_kullanici_ref: o.K.ty }]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1`, [k])).rows[0].n).toBe(2); // kapanan kart silinmez
  });
});

describe('bulgu (YG-037, YG-129, YG-130)', () => {
  it('yetki ve bağlamsız konum; numara tekil; önerilen öncelik en ağır bulgudan', async () => {
    const d = await hazir();
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/bulgu`, await o.gir('ds'), { konum: 'x' })).statusCode).toBe(403);
    expect((await bulgu(d.kimlik, { konum: 'Sağ taraf' })).statusCode).toBe(400);
    expect((await bulgu(d.kimlik, { onem: 'Felaket' })).statusCode).toBe(400);
    const a = await bulgu(d.kimlik);
    expect(a.statusCode, a.body).toBe(200); expect(a.json().bulguNo).toBe(`${d.dosyaNo}-B001`); expect(a.json().onerilenOncelik).toBe('Normal');
    expect((await bulgu(d.kimlik, { onem: 'Kritik' })).json().bulguNo).toBe(`${d.dosyaNo}-B002`);
    await bulgu(d.kimlik, { onem: 'Gözlem' });
    expect((await o.sup.query(`SELECT onerilen_oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].onerilen_oncelik).toBe('Kritik');
  });
  it('beyanla çelişen ve tam ziya bulgusu sigorta bildirim görevi açar', async () => {
    const d = await hazir(); const b = await bulgu(d.kimlik, { beyanlaCelisen: true });
    expect((await o.kart('Sigorta Bildirimi', b.json().kimlik)).sahip_kullanici_ref).toBe(o.K.ds);
  });
});

describe('görsel kanıt (YG-503, YG-1452)', () => {
  it('numara kesintisiz; bölge kalemi kod ve ölçek ister, geçilemez; genel kare nedenle geçilir', async () => {
    const d = await hazir(); const c = await o.gir('tu'); const g = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/gorsel`, c, { asama: 'Keşif', ...x });
    const bel = await o.belge(d.kimlik, 'tu', 'f1', 'jpg');
    expect((await g({ kalem: 'Genel – Baş', belge: bel })).json().gorselNo).toBe(`${d.dosyaNo}-G0001`);
    expect((await g({ kalem: 'Bölge – Geniş Plan', belge: bel })).statusCode).toBe(400);
    expect((await g({ kalem: 'Bölge – Yakın Plan (Ölçekli)', bolge: 'S1', belge: bel })).statusCode).toBe(400);
    expect((await g({ kalem: 'Bölge – Geniş Plan', bolge: 'S1', cekilemedi: 'Erişim yok' })).statusCode).toBe(400);
    expect((await g({ kalem: 'Genel – Kıç', cekilemedi: 'Yanlış' })).statusCode).toBe(400);
    expect((await g({ kalem: 'Genel – Kıç', cekilemedi: 'Diğer' })).statusCode).toBe(400);
    expect((await g({ kalem: 'Genel – Kıç', cekilemedi: 'Yat suda, su altı görülemiyor' })).statusCode).toBe(200);
    expect((await g({ kalem: 'Bölge – Yakın Plan (Ölçekli)', bolge: 'S1', olcek: 'Cetvel', belge: bel })).json().gorselNo).toBe(`${d.dosyaNo}-G0002`);
    expect((await g({ kalem: 'Genel – Baş', belge: '00000000-0000-0000-0000-000000000000' })).statusCode).toBe(400);
    // YG503-SAAT: cihaz saati 10 dakika geride; çekim zamanı farkla düzeltilir, yerel sıra ile yeniden gönderim aynı kaydı döner
    const cihaz = new Date(Date.now() - 600_000); const cek = new Date(cihaz.getTime() - 60_000);
    const s1 = await g({ kalem: 'Genel – Kıç', belge: bel, zaman: cek.toISOString(), cihazZamani: cihaz.toISOString(), yerelSira: 7, cevrimDisi: true });
    expect(s1.json().saatDogrulamasi, s1.body).toBe('Sapma Düzeltildi');
    expect((await g({ kalem: 'Genel – Kıç', belge: bel, zaman: cek.toISOString(), cihazZamani: cihaz.toISOString(), yerelSira: 7 })).json()).toMatchObject({ gorselNo: s1.json().gorselNo, tekrar: true });
    const gk = (await o.sup.query(`SELECT cekim_zamani, cihaz_saati_farki_sn, senkron_zamani FROM gorsel_kanit WHERE gorsel_no = $1`, [s1.json().gorselNo])).rows[0];
    expect(Math.abs(gk.cihaz_saati_farki_sn - 600)).toBeLessThan(5); expect(Math.abs(new Date(gk.cekim_zamani).getTime() - (Date.now() - 60_000))).toBeLessThan(10_000); expect(gk.senkron_zamani).not.toBeNull();
    expect((await g({ kalem: 'Genel – Kıç', belge: bel, zaman: new Date(Date.now() + 3_600_000).toISOString() })).statusCode).toBe(400);
  });
  it('FOT-2: bir kaleme birden çok fotoğraf eklenir; kalem başına sınır sistem parametresi', async () => {
    const d = await hazir(); const c = await o.gir('tu'); const g = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/gorsel`, c, { asama: 'Keşif', kalem: 'Genel – Sancak', ...x });
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, c)).json().fotoKalemSiniri).toBe(10);
    await o.sup.query(`UPDATE sistem_parametresi SET deger = 2 WHERE kod = 'foto_kalem_siniri'`);
    try {
      const b1 = await o.belge(d.kimlik, 'tu', 'fs1', 'jpg'); const b2 = await o.belge(d.kimlik, 'tu', 'fs2', 'jpg'); const b3 = await o.belge(d.kimlik, 'tu', 'fs3', 'jpg');
      expect((await g({ belge: b1 })).statusCode).toBe(200); expect((await g({ belge: b2 })).statusCode).toBe(200);
      const r = await g({ belge: b3 }); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('en çok 2 fotoğraf');
      expect((await g({ belge: b3, asama: 'Ara' })).statusCode).toBe(200); // sınır aşama başınadır
    } finally { await o.sup.query(`UPDATE sistem_parametresi SET deger = 10 WHERE kod = 'foto_kalem_siniri'`); }
  });
  it('numune devir zinciri numaralı tutulur, önceki devre bağlanır (YG-134)', async () => {
    const d = await hazir(); const c = await o.gir('tu'); const n = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/numune-devri`, c, x);
    expect((await n({ tanim: 'Boya kesiti', teslimAlan: 'Laboratuvar' })).statusCode).toBe(400);
    const r = await n({ tanim: 'Boya kesiti', bolge: 'S1', teslimAlan: 'Kargo', amac: 'Laboratuvara gönderim' });
    expect(r.json().numuneNo, r.body).toBe(`${d.dosyaNo}-NM001`);
    expect((await n({ numune: r.json().numuneNo, teslimAlan: 'Laboratuvar', amac: 'Analiz' })).statusCode).toBe(200);
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/numune-devri`, c)).json(); // YG134-NUMUNE
    expect(l.map((x: { teslim_alan: string }) => x.teslim_alan)).toEqual(['Kargo', 'Laboratuvar']);
    expect((await o.sup.query(`SELECT count(*)::int n FROM numune_devri WHERE onceki_ref IS NOT NULL AND dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(1);
  });
  it('bulgudaki bölgenin geniş ve yakın karesi olmadan keşif kapanmaz', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik)).json().kimlik; await genelFoto(d.kimlik); await bulgu(d.kimlik, { bolge: 'S1' }); const c = await o.gir('tu');
    const r = await o.ist('POST', `/api/kesif/${k}/tamamla`, c, TAMAM);
    expect(r.statusCode).toBe(409); expect(r.json().eksik).toEqual(['Bölge – Geniş Plan · S1', 'Bölge – Yakın Plan (Ölçekli) · S1']);
    const bel = await o.belge(d.kimlik, 'tu', 'f2', 'jpg'); const g = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/gorsel`, c, { asama: 'Keşif', belge: bel, bolge: 'S1', ...x });
    await g({ kalem: 'Bölge – Geniş Plan' }); await g({ kalem: 'Bölge – Yakın Plan (Ölçekli)', olcek: 'Cetvel' });
    { // T-YG1271: galeriden yüklenen (kamera işareti olmayan) fotoğraf kabul edilmez; kamera çekiminin zamanı ve konumu değiştirilemez
      const gal = await o.belge(d.kimlik, 'tu', 'galeri', 'pdf');
      const r2 = await g({ kalem: 'Bölge – Geniş Plan', belge: gal }); expect(r2.statusCode).toBe(409); expect(r2.json().islem).toBe('Fotoğraf Çek');
      expect((await o.sup.query(`SELECT kamera_cekimi, cekim_zamani IS NOT NULL z FROM belge_surum WHERE belge_ref = $1`, [bel])).rows[0]).toEqual({ kamera_cekimi: true, z: true });
      await expect(o.sup.query(`UPDATE belge_surum SET cekim_zamani = now() - interval '1 day' WHERE belge_ref = $1`, [bel])).rejects.toThrow(/değiştirilemez/);
    }
    expect((await o.ist('POST', `/api/kesif/${k}/tamamla`, c, TAMAM)).statusCode).toBe(200);
  });
});

describe('ölçüm, bölge, kontrol listesi (YG-131, YG-134, YG-135)', () => {
  it('kalibrasyonu geçmiş sonuç geçerli olamaz; sınır dışında ikinci doğrulayan zorunlu', async () => {
    const d = await hazir(); const c = await o.gir('tu'); const m = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/olcum`, c, { nokta: 'N1', buyukluk: 'Kalınlık', birim: 'mm', yontem: 'UT', cihaz: 'C1', ham: '10,04', deger: 10.04, kalibrasyon: 'Geçerli', gecerlilik: 'Geçerli', ...x });
    expect((await m({ kalibrasyon: 'Süresi geçmiş' })).statusCode).toBe(400);
    expect((await m({ nominal: 12, tolerans: 1 })).statusCode).toBe(400);
    expect((await m({ nominal: 12, tolerans: 1, ikinci: o.K.tu })).statusCode).toBe(400);
    const r = await m({ nominal: 12, tolerans: 1, ikinci: o.K.ty });
    expect(r.json()).toMatchObject({ olcumNo: `${d.dosyaNo}-OL001`, sinirDisi: true });
    expect((await o.sup.query(`SELECT ham_veri FROM olcum_kaydi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].ham_veri).toBe('10,04');
    expect((await m({ gecerlilik: 'Geçersiz' })).statusCode).toBe(400);
  });
  it('bölge yeni sürüm açar, önceki silinmez', async () => {
    const d = await hazir(); const c = await o.gir('tu'); const b = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/bolge`, c, { kod: 'S1', gorunus: ['Profil'], isaret: { n: [[1, 2]] }, hat: 'Baş', boyuna: '8,0–10,4', ...x });
    expect((await b({ kod: 'sancak' })).statusCode).toBe(400);
    expect((await b({})).json().surum).toBe(1); expect((await b({ boyuna: '8,0–11,0' })).json().surum).toBe(2);
    expect((await o.sup.query(`SELECT count(*)::int n FROM hasar_bolgesi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(2);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/saha`, c)).json().bolgeler[0].surum).toBe(2);
  });
  it('kontrol listesi maddeleri katalogdan gelir; uygun değil açıklama ister; hazırlayan onaylayamaz', async () => {
    const d = await hazir(); const c = await o.gir('tu');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kontrol-listesi`, c, { kod: 'KL-YOK' })).statusCode).toBe(400);
    const k = (await o.ist('POST', `/api/dosya/${d.kimlik}/kontrol-listesi`, c, { kod: 'KL-ISG-001' })).json();
    expect(k.kayitNo).toBe(`${d.dosyaNo}-KL-ISG-001-01`); expect(k.maddeler.length).toBeGreaterThan(2);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/madde`, c, { madde: k.maddeler[0], sonuc: 'Uygun Değil' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/madde`, c, { madde: k.maddeler[1], sonuc: 'Uygun' })).json().hata).toMatch(/kanıt sayılmaz/); // YG-613
    { // YG-135: kritik madde, kanıt tanımı olmasa da kanıt ister
      const km = k.maddeler[k.maddeler.length - 1]; await o.sup.query(`UPDATE kontrol_listesi_maddesi SET kritik = true, kanit_tanimi = NULL WHERE kayit_ref = $1 AND madde = $2`, [k.kimlik, km]);
      const r = await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/madde`, c, { madde: km, sonuc: 'Evet' }); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('Kritik madde'); }
    const kanit = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Giriş teyidi','Fotoğraf','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.tu])).rows[0].kimlik;
    for (const m of k.maddeler) await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/madde`, c, { madde: m, sonuc: m === k.maddeler[0] ? 'Hayır' : 'Evet', aciklama: 'A', kanit });
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/tamamla`, c, { eksikler: 'E' })).statusCode).toBe(403);
    const ty = await o.gir('ty');
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/tamamla`, ty, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/tamamla`, ty, { eksikler: 'E' })).statusCode).toBe(200);
    const kl = (await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}`, ty)).json(); // YG-685
    expect(kl.maddeler.map((x: { sonuc: string }) => x.sonuc)).toContain('Hayır'); expect(kl.maddeler.map((x: { sonuc: string }) => x.sonuc)).toContain('Evet');
    const pdf = await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}/pdf`, ty); expect(pdf.statusCode).toBe(200); expect(pdf.headers['content-type']).toContain('pdf');
    expect(Number((await o.sup.query(`SELECT count(*) n FROM kontrol_listesi_maddesi WHERE kayit_ref = $1 AND kanit_kontrol_eden_ref IS NOT NULL`, [k.kimlik])).rows[0].n)).toBeGreaterThan(0);
  });
});

describe('kontrol listesi iptali (S7)', () => {
  it('taslak liste Dosya Sorumlusu veya açan kişi tarafından gerekçeyle iptal edilir; kayıt silinmez, Teslim kapısını kilitlemez; onaylı liste iptal edilmez', async () => {
    const d = await hazir(); const tu = await o.gir('tu'); const ds = await o.gir('ds'); const ty = await o.gir('ty');
    const k = (await o.ist('POST', `/api/dosya/${d.kimlik}/kontrol-listesi`, tu, { kod: 'KL-ISG-001' })).json();
    const teslim = async () => { await o.sup.query(`UPDATE dosya SET asama = 'Kontrol' WHERE kimlik = $1`, [d.kimlik]); return o.ist('POST', `/api/dosya/${d.kimlik}/asama`, ds, { asama: 'Teslim', gerekce: 'Kontroller bitti' }); };
    const r1 = await teslim(); expect(r1.statusCode).toBe(409); expect(r1.json().hata).toContain('kontrol listesinin tamamlanması');
    expect((await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}`, ty)).json().iptalEdebilir).toBe(false);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/iptal`, ty, { gerekce: 'Yanlış liste' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/iptal`, tu, { gerekce: ' ' })).statusCode).toBe(400);
    expect((await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}`, tu)).json().iptalEdebilir).toBe(true);
    expect((await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}`, ds)).json().iptalEdebilir).toBe(true);
    const r = await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/iptal`, ds, { gerekce: 'Yanlış liste açıldı' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT statu, iptal_gerekcesi, iptal_eden_ref FROM kontrol_listesi_kaydi WHERE kimlik = $1`, [k.kimlik])).rows[0]).toEqual({ statu: 'İptal', iptal_gerekcesi: 'Yanlış liste açıldı', iptal_eden_ref: o.K.ds });
    expect((await o.sup.query(`SELECT count(*)::int n FROM kontrol_listesi_maddesi WHERE kayit_ref = $1`, [k.kimlik])).rows[0].n).toBe(k.maddeler.length);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/iptal`, tu, { gerekce: 'Tekrar' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/madde`, tu, { madde: k.maddeler[0], sonuc: 'Evet' })).json().hata).toContain('iptal');
    expect((await o.ist('POST', `/api/kontrol-listesi/${k.kimlik}/tamamla`, ty, {})).statusCode).toBe(409);
    const v = (await o.ist('GET', `/api/kontrol-listesi/${k.kimlik}`, tu)).json(); expect(v.statu).toBe('İptal'); expect(v.iptalGerekcesi).toBe('Yanlış liste açıldı'); expect(v.iptalEdebilir).toBe(false);
    const r2 = await teslim(); expect(r2.statusCode === 200 || !String(r2.json().hata).includes('kontrol listesinin tamamlanması'), r2.body).toBe(true);
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'Kontrol Listesi İptal Edildi' AND nesne_kimligi = $1`, [k.kimlik])).rows[0]?.gerekce).toBe('Yanlış liste açıldı');
    // onaylanmış liste iptal edilmez
    const k2 = (await o.ist('POST', `/api/dosya/${d.kimlik}/kontrol-listesi`, tu, { kod: 'KL-ISG-001' })).json();
    await o.sup.query(`UPDATE kontrol_listesi_kaydi SET statu = 'Tamamlandı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1`, [k2.kimlik, o.K.ty]);
    expect((await o.ist('POST', `/api/kontrol-listesi/${k2.kimlik}/iptal`, tu, { gerekce: 'Geç kaldı' })).statusCode).toBe(409);
  });
});

describe('dosya işlemi, kapanış, yeniden açma, birleştirme (YG-024, YG-075, YG-080, YG-148)', () => {
  const tutanak = { tur: 'Askı', gerekce: 'G', talepEden: 'Sahip', yatDurumu: 'Bağlı', yapilan: 'Keşif', acik: 'Teklif', teslim: 'Yok' };
  it('askı tutanağı Operasyon Müdürü onayıyla Kontrollü Askıda yapar', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, await o.gir('tu'), tutanak)).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, { ...tutanak, gerekce: '' })).statusCode).toBe(400);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, tutanak);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, tutanak)).statusCode).toBe(409);
    expect((await o.karar((await o.kart('Dosya İşlemi', r.json().kimlik)).kimlik, 'opm', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe('Kontrollü Askıda');
  });
  it('devir nedeni Devredildi ve devralan ister; onayla Kapalı olur', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, { ...tutanak, tur: 'Devir', neden: 'Tamamlandı', devralan: 'F' })).statusCode).toBe(400);
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [d.kimlik, o.K.ds]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, { ...tutanak, tur: 'Devir', neden: 'Devredildi', devralan: 'Başka Firma' });
    await o.karar((await o.kart('Dosya İşlemi', r.json().kimlik)).kimlik, 'opm', 'Onayla');
    expect((await o.sup.query(`SELECT statu, kapanma_nedeni FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ statu: 'Kapalı', kapanma_nedeni: 'Devredildi' });
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld11:${d.kimlik}%`])).rows[0]?.metin).toContain('devredilmiştir'); // YG-1446
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/beklemede`, c, {})).statusCode).toBe(409);
  });
  it('kapanış kontrolü: beyan zorunlu, her Hayır işaret üretir; Teknik Kapalı sonra Kapalı; kanuni süre hesaplanır', async () => {
    const d = await hazir(); const c = await o.gir('ds'); const K = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/kapanis`, c, { yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, arsiv: true, yazismaBeyani: true, ...x });
    expect((await K({ cikis: 'Teknik Kapalı', yazismaBeyani: false })).statusCode).toBe(400);
    expect((await K({ cikis: 'Kapalı', neden: 'Tamamlandı' })).statusCode).toBe(409);
    // YG-076: kabul ve garanti işareti yalnız yayımlanmış ON/EK iş emri olan dosyada aranır.
    expect((await K({ cikis: 'Teknik Kapalı', testKabul: false, garanti: false, yetkiKapsam: false })).json().eksikler).toEqual(['Kapanış Bekliyor']);
    await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-KPN','Kapanış Firma','Çözüm Ortağı',$1) ON CONFLICT DO NOTHING`, [o.K.ds]);
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref) VALUES ($1,'ON',$2,(SELECT kimlik FROM kurulus WHERE sicil_no = 'S-KPN'),'Y','K',100,'Tamamlandı',$3)`, [`${d.dosyaNo}-ON09`, d.kimlik, o.K.oy]);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_turu, teklif_muhatabi, kdv_orani, statu, karar, hazirlayan_ref) VALUES ($1,$2,'Onarım','Yat Sahibi',20,'Karar','Tam Onay',$3)`, [`${d.dosyaNo}-TK09`, d.kimlik, o.K.oy]); // YG-078: ON iş emri onaylı teklife dayanır
    const e = await K({ cikis: 'Teknik Kapalı', testKabul: false, garanti: false });
    expect(e.statusCode).toBe(409); expect(e.json().eksikler).toEqual(['Teslim Bekliyor', 'Kabul Bekliyor', 'Garanti Bağı Eksik']); // DNT-137: onarım yapılmış dosyada teslim olmadan teknik kapanış yok
    await o.sup.query(`INSERT INTO teslim_kaydi (dosya_ref, durum, teslim_eden_ref, teslim_alan, teslim_zamani) VALUES ($1,'Teslim Edildi',$2,'Sahip',now())`, [d.kimlik, o.K.ds]);
    const r = await K({ cikis: 'Teknik Kapalı' });
    expect(r.statusCode, r.body).toBe(200);
    // DNT-115: onay bekleyen kapanış varken ikinci kapanış kontrolü açılmaz.
    { const iki = await K({ cikis: 'Teknik Kapalı' }); expect(iki.statusCode, iki.body).toBe(409); expect(iki.json().hata).toContain('onay beklemektedir'); }
    await o.karar((await o.kart('Dosya Kapanışı', r.json().kimlik)).kimlik, 'opm', 'Onayla');
    const v = (await o.sup.query(`SELECT statu, kanuni_sorumluluk_bitis, teslim_tarihi FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    expect(v.statu).toBe('Teknik Kapalı'); expect(v.kanuni_sorumluluk_bitis).not.toBeNull();
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json()).not.toHaveProperty('kanuni_sorumluluk_bitis'); // YG-086
    const eksik = await K({ cikis: 'Kapalı', neden: 'Tamamlandı' });
    expect(eksik.statusCode).toBe(409); expect(eksik.json().eksikler).toContain('Teknik Eksik');
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [d.kimlik, o.K.ds]);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_turu, teklif_muhatabi, kdv_orani, statu, karar, karar_zamani, hazirlayan_ref) VALUES ($1,$2,'Onarım','Yat Sahibi',20,'Karar','Ret',now(),$3)`, [`${d.dosyaNo}-TK10`, d.kimlik, o.K.oy]); // YG-1446 BLD-09: son teklif kararı Ret
    const r2 = await K({ cikis: 'Kapalı', neden: 'Müşteri Vazgeçti' });
    await o.karar((await o.kart('Dosya Kapanışı', r2.json().kimlik)).kimlik, 'opm', 'Onayla');
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld09:${d.kimlik}%`])).rows[0]?.metin).toContain('teklif onaylanmadığından'); // YG-1446
    expect((await o.sup.query(`SELECT statu, kapanma_nedeni FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ statu: 'Kapalı', kapanma_nedeni: 'Müşteri Vazgeçti' });
  });
  it('açık konu ve Beklemede kapanışı engeller', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    await o.ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', sahip: o.K.ds, hedefTarih: '2026-12-01', kabulOlcutu: 'Ö' });
    const e = await o.ist('POST', `/api/dosya/${d.kimlik}/kapanis`, c, { cikis: 'Teknik Kapalı', yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, yazismaBeyani: true });
    expect(e.json().eksikler).toContain('Açık Görev');
  });
  it('yeniden açma yalnız kapalı dosyada, onayla; önceki kapanış geçmişte kalır', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yeniden-ac`, c, { tur: 'Hata', gerekce: 'x' })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/islem`, c, { ...tutanak, tur: 'İptal', neden: 'Hatalı Açılış' });
    await o.karar((await o.kart('Dosya İşlemi', r.json().kimlik)).kimlik, 'opm', 'Onayla');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yeniden-ac`, c, { tur: 'Keyif', gerekce: 'x' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yeniden-ac`, c, { tur: 'Hata', gerekce: 'Yanlış kapanış' })).statusCode).toBe(200);
    const ta = (await o.sup.query(`SELECT kimlik FROM dosya_yeniden_acma WHERE dosya_ref = $1`, [d.kimlik])).rows[0];
    await o.karar((await o.kart('Dosya Yeniden Açma', ta.kimlik)).kimlik, 'opm', 'Onayla');
    const v = (await o.sup.query(`SELECT statu, kapanma_nedeni FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    expect(v).toEqual({ statu: 'Aktif', kapanma_nedeni: null });
    { const cv = (await o.sup.query(`SELECT cevrim, ilk_kapanis_zamani FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]; expect(cv.cevrim).toBe(2); expect(cv.ilk_kapanis_zamani).not.toBeNull(); } // T-YG080-CEVRIM
    const g = (await o.sup.query(`SELECT gerekce FROM dosya_statu_gecmisi WHERE dosya_ref = $1 ORDER BY kimlik`, [d.kimlik])).rows.map((x) => x.gerekce);
    expect(g.at(-1)).toContain('Yeniden açıldı'); expect(g.join()).toContain('G');
  });
  it('birleştirme: yetki, Kapalı+neden, ana dosyaya yönlendirme; birleşen yeniden açılmaz', async () => {
    const a = await hazir(); const b = await hazir(); const opm = await o.gir('opm');
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/birlestir`, await o.gir('ds'), { ana: a.kimlik, gerekce: 'x' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/birlestir`, opm, { ana: a.kimlik })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/birlestir`, opm, { ana: a.kimlik, gerekce: 'Aynı olay' })).json().anaNo).toBe(a.dosyaNo);
    const ar = (await o.ist('GET', `/api/ara?q=${b.dosyaNo}`, opm)).json().dosyalar[0];
    expect(ar.ana_no).toBe(a.dosyaNo); expect(ar.ana_kimlik).toBe(a.kimlik);
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/yeniden-ac`, opm, { tur: 'Hata', gerekce: 'x' })).statusCode).toBe(409);
  });
});

describe('vefat ve itiraz (YG-1477, YG-1497)', () => {
  it('vefat: bekleyen onay durur; bağlantı kapanır; DS sıralı görev; kurumsalda çalışmaz; yalnız DS', async () => {
    const d = await hazir(); await kesifAc(d.kimlik);
    const vf = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-VF${Date.now()}`, `Vefat Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2)`, [vf, o.K.tu]);
    const ve = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON77`, d.kimlik, vf, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/vefat`, await o.gir('tu'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/vefat`, await o.gir('ds'), { tarih: '2026-11-01' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM onay_talebi WHERE dosya_ref = $1 AND durum = 'Durduruldu'`, [d.kimlik])).rows[0].n).toBeGreaterThan(0);
    const g = (await o.sup.query(`SELECT baslik, son_zaman FROM is_karti WHERE tur = 'Vefat Görevi' AND nesne_kimligi = $1 ORDER BY baslik`, [d.kimlik])).rows;
    expect(g).toHaveLength(3);
    // YG-1477 (T-YG1477): firmaya vefat bilgisi içermeyen BLD-46 bekletme bildirimi
    const bf = (await o.sup.query(`SELECT ozet FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`bld46:${ve}`, o.K.tu])).rows[0];
    expect(bf.ozet).toContain('geçici olarak bekletilmektedir'); expect(bf.ozet).not.toMatch(/vefat/i);
    await o.sup.query(`UPDATE is_emri SET statu = 'İptal' WHERE kimlik = $1`, [ve]);
    expect((+new Date(g[0].son_zaman) - +new Date('2026-11-01')) / 3_600_000).toBe(96);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/vefat`, await o.gir('ds'), {})).statusCode).toBe(409);
    const ku = await hazir({}, { musteriTuru: 'Kurumsal Müşteri' });
    expect((await o.ist('POST', `/api/dosya/${ku.kimlik}/vefat`, await o.gir('ds'), {})).statusCode).toBe(409);
  });
  it('DNT-181: vefat iptali kaydın dosya bağıyla çalışır; olay anahtarında dosya kimliği olmayan (teklif kimlikli) bekleyen ileti de durur', async () => {
    const d = await hazir();
    const tel = (await o.sup.query(`SELECT telefon FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif AND telefon IS NOT NULL LIMIT 1`, [d.kimlik])).rows[0]?.telefon ?? '+905550001181';
    const g = (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani, dosya_ref) VALUES ($1,'SMS',$2,'Bilgilendirme','Sigorta kararı bilgilendirmesi',now() + interval '10 hours',$3) RETURNING kimlik`, [`bld38:${crypto.randomUUID()}`, tel, d.kimlik])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/vefat`, await o.gir('ds'), { tarih: '2026-12-20' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, son_hata FROM gonderim WHERE kimlik = $1`, [g])).rows[0]).toEqual({ durum: 'Başarısız', son_hata: 'Vefat işareti' });
  });
  it('BLD-K4: vefatta yalnız yat sahibinin kendi adreslerine ileti durur; kaptan ve temsilciye sürer; engel gönderim yolunda tek yerde (kuyruğa alırken ve gönderim anında)', async () => {
    const { disGonder, kuyrukIsle } = await import('../src/bildirim.js');
    const d = await hazir(); const u = crypto.randomUUID().slice(0, 8);
    await o.sup.query(`UPDATE dosya_tarafi SET eposta = $2, telefon = '+905550004441' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik, `sahip-${u}@ornek.com`]);
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, eposta, olusturan_ref) VALUES ($1,'Kaptan','Kaptan','+905550004442',$2,$3)`, [d.kimlik, `kaptan-${u}@ornek.com`, o.K.ds]);
    const bekle = async (olay: string, kanal: string, hedef: string) => (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani, dosya_ref) VALUES ($1,$2,$3,'Bilgi','Bilgi',now() + interval '10 hours',$4) RETURNING kimlik`, [olay, kanal, hedef, d.kimlik])).rows[0].kimlik as string;
    const sahipSms = await bekle(`bld38:${crypto.randomUUID()}`, 'SMS', '0555 000 44 41'); const kaptanSms = await bekle(`bld38:${crypto.randomUUID()}`, 'SMS', '+905550004442');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/vefat`, await o.gir('ds'), { tarih: '2026-12-20' })).statusCode).toBe(200);
    const durum = async (id: string) => (await o.sup.query(`SELECT durum FROM gonderim WHERE kimlik = $1`, [id])).rows[0].durum;
    expect(await durum(sahipSms)).toBe('Başarısız'); expect(await durum(kaptanSms)).toBe('Bekliyor');
    // Kuyruğa alırken: dosya kimlikli olay anahtarıyla (ör. BLD-29 yazılı ihtar, BLD-40) yat sahibine gitmez, kaptana ve kayıtlı temsilciye gider.
    expect(await disGonder(o.db, { olay: `bld40:${d.kimlik}`, eposta: `SAHIP-${u}@ornek.com`, telefon: '+905550004441', konu: 'Bilgi', metin: 'Bilgi', acil: true })).toBe(false);
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari = $1`, [`bld40:${d.kimlik}`])).rows[0].n).toBe(0);
    expect(await disGonder(o.db, { olay: `bld40k:${d.kimlik}`, telefon: '+905550004442', konu: 'Bilgi', metin: 'Bilgi', acil: true })).toBe(true);
    await o.sup.query(`UPDATE dosya SET vefat_temsilci = 'Temsilci', vefat_temsilci_eposta = $2 WHERE kimlik = $1`, [d.kimlik, `temsilci-${u}@ornek.com`]);
    expect(await disGonder(o.db, { olay: `bld111t:${d.kimlik}`, eposta: `temsilci-${u}@ornek.com`, konu: `${d.dosyaNo} Bilgi`, metin: 'Bilgi', acil: true })).toBe(true);
    // Gönderim anında: işaretten önce kuyruğa girmiş, dosya bağı olmayan ama metninde dosya numarası geçen ileti de gitmez.
    const e = await o.dosyaAc(); await o.ekipKur(e.kimlik);
    await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905550004443' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [e.kimlik]);
    const g = (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin) VALUES ($1,'SMS','+905550004443','Bilgi',$2) RETURNING kimlik`, [`bld101:${crypto.randomUUID()}`, `${e.dosyaNo} faturanız düzenlendi.`])).rows[0].kimlik;
    await o.sup.query(`UPDATE dosya SET vefat_isareti = true WHERE kimlik = $1`, [e.kimlik]);
    const giden: string[] = []; const sms = { async gonder(h: string) { giden.push(h); return ''; } };
    await kuyrukIsle({ db: o.db, sms, eposta: sms } as never, new Date(Date.now() + 60_000), 1000);
    expect(giden).not.toContain('+905550004443');
    expect((await o.sup.query(`SELECT durum, son_hata FROM gonderim WHERE kimlik = $1`, [g])).rows[0]).toEqual({ durum: 'Başarısız', son_hata: 'Vefat işareti: vefat eden yat sahibine otomatik ileti gitmez' });
  });
  it('sigortalı dosyada itiraz: işler durur, BLD-40 gider, DS kırmızı görev; sigortasızda yok', async () => {
    const d = await hazir({ sigortaci: 'SG', hasarNo: 'H-1' }, { musteriTuru: 'Sigorta Şirketi' }); const c = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/itiraz`, c, {})).json().durduruldu).toBe(true);
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`bld40:${d.kimlik}`])).rows[0].metin).toContain('geçici olarak durdurulmuştur');
    expect((await o.kart('İtiraz Araması', d.kimlik)).oncelik).toBe('Kritik');
    const b = await hazir();
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/itiraz`, c, {})).statusCode).toBe(409);
  });
});

describe('garanti ve şikâyet (YG-081, YG-085, YG-1416, YG-1423, YG-1424, YG-1425)', () => {
  it('garanti kapalı dosyayı açmaz, GKnn alır, keşif süresi önceliğe göre; alındı bildirimi gider', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, c, { turler: ['Garanti bildirimi'], kanal: 'Telefon', oncelik: 'Normal', belirti: 'Sızıntı', tekrarlayan: true });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().kayitNo).toBe(`${d.dosyaNo}-GK01`);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Kök Neden İncelemesi' AND nesne_kimligi = $1`, [r.json().kimlik])).rows[0].n).toBe(1); // YG-085 (T-YG085)
    const k = (await o.sup.query(`SELECT bildirim_zamani, kesif_son FROM garanti_sikayet WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(Math.round((+k.kesif_son - +k.bildirim_zamani) / 3_600_000)).toBe(72);
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`alindi:${r.json().kimlik}`])).rows[0].metin).toContain(`${d.dosyaNo}-GK01`);
    expect((await o.sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe('Aktif');
  });
  it('şikâyet SKnn, 10 iş günü sayacı, MPİ Müdür Yardımcısına takip; sonuç listesi', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, c, { turler: ['Şikâyet'], kanal: 'E-posta', oncelik: 'Normal', konu: 'Gecikme' });
    expect(r.json().kayitNo).toBe(`${d.dosyaNo}-SK01`);
    const k = (await o.sup.query(`SELECT yanit_son, bildirim_zamani, sikayet_takip_ref, sikayet_sonuc_ref FROM garanti_sikayet WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect((+k.yanit_son - +k.bildirim_zamani) / 86_400_000).toBeGreaterThanOrEqual(11);
    expect(k.sikayet_takip_ref).toBe(o.K.mpd); expect((await o.sup.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = 'Strateji ve Paydaş İlişkileri Direktörü' AND a.atama_durumu = 'Aktif'`, [k.sikayet_sonuc_ref])).rowCount).toBe(1); // R01: sonucu bir Strateji ve Paydaş İlişkileri Direktörü verir (deneme hesabı da bu roldedir)
    expect((await o.kart('Şikâyet Takibi', r.json().kimlik)).sahip_kullanici_ref).toBe(o.K.mpd);
    expect((await o.ist('POST', `/api/garanti-sikayet/${r.json().kimlik}/karar`, c, { gerekce: 'G', sikayetSonucu: 'Yanlış' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/garanti-sikayet/${r.json().kimlik}/karar`, c, { gerekce: 'G', sikayetSonucu: 'Kısmen Haklı' })).statusCode).toBe(403); // YG-1699: sonuç Müdürde
    expect((await o.ist('POST', `/api/garanti-sikayet/${r.json().kimlik}/karar`, await o.gir('mpm'), { gerekce: 'G', sikayetSonucu: 'Kısmen Haklı' })).statusCode).toBe(200);
    // DNT-58: kapanmış kayda yeniden karar verilemez.
    await o.sup.query(`UPDATE garanti_sikayet SET statu = 'Kapalı' WHERE kimlik = $1`, [r.json().kimlik]);
    expect((await o.ist('POST', `/api/garanti-sikayet/${r.json().kimlik}/karar`, await o.gir('mpm'), { gerekce: 'G', sikayetSonucu: 'Haklı Değil' })).statusCode).toBe(409);
    { // T-YG1699-VEKIL: şikâyeti kendisi takip eden sonucu Direktör onayına gönderir
      const r2 = await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, c, { turler: ['Şikâyet'], kanal: 'E-posta', oncelik: 'Normal', konu: 'Ses' });
      await o.sup.query(`UPDATE garanti_sikayet SET sikayet_takip_ref = $2 WHERE kimlik = $1`, [r2.json().kimlik, o.K.mpm]);
      const x = await o.ist('POST', `/api/garanti-sikayet/${r2.json().kimlik}/karar`, await o.gir('mpm'), { gerekce: 'G', sikayetSonucu: 'Haklı Değil' });
      expect(x.json()).toMatchObject({ durum: 'Onay Bekleniyor', makam: 'Strateji ve Paydaş İlişkileri Direktörü' });
      expect((await o.sup.query(`SELECT sikayet_sonucu, onay_bekleyen_karar FROM garanti_sikayet WHERE kimlik = $1`, [r2.json().kimlik])).rows[0]).toEqual({ sikayet_sonucu: null, onay_bekleyen_karar: 'Haklı Değil' });
      expect((await o.kart('Şikâyet Sonuç Kararı', r2.json().kimlik))).toBeTruthy();
      expect((await o.ist('POST', `/api/garanti-sikayet/${r2.json().kimlik}/karar`, await o.gir('mpm'), { gerekce: 'G', sikayetSonucu: 'Haklı Değil' })).statusCode).toBe(409);
    }
  });
  it('tekrarlayan garanti olayında kök neden analizi ayrıntılı seviyededir (YG-1420)', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    const id = (await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, c, { turler: ['Garanti bildirimi'], kanal: 'Telefon', oncelik: 'Normal', belirti: 'B', tekrarlayan: true })).json().kimlik;
    await o.sup.query(`UPDATE garanti_sikayet SET tekrarlayan = true WHERE kimlik = $1`, [id]);
    const kn = (x: object) => o.ist('POST', `/api/garanti-sikayet/${id}/kok-neden`, c, { problem: 'P', dogrudan: 'D', kokNeden: 'Talimat eksik', ...x });
    expect((await kn({})).statusCode).toBe(400);
    expect((await kn({ katki: 'K', bariyer: 'B', tekrar: 'Orta' })).json().seviye).toBe('Ayrıntılı');
  });
  it('kapsam kararı Teknik Müdür (R01: 5.000 EUR üstünde ayrıca onay aranmaz, Teknik Yönetici kalktı); kök neden olmadan kapanmaz', async () => {
    const d = await hazir(); const c = await o.gir('ds');
    const id = (await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, c, { turler: ['Garanti bildirimi'], kanal: 'Telefon', oncelik: 'Yüksek', belirti: 'B' })).json().kimlik;
    const K = async (k: string, x: object) => o.ist('POST', `/api/garanti-sikayet/${id}/karar`, await o.gir(k), { gerekce: 'G', karar: 'Garanti', nedenArastirmasi: 'N', ...x });
    expect((await K('ds', {})).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/garanti-sikayet/${id}/karar`, await o.gir('ty'), { gerekce: 'G', karar: 'Garanti' })).json().hata).toContain('Neden araştırması'); // YG-083
    expect((await K('ty', { maliyet: 5000.01 })).json()).toMatchObject({ tamam: true }); // YG-1416 (R01): kararı Teknik Müdür verdiğinden ayrıca Teknik Müdür onayı açılmaz
    expect(await o.kart('Garanti Kapsam Onayı', id)).toBeUndefined();
    await o.sup.query(`UPDATE garanti_sikayet SET onay_bekleyen_karar = NULL, onay_bekleyen_maliyet = NULL, karar = NULL, statu = 'İncelemede' WHERE kimlik = $1`, [id]);
    expect((await K('ty', { maliyet: 5000, kapat: true, kokNeden: true })).statusCode).toBe(409);
    // YG1420-SEVIYE: tek seferlik olayda kısa seviye yeter; kişi hatası kök neden sayılmaz; analiz bir kez kaydedilir
    const kn = (x: object) => o.ist('POST', `/api/garanti-sikayet/${id}/kok-neden`, c, { problem: 'Sızıntı', dogrudan: 'Conta', ...x });
    expect((await kn({})).statusCode).toBe(400); expect((await kn({ kokNeden: 'Dikkatsizlik' })).statusCode).toBe(400);
    expect((await kn({ kokNeden: 'Conta seçim talimatı eksik' })).json().seviye).toBe('Kısa'); expect((await kn({ kokNeden: 'X' })).statusCode).toBe(409);
    expect((await K('ty', { maliyet: 5000, kapat: true })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM garanti_sikayet WHERE kimlik = $1`, [id])).rows[0].statu).toBe('Kapalı');
  });
});

describe('ana–alt dosya (YG-003)', () => {
  it('alt dosya kendi numarasıyla açılır, ana dosyaya bağlanır, taraflar kopyalanır', async () => {
    const a = await o.dosyaAc(); const opm = await o.gir('opm');
    expect((await o.ist('POST', `/api/dosya/${a.kimlik}/alt-dosya`, opm, { tanim: 'Elektrik' })).statusCode).toBe(400);
    const r = await o.ist('POST', `/api/dosya/${a.kimlik}/alt-dosya`, opm, { tanim: 'Elektrik panosu yenileme', gerekce: 'Ayrı bütçe' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().dosyaNo).not.toBe(a.dosyaNo);
    expect((await o.sup.query(`SELECT ana_dosya_ref FROM dosya WHERE kimlik = $1`, [r.json().kimlik])).rows[0].ana_dosya_ref).toBe(a.kimlik);
    expect((await o.sup.query(`SELECT count(*)::int n FROM dosya_tarafi WHERE dosya_ref = $1`, [r.json().kimlik])).rows[0].n).toBeGreaterThan(0);
    expect((await o.ist('POST', `/api/dosya/${r.json().kimlik}/alt-dosya`, opm, { tanim: 'X', gerekce: 'Y' })).statusCode).toBe(409);
  });
});

describe('bulgu teyidi (YG-128)', () => {
  it('Çelişkili Bilgi teyit bekler; teyitsiz rapor yok; teyitle tür değişir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const r = await bulgu(d.kimlik, { bilgiTuru: 'Çelişkili Bilgi' }); expect(r.statusCode, r.body).toBe(200);
    const bk = (await o.sup.query(`SELECT kimlik, teyit_bekliyor FROM bulgu WHERE dosya_ref = $1`, [d.kimlik])).rows[0]; expect(bk.teyit_bekliyor).toBe(true);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teknik-rapor`, await o.gir('tu'), { kapsam: 'K' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/bulgu/${bk.kimlik}/teyit`, await o.gir('tu'), { bilgiTuru: 'Beyan' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/bulgu/${bk.kimlik}/teyit`, await o.gir('tu'), { bilgiTuru: 'Beyan', gerekce: 'Kaptan beyanı, gözlemle doğrulanamadı' })).body).toBe('{"tamam":true}');
    expect((await o.sup.query(`SELECT bilgi_turu, teyit_bekliyor FROM bulgu WHERE kimlik = $1`, [bk.kimlik])).rows[0]).toMatchObject({ bilgi_turu: 'Beyan', teyit_bekliyor: false });
  });
});

describe('keşifte izinli işlemler (YG-056)', () => {
  it('izinli listede olmayan söküm, numune ve işlem keşifte kaydedilemez', async () => {
    const d = await hazir(); const k = (await kesifAc(d.kimlik, { izinli: ['Numune alma'] })).json().kimlik; const c = await o.gir('tu');
    expect((await o.ist('GET', '/api/kesif-izinli-islemler', c)).json()).toContain('Söküm');
    const sp = await o.ist('POST', `/api/dosya/${d.kimlik}/sokulen-parca`, c, { ad: 'Pompa' }); expect(sp.statusCode).toBe(409); expect(sp.json().hata).toContain('Söküm');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/numune-devri`, c, { tanim: 'Boya', bolge: 'Kıç', teslimAlan: 'Laboratuvar', amac: 'Analiz' })).statusCode).not.toBe(409);
    await genelFoto(d.kimlik);
    const r = await o.ist('POST', `/api/kesif/${k}/tamamla`, c, { ...TAMAM, yapilan: ['Numune alma', 'Çalıştırma'] }); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Çalıştırma');
    expect((await o.ist('POST', `/api/kesif/${k}/tamamla`, c, { ...TAMAM, yapilan: ['Numune alma'] })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT yapilan_islemler FROM kesif WHERE kimlik = $1`, [k])).rows[0].yapilan_islemler).toEqual(['Numune alma']);
  });
});

describe('yat ekipmanı (YG-001)', () => {
  it('ekipman tekil kimlikle kaydedilir; bulgu ekipmana bağlanır; başka yatın ekipmanı reddedilir; ekipman izi', async () => {
    const d = await hazir(); const c = await o.gir('tu');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/ekipman`, c, { ad: 'Jeneratör' })).statusCode).toBe(400);
    const e = await o.ist('POST', `/api/dosya/${d.kimlik}/ekipman`, c, { sistem: 'Elektrik', ad: 'Jeneratör', marka: 'M', seriNo: 'JN-1' }); expect(e.statusCode, e.body).toBe(200); expect(e.json().ekipmanNo).toBe('EK-001');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/ekipman`, c, { sistem: 'Elektrik', ad: 'Jeneratör 2', seriNo: 'jn-1' })).statusCode).toBe(409);
    const b = await bulgu(d.kimlik, { ekipman: e.json().kimlik }); expect(b.statusCode, b.body).toBe(200);
    const d2 = await hazir(); const e2 = (await o.ist('POST', `/api/dosya/${d2.kimlik}/ekipman`, c, { sistem: 'Makine', ad: 'Pompa' })).json().kimlik;
    expect((await bulgu(d.kimlik, { ekipman: e2 })).statusCode).toBe(400);
    const iz = (await o.ist('GET', `/api/ekipman/${e.json().kimlik}/iz`, c)).json(); expect(iz.ekipman.seriNo).toBe('JN-1'); expect(iz.bulgular).toHaveLength(1);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/ekipman`, c)).json()[0]).toMatchObject({ ekipman_no: 'EK-001', bulgu: 1 });
  });
});
