"use client";

import { useMemo, useState } from "react";
import { useExpenses } from "@/components/ExpensesProvider";
import { useExpenseActions } from "@/components/ExpenseActions";
import { useToast } from "@/components/Toasts";
import { Filters } from "@/components/Filters";
import { ExpenseList } from "@/components/ExpenseList";
import { BackupButtons } from "@/components/BackupButtons";
import { LoadingState } from "@/components/ui";
import { EMPTY_FILTERS, filterExpenses, hasActiveFilters, sortExpenses } from "@/lib/filter";
import { downloadCSV, expensesToCSV } from "@/lib/csv";
import { useCurrency } from "@/components/CurrencyProvider";
import { todayISO } from "@/lib/format";
import { totalCents } from "@/lib/analytics";
import type { ExpenseFilters, SortKey } from "@/lib/types";

export default function ExpensesPage() {
  const { allExpenses: expenses, loaded } = useExpenses();
  const { openAdd } = useExpenseActions();
  const toast = useToast();
  const { formatMoney } = useCurrency();
  const [filters, setFilters] = useState<ExpenseFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortKey>("newest");

  const visible = useMemo(() => sortExpenses(filterExpenses(expenses, filters), sort), [expenses, filters, sort]);
  // Only expenses shown in the chosen currency can be added up or exported together.
  const countable = useMemo(() => visible.filter((e) => e.inDisplayCurrency), [visible]);
  const leftOut = visible.length - countable.length;

  if (!loaded) return <LoadingState />;

  function exportCSV() {
    try {
      downloadCSV(`expenses-${todayISO()}.csv`, expensesToCSV(countable));
      toast(`Exported ${countable.length} expense${countable.length === 1 ? "" : "s"}`);
    } catch {
      toast("Could not create the CSV file", "error");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="export-csv"
            onClick={exportCSV}
            disabled={countable.length === 0}
            className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-soft hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50"
          >
            Export CSV{hasActiveFilters(filters) ? " (filtered)" : ""}
          </button>
          <BackupButtons />
        </div>
      </div>

      <Filters filters={filters} onChange={setFilters} sort={sort} onSortChange={setSort} />

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <p className="text-sm text-soft">No expenses yet.</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-3 rounded-lg bg-gradient-to-r from-accent-strong to-violet-strong px-4 py-2 text-sm font-semibold text-white hover:from-accent-deep"
          >
            Add your first expense
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <p className="text-sm text-soft">No expenses match these filters.</p>
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="mt-3 text-sm font-medium text-accent hover:underline"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-soft" aria-live="polite">
            Showing {visible.length} of {expenses.length} &middot; total{" "}
            <span data-testid="expenses-total" className="font-semibold text-ink">
              {formatMoney(totalCents(countable))}
            </span>
            {leftOut > 0 && (
              <span data-testid="expenses-total-left-out" className="text-warn">
                {" "}
                (without {leftOut} expense{leftOut === 1 ? "" : "s"} in another currency: no exchange rates)
              </span>
            )}
          </p>
          <ExpenseList expenses={visible} />
        </>
      )}
    </div>
  );
}
