"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DisplayExpense, StoredExpense } from "@/lib/types";
import type { ValidExpense } from "@/lib/validation";
import type { Currency } from "@/lib/currency";
import { loadExpenses, newId, saveExpenses } from "@/lib/storage";
import { toDisplayExpenses } from "@/lib/display";
import { useCurrency } from "./CurrencyProvider";
import { useAuth } from "./AuthProvider";
import { getFirebase } from "@/lib/firebase/client";
import { deleteExpenseDoc, saveExpenseDoc, saveExpenseDocs, subscribeToExpenses } from "@/lib/firebase/expenses";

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
  /** False until the expenses have been read (from this browser, or from Firestore after signing in). */
  loaded: boolean;
  /** Where the expenses live: this browser only, or the signed-in user's Firestore folder. */
  source: "browser" | "cloud";
  /** Set when the expenses could not be read or saved. */
  storageError: string | null;
  /** True when old data (saved before currencies were stored) was removed on this start. */
  oldDataRemoved: boolean;
  dismissOldDataNotice: () => void;
  addExpense: (value: ExpenseInput) => void;
  updateExpense: (id: string, value: ExpenseInput) => void;
  deleteExpense: (id: string) => void;
  /** The saved records exactly as entered (original amount and currency), for the JSON backup. */
  savedExpenses: StoredExpense[];
  /** Adds records from a JSON backup. Ones whose id is already saved are skipped. Rejects when saving fails. */
  importExpenses: (expenses: StoredExpense[]) => Promise<void>;
}

const ExpensesContext = createContext<ExpensesContextValue | null>(null);

export function ExpensesProvider({ children }: { children: React.ReactNode }) {
  const { currency, rates } = useCurrency();
  const { status, user } = useAuth();
  const local = status === "local";
  const uid = status === "signedIn" ? (user?.uid ?? null) : null;
  // The saved records: amounts exactly as entered. Conversion never writes into these.
  const [records, setRecords] = useState<StoredExpense[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [oldDataRemoved, setOldDataRemoved] = useState(false);
  // Never write back before the first read, or we would wipe saved data with [].
  const readOk = useRef(false);
  // The latest records, for updates written to Firestore (they need the whole record).
  const recordsRef = useRef(records);
  recordsRef.current = records;

  // Browser mode (Firebase not set up): read localStorage once.
  useEffect(() => {
    if (!local) return;
    try {
      const result = loadExpenses();
      setRecords(result.expenses);
      setOldDataRemoved(result.removedOldData);
      readOk.current = true;
    } catch {
      setStorageError("Your saved expenses could not be read. New expenses will not be saved until this is fixed.");
    }
    setLoaded(true);
  }, [local]);

  useEffect(() => {
    if (!local || !loaded || !readOk.current) return;
    try {
      saveExpenses(records);
      setStorageError(null);
    } catch {
      setStorageError("Could not save to this browser (storage may be full or blocked).");
    }
  }, [records, loaded, local]);

  // Cloud mode: follow the signed-in user's expenses in Firestore. Signing out clears them from the screen.
  useEffect(() => {
    if (!uid) return;
    const fb = getFirebase();
    if (!fb) return;
    setLoaded(false);
    const unsubscribe = subscribeToExpenses(
      fb.db,
      uid,
      (list) => {
        setRecords(list);
        setStorageError(null);
        setLoaded(true);
      },
      () => {
        setStorageError("Your expenses could not be loaded from the cloud. Check the connection and reload the page.");
        setLoaded(true);
      },
    );
    return () => {
      unsubscribe();
      setRecords([]);
      setLoaded(false);
    };
  }, [uid]);

  /** Runs a Firestore write; the screen updates at once through the listener, errors become a banner. */
  const writeCloud = useCallback(
    (write: (db: NonNullable<ReturnType<typeof getFirebase>>["db"], uid: string) => Promise<void>) => {
      const fb = getFirebase();
      if (!fb || !uid) return;
      write(fb.db, uid).catch(() =>
        setStorageError("The last change could not be saved to the cloud. Check the connection and try again."),
      );
    },
    [uid],
  );

  const addExpense = useCallback(
    (value: ExpenseInput) => {
      const expense: StoredExpense = { ...value, id: newId(), createdAt: new Date().toISOString() };
      if (local) setRecords((prev) => [expense, ...prev]);
      else writeCloud((db, id) => saveExpenseDoc(db, id, expense));
    },
    [local, writeCloud],
  );

  const updateExpense = useCallback(
    (id: string, value: ExpenseInput) => {
      if (local) {
        setRecords((prev) => prev.map((e) => (e.id === id ? { ...e, ...value } : e)));
        return;
      }
      const current = recordsRef.current.find((e) => e.id === id);
      if (current) writeCloud((db, u) => saveExpenseDoc(db, u, { ...current, ...value }));
    },
    [local, writeCloud],
  );

  const deleteExpense = useCallback(
    (id: string) => {
      if (local) setRecords((prev) => prev.filter((e) => e.id !== id));
      else writeCloud((db, u) => deleteExpenseDoc(db, u, id));
    },
    [local, writeCloud],
  );

  const importExpenses = useCallback(
    async (incoming: StoredExpense[]) => {
      const known = new Set(recordsRef.current.map((e) => e.id));
      const fresh = incoming.filter((e) => !known.has(e.id));
      if (fresh.length === 0) return;
      if (local) {
        setRecords((prev) => {
          const ids = new Set(prev.map((e) => e.id));
          return [...fresh.filter((e) => !ids.has(e.id)), ...prev];
        });
        return;
      }
      const fb = getFirebase();
      if (!fb || !uid) throw new Error("Not signed in");
      await saveExpenseDocs(fb.db, uid, fresh);
    },
    [local, uid],
  );

  const dismissOldDataNotice = useCallback(() => setOldDataRemoved(false), []);

  const allExpenses = useMemo(() => toDisplayExpenses(records, currency, rates), [records, currency, rates]);
  const expenses = useMemo(() => allExpenses.filter((e) => e.inDisplayCurrency), [allExpenses]);

  const value = useMemo(
    () => ({
      expenses,
      allExpenses,
      notConvertedCount: allExpenses.length - expenses.length,
      loaded,
      source: local ? ("browser" as const) : ("cloud" as const),
      storageError,
      oldDataRemoved,
      dismissOldDataNotice,
      addExpense,
      updateExpense,
      deleteExpense,
      savedExpenses: records,
      importExpenses,
    }),
    [
      records,
      importExpenses,
      local,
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
