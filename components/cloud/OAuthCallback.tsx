"use client";

import { useEffect, useState } from "react";
import { deliverCallback } from "@/lib/oauth/popup";

/**
 * The sign-in window of Microsoft (and later Dropbox) comes back here with a one-time code. This page hands the code
 * to the Expense Tracker window that asked for it (see lib/oauth/popup.ts) and closes itself.
 */
export function OAuthCallback() {
  const [done, setDone] = useState<boolean | null>(null);

  useEffect(() => {
    let ok = false;
    try {
      ok = deliverCallback(window.location.search);
    } catch {
      ok = false;
    }
    setDone(ok);
    if (ok) window.setTimeout(() => window.close(), 300);
  }, []);

  return (
    <div
      data-testid="oauth-callback"
      className="mx-auto max-w-md rounded-2xl border border-line/60 bg-surface p-8 text-center"
    >
      <p className="text-sm text-soft">
        {done === null
          ? "Finishing sign-in..."
          : done
            ? "Signed in. This window closes by itself; if it does not, you can close it."
            : "This page is only used during sign-in. You can close this window."}
      </p>
    </div>
  );
}
