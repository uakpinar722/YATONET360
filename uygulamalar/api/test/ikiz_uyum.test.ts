import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { denemeEtiketleri } from '../araclar/kurulum.js';
import { onizlemeEpostasi, onizlemeHesaplari } from '../araclar/deneme_rol_hesaplari.js';
import { ortamKur, type Ortam } from './yardimci.js';

// İKZ-2 uyumu (R01, CEO 19.12.2026): 0646 eski dağıtımın ikiz/vekil atamalarını mekanik taşıdı. Plan uygulanınca altı kişide yalnız asıl rol ve
// asıl rolün plan satırları kalır; plan dışı atamalar kapanır (silinmez), açık işler Rol Devri ile plandaki sahibine geçer. Önizleme hesapları rol başına birdir.
const KADRO = { cg: 'CEO', gmy: 'Genel Müdür Yardımcısı', tod: 'Teknik ve Operasyon Direktörü', btd: 'Ticari İşler Direktörü', hud: 'Hukuk, Risk ve Uyum Direktörü', skd: 'Strateji ve Paydaş İlişkileri Direktörü' };
const HEDEF: Record<string, string[]> = {
  cg: ['CEO/Asıl'],
  gmy: ['Dosya Sorumlusu/İkiz Görev', 'Genel Müdür Yardımcısı/Asıl', 'Muhasebe ve Finans Uzmanı/İkiz Görev', 'Operasyon Müdürü/Geçici Vekil'],
  btd: ['Bilgi İşlem Uzmanı/İkiz Görev', 'İdari İşler Uzmanı/İkiz Görev', 'İnsan Kaynakları Uzmanı/İkiz Görev', 'Tedarik Uzmanı/İkiz Görev', 'Ticari İşler Direktörü/Asıl'],
  hud: ['CEO Asistanı/İkiz Görev', 'Hukuk ve Uyum Uzmanı/İkiz Görev', 'Hukuk, Risk ve Uyum Direktörü/Asıl', 'Kalite Uzmanı/İkiz Görev'], // SNR-K5: Muhasebe ve Finans Uzmanı ikiz görevi kapanır
  skd: ['Müşteri ve Paydaş Gelişim Uzmanı/İkiz Görev', 'Risk Uzmanı/İkiz Görev', 'Strateji ve Paydaş İlişkileri Direktörü/Asıl'],
  tod: ['Paydaş Yönetimi Uzmanı/İkiz Görev', 'Saha Koordinatörü/İkiz Görev', 'Teknik Müdür/Geçici Vekil', 'Teknik Uzman/İkiz Görev', 'Teknik ve Operasyon Direktörü/Asıl'],
};
let o: Ortam;
const rid = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const etkin = async (k: string) => (await o.sup.query(`SELECT r.rol_adi || '/' || a.atama_turu x FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' ORDER BY r.rol_adi`, [k])).rows.map((r) => r.x as string)
  .sort((a, b) => a.localeCompare(b, 'tr'));
const kalan = async (k: string, rol: string, tur: string) => o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, baslangic_tarihi) VALUES ($1, $2, $3, current_date - 3)`, [o.K[k], await rid(rol), tur]);

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_ikiz_uyum', KADRO);
  await o.sup.query(`UPDATE rol_atamasi a SET atama_durumu = 'Kapalı' FROM kullanici_hesabi h WHERE h.kimlik = a.kullanici_ref AND h.kullanici_grubu = 'LGM İç Rolü' AND NOT (a.kullanici_ref = ANY($1))`, [Object.values(o.K)]);
  // 0646 sonrası demo durumu: R00 dağıtımından mekanik taşınan atamalar; Strateji Direktörünün rolü Olağan.
  await o.sup.query(`UPDATE rol_atamasi SET atama_turu = 'Asıl' WHERE kullanici_ref = ANY($1) AND kullanici_ref <> $2`, [Object.values(o.K), o.K.skd]);
  for (const [k, rol, tur] of [['cg', 'Operasyon Müdürü', 'Geçici Vekil'], ['cg', 'Risk Uzmanı', 'İkiz Görev'],
    ['gmy', 'Operasyon Müdürü', 'Geçici Vekil'], ['gmy', 'Teknik Müdür', 'Geçici Vekil'], ['gmy', 'Dosya Sorumlusu', 'İkiz Görev'], ['gmy', 'Muhasebe ve Finans Uzmanı', 'İkiz Görev'], ['gmy', 'Müşteri ve Paydaş Gelişim Uzmanı', 'İkiz Görev'],
    ['btd', 'Bilgi İşlem Uzmanı', 'İkiz Görev'], ['btd', 'İdari İşler Uzmanı', 'İkiz Görev'], ['btd', 'Kalite Uzmanı', 'İkiz Görev'], ['btd', 'Tedarik Uzmanı', 'İkiz Görev'], ['btd', 'Paydaş Yönetimi Uzmanı', 'İkiz Görev'],
    ['hud', 'Kalite Uzmanı', 'Geçici Vekil'], ['hud', 'CEO Asistanı', 'İkiz Görev'], ['hud', 'Dosya Sorumlusu', 'İkiz Görev'], ['hud', 'Hukuk ve Uyum Uzmanı', 'İkiz Görev'], ['hud', 'İnsan Kaynakları Uzmanı', 'İkiz Görev'],
    ['hud', 'Muhasebe ve Finans Uzmanı', 'İkiz Görev'], ['hud', 'Risk Uzmanı', 'İkiz Görev'],
    ['tod', 'Tedarik Uzmanı', 'Geçici Vekil'], ['tod', 'Teknik Müdür', 'Geçici Vekil'], ['tod', 'Paydaş Yönetimi Uzmanı', 'İkiz Görev'], ['tod', 'Saha Koordinatörü', 'İkiz Görev'], ['tod', 'Teknik Uzman', 'İkiz Görev']] as const)
    await kalan(k, rol, tur);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('İKZ-2 uyumu (R01)', () => {
  it('plan dışı ikiz/vekil atamaları kapanır, tür düzeltilir, eksik satırlar atanır; altı kişide yalnız asıl rol ve plan satırları kalır', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, olusturan_ref, atanan_sicil_ref) VALUES ($1,'Uyum Firma','Çözüm Ortağı','Başvuru',$2,$2) RETURNING kimlik`, [`S-UYM${Date.now()}`, o.K.btd])).rows[0].kimlik;
    const once = (await o.sup.query(`SELECT count(*)::int n FROM rol_atamasi`)).rows[0].n as number;
    const r = await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('cg'), {});
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json();
    expect(j.eksikKisi).toEqual([]);
    expect(j.kapanan).toHaveLength(11); // CEO 2, GMY 2, Ticari 2, Hukuk 4 (SNR-K5: Muhasebe ve Finans Uzmanı dahil), Teknik ve Operasyon 1
    expect(j.duzeltilen).toEqual(['Hukuk, Risk ve Uyum Direktörü → Kalite Uzmanı: Geçici Vekil → İkiz Görev']);
    expect([...j.atanan].sort()).toEqual(['Strateji ve Paydaş İlişkileri Direktörü → Müşteri ve Paydaş Gelişim Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü → Risk Uzmanı', 'Ticari İşler Direktörü → İnsan Kaynakları Uzmanı']);
    for (const [k, h] of Object.entries(HEDEF)) expect(await etkin(o.K[k]!), k).toEqual([...h].sort((a, b) => a.localeCompare(b, 'tr')));
    // Kayıt silinmez: kapanan atamalar bitiş tarihiyle kalır.
    expect((await o.sup.query(`SELECT count(*)::int n FROM rol_atamasi`)).rows[0].n).toBe(once + 3);
    expect((await o.sup.query(`SELECT count(*)::int n FROM rol_atamasi WHERE atama_durumu = 'Kapalı' AND bitis_tarihi = current_date AND kullanici_ref = ANY($1)`, [Object.values(o.K)])).rows[0].n).toBe(11);
    // Devir kaydı: yeni sahip plandaki kişi; açık işi olan rolde Rol Devri görevi açılır.
    const d = (await o.sup.query(`SELECT r.rol_adi, v.eski_ref, v.yeni_ref, v.durum FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref WHERE v.neden = 'İkiz Planı Dışı' ORDER BY r.rol_adi, v.eski_ref`)).rows;
    const ad = Object.fromEntries(Object.entries(o.K).map(([k, v]) => [v, k]));
    expect(d.map((x) => `${x.rol_adi}: ${ad[x.eski_ref]} → ${ad[x.yeni_ref] ?? '-'}`).sort()).toEqual([
      'Dosya Sorumlusu: hud → gmy', 'İnsan Kaynakları Uzmanı: hud → btd', 'Kalite Uzmanı: btd → hud', 'Muhasebe ve Finans Uzmanı: hud → gmy', 'Müşteri ve Paydaş Gelişim Uzmanı: gmy → skd', 'Operasyon Müdürü: cg → gmy',
      'Paydaş Yönetimi Uzmanı: btd → tod', 'Risk Uzmanı: cg → skd', 'Risk Uzmanı: hud → skd', 'Tedarik Uzmanı: tod → btd', 'Teknik Müdür: gmy → tod'].sort());
    const pyu = (await o.sup.query(`SELECT v.kimlik, v.durum, v.kalemler FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref WHERE r.rol_adi = 'Paydaş Yönetimi Uzmanı' AND v.eski_ref = $1`, [o.K.btd])).rows[0];
    expect(pyu.durum).toBe('Devir Görevinde'); expect(pyu.kalemler).toEqual([expect.objectContaining({ tur: 'Firma Başvurusu', kimlik: f })]);
    expect(await o.kart('Rol Devri', pyu.kimlik)).toMatchObject({ durum: 'Bekliyor', sahip_rol_ref: await rid('Paydaş Yönetimi Uzmanı') });
    expect(d.filter((x) => x.durum === 'Tamamlandı')).toHaveLength(10);
    // Yeniden çalıştırmak bir şey değiştirmez.
    const t = (await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('cg'), {})).json();
    expect(t.kapanan).toEqual([]); expect(t.atanan).toEqual([]); expect(t.duzeltilen).toEqual([]); expect(t.atlanan).toHaveLength(16);
  });

  // SNR-K5 (CEO 22.12.2026): Direktör kademesindeki asıl rol Muhasebe ve Finans Uzmanı ikiz görevini taşıyamaz (ödeme kaydında görev ayrılığı).
  it('Direktöre Muhasebe ve Finans Uzmanı ikiz görevi atanmaz; plana yeniden yazılsa da atlanır ve kişideki atama kapanır (SNR-K5)', async () => {
    const { ikizGorevAyriligi } = await import('../src/ikiz_gorev.js');
    expect(ikizGorevAyriligi('Direktör', 'Muhasebe ve Finans Uzmanı')).toMatch(/görev ayrılığı/);
    expect(ikizGorevAyriligi('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Uzmanı')).toBeNull();
    expect(ikizGorevAyriligi('Direktör', 'Kalite Uzmanı')).toBeNull();
    expect((await o.sup.query(`SELECT aktif FROM ikiz_gorev_plani WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı'`)).rows[0].aktif).toBe(false); // 0654
    const muh = await rid('Muhasebe ve Finans Uzmanı');
    await o.sup.query(`UPDATE ikiz_gorev_plani SET aktif = true WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı'`);
    await o.sup.query(`INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, sira, aktif) VALUES ('Teknik ve Operasyon Direktörü', 'Muhasebe ve Finans Uzmanı', 'İkiz Görev', '{}', 90, true)`);
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, baslangic_tarihi) VALUES ($1, $2, 'İkiz Görev', current_date - 5)`, [o.K.hud, muh]);
    try {
      const j = (await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('cg'), {})).json();
      expect(j.atlanan.filter((x: string) => x.includes('görev ayrılığı')).sort()).toEqual([
        'Hukuk, Risk ve Uyum Direktörü → Muhasebe ve Finans Uzmanı: görev ayrılığı (Direktör Muhasebe ve Finans Uzmanı ikiz görevini taşıyamaz)',
        'Teknik ve Operasyon Direktörü → Muhasebe ve Finans Uzmanı: görev ayrılığı (Direktör Muhasebe ve Finans Uzmanı ikiz görevini taşıyamaz)']);
      expect(j.atanan).toEqual([]); expect(j.kapanan).toHaveLength(1);
      const sahip = (await o.sup.query(`SELECT kullanici_ref FROM rol_atamasi WHERE rol_ref = $1 AND atama_durumu = 'Aktif'`, [muh])).rows.map((r) => r.kullanici_ref);
      expect(sahip).toEqual([o.K.gmy]); // ödeme kaydında ikinci kişi kuralı için Muhasebe ve Finans Uzmanı rolünde yalnız GMY kalır
      for (const k of ['hud', 'tod']) expect(await etkin(o.K[k]!), k).toEqual([...HEDEF[k]!].sort((a, b) => a.localeCompare(b, 'tr')));
    } finally {
      await o.sup.query(`UPDATE ikiz_gorev_plani SET aktif = false WHERE rol_adi = 'Muhasebe ve Finans Uzmanı' AND asil_rol_adi IN ('Hukuk, Risk ve Uyum Direktörü', 'Teknik ve Operasyon Direktörü')`);
    }
  });

  it('0654 göçü Direktördeki Muhasebe ve Finans Uzmanı ikiz görevini kapatır, devir kaydı açar, plan satırını pasifler (SNR-K5)', async () => {
    const muh = await rid('Muhasebe ve Finans Uzmanı');
    await o.sup.query(`UPDATE ikiz_gorev_plani SET aktif = true WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı'`);
    const a = (await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, baslangic_tarihi) VALUES ($1, $2, 'İkiz Görev', current_date - 7) RETURNING kimlik`, [o.K.hud, muh])).rows[0].kimlik;
    await o.sup.query(readFileSync(new URL('../../../veritabani/gocler/0654_ikiz_muhasebe_direktor.sql', import.meta.url), 'utf8'));
    expect((await o.sup.query(`SELECT atama_durumu FROM rol_atamasi WHERE kimlik = $1`, [a])).rows[0].atama_durumu).toBe('Kapalı');
    expect((await o.sup.query(`SELECT yeni_ref, neden FROM rol_devri WHERE kapanan_atama_ref = $1`, [a])).rows[0]).toEqual({ yeni_ref: o.K.gmy, neden: 'İkiz Planı Dışı' });
    expect((await o.sup.query(`SELECT aktif FROM ikiz_gorev_plani WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı'`)).rows[0].aktif).toBe(false);
    expect((await o.sup.query(readFileSync(new URL('../../../veritabani/gocler/dogrula/0654_ikiz_muhasebe_direktor.sql', import.meta.url), 'utf8'))).rows[0].tamam).toBe(true);
    expect(await etkin(o.K.gmy!)).toContain('Muhasebe ve Finans Uzmanı/İkiz Görev'); // GMY'deki ikiz görev kalır
  });

  it('deneme hızlı girişinde yalnız etkin kendi rolü olan personel listelenir; rolü askıda hesap görünmez', async () => {
    const eski = { ortam: process.env.YATONET_ORTAM, kod: process.env.DENEME_GIRIS_KODU };
    try {
      process.env.YATONET_ORTAM = 'gelistirme'; process.env.DENEME_GIRIS_KODU = 'DENEME-KOD-123';
      await o.sup.query(`UPDATE rol_atamasi a SET atama_durumu = 'Askıda' FROM kullanici_hesabi h WHERE h.kimlik = a.kullanici_ref AND h.e_posta = 'sistem@deneme.yatonet.local'`);
      const l = (await o.ist('GET', '/api/deneme/giris')).json().hesaplar as { e_posta: string; kullanici_grubu: string }[];
      const ic = l.filter((x) => x.kullanici_grubu === 'LGM İç Rolü').map((x) => x.e_posta.split('@')[0]).sort();
      expect(ic).toEqual(['cg', 'gmy', 'btd', 'hud', 'skd', 'tod'].sort());
      expect(l.some((x) => x.kullanici_grubu !== 'LGM İç Rolü')).toBe(true);
    } finally { process.env.YATONET_ORTAM = eski.ortam; if (eski.kod === undefined) delete process.env.DENEME_GIRIS_KODU; else process.env.DENEME_GIRIS_KODU = eski.kod; }
  });

  it('deneme etiketleri: hesap adı ve deneme_hesaplari.txt rol sütunu güncel rol adıyla yazılır; diğer satırlar ve parolalar korunur', async () => {
    const dosya = join(mkdtempSync(join(tmpdir(), 'ykz-')), 'deneme_hesaplari.txt');
    await o.sup.query(`UPDATE kullanici_hesabi SET ad_soyad = 'Deneme BT Direktörü' WHERE kimlik = $1`, [o.K.btd]);
    const ilk = ['CEO\tcg@deneme.yatonet.local\tP-1', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü\tbtd@deneme.yatonet.local\tP-2', 'Hukuk ve Uyum Direktörü\thud@deneme.yatonet.local\tP-3',
      'Sistem Yöneticisi\tsistem@deneme.yatonet.local\tP-4', 'İç Denetçi\tyok@deneme.yatonet.local\tP-5', '# yorum satırı', '', 'ANAHTAR=deger', 'Müşteri Portal Kullanıcısı\tyatsahibi@deneme.yatonet.local\tP-6', ''].join('\n');
    writeFileSync(dosya, ilk, 'utf8');
    await denemeEtiketleri(o.sup, dosya);
    const s = readFileSync(dosya, 'utf8').split('\n');
    expect(s).toEqual(['CEO\tcg@deneme.yatonet.local\tP-1', 'Ticari İşler Direktörü\tbtd@deneme.yatonet.local\tP-2', 'Hukuk, Risk ve Uyum Direktörü\thud@deneme.yatonet.local\tP-3',
      'Bilgi İşlem Uzmanı\tsistem@deneme.yatonet.local\tP-4', 'İç Denetçi\tyok@deneme.yatonet.local\tP-5', '# yorum satırı', '', 'ANAHTAR=deger', 'Müşteri Portal Kullanıcısı\tyatsahibi@deneme.yatonet.local\tP-6', '']);
    expect((await o.sup.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.btd])).rows[0].ad_soyad).toBe('Deneme Ticari İşler Direktörü');
  });

  it('önizleme hesapları rol başına birdir; fazlası silinmeden kapatılır, plan atamalarına dokunulmaz', async () => {
    const sablon = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'sicil@deneme.yatonet.local'`)).rows[0].kimlik;
    for (const e of ['rol-muhasebe-ve-finans-muduru', 'rol-muhasebe-ve-finans-sorumlusu']) {
      const h = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) SELECT hesap_turu, kullanici_grubu, $2, $1, $1, parola_ozeti, dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $3 RETURNING kimlik`,
        [`${e}@deneme.yatonet.local`, `Önizleme · ${e}`, sablon])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) VALUES ($1, $2, 'İkiz Görev')`, [h, await rid('Muhasebe ve Finans Uzmanı')]);
    }
    const plan = async () => { const l: string[][] = []; for (const k of Object.keys(HEDEF)) l.push(await etkin(o.K[k]!)); return l; };
    const oncePlan = await plan();
    const s = await onizlemeHesaplari(o.sup);
    expect(s).toMatchObject({ rol: 22, yeni: 22, kapatilan: 2 });
    const l = (await o.sup.query(`SELECT h.e_posta, r.rol_adi FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' JOIN rol r ON r.kimlik = a.rol_ref WHERE h.e_posta LIKE 'rol-%' AND h.hesap_durumu = 'Aktif'`)).rows;
    expect(l).toHaveLength(22); expect(new Set(l.map((x) => x.rol_adi)).size).toBe(22);
    expect(l.find((x) => x.rol_adi === 'Muhasebe ve Finans Uzmanı')!.e_posta).toBe(onizlemeEpostasi('Muhasebe ve Finans Uzmanı'));
    expect((await o.sup.query(`SELECT count(*)::int n FROM kullanici_hesabi WHERE e_posta LIKE 'rol-muhasebe-ve-finans-m%' AND hesap_durumu = 'Kapalı'`)).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM kullanici_hesabi WHERE e_posta LIKE 'rol-muhasebe-ve-finans-%' AND hesap_durumu = 'Kapalı'`)).rows[0].n).toBe(2);
    expect(await plan()).toEqual(oncePlan); // önizleme İkiz Görev ataması asıl ve plan atamalarını kapatmaz
    expect(await onizlemeHesaplari(o.sup)).toMatchObject({ yeni: 0, duzeltilen: 0, kapatilan: 0 }); // yeniden çalıştırılabilir
  });
});
