// YG-487: tek kod tabanı (iOS, Android). Ekranlar web uygulamasından gelir; çevrimdışı kuyruk, güvenli saklama, bildirim ve izinler yereldedir.
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';
import { useShareIntent } from 'expo-share-intent';
import * as Location from 'expo-location';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, SafeAreaView, StatusBar, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as SecureStore from 'expo-secure-store';
import { acilKonumBaslat, acilKonumDurdur } from './src/arka_konum';
import { CevrimdisiKuyruk, type Gonderici } from './src/cevrimdisi';
import { sifreliDepoAc, yerelVeriyiSil } from './src/depo';
import { biyometrikAyarla, Kilit, SurumKontrolu } from './src/koruma';

const WEB = process.env.EXPO_PUBLIC_YATONET_WEB ?? '';
/** DNT-10: köprü mesajları ve WebView gezintisi yalnız bu kökene açıktır; sayfadaki dış bağlantı uygulama içinde değil sistem tarayıcısında açılır. */
const KOKEN = (() => { try { return new URL(WEB).origin; } catch { return ''; } })();
const bizden = (u: string | undefined) => Boolean(KOKEN && u && (u === KOKEN || u.startsWith(`${KOKEN}/`)));
/** YG-501: telefonun paylaş menüsünden gelen fotoğraf, belge ve WhatsApp sohbet dökümü (.txt) web ekranına verilir; kullanıcı yalnız dosyayı seçer (iki dokunuş). */
const PAYLASIM_AZAMI = 25 * 1024 * 1024;
/** Web sayfası oturum çereziyle eşitleme ister; sonuç React Native'e döner. */
/** YG-494: kuyruktaki fotoğraf (yol @belge?...) web oturumuyla belge yüklemesine gider. */
const belgeJs = (id: string, sorgu: string, tip: string, veri: string) => `(async()=>{try{const b=Uint8Array.from(atob(${JSON.stringify(veri)}),c=>c.charCodeAt(0));const r=await fetch('/api/belge/yukle?'+${JSON.stringify(sorgu)},{method:'POST',credentials:'include',headers:{'content-type':${JSON.stringify(tip)},'x-yatonet':'1'},body:b});const j=await r.json().catch(()=>({}));window.ReactNativeWebView.postMessage(JSON.stringify({tur:'esitleme',id:${JSON.stringify(id)},ok:true,j:{sonuc:[{kimlik:${JSON.stringify(id)},durum:r.ok?'Uygulandı':'Reddedildi',hata:j.hata}]}}));}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({tur:'esitleme',id:${JSON.stringify(id)},ok:false}));}})();true;`;
const BILDIRIM_BELIRTECI = 'yatonet360.bildirim.belirtec';
const gonderJs = (id: string, g: unknown) => `fetch('/api/mobil/esitle',{method:'POST',credentials:'include',headers:{'content-type':'application/json','x-yatonet':'1'},body:${JSON.stringify(JSON.stringify({ kayitlar: g }))}}).then(r=>r.json().then(j=>({ok:r.ok,j}))).then(s=>window.ReactNativeWebView.postMessage(JSON.stringify({tur:'esitleme',id,...s}))).catch(()=>window.ReactNativeWebView.postMessage(JSON.stringify({tur:'esitleme',id,ok:false})));true;`.replace(/\bid\b(?=,\.\.\.s|,ok)/g, `id:'${id}'`);

export default function App() {
  const web = useRef<WebView>(null); const kuyruk = useRef<CevrimdisiKuyruk | null>(null); const bekleyen = useRef(new Map<string, (x: { ok: boolean; j?: { sonuc?: never } }) => void>());
  const [cevrimici, setCevrimici] = useState(true); const [sayi, setSayi] = useState(0); const [yuklendi, setYuklendi] = useState(false);
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({ resetOnBackground: true });

  useEffect(() => {
    if (!hasShareIntent || !yuklendi || !shareIntent.files?.length) return;
    void (async () => {
      const dosyalar: { ad: string; tur: string; veri: string }[] = []; let toplam = 0;
      for (const f of shareIntent.files!) {
        toplam += f.size ?? 0;
        if (toplam > PAYLASIM_AZAMI) { Alert.alert('Paylaşım', 'Paylaşılan dosyalar 25 MB sınırını aşıyor; daha az dosya seçiniz.'); break; }
        dosyalar.push({ ad: f.fileName, tur: f.mimeType, veri: await FileSystem.readAsStringAsync(f.path, { encoding: FileSystem.EncodingType.Base64 }) });
      }
      if (dosyalar.length) web.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('yatonet-paylasim',{detail:${JSON.stringify(dosyalar)}}));true;`);
      resetShareIntent();
    })();
  }, [hasShareIntent, yuklendi]);

  useEffect(() => {
    void (async () => {
      const tek: Gonderici = (kayitlar) => new Promise((coz, red) => {
        const id = Crypto.randomUUID(); bekleyen.current.set(id, (x) => (x.ok && x.j?.sonuc ? coz(x.j.sonuc) : red(new Error('bağlantı'))));
        const b = kayitlar[0]; const f = b?.yol.startsWith('@belge?') ? (b.govde as { tip: string; veri: string }) : null;
        if (b && f) { bekleyen.current.set(id, (x) => (x.ok && x.j?.sonuc ? coz((x.j.sonuc as { durum: never; hata?: string }[]).map((s) => ({ ...s, kimlik: b.kimlik }))) : red(new Error('bağlantı')))); web.current?.injectJavaScript(belgeJs(id, b.yol.slice(7), f.tip, f.veri)); }
        else web.current?.injectJavaScript(gonderJs(id, kayitlar));
      });
      // Fotoğraflar tek tek, diğer kayıtlar topluca eşitlenir.
      const gonder: Gonderici = async (kayitlar) => {
        const sonuc = []; const fotolar = kayitlar.filter((k) => k.yol.startsWith('@belge?')); const digerleri = kayitlar.filter((k) => !k.yol.startsWith('@belge?'));
        if (digerleri.length) sonuc.push(...(await tek(digerleri)));
        for (const f of fotolar) sonuc.push(...(await tek([f])));
        return sonuc;
      };
      kuyruk.current = new CevrimdisiKuyruk(await sifreliDepoAc(), gonder, () => Crypto.randomUUID());
      setSayi(await kuyruk.current.bekleyenSayisi());
    })();
    const t = setInterval(() => { void (async () => {
      const n = await Network.getNetworkStateAsync(); const acik = Boolean(n.isInternetReachable); setCevrimici(acik);
      // YG-1198: kayıp veya iptal edilen cihazda kuyruk ve anahtar silinir.
      const bl = acik ? await SecureStore.getItemAsync(BILDIRIM_BELIRTECI) : null;
      if (bl && WEB) { const d = await fetch(`${WEB}/api/mobil/cihaz-durumu?belirtec=${encodeURIComponent(bl)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (d?.sil) { await sil(); return; } }
      // YG-496: web tarafındaki parçalı yükleme Wi-Fi beklemesi için ağ türünü bilir.
      const ag = !acik ? 'Yok' : n.type === Network.NetworkStateType.WIFI || n.type === Network.NetworkStateType.ETHERNET ? 'Wi-Fi' : n.type === Network.NetworkStateType.CELLULAR ? 'Mobil Veri' : 'Bilinmiyor';
      web.current?.injectJavaScript(`window.__yatonetAg=${JSON.stringify(ag)};true;`);
      if (!acik || !kuyruk.current) return;
      await kuyruk.current.esitle(); setSayi(await kuyruk.current.bekleyenSayisi());
      const s = await kuyruk.current.sorunlular();
      const ilk = s[0];
      if (ilk) { Alert.alert('Eşitleme Uyarısı', ilk.hata ?? 'Kaydınız işlenemedi.'); await kuyruk.current.vazgec(ilk.kimlik); }
    })(); }, 15_000);
    return () => clearInterval(t);
  }, []);

  /** YG-1198: çıkış, cihaz kaybı veya iptalde yerel kuyruk, anahtar, bildirim belirteci ve acil konum gönderimi silinir. */
  const sil = async () => {
    await acilKonumDurdur(); await yerelVeriyiSil(); await SecureStore.deleteItemAsync(BILDIRIM_BELIRTECI).catch(() => {});
    kuyruk.current = new CevrimdisiKuyruk(await sifreliDepoAc(), (k) => Promise.reject(new Error(String(k.length))), () => Crypto.randomUUID()); setSayi(0);
  };
  const mesaj = async (e: WebViewMessageEvent) => {
    if (!bizden(e.nativeEvent.url)) return; // DNT-10
    let ham: unknown; try { ham = JSON.parse(e.nativeEvent.data); } catch { return; }
    const m = ham as { tur: string; id?: string; ok?: boolean; j?: never; yol?: string; govde?: unknown; temelZaman?: string; dosya?: string; ac?: boolean; belirtec?: string; sorgu?: string; tip?: string; veri?: string };
    if (m.tur === 'cikis') { await sil(); return; }
    if (m.tur === 'biyometrik') { Alert.alert('Biyometrik Açılış', await biyometrikAyarla(Boolean(m.ac))); return; } // YG-505
    if (m.tur === 'acil-konum-basla' && m.belirtec) { await acilKonumBaslat(m.belirtec); return; } // YG-1658
    if (m.tur === 'acil-konum-durdur') { await acilKonumDurdur(); return; }
    if (m.tur === 'foto-kuyruk' && m.sorgu && m.veri && kuyruk.current) { await kuyruk.current.ekle(`@belge?${m.sorgu}`, { tip: m.tip ?? 'image/jpeg', veri: m.veri }); setSayi(await kuyruk.current.bekleyenSayisi()); return; } // YG-494
    if (m.tur === 'esitleme' && m.id) { bekleyen.current.get(m.id)?.({ ok: Boolean(m.ok), j: m.j }); bekleyen.current.delete(m.id); }
    if (m.tur === 'kuyruk' && m.yol && kuyruk.current) { await kuyruk.current.ekle(m.yol, m.govde, m.temelZaman); setSayi(await kuyruk.current.bekleyenSayisi()); }
    if (m.tur === 'bildirim-kaydi') { // YG-498
      const izin = await Notifications.requestPermissionsAsync(); if (!izin.granted) return;
      const b = (await Notifications.getDevicePushTokenAsync()).data as string; await SecureStore.setItemAsync(BILDIRIM_BELIRTECI, b);
      web.current?.injectJavaScript(`fetch('/api/mobil/cihaz',{method:'POST',credentials:'include',headers:{'content-type':'application/json','x-yatonet':'1'},body:${JSON.stringify(JSON.stringify({ platform: Platform.OS === 'ios' ? 'iOS' : 'Android', belirtec: b }))}});true;`);
    }
    if (m.tur === 'konum' && m.dosya) { // YG-500: izin isteği web tarafında aydınlatmayla gösterildikten sonra gelir.
      const izin = await Location.requestForegroundPermissionsAsync(); if (!izin.granted) return;
      const k = await Location.getCurrentPositionAsync({}); web.current?.injectJavaScript(`fetch('/api/mobil/saha-konum',{method:'POST',credentials:'include',headers:{'content-type':'application/json','x-yatonet':'1'},body:${JSON.stringify(JSON.stringify({ dosya: m.dosya, enlem: k.coords.latitude, boylam: k.coords.longitude }))}});true;`);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <StatusBar barStyle="dark-content" />
      {(!cevrimici || sayi > 0) && <View style={{ padding: 8, backgroundColor: '#fff3cd' }}><Text style={{ textAlign: 'center' }}>{cevrimici ? `Eşitleniyor: ${sayi} kayıt` : `Çevrimdışı: ${sayi} kayıt bekliyor`}</Text></View>}
      <SurumKontrolu web={WEB}><Kilit>
        <WebView ref={web} source={{ uri: WEB }} sharedCookiesEnabled domStorageEnabled geolocationEnabled onLoadEnd={() => setYuklendi(true)} onMessage={(e) => void mesaj(e)}
          onShouldStartLoadWithRequest={(r) => { if (!KOKEN || bizden(r.url) || r.url.startsWith('blob:') || r.url === 'about:blank') return true; if (/^(https?|mailto|tel):/i.test(r.url)) void Linking.openURL(r.url); return false; }} />
      </Kilit></SurumKontrolu>
    </SafeAreaView>
  );
}
