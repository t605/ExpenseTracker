"use client";

import { useCallback, useRef, useState } from "react";
import { DEMO_ACCOUNT, DESTINATIONS } from "@/lib/cloud/catalog";
import type { DestinationId } from "@/lib/cloud/types";
import { Modal } from "../Modal";
import { useToast } from "../Toasts";
import { useCloud } from "./CloudProvider";
import { useAuth } from "../AuthProvider";
import { ServiceBadge, Spinner, primaryButton, secondaryButton } from "./ui";
import { isOAuthDestination, OAUTH_PROVIDERS } from "@/lib/oauth/providers";

const PERMISSIONS: Record<string, string[]> = {
  sheets: [
    "Create spreadsheets in your account",
    "Write rows into spreadsheets it created",
    "Nothing else: it cannot read your other files",
  ],
  storage: [
    "Create files in one folder",
    "Update files it created before",
    "Nothing else: it cannot read your other files",
  ],
  appFolder: [
    "Create files in its own app folder",
    "See your account's name and email",
    "Nothing else: it cannot see your other files",
  ],
};

/**
 * The connect dialog. For Google Drive and Google Sheets it is real: "Allow access" opens Google's own window,
 * where the user allows access to the files this app creates (both share that one access). OneDrive is real too:
 * Microsoft's window opens, and the user picks any Microsoft account there (Dropbox works the same way). For the other services it is still a
 * pretend consent screen:
 * no password is asked for, nothing is requested from any service, and the "account" is a fixed demo name.
 */
export function ConnectModal({ destination, onClose }: { destination: DestinationId; onClose: () => void }) {
  const { connect } = useCloud();
  const { user } = useAuth();
  const toast = useToast();
  const info = DESTINATIONS[destination];
  const [authorizing, setAuthorizing] = useState(false);
  const authorizingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // The dialog must not close in the middle of "authorizing".
  const guardedClose = useCallback(() => {
    if (!authorizingRef.current) onClose();
  }, [onClose]);

  function allow() {
    if (info.real) {
      void allowReal();
      return;
    }
    authorizingRef.current = true;
    setAuthorizing(true);
    window.setTimeout(() => {
      connect(destination);
      toast(`${info.label} connected (demo account)`);
      authorizingRef.current = false;
      onClose();
    }, 1300);
  }

  // Google Drive / Sheets / OneDrive / Dropbox: the sign-in window opens at once (straight from the click, or the browser would block it).
  async function allowReal() {
    setError(null);
    authorizingRef.current = true;
    setAuthorizing(true);
    const problem = await connect(destination);
    authorizingRef.current = false;
    setAuthorizing(false);
    if (problem) {
      setError(problem);
      return;
    }
    toast(`${info.label} connected`);
    onClose();
  }

  const oauth = isOAuthDestination(destination) ? OAUTH_PROVIDERS[destination] : null;
  const permissions = PERMISSIONS[info.kind === "sheets" ? "sheets" : oauth ? "appFolder" : "storage"];

  return (
    <Modal title={`Connect ${info.label}`} onClose={guardedClose}>
      <div className="flex items-center gap-3">
        <ServiceBadge destination={destination} size="lg" />
        <p className="text-sm text-soft">
          <span className="font-semibold">Expense Tracker</span> would like access to your {info.label} account.
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-line/60 p-3">
        <p className="text-xs font-medium text-muted">Signing in as</p>
        <p className="text-sm font-medium text-ink" data-testid="connect-account">
          {oauth ? `Your ${oauth.service} account` : info.real ? (user?.email ?? "Your Google account") : DEMO_ACCOUNT}
        </p>
        <p className="text-xs text-muted">
          {oauth
            ? `The account you choose in the ${oauth.service} window`
            : info.real
              ? "The Google account you signed in with"
              : "A demo account"}
        </p>
      </div>

      <ul className="mt-4 space-y-1.5 text-sm text-soft">
        {permissions.map((p) => (
          <li key={p} className="flex gap-2">
            <span className="text-ok" aria-hidden="true">
              &#10003;
            </span>
            {p}
          </li>
        ))}
      </ul>

      {oauth ? (
        <p className="mt-4 rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent-soft">
          A {oauth.service} window opens next. Sign in and allow access there. The access lasts about an hour and is
          never saved, so {oauth.service} may ask again later. You can remove it any time in your {oauth.service}{" "}
          account settings.
        </p>
      ) : info.real ? (
        <p className="mt-4 rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent-soft">
          A Google window opens next. Allow access there. The access lasts about an hour and is never saved, so Google
          may ask again later. You can remove it any time in your Google Account, under Security, Third-party apps.
        </p>
      ) : (
        <p className="mt-4 rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent-soft">
          Demo only: no password is needed and nothing is sent to {info.label}. Real integration needs a server and a
          registered app with {info.label}.
        </p>
      )}

      {error && (
        <p
          role="alert"
          data-testid="connect-error"
          className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger-soft"
        >
          {error}
        </p>
      )}

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={guardedClose} disabled={authorizing} className={secondaryButton}>
          Cancel
        </button>
        <button type="button" onClick={allow} disabled={authorizing} className={primaryButton} aria-busy={authorizing}>
          {authorizing ? (
            <>
              <Spinner /> Authorizing...
            </>
          ) : (
            "Allow access"
          )}
        </button>
      </div>
    </Modal>
  );
}
