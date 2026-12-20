/**
 * browser@0.1 — browser vocabulary for the global hub (turtleos ADR 0009).
 *
 * Pure Lexicon: schemas, stable ids, and the declarative command manifest.
 * Observation, native messaging, capability enforcement and write paths belong
 * to the Harness layer, not here.
 *
 * @module webmcp/trellis/browser
 */

export {
  BROWSER_LEXICON_ID,
  BROWSER_LEXICON_VERSION,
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
  browserOntologies,
  createBrowserId,
  createIntegrationId,
  createBrowserWindowId,
  createBrowserTabId,
  createAliasId,
  createBrowserExtensionId,
  createBookmarkId,
  createVisitId,
  createConsoleEntryId,
  createNetworkRequestId,
  normalizeUrl,
  createWebPageId,
} from './ontology.js';

export {
  BROWSER_MANIFEST_VERSION,
  BROWSER_CAPABILITIES,
  BROWSER_COMMANDS,
  BROWSER_ACTIONS,
  manifestEntry,
  manifestEntryForVerb,
  capabilityGrant,
  commandsForCapabilities,
  actionsForSchema,
  validateManifest,
  manifestJson,
  toOllamaTool,
  exposedOllamaTools,
} from './commands.js';

export type {
  CommandClass,
  CommandArg,
  CommandEntry,
  SchemaActionBinding,
  CapabilityGrant,
} from './commands.js';
