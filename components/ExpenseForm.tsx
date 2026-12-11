"use client";

import { useState } from "react";
import { CATEGORIES, type DisplayExpense, type ExpenseFormValues } from "@/lib/types";
import { centsToInputValue, todayISO } from "@/lib/format";
import { CURRENCIES, CURRENCY_INFO, isCurrency, type Currency } from "@/lib/currency";
import { useCurrency } from "./CurrencyProvider";
import type { ExpenseInput } from "./ExpensesProvider";
import { MAX_DESCRIPTION, validateExpense, type FormErrors } from "@/lib/validation";

interface ExpenseFormProps {
  /** When editing: the expense, whose original amount and currency are shown (never a converted one). */
  initial?: DisplayExpense;
  onSubmit: (value: ExpenseInput) => void;
  onCancel: () => void;
}

/** Look shared by every field; the width is added per field (a full-width class here would beat w-28 on the currency box). */
const baseClass =
  "block rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";
const inputClass = `mt-1 w-full ${baseClass}`;

export function ExpenseForm({ initial, onSubmit, onCancel }: ExpenseFormProps) {
  const { currency: displayCurrency } = useCurrency();
  // A new expense starts in the currency shown at the top; an edited one keeps its own.
  const [currency, setCurrency] = useState<Currency>(() => initial?.currency ?? displayCurrency);
  const [values, setValues] = useState<ExpenseFormValues>(() => ({
    date: initial?.date ?? todayISO(),
    amount: initial ? centsToInputValue(initial.originalCents) : "",
    category: initial?.category ?? "",
    description: initial?.description ?? "",
  }));
  const [errors, setErrors] = useState<FormErrors>({});

  function set<K extends keyof ExpenseFormValues>(key: K, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const result = validateExpense(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    onSubmit({ ...result.value, currency });
  }

  /** `layout` replaces the default full width, e.g. for the amount box that shares its row with the currency. */
  function field(key: keyof ExpenseFormValues, layout?: string) {
    return {
      "aria-invalid": errors[key] ? true : undefined,
      "aria-describedby": errors[key] ? `${key}-error` : undefined,
      className: `${layout ? `${baseClass} ${layout}` : inputClass} ${errors[key] ? "border-red-400" : "border-slate-300"}`,
    } as const;
  }

  function error(key: keyof ExpenseFormValues) {
    return errors[key] ? (
      <p id={`${key}-error`} className="mt-1 text-xs text-red-600">
        {errors[key]}
      </p>
    ) : null;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" data-testid="expense-form">
      <div>
        <label htmlFor="amount" className="block text-sm font-medium text-slate-700">
          Amount ({CURRENCY_INFO[currency].symbol})
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="amount"
            data-testid="expense-amount-input"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set("amount", e.target.value)}
            {...field("amount", "min-w-0 flex-1 text-base")}
          />
          <select
            id="expense-currency"
            aria-label="Currency of this expense"
            data-testid="expense-currency"
            value={currency}
            onChange={(e) => {
              if (isCurrency(e.target.value)) setCurrency(e.target.value);
            }}
            className={`${baseClass} w-28 flex-none border-slate-300`}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_INFO[c].symbol} {c}
              </option>
            ))}
          </select>
        </div>
        {error("amount")}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="date" className="block text-sm font-medium text-slate-700">
            Date
          </label>
          <input
            id="date"
            data-testid="expense-date"
            type="date"
            value={values.date}
            onChange={(e) => set("date", e.target.value)}
            {...field("date")}
          />
          {error("date")}
        </div>
        <div className="min-w-0">
          <label htmlFor="category" className="block text-sm font-medium text-slate-700">
            Category
          </label>
          <select
            id="category"
            data-testid="expense-category"
            value={values.category}
            onChange={(e) => set("category", e.target.value)}
            {...field("category")}
          >
            <option value="">Choose a category...</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {error("category")}
        </div>
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-slate-700">
          Description
        </label>
        <input
          id="description"
          data-testid="expense-description"
          type="text"
          maxLength={MAX_DESCRIPTION + 20}
          placeholder="e.g. Lunch with Dana"
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          {...field("description")}
        />
        {error("description")}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          data-testid="expense-form-cancel"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="expense-form-submit"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          {initial ? "Save changes" : "Add expense"}
        </button>
      </div>
    </form>
  );
}
