"use client";

import { useRef, useState } from "react";
import { useExpenses } from "./ExpensesProvider";
import { useToast } from "./Toasts";
import { Modal } from "./Modal";
import { MAX_BACKUP_BYTES, backupToJSON, buildBackup, downloadJSON, parseBackup, splitNew } from "@/lib/backup";
import { todayISO } from "@/lib/format";
import type { StoredExpense } from "@/lib/types";

type ImportDialog =
  { kind: "confirm"; fresh: StoredExpense[]; alreadyThere: number } | { kind: "error"; message: string } | null;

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
    const { fresh, alreadyThere } = splitNew(result.expenses, savedExpenses);
    setDialog({ kind: "confirm", fresh, alreadyThere });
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

      {dialog?.kind === "confirm" && (
        <Modal
          title={dialog.fresh.length > 0 ? `Import ${plural(dialog.fresh.length)}?` : "Nothing new to import"}
          onClose={close}
        >
          <p data-testid="import-json-summary" className="text-sm text-soft">
            {dialog.fresh.length > 0
              ? `${plural(dialog.fresh.length)} from the file will be added to your list.`
              : "Every expense in this file is already in your list."}
            {dialog.alreadyThere > 0 && dialog.fresh.length > 0
              ? ` ${plural(dialog.alreadyThere)} already in your list will be skipped.`
              : ""}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              data-testid="import-json-cancel"
              onClick={close}
              disabled={busy}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-soft hover:bg-sunken disabled:opacity-50"
            >
              {dialog.fresh.length > 0 ? "Cancel" : "Close"}
            </button>
            {dialog.fresh.length > 0 && (
              <button
                type="button"
                data-testid="import-json-confirm"
                onClick={() => confirmImport(dialog.fresh)}
                disabled={busy}
                className="rounded-lg bg-gradient-to-r from-accent-strong to-violet-strong px-4 py-2 text-sm font-semibold text-white hover:from-accent-deep disabled:opacity-60"
              >
                {busy ? "Importing…" : "Import"}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
