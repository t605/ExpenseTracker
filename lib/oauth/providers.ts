import type { DestinationId } from "../cloud/types";
import {
  MS_CLIENT_ID,
  ONEDRIVE_NOT_SET_UP,
  microsoftAccount,
  microsoftAuthorizeUrl,
  microsoftToken,
} from "../onedrive";
import { DROPBOX_APP_KEY, DROPBOX_NOT_SET_UP, dropboxAccount, dropboxAuthorizeUrl, dropboxToken } from "../dropbox";
import type { ProviderId } from "./access";
import type { PkceLogin } from "./popup";

/** What the app needs to sign in to one service with the pop-up (see popup.ts). */
export interface OAuthProvider {
  /** The name used in messages ("The Microsoft window was closed..."). */
  service: string;
  clientId: string;
  /** Shown when the site was built without this service's public app id. */
  notSetUp: string;
  authorizeUrl: (values: { challenge: string; state: string; redirectUri: string }) => string;
  token: (login: PkceLogin) => Promise<{ token: string; expiresIn: number }>;
  account: (token: string) => Promise<string>;
}

export const OAUTH_PROVIDERS: Record<ProviderId, OAuthProvider> = {
  onedrive: {
    service: "Microsoft",
    clientId: MS_CLIENT_ID,
    notSetUp: ONEDRIVE_NOT_SET_UP,
    authorizeUrl: microsoftAuthorizeUrl,
    token: (login) => microsoftToken(login),
    account: (token) => microsoftAccount(token),
  },
  dropbox: {
    service: "Dropbox",
    clientId: DROPBOX_APP_KEY,
    notSetUp: DROPBOX_NOT_SET_UP,
    authorizeUrl: dropboxAuthorizeUrl,
    token: (login) => dropboxToken(login),
    account: (token) => dropboxAccount(token),
  },
};

/** Services that sign in with their own pop-up (not Google). */
export function isOAuthDestination(destination: DestinationId): destination is ProviderId {
  return destination in OAUTH_PROVIDERS;
}
