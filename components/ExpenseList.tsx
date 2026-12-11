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
      className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      {expenses.map((e) => (
        <li key={e.id} data-testid="expense-row" className="flex items-center gap-3 px-4 py-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{e.description}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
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
              className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              Edit
            </button>
            <button
              type="button"
              data-testid="expense-delete"
              onClick={() => askDelete(e)}
              aria-label={`Delete ${e.description}`}
              className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
