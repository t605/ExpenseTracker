import type { Currency } from "./currency";
import { convertCents, type Rates } from "./rates";
import type { DisplayExpense, StoredExpense } from "./types";

/**
 * Turns saved expenses into what the screens show, in the chosen currency.
 * The saved records are not changed: each result keeps the original amount and currency.
 * Without rates, expenses in other currencies keep their own amount and are marked `inDisplayCurrency: false`.
 */
export function toDisplayExpenses(
  expenses: StoredExpense[],
  displayCurrency: Currency,
  rates: Rates | null,
): DisplayExpense[] {
  return expenses.map((e) => {
    const same = e.currency === displayCurrency;
    const canConvert = same || rates !== null;
    return {
      ...e,
      originalCents: e.amountCents,
      amountCents:
        canConvert && rates && !same ? convertCents(e.amountCents, e.currency, displayCurrency, rates) : e.amountCents,
      inDisplayCurrency: canConvert,
    };
  });
}
