import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { butceGerceklesme } from './yonetim_takip.js';
import { ESIK, maliKapanis, yonetimEkleri } from './yonetim_ek.js';
import { yonetimRaporu } from './yonetim_raporu.js';
import { R2 } from './para.js';
import { istanbulAy, istanbulYil } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const GORUR = ['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];
const R1 = (x: number) => Math.round(x * 10) / 10;
/** YG-2105: sigorta tahsilat vadesi 30 gün. */
const SIGORTA_VADE = 30;

/**
 * YG-1613: Ticari İşler Direktörünün "Göstergeler ve Bütçe" ekranı; teklif dönüşümü (%60 altı uyarı), bütçe sapması (%10), sigorta tahsilatı,
 * mutabakat gönderimi, reddedilen ve süresi dolan teklifler ile aylık mali sonuç (RP-TIC-002) aynı dönemden okunur. Hesaplar mevcut raporlardan gelir; yeni ölçü uydurulmaz.
 */
export async function ticariGostergeler(db: Pool, donem: string) {
  const bas = `${donem}-01`; const s = new Date(`${bas}T00:00:00Z`); s.setUTCMonth(s.getUTCMonth() + 1); const son = s.toISOString().slice(0, 10);
  const ek = await yonetimEkleri(db, donem);
  const yil = Number(donem.slice(0, 4)); const bg = await butceGerceklesme(db, yil);
  const oran = Math.min(1, (s.getTime() - Date.UTC(yil, 0, 1)) / (Date.UTC(yil + 1, 0, 1) - Date.UTC(yil, 0, 1)));
  const butce = { yil, durum: bg.butceDurumu, gelir: bg.gelir, toplam: bg.toplam, satir: bg.satir.map((x) => { const h = R2(x.butce * oran); return { ...x, donemButcesi: h, asim: x.butce > 0 && x.gerceklesen > h * 1.1 }; }) };
  const st = (await db.query(`SELECT coalesce(sum(t.tutar_eur), 0)::float8 tutar, count(*)::int adet, avg(t.tarih - f.fatura_tarihi)::float8 gun FROM tahsilat t JOIN musteri_faturasi f ON f.kimlik = t.fatura_ref JOIN dosya d ON d.kimlik = t.dosya_ref
    WHERE d.musteri_turu = 'Sigorta Şirketi' AND t.tarih >= $1 AND t.tarih < $2`, [bas, son])).rows[0];
  const sa = (await db.query(`SELECT coalesce(sum(f.acik_eur), 0)::float8 acik, count(*) FILTER (WHERE $1::date - coalesce(f.vade, f.fatura_tarihi + $2::int) > 0)::int gecen FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref
    WHERE d.musteri_turu = 'Sigorta Şirketi' AND f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND f.fatura_tarihi < $1`, [son, SIGORTA_VADE])).rows[0];
  const sigortaTahsilat = { tahsilEur: R2(st.tutar), tahsilatAdedi: st.adet, ortalamaGun: st.gun === null ? null : R1(st.gun), acikEur: R2(sa.acik), vadeyiGecen: sa.gecen, vadeGun: SIGORTA_VADE };
  const m = (await db.query(`SELECT count(*)::int toplam, count(*) FILTER (WHERE gonderim_zamani IS NOT NULL)::int gonderilen, count(*) FILTER (WHERE gonderim_zamani IS NULL AND gonderim_son < now())::int geciken FROM sigorta_mutabakat_raporu WHERE donem = $1`, [donem])).rows[0];
  const r = (await db.query(`SELECT count(*) FILTER (WHERE statu = 'Reddedildi')::int reddedilen, count(*) FILTER (WHERE statu = 'Süresi Doldu')::int suresi_dolan FROM fiyat_teklifi WHERE karar_zamani >= $1 AND karar_zamani < $2 AND gonderim_zamani IS NOT NULL`, [bas, son])).rows[0];
  const mr = await yonetimRaporu(db, donem);
  // TN-27 (CEO 30.11.2026, öneri kabul): teknik ret = sigorta şirketinin teklifi onaylamaması (Ret) veya kısmen onaylaması (Kısmi Onay); ticari kayıp = yat sahibi
  // veya kurumsal müşterinin teklifi reddetmesi ya da yanıtsız süresinin dolması. Tutarlar KDV hariç onay limiti tutarıdır (EUR).
  const tk = (await db.query(`SELECT count(*) FILTER (WHERE teklif_muhatabi = 'Sigorta Şirketi' AND karar = 'Ret')::int teknik_ret, count(*) FILTER (WHERE teklif_muhatabi = 'Sigorta Şirketi' AND karar = 'Kısmi Onay')::int teknik_kismi,
      coalesce(sum(onay_limit_tutari_eur) FILTER (WHERE teklif_muhatabi = 'Sigorta Şirketi' AND karar = 'Ret'), 0)::float8 teknik_eur,
      count(*) FILTER (WHERE teklif_muhatabi <> 'Sigorta Şirketi' AND (karar = 'Ret' OR statu IN ('Reddedildi', 'Süresi Doldu')))::int ticari,
      coalesce(sum(onay_limit_tutari_eur) FILTER (WHERE teklif_muhatabi <> 'Sigorta Şirketi' AND (karar = 'Ret' OR statu IN ('Reddedildi', 'Süresi Doldu'))), 0)::float8 ticari_eur
    FROM fiyat_teklifi WHERE karar_zamani >= $1 AND karar_zamani < $2 AND gonderim_zamani IS NOT NULL`, [bas, son])).rows[0];
  // TN-27: ücret bandı toplantısı göstergesi: bütçe döneminde (yılda bir) ücret bantlarının gözden geçirilip geçirilmediği; tutar gösterilmez (ücret gizliliği).
  const ub = (await db.query(`SELECT max(zaman) son, count(*)::int bant FROM ucret_bandi`)).rows[0];
  const ucretBandi = { sonGozdenGecirme: ub.son, bantSayisi: ub.bant, buYilYapildi: Boolean(ub.son && new Date(ub.son).getUTCFullYear() === yil), durum: !ub.son ? 'Bant Tanımlı Değil' : new Date(ub.son).getUTCFullYear() === yil ? 'Yapıldı' : 'Bu Yıl Yapılmadı' };
  return {
    donem, teklif: ek.teklif, butce, sigortaTahsilat, mutabakat: m,
    teklifKaybi: { reddedilen: r.reddedilen, suresiDolan: r.suresi_dolan },
    teknikRet: { adet: tk.teknik_ret, kismiOnay: tk.teknik_kismi, tutarEur: R2(tk.teknik_eur) }, ticariKayip: { adet: tk.ticari, tutarEur: R2(tk.ticari_eur) }, ucretBandi,
    maliSonuc: { kesim: mr.kesim, faturalanmamisIs: mr.toplam.wip, tahsilEdilmemis: mr.toplam.tahsil, firmayaOdenmemis: mr.toplam.firma },
  };
}

/** YG-1613: "Tahsilat ve Kapanış" ekranı; teknik kapanıştan sonra mali kapanışı bekleyen dosyalar (hedef 10, uyarı 15 iş günü) ve dönemde kapanan dosyaların ortalaması. */
export async function ticariKapanis(db: Pool, donem: string) {
  const bas = `${donem}-01`; const s = new Date(`${bas}T00:00:00Z`); s.setUTCMonth(s.getUTCMonth() + 1); const son = s.toISOString().slice(0, 10);
  const l = await maliKapanis(db, bas, son);
  const kapanan = l.filter((x) => !x.acik);
  return {
    donem, hedef: ESIK.maliHedef, uyari: ESIK.maliUyari,
    bekleyen: l.filter((x) => x.acik).sort((a, b) => b.isGunu - a.isGunu).map((x) => ({ ...x, durum: x.isGunu > ESIK.maliUyari ? 'Uyarı' : x.isGunu > ESIK.maliHedef ? 'Hedef Aşıldı' : 'Süresinde' })),
    kapanan: { adet: kapanan.length, ortalamaIsGunu: kapanan.length ? R1(kapanan.reduce((a, x) => a + x.isGunu, 0) / kapanan.length) : null },
  };
}

export function ticariEkranYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const gorur = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, GORUR])).rowCount);
  const donemAl = (q: unknown) => { const d = (q as { donem?: string })?.donem; const n = new Date(); return d && /^\d{4}-(0[1-9]|1[0-2])$/.test(d) ? d : new Date(Date.UTC(istanbulYil(n), istanbulAy(n) - 1, 1)).toISOString().slice(0, 7); };
  s.get('/ticari/butce-birim', oturumlu, async (i, y) => { // CEO 11.12.2026: bütçe tablosunda birime tıklayınca ayrıntı
    if (!(await gorur(i.oturum!.kullanici))) return yok(y);
    const q = i.query as { yil?: string; birim?: string }; const yil = Number(q.yil);
    if (!Number.isInteger(yil) || yil < 2020 || yil > 2100 || !q.birim?.trim()) return y.code(400).send({ hata: 'Yıl ve birim zorunludur.' });
    return (await import('./yonetim_takip.js')).butceBirimAyrinti(b.db, yil, q.birim.trim());
  });
  s.get('/ticari/gostergeler', oturumlu, async (i, y) => ((await gorur(i.oturum!.kullanici)) ? ticariGostergeler(b.db, donemAl(i.query)) : yok(y)));
  s.get('/ticari/kapanis', oturumlu, async (i, y) => ((await gorur(i.oturum!.kullanici)) ? ticariKapanis(b.db, donemAl(i.query)) : yok(y)));
}
