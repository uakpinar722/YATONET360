import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kanalKesintisiBildir } from '../src/bildirim.js';
import { kartAc } from '../src/is_motoru.js';
import { guvenlikEkibineBildir } from '../src/kimlik.js';
import { rolAlicilari, rolSahipleri } from '../src/makam.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-19c (DNT12-K3 sonucu): role yönelik bildirim, rolün yürürlükteki tam vekiline de gider (vekâlet süresince). Aynı kişiye iki kez gitmez;
// izindeki asıl almaya devam eder; süresi biten vekâlet ve yalnız hazırlık vekâleti bildirim almaz (yalnız hazırlıkta mevcut kurala göre onay
// Genel Müdür Yardımcısına düşer, vekile bildirim gitmez). Atama adayı listeleri gerçek sahiplerde kalır.
const KADRO = { vbim: 'Bilgi İşlem Uzmanı', vtid: 'Ticari İşler Direktörü', vvek: 'Teknik Uzman', veski: 'Teknik Uzman', vhaz: 'Teknik Uzman', vbim2: 'Bilgi İşlem Uzmanı', vgmy: 'Genel Müdür Yardımcısı', vceo: 'CEO', vhru: 'Hukuk, Risk ve Uyum Direktörü' };
let o: Ortam;
const rol = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const vekalet = async (no: string, asil: string, vekil: string, rolAdi: string, bas: string, bit: string, hazirlik = false) =>
  o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref, yalniz_hazirlik) VALUES ($1, $2, $3, $4, 'İzin', 'Açık işler', ${bas}, ${bit}, $5, $6)`,
    [no, o.K[asil], o.K[vekil], await rol(rolAdi), o.K.vceo, hazirlik]);
const adet = async (kisi: string, baslik: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K[kisi], baslik])).rows[0].n as number;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_dnt19c', KADRO);
  await vekalet('VKL-2026-91901', 'vbim', 'vvek', 'Bilgi İşlem Uzmanı', 'current_date', 'current_date + 5'); // yürürlükte, tam vekâlet
  await vekalet('VKL-2026-91902', 'vbim', 'veski', 'Bilgi İşlem Uzmanı', 'current_date - 10', 'current_date - 1'); // süresi bitti
  await vekalet('VKL-2026-91903', 'vtid', 'vhaz', 'Ticari İşler Direktörü', 'current_date', 'current_date + 5', true); // yalnız hazırlık
  await vekalet('VKL-2026-91904', 'vtid', 'vbim2', 'Ticari İşler Direktörü', 'current_date', 'current_date + 5'); // rolün kendi sahibi başka role de vekil
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('DNT-19c: rol bildirimlerinde vekil', () => {
  it('alıcı listesi: asıl, tam vekil; süresi biten ve yalnız hazırlık vekili yok; tekrar yok', async () => {
    const l = await rolAlicilari(o.db, ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü']);
    for (const k of [o.K.vbim, o.K.vbim2, o.K.vvek, o.K.vtid]) expect(l).toContain(k); // ortamdaki deneme hesapları da rol sahibi olabilir
    expect(l.length).toBe(new Set(l).size); // vbim2 hem kendi rolüyle hem vekâletle: bir kez
    expect(l).not.toContain(o.K.veski); expect(l).not.toContain(o.K.vhaz);
  });

  it('kanal kesintisi bildirimi vekile gider; izindeki asıl da alır; kimseye iki kez gitmez', async () => {
    expect(await kanalKesintisiBildir(o.db, 'SMS', new Date('2026-12-23T09:00:00Z'))).toBe(true);
    const B = '⚠ Kanal Kesintisi: SMS';
    expect(await adet('vvek', B)).toBe(1); expect(await adet('vbim', B)).toBe(1); expect(await adet('vtid', B)).toBe(1); expect(await adet('vbim2', B)).toBe(1);
    expect(await adet('veski', B)).toBe(0); expect(await adet('vhaz', B)).toBe(0);
  });

  it('güvenlik ekibi bildirimi (Bilgi İşlem Uzmanı) vekile gider; süresi biten vekile gitmez', async () => {
    await guvenlikEkibineBildir(o.db, 'dnt19c-guvenlik', 'Deneme Sınırı Aşıldı', 'Deneme');
    expect(await adet('vvek', 'Deneme Sınırı Aşıldı')).toBe(1); expect(await adet('vbim', 'Deneme Sınırı Aşıldı')).toBe(1);
    expect(await adet('veski', 'Deneme Sınırı Aşıldı')).toBe(0);
  });

  it('rol sahibine açılan iş (kartAc sahipRol) vekile bildirilir, tekrar yok; yalnız hazırlık vekiline gitmez', async () => {
    const k = await kartAc(o.db, { tur: 'Deneme Görevi', baslik: 'DNT-19c Bilgi İşlem Görevi', sahipRol: await rol('Bilgi İşlem Uzmanı') });
    const n = async (kisi: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K[kisi], k])).rows[0].n as number;
    expect(await n('vvek')).toBe(1); expect(await n('vbim')).toBe(1); expect(await n('vbim2')).toBe(1); expect(await n('veski')).toBe(0);
    const t = await kartAc(o.db, { tur: 'Deneme Görevi', baslik: 'DNT-19c Direktör Görevi', sahipRol: await rol('Ticari İşler Direktörü') });
    const m = async (kisi: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K[kisi], t])).rows[0].n as number;
    expect(await m('vhaz')).toBe(0); expect(await m('vbim2')).toBe(1); expect(await m('vtid')).toBe(1);
    expect(await rolSahipleri(o.db, await rol('Ticari İşler Direktörü'))).not.toContain(o.K.vhaz);
  });

  it('vekâlet bitince bildirim gelmez', async () => {
    await o.sup.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE kimlik = 'VKL-2026-91901'`);
    expect(await rolAlicilari(o.db, ['Bilgi İşlem Uzmanı'])).not.toContain(o.K.vvek);
    await guvenlikEkibineBildir(o.db, 'dnt19c-guvenlik-2', 'Hesap Bekletildi', 'Deneme');
    expect(await adet('vvek', 'Hesap Bekletildi')).toBe(0); expect(await adet('vbim', 'Hesap Bekletildi')).toBe(1);
  });
});
