/**
 * OneDrive upload (stage 4d). Signs in with Microsoft in a pop-up (PKCE, no server, no secret) and uploads through
 * Microsoft Graph straight from the browser. The only file permission asked for is `Files.ReadWrite.AppFolder`:
 * the app gets its own folder in the user's OneDrive (Apps/<app name>) and cannot see anything else.
 */
import { DriveError } from "./drive";
import { SignInError, type PkceLogin } from "./oauth/popup";

/** The "Application (client) ID" of the app registered in Microsoft Entra. Public by design (no secret). */
export const MS_CLIENT_ID = process.env.NEXT_PUBLIC_MS_CLIENT_ID ?? "";
export const MS_SCOPES = "Files.ReadWrite.AppFolder User.Read";
export const MS_SERVICE = "OneDrive";
export const DEFAULT_ONEDRIVE_FOLDER = "Reports";

const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0";
const GRAPH = "https://graph.microsoft.com/v1.0";

type FetchLike = typeof fetch;

export const ONEDRIVE_NOT_SET_UP =
  "OneDrive is not set up for this site yet: the Microsoft app ID (NEXT_PUBLIC_MS_CLIENT_ID) is missing.";

export function microsoftAuthorizeUrl(values: { challenge: string; state: string; redirectUri: string }): string {
  const params = new URLSearchParams({
    client_id: MS_CLIENT_ID,
    response_type: "code",
    redirect_uri: values.redirectUri,
    response_mode: "query",
    scope: MS_SCOPES,
    state: values.state,
    code_challenge: values.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${AUTHORITY}/authorize?${params.toString()}`;
}

/** Trades the one-time code for an access token. */
export async function microsoftToken(
  login: PkceLogin,
  fetchImpl: FetchLike = fetch,
): Promise<{ token: string; expiresIn: number }> {
  let response: Response;
  try {
    response = await fetchImpl(`${AUTHORITY}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: MS_CLIENT_ID,
        grant_type: "authorization_code",
        code: login.code,
        redirect_uri: login.redirectUri,
        code_verifier: login.verifier,
        scope: MS_SCOPES,
      }).toString(),
    });
  } catch {
    throw new SignInError("Could not reach Microsoft. Check the connection and try again.", "network");
  }
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !body.access_token) {
    const text = body.error_description ?? "";
    if (/AADSTS9002326|AADSTS9002327/.test(text)) {
      throw new SignInError(
        "The Microsoft app is not registered as a single-page application. Add the redirect address under " +
          '"Single-page application" in Microsoft Entra.',
        "setup",
      );
    }
    if (/AADSTS50011/.test(text)) {
      throw new SignInError(
        "This site's address is not in the Microsoft app's redirect addresses. Add it in Microsoft Entra.",
        "setup",
      );
    }
    throw new SignInError(
      `Microsoft did not give access (${body.error ?? `error ${response.status}`}). Please try again.`,
      "refused",
    );
  }
  return { token: body.access_token, expiresIn: body.expires_in ?? 3600 };
}

/** Turns a failed Graph response into a plain message. */
export async function graphErrorFrom(response: Response): Promise<DriveError> {
  let code = "";
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    code = body.error?.code ?? "";
  } catch {
    // Not JSON: keep the status code only.
  }
  if (response.status === 401 || code === "InvalidAuthenticationToken") {
    return new DriveError(
      "Access to OneDrive has expired. Press Export again and allow access, or reconnect OneDrive in Connections.",
      true,
    );
  }
  if (response.status === 403 || code === "accessDenied") {
    return new DriveError(
      "OneDrive refused the upload. Connect OneDrive again and allow access in the Microsoft window.",
      true,
    );
  }
  if (response.status === 507 || code === "quotaLimitReached" || code === "insufficientStorage") {
    return new DriveError("Your OneDrive is full, so the file was not saved.");
  }
  if (response.status === 429 || response.status === 503) {
    return new DriveError("OneDrive is busy right now. Please try again in a minute.");
  }
  return new DriveError(`OneDrive refused the request (error ${response.status}${code ? `, ${code}` : ""}).`);
}

async function graphCall(fetchImpl: FetchLike, url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new DriveError("Could not reach OneDrive. Check the connection and try again.");
  }
  if (!response.ok) throw await graphErrorFrom(response);
  return response;
}

/** The signed-in Microsoft account's email (or name), shown in Connections. */
export async function microsoftAccount(token: string, fetchImpl: FetchLike = fetch): Promise<string> {
  const response = await graphCall(fetchImpl, `${GRAPH}/me?$select=mail,userPrincipalName,displayName`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const me = (await response.json()) as { mail?: string; userPrincipalName?: string; displayName?: string };
  return (me.mail || me.userPrincipalName || me.displayName || "Your Microsoft account").slice(0, 100);
}

/**
 * "/Reports/2026/" -> ["Reports", "2026"]. Characters OneDrive does not allow become "_". At most 5 levels.
 * Empty -> the default folder.
 */
export function oneDriveFolderSegments(folder: string): string[] {
  const parts = folder
    .split(/[\\/]/)
    .map((p) =>
      p
        .replace(/["*:<>?|#%\u0000-\u001f]/g, "_")
        .trim()
        .replace(/[.\s]+$/, "")
        .slice(0, 100),
    )
    .filter((p) => p && p !== "." && p !== "..")
    .slice(0, 5);
  return parts.length ? parts : [DEFAULT_ONEDRIVE_FOLDER];
}

export interface OneDriveUpload {
  token: string;
  folder: string;
  filename: string;
  content: string;
  mimeType: string;
}

export interface OneDriveFile {
  name: string;
  webUrl: string;
  /** Where the file is, e.g. "/Apps/Expense Tracker/Reports". */
  location: string;
}

/** Uploads into the app's own folder. Missing folders are created; a file with the same name is kept (renamed). */
export async function uploadToOneDrive(job: OneDriveUpload, fetchImpl: FetchLike = fetch): Promise<OneDriveFile> {
  const path = [...oneDriveFolderSegments(job.folder), job.filename.replace(/[\\/"*:<>?|#%]/g, "_")]
    .map(encodeURIComponent)
    .join("/");
  const response = await graphCall(
    fetchImpl,
    `${GRAPH}/me/drive/special/approot:/${path}:/content?@microsoft.graph.conflictBehavior=rename`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${job.token}`, "Content-Type": job.mimeType },
      body: job.content,
    },
  );
  const item = (await response.json()) as { name?: string; webUrl?: string; parentReference?: { path?: string } };
  const parent = (item.parentReference?.path ?? "").replace(/^\/drive\/root:/, "").slice(0, 200);
  return {
    name: item.name ?? job.filename,
    webUrl: item.webUrl ?? "",
    location: parent || "your OneDrive app folder",
  };
}
