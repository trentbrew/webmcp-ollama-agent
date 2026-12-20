/**
 * browser@0.1 — declarative command manifest (os-sandbox ADR-0026).
 *
 * One entry per declarative command. Dispatch resolves handlers by stable id;
 * help, tool schemas, capability checks and projection affordances derive from
 * these entries rather than being hand-maintained copies. The shape mirrors
 * `os-sandbox/guest/tsh-manifest.mjs` (CommandEntry) with two Lexicon additions:
 *
 * - `capability` — the required grant id (ADR-0026 §1 example; ADR-0010).
 * - ADR-0047 §2 `actions[]` bindings exported as BROWSER_ACTIONS below, since
 *   current `SchemaDefinition` has no `actions` field.
 *
 * Pure declaration only: no handlers, no native messaging, no schedules, no
 * secrets. `disposition: ambient | interrupt` belongs to the Harness trigger
 * binding, not here (ADR-0047 addendum, 2026-11-15).
 */

import type { OllamaTool } from '../ai/protocol.js';
import { browserOntologies } from './ontology.js';

/** Bump when an entry changes shape or a command is added/removed. */
export const BROWSER_MANIFEST_VERSION = 1;

export type CommandClass = 'G' | 'R' | 'X';

export type CommandArg = {
  name: string;
  type: string;
  required?: boolean;
  description?: string;
};

export type CommandEntry = {
  id: string;
  noun: string;
  verb: string;
  aliases?: Record<string, string>;
  description: string;
  args?: CommandArg[];
  options?: Record<string, unknown>;
  handler: string;
  class: CommandClass;
  capability: string;
  returns?: { shape: string };
  presentation?: {
    human?: { layout?: string; title?: string; emptyMessage?: string; columns?: string[] };
    json?: { stable?: boolean };
  };
  tool?: { expose: boolean; name: string; description?: string };
  usage?: string;
};

/** ADR-0047 §2: schema -> command binding, with the required capability grant. */
export type SchemaActionBinding = {
  id: string;
  label: string;
  schema: string;
  command: string;
  targetParam: string;
  capability: string;
  confirm: boolean;
};

/** ADR-0010: a capability grant bounds an actor's reach, it does not fence a fact. */
export type CapabilityGrant = {
  id: string;
  label: string;
  entityTypes: string[];
  /** Field-level reach. Absent means no attribute reads are granted. */
  fields?: string[];
  /** Command ids reachable with this grant. */
  routes: string[];
  mutates: boolean;
  /** Stronger grants needed before this one can be issued. */
  requires?: string[];
};

// ---------------------------------------------------------------------------
// Capability grants — split by sensitivity, not by feature (ADR 0009 §4)
// ---------------------------------------------------------------------------

export const BROWSER_CAPABILITIES: CapabilityGrant[] = [
  {
    id: 'capability:browser.tabs.read',
    label: 'Read live browser tab metadata',
    entityTypes: ['browser:BrowserTab', 'browser:BrowserWindow'],
    fields: ['urlHost', 'title', 'active', 'pinned', 'discarded', 'focused', 'observedAt', 'windowId'],
    routes: ['browser.tabs.query'],
    mutates: false,
  },
  {
    id: 'capability:browser.tabs.url',
    label: 'Read full tab URLs on demand',
    entityTypes: ['browser:BrowserTab'],
    fields: ['url'],
    routes: ['browser.tabs.url'],
    mutates: false,
    // Full URLs must never be broadcast on graph:live; a grant is a pull, not a publish.
    requires: ['capability:browser.tabs.read'],
  },
  {
    id: 'capability:browser.tabs.focus',
    label: 'Focus a browser tab',
    entityTypes: ['browser:BrowserTab'],
    routes: ['browser.tab.focus'],
    mutates: true,
  },
  {
    id: 'capability:browser.navigate',
    label: 'Open a page in the browser',
    entityTypes: ['browser:WebPage'],
    routes: ['browser.page.open'],
    mutates: true,
  },
  {
    id: 'capability:browser.history.read',
    label: 'Search the derived history index',
    entityTypes: ['browser:HistoryVisit', 'browser:WebPage', 'browser:BrowserBookmark'],
    routes: ['browser.history.search'],
    mutates: false,
  },
  {
    id: 'capability:browser.debug',
    label: 'Capture console and network events from one tab',
    entityTypes: ['browser:ConsoleEntry', 'browser:NetworkRequest'],
    routes: ['browser.console.attach', 'browser.network.attach'],
    mutates: true,
    requires: ['capability:browser.tabs.read'],
  },
];

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export const BROWSER_COMMANDS: CommandEntry[] = [
  {
    id: 'browser.tabs.query',
    noun: 'browser.tab',
    verb: 'query',
    aliases: { list: 'query' },
    description: 'List live tabs (host and title only; full URLs require browser.tabs.url).',
    args: [{ name: 'profile', type: 'string', description: 'Browser profile slug. Defaults to the active one.' }],
    options: {
      allWindows: { type: 'boolean', default: false },
      limit: { type: 'number', default: 100 },
      json: { type: 'boolean', default: false },
    },
    handler: 'browser.tabs.query',
    class: 'R',
    capability: 'capability:browser.tabs.read',
    returns: { shape: 'browserTabList' },
    presentation: { human: { layout: 'table', title: 'Tabs', columns: ['title', 'urlHost', 'active'] }, json: { stable: true } },
    tool: { expose: true, name: 'browser_tabs_query' },
    usage: 'browser.tab query [--all-windows] [--limit N]',
  },
  {
    id: 'browser.tabs.url',
    noun: 'browser.tab',
    verb: 'url',
    description: 'Resolve the full URL of one tab. Capability-gated; never published to graph:live.',
    args: [{ name: 'tab', type: 'entity-ref', required: true, description: 'A browser:...:tab:<id> entity ref.' }],
    handler: 'browser.tabs.url',
    class: 'R',
    capability: 'capability:browser.tabs.url',
    returns: { shape: 'browserTabUrl' },
    presentation: { human: { layout: 'kv', title: 'Tab URL' }, json: { stable: true } },
    tool: { expose: true, name: 'browser_tabs_url' },
    usage: 'browser.tab url TAB',
  },
  {
    id: 'browser.tab.focus',
    noun: 'browser.tab',
    verb: 'focus',
    description: 'Focus an existing tab. Harness effect; no durable graph write.',
    args: [{ name: 'tab', type: 'entity-ref', required: true }],
    handler: 'browser.tab.focus',
    class: 'X',
    capability: 'capability:browser.tabs.focus',
    returns: { shape: 'harnessResult' },
    presentation: { human: { layout: 'kv', title: 'focus' }, json: { stable: true } },
    tool: { expose: true, name: 'browser_tab_focus' },
    usage: 'browser.tab focus TAB',
  },
  {
    id: 'browser.page.open',
    noun: 'browser.page',
    verb: 'open',
    description: 'Open a WebPage entity or URL in the browser.',
    args: [{ name: 'target', type: 'entity-ref', required: true, description: 'WebPage entity id or URL string.' }],
    options: { profile: { type: 'string' }, json: { type: 'boolean', default: false } },
    handler: 'browser.page.open',
    class: 'X',
    capability: 'capability:browser.navigate',
    returns: { shape: 'harnessResult' },
    presentation: { human: { layout: 'kv', title: 'open' }, json: { stable: true } },
    tool: { expose: true, name: 'browser_page_open' },
    usage: 'browser.page open TARGET',
  },
  {
    id: 'browser.history.search',
    noun: 'browser.history',
    verb: 'search',
    description: 'Search the bounded derived history index (metadata only, no page bodies).',
    args: [{ name: 'query', type: 'string', required: true }],
    options: { limit: { type: 'number', default: 20 }, since: { type: 'string', description: 'ISO date lower bound' } },
    handler: 'browser.history.search',
    class: 'R',
    capability: 'capability:browser.history.read',
    returns: { shape: 'historyVisitList' },
    presentation: { human: { layout: 'table', title: 'History', columns: ['visitedAt', 'title', 'host'] }, json: { stable: true } },
    tool: { expose: true, name: 'browser_history_search' },
    usage: 'browser.history search QUERY [--limit N] [--since ISO]',
  },
  {
    id: 'browser.console.attach',
    noun: 'browser.console',
    verb: 'attach',
    description: 'Capture a bounded, redacted slice of one tab’s console output via the page bridge.',
    args: [{ name: 'tab', type: 'entity-ref', required: true }],
    options: { durationMs: { type: 'number', default: 10000 }, limit: { type: 'number', default: 50 } },
    handler: 'browser.console.attach',
    class: 'X',
    capability: 'capability:browser.debug',
    returns: { shape: 'consoleEntryList' },
    presentation: { human: { layout: 'table', title: 'Console', columns: ['level', 'text', 'observedAt'] }, json: { stable: true } },
    tool: { expose: true, name: 'browser_console_attach' },
    usage: 'browser.console attach TAB [--duration-ms N] [--limit N]',
  },
  {
    id: 'browser.network.attach',
    noun: 'browser.network',
    verb: 'attach',
    description: 'Capture a bounded, redacted slice of one tab’s network activity via CDP.',
    args: [{ name: 'tab', type: 'entity-ref', required: true }],
    options: { durationMs: { type: 'number', default: 10000 }, limit: { type: 'number', default: 50 } },
    handler: 'browser.network.attach',
    class: 'X',
    capability: 'capability:browser.debug',
    returns: { shape: 'networkRequestList' },
    presentation: {
      human: { layout: 'table', title: 'Network', columns: ['method', 'urlHost', 'status', 'timingMs'] },
      json: { stable: true },
    },
    tool: { expose: true, name: 'browser_network_attach' },
    usage: 'browser.network attach TAB [--duration-ms N] [--limit N]',
  },
];

/** ADR-0047 §2: schema-declared actions, one command contract (no second handler system). */
export const BROWSER_ACTIONS: SchemaActionBinding[] = [
  {
    id: 'browser.tab.focus',
    label: 'Focus tab',
    schema: 'browser:BrowserTab',
    command: 'browser.tab.focus',
    targetParam: 'tab',
    capability: 'capability:browser.tabs.focus',
    confirm: false,
  },
  {
    id: 'browser.tab.url',
    label: 'Reveal full URL',
    schema: 'browser:BrowserTab',
    command: 'browser.tabs.url',
    targetParam: 'tab',
    capability: 'capability:browser.tabs.url',
    confirm: false,
  },
  {
    id: 'browser.page.open',
    label: 'Open page',
    schema: 'browser:WebPage',
    command: 'browser.page.open',
    targetParam: 'target',
    capability: 'capability:browser.navigate',
    confirm: false,
  },
  {
    id: 'browser.bookmark.open',
    label: 'Open bookmark',
    schema: 'browser:BrowserBookmark',
    command: 'browser.page.open',
    targetParam: 'target',
    capability: 'capability:browser.navigate',
    confirm: false,
  },
];

// ---------------------------------------------------------------------------
// Lookups and derived views
// ---------------------------------------------------------------------------

const byId = new Map(BROWSER_COMMANDS.map((command) => [command.id, command]));
const byVerb = new Map<string, CommandEntry>();
for (const command of BROWSER_COMMANDS) {
  byVerb.set(`${command.noun} ${command.verb}`.toLowerCase(), command);
  byVerb.set(command.verb.toLowerCase(), command);
  for (const alias of Object.keys(command.aliases ?? {})) byVerb.set(alias.toLowerCase(), command);
}
const capabilityById = new Map(BROWSER_CAPABILITIES.map((grant) => [grant.id, grant]));

/** Manifest entry for a stable command id. Unknown ids fail closed. */
export function manifestEntry(id: string): CommandEntry | null {
  return byId.get(id) ?? null;
}

/** Manifest entry for a canonical noun+verb, bare verb, or alias. */
export function manifestEntryForVerb(verb: string): CommandEntry | null {
  return byVerb.get(String(verb).toLowerCase()) ?? null;
}

export function capabilityGrant(id: string): CapabilityGrant | null {
  return capabilityById.get(id) ?? null;
}

/** Commands reachable with the given grant ids (aliases included in by-verb lookup). */
export function commandsForCapabilities(grants: Iterable<string>): CommandEntry[] {
  const held = new Set(grants);
  return BROWSER_COMMANDS.filter((command) => held.has(command.capability));
}

/** ADR-0047 §3: projections render only affordances the actor's token grants. */
export function actionsForSchema(schema: string, grants: Iterable<string>): SchemaActionBinding[] {
  const held = new Set(grants);
  return BROWSER_ACTIONS.filter((action) => action.schema === schema && held.has(action.capability));
}

/**
 * Static integrity check for the manifest. Returns errors instead of throwing so
 * the same check can run in a build step, a vitest case, or a hub conformance
 * endpoint. Every reference must resolve: command -> capability, capability ->
 * routes/requires/entity types, action -> schema/command/capability/parameter.
 */
export function validateManifest(): string[] {
  const errors: string[] = [];
  const schemaIds = new Set(browserOntologies.map((ontology) => ontology['@id']));
  const commandIds = new Set<string>();
  const toolNames = new Set<string>();
  const knownVerbs = new Set(BROWSER_COMMANDS.map((command) => command.verb.toLowerCase()));

  for (const command of BROWSER_COMMANDS) {
    if (commandIds.has(command.id)) errors.push(`duplicate command id ${command.id}`);
    commandIds.add(command.id);
    if (!command.noun || !command.verb) errors.push(`${command.id} missing noun or verb`);
    if (!command.handler) errors.push(`${command.id} missing handler`);
    if (!capabilityById.has(command.capability)) {
      errors.push(`${command.id} references unknown capability ${command.capability}`);
    }
    for (const [alias, canonical] of Object.entries(command.aliases ?? {})) {
      if (!knownVerbs.has(String(canonical).toLowerCase())) {
        errors.push(`${command.id} alias ${alias} points at unknown verb ${canonical}`);
      }
    }
    if (command.tool?.expose) {
      if (toolNames.has(command.tool.name)) errors.push(`duplicate tool name ${command.tool.name}`);
      toolNames.add(command.tool.name);
    }
  }

  for (const grant of BROWSER_CAPABILITIES) {
    if (capabilityById.get(grant.id) !== grant) errors.push(`duplicate capability id ${grant.id}`);
    for (const route of grant.routes) {
      if (!commandIds.has(route)) errors.push(`${grant.id} references unknown route ${route}`);
    }
    for (const required of grant.requires ?? []) {
      if (!capabilityById.has(required)) errors.push(`${grant.id} requires unknown capability ${required}`);
    }
    for (const entityType of grant.entityTypes) {
      if (!schemaIds.has(entityType)) errors.push(`${grant.id} references unknown schema ${entityType}`);
    }
  }

  const actionIds = new Set<string>();
  for (const action of BROWSER_ACTIONS) {
    if (actionIds.has(action.id)) errors.push(`duplicate action id ${action.id}`);
    actionIds.add(action.id);
    if (!schemaIds.has(action.schema)) errors.push(`${action.id} references unknown schema ${action.schema}`);
    const command = byId.get(action.command);
    if (!command) {
      errors.push(`${action.id} references unknown command ${action.command}`);
      continue;
    }
    if (command.capability !== action.capability) {
      errors.push(`${action.id} capability ${action.capability} != command ${command.capability}`);
    }
    const paramNames = [...(command.args ?? []), ...Object.keys(command.options ?? {})].map((item) =>
      typeof item === 'string' ? item : item.name,
    );
    if (!paramNames.includes(action.targetParam)) {
      errors.push(`${action.id} targetParam ${action.targetParam} absent from ${command.id}`);
    }
  }

  return errors;
}

/** Serializable manifest for parity tests and the hub's Lexicon surface. */
export function manifestJson() {
  return {
    version: BROWSER_MANIFEST_VERSION,
    commands: BROWSER_COMMANDS,
    capabilities: BROWSER_CAPABILITIES,
    actions: BROWSER_ACTIONS,
  };
}

function ollamaType(commandType: string): string {
  switch (commandType) {
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'string';
  }
}

/**
 * Derived tool schema. This is the intended single source for agent tools;
 * wiring it into chat dispatch replaces the hand-maintained browser tool defs
 * in `lib/browser/tools.ts` in a later step. It is not a second contract.
 */
export function toOllamaTool(entry: CommandEntry): OllamaTool {
  if (!entry.tool?.expose) {
    throw new Error(`Command ${entry.id} is not exposed as a tool`);
  }
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const arg of entry.args ?? []) {
    properties[arg.name] = {
      type: ollamaType(arg.type),
      ...(arg.description ? { description: arg.description } : {}),
    };
    if (arg.required) required.push(arg.name);
  }
  for (const [name, raw] of Object.entries(entry.options ?? {})) {
    const option = raw as { type?: string; description?: string };
    properties[name] = {
      type: ollamaType(option.type ?? 'string'),
      ...(option.description ? { description: option.description } : {}),
    };
  }
  return {
    type: 'function',
    function: {
      name: entry.tool.name,
      description: entry.description,
      parameters: { type: 'object', properties, ...(required.length ? { required } : {}) },
    },
  };
}

export function exposedOllamaTools(): OllamaTool[] {
  return BROWSER_COMMANDS.filter((command) => command.tool?.expose).map(toOllamaTool);
}
