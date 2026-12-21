/**
 * Google Sheets export (stage 4c). Creates a new spreadsheet with the report through the Sheets REST API v4,
 * straight from the browser, with the same Google access as Google Drive. The only permission is `drive.file`:
 * the app can open and change only the files it created itself. After creating it, the spreadsheet is moved
 * into the chosen Drive folder (Drive API v3).
 */
import { DriveError, ensureDriveFolder, googleCall, moveDriveFile } from "./drive";

const SHEETS_URL = "https://sheets.googleapis.com/v4/spreadsheets";
export const SHEETS_SERVICE = "Google Sheets";
/** The folder used when none is chosen. "My Drive" or an empty folder means: leave it at the top of My Drive. */
export const DEFAULT_SHEETS_FOLDER = "Expense Tracker";

type FetchLike = typeof fetch;

/** Report amounts are written as "1234.50": those become real numbers, so the sheet can add them up. */
const AMOUNT = /^-?\d{1,13}\.\d{1,2}$/;

interface CellData {
  userEnteredValue: { stringValue: string } | { numberValue: number };
  userEnteredFormat?: { numberFormat?: { type: "NUMBER"; pattern: string }; textFormat?: { bold: boolean } };
}

/**
 * One cell. Text is always written as plain text (never as a formula, even when it starts with "="),
 * amounts as numbers with two decimals.
 */
export function sheetCell(value: string, bold = false): CellData {
  const format: CellData["userEnteredFormat"] = {};
  if (bold) format.textFormat = { bold: true };
  if (AMOUNT.test(value)) {
    format.numberFormat = { type: "NUMBER", pattern: "0.00" };
    return { userEnteredValue: { numberValue: Number(value) }, userEnteredFormat: format };
  }
  return bold
    ? { userEnteredValue: { stringValue: value }, userEnteredFormat: format }
    : { userEnteredValue: { stringValue: value } };
}

export interface SheetTable {
  columns: string[];
  rows: string[][];
  footer: string[] | null;
}

/** The request body for spreadsheets.create: one tab, a bold frozen header row, the rows, a bold totals row. */
export function spreadsheetBody(title: string, table: SheetTable) {
  const rowData = [
    { values: table.columns.map((c) => sheetCell(c, true)) },
    ...table.rows.map((row) => ({ values: row.map((c) => sheetCell(c)) })),
    ...(table.footer ? [{ values: table.footer.map((c) => sheetCell(c, true)) }] : []),
  ];
  return {
    properties: { title: title.slice(0, 100) || "Expense report" },
    sheets: [
      {
        properties: { title: "Report", gridProperties: { frozenRowCount: 1 } },
        data: [{ startRow: 0, startColumn: 0, rowData }],
      },
    ],
  };
}

/** True when the spreadsheet should stay at the top of My Drive. */
export function isMyDriveRoot(folder: string): boolean {
  const f = folder.trim().replace(/^\/+|\/+$/g, "");
  return f === "" || f.toLowerCase() === "my drive";
}

export interface SheetsExport extends SheetTable {
  token: string;
  title: string;
  folder: string;
}

export interface CreatedSpreadsheet {
  id: string;
  /** Link that opens the spreadsheet, or "" when Google sent none we trust. */
  url: string;
  /** Where it ended up: the folder path, or "My Drive". */
  location: string;
  /** Set when the spreadsheet was created but could not be moved into the folder. */
  moveProblem: string;
}

/** Creates the spreadsheet, then moves it into the folder. A move that fails does not undo the spreadsheet. */
export async function createSpreadsheet(job: SheetsExport, fetchImpl: FetchLike = fetch): Promise<CreatedSpreadsheet> {
  const response = await googleCall(
    fetchImpl,
    `${SHEETS_URL}?fields=spreadsheetId,spreadsheetUrl`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${job.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(spreadsheetBody(job.title, job)),
    },
    SHEETS_SERVICE,
  );
  const created = (await response.json()) as { spreadsheetId?: string; spreadsheetUrl?: string };
  if (!created.spreadsheetId)
    throw new DriveError("Google Sheets did not return the new spreadsheet. Please try again.");
  const url = created.spreadsheetUrl?.startsWith("https://docs.google.com/") ? created.spreadsheetUrl : "";
  const result: CreatedSpreadsheet = { id: created.spreadsheetId, url, location: "My Drive", moveProblem: "" };
  if (isMyDriveRoot(job.folder)) return result;
  const folder = job.folder.trim().replace(/^\/+|\/+$/g, "");
  try {
    const folderId = await ensureDriveFolder(job.token, folder, fetchImpl);
    await moveDriveFile(job.token, created.spreadsheetId, folderId, fetchImpl);
    result.location = folder;
  } catch (e) {
    result.moveProblem = e instanceof Error ? e.message : "The spreadsheet could not be moved into the folder.";
  }
  return result;
}
