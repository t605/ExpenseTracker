import type { DestinationId, Frequency, TemplateId } from "./types";

export const TEMPLATE_ORDER: TemplateId[] = ["full", "tax", "monthly", "category"];

export const TEMPLATES: Record<TemplateId, { label: string; tagline: string; purpose: string }> = {
  full: {
    label: "Full data",
    tagline: "Every expense, one row each",
    purpose: "Backups, spreadsheets, your own analysis",
  },
  tax: {
    label: "Tax report",
    tagline: "One tax year, grouped by category with subtotals",
    purpose: "Handing to your accountant",
  },
  monthly: {
    label: "Monthly summary",
    tagline: "Totals, averages and the biggest expense per month",
    purpose: "Budget reviews",
  },
  category: {
    label: "Category analysis",
    tagline: "Where the money goes: share, average and range",
    purpose: "Finding what to cut",
  },
};

export type DestinationKind = "local" | "email" | "sheets" | "storage";

export interface DestinationInfo {
  id: DestinationId;
  label: string;
  kind: DestinationKind;
  blurb: string;
  /** Badge colour (Tailwind classes, written out in full so Tailwind finds them). */
  badge: string;
  initial: string;
  /** Needs a connection before it can be used (simulated for the demo services). */
  needsConnection: boolean;
  /** True when the destination really delivers (download, Google, OneDrive, Dropbox, email through the mail program). */
  real: boolean;
  defaultFolder: string;
  /** Shown under the folder field when the service keeps the app's files in a folder of its own. */
  folderHint?: string;
}

export const DESTINATION_ORDER: DestinationId[] = ["download", "email", "sheets", "gdrive", "dropbox", "onedrive"];

export const DESTINATIONS: Record<DestinationId, DestinationInfo> = {
  download: {
    id: "download",
    label: "This device",
    kind: "local",
    blurb: "Saves a CSV file to your Downloads folder. This one is real.",
    badge: "bg-glass text-white",
    initial: "↓",
    needsConnection: false,
    real: true,
    defaultFolder: "",
  },
  email: {
    id: "email",
    label: "Email",
    kind: "email",
    blurb: "Opens a ready email in your mail program; the CSV is saved for you to attach.",
    badge: "bg-rose-500 text-white",
    initial: "@",
    needsConnection: false,
    real: true,
    defaultFolder: "",
  },
  sheets: {
    id: "sheets",
    label: "Google Sheets",
    kind: "sheets",
    blurb: "Creates a Google spreadsheet with the report in your Google Drive. The app sees only the files it creates.",
    badge: "bg-ok-strong text-white",
    initial: "S",
    needsConnection: true,
    real: true,
    defaultFolder: "Expense Tracker",
  },
  gdrive: {
    id: "gdrive",
    label: "Google Drive",
    kind: "storage",
    blurb: "Uploads the CSV file to a folder in your Google Drive. The app sees only the files it creates.",
    badge: "bg-amber-600 text-white",
    initial: "G",
    needsConnection: true,
    real: true,
    defaultFolder: "/Expense Tracker",
  },
  dropbox: {
    id: "dropbox",
    label: "Dropbox",
    kind: "storage",
    blurb: "Uploads the CSV file to the app's own folder in your Dropbox.",
    badge: "bg-blue-600 text-white",
    initial: "D",
    needsConnection: true,
    real: true,
    defaultFolder: "Reports",
    folderHint:
      "A folder inside the app's own folder in your Dropbox (Apps, then the app's name). The app cannot see anything outside it.",
  },
  onedrive: {
    id: "onedrive",
    label: "OneDrive",
    kind: "storage",
    blurb: "Uploads the CSV file to the app's own folder in your OneDrive.",
    badge: "bg-sky-600 text-white",
    initial: "O",
    needsConnection: true,
    real: true,
    defaultFolder: "Reports",
    folderHint: "A folder inside Apps/Expense Tracker in your OneDrive. The app cannot see anything outside it.",
  },
};

/**
 * Schedules need somewhere to deliver without a click: a plain download is not offered, and neither is email,
 * which opens the user's own mail program and so needs a click every time. An email schedule saved before
 * stage 4f is kept: "Run now" still opens the email, and an automatic run is recorded as failed with the reason.
 */
export const SCHEDULE_DESTINATIONS: DestinationId[] = DESTINATION_ORDER.filter(
  (d) => d !== "download" && d !== "email",
);

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Fixed demo account shown after the simulated sign-in. */
export const DEMO_ACCOUNT = "demo.user@example.com";
