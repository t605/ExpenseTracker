import { GoogleAuthProvider, reauthenticateWithPopup, type Auth } from "firebase/auth";
import { DRIVE_SCOPE } from "../drive";

/**
 * Asks the signed-in user, in a Google pop-up, to let Expense Tracker use Google Drive (only files it creates).
 * The access token Google returns lasts about an hour. It is kept in memory only, never saved, so after a
 * reload or an hour the user is asked again. The pop-up must be opened straight from a click.
 */
export interface DriveAccess {
  /** The Firebase user this access belongs to. It is never used for anyone else. */
  uid: string;
  token: string;
  email: string;
  /** Milliseconds since 1970. A little earlier than Google's real expiry, to be safe. */
  expiresAt: number;
}

const TOKEN_LIFETIME_MS = 55 * 60 * 1000;

let current: DriveAccess | null = null;

/** The access of this user, if it has not expired. Another user's access is never returned. */
export function currentDriveAccess(uid: string | null, now: number = Date.now()): DriveAccess | null {
  return current && uid && current.uid === uid && current.expiresAt > now ? current : null;
}

export function forgetDriveAccess(): void {
  current = null;
}

export function driveAccessError(error: unknown, service = "Google Drive"): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
    case "auth/user-cancelled":
      return `${service} was not connected: the Google window was closed before access was allowed.`;
    case "auth/popup-blocked":
      return "The browser blocked the Google window. Allow pop-ups for this site and try again.";
    case "auth/user-mismatch":
      return "Choose the same Google account you signed in to Expense Tracker with.";
    case "auth/network-request-failed":
      return "Could not reach Google. Check the connection and try again.";
    case "app/not-signed-in":
      return `${service} needs you to be signed in with Google. Sign in at the top of the page first.`;
    default:
      return `${service} could not be connected. Please try again.${code ? ` (${code})` : ""}`;
  }
}

export async function requestDriveAccess(auth: Auth): Promise<DriveAccess> {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error("Not signed in"), { code: "app/not-signed-in" });
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  if (user.email) provider.setCustomParameters({ login_hint: user.email });
  const result = await reauthenticateWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw Object.assign(new Error("No access token"), { code: "app/no-token" });
  current = {
    uid: user.uid,
    token,
    email: result.user.email ?? user.email ?? "",
    expiresAt: Date.now() + TOKEN_LIFETIME_MS,
  };
  return current;
}
