import { describe, expect, it } from 'vitest';
import { dispatchBrowserCommand, parseTabRef, validateOpenTarget } from './command-handlers';

describe('browser command dispatch', () => {
  it('parses tab entity refs and bare ids', () => {
    expect(parseTabRef('browser:chromium:default:tab:42')).toEqual({ profile: 'default', tabId: 42 });
    expect(parseTabRef('browser:chromium:my%20profile:tab:7')).toEqual({ profile: 'my-profile', tabId: 7 });
    expect(parseTabRef('42')).toEqual({ profile: null, tabId: 42 });
    expect(parseTabRef('web:deadbeef')).toBeNull();
  });

  it('only opens http(s) URLs, never unresolved web: ids', () => {
    expect(validateOpenTarget('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(validateOpenTarget('web:0123456789abcdef')).toBeNull();
    expect(validateOpenTarget('javascript:alert(1)')).toBeNull();
    expect(validateOpenTarget('file:///etc/passwd')).toBeNull();
  });

  it('fails closed for undeclared ids', async () => {
    const result = await dispatchBrowserCommand('browser.tab.destroy', {}, []);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Unknown command id');
  });

  it('fails closed when the capability is not granted', async () => {
    const result = await dispatchBrowserCommand('browser.tabs.query', {});
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Missing capability: capability:browser.tabs.read');
  });

  it('honours capability requires chains', async () => {
    const result = await dispatchBrowserCommand(
      'browser.tabs.url',
      { tab: 'browser:chromium:default:tab:1' },
      ['capability:browser.tabs.url'],
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Missing capability');
  });

  it('reports P2 commands as inactive instead of improvising a handler', async () => {
    const result = await dispatchBrowserCommand('browser.network.attach', { tab: '1' }, [
      'capability:browser.debug',
    ]);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('P2');
  });
});
