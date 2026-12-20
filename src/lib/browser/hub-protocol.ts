/**
 * Wire protocol between the companion extension and the native browser host.
 *
 * This is Harness plumbing, not Lexicon: it carries already-redacted realtime
 * facts to `$XDG_RUNTIME_DIR/trellis/graph.ndjson`. Full URLs, queries, headers
 * and debug payloads are deliberately absent from every request shape.
 */

export const BROWSER_NATIVE_HOST = 'com.trentbrew.browser';
export const BROWSER_NATIVE_PROTOCOL = 1;

export type JournalScalar = string | number | boolean | null;
export type JournalAttrs = Record<string, JournalScalar>;

type RequestBase = { v: typeof BROWSER_NATIVE_PROTOCOL };

export type BrowserNativeRequest =
  | (RequestBase & { type: 'ping' })
  | (RequestBase & { type: 'journal.set'; entity: string; attrs: JournalAttrs; ts?: number })
  | (RequestBase & { type: 'journal.drop'; entity: string; ts?: number })
  | (RequestBase & {
      type: 'journal.snapshot';
      source: string;
      entities: Record<string, JournalAttrs>;
      ts?: number;
    });

export type BrowserNativeResponse = {
  ok: boolean;
  written?: number;
  reason?: string;
  version?: number;
  error?: string;
};

export function isBrowserNativeResponse(value: unknown): value is BrowserNativeResponse {
  return Boolean(value && typeof value === 'object' && typeof (value as BrowserNativeResponse).ok === 'boolean');
}
