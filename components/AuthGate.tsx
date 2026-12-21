"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { LoadingState } from "./ui";

/**
 * Pages anyone can open without signing in: a shared report carries its own data in the link, and the sign-in
 * window of Microsoft or Dropbox comes back to /oauth-callback, which only hands a code over and closes.
 */
const PUBLIC_PATHS = ["/shared", "/oauth-callback"];

/** When Firebase is set up, the pages show only after signing in with Google. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { status, authError, signIn } = useAuth();

  if (status === "local" || status === "signedIn" || PUBLIC_PATHS.includes(pathname)) return <>{children}</>;
  if (status === "loading") return <LoadingState label="Checking sign-in..." />;

  return (
    <div
      data-testid="sign-in-panel"
      className="mx-auto max-w-md rounded-2xl border border-line/60 bg-surface p-8 text-center shadow-sm"
    >
      <h1 className="text-xl font-semibold">Sign in to see your expenses</h1>
      <p className="mt-2 text-sm text-soft">
        Your expenses are saved in your own private space in the cloud, so you can open them on any device. Only you can
        see them.
      </p>
      <button
        type="button"
        data-testid="sign-in-google"
        onClick={signIn}
        className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-sunken"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.1 38 46.5 31.8 46.5 24.5z"
          />
          <path
            fill="#FBBC05"
            d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"
          />
        </svg>
        Sign in with Google
      </button>
      {authError && (
        <p role="alert" data-testid="auth-error" className="mt-3 text-sm text-danger">
          {authError}
        </p>
      )}
    </div>
  );
}
