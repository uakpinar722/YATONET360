import type { PoolClient } from 'pg';

export type KapanisIsleyici = (c: PoolClient, kart: { kimlik?: string; nesne_kimligi: string | null; ozet: string | null }, karar: string, yapan: string, /** SDL-M2: kartta zorunlu alanlar (ör. banka geri arama teyidi); karar ucunun gövdesinden gelir. */ alanlar?: Record<string, unknown>) => Promise<void>;
export const KAPANIS = new Map<string, KapanisIsleyici>();
/** Modül, kendi kart türünün kararını aynı veritabanı işleminde kendi kaydına işler (YG-1143, YG-1145). */
export function kapanisKaydet(tur: string, f: KapanisIsleyici) { KAPANIS.set(tur, f); }
