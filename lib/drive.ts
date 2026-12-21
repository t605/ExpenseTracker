/**
 * Google Drive upload (stage 4b). Talks to the Drive REST API v3 straight from the browser with an access token
 * from the user's own Google sign-in. The only permission asked for is `drive.file`: the app can see and change
 * only files and folders it created itself, never the rest of the user's Drive.
 */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink";
const FOLDER_MIME = "application/vnd.google-apps.folder";
export const DEFAULT_DRIVE_FOLDER = "Expense Tracker";

type FetchLike = typeof fetch;

/** An error with a message that can be shown to the user as is. `expired` = the access needs to be granted again. */
export class DriveError extends Error {
  constructor(
    message: string,
    readonly expired = false,
  ) {
    super(message);
    this.name = "DriveError";
  }
}

/** The message for an access that ran out or was refused; `service` is "Google Drive" or "Google Sheets". */
export function expiredMessage(service = "Google Drive"): string {
  return `Access to ${service} has expired. Press Export again and allow access, or reconnect ${service} in Connections.`;
}

export const DRIVE_EXPIRED_MESSAGE = expiredMessage("Google Drive");

/** "/Expense Tracker/2026/" -> ["Expense Tracker", "2026"]. Empty -> the default folder. At most 5 levels. */
export function driveFolderSegments(folder: string): string[] {
  const parts = folder
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((p) => p.slice(0, 100));
  return parts.length ? parts : [DEFAULT_DRIVE_FOLDER];
}

/** Quotes a value for a Drive search query (backslash and apostrophe must be escaped). */
export function driveQueryValue(value: string): string {
  return "'" + value.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
}

/** Turns a failed Google API response (Drive or Sheets) into a plain message. */
export async function driveErrorFrom(response: Response, service = "Google Drive"): Promise<DriveError> {
  let reason = "";
  let text = "";
  try {
    const body = (await response.json()) as {
      error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
    };
    reason = body.error?.errors?.[0]?.reason ?? body.error?.details?.[0]?.reason ?? "";
    text = body.error?.message ?? "";
  } catch {
    // Not JSON: keep the status code only.
  }
  if (response.status === 401) return new DriveError(expiredMessage(service), true);
  if (
    reason === "accessNotConfigured" ||
    reason === "SERVICE_DISABLED" ||
    /has not been used|is disabled/i.test(text)
  ) {
    return new DriveError(
      `The ${service} API is not turned on for this app's Google Cloud project. Turn it on in the Google Cloud console.`,
    );
  }
  if (reason === "insufficientPermissions" || reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" || /scope/i.test(text)) {
    return new DriveError(
      `Expense Tracker was not allowed to use ${service}. Connect ${service} again and tick the access box in the Google window.`,
      true,
    );
  }
  if (reason === "storageQuotaExceeded") return new DriveError("Your Google Drive is full, so the file was not saved.");
  if (response.status === 429 || reason === "rateLimitExceeded" || reason === "userRateLimitExceeded") {
    return new DriveError(`${service} is busy right now. Please try again in a minute.`);
  }
  return new DriveError(`${service} refused the request (error ${response.status}). Please try again.`);
}

/** One request to a Google API. Network failures and error responses become a DriveError with a plain message. */
export async function googleCall(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  service = "Google Drive",
): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new DriveError(`Could not reach ${service}. Check the connection and try again.`);
  }
  if (!response.ok) throw await driveErrorFrom(response, service);
  return response;
}

const call = (fetchImpl: FetchLike, url: string, init: RequestInit) => googleCall(fetchImpl, url, init);

/** Finds a folder the app created earlier (drive.file sees only those), or creates it. Returns its id. */
async function folderId(token: string, name: string, parent: string, fetchImpl: FetchLike): Promise<string> {
  const headers = { Authorization: `Bearer ${token}` };
  const q = `name = ${driveQueryValue(name)} and mimeType = '${FOLDER_MIME}' and ${driveQueryValue(parent)} in parents and trashed = false`;
  const found = await call(fetchImpl, `${FILES_URL}?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`, {
    headers,
  });
  const list = (await found.json()) as { files?: { id: string }[] };
  if (list.files?.[0]?.id) return list.files[0].id;
  const created = await call(fetchImpl, `${FILES_URL}?fields=id`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
  });
  return ((await created.json()) as { id: string }).id;
}

export interface DriveUpload {
  token: string;
  folder: string;
  filename: string;
  content: string;
  mimeType: string;
}

export interface DriveFile {
  id: string;
  name: string;
  webViewLink?: string;
}

/** Finds or creates the folder path ("Expense Tracker/2026") and returns the id of the last folder. */
export async function ensureDriveFolder(token: string, folder: string, fetchImpl: FetchLike = fetch): Promise<string> {
  let parent = "root";
  for (const segment of driveFolderSegments(folder)) {
    parent = await folderId(token, segment, parent, fetchImpl);
  }
  return parent;
}

/** Moves a file the app created into a folder (removing it from its current folders). */
export async function moveDriveFile(
  token: string,
  fileId: string,
  folderId: string,
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  const headers = { Authorization: `Bearer ${token}` };
  const url = `${FILES_URL}/${encodeURIComponent(fileId)}`;
  const current = (await (await call(fetchImpl, `${url}?fields=parents`, { headers })).json()) as {
    parents?: string[];
  };
  const remove = (current.parents ?? []).filter((p) => p !== folderId).join(",");
  const params = new URLSearchParams({ addParents: folderId, fields: "id" });
  if (remove) params.set("removeParents", remove);
  await call(fetchImpl, `${url}?${params.toString()}`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: "{}",
  });
}

/** Uploads one file into the folder path (folders are created when missing). A new file every time. */
export async function uploadToDrive(upload: DriveUpload, fetchImpl: FetchLike = fetch): Promise<DriveFile> {
  const parent = await ensureDriveFolder(upload.token, upload.folder, fetchImpl);
  const boundary = `et-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const metadata = JSON.stringify({ name: upload.filename, parents: [parent] });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: ${upload.mimeType}\r\n\r\n${upload.content}\r\n--${boundary}--`;
  const response = await call(fetchImpl, UPLOAD_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${upload.token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  return (await response.json()) as DriveFile;
}
