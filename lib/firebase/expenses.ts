import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import type { StoredExpense } from "../types";
import { sanitizeStoredExpenses } from "../storage";

/**
 * Data layout (same model as stage 1): users/{uid}/expenses/{expenseId}, one document per expense with the
 * fields of StoredExpense. The Firestore rules (firestore.rules) let a signed-in user read and change only
 * their own folder.
 */
export function expensesCollectionPath(uid: string): string {
  return `users/${uid}/expenses`;
}

/** Exactly the fields that are saved, nothing else (the rules reject unknown fields). */
export function toFirestoreData(expense: StoredExpense): StoredExpense {
  const { id, date, amountCents, currency, category, description, createdAt } = expense;
  return { id, date, amountCents, currency, category, description, createdAt };
}

/** Listens to the user's expenses; calls onData with every change (also with this browser's own writes at once). */
export function subscribeToExpenses(
  db: Firestore,
  uid: string,
  onData: (expenses: StoredExpense[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const q = query(collection(db, expensesCollectionPath(uid)), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => onData(sanitizeStoredExpenses(snap.docs.map((d) => ({ ...d.data(), id: d.id })))),
    onError,
  );
}

export function saveExpenseDoc(db: Firestore, uid: string, expense: StoredExpense): Promise<void> {
  return setDoc(doc(db, expensesCollectionPath(uid), expense.id), toFirestoreData(expense));
}

export function deleteExpenseDoc(db: Firestore, uid: string, id: string): Promise<void> {
  return deleteDoc(doc(db, expensesCollectionPath(uid), id));
}

/** Firestore accepts at most 500 writes in one batch; smaller batches keep each request light. */
const BATCH_SIZE = 400;

/** Saves many expenses (an imported backup) in batches. Resolves once every batch is written. */
export async function saveExpenseDocs(db: Firestore, uid: string, expenses: StoredExpense[]): Promise<void> {
  for (let i = 0; i < expenses.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const expense of expenses.slice(i, i + BATCH_SIZE)) {
      batch.set(doc(db, expensesCollectionPath(uid), expense.id), toFirestoreData(expense));
    }
    await batch.commit();
  }
}
