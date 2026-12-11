"use client";

import type { DisplayExpense } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { useExpenseActions } from "./ExpenseActions";
import { ExpenseAmount } from "./ExpenseAmount";
import { CategoryBadge } from "./ui";

export function ExpenseList({ expenses }: { expenses: DisplayExpense[] }) {
  const { openEdit, askDelete } = useExpenseActions();

  return (
    <ul
      data-testid="expense-list"
      className="divide-y divide-line/40 rounded-2xl border border-line/60 bg-surface shadow-sm"
    >
      {expenses.map((e) => (
        <li key={e.id} data-testid="expense-row" className="flex items-center gap-3 px-4 py-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{e.description}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <CategoryBadge category={e.category} />
              <span>{formatDate(e.date)}</span>
            </p>
          </div>
          <ExpenseAmount expense={e} />
          <div className="flex gap-1">
            <button
              type="button"
              data-testid="expense-edit"
              onClick={() => openEdit(e)}
              aria-label={`Edit ${e.description}`}
              className="rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10"
            >
              Edit
            </button>
            <button
              type="button"
              data-testid="expense-delete"
              onClick={() => askDelete(e)}
              aria-label={`Delete ${e.description}`}
              className="rounded-md px-2 py-1 text-xs font-medium text-danger hover:bg-danger/10"
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
