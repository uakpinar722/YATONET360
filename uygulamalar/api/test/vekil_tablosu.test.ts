import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolId } from '../src/ihbar.js';
import { kartAc } from '../src/is_motoru.js';
import { onayMakami } from '../src/makam.js';
import { AYNI_ROL, CEO_GOREVLENDIRIR, ONAY_MAKAMI, VEKIL_TABLOSU, vekilBasamagi, vekilBasamaklari } from '../src/vekalet.js';
import { istanbulBugun } from '../src/yat.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-16: vekil adayı R01 "8. Asıl, Vekil ve İkiz Görev Tablosu" Vekil sütununa göre sıralanır ve atamada aynı sırayla denetlenir (CEO 19.12.2026).
// Her rolde önce aynı roldeki diğer kişi (YG-1478), sonra tablo basamakları, en son rolün onay makamı (YG-1058).
const GMY = 'Genel Müdür Yardımcısı', TID = 'Ticari İşler Direktörü', HRU = 'Hukuk, Risk ve Uyum Direktörü', SPD = 'Strateji ve Paydaş İlişkileri Direktörü', TOD = 'Teknik ve Operasyon Direktörü';
const MFU = 'Muhasebe ve Finans Uzmanı', MPG = 'Müşteri ve Paydaş Gelişim Uzmanı', PYU = 'Paydaş Yönetimi Uzmanı', TM = 'Teknik Müdür', OPM = 'Operasyon Müdürü';
const ik = (...x: string[][]) => [[AYNI_ROL], ...x, [ONAY_MAKAMI]];

/** R01 §8 Vekil sütunu, belgedeki sırayla ("; yoksa" yeni basamak). */
const R01: Record<string, string[][]> = {
  'CEO': ik([GMY], [TOD]),
  'CEO Asistanı': ik([CEO_GOREVLENDIRIR]),
  [GMY]: ik([TOD]),
  [TID]: ik([MFU]),
  [MFU]: ik([TID]),
  'İnsan Kaynakları Uzmanı': ik(['İdari İşler Uzmanı']),
  'İdari İşler Uzmanı': ik(['İnsan Kaynakları Uzmanı']),
  'Bilgi İşlem Uzmanı': ik([TID]),
  [HRU]: ik(['Hukuk ve Uyum Uzmanı']),
  'Hukuk ve Uyum Uzmanı': ik([HRU]),
  'Risk Uzmanı': [[AYNI_ROL], ['Kalite Uzmanı']], // K9C-K4R: onay makamına (Direktör) düşmez; CEO ayrıca görevlendirebilir
  'Kalite Uzmanı': ik(['Risk Uzmanı']),
  [SPD]: ik([MPG]),
  [MPG]: ik([PYU]),
  [PYU]: ik([MPG]),
  [TOD]: ik([TM], [OPM]),
  [OPM]: ik([TOD]),
  'Dosya Sorumlusu': ik([OPM]),
  [TM]: ik([TOD]),
  'Teknik Uzman': ik([TM]),
  'Saha Koordinatörü': ik([TM]),
  'Tedarik Uzmanı': ik([TOD]),
};
const HAZIRLIK = [TID, HRU, SPD];

const KADRO = { vceo: 'CEO', vcas: 'CEO Asistanı', vgmy: GMY, vtid: TID, vmfu: MFU, viku: 'İnsan Kaynakları Uzmanı', vidr: 'İdari İşler Uzmanı', vbiu: 'Bilgi İşlem Uzmanı', vhru: HRU, vhuu: 'Hukuk ve Uyum Uzmanı', vrsk: 'Risk Uzmanı', vkal: 'Kalite Uzmanı', vspd: SPD, vmpg: MPG, vpyu: PYU, vtod: TOD, vopm: OPM, vds1: 'Dosya Sorumlusu', vds2: 'Dosya Sorumlusu', vtm: TM, vtu: 'Teknik Uzman', vsk: 'Saha Koordinatörü', vted: 'Tedarik Uzmanı' };
type Anahtar = keyof typeof KADRO;
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_vekil_tablosu', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

type Sec = { kimlik: string; rolAdi: string; vekiller: { kimlik: string }[] };
/** Rolün onay makamını taşıyan kadro kullanıcısı (vekili o atar, YG-1478). */
const atayan = async (rolAdi: string): Promise<Anahtar> => {
  const m = (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [await onayMakami(o.db, await rolId(o.db, rolAdi))])).rows[0].rol_adi as string;
  return (Object.keys(KADRO) as Anahtar[]).find((k) => KADRO[k] === m)!;
};
const adaylar = async (asil: Anahtar) => {
  const l = (await o.ist('GET', '/api/vekalet', await o.gir(await atayan(KADRO[asil])))).json().secenek as Sec[];
  return l.find((x) => x.kimlik === o.K[asil] && x.rolAdi === KADRO[asil])?.vekiller.map((v) => v.kimlik).sort();
};
const ata = async (asil: Anahtar, vekil: string, x: { bitis?: string } = {}) => o.ist('POST', '/api/vekalet', await o.gir(await atayan(KADRO[asil])), { asil: o.K[asil], rol: await rolId(o.db, KADRO[asil]), vekil, neden: 'İzin', kapsam: 'Açık işler', baslangic: istanbulBugun(), bitis: x.bitis ?? istanbulBugun() });
const kapat = (id: string) => o.sup.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE kimlik = $1`, [id]);
/** Rolü taşıyan görevdeki iç kullanıcılar (deneme hesapları dahil). */
const sahipler = async (rolAdi: string) => (await o.sup.query(`SELECT DISTINCT a.kullanici_ref k FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref LEFT JOIN personel_karti p ON p.kullanici_ref = h.kimlik
  WHERE r.rol_adi = $1 AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü' AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date)
    AND (p.personel_durumu IS NULL OR p.personel_durumu NOT IN ('İzinli', 'Raporlu', 'Görevlendirmede'))`, [rolAdi])).rows.map((r) => r.k as string);
const durum = (k: string[], d: 'İzinli' | 'Görevde') => o.sup.query(`INSERT INTO personel_karti (kullanici_ref, ise_giris_tarihi, personel_durumu, guncelleyen_ref) SELECT x, '2026-01-01', $2, x FROM unnest($1::text[]) x ON CONFLICT (kullanici_ref) DO UPDATE SET personel_durumu = $2`, [k, d]);
/** Rolün diğer sahiplerini izinli yapar, işlev bitince göreve döndürür. */
const digerleriIzinli = async (rolAdi: string, haric: string[], f: () => Promise<void>) => {
  const l = (await sahipler(rolAdi)).filter((k) => !haric.includes(k)); await durum(l, 'İzinli');
  try { await f(); } finally { await durum(l, 'Görevde'); }
};

describe('R01 vekil tablosu eşlemesi (DNT-16)', () => {
  it('tablodaki her satır belgedeki basamaklara eşlenir; "yalnız hazırlık" yalnız üç Direktör satırındadır', () => {
    expect(Object.keys(VEKIL_TABLOSU).sort()).toEqual(Object.keys(R01).sort());
    for (const [rol, b] of Object.entries(R01)) {
      expect(vekilBasamaklari(rol).map((x) => [...x.roller]), rol).toEqual(b);
      expect(vekilBasamaklari(rol).some((x) => x.hazirlik), rol).toBe(HAZIRLIK.includes(rol));
    }
    expect(vekilBasamagi(TID, { rolAdi: MFU, ayniRol: false, onayMakami: false })).toEqual({ basamak: 2, hazirlik: true });
    expect(vekilBasamagi(TID, { rolAdi: GMY, ayniRol: false, onayMakami: true })).toEqual({ basamak: 3, hazirlik: false });
    expect(vekilBasamagi(MFU, { rolAdi: 'İnsan Kaynakları Uzmanı', ayniRol: false, onayMakami: false })).toBeNull(); // aynı birimdeki Uzman artık vekil değildir
    expect(vekilBasamagi('CEO Asistanı', { rolAdi: 'CEO', ayniRol: false, onayMakami: true })).toEqual({ basamak: 3, hazirlik: false });
  });
  it('tablo programdaki bütün açık iç rolleri kapsar ve yalnız var olan rollere başvurur', async () => {
    const roller = (await o.sup.query(`SELECT rol_adi FROM rol WHERE rol_durumu <> 'Kapalı' AND kullanici_gruplari LIKE '%LGM İç Rolü%'`)).rows.map((r) => r.rol_adi as string);
    expect(Object.keys(VEKIL_TABLOSU).sort()).toEqual([...roller].sort());
    for (const b of Object.values(VEKIL_TABLOSU)) for (const s of b.basamak) for (const r of s) if (r !== AYNI_ROL && r !== CEO_GOREVLENDIRIR) expect(roller, r).toContain(r);
  });
  it('her satırda vekil listesi, görevdeki kadroda dolu ilk basamağın kişileridir', async () => {
    for (const rol of Object.keys(R01)) {
      const asil = (Object.keys(KADRO) as Anahtar[]).find((k) => KADRO[k] === rol)!;
      const om = (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [await onayMakami(o.db, await rolId(o.db, rol))])).rows[0].rol_adi as string;
      let beklenen: string[] = [];
      for (const b of vekilBasamaklari(rol)) {
        const l = new Set<string>();
        for (const r of b.roller) {
          const kisiler = r === AYNI_ROL ? await sahipler(rol) : r === ONAY_MAKAMI ? await sahipler(om)
            : r === CEO_GOREVLENDIRIR ? (await o.sup.query(`SELECT h.kimlik k FROM kullanici_hesabi h WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' AND EXISTS (SELECT 1 FROM rol_atamasi a WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif') AND NOT EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'CEO')`)).rows.map((x) => x.k as string)
            : await sahipler(r);
          for (const k of kisiler) if (k !== o.K[asil]) l.add(k);
        }
        if (l.size) { beklenen = [...l].sort(); break; }
      }
      expect(await adaylar(asil), rol).toEqual(beklenen);
    }
  });
});

describe('vekil tablosu desenleri (DNT-16)', () => {
  it('Uzmana Direktör vekâlet eder; aynı birimdeki diğer Uzman vekil olamaz; vekil Direktör kendi hazırladığı işi onaylayamaz', async () => {
    await digerleriIzinli(MFU, [o.K.vmfu!], async () => {
      expect(await adaylar('vmfu')).toEqual((await sahipler(TID)).sort());
      const r0 = await ata('vmfu', o.K.viku!); expect(r0.statusCode).toBe(400);
      const r = await ata('vmfu', o.K.vtid!); expect(r.statusCode, r.body).toBe(200);
      expect((await o.sup.query(`SELECT yalniz_hazirlik FROM vekalet WHERE kimlik = $1`, [r.json().kimlik])).rows[0].yalniz_hazirlik).toBe(false);
      try { // Makamın tek sahibi hazırlayansa onay Genel Müdür Yardımcısına çıkar (vekalet.test.ts, YG-1034); vekil de kendi hazırladığını onaylayamaz.
        const k = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'Vekil Direktör Hazırladı', hazirlayan: o.K.vtid!, zincir: [await rolId(o.db, MFU)] });
        const kr = await o.karar(k, 'vtid', 'Onayla'); expect(kr.statusCode, kr.body).toBe(403);
      } finally { await kapat(r.json().kimlik); }
    });
  });
  it('Bilgi İşlem Uzmanının vekili Ticari İşler Direktörüdür (aynı birimdeki Uzmanlar değil)', async () => {
    await digerleriIzinli('Bilgi İşlem Uzmanı', [o.K.vbiu!], async () => {
      expect(await adaylar('vbiu')).toEqual((await sahipler(TID)).sort());
      expect((await ata('vbiu', o.K.vidr!)).statusCode).toBe(400);
    });
  });
  it('İnsan Kaynakları Uzmanı ile İdari İşler Uzmanı birbirinin vekilidir; ikisi de yokken onay makamı', async () => {
    await digerleriIzinli('İnsan Kaynakları Uzmanı', [o.K.viku!], async () => {
      expect(await adaylar('viku')).toEqual((await sahipler('İdari İşler Uzmanı')).sort());
      const r = await ata('viku', o.K.vtid!); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('Öncelikli vekil adayı');
      await digerleriIzinli('İdari İşler Uzmanı', [], async () => { expect(await adaylar('viku')).toEqual((await sahipler(TID)).sort()); });
    });
    await digerleriIzinli('İdari İşler Uzmanı', [o.K.vidr!], async () => { expect(await adaylar('vidr')).toEqual((await sahipler('İnsan Kaynakları Uzmanı')).sort()); });
  });
  it('Hukuk ve Uyum Uzmanının vekili Hukuk, Risk ve Uyum Direktörüdür', async () => {
    await digerleriIzinli('Hukuk ve Uyum Uzmanı', [o.K.vhuu!], async () => {
      expect(await adaylar('vhuu')).toEqual((await sahipler(HRU)).sort());
      expect((await ata('vhuu', o.K.vkal!)).statusCode).toBe(400);
    });
  });
  it('Dosya Sorumlusu, Teknik Uzman ve Saha Koordinatörü: önce aynı roldeki kişi; yoksa Operasyon Müdürü / Teknik Müdür', async () => {
    expect(await adaylar('vds1')).toContain(o.K.vds2);
    expect((await ata('vds1', o.K.vopm!)).statusCode).toBe(400);
    await digerleriIzinli('Dosya Sorumlusu', [o.K.vds1!], async () => { expect(await adaylar('vds1')).toEqual((await sahipler(OPM)).sort()); });
    for (const [k, rol] of [['vtu', 'Teknik Uzman'], ['vsk', 'Saha Koordinatörü']] as const)
      await digerleriIzinli(rol, [o.K[k]!], async () => { expect(await adaylar(k), rol).toEqual((await sahipler(TM)).sort()); });
  });
  it('Teknik ve Operasyon Direktörünün vekili Teknik Müdür; o da yoksa Operasyon Müdürü', async () => {
    await digerleriIzinli(TOD, [o.K.vtod!], async () => {
      expect(await adaylar('vtod')).toEqual((await sahipler(TM)).sort());
      expect((await ata('vtod', o.K.vopm!)).statusCode).toBe(400);
      await digerleriIzinli(TM, [], async () => { expect(await adaylar('vtod')).toEqual((await sahipler(OPM)).sort()); });
    });
  });
  it('"yalnız hazırlık" Direktör vekâleti hazırlık olarak kaydedilir; onay makamından vekil tam vekildir', async () => {
    for (const [asil, vekil] of [['vtid', 'vmfu'], ['vhru', 'vhuu'], ['vspd', 'vmpg']] as const) {
      await digerleriIzinli(KADRO[asil], [o.K[asil]!], async () => {
        const r = await ata(asil, o.K[vekil]!); expect(r.statusCode, `${asil} ${r.body}`).toBe(200);
        expect((await o.sup.query(`SELECT yalniz_hazirlik FROM vekalet WHERE kimlik = $1`, [r.json().kimlik])).rows[0].yalniz_hazirlik, asil).toBe(true);
        await kapat(r.json().kimlik);
      });
    }
    await digerleriIzinli(SPD, [o.K.vspd!], async () => {
      await digerleriIzinli(MPG, [], async () => {
        const r = await ata('vspd', o.K.vgmy!); expect(r.statusCode, r.body).toBe(200);
        expect((await o.sup.query(`SELECT yalniz_hazirlik FROM vekalet WHERE kimlik = $1`, [r.json().kimlik])).rows[0].yalniz_hazirlik).toBe(false);
        await kapat(r.json().kimlik);
      });
    });
  });
  it('CEO Asistanına aynı roldeki kişi yoksa CEO personelden birini görevlendirir; CEO kendisi vekil olmaz', async () => {
    await digerleriIzinli('CEO Asistanı', [o.K.vcas!], async () => {
      const l = await adaylar('vcas'); expect(l).toContain(o.K.vted); expect(l).toContain(o.K.vgmy); expect(l).not.toContain(o.K.vceo);
    });
  });
  it('kurallar sürer: vekâlet en fazla 30 gün', async () => {
    const bitis = istanbulBugun(new Date(Date.now() + 31 * 86_400_000));
    expect((await ata('vted', o.K.vtod!, { bitis })).statusCode).toBe(400);
  });
});
