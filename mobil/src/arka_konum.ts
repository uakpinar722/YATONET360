// YG-1658: acil durumda ekran kapalıyken konumun 10 dakikada bir gönderimi. Görev uygulama açılışında tanımlanır; belirteç talebe ve kullanıcıya bağlıdır (48 saat).
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';

export const ACIL_KONUM_GOREVI = 'yatonet360-acil-konum';
const BELIRTEC = 'yatonet360.acil.belirtec';
const WEB = process.env.EXPO_PUBLIC_YATONET_WEB ?? '';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(ACIL_KONUM_GOREVI, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const belirtec = await SecureStore.getItemAsync(BELIRTEC); const k = data.locations[data.locations.length - 1]!;
  if (!belirtec) { await acilKonumDurdur(); return; }
  try {
    const r = await fetch(`${WEB}/api/portal/acil-konum-arka`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify({ belirtec, enlem: k.coords.latitude, boylam: k.coords.longitude }) });
    if (r.status === 401 || (r.ok && (await r.json()).durdu)) await acilKonumDurdur(); // nöbetçi, kullanıcı veya sahaya varışla durduruldu
  } catch { /* bağlantı yoksa bir sonraki konumda yeniden denenir */ }
});

/** Ön planda konum izni verilmişse arka plan izni istenir; verilmezse sayfa açıkken gönderim (web) sürer. */
export async function acilKonumBaslat(belirtec: string): Promise<boolean> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted || !(await Location.requestBackgroundPermissionsAsync()).granted) return false;
  await SecureStore.setItemAsync(BELIRTEC, belirtec, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  await Location.startLocationUpdatesAsync(ACIL_KONUM_GOREVI, { accuracy: Location.Accuracy.High, timeInterval: 600_000, distanceInterval: 0, deferredUpdatesInterval: 600_000, showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: 'YATONET 360', notificationBody: 'Acil durum konumunuz iletiliyor.' } });
  return true;
}

export async function acilKonumDurdur(): Promise<void> {
  await SecureStore.deleteItemAsync(BELIRTEC).catch(() => {});
  if (await Location.hasStartedLocationUpdatesAsync(ACIL_KONUM_GOREVI).catch(() => false)) await Location.stopLocationUpdatesAsync(ACIL_KONUM_GOREVI);
}
