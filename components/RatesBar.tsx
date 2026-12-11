"use client";

import { CURRENCIES, CURRENCY_INFO } from "@/lib/currency";
import { rateBetween } from "@/lib/rates";
import { formatDate } from "@/lib/format";
import { useCurrency } from "./CurrencyProvider";
import { useExpenses } from "./ExpensesProvider";

/** One line under the header: which day's rates are used, or what went wrong with them. */
export function RatesBar() {
  const { currency, rates, ratesStatus, ratesError, retryRates } = useCurrency();
  const { notConvertedCount } = useExpenses();

  const retry = (
    <button
      type="button"
      data-testid="rates-retry"
      onClick={retryRates}
      className="rounded-md px-2 py-0.5 font-medium underline hover:bg-amber-100"
    >
      Try again
    </button>
  );

  if (ratesStatus === "loading") {
    return (
      <p data-testid="rates-loading" role="status" className="px-4 py-1.5 text-center text-xs text-slate-500">
        Getting today&apos;s exchange rates...
      </p>
    );
  }

  if (ratesStatus === "none") {
    return (
      <div
        role="alert"
        data-testid="rates-error"
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900"
      >
        <span>
          Exchange rates are not available right now ({ratesError?.replace(/\.$/, "")}). Amounts are shown in the
          currency they were entered in
          {notConvertedCount > 0
            ? `, and ${notConvertedCount} expense${notConvertedCount === 1 ? " is" : "s are"} left out of the ${CURRENCY_INFO[currency].symbol} totals`
            : ""}
          .
        </span>
        {retry}
      </div>
    );
  }

  return (
    <div className="px-4 pt-2 text-center text-xs text-slate-500">
      <span data-testid="rates-date">
        Exchange rates of {rates ? formatDate(rates.date) : ""} (Frankfurter). Amounts are shown in{" "}
        {CURRENCY_INFO[currency].symbol} {currency}.
      </span>
      {rates && (
        <span data-testid="rates-values" className="block">
          {CURRENCIES.filter((c) => c !== currency)
            .map((c) => `1 ${c} = ${rateBetween(c, currency, rates).toFixed(4)} ${currency}`)
            .join(" · ")}
        </span>
      )}
      {ratesStatus === "old" && (
        <div
          role="alert"
          data-testid="rates-error"
          className="mx-auto mt-1 flex max-w-3xl flex-wrap items-center justify-center gap-x-2 rounded-md bg-amber-50 px-3 py-1.5 text-sm text-amber-900"
        >
          <span>
            Today&apos;s rates could not be downloaded ({ratesError?.replace(/\.$/, "")}). Using the last rates we have.
          </span>
          {retry}
        </div>
      )}
    </div>
  );
}
