import { isCategory, type Expense, type StoredExpense } from "./types";
import { parseISODate } from "./format";
import { isCurrency } from "./currency";

/** v2: every expense carries the currency it was entered in. */
export const STORAGE_KEY = "expense-tracker:v2";

/** Older saves without a currency. They are demo data and are removed, not converted. */
export const LEGACY_STORAGE_KEYS = ["expense-tracker:v1"];

/** Keeps only well-formed records, so one damaged entry cannot break the app. */
export function sanitizeExpenses(raw: unknown): Expense[] {
  if (!Array.isArray(raw)) return [];
  const out: Expense[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    if (
      typeof e.id === "string" &&
      typeof e.date === "string" &&
      parseISODate(e.date) &&
      typeof e.amountCents === "number" &&
      Number.isInteger(e.amountCents) &&
      e.amountCents > 0 &&
      isCategory(e.category) &&
      typeof e.description === "string"
    ) {
      out.push({
        id: e.id,
        date: e.date,
        amountCents: e.amountCents,
        category: e.category,
        description: e.description,
        createdAt: typeof e.createdAt === "string" ? e.createdAt : new Date(0).toISOString(),
      });
    }
  }
  return out;
}

/** Like sanitizeExpenses, but also requires a known currency on every record. */
export function sanitizeStoredExpenses(raw: unknown): StoredExpense[] {
  if (!Array.isArray(raw)) return [];
  const good = new Map(sanitizeExpenses(raw).map((e) => [e.id, e]));
  const out: StoredExpense[] = [];
  for (const item of raw) {
    const e = item as Record<string, unknown> | null;
    if (!e || typeof e !== "object" || typeof e.id !== "string") continue;
    const base = good.get(e.id);
    if (base && isCurrency(e.currency)) out.push({ ...base, currency: e.currency });
  }
  return out;
}

export interface LoadResult {
  expenses: StoredExpense[];
  /** True when old saved data (from before currencies were stored) was found and removed. */
  removedOldData: boolean;
}

/**
 * Reads saved expenses. Old saves without currencies are deleted once; the caller shows one message about it.
 * Throws when storage cannot be read at all.
 */
export function loadExpenses(): LoadResult {
  let removedOldData = false;
  for (const key of LEGACY_STORAGE_KEYS) {
    if (window.localStorage.getItem(key) !== null) {
      window.localStorage.removeItem(key);
      removedOldData = true;
    }
  }
  const text = window.localStorage.getItem(STORAGE_KEY);
  return { expenses: text ? sanitizeStoredExpenses(JSON.parse(text)) : [], removedOldData };
}

export function saveExpenses(expenses: StoredExpense[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
