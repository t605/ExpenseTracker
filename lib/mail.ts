/**
 * Email (stage 4f): no server. The app opens a ready email in the user's own mail program with a `mailto:` link
 * (address, subject and text filled in) and saves the CSV to Downloads at the same time. A `mailto:` link cannot
 * carry a file, so the user attaches the CSV and presses Send in the mail program. Expense Tracker itself sends
 * nothing.
 */
import { isValidEmail } from "./cloud/util";

/** Mail programs and browsers cut very long mailto links, so the text is kept short. */
const MAX_BODY = 1500;

export interface MailDraft {
  to: string;
  subject: string;
  body: string;
}

/** The text of the email: the user's note (or a short greeting), then what the report is and the file to attach. */
export function mailDraftFor(opts: {
  to: string;
  note: string;
  reportTitle: string;
  records: number;
  filename: string;
}): MailDraft {
  const note = opts.note.trim() || "Hi, here is my expense report.";
  const body = [
    note,
    "",
    `Report: ${opts.reportTitle}`,
    `Expenses: ${opts.records}`,
    `Attached file: ${opts.filename}`,
  ].join("\n");
  return { to: opts.to.trim(), subject: `Expense report: ${opts.reportTitle}`, body };
}

/**
 * The mailto: link for a draft, or "" when the address is not valid. Every part is encoded, so nothing in the
 * address, subject or text can add other fields (such as cc or bcc) to the email.
 */
export function mailtoLink(draft: MailDraft): string {
  const to = draft.to.trim();
  if (!isValidEmail(to)) return "";
  const subject = draft.subject.replace(/[\r\n]+/g, " ").slice(0, 150);
  const body = draft.body.replace(/\r?\n/g, "\r\n").slice(0, MAX_BODY);
  return (
    "mailto:" +
    encodeURIComponent(to).replace(/%40/g, "@") +
    `?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  );
}

/**
 * Opens the draft in the user's mail program. Call it soon after a click (browsers only let a page open another
 * program right after the user did something). If no mail program is set up, nothing happens.
 */
export function openMailDraft(link: string): void {
  const a = document.createElement("a");
  a.href = link;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
