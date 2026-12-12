"use client";

import { useMemo, useState } from "react";
import { DESTINATIONS, DESTINATION_ORDER, TEMPLATES, TEMPLATE_ORDER } from "@/lib/cloud/catalog";
import { dataHealth } from "@/lib/cloud/health";
import { buildReport } from "@/lib/cloud/templates";
import type { DestinationId, HistoryEntry, TemplateId } from "@/lib/cloud/types";
import { formatBytes, formatDateTime, isValidEmail } from "@/lib/cloud/util";
import { useExpenses } from "../ExpensesProvider";
import { useCurrency } from "../CurrencyProvider";
import { useCloud } from "./CloudProvider";
import { ReportTable } from "./ReportTable";
import {
  CopyButton,
  ServiceBadge,
  Spinner,
  StatusPill,
  fieldClass,
  labelClass,
  primaryButton,
  secondaryButton,
} from "./ui";

/** Pre-selects a template and destination (used by "Retry" in History). `nonce` makes each retry count. */
export interface ExportPreset {
  template: TemplateId;
  destination: DestinationId;
  nonce: number;
}

interface ExportTabProps {
  onConnect: (destination: DestinationId) => void;
  onGoTo: (tab: "share" | "history") => void;
  preset?: ExportPreset | null;
}

export function ExportTab({ onConnect, onGoTo, preset }: ExportTabProps) {
  const { expenses } = useExpenses();
  const { currency } = useCurrency();
  const { state, activity, runExport, prepareExport } = useCloud();

  const [template, setTemplate] = useState<TemplateId>(preset?.template ?? "full");
  const [destination, setDestination] = useState<DestinationId>(preset?.destination ?? "download");
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [accessError, setAccessError] = useState<string | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [folder, setFolder] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<HistoryEntry | null>(null);
  // Refreshed whenever the choice changes, so a tab left open across midnight or New Year does not preview
  // a different date or tax year than the export will use.
  const [now, setNow] = useState(() => new Date());
  const otherExportRunning = activity !== null && !running;

  const info = DESTINATIONS[destination];
  const connection = state.connections.find((c) => c.destination === destination);
  const report = useMemo(() => buildReport(template, expenses, { now, currency }), [template, expenses, now, currency]);
  const health = useMemo(() => dataHealth(expenses, now), [expenses, now]);

  const needsConnect = info.needsConnection && !connection;
  const emailBad = info.kind === "email" && !isValidEmail(recipient);
  const blocker = otherExportRunning
    ? "Another export is running. Please wait a moment."
    : report.recordCount === 0
      ? "There is nothing to export for this template yet."
      : needsConnect
        ? `Connect ${info.label} to continue.`
        : emailBad
          ? "Enter the recipient's email address."
          : "";

  async function send() {
    if (blocker || running) return;
    setResult(null);
    setRunning(true);
    try {
      // Google Drive: ask Google for access first when it has expired (opens Google's window from this click).
      const problem = await prepareExport(destination);
      setAccessError(problem);
      if (problem) return;
      setResult(
        await runExport({
          template,
          destination,
          recipient,
          message,
          folder,
          sheetName,
          trigger: "manual",
        }),
      );
    } finally {
      setRunning(false);
    }
  }

  const actionLabel =
    info.kind === "local"
      ? "Download CSV"
      : info.kind === "email"
        ? "Open email"
        : info.kind === "sheets"
          ? "Create spreadsheet"
          : `Upload to ${info.label}`;

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <fieldset disabled={running} className="min-w-0 space-y-6 lg:col-span-3">
        {/* 1. Template */}
        <section aria-labelledby="step-template">
          <h2 id="step-template" className="mb-2 text-sm font-semibold text-ink">
            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-strong text-xs text-white">
              1
            </span>
            Choose a report
          </h2>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Report template">
            {TEMPLATE_ORDER.map((id) => (
              <label key={id} className="cursor-pointer">
                <input
                  type="radio"
                  name="template"
                  value={id}
                  checked={template === id}
                  onChange={() => {
                    setTemplate(id);
                    setNow(new Date());
                    setResult(null);
                  }}
                  className="peer sr-only"
                />
                <span className="block h-full rounded-xl border border-line/60 bg-surface p-3 shadow-sm transition peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:ring-1 peer-checked:ring-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                  <span className="block text-sm font-semibold text-ink">{TEMPLATES[id].label}</span>
                  <span className="mt-0.5 block text-xs text-soft">{TEMPLATES[id].tagline}</span>
                  <span className="mt-1.5 block text-[11px] font-medium uppercase tracking-wide text-accent">
                    For: {TEMPLATES[id].purpose}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* 2. Destination */}
        <section aria-labelledby="step-destination">
          <h2 id="step-destination" className="mb-2 text-sm font-semibold text-ink">
            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-strong text-xs text-white">
              2
            </span>
            Choose where it goes
          </h2>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Destination">
            {DESTINATION_ORDER.map((id) => {
              const d = DESTINATIONS[id];
              const connected = state.connections.some((c) => c.destination === id);
              return (
                <label key={id} className="cursor-pointer">
                  <input
                    type="radio"
                    name="destination"
                    value={id}
                    checked={destination === id}
                    onChange={() => {
                      setDestination(id);
                      setNow(new Date());
                      setResult(null);
                    }}
                    className="peer sr-only"
                  />
                  <span className="flex h-full items-center gap-3 rounded-xl border border-line/60 bg-surface p-3 shadow-sm transition peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:ring-1 peer-checked:ring-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    <ServiceBadge destination={id} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{d.label}</span>
                      <span className="block truncate text-xs text-muted">{d.blurb}</span>
                    </span>
                    {d.needsConnection &&
                      (connected ? (
                        <StatusPill tone="green">Connected</StatusPill>
                      ) : (
                        <StatusPill tone="slate">Not connected</StatusPill>
                      ))}
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* 3. Details */}
        <section aria-labelledby="step-details">
          <h2 id="step-details" className="mb-2 text-sm font-semibold text-ink">
            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-strong text-xs text-white">
              3
            </span>
            Details
          </h2>
          <div className="space-y-3 rounded-xl border border-line/60 bg-surface p-4 shadow-sm">
            {needsConnect && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warn/10 p-3 text-sm text-warn-soft">
                <span>{info.label} is not connected yet.</span>
                <button type="button" onClick={() => onConnect(destination)} className={primaryButton}>
                  Connect {info.label}
                </button>
              </div>
            )}
            {info.kind === "local" && (
              <p className="text-sm text-soft">
                A CSV file will be saved to your Downloads folder. Nothing is uploaded. This is the one real
                destination.
              </p>
            )}
            {info.kind === "email" && (
              <>
                <div>
                  <label htmlFor="to" className={labelClass}>
                    Send to
                  </label>
                  <input
                    id="to"
                    type="email"
                    autoComplete="off"
                    placeholder="accountant@example.com"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className={fieldClass}
                  />
                  <p className="mt-1 text-xs text-muted">
                    Opens a ready email in your mail program and saves the CSV to your Downloads folder. Attach the file
                    there and press Send. Expense Tracker sends nothing by itself.
                  </p>
                </div>
                <div>
                  <label htmlFor="note" className={labelClass}>
                    Message (optional)
                  </label>
                  <textarea
                    id="note"
                    rows={2}
                    maxLength={300}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Hi, here is my expense report for this year."
                    className={fieldClass}
                  />
                </div>
              </>
            )}
            {info.kind === "sheets" && (
              <div>
                <label htmlFor="sheet" className={labelClass}>
                  Spreadsheet name
                </label>
                <input
                  id="sheet"
                  data-testid="export-sheet-name"
                  type="text"
                  maxLength={80}
                  placeholder={report.title}
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  className={fieldClass}
                />
                <p className="mt-1 text-xs text-muted">
                  A new spreadsheet is made every time, in the folder set under Connections.
                </p>
              </div>
            )}
            {info.kind === "storage" && (
              <div>
                <label htmlFor="folder" className={labelClass}>
                  Folder
                </label>
                <input
                  id="folder"
                  type="text"
                  maxLength={120}
                  placeholder={connection?.folder ?? info.defaultFolder}
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className={fieldClass}
                />
                <p className="mt-1 text-xs text-muted">Leave empty to use the folder set for this connection.</p>
                {info.folderHint && (
                  <p data-testid="export-folder-hint" className="mt-1 text-xs text-muted">
                    {info.folderHint}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </fieldset>

      {/* Preview + action */}
      <aside className="space-y-4 lg:col-span-2" aria-label="Preview and send">
        <div className="space-y-3 rounded-2xl border border-line/60 bg-surface p-4 shadow-sm lg:sticky lg:top-20">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Preview</p>
            <h2 className="text-lg font-semibold text-ink">{report.title}</h2>
            <p className="text-xs text-soft">
              {report.subtitle} &middot; {report.recordCount} expense{report.recordCount === 1 ? "" : "s"} &middot;{" "}
              {currency}
            </p>
          </div>

          {health.length > 0 && (
            <ul className="space-y-1.5" aria-label="Data check">
              {health.map((h) => (
                <li
                  key={h.id}
                  className={`rounded-lg px-3 py-2 text-xs ${h.level === "warn" ? "bg-warn/10 text-warn-soft" : "bg-sunken text-soft"}`}
                >
                  <span className="font-semibold">{h.level === "warn" ? "Check: " : "Note: "}</span>
                  {h.message}
                </li>
              ))}
            </ul>
          )}
          {health.length === 0 && (
            <p className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok-soft">
              Data check passed: no duplicates, future dates or odd amounts found.
            </p>
          )}

          {report.recordCount > 0 ? (
            <ReportTable
              columns={report.columns}
              rows={report.rows}
              footer={report.footer}
              limit={6}
              caption={`${report.title} preview`}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">
              No rows to show.
            </p>
          )}

          {running && activity ? (
            <ol className="space-y-1.5 rounded-xl bg-sunken p-3 text-sm" aria-label="Progress">
              {activity.steps.map((label, i) => (
                <li key={label} className={`flex items-center gap-2 ${i > activity.index ? "text-muted" : "text-ink"}`}>
                  {i < activity.index ? (
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full bg-ok-strong text-[10px] text-white"
                      aria-label="done"
                    >
                      &#10003;
                    </span>
                  ) : i === activity.index ? (
                    <Spinner className="h-4 w-4 text-accent" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-line" aria-hidden="true" />
                  )}
                  {label}
                </li>
              ))}
            </ol>
          ) : (
            <div>
              <button
                type="button"
                data-testid="export-run"
                onClick={() => void send()}
                disabled={Boolean(blocker) || running}
                className={`${primaryButton} w-full`}
              >
                {running ? (
                  <>
                    <Spinner /> Working...
                  </>
                ) : (
                  actionLabel
                )}
              </button>
              {blocker && <p className="mt-1.5 text-center text-xs text-muted">{blocker}</p>}
              {accessError && !blocker && (
                <p role="alert" data-testid="export-access-error" className="mt-2 text-center text-xs text-danger-soft">
                  {accessError}
                </p>
              )}
            </div>
          )}
        </div>

        {result && <ResultCard entry={result} onAgain={() => setResult(null)} onGoTo={onGoTo} />}
      </aside>
    </div>
  );
}

function ResultCard({
  entry,
  onAgain,
  onGoTo,
}: {
  entry: HistoryEntry;
  onAgain: () => void;
  onGoTo: ExportTabProps["onGoTo"];
}) {
  const ok = entry.status === "success";
  const info = DESTINATIONS[entry.destination];
  return (
    <div
      role="status"
      className={`rounded-2xl border p-4 shadow-sm ${ok ? "border-ok/40 bg-ok/10" : "border-danger/40 bg-danger/10"}`}
    >
      <p className={`text-sm font-semibold ${ok ? "text-ok-soft" : "text-danger-soft"}`}>
        {ok
          ? info.kind === "local"
            ? "File saved"
            : info.kind === "email"
              ? "Email opened: attach the file and send it"
              : info.real
                ? `Done: saved to ${info.label}`
                : `Done: ${info.label} (simulated)`
          : "Export failed"}
      </p>
      {ok ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ok-soft">
          <dt className="text-ok">Where</dt>
          <dd className="break-all">{entry.detail}</dd>
          <dt className="text-ok">File</dt>
          <dd className="break-all">
            {entry.filename} ({formatBytes(entry.bytes)}, {entry.records} expense{entry.records === 1 ? "" : "s"})
          </dd>
          <dt className="text-ok">When</dt>
          <dd>{formatDateTime(entry.at)}</dd>
          <dt className="text-ok">Fingerprint</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <code className="rounded bg-surface/70 px-1">{entry.fingerprint.slice(0, 12)}</code>
            <CopyButton
              text={entry.fingerprint}
              label="Copy SHA-256"
              className="rounded-md px-2 py-0.5 text-xs font-medium text-ok-soft underline"
            />
          </dd>
        </dl>
      ) : (
        <p className="mt-1 text-sm text-danger-soft">{entry.error}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {ok && entry.link && (
          <a
            href={entry.link}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="export-open-link"
            className={secondaryButton}
          >
            {entry.destination === "sheets" ? "Open spreadsheet" : `Open in ${info.label}`}
          </a>
        )}
        {ok && (
          <button type="button" onClick={() => onGoTo("share")} className={secondaryButton}>
            Create a share link
          </button>
        )}
        <button type="button" onClick={() => onGoTo("history")} className={secondaryButton}>
          See in history
        </button>
        <button type="button" onClick={onAgain} className={secondaryButton}>
          {ok ? "Export another" : "Dismiss"}
        </button>
      </div>
    </div>
  );
}
