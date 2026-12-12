/**
 * Dropbox upload (stage 4e). Signs in with Dropbox in a pop-up (PKCE, no server, no secret) and uploads through the
 * Dropbox API straight from the browser. The Dropbox app is an "App folder" app: it gets one folder of its own
 * (Apps/<app name>) and cannot see anything else. Permissions: `files.content.write` and `account_info.read`.
 */
import { DriveError } from "./drive";
import { SignInError, type PkceLogin } from "./oauth/popup";

/** The "App key" from the Dropbox App Console. Public by design (the app secret is never used). */
export const DROPBOX_APP_KEY = process.env.NEXT_PUBLIC_DROPBOX_APP_KEY ?? "";
export const DROPBOX_SCOPES = "files.content.write account_info.read";
export const DEFAULT_DROPBOX_FOLDER = "Reports";

type FetchLike = typeof fetch;

export const DROPBOX_NOT_SET_UP =
  "Dropbox is not set up for this site yet: the Dropbox app key (NEXT_PUBLIC_DROPBOX_APP_KEY) is missing.";

export function dropboxAuthorizeUrl(values: { challenge: string; state: string; redirectUri: string }): string {
  const params = new URLSearchParams({
    client_id: DROPBOX_APP_KEY,
    response_type: "code",
    redirect_uri: values.redirectUri,
    state: values.state,
    code_challenge: values.challenge,
    code_challenge_method: "S256",
    // "online": a short-lived token only, no refresh token (nothing is kept after the page closes).
    token_access_type: "online",
    scope: DROPBOX_SCOPES,
  });
  return `https://www.dropbox.com/oauth2/authorize?${params.toString()}`;
}

/** Trades the one-time code for an access token. */
export async function dropboxToken(
  login: PkceLogin,
  fetchImpl: FetchLike = fetch,
): Promise<{ token: string; expiresIn: number }> {
  let response: Response;
  try {
    response = await fetchImpl("https://api.dropboxapi.com/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DROPBOX_APP_KEY,
        grant_type: "authorization_code",
        code: login.code,
        redirect_uri: login.redirectUri,
        code_verifier: login.verifier,
      }).toString(),
    });
  } catch {
    throw new SignInError("Could not reach Dropbox. Check the connection and try again.", "network");
  }
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !body.access_token) {
    if (/redirect_uri/i.test(body.error_description ?? "")) {
      throw new SignInError(
        "This site's address is not in the Dropbox app's redirect addresses. Add it in the Dropbox App Console.",
        "setup",
      );
    }
    throw new SignInError(
      `Dropbox did not give access (${body.error ?? `error ${response.status}`}). Please try again.`,
      "refused",
    );
  }
  return { token: body.access_token, expiresIn: body.expires_in ?? 14400 };
}

/** Turns a failed Dropbox API response into a plain message. */
export async function dropboxErrorFrom(response: Response): Promise<DriveError> {
  let summary = "";
  try {
    const text = await response.text();
    try {
      summary = (JSON.parse(text) as { error_summary?: string }).error_summary ?? text;
    } catch {
      summary = text;
    }
  } catch {
    // Keep the status code only.
  }
  summary = summary.slice(0, 200);
  if (/missing_scope/.test(summary)) {
    return new DriveError(
      "The Dropbox app is missing a permission (files.content.write or account_info.read). Turn it on under " +
        "Permissions in the Dropbox App Console, then connect Dropbox again.",
      true,
    );
  }
  if (response.status === 401) {
    return new DriveError(
      "Access to Dropbox has expired. Press Export again and allow access, or reconnect Dropbox in Connections.",
      true,
    );
  }
  if (/insufficient_space/.test(summary)) return new DriveError("Your Dropbox is full, so the file was not saved.");
  if (/disallowed_name|malformed_path/.test(summary)) {
    return new DriveError("Dropbox did not accept that folder or file name. Try a simpler folder name.");
  }
  if (response.status === 429 || /too_many/.test(summary)) {
    return new DriveError("Dropbox is busy right now. Please try again in a minute.");
  }
  return new DriveError(`Dropbox refused the request (error ${response.status}${summary ? `, ${summary}` : ""}).`);
}

async function dropboxCall(fetchImpl: FetchLike, url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new DriveError("Could not reach Dropbox. Check the connection and try again.");
  }
  if (!response.ok) throw await dropboxErrorFrom(response);
  return response;
}

/** The signed-in Dropbox account's email (or name), shown in Connections. */
export async function dropboxAccount(token: string, fetchImpl: FetchLike = fetch): Promise<string> {
  // This call takes no arguments, so it is sent with no body and no Content-Type.
  const response = await dropboxCall(fetchImpl, "https://api.dropboxapi.com/2/users/get_current_account", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const me = (await response.json()) as { email?: string; name?: { display_name?: string } };
  return (me.email || me.name?.display_name || "Your Dropbox account").slice(0, 100);
}

/** "/Reports/2026/" -> ["Reports", "2026"]. Unsafe characters become "_". At most 5 levels. Empty -> default. */
export function dropboxFolderSegments(folder: string): string[] {
  const parts = folder
    .split(/[\\/]/)
    .map((p) =>
      p
        .replace(/["*:<>?|\u0000-\u001f]/g, "_")
        .trim()
        .replace(/[.\s]+$/, "")
        .slice(0, 100),
    )
    .filter((p) => p && p !== "." && p !== "..")
    .slice(0, 5);
  return parts.length ? parts : [DEFAULT_DROPBOX_FOLDER];
}

/** The Dropbox-API-Arg header must be plain ASCII, so other characters are written as \uXXXX (as Dropbox asks). */
export function dropboxApiArg(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

export interface DropboxUpload {
  token: string;
  folder: string;
  filename: string;
  content: string;
}

export interface DropboxFile {
  name: string;
  /** The path inside the app folder, e.g. "/Reports/expenses.csv". */
  path: string;
}

/** Uploads into the app folder. Missing folders are created; a file with the same name is kept (renamed). */
export async function uploadToDropbox(job: DropboxUpload, fetchImpl: FetchLike = fetch): Promise<DropboxFile> {
  const path = "/" + [...dropboxFolderSegments(job.folder), job.filename.replace(/[\\/"*:<>?|]/g, "_")].join("/");
  const response = await dropboxCall(fetchImpl, "https://content.dropboxapi.com/2/files/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${job.token}`,
      "Content-Type": "application/octet-stream",
      "Dropbox-API-Arg": dropboxApiArg({ path, mode: "add", autorename: true, mute: false }),
    },
    body: job.content,
  });
  const item = (await response.json()) as { name?: string; path_display?: string };
  return { name: item.name ?? job.filename, path: (item.path_display ?? path).slice(0, 300) };
}
