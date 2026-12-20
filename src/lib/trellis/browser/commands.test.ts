import { describe, expect, it } from 'vitest';
import {
  BROWSER_ACTIONS,
  BROWSER_CAPABILITIES,
  BROWSER_COMMANDS,
  BROWSER_MANIFEST_VERSION,
  actionsForSchema,
  capabilityGrant,
  commandsForCapabilities,
  exposedOllamaTools,
  manifestEntry,
  manifestEntryForVerb,
  toOllamaTool,
  validateManifest,
} from './commands';

describe('browser command manifest', () => {
  it('has no dangling command, capability, schema, action or parameter references', () => {
    expect(validateManifest()).toEqual([]);
  });

  it('bumps and exposes a serializable version', () => {
    expect(BROWSER_MANIFEST_VERSION).toBe(1);
  });

  it('resolves stable ids, verbs and aliases, failing closed for unknown ids', () => {
    expect(manifestEntry('browser.tabs.query')?.class).toBe('R');
    expect(manifestEntryForVerb('browser.tab query')?.id).toBe('browser.tabs.query');
    expect(manifestEntryForVerb('list')?.id).toBe('browser.tabs.query');
    expect(manifestEntry('browser.tab.destroy')).toBeNull();
    expect(manifestEntryForVerb('destroy')).toBeNull();
  });

  it('filters commands and projection actions by granted capabilities', () => {
    expect(commandsForCapabilities(['capability:browser.tabs.read']).map((entry) => entry.id)).toEqual([
      'browser.tabs.query',
    ]);
    expect(actionsForSchema('browser:BrowserTab', ['capability:browser.tabs.read'])).toEqual([]);
    expect(
      actionsForSchema('browser:BrowserTab', ['capability:browser.tabs.read', 'capability:browser.tabs.url']).map(
        (action) => action.id,
      ),
    ).toEqual(['browser.tab.url']);
  });

  it('splits tab metadata from full URL reads', () => {
    const read = capabilityGrant('capability:browser.tabs.read');
    const url = capabilityGrant('capability:browser.tabs.url');
    expect(read?.fields).toContain('urlHost');
    expect(read?.fields).not.toContain('url');
    expect(url?.requires).toEqual(['capability:browser.tabs.read']);
    expect(url?.routes).toEqual(['browser.tabs.url']);
  });

  it('derives unique Ollama tools from the manifest without a second hand-maintained contract', () => {
    const tools = exposedOllamaTools();
    expect(tools.map((tool) => tool.function.name)).toEqual(
      expect.arrayContaining(['browser_tabs_query', 'browser_page_open', 'browser_history_search']),
    );
    expect(new Set(tools.map((tool) => tool.function.name)).size).toBe(tools.length);
  });

  it('keeps required arguments and options in derived tool schemas', () => {
    const query = manifestEntry('browser.tabs.query');
    expect(query).not.toBeNull();
    const tool = toOllamaTool(query!);
    const parameters = tool.function.parameters as {
      type: string;
      properties: Record<string, unknown>;
      required?: string[];
    };
    expect(parameters.type).toBe('object');
    expect(parameters.properties).toHaveProperty('allWindows');
    expect(parameters.properties).not.toHaveProperty('url');
    expect(parameters.required).toBeUndefined();
  });

  it('keeps command, capability and action counts in sync with manifestJson', () => {
    const manifest = manifestJson();
    expect(manifest.commands).toBe(BROWSER_COMMANDS);
    expect(manifest.capabilities).toBe(BROWSER_CAPABILITIES);
    expect(manifest.actions).toBe(BROWSER_ACTIONS);
  });
});
