/**
 * Access tokens for Microsoft (OneDrive) and Dropbox. Like the Google access, they are kept in memory only and never
 * saved, and each one belongs to the person who allowed it: another user of the same browser never gets it.
 */
export type ProviderId = "onedrive" | "dropbox";

export interface ProviderAccess {
  /** The app user this access belongs to (the Firebase user id, or "local" without Firebase). */
  uid: string;
  token: string;
  /** The service account's email or name, shown in Connections. */
  account: string;
  /** Milliseconds since 1970, a little earlier than the service's own expiry. */
  expiresAt: number;
}

const store = new Map<ProviderId, ProviderAccess>();

/** Two minutes are kept in hand so an upload does not start with a token that is about to run out. */
export function accessExpiry(expiresInSeconds: unknown, now: number = Date.now()): number {
  const seconds = typeof expiresInSeconds === "number" && expiresInSeconds > 0 ? expiresInSeconds : 3600;
  return now + Math.max(60, seconds - 120) * 1000;
}

export function currentAccess(
  provider: ProviderId,
  uid: string | null,
  now: number = Date.now(),
): ProviderAccess | null {
  const access = store.get(provider);
  return access && uid && access.uid === uid && access.expiresAt > now ? access : null;
}

export function saveAccess(provider: ProviderId, access: ProviderAccess): void {
  store.set(provider, access);
}

/** Forgets one service's access, or all of them. */
export function forgetAccess(provider?: ProviderId): void {
  if (provider) store.delete(provider);
  else store.clear();
}
