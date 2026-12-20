import { describe, expect, it } from 'vitest';
import { boundText, redactTab, sanitizeProfile, urlHost } from './hub-bridge';

describe('browser hub redaction', () => {
  it('makes profile slugs path and id safe', () => {
    expect(sanitizeProfile('My Profile/Dev')).toBe('my-profile-dev');
    expect(sanitizeProfile('')).toBe('default');
  });

  it('keeps only http(s) hosts', () => {
    expect(urlHost('HTTPS://Example.COM:443/a?secret=1#x')).toBe('example.com');
    expect(urlHost('chrome://settings')).toBeNull();
    expect(urlHost('data:text/html,hello')).toBeNull();
    expect(urlHost('not a url')).toBeNull();
  });

  it('bounds page titles', () => {
    expect(boundText('x'.repeat(900), 512)).toHaveLength(512);
    expect(boundText(42, 512)).toBe('');
  });

  it('publishes tab metadata without the full URL', async () => {
    const entry = await redactTab(
      {
        id: 7,
        windowId: 3,
        url: 'https://example.com/a?token=secret#frag',
        title: 'Example',
        active: true,
        pinned: false,
        discarded: false,
      },
      'default',
      1_700_000_000_000,
    );

    expect(entry).not.toBeNull();
    expect(entry?.entity).toBe('browser:chromium:default:tab:7');
    expect(entry?.attrs.urlHost).toBe('example.com');
    expect(entry?.attrs.page).toMatch(/^web:[0-9a-f]{64}$/);
    expect(entry?.attrs.syncedVia).toBe('integration:browser:chromium:default');
    expect(entry?.attrs.window).toBe('browser:chromium:default:window:3');
    expect(JSON.stringify(entry?.attrs)).not.toContain('token=secret');
    expect(JSON.stringify(entry?.attrs)).not.toContain('#frag');
  });

  it('ignores non-page tabs', async () => {
    expect(await redactTab({ id: 9, url: 'chrome://extensions' }, 'default')).toBeNull();
    expect(await redactTab({ url: 'https://example.com' }, 'default')).toBeNull();
  });
});
