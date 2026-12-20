/**
 * Harness handlers for the browser@0.1 command manifest.
 *
 * Dispatch is manifest-first: an id that is not declared, or a capability that
 * is not granted (including its `requires` chain), fails closed before any
 * Chrome API is touched. These handlers are local pulls/effects; only the
 * observation side of `hub-bridge.ts` writes redacted facts to the hub.
 */

import { capabilityGrant, manifestEntry } from '../trellis/browser/commands.js';
import { getHubProfile, listRedactedTabs, sanitizeProfile } from './hub-bridge.js';

export type BrowserCommandArgs = Record<string, unknown>;
export type BrowserCommandResult = { ok: boolean; result?: unknown; error?: string };

/** Parse `browser:chromium:<profile>:tab:<id>`; also accept a bare numeric tab id. */
export function parseTabRef(raw: unknown): { profile: string | null; tabId: number } | null {
  if (typeof raw === 'number' && Number.isInteger(raw)) return { profile: null, tabId: raw };
  if (typeof raw !== 'string') return null;
  const match = /^browser:chromium:([^:]+):tab:(\d+)$/.exec(raw);
  if (match) {
    return { profile: sanitizeProfile(decodeURIComponent(match[1])), tabId: Number(match[2]) };
  }
  if (/^\d+$/.test(raw)) return { profile: null, tabId: Number(raw) };
  return null;
}

/** Only http(s) targets can be opened; `web:` ids must be resolved to a URL first. */
export function validateOpenTarget(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  if (raw.startsWith('web:')) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function hasGrant(grants: Set<string>, id: string, seen = new Set<string>()): boolean {
  if (grants.has(id)) return true;
  if (seen.has(id)) return false;
  seen.add(id);
  const grant = capabilityGrant(id);
  return Boolean(grant?.requires?.every((required) => hasGrant(grants, required, seen)));
}

function clamp(value: unknown, fallback: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(max, Math.floor(parsed)));
}

function option(args: BrowserCommandArgs, name: string): unknown {
  const raw = args[name];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return (raw as Record<string, unknown>)[name];
}

function fail(error: string): BrowserCommandResult {
  return { ok: false, error };
}

export async function dispatchBrowserCommand(
  id: string,
  args: BrowserCommandArgs = {},
  grants: Iterable<string> = [],
): Promise<BrowserCommandResult> {
  const entry = manifestEntry(id);
  if (!entry) return fail(`Unknown command id: ${id}`);

  const held = new Set(grants);
  if (!hasGrant(held, entry.capability)) return fail(`Missing capability: ${entry.capability}`);

  switch (id) {
    case 'browser.tabs.query': {
      const profile = sanitizeProfile(args.profile ?? (await getHubProfile()));
      const tabs = await listRedactedTabs(profile);
      return {
        ok: true,
        result: {
          profile,
          count: tabs.length,
          tabs: tabs.map(({ entity, tabId, windowId, attrs }) => ({
            entity,
            tabId,
            windowId,
            urlHost: attrs.urlHost,
            title: attrs.title,
            active: attrs.active,
            pinned: attrs.pinned,
            discarded: attrs.discarded,
            page: attrs.page,
            observedAt: attrs.observedAt,
          })),
        },
      };
    }

    case 'browser.tabs.url': {
      const ref = parseTabRef(args.tab);
      if (!ref) return fail('Invalid tab entity ref');
      let tab: chrome.tabs.Tab;
      try {
        tab = await chrome.tabs.get(ref.tabId);
      } catch {
        return fail(`Tab not found: ${ref.tabId}`);
      }
      const url = validateOpenTarget(tab.url);
      if (!url) return fail('Tab has no http(s) URL');
      return { ok: true, result: { entity: args.tab, url } };
    }

    case 'browser.tab.focus': {
      const ref = parseTabRef(args.tab);
      if (!ref) return fail('Invalid tab entity ref');
      try {
        const tab = await chrome.tabs.update(ref.tabId, { active: true });
        return { ok: true, result: { tabId: tab.id ?? ref.tabId, focused: true } };
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
      }
    }

    case 'browser.page.open': {
      if (typeof args.target === 'string' && args.target.startsWith('web:')) {
        return fail('Resolve the WebPage entity to a URL through the hub before opening it');
      }
      const url = validateOpenTarget(args.target);
      if (!url) return fail('Invalid http(s) target');
      try {
        const tab = await chrome.tabs.create({ url });
        return { ok: true, result: { tabId: tab.id ?? null, opened: url } };
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
      }
    }

    case 'browser.history.search': {
      if (!chrome.history?.search) return fail('History API unavailable');
      const text = typeof args.query === 'string' ? args.query.slice(0, 512) : '';
      const startTime = typeof args.since === 'string' ? Date.parse(args.since) : undefined;
      const items = await chrome.history.search({
        text,
        maxResults: clamp(args.limit ?? option(args, 'limit'), 20, 200),
        ...(Number.isFinite(startTime) ? { startTime: startTime as number } : {}),
      });
      return {
        ok: true,
        result: {
          count: items.length,
          visits: items.map((item) => ({
            id: item.id,
            title: item.title ?? '',
            url: item.url ?? '',
            lastVisitTime: item.lastVisitTime ?? 0,
            visitCount: item.visitCount ?? 0,
          })),
        },
      };
    }

    case 'browser.console.attach':
    case 'browser.network.attach':
      return fail(`${id} lands in P2; console/network capture is not active in P0`);

    default:
      return fail(`No handler registered for ${id}`);
  }
}
