"use client";

import { useAuth } from "./AuthProvider";

/** Who is signed in, and the sign-out button. Shows nothing when Firebase is not set up. */
export function AuthMenu() {
  const { status, user, authError, signOut } = useAuth();
  if (status !== "signedIn" || !user) return null;
  return (
    <div className="flex items-center gap-2">
      <span
        data-testid="user-name"
        title={user.email}
        className="hidden max-w-[10rem] truncate text-sm text-slate-600 md:inline"
      >
        {user.name}
      </span>
      <button
        type="button"
        data-testid="sign-out"
        onClick={signOut}
        className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Sign out
      </button>
      {authError && (
        <span role="alert" data-testid="auth-error" className="text-xs text-red-600">
          {authError}
        </span>
      )}
    </div>
  );
}
