"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DisplayExpense, StoredExpense } from "@/lib/types";
import type { ValidExpense } from "@/lib/validation";
import type { Currency } from "@/lib/currency";
import { loadExpenses, newId, saveExpenses } from "@/lib/storage";
import { toDisplayExpenses } from "@/lib/display";
import { useCurrency } from "./CurrencyProvider";

/** A checked form value plus the currency it was entered in. */
export type ExpenseInput = ValidExpense & { currency: Currency };

interface ExpensesContextValue {
  /**
   * Expenses that can be counted in the chosen currency (converted where needed).
   * Use these for totals, charts and reports.
   */
  expenses: DisplayExpense[];
  /** Every expense, for lists. Some may still be in their own currency when no rates are available. */
  allExpenses: DisplayExpense[];
  /** How many expenses are left out of totals because they could not be converted. */
  notConvertedCount: number;
  /** False until localStorage has been read in the browser. */
  loaded: boolean;
  /** Set when localStorage could not be read or written. */
  storageError: string | null;
  /** True when old data (saved before currencies were stored) was removed on this start. */
  oldDataRemoved: boolean;
  dismissOldDataNotice: () => void;
  addExpense: (value: ExpenseInput) => void;
  updateExpense: (id: string, value: ExpenseInput) => void;
  deleteExpense: (id: string) => void;
}

const ExpensesContext = createContext<ExpensesContextValue | null>(null);

export function ExpensesProvider({ children }: { children: React.ReactNode }) {
  const { currency, rates } = useCurrency();
  // The saved records: amounts exactly as entered. Conversion never writes into these.
  const [records, setRecords] = useState<StoredExpense[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [oldDataRemoved, setOldDataRemoved] = useState(false);
  // Never write back before the first read, or we would wipe saved data with [].
  const readOk = useRef(false);

  useEffect(() => {
    try {
      const result = loadExpenses();
      setRecords(result.expenses);
      setOldDataRemoved(result.removedOldData);
      readOk.current = true;
    } catch {
      setStorageError("Your saved expenses could not be read. New expenses will not be saved until this is fixed.");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || !readOk.current) return;
    try {
      saveExpenses(records);
      setStorageError(null);
    } catch {
      setStorageError("Could not save to this browser (storage may be full or blocked).");
    }
  }, [records, loaded]);

  const addExpense = useCallback((value: ExpenseInput) => {
    const expense: StoredExpense = { ...value, id: newId(), createdAt: new Date().toISOString() };
    setRecords((prev) => [expense, ...prev]);
  }, []);

  const updateExpense = useCallback((id: string, value: ExpenseInput) => {
    setRecords((prev) => prev.map((e) => (e.id === id ? { ...e, ...value } : e)));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setRecords((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const dismissOldDataNotice = useCallback(() => setOldDataRemoved(false), []);

  const allExpenses = useMemo(() => toDisplayExpenses(records, currency, rates), [records, currency, rates]);
  const expenses = useMemo(() => allExpenses.filter((e) => e.inDisplayCurrency), [allExpenses]);

  const value = useMemo(
    () => ({
      expenses,
      allExpenses,
      notConvertedCount: allExpenses.length - expenses.length,
      loaded,
      storageError,
      oldDataRemoved,
      dismissOldDataNotice,
      addExpense,
      updateExpense,
      deleteExpense,
    }),
    [
      expenses,
      allExpenses,
      loaded,
      storageError,
      oldDataRemoved,
      dismissOldDataNotice,
      addExpense,
      updateExpense,
      deleteExpense,
    ],
  );

  return <ExpensesContext.Provider value={value}>{children}</ExpensesContext.Provider>;
}

export function useExpenses(): ExpensesContextValue {
  const ctx = useContext(ExpensesContext);
  if (!ctx) throw new Error("useExpenses must be used inside <ExpensesProvider>");
  return ctx;
}
