"use client";

import { useExpenses } from "./ExpensesProvider";

export function StorageBanner() {
  const { storageError, oldDataRemoved, dismissOldDataNotice } = useExpenses();
  return (
    <>
      {storageError && (
        <div
          role="alert"
          data-testid="storage-error"
          className="border-b border-red-200 bg-red-50 px-4 py-2 text-center text-sm text-red-800"
        >
          {storageError}
        </div>
      )}
      {oldDataRemoved && (
        <div
          role="status"
          data-testid="old-data-notice"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900"
        >
          <span>
            This version stores the currency of every expense, so the expenses saved by the old version were removed.
            Please add them again.
          </span>
          <button
            type="button"
            data-testid="old-data-notice-dismiss"
            onClick={dismissOldDataNotice}
            className="rounded-md px-2 py-0.5 font-medium text-amber-900 underline hover:bg-amber-100"
          >
            OK
          </button>
        </div>
      )}
    </>
  );
}
