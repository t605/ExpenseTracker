/**
 * Sign-in with another service (Microsoft, Dropbox) in a pop-up window, without a server and without a client
 * secret. It uses the standard "authorization code with PKCE" flow that these services offer for web apps:
 *
 * 1. On the click, an empty window opens at once (later the browser would block it).
 * 2. A random "verifier" is made and its SHA-256 "challenge" goes to the service with a random "state".
 * 3. The service sends the window back to /oauth-callback on this site with a one-time code.
 *    That page puts the code in localStorage under the state, and closes itself.
 * 4. This window picks the code up, checks the state, and trades it (with the verifier) for an access token.
 *
 * localStorage is used for the hand-over because it works even when a sign-in page cuts the link between the two
 * windows. The code is useless without the verifier, which stays in this window's memory, and it is removed at once.
 */

export const OAUTH_RESULT_PREFIX = "expense-tracker:oauth:";
const STATE_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;
const POPUP_NAME = "expense-tracker-sign-in";
const POPUP_FEATURES = "popup=yes,width=520,height=700";
/** How long the sign-in window may stay open before giving up. */
export const SIGN_IN_TIMEOUT_MS = 5 * 60_000;
/** After the window closes, a short wait in case its last message is still on the way. */
const CLOSED_GRACE_MS = 1500;
const POLL_MS = 250;

/** An error with a message that can be shown to the user as is. */
export class SignInError extends Error {
  constructor(
    message: string,
    readonly reason: "cancelled" | "blocked" | "timeout" | "refused" | "state" | "setup" | "network" | "other",
  ) {
    super(message);
    this.name = "SignInError";
  }
}

export interface CallbackResult {
  state: string;
  code: string;
  error: string;
  errorDescription: string;
}

function base64Url(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A random URL-safe string (43 characters for 32 bytes). */
export function randomToken(bytes = 32): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return base64Url(data);
}

/** The PKCE "S256" challenge for a verifier. */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

/** The address the services send the window back to. It must be registered with each service exactly. */
export function oauthRedirectUri(origin: string = window.location.origin): string {
  return `${origin}/oauth-callback`;
}

/** Reads what the service put in the callback address (`?code=...&state=...` or `?error=...`). */
export function parseCallback(search: string): CallbackResult | null {
  const params = new URLSearchParams(search);
  const state = params.get("state") ?? "";
  if (!STATE_PATTERN.test(state)) return null;
  return {
    state,
    code: (params.get("code") ?? "").slice(0, 4000),
    error: (params.get("error") ?? "").slice(0, 100),
    errorDescription: (params.get("error_description") ?? "").slice(0, 300),
  };
}

/** Run by the /oauth-callback page: hands the result to the window that asked, then closes. */
export function deliverCallback(search: string, storage: Storage = window.localStorage): boolean {
  const result = parseCallback(search);
  if (!result) return false;
  storage.setItem(OAUTH_RESULT_PREFIX + result.state, JSON.stringify(result));
  return true;
}

/** Opens the empty sign-in window. Call it straight from a click, before any await. */
export function openSignInWindow(): Window | null {
  try {
    return window.open("about:blank", POPUP_NAME, POPUP_FEATURES);
  } catch {
    return null;
  }
}

export interface PkceLogin {
  code: string;
  verifier: string;
  redirectUri: string;
}

export interface PkceOptions {
  /** Builds the service's sign-in address from the PKCE values. */
  authorizeUrl: (values: { challenge: string; state: string; redirectUri: string }) => string;
  /** The service's name for messages, e.g. "Microsoft". */
  service: string;
  storage?: Storage;
  timeoutMs?: number;
}

/** Sends the already-open window to the service and waits for the one-time code. */
export async function runPkceLogin(popup: Window | null, options: PkceOptions): Promise<PkceLogin> {
  const storage = options.storage ?? window.localStorage;
  if (!popup) {
    throw new SignInError(
      "The browser blocked the sign-in window. Allow pop-ups for this site and try again.",
      "blocked",
    );
  }
  const verifier = randomToken(48);
  const state = randomToken(24);
  const redirectUri = oauthRedirectUri();
  const challenge = await pkceChallenge(verifier);
  const key = OAUTH_RESULT_PREFIX + state;
  storage.removeItem(key);
  try {
    popup.location.href = options.authorizeUrl({ challenge, state, redirectUri });
  } catch {
    throw new SignInError(`The ${options.service} window could not be opened. Please try again.`, "blocked");
  }

  const result = await new Promise<CallbackResult>((resolve, reject) => {
    const started = Date.now();
    let closedAt = 0;
    const timer = window.setInterval(() => {
      const raw = storage.getItem(key);
      if (raw) {
        window.clearInterval(timer);
        storage.removeItem(key);
        try {
          const parsed = JSON.parse(raw) as CallbackResult;
          if (parsed.state !== state) throw new Error("state");
          resolve(parsed);
        } catch {
          reject(new SignInError(`The ${options.service} sign-in answer did not match. Please try again.`, "state"));
        }
        return;
      }
      const now = Date.now();
      if (popup.closed) {
        closedAt = closedAt || now;
        if (now - closedAt > CLOSED_GRACE_MS) {
          window.clearInterval(timer);
          reject(new SignInError(`The ${options.service} window was closed before access was allowed.`, "cancelled"));
        }
      } else if (now - started > (options.timeoutMs ?? SIGN_IN_TIMEOUT_MS)) {
        window.clearInterval(timer);
        popup.close();
        reject(new SignInError(`The ${options.service} sign-in took too long. Please try again.`, "timeout"));
      }
    }, POLL_MS);
  });

  if (result.error) {
    const cancelled = result.error === "access_denied";
    throw new SignInError(
      cancelled
        ? `Access was not allowed in the ${options.service} window.`
        : `${options.service} refused the sign-in (${result.error}).${result.errorDescription ? ` ${result.errorDescription}` : ""}`,
      cancelled ? "cancelled" : "refused",
    );
  }
  if (!result.code) throw new SignInError(`${options.service} sent no sign-in code. Please try again.`, "refused");
  return { code: result.code, verifier, redirectUri };
}
