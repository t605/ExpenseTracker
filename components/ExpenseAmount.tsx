"use client";

import type { DisplayExpense } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { useCurrency } from "./CurrencyProvider";

/**
 * The amount in the chosen currency, with the amount as entered underneath when it was in another currency.
 * Without rates, the amount as entered is the only one shown.
 */
export function ExpenseAmount({ expense }: { expense: DisplayExpense }) {
  const { currency, formatMoney } = useCurrency();
  const converted = expense.inDisplayCurrency && expense.currency !== currency;
  return (
    <span className="flex flex-col items-end">
      <span data-testid="expense-amount" className="text-sm font-semibold tabular-nums text-slate-900">
        {expense.inDisplayCurrency
          ? formatMoney(expense.amountCents)
          : formatCurrency(expense.originalCents, expense.currency)}
      </span>
      {converted && (
        <span data-testid="expense-original-amount" className="text-xs tabular-nums text-slate-500">
          {formatCurrency(expense.originalCents, expense.currency)} entered
        </span>
      )}
      {!expense.inDisplayCurrency && (
        <span data-testid="expense-not-converted" className="text-xs text-amber-700">
          not converted
        </span>
      )}
    </span>
  );
}
