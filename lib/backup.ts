import { isCategory, type StoredExpense } from "./types";
import { isCurrency } from "./currency";
import { parseISODate } from "./format";
import { MAX_CENTS, MAX_DESCRIPTION } from "./validation";

/**
 * JSON backup (stage 4a). The file holds every saved expense exactly as entered (amount and currency of
 * entry), so importing it gives back the same records. Shape:
 *
 *   { "app": "expense-tracker", "version": 1, "exportedAt": "...", "expenses": [ StoredExpense, ... ] }
 */
export const BACKUP_APP = "expense-tracker";
export const BACKUP_VERSION = 1;
/** Bigger files are refused before reading, so a wrong file cannot freeze the page. */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const MAX_BACKUP_EXPENSES = 10_000;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  expenses: StoredExpense[];
}

export function buildBackup(expenses: StoredExpense[], now: Date = new Date()): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    expenses: expenses.map(({ id, date, amountCents, currency, category, description, createdAt }) => ({
      id,
      date,
      amountCents,
      currency,
      category,
      description,
      createdAt,
    })),
  };
}

export function backupToJSON(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2) + "\n";
}

export type ParseBackupResult = { ok: true; expenses: StoredExpense[] } | { ok: false; error: string };

const NOT_A_BACKUP = "This file is not an Expense Tracker backup. Choose a file made with Export JSON.";

/** Checks one record; returns what is wrong with it, or null when it is fine. */
function problemWith(item: unknown): string | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return "it is not an expense record";
  const e = item as Record<string, unknown>;
  const allowed = ["id", "date", "amountCents", "currency", "category", "description", "createdAt"];
  const extra = Object.keys(e).find((k) => !allowed.includes(k));
  if (extra) return `it has an unknown field "${extra}"`;
  if (typeof e.id !== "string" || !ID_PATTERN.test(e.id)) return "its id is missing or not valid";
  if (typeof e.date !== "string" || !parseISODate(e.date)) return "its date is missing or not a real date";
  if ((parseISODate(e.date)?.year ?? 0) < 1970) return "its date is before 1970";
  if (typeof e.amountCents !== "number" || !Number.isInteger(e.amountCents) || e.amountCents <= 0) {
    return "its amount is missing or not a positive whole number of cents";
  }
  if (e.amountCents > MAX_CENTS) return "its amount is too large";
  if (!isCurrency(e.currency)) return "its currency is missing or not one of ILS, USD, EUR";
  if (!isCategory(e.category)) return "its category is missing or unknown";
  if (typeof e.description !== "string" || !e.description.trim()) return "its description is missing";
  if (e.description.length > MAX_DESCRIPTION) return `its description is longer than ${MAX_DESCRIPTION} characters`;
  if (typeof e.createdAt !== "string" || e.createdAt.length > 40 || Number.isNaN(Date.parse(e.createdAt))) {
    return "its creation time is missing or not valid";
  }
  return null;
}

/**
 * Reads the text of a backup file. The whole file is refused when anything in it is wrong, so a damaged
 * or foreign file never adds half of its records.
 */
export function parseBackup(text: string): ParseBackupResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is damaged or is not a JSON file. Choose a file made with Export JSON." };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: NOT_A_BACKUP };
  const file = data as Record<string, unknown>;
  if (file.app !== BACKUP_APP || !Array.isArray(file.expenses)) return { ok: false, error: NOT_A_BACKUP };
  if (typeof file.version !== "number" || !Number.isInteger(file.version)) return { ok: false, error: NOT_A_BACKUP };
  if (file.version > BACKUP_VERSION) {
    return { ok: false, error: "This backup was made by a newer version of Expense Tracker and cannot be read here." };
  }
  if (file.version !== BACKUP_VERSION) return { ok: false, error: NOT_A_BACKUP };

  const list = file.expenses;
  if (list.length === 0) return { ok: false, error: "This backup has no expenses in it." };
  if (list.length > MAX_BACKUP_EXPENSES) {
    return { ok: false, error: `This backup has more than ${MAX_BACKUP_EXPENSES.toLocaleString("en-US")} expenses.` };
  }

  const seen = new Set<string>();
  const out: StoredExpense[] = [];
  for (let i = 0; i < list.length; i++) {
    const problem = problemWith(list[i]);
    if (problem)
      return { ok: false, error: `Nothing was imported: expense ${i + 1} in the file is damaged (${problem}).` };
    const e = list[i] as StoredExpense;
    if (seen.has(e.id)) {
      return { ok: false, error: `Nothing was imported: expense ${i + 1} in the file repeats an earlier one.` };
    }
    seen.add(e.id);
    out.push({
      id: e.id,
      date: e.date,
      amountCents: e.amountCents,
      currency: e.currency,
      category: e.category,
      description: e.description,
      createdAt: e.createdAt,
    });
  }
  return { ok: true, expenses: out };
}

/** Splits imported records into new ones and ones already saved (same id), which are skipped. */
export function splitNew(
  imported: StoredExpense[],
  existing: StoredExpense[],
): { fresh: StoredExpense[]; alreadyThere: number } {
  const ids = new Set(existing.map((e) => e.id));
  const fresh = imported.filter((e) => !ids.has(e.id));
  return { fresh, alreadyThere: imported.length - fresh.length };
}

export function downloadJSON(filename: string, json: string): void {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
