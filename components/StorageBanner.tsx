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
          className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-center text-sm text-danger-soft"
        >
          {storageError}
        </div>
      )}
      {oldDataRemoved && (
        <div
          role="status"
          data-testid="old-data-notice"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-warn/40 bg-warn/10 px-4 py-2 text-center text-sm text-warn-soft"
        >
          <span>
            This version stores the currency of every expense, so the expenses saved by the old version were removed.
            Please add them again.
          </span>
          <button
            type="button"
            data-testid="old-data-notice-dismiss"
            onClick={dismissOldDataNotice}
            className="rounded-md px-2 py-0.5 font-medium text-warn-soft underline hover:bg-warn/15"
          >
            OK
          </button>
        </div>
      )}
    </>
  );
}
