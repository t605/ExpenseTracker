import { CURRENCIES, type Currency } from "./currency";
import { parseISODate, todayISO } from "./format";

/**
 * Exchange rates from Frankfurter (https://frankfurter.dev): free, no key, daily rates.
 * We ask once for EUR -> USD and EUR -> ILS and convert any pair through EUR.
 *
 * Conversion is for DISPLAY only. Every expense keeps the amount and currency it was entered in,
 * and converted numbers are never written back.
 */
export const RATES_URL = "https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,ILS";

export const RATES_STORAGE_KEY = "expense-tracker:rates";

export interface Rates {
  /** How many units of each currency one euro buys. EUR is always 1. */
  perEuro: Record<Currency, number>;
  /** The date the rates are for (YYYY-MM-DD). If the sources differ, the oldest one. */
  date: string;
}

export interface CachedRates {
  rates: Rates;
  /** The local day we downloaded them (YYYY-MM-DD). Rates are downloaded at most once a day. */
  fetchedOn: string;
}

function isGoodRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Reads Frankfurter's answer: a list of { date, base, quote, rate }.
 * Returns null for anything unexpected (empty list, missing currency, bad numbers).
 */
export function parseRatesResponse(raw: unknown): Rates | null {
  if (!Array.isArray(raw)) return null;
  const perEuro: Partial<Record<Currency, number>> = { EUR: 1 };
  const dates: string[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (r.base !== "EUR" || typeof r.quote !== "string" || !isGoodRate(r.rate)) continue;
    if (typeof r.date !== "string" || !parseISODate(r.date)) continue;
    const quote = r.quote as Currency;
    if (quote === "EUR" || !(CURRENCIES as readonly string[]).includes(quote)) continue;
    perEuro[quote] = r.rate;
    dates.push(r.date);
  }
  if (!CURRENCIES.every((c) => isGoodRate(perEuro[c]))) return null;
  dates.sort();
  return { perEuro: perEuro as Record<Currency, number>, date: dates[0] };
}

/** Converts whole cents from one currency to another, rounded to whole cents. */
export function convertCents(cents: number, from: Currency, to: Currency, rates: Rates): number {
  if (from === to) return cents;
  return Math.round((cents / rates.perEuro[from]) * rates.perEuro[to]);
}

function sanitizeCached(raw: unknown): CachedRates | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.fetchedOn !== "string" || !parseISODate(c.fetchedOn)) return null;
  const r = c.rates as Record<string, unknown> | undefined;
  if (!r || typeof r !== "object" || typeof r.date !== "string" || !parseISODate(r.date)) return null;
  const p = r.perEuro as Record<string, unknown> | undefined;
  if (!p || typeof p !== "object" || !CURRENCIES.every((cur) => isGoodRate(p[cur]))) return null;
  const perEuro = Object.fromEntries(CURRENCIES.map((cur) => [cur, p[cur] as number])) as Record<Currency, number>;
  return { fetchedOn: c.fetchedOn, rates: { perEuro, date: r.date } };
}

/** The last rates we downloaded, or null when there are none or they are damaged. */
export function loadCachedRates(): CachedRates | null {
  try {
    const text = window.localStorage.getItem(RATES_STORAGE_KEY);
    return text ? sanitizeCached(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

export function saveCachedRates(rates: Rates, now: Date = new Date()): void {
  try {
    const cached: CachedRates = { rates, fetchedOn: todayISO(now) };
    window.localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Storage full or blocked: we simply download again next time.
  }
}

/** True when the saved rates were downloaded today, so there is no need to ask again. */
export function isFreshToday(cached: CachedRates | null, now: Date = new Date()): boolean {
  return cached !== null && cached.fetchedOn === todayISO(now);
}

/** Downloads today's rates. Throws with a plain message when the service cannot be reached or answers oddly. */
export async function fetchRates(fetchImpl: typeof fetch = fetch): Promise<Rates> {
  let response: Response;
  try {
    response = await fetchImpl(RATES_URL, { headers: { Accept: "application/json" } });
  } catch {
    throw new Error("The exchange-rate service could not be reached.");
  }
  if (!response.ok) throw new Error(`The exchange-rate service answered with an error (${response.status}).`);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("The exchange-rate service sent an answer we could not read.");
  }
  const rates = parseRatesResponse(body);
  if (!rates) throw new Error("The exchange-rate service sent no usable rates.");
  return rates;
}

/** How many units of `to` one unit of `from` buys with these rates (both go through EUR, like convertCents). */
export function rateBetween(from: Currency, to: Currency, rates: Rates): number {
  return from === to ? 1 : rates.perEuro[to] / rates.perEuro[from];
}
