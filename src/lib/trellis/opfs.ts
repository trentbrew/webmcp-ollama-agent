// OPFS-backed byte storage for the embedded Trellis kernel's SQLite image.
// Origin Private File System is scoped per-extension-origin, survives reloads,
// and (unlike chrome.storage.local) doesn't need the `unlimitedStorage`
// permission or base64/structured-clone overhead for a binary blob.
//
// Failure handling is the whole point of this module's shape. The graph is the
// user's accumulated memory and there is no second copy of it, so "I could not
// read the snapshot" must never be reported as "there is no snapshot" -- the
// caller would boot an empty kernel and the next flush would overwrite the good
// image with it. Every operation therefore returns an explicit status, and a
// read failure SEALS writes process-wide until reload, so a degraded session
// can still be used but can never clobber what's on disk.

// First 16 bytes of every SQLite database file, including the trailing NUL.
const SQLITE_MAGIC = 'SQLite format 3\0';

export type SnapshotRead =
  | { status: 'ok'; data: Uint8Array }
  /** Nothing stored yet (or a zero-length remnant). Booting empty is correct. */
  | { status: 'absent' }
  /** Something is there but we could not read it. Booting empty would destroy it. */
  | { status: 'failed'; reason: string; cause?: unknown };

export type SnapshotWrite = { status: 'ok' } | { status: 'failed'; reason: string; cause?: unknown };

export type PersistenceHealth = {
  /** `degraded` means in-memory work is NOT reaching disk. Surface this to the user. */
  state: 'ok' | 'degraded';
  reason: string | null;
  /** True once a read failure has sealed writes to protect the existing image. */
  sealed: boolean;
};

let health: PersistenceHealth = { state: 'ok', reason: null, sealed: false };
const listeners = new Set<(health: PersistenceHealth) => void>();

function setHealth(next: PersistenceHealth): void {
  health = next;
  for (const listener of listeners) {
    try {
      listener(health);
    } catch {
      // A bad subscriber must not break persistence reporting.
    }
  }
}

export function getPersistenceHealth(): PersistenceHealth {
  return health;
}

export function onPersistenceHealthChange(listener: (health: PersistenceHealth) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Refuse all further writes for the lifetime of this context.
 *
 * Called when we know the on-disk image may hold data this process does not
 * have in memory. Writing a partial or empty image over it would be silent,
 * permanent data loss, so we accept losing the current session's writes instead
 * -- that is recoverable by reloading, the other direction is not.
 */
export function sealWrites(reason: string): void {
  setHealth({ state: 'degraded', reason, sealed: true });
}

/** Test seam: reset module state between cases. Not used in production paths. */
export function __resetPersistenceState(): void {
  setHealth({ state: 'ok', reason: null, sealed: false });
}

function sanitizeName(name: string): string {
  const cleaned = name.replace(/[^\w.-]/g, '_');
  return cleaned || 'trellis.sqlite';
}

function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === 'NotFoundError';
}

function hasSqliteHeader(data: Uint8Array): boolean {
  if (data.byteLength < SQLITE_MAGIC.length) return false;
  for (let i = 0; i < SQLITE_MAGIC.length; i += 1) {
    if (data[i] !== SQLITE_MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

async function getRoot(): Promise<FileSystemDirectoryHandle> {
  return navigator.storage.getDirectory();
}

export async function readOpfsSnapshot(name: string): Promise<SnapshotRead> {
  let root: FileSystemDirectoryHandle;
  try {
    root = await getRoot();
  } catch (error) {
    // OPFS itself is unreachable. We cannot tell whether an image exists, so we
    // must assume it does.
    const reason = `OPFS unavailable: ${describe(error)}`;
    sealWrites(reason);
    return { status: 'failed', reason, cause: error };
  }

  let file: File;
  try {
    const handle = await root.getFileHandle(sanitizeName(name), { create: false });
    file = await handle.getFile();
  } catch (error) {
    if (isNotFound(error)) return { status: 'absent' };
    const reason = `Could not open snapshot "${name}": ${describe(error)}`;
    sealWrites(reason);
    return { status: 'failed', reason, cause: error };
  }

  // A zero-length file holds nothing recoverable (typically an interrupted
  // create), so treating it as absent loses no data and leaves a way forward.
  if (file.size === 0) return { status: 'absent' };

  let data: Uint8Array;
  try {
    data = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    const reason = `Could not read snapshot "${name}" (${file.size} bytes): ${describe(error)}`;
    sealWrites(reason);
    return { status: 'failed', reason, cause: error };
  }

  if (!hasSqliteHeader(data)) {
    // Do not overwrite it -- a truncated or foreign file may still be
    // forensically recoverable, and we have no way to know which.
    const reason = `Snapshot "${name}" is not a SQLite database (${data.byteLength} bytes)`;
    sealWrites(reason);
    return { status: 'failed', reason };
  }

  return { status: 'ok', data };
}

export async function writeOpfsSnapshot(name: string, data: Uint8Array): Promise<SnapshotWrite> {
  if (health.sealed) {
    return { status: 'failed', reason: health.reason ?? 'Writes are sealed' };
  }

  try {
    const root = await getRoot();
    const handle = await root.getFileHandle(sanitizeName(name), { create: true });
    // createWritable() stages into a swap file and only swaps on close(), so a
    // failure partway through leaves the previous image intact.
    const writable = await handle.createWritable();
    await writable.write(data as BufferSource);
    await writable.close();
  } catch (error) {
    const quota = error instanceof Error && error.name === 'QuotaExceededError';
    const reason = quota
      ? `Out of storage writing snapshot "${name}" (${data.byteLength} bytes)`
      : `Failed to persist snapshot "${name}": ${describe(error)}`;
    // Not sealed: a failed write leaves the previous image untouched, so
    // retrying on the next flush is safe and may well succeed.
    setHealth({ state: 'degraded', reason, sealed: health.sealed });
    console.warn('[trellis]', reason, error);
    return { status: 'failed', reason, cause: error };
  }

  if (health.state === 'degraded' && !health.sealed) {
    setHealth({ state: 'ok', reason: null, sealed: false });
  }
  return { status: 'ok' };
}

export function isOpfsAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';
}
