"use client";

import { useRef, useState } from "react";
import { useExpenses } from "./ExpensesProvider";
import { useToast } from "./Toasts";
import { Modal } from "./Modal";
import { MAX_BACKUP_BYTES, backupToJSON, buildBackup, downloadJSON, parseBackup, splitNew } from "@/lib/backup";
import { todayISO } from "@/lib/format";
import type { StoredExpense } from "@/lib/types";

type ImportDialog =
  { kind: "confirm"; fresh: StoredExpense[] } | { kind: "already" } | { kind: "error"; message: string } | null;

const plural = (n: number) => `${n} expense${n === 1 ? "" : "s"}`;

const secondaryButton =
  "rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-soft hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50";

/** Export JSON (a full backup of every saved expense) and Import JSON (adds the expenses from such a file). */
export function BackupButtons() {
  const { savedExpenses, importExpenses } = useExpenses();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<ImportDialog>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    if (!busy) setDialog(null);
  };

  function exportJSON() {
    try {
      downloadJSON(`expenses-backup-${todayISO()}.json`, backupToJSON(buildBackup(savedExpenses)));
      toast(`Saved a backup of ${plural(savedExpenses.length)}`);
    } catch {
      toast("Could not create the JSON file", "error");
    }
  }

  async function onFileChosen(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still triggers a change.
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setDialog({ kind: "error", message: "This file is too large to be an Expense Tracker backup (over 5 MB)." });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setDialog({ kind: "error", message: "This file could not be read. Try choosing it again." });
      return;
    }
    const result = parseBackup(text);
    if (!result.ok) {
      setDialog({ kind: "error", message: result.error });
      return;
    }
    // The owner's rule: a backup file can be imported only once. If any expense from the file is already in
    // the list, the file counts as imported (or as a copy of this list) and is refused with a clear message.
    const { fresh, alreadyThere } = splitNew(result.expenses, savedExpenses);
    setDialog(alreadyThere > 0 ? { kind: "already" } : { kind: "confirm", fresh });
  }

  async function confirmImport(fresh: StoredExpense[]) {
    setBusy(true);
    try {
      await importExpenses(fresh);
      toast(`Imported ${plural(fresh.length)}`);
      setDialog(null);
    } catch {
      setDialog({
        kind: "error",
        message: "The expenses could not be saved. Nothing may have been imported. Check the connection and try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        data-testid="export-json"
        onClick={exportJSON}
        disabled={savedExpenses.length === 0}
        className={secondaryButton}
      >
        Export JSON
      </button>
      <button
        type="button"
        data-testid="import-json"
        onClick={() => fileInput.current?.click()}
        className={secondaryButton}
      >
        Import JSON
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        data-testid="import-json-input"
        onChange={onFileChosen}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {dialog?.kind === "error" && (
        <Modal title="Could not import this file" onClose={close}>
          <p data-testid="import-json-error" role="alert" className="text-sm text-soft">
            {dialog.message}
          </p>
          <p className="mt-2 text-sm text-muted">Your saved expenses were not changed.</p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              data-testid="import-json-close"
              onClick={close}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-soft hover:bg-sunken"
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {dialog?.kind === "already" && (
        <Modal title="Already imported" onClose={close}>
          <p data-testid="import-json-already" role="alert" className="text-sm text-soft">
            This backup has already been imported. A backup file can be imported only once.
          </p>
          <p className="mt-2 text-sm text-muted">Your saved expenses were not changed.</p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              data-testid="import-json-close"
              onClick={close}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-soft hover:bg-sunken"
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {dialog?.kind === "confirm" && (
        <Modal title={`Import ${plural(dialog.fresh.length)}?`} onClose={close}>
          <p data-testid="import-json-summary" className="text-sm text-soft">
            {plural(dialog.fresh.length)} from the file will be added to your list.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              data-testid="import-json-cancel"
              onClick={close}
              disabled={busy}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-soft hover:bg-sunken disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="import-json-confirm"
              onClick={() => confirmImport(dialog.fresh)}
              disabled={busy}
              className="rounded-lg bg-gradient-to-r from-accent-strong to-violet-strong px-4 py-2 text-sm font-semibold text-white hover:from-accent-deep disabled:opacity-60"
            >
              {busy ? "Importing…" : "Import"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
