/**
 * Vitest setup — fixes sql.js WASM resolution for the embedded Trellis kernel tests.
 *
 * Root cause: `trellis` is a linked (`link:`) dependency pointing at trellis-node.
 * Its SqlJsKernelBackend computes the sql.js dist dir via
 * `module.createRequire(import.meta.url).resolve('sql.js')`. But `import.meta.url`
 * there is the trellis-node dist chunk, and sql.js is an *optional* dependency of
 * trellis-node that pnpm does not install under trellis-node's own node_modules.
 * So `req.resolve('sql.js')` throws, `sqljsDistDir` stays null, and sql.js's Node
 * entry falls back to `fs.readFileSync('sql-wasm.wasm')` relative to cwd, which
 * fails with `ENOENT`.
 *
 * This setup patches Node's `Module._resolveFilename` so that a `require('sql.js')`
 * (or `req.resolve('sql.js')`) issued from any trellis-node path resolves to the
 * webmcp project's own installed sql.js. That makes `sqljsDistDir` non-null, so the
 * wasm path is computed correctly and every SqlJsKernelBackend test boots.
 */

import Module from 'node:module';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';

const webmcpRequire = createRequire(pathToFileURL(process.cwd() + '/package.json'));

// Resolve sql.js once from the project root (where it's a real dependency).
let sqlJsResolved: string | null = null;
try {
  sqlJsResolved = webmcpRequire.resolve('sql.js');
} catch {
  sqlJsResolved = null;
}

const trellisNodePath = join(process.cwd(), 'node_modules', 'trellis');

// `node_modules/trellis` is a symlink to trellis-node. Resolve its real path so
// we match the module filenames that Node reports (real paths, not the symlink).
let trellisNodeRealPath: string | null = null;
try {
  trellisNodeRealPath = realpathSync(trellisNodePath);
} catch {
  trellisNodeRealPath = null;
}

const trellisNodePrefixes = [trellisNodePath, trellisNodeRealPath].filter(
  (p): p is string => typeof p === 'string' && p.length > 0,
);

// `Module._resolveFilename` is Node's internal resolution hook — not in the
// public type definitions. Access it via an untyped cast.
type ResolveFilename = (
  request: string,
  parent: unknown,
  isMain: boolean,
  options: unknown,
) => string;

const moduleWithResolve = Module as unknown as {
  _resolveFilename: ResolveFilename;
};

const originalResolveFilename = moduleWithResolve._resolveFilename;

moduleWithResolve._resolveFilename = function resolveFilenameForTrellisSqlJs(
  request: string,
  parent: unknown,
  isMain: boolean,
  options: unknown,
): string {
  if (
    request === 'sql.js' &&
    sqlJsResolved &&
    parent &&
    typeof parent === 'object' &&
    'filename' in (parent as { filename?: string }) &&
    typeof (parent as { filename?: string }).filename === 'string' &&
    trellisNodePrefixes.some((prefix) => (parent as { filename: string }).filename.startsWith(prefix))
  ) {
    return sqlJsResolved;
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
