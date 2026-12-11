"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_CURRENCY, loadCurrency, saveCurrency, type Currency } from "@/lib/currency";
import { formatCurrency } from "@/lib/format";
import { fetchRates, isFreshToday, loadCachedRates, saveCachedRates, type Rates } from "@/lib/rates";

/**
 * loading: first download in progress and nothing saved yet
 * ready:   rates are today's (downloaded today)
 * old:     today's download failed, the last downloaded rates are used
 * none:    no rates at all (download failed and nothing saved)
 */
export type RatesStatus = "loading" | "ready" | "old" | "none";

interface CurrencyValue {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  /** Cents -> "₪1,234.50" in the chosen currency. */
  formatMoney: (cents: number) => string;
  /** Exchange rates, or null when none are available. */
  rates: Rates | null;
  ratesStatus: RatesStatus;
  /** Plain-language reason when today's download failed. */
  ratesError: string | null;
  /** Tries the download again. */
  retryRates: () => void;
}

const CurrencyContext = createContext<CurrencyValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>(DEFAULT_CURRENCY);
  const [rates, setRates] = useState<Rates | null>(null);
  const [ratesStatus, setRatesStatus] = useState<RatesStatus>("loading");
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Read after mount (the server render cannot know the saved choice). Nothing is written here,
  // only when the user picks a currency, so a failed read can never overwrite the saved value.
  useEffect(() => {
    setCurrencyState(loadCurrency());
  }, []);

  // Rates: use today's saved rates if we have them; otherwise download, falling back to the last saved ones.
  useEffect(() => {
    let cancelled = false;
    const cached = loadCachedRates();
    if (cached) setRates(cached.rates);
    if (isFreshToday(cached) && attempt === 0) {
      setRatesStatus("ready");
      setRatesError(null);
      return;
    }
    if (!cached) setRatesStatus("loading");
    fetchRates()
      .then((fresh) => {
        if (cancelled) return;
        saveCachedRates(fresh);
        setRates(fresh);
        setRatesStatus("ready");
        setRatesError(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setRatesError(e instanceof Error ? e.message : "The exchange rates could not be downloaded.");
        setRatesStatus(cached ? "old" : "none");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    saveCurrency(next);
  }, []);

  const retryRates = useCallback(() => setAttempt((n) => n + 1), []);

  const value = useMemo<CurrencyValue>(
    () => ({
      currency,
      setCurrency,
      formatMoney: (cents) => formatCurrency(cents, currency),
      rates,
      ratesStatus,
      ratesError,
      retryRates,
    }),
    [currency, setCurrency, rates, ratesStatus, ratesError, retryRates],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside <CurrencyProvider>");
  return ctx;
}
