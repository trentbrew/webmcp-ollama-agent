/**
 * browser@0.1 — Lexicon vocabulary for browser state in the global hub.
 *
 * These are vocabulary, not facts (os-sandbox ADR-0046 §1). The same
 * `SchemaDefinition` objects are registered in the companion's local kernel via
 * `kernel.createOntology()` and can be posted to the hub's `POST /ontologies`
 * route; state itself is written separately via the hub REST API, the realtime
 * journal, or a derived read (turtleos ADR 0009 §2).
 *
 * `sync` on each field is Trellis ADR 0018's field sync tier:
 * - durable  -> causal op-log / hub REST
 * - realtime -> graph.ndjson -> turtle-graphd -> graph:live (never op-logged)
 * - derived  -> computed from the browser's own store, stripped from durable writes
 *
 * Deliberate omission: `BrowserTab` has `urlHost` but no published `url` field.
 * Full URLs (including query strings) are available only through the
 * `browser.tabs.url` command with `capability:browser.tabs.url`, because the
 * graph:live relay is unauthenticated loopback (ADR 0009 §4).
 */

import type { TrellisKernel } from 'trellis/browser-core';

// `SchemaDefinition` is not a public browser-core export; derive it from the
// kernel's createOntology parameter, matching workunit/ontology.ts.
type SchemaDefinition = Parameters<TrellisKernel['createOntology']>[0];
type FieldSyncTier = 'durable' | 'realtime' | 'derived';

/** ADR 0009 §3: every browser fact carries its integration provenance. */
function withSyncedVia(fields: SchemaDefinition['fields'], sync: FieldSyncTier) {
  return [
    {
      name: 'syncedVia',
      valueType: 'rich_text' as const,
      required: true,
      description: 'integration:browser:chromium:<profile> — consent and provenance anchor',
      sync,
    },
    {
      name: 'source',
      valueType: 'select' as const,
      selectOptions: ['browser', 'alia', 'history', 'bookmarks', 'debug'],
      description: 'Which Harness observation produced the fact',
      sync,
    },
    ...fields,
  ];
}

export const BROWSER_LEXICON_ID = 'browser@0.1';
export const BROWSER_LEXICON_VERSION = '0.1.0';

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

const BROWSER_FIELDS = [
  { name: 'profile', valueType: 'rich_text' as const, required: true, sync: 'durable' as const },
  { name: 'brand', valueType: 'select' as const, selectOptions: ['chromium'], sync: 'durable' as const },
  {
    name: 'integration',
    valueType: 'rich_text' as const,
    required: true,
    description: 'integration:browser:chromium:<profile> — consent switch and provenance anchor',
    sync: 'durable' as const,
  },
  { name: 'lastSeenAt', valueType: 'date' as const, sync: 'durable' as const },
];

const BROWSER_WINDOW_FIELDS = [
  {
    name: 'browser',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:Browser', cardinality: 'one' as const },
    sync: 'realtime' as const,
  },
  { name: 'windowId', valueType: 'rich_text' as const, required: true, sync: 'realtime' as const },
  { name: 'focused', valueType: 'checkbox' as const, sync: 'realtime' as const },
  { name: 'bounds', valueType: 'json' as const, sync: 'realtime' as const },
  {
    name: 'tabs',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:BrowserTab', cardinality: 'many' as const },
    sync: 'realtime' as const,
  },
  { name: 'observedAt', valueType: 'date' as const, sync: 'realtime' as const },
];

const BROWSER_TAB_FIELDS = [
  {
    name: 'window',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:BrowserWindow', cardinality: 'one' as const },
    sync: 'realtime' as const,
  },
  { name: 'tabId', valueType: 'rich_text' as const, required: true, sync: 'realtime' as const },
  {
    name: 'urlHost',
    valueType: 'rich_text' as const,
    description: 'Host only. Full URL is an on-demand, capability-gated read.',
    sync: 'realtime' as const,
  },
  { name: 'title', valueType: 'rich_text' as const, sync: 'realtime' as const },
  {
    name: 'page',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:WebPage', cardinality: 'one' as const },
    sync: 'realtime' as const,
  },
  {
    name: 'faviconRef',
    valueType: 'rich_text' as const,
    description: 'Path/hash under $XDG_STATE_HOME/trellis/browser/icons/, never a data URL',
    sync: 'derived' as const,
  },
  { name: 'active', valueType: 'checkbox' as const, sync: 'realtime' as const },
  { name: 'pinned', valueType: 'checkbox' as const, sync: 'realtime' as const },
  { name: 'discarded', valueType: 'checkbox' as const, sync: 'realtime' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'realtime' as const },
];

const WEB_PAGE_FIELDS = [
  { name: 'url', valueType: 'url' as const, required: true, sync: 'derived' as const },
  { name: 'host', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'title', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'faviconRef', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'firstSeenAt', valueType: 'date' as const, sync: 'derived' as const },
];

const ALIAS_FIELDS = [
  { name: 'alias', valueType: 'rich_text' as const, required: true, sync: 'durable' as const },
  { name: 'url', valueType: 'url' as const, required: true, sync: 'durable' as const },
  { name: 'source', valueType: 'select' as const, selectOptions: ['alia'], sync: 'durable' as const },
  { name: 'updatedAt', valueType: 'date' as const, sync: 'durable' as const },
];

const BROWSER_EXTENSION_FIELDS = [
  {
    name: 'browser',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:Browser', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  { name: 'extensionId', valueType: 'rich_text' as const, required: true, sync: 'derived' as const },
  { name: 'name', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'version', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'enabled', valueType: 'checkbox' as const, sync: 'derived' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'derived' as const },
];

const BROWSER_BOOKMARK_FIELDS = [
  {
    name: 'browser',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:Browser', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  { name: 'bookmarkId', valueType: 'rich_text' as const, required: true, sync: 'derived' as const },
  { name: 'title', valueType: 'rich_text' as const, sync: 'derived' as const },
  {
    name: 'page',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:WebPage', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  { name: 'folder', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'derived' as const },
];

const HISTORY_VISIT_FIELDS = [
  {
    name: 'browser',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:Browser', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  {
    name: 'page',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:WebPage', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  { name: 'visitedAt', valueType: 'date' as const, required: true, sync: 'derived' as const },
  { name: 'transition', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'derived' as const },
];

const CONSOLE_ENTRY_FIELDS = [
  {
    name: 'tab',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:BrowserTab', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  {
    name: 'level',
    valueType: 'select' as const,
    selectOptions: ['log', 'info', 'warn', 'error', 'debug', 'exception'],
    sync: 'derived' as const,
  },
  {
    name: 'text',
    valueType: 'rich_text' as const,
    description: 'Bounded, redacted rendering of the console args — not raw JSON',
    sync: 'derived' as const,
  },
  { name: 'source', valueType: 'rich_text' as const, sync: 'derived' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'derived' as const },
];

const NETWORK_REQUEST_FIELDS = [
  {
    name: 'tab',
    valueType: 'relation' as const,
    relation: { targetSchema: 'browser:BrowserTab', cardinality: 'one' as const },
    sync: 'derived' as const,
  },
  {
    name: 'method',
    valueType: 'select' as const,
    selectOptions: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
    sync: 'derived' as const,
  },
  {
    name: 'urlHost',
    valueType: 'rich_text' as const,
    description: 'Host only; query strings and auth headers are never captured',
    sync: 'derived' as const,
  },
  { name: 'status', valueType: 'number' as const, sync: 'derived' as const },
  { name: 'timingMs', valueType: 'number' as const, sync: 'derived' as const },
  { name: 'observedAt', valueType: 'date' as const, sync: 'derived' as const },
];

// ---------------------------------------------------------------------------
// Schemas — register locally with createOntology(), or POST /ontologies
// ---------------------------------------------------------------------------

export const browserSchema: SchemaDefinition = {
  '@id': 'browser:Browser',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'Browser',
  labelPlural: 'Browsers',
  tier: 'system',
  fields: withSyncedVia(BROWSER_FIELDS, 'durable'),
  projections: ['browser-tabs'],
};

export const browserWindowSchema: SchemaDefinition = {
  '@id': 'browser:BrowserWindow',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'BrowserWindow',
  labelPlural: 'BrowserWindows',
  tier: 'system',
  fields: withSyncedVia(BROWSER_WINDOW_FIELDS, 'realtime'),
  projections: ['browser-tabs'],
};

export const browserTabSchema: SchemaDefinition = {
  '@id': 'browser:BrowserTab',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'BrowserTab',
  labelPlural: 'BrowserTabs',
  tier: 'system',
  fields: withSyncedVia(BROWSER_TAB_FIELDS, 'realtime'),
  projections: ['browser-tabs', 'browser-page'],
  defaultProjection: 'browser-tabs',
};

export const webPageSchema: SchemaDefinition = {
  '@id': 'browser:WebPage',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'WebPage',
  labelPlural: 'WebPages',
  tier: 'system',
  fields: withSyncedVia(WEB_PAGE_FIELDS, 'derived'),
  projections: ['browser-page'],
  defaultProjection: 'browser-page',
};

export const aliasSchema: SchemaDefinition = {
  '@id': 'browser:Alias',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'Alias',
  labelPlural: 'Aliases',
  tier: 'system',
  fields: withSyncedVia(ALIAS_FIELDS, 'durable'),
  projections: ['browser-page'],
};

export const browserExtensionSchema: SchemaDefinition = {
  '@id': 'browser:BrowserExtension',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'BrowserExtension',
  labelPlural: 'BrowserExtensions',
  tier: 'system',
  fields: withSyncedVia(BROWSER_EXTENSION_FIELDS, 'derived'),
};

export const browserBookmarkSchema: SchemaDefinition = {
  '@id': 'browser:BrowserBookmark',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'BrowserBookmark',
  labelPlural: 'BrowserBookmarks',
  tier: 'system',
  fields: withSyncedVia(BROWSER_BOOKMARK_FIELDS, 'derived'),
  projections: ['browser-session'],
};

export const historyVisitSchema: SchemaDefinition = {
  '@id': 'browser:HistoryVisit',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'HistoryVisit',
  labelPlural: 'HistoryVisits',
  tier: 'system',
  fields: withSyncedVia(HISTORY_VISIT_FIELDS, 'derived'),
  projections: ['browser-session'],
};

export const consoleEntrySchema: SchemaDefinition = {
  '@id': 'browser:ConsoleEntry',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'ConsoleEntry',
  labelPlural: 'ConsoleEntries',
  tier: 'system',
  fields: withSyncedVia(CONSOLE_ENTRY_FIELDS, 'derived'),
  projections: ['browser-session'],
};

export const networkRequestSchema: SchemaDefinition = {
  '@id': 'browser:NetworkRequest',
  '@type': 'trellis:Schema',
  version: BROWSER_LEXICON_VERSION,
  label: 'NetworkRequest',
  labelPlural: 'NetworkRequests',
  tier: 'system',
  fields: withSyncedVia(NETWORK_REQUEST_FIELDS, 'derived'),
  projections: ['browser-session'],
};

/** All browser@0.1 schemas, in registration order. */
export const browserOntologies: SchemaDefinition[] = [
  browserSchema,
  browserWindowSchema,
  browserTabSchema,
  webPageSchema,
  aliasSchema,
  browserExtensionSchema,
  browserBookmarkSchema,
  historyVisitSchema,
  consoleEntrySchema,
  networkRequestSchema,
];

// ---------------------------------------------------------------------------
// Stable entity ids (ADR 0009 §3)
// ---------------------------------------------------------------------------

export function createBrowserId(profile: string): string {
  return `browser:chromium:${encodeURIComponent(profile)}`;
}

export function createIntegrationId(profile: string): string {
  return `integration:browser:chromium:${encodeURIComponent(profile)}`;
}

export function createBrowserWindowId(profile: string, windowId: number): string {
  return `${createBrowserId(profile)}:window:${windowId}`;
}

export function createBrowserTabId(profile: string, tabId: number): string {
  return `${createBrowserId(profile)}:tab:${tabId}`;
}

export function createAliasId(alias: string): string {
  return `alias:${alias.trim().toLowerCase()}`;
}

export function createBrowserExtensionId(profile: string, extensionId: string): string {
  return `browserext:${encodeURIComponent(profile)}:${encodeURIComponent(extensionId)}`;
}

export function createBookmarkId(profile: string, bookmarkId: string): string {
  return `bookmark:${encodeURIComponent(profile)}:${encodeURIComponent(bookmarkId)}`;
}

export function createVisitId(profile: string, visitedAt: number, urlHash: string): string {
  return `visit:${encodeURIComponent(profile)}:${visitedAt}:${urlHash}`;
}

export function createConsoleEntryId(tabRef: string, seq: number): string {
  return `console:${tabRef}:${seq}`;
}

export function createNetworkRequestId(tabRef: string, seq: number): string {
  return `net:${tabRef}:${seq}`;
}

/** Normalize a URL for identity: lowercase host, drop hash/default port, sort query keys. */
export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    url.host = url.host.toLowerCase();
    if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
      url.port = '';
    }
    url.searchParams.sort();
    return url.toString();
  } catch {
    return null;
  }
}

/** `web:<sha256(normalized URL)>`. Extension pages are secure contexts, so subtle crypto is available. */
export async function createWebPageId(rawUrl: string): Promise<string | null> {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) return null;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `web:${hash}`;
}
