"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from "firebase/auth";
import { getFirebase } from "@/lib/firebase/client";

/**
 * "local": Firebase is not set up, expenses stay in this browser (as before stage 2).
 * "loading": checking whether someone is already signed in.
 */
export type AuthStatus = "local" | "loading" | "signedOut" | "signedIn";

export interface AuthUser {
  uid: string;
  name: string;
  email: string;
}

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  /** A plain message when signing in or out failed. */
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Plain words for the sign-in errors people actually meet. */
function describeSignInError(error: unknown): string | null {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  if (code === "auth/popup-blocked")
    return "The browser blocked the Google window. Allow pop-ups for this site and try again.";
  if (code === "auth/unauthorized-domain")
    return "This website address is not allowed to sign in yet. Add it to Authorized domains in the Firebase console.";
  if (code === "auth/network-request-failed")
    return "Could not reach Google. Check the internet connection and try again.";
  if (code === "auth/operation-not-allowed")
    return "Google sign-in is turned off for this project. Turn on Google in Authentication > Sign-in method in the Firebase console. (auth/operation-not-allowed)";
  if (code === "auth/configuration-not-found")
    return "Authentication is not set up in this Firebase project yet. Open Authentication in the Firebase console and press Get started. (auth/configuration-not-found)";
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid.-please-pass-a-valid-api-key.")
    return `The Firebase settings in .env.local look wrong. Check the API key. (${code})`;
  return code ? `Signing in did not work. Please try again. (${code})` : "Signing in did not work. Please try again.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const fb = getFirebase();
    if (!fb) {
      setStatus("local");
      return;
    }
    return onAuthStateChanged(fb.auth, (u) => {
      if (u) {
        setUser({ uid: u.uid, name: u.displayName ?? u.email ?? "Signed in", email: u.email ?? "" });
        setStatus("signedIn");
      } else {
        setUser(null);
        setStatus("signedOut");
      }
    });
  }, []);

  const signIn = useCallback(async () => {
    const fb = getFirebase();
    if (!fb) return;
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(fb.auth, provider);
    } catch (error) {
      console.error("Google sign-in failed", error);
      setAuthError(describeSignInError(error));
    }
  }, []);

  const signOut = useCallback(async () => {
    const fb = getFirebase();
    if (!fb) return;
    setAuthError(null);
    try {
      await fbSignOut(fb.auth);
    } catch {
      setAuthError("Signing out did not work. Please try again.");
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, authError, signIn, signOut }),
    [status, user, authError, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
