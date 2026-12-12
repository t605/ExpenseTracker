"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { downloadCSV } from "@/lib/csv";
import { newId } from "@/lib/storage";
import { DEMO_ACCOUNT, DESTINATIONS, SCHEDULE_DESTINATIONS } from "@/lib/cloud/catalog";
import { isDue, nextRunOf } from "@/lib/cloud/schedule";
import { createSerialQueue } from "@/lib/cloud/queue";
import { buildReport, reportToCSV } from "@/lib/cloud/templates";
import { deliveryFailure, deliverySteps, simulateDelivery } from "@/lib/cloud/simulate";
import {
  buildShareUrl,
  checkShareable,
  createSharePayload,
  decodeShare,
  encodeShare,
  expiryFrom,
  type ExpiryChoice,
} from "@/lib/cloud/share";
import {
  CLOUD_STORAGE_KEY,
  cloudStorageKey,
  EMPTY_CLOUD_STATE,
  MAX_HISTORY,
  MAX_SHARES,
  MAX_STORED_URL,
  safeFileLink,
  sanitizeCloudState,
  skippedEntry,
} from "@/lib/cloud/state";
import { byteLength, isValidEmail, sha256Hex } from "@/lib/cloud/util";
import type {
  CloudState,
  DestinationId,
  ExportRequest,
  HistoryEntry,
  Schedule,
  ShareRecord,
  TemplateId,
  Trigger,
} from "@/lib/cloud/types";
import { useExpenses } from "../ExpensesProvider";
import { useCurrency } from "../CurrencyProvider";
import { useToast } from "../Toasts";
import { useAuth } from "../AuthProvider";
import { getFirebase } from "@/lib/firebase/client";
import {
  currentDriveAccess,
  driveAccessError,
  forgetDriveAccess,
  requestDriveAccess,
} from "@/lib/firebase/driveAccess";
import { DriveError, expiredMessage, uploadToDrive } from "@/lib/drive";
import { createSpreadsheet } from "@/lib/sheets";
import { uploadToOneDrive } from "@/lib/onedrive";
import { uploadToDropbox } from "@/lib/dropbox";
import { mailDraftFor, mailtoLink, openMailDraft } from "@/lib/mail";
import { accessExpiry, currentAccess, forgetAccess, saveAccess, type ProviderId } from "@/lib/oauth/access";
import { openSignInWindow, runPkceLogin, SignInError } from "@/lib/oauth/popup";
import { isOAuthDestination, OAUTH_PROVIDERS } from "@/lib/oauth/providers";

/** What is happening right now (shown in the sync bar and in the export flow). */
export interface Activity {
  title: string;
  steps: string[];
  index: number;
  trigger: Trigger;
}

export type ScheduleDraft = Pick<
  Schedule,
  "name" | "template" | "destination" | "frequency" | "hour" | "weekday" | "dayOfMonth" | "recipient"
>;

export interface ShareResult {
  record: ShareRecord;
  url: string;
}

interface CloudValue {
  /** False until localStorage has been read in the browser. */
  loaded: boolean;
  storageError: string | null;
  state: CloudState;
  activity: Activity | null;
  /**
   * Demo services connect at once. Google Drive and Sheets open Google's window, OneDrive Microsoft's, Dropbox its own.
   * Returns an error message, or null.
   */
  connect: (destination: DestinationId) => Promise<string | null>;
  /**
   * Before a real upload: makes sure there is a fresh access (opens the Google, Microsoft or Dropbox window when needed).
   * Call it straight from the click. Returns an error message, or null when the export can go ahead.
   */
  prepareExport: (destination: DestinationId) => Promise<string | null>;
  disconnect: (destination: DestinationId) => void;
  setFolder: (destination: DestinationId, folder: string) => void;
  addSchedule: (draft: ScheduleDraft) => string | null;
  setScheduleEnabled: (id: string, enabled: boolean) => void;
  removeSchedule: (id: string) => void;
  /** Demo helper: pretend the app was closed for a month, so the next check runs a catch-up. */
  pretendAway: (id: string) => void;
  runScheduleNow: (id: string) => Promise<void>;
  runExport: (request: ExportRequest) => Promise<HistoryEntry>;
  clearHistory: () => void;
  createShare: (opts: { template: TemplateId; expiry: ExpiryChoice; allowDownload: boolean }) => Promise<ShareResult>;
  revokeShare: (id: string) => void;
  removeShare: (id: string) => void;
}

const CloudContext = createContext<CloudValue | null>(null);

/** Google Drive and Google Sheets are real and share one Google access (only files the app creates). */
const isGoogle = (destination: DestinationId) => destination === "gdrive" || destination === "sheets";

const CHECK_EVERY_MS = 30_000;
/** A scheduled run later than this counts as a catch-up ("ran when you opened the app"). */
const LATE_AFTER_MS = 5 * 60_000;

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const { expenses, loaded: expensesLoaded } = useExpenses();
  const { currency } = useCurrency();
  const toast = useToast();

  const { status, user } = useAuth();
  const statusRef = useRef(status);
  statusRef.current = status;
  /**
   * Whose settings are shown: "local" without Firebase, the user's id when signed in,
   * null while signed out or still checking (then nothing is read or saved).
   */
  const owner: string | null = status === "local" ? "local" : status === "signedIn" && user ? user.uid : null;
  const ownerRef = useRef(owner);
  ownerRef.current = owner;

  const [state, setState] = useState<CloudState>(EMPTY_CLOUD_STATE);
  /** The owner whose settings are in `state`; saving always goes to this owner's key. */
  const [stateOwner, setStateOwner] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);

  // Latest values for code that runs later (timers, awaited steps) without re-creating callbacks.
  const stateRef = useRef(state);
  const expensesRef = useRef(expenses);
  const currencyRef = useRef(currency);
  const readOk = useRef(false);
  // Every export goes through this queue, so two exports can never overlap (manual or scheduled).
  const queueRef = useRef(createSerialQueue());
  const checkingRef = useRef(false);
  const checkNowRef = useRef<() => void>(() => {});
  useEffect(() => {
    stateRef.current = state;
    expensesRef.current = expenses;
    currencyRef.current = currency;
  });

  // Read when the owner is known or changes (sign-in, sign-out, another user).
  // Never write back before a successful read (it could wipe saved data).
  useEffect(() => {
    readOk.current = false;
    // Google, Microsoft and Dropbox access belongs to the person who allowed it: drop it whenever the user changes.
    forgetDriveAccess();
    forgetAccess();
    setActivity(null);
    setStorageError(null);
    setState(EMPTY_CLOUD_STATE);
    setStateOwner(owner);
    if (owner === null) {
      // Signed out: show nothing. Still checking: keep the loading screen.
      setLoaded(status === "signedOut");
      return;
    }
    try {
      if (owner !== "local") {
        // Before this fix all users of a browser shared one key. Its owner is unknown, so it is not
        // given to anyone: it is removed.
        window.localStorage.removeItem(CLOUD_STORAGE_KEY);
      }
      const text = window.localStorage.getItem(cloudStorageKey(owner));
      if (text) setState(sanitizeCloudState(JSON.parse(text)));
      readOk.current = true;
    } catch {
      setStorageError("Your saved cloud settings could not be read, so changes will not be saved.");
    }
    setLoaded(true);
  }, [owner, status]);

  useEffect(() => {
    if (!loaded || !readOk.current || stateOwner === null || stateOwner !== ownerRef.current) return;
    try {
      window.localStorage.setItem(cloudStorageKey(stateOwner), JSON.stringify(state));
      setStorageError(null);
    } catch {
      setStorageError("Could not save cloud settings in this browser (storage may be full or blocked).");
    }
  }, [state, stateOwner, loaded]);

  /* ---------- connections ---------- */

  const saveConnection = useCallback((destination: DestinationId, account: string) => {
    setState((s) => ({
      ...s,
      connections: [
        ...s.connections.filter((c) => c.destination !== destination),
        {
          destination,
          account,
          connectedAt: new Date().toISOString(),
          folder:
            s.connections.find((c) => c.destination === destination)?.folder ?? DESTINATIONS[destination].defaultFolder,
        },
      ],
    }));
  }, []);

  /**
   * Opens Google's window for access to the files the app creates (used by Google Drive and Google Sheets,
   * which share one access). Must run straight from a click (no await before it).
   */
  const askForGoogle = useCallback(
    async (destination: DestinationId): Promise<string | null> => {
      const label = DESTINATIONS[destination].label;
      const fb = getFirebase();
      if (!fb || statusRef.current !== "signedIn") {
        return `${label} needs you to be signed in with Google. Sign in at the top of the page first.`;
      }
      try {
        const access = await requestDriveAccess(fb.auth);
        saveConnection(destination, access.email);
        return null;
      } catch (e) {
        return driveAccessError(e, label);
      }
    },
    [saveConnection],
  );

  /**
   * OneDrive and Dropbox: open the service's own sign-in window. Must run straight from a click:
   * the window is opened before the first await, or the browser would block it.
   */
  const askForOAuth = useCallback(
    async (destination: ProviderId): Promise<string | null> => {
      const label = DESTINATIONS[destination].label;
      const provider = OAUTH_PROVIDERS[destination];
      const uid = ownerRef.current;
      if (!uid) return `${label} needs you to be signed in. Sign in at the top of the page first.`;
      if (!provider.clientId) return provider.notSetUp;
      const popup = openSignInWindow();
      try {
        const login = await runPkceLogin(popup, { authorizeUrl: provider.authorizeUrl, service: provider.service });
        const { token, expiresIn } = await provider.token(login);
        const account = await provider.account(token);
        // Someone else signed in to Expense Tracker meanwhile: this access is not theirs.
        if (ownerRef.current !== uid) return `${label} was not connected because the signed-in user changed.`;
        saveAccess(destination, { uid, token, account, expiresAt: accessExpiry(expiresIn) });
        saveConnection(destination, account);
        return null;
      } catch (e) {
        if (popup && !popup.closed) popup.close();
        if (e instanceof SignInError || e instanceof DriveError) return e.message;
        return `${label} could not be connected. Please try again.`;
      }
    },
    [saveConnection],
  );

  const connect = useCallback(
    async (destination: DestinationId): Promise<string | null> => {
      if (isGoogle(destination)) return askForGoogle(destination);
      if (isOAuthDestination(destination)) return askForOAuth(destination);
      saveConnection(destination, DEMO_ACCOUNT);
      return null;
    },
    [askForGoogle, askForOAuth, saveConnection],
  );

  const prepareExport = useCallback(
    async (destination: DestinationId): Promise<string | null> => {
      if (isGoogle(destination)) return currentDriveAccess(ownerRef.current) ? null : askForGoogle(destination);
      if (isOAuthDestination(destination)) {
        return currentAccess(destination, ownerRef.current) ? null : askForOAuth(destination);
      }
      return null;
    },
    [askForGoogle, askForOAuth],
  );

  const disconnect = useCallback((destination: DestinationId) => {
    if (isGoogle(destination)) forgetDriveAccess();
    if (isOAuthDestination(destination)) forgetAccess(destination);
    setState((s) => ({
      ...s,
      connections: s.connections.filter((c) => c.destination !== destination),
      // A schedule cannot deliver to a service that is no longer connected.
      schedules: s.schedules.map((x) => (x.destination === destination ? { ...x, enabled: false } : x)),
    }));
  }, []);

  const setFolder = useCallback((destination: DestinationId, folder: string) => {
    setState((s) => ({
      ...s,
      connections: s.connections.map((c) =>
        c.destination === destination ? { ...c, folder: folder.slice(0, 120) } : c,
      ),
    }));
  }, []);

  /* ---------- exporting ---------- */

  const doExport = useCallback(async (request: ExportRequest): Promise<HistoryEntry> => {
    const startedFor = ownerRef.current;
    const now = new Date();
    const report = buildReport(request.template, expensesRef.current, { now, currency: currencyRef.current });
    const csv = reportToCSV(report);
    const filename = `${report.fileBase}.csv`;
    const info = DESTINATIONS[request.destination];
    const fingerprint = await sha256Hex(csv);

    let status: HistoryEntry["status"] = "success";
    let detail = "";
    let error = "";
    let link = "";
    try {
      if (info.kind === "local") {
        downloadCSV(filename, csv);
        detail = "Saved to your Downloads folder";
      } else {
        const connection = info.needsConnection
          ? stateRef.current.connections.find((c) => c.destination === request.destination)
          : undefined;
        if (info.needsConnection && !connection) throw new Error(`${info.label} is not connected.`);
        const recipient = request.recipient.trim();
        if (info.kind === "email" && !isValidEmail(recipient))
          throw new Error("That email address does not look right.");
        const folder = request.folder.trim() || connection?.folder || info.defaultFolder;
        const sheetName = request.sheetName.trim() || report.title;
        detail =
          info.kind === "email"
            ? `To ${recipient}${request.message.trim() ? " with a note" : ""}`
            : info.kind === "sheets"
              ? `Spreadsheet "${sheetName}"`
              : `${folder.replace(/\/+$/, "")}/${filename}`;
        const steps = deliverySteps(request.destination, {
          recipient,
          folder,
          sheetName,
          records: report.recordCount,
          filename,
        });
        if (request.destination === "email") {
          // No server: the CSV goes to Downloads and a ready email opens in the user's mail program,
          // where they attach the file and press Send. It needs a click, so schedules never come here.
          if (request.trigger !== "manual") {
            throw new Error(
              "Email opens your mail program, so it cannot be sent automatically. Use the Export tab or Run now.",
            );
          }
          const mailto = mailtoLink(
            mailDraftFor({
              to: recipient,
              note: request.message,
              reportTitle: report.title,
              records: report.recordCount,
              filename,
            }),
          );
          if (!mailto) throw new Error("That email address does not look right.");
          downloadCSV(filename, csv);
          openMailDraft(mailto);
          detail = `Email to ${recipient} opened in your mail program. ${filename} is in your Downloads folder: attach it and press Send there.`;
        } else if (request.destination === "sheets") {
          const access = currentDriveAccess(ownerRef.current);
          if (!access) throw new DriveError(expiredMessage(info.label), true);
          setActivity({
            title: `${report.title} to ${info.label}`,
            steps: [`Creating spreadsheet "${sheetName}"`, `Saving it in ${folder}`, "Spreadsheet ready"],
            index: 0,
            trigger: request.trigger,
          });
          const created = await createSpreadsheet({
            token: access.token,
            title: sheetName,
            folder,
            columns: report.columns,
            rows: report.rows,
            footer: report.footer,
          });
          setActivity((a) => (a ? { ...a, index: 2 } : a));
          link = created.url;
          detail = created.moveProblem
            ? `Spreadsheet "${sheetName}" in My Drive (it could not be moved to ${folder})`
            : `Spreadsheet "${sheetName}" in ${created.location}`;
        } else if (request.destination === "gdrive") {
          const access = currentDriveAccess(ownerRef.current);
          if (!access) throw new DriveError(expiredMessage(info.label), true);
          setActivity({
            title: `${report.title} to ${info.label}`,
            steps: [`Uploading to ${folder}`, "Saved in Google Drive"],
            index: 0,
            trigger: request.trigger,
          });
          // The BOM makes Excel read the file as UTF-8, the same as the downloaded CSV.
          const file = await uploadToDrive({
            token: access.token,
            folder,
            filename,
            content: "\uFEFF" + csv,
            mimeType: "text/csv",
          });
          link = file.webViewLink ?? "";
          setActivity((a) => (a ? { ...a, index: 1 } : a));
        } else if (request.destination === "onedrive") {
          const access = currentAccess("onedrive", ownerRef.current);
          if (!access) throw new DriveError(expiredMessage(info.label), true);
          setActivity({
            title: `${report.title} to ${info.label}`,
            steps: [`Uploading to ${folder}`, "Saved in OneDrive"],
            index: 0,
            trigger: request.trigger,
          });
          const file = await uploadToOneDrive({
            token: access.token,
            folder,
            filename,
            content: "\uFEFF" + csv,
            mimeType: "text/csv",
          });
          link = file.webUrl;
          detail = `${file.location.replace(/\/+$/, "")}/${file.name}`;
          setActivity((a) => (a ? { ...a, index: 1 } : a));
        } else if (request.destination === "dropbox") {
          const access = currentAccess("dropbox", ownerRef.current);
          if (!access) throw new DriveError(expiredMessage(info.label), true);
          setActivity({
            title: `${report.title} to ${info.label}`,
            steps: [`Uploading to ${folder}`, "Saved in Dropbox"],
            index: 0,
            trigger: request.trigger,
          });
          const file = await uploadToDropbox({ token: access.token, folder, filename, content: "\uFEFF" + csv });
          detail = `Dropbox app folder${file.path}`;
          setActivity((a) => (a ? { ...a, index: 1 } : a));
        } else {
          setActivity({
            title: `${report.title} to ${info.label}`,
            steps: steps.map((step) => step.label),
            index: 0,
            trigger: request.trigger,
          });
          await simulateDelivery(steps, deliveryFailure(request.destination, recipient), (index) =>
            setActivity((a) => (a ? { ...a, index } : a)),
          );
        }
      }
    } catch (e) {
      status = "failed";
      if (e instanceof DriveError && e.expired) {
        if (isOAuthDestination(request.destination)) forgetAccess(request.destination);
        else forgetDriveAccess();
      }
      error = e instanceof Error ? e.message : "Something went wrong.";
    } finally {
      setActivity(null);
    }

    const entry: HistoryEntry = {
      id: newId(),
      at: now.toISOString(),
      template: request.template,
      destination: request.destination,
      status,
      trigger: request.trigger,
      records: report.recordCount,
      bytes: byteLength(csv),
      filename,
      fingerprint,
      detail,
      error,
      ...(safeFileLink(link) ? { link: safeFileLink(link) } : {}),
    };
    // If the user changed while this export ran, its entry belongs to the previous user: do not show it.
    if (ownerRef.current === startedFor) {
      setState((s) => ({ ...s, history: [entry, ...s.history].slice(0, MAX_HISTORY) }));
    }
    return entry;
  }, []);

  const runExport = useCallback((request: ExportRequest) => queueRef.current.run(() => doExport(request)), [doExport]);

  const clearHistory = useCallback(() => setState((s) => ({ ...s, history: [] })), []);

  /* ---------- schedules ---------- */

  const addSchedule = useCallback((draft: ScheduleDraft): string | null => {
    const name = draft.name.trim();
    if (!name) return "Give the schedule a name.";
    if (name.length > 40) return "Keep the name under 40 characters.";
    if (!SCHEDULE_DESTINATIONS.includes(draft.destination)) return "Pick where the export should go.";
    const info = DESTINATIONS[draft.destination];
    if (info.kind === "email" && !isValidEmail(draft.recipient)) return "Enter a valid email address.";
    if (info.needsConnection && !stateRef.current.connections.some((c) => c.destination === draft.destination)) {
      return `Connect ${info.label} first (Connections tab).`;
    }
    if (stateRef.current.schedules.length >= 20) return "You can keep up to 20 schedules.";
    const schedule: Schedule = {
      ...draft,
      name,
      recipient: draft.recipient.trim(),
      id: newId(),
      enabled: true,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
    };
    setState((s) => ({ ...s, schedules: [schedule, ...s.schedules] }));
    return null;
  }, []);

  const setScheduleEnabled = useCallback((id: string, enabled: boolean) => {
    setState((s) => ({
      ...s,
      // Resuming starts counting from now, so a long pause does not trigger a burst of old runs.
      schedules: s.schedules.map((x) =>
        x.id === id ? { ...x, enabled, lastRunAt: enabled ? new Date().toISOString() : x.lastRunAt } : x,
      ),
    }));
  }, []);

  const removeSchedule = useCallback((id: string) => {
    setState((s) => ({ ...s, schedules: s.schedules.filter((x) => x.id !== id) }));
  }, []);

  const runSchedule = useCallback(
    async (schedule: Schedule, trigger: Trigger) => {
      const now = new Date();
      let entry: HistoryEntry;
      const empty =
        buildReport(schedule.template, expensesRef.current, { now, currency: currencyRef.current }).recordCount === 0;
      if (empty) {
        // Nothing to send: say so in History instead of "delivering" an empty report.
        entry = skippedEntry(schedule, trigger, now, newId());
        setState((s) => ({ ...s, history: [entry, ...s.history].slice(0, MAX_HISTORY) }));
      } else {
        const connection = stateRef.current.connections.find((c) => c.destination === schedule.destination);
        entry = await runExport({
          template: schedule.template,
          destination: schedule.destination,
          recipient: schedule.recipient,
          message: "",
          folder: connection?.folder ?? "",
          sheetName: "",
          trigger,
        });
      }
      // Whatever the outcome, the next attempt is the next scheduled time: a failed run is NOT retried
      // automatically (use "Run now" or Retry in History).
      setState((s) => ({
        ...s,
        schedules: s.schedules.map((x) => (x.id === schedule.id ? { ...x, lastRunAt: new Date().toISOString() } : x)),
      }));
      return entry;
    },
    [runExport],
  );

  const runScheduleNow = useCallback(
    async (id: string) => {
      const schedule = stateRef.current.schedules.find((x) => x.id === id);
      if (!schedule || queueRef.current.pending() > 0) return;
      const entry = await runSchedule(schedule, "manual");
      if (entry.status === "success") toast(`${schedule.name}: done`);
      else if (entry.status === "skipped") toast(`${schedule.name}: no expenses to export, nothing sent`);
      else toast(`${schedule.name}: failed`, "error");
    },
    [runSchedule, toast],
  );

  const pretendAway = useCallback((id: string) => {
    const monthAgo = new Date(Date.now() - 32 * 24 * 60 * 60 * 1000).toISOString();
    setState((s) => ({ ...s, schedules: s.schedules.map((x) => (x.id === id ? { ...x, lastRunAt: monthAgo } : x)) }));
    window.setTimeout(() => checkNowRef.current(), 150);
  }, []);

  // Runs due schedules: when the app opens (catch-up) and every 30 s while it stays open.
  useEffect(() => {
    if (!loaded || !expensesLoaded || !readOk.current) return;

    async function check() {
      if (checkingRef.current || queueRef.current.pending() > 0) return;
      checkingRef.current = true;
      try {
        const now = new Date();
        const due = stateRef.current.schedules.filter((s) => isDue(s, now));
        let onTime = 0;
        let late = 0;
        for (const queued of due) {
          // A run takes seconds: the schedule may have been paused, deleted or fixed since the list was made.
          const schedule = stateRef.current.schedules.find((s) => s.id === queued.id);
          if (!schedule || !isDue(schedule, new Date())) continue;
          const lateBy = now.getTime() - nextRunOf(schedule).getTime();
          const trigger: Trigger = lateBy > LATE_AFTER_MS ? "catch-up" : "schedule";
          await runSchedule(schedule, trigger);
          if (trigger === "catch-up") late += 1;
          else onTime += 1;
        }
        if (late > 0)
          toast(`Caught up on ${late} scheduled export${late === 1 ? "" : "s"} that came due while the app was closed`);
        else if (onTime > 0) toast(`Ran ${onTime} scheduled export${onTime === 1 ? "" : "s"}`);
      } finally {
        checkingRef.current = false;
      }
    }

    checkNowRef.current = () => void check();
    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
    // stateOwner: start again for each user, so the checks also begin after someone signs in.
  }, [loaded, stateOwner, expensesLoaded, runSchedule, toast]);

  /* ---------- sharing ---------- */

  const createShare = useCallback(
    async (opts: { template: TemplateId; expiry: ExpiryChoice; allowDownload: boolean }): Promise<ShareResult> => {
      const now = new Date();
      const report = buildReport(opts.template, expensesRef.current, { now, currency: currencyRef.current });
      const id = newId().replace(/-/g, "").slice(0, 8);
      const expiresAt = expiryFrom(opts.expiry, now);
      const payload = createSharePayload(report, {
        id,
        now,
        expiresAt,
        allowDownload: opts.allowDownload,
        currency: currencyRef.current,
      });
      // Same limits as the page that opens the link, checked BEFORE a link is made.
      const check = checkShareable(payload);
      if (!check.ok) throw new Error(check.message);
      const encoded = await encodeShare(payload);
      if (!(await decodeShare(encoded)).ok) throw new Error("The link could not be verified. Try a smaller report.");
      const url = buildShareUrl(window.location.origin, encoded, process.env.NEXT_PUBLIC_BASE_PATH ?? "");
      const record: ShareRecord = {
        id,
        createdAt: now.toISOString(),
        expiresAt,
        template: opts.template,
        title: report.title,
        records: report.recordCount,
        allowDownload: opts.allowDownload,
        revoked: false,
        url: url.length <= MAX_STORED_URL ? url : "",
      };
      setState((s) => ({ ...s, shares: [record, ...s.shares].slice(0, MAX_SHARES) }));
      return { record, url };
    },
    [],
  );

  const revokeShare = useCallback((id: string) => {
    setState((s) => ({ ...s, shares: s.shares.map((x) => (x.id === id ? { ...x, revoked: true } : x)) }));
  }, []);

  const removeShare = useCallback((id: string) => {
    setState((s) => ({ ...s, shares: s.shares.filter((x) => x.id !== id) }));
  }, []);

  const value = useMemo<CloudValue>(
    () => ({
      loaded,
      storageError,
      state,
      activity,
      connect,
      prepareExport,
      disconnect,
      setFolder,
      addSchedule,
      setScheduleEnabled,
      removeSchedule,
      pretendAway,
      runScheduleNow,
      runExport,
      clearHistory,
      createShare,
      revokeShare,
      removeShare,
    }),
    [
      loaded,
      storageError,
      state,
      activity,
      connect,
      prepareExport,
      disconnect,
      setFolder,
      addSchedule,
      setScheduleEnabled,
      removeSchedule,
      pretendAway,
      runScheduleNow,
      runExport,
      clearHistory,
      createShare,
      revokeShare,
      removeShare,
    ],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}

export function useCloud(): CloudValue {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error("useCloud must be used inside <CloudProvider>");
  return ctx;
}
