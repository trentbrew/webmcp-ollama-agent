/**
 * Harness bridge: publish redacted Chromium state to the global hub.
 *
 * Observation lives here, not in the Lexicon. Every value sent to the native
 * host has already passed through `redactTab`: the graph:live relay is
 * unauthenticated loopback, so full URLs and query strings never leave the
 * extension. `browser.tabs.url` is a separate pull command (ADR 0009 §4).
 */

import {
  createBrowserTabId,
  createBrowserWindowId,
  createIntegrationId,
  createWebPageId,
} from '../trellis/browser/ontology.js';
import {
  BROWSER_NATIVE_HOST,
  isBrowserNativeResponse,
  type BrowserNativeRequest,
  type BrowserNativeResponse,
  type JournalAttrs,
} from './hub-protocol.js';

const PROFILE_STORAGE_KEY = 'browserHubProfile';
const DEFAULT_PROFILE = 'default';
const MAX_TITLE_CHARS = 512;
const MAX_TABS = 500;
const TAB_SOURCE = (profile: string) => `browser:tabs:${profile}`;
const WINDOW_SOURCE = (profile: string) => `browser:windows:${profile}`;

export type HubTab = {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
  active?: boolean;
  pinned?: boolean;
  discarded?: boolean;
};

export type RedactedTab = {
  entity: string;
  attrs: JournalAttrs;
  tabId: number;
  windowId: number | undefined;
};

let initialized = false;
let snapshotTimer: ReturnType<typeof setTimeout> | undefined;
let availabilityUntil = 0;
let availabilityPromise: Promise<boolean> | undefined;

/** Profiles are local slugs, not personal data; keep them path/id safe. */
export function sanitizeProfile(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return value.replace(/[^a-z0-9_-]/g, '-').slice(0, 64) || DEFAULT_PROFILE;
}

export function boundText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, max);
}

/** Host only. Returns null for non-http(s) pages so chrome:// URLs never enter the graph. */
export function urlHost(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.host.toLowerCase().slice(0, 256) || null;
  } catch {
    return null;
  }
}

/** Build one realtime BrowserTab fact set. Await only for the stable `web:` id. */
export async function redactTab(tab: HubTab, profile: string, ts = Date.now()): Promise<RedactedTab | null> {
  if (typeof tab.id !== 'number') return null;
  const host = urlHost(tab.url);
  if (!host) return null;

  const page = tab.url ? await createWebPageId(tab.url) : null;
  const attrs: JournalAttrs = {
    tabId: String(tab.id),
    urlHost: host,
    title: boundText(tab.title, MAX_TITLE_CHARS),
    active: Boolean(tab.active),
    pinned: Boolean(tab.pinned),
    discarded: Boolean(tab.discarded),
    observedAt: new Date(ts).toISOString(),
    syncedVia: createIntegrationId(profile),
    source: 'browser',
  };
  if (page) attrs.page = page;
  if (typeof tab.windowId === 'number') attrs.window = createBrowserWindowId(profile, tab.windowId);

  return { entity: createBrowserTabId(profile, tab.id), attrs, tabId: tab.id, windowId: tab.windowId };
}

async function getProfile(): Promise<string> {
  try {
    const stored = await chrome.storage.local.get(PROFILE_STORAGE_KEY);
    return sanitizeProfile(stored[PROFILE_STORAGE_KEY]);
  } catch {
    return DEFAULT_PROFILE;
  }
}

/** Set the local profile slug used in browser entity ids. */
export async function setHubProfile(raw: string): Promise<string> {
  const profile = sanitizeProfile(raw);
  try {
    await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: profile });
  } catch {
    // Background context without storage still gets an in-memory default.
  }
  scheduleBrowserSnapshot();
  return profile;
}

export async function getHubProfile(): Promise<string> {
  return getProfile();
}

/** Read the live tab set and immediately project it to publish-safe attrs. */
export async function listRedactedTabs(profile = DEFAULT_PROFILE): Promise<RedactedTab[]> {
  const ts = Date.now();
  const tabs = await chrome.tabs.query({});
  const redacted: RedactedTab[] = [];
  for (const tab of tabs.slice(0, MAX_TABS)) {
    const entry = await redactTab(tab as HubTab, profile, ts);
    if (entry) redacted.push(entry);
  }
  return redacted;
}

async function listRedactedWindows(profile = DEFAULT_PROFILE): Promise<Record<string, JournalAttrs>> {
  const ts = Date.now();
  const observedAt = new Date(ts).toISOString();
  const windows = await chrome.windows.getAll();
  const result: Record<string, JournalAttrs> = {};
  for (const window of windows) {
    if (typeof window.id !== 'number') continue;
    result[createBrowserWindowId(profile, window.id)] = {
      windowId: String(window.id),
      focused: Boolean(window.focused),
      browser: `browser:chromium:${profile}`,
      observedAt,
      syncedVia: createIntegrationId(profile),
      source: 'browser',
    };
  }
  return result;
}

export function sendBrowserNative(request: BrowserNativeRequest): Promise<BrowserNativeResponse> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendNativeMessage(BROWSER_NATIVE_HOST, request, (response) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          reject(new Error(lastError.message || 'Native host unavailable'));
          return;
        }
        if (!isBrowserNativeResponse(response)) {
          reject(new Error('Invalid response from browser native host'));
          return;
        }
        resolve(response);
      });
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/** Best-effort availability probe; a missing host must never break the extension. */
export async function isBrowserHubAvailable(): Promise<boolean> {
  const now = Date.now();
  if (availabilityPromise && now < availabilityUntil) return availabilityPromise;
  availabilityUntil = now + 60_000;
  availabilityPromise = sendBrowserNative({ v: 1, type: 'ping' })
    .then((response) => response.ok && response.version === 1)
    .catch(() => false);
  return availabilityPromise;
}

/** Publish a complete redacted view; the host diffs it against its last snapshot. */
export async function publishBrowserSnapshot(): Promise<BrowserNativeResponse | null> {
  try {
    if (!(await isBrowserHubAvailable())) return null;
    const profile = await getProfile();
    const ts = Date.now();

    const tabs = await listRedactedTabs(profile);
    const tabEntities: Record<string, JournalAttrs> = {};
    for (const tab of tabs) tabEntities[tab.entity] = tab.attrs;

    await sendBrowserNative({
      v: 1,
      type: 'journal.snapshot',
      source: TAB_SOURCE(profile),
      entities: tabEntities,
      ts,
    });

    const windows = await listRedactedWindows(profile);
    return await sendBrowserNative({
      v: 1,
      type: 'journal.snapshot',
      source: WINDOW_SOURCE(profile),
      entities: windows,
      ts,
    });
  } catch {
    void chrome.runtime.lastError;
    return null;
  }
}

/** Coalesce bursts from Chrome's tab/window events into one snapshot. */
export function scheduleBrowserSnapshot(delayMs = 300): void {
  if (snapshotTimer !== undefined) clearTimeout(snapshotTimer);
  snapshotTimer = setTimeout(() => {
    snapshotTimer = undefined;
    void publishBrowserSnapshot();
  }, delayMs);
}

/** Call once from the background service worker. */
export function initBrowserHubBridge(): void {
  if (initialized) return;
  initialized = true;

  void publishBrowserSnapshot();

  chrome.tabs.onActivated.addListener(scheduleBrowserSnapshot);
  chrome.tabs.onCreated.addListener(scheduleBrowserSnapshot);
  chrome.tabs.onMoved.addListener(scheduleBrowserSnapshot);
  chrome.tabs.onRemoved.addListener(scheduleBrowserSnapshot);
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
    if (changeInfo.url || changeInfo.title || changeInfo.favIconUrl || changeInfo.status === 'complete') {
      scheduleBrowserSnapshot();
    }
  });
  chrome.windows.onFocusChanged.addListener(scheduleBrowserSnapshot);
  chrome.windows.onCreated.addListener(scheduleBrowserSnapshot);
  chrome.windows.onRemoved.addListener(scheduleBrowserSnapshot);
}
