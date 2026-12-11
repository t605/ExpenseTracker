import type { Currency } from "./currency";

export const CATEGORIES = ["Food", "Transportation", "Entertainment", "Shopping", "Bills", "Other"] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Expense {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Whole cents, so sums never suffer from floating-point errors. */
  amountCents: number;
  category: Category;
  description: string;
  createdAt: string;
}

/** What is saved: the amount exactly as entered, plus the currency it was entered in. */
export interface StoredExpense extends Expense {
  currency: Currency;
}

/**
 * What the screens use. `amountCents` is in the currency chosen at the top of the page when that was
 * possible (`inDisplayCurrency`); otherwise it is the amount as entered. The original is always kept.
 */
export interface DisplayExpense extends Expense {
  /** The currency the expense was entered in. */
  currency: Currency;
  /** The amount as entered, in `currency`. Never changed by conversion. */
  originalCents: number;
  /** False only when no exchange rates are available and the expense is in another currency. */
  inDisplayCurrency: boolean;
}

/** Raw form values: everything is a string until validated. */
export interface ExpenseFormValues {
  date: string;
  amount: string;
  category: string;
  description: string;
}

export interface ExpenseFilters {
  search: string;
  category: Category | "All";
  from: string;
  to: string;
}

export type SortKey = "newest" | "oldest" | "highest" | "lowest";

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}
