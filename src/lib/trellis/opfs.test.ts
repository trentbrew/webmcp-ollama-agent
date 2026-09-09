import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetPersistenceState,
  getPersistenceHealth,
  readOpfsSnapshot,
  writeOpfsSnapshot,
} from './opfs';

// These tests exist because of a specific data-loss shape: a read that fails for
// a transient reason used to be indistinguishable from "no snapshot yet", so the
// kernel booted empty and the next flush overwrote the user's graph with it.
// The contract under test is that only genuine absence reports `absent`, and
// that anything ambiguous seals writes so the on-disk image cannot be clobbered.

const SQLITE_HEADER = 'SQLite format 3\0';

function sqliteBytes(payload = 'body'): Uint8Array {
  return new TextEncoder().encode(SQLITE_HEADER + payload);
}

function notFound(): Error {
  const error = new Error('not found');
  error.name = 'NotFoundError';
  return error;
}

type FakeFile = { size: number; arrayBuffer: () => Promise<ArrayBuffer> };

/** Installs a fake OPFS root. `getFileHandle` drives every case we care about. */
function stubOpfs(getFileHandle: (name: string, opts?: { create?: boolean }) => Promise<unknown>) {
  vi.stubGlobal('navigator', {
    storage: { getDirectory: async () => ({ getFileHandle }) },
  });
}

function fileHandleReturning(file: FakeFile, writable?: Partial<Record<string, unknown>>) {
  return async () => ({
    getFile: async () => file,
    createWritable: async () => ({
      write: async () => undefined,
      close: async () => undefined,
      ...writable,
    }),
  });
}

beforeEach(() => {
  __resetPersistenceState();
  // The failure paths warn by design; keep the suite output readable.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('readOpfsSnapshot', () => {
  it('reports absent (not failed) when no snapshot exists yet', async () => {
    stubOpfs(async () => {
      throw notFound();
    });

    expect(await readOpfsSnapshot('graph.sqlite')).toEqual({ status: 'absent' });
    // First run of a fresh install must stay writable.
    expect(getPersistenceHealth().sealed).toBe(false);
  });

  it('reports absent for a zero-length remnant', async () => {
    stubOpfs(fileHandleReturning({ size: 0, arrayBuffer: async () => new ArrayBuffer(0) }));

    expect(await readOpfsSnapshot('graph.sqlite')).toEqual({ status: 'absent' });
    expect(getPersistenceHealth().sealed).toBe(false);
  });

  it('returns the image when the snapshot is a valid SQLite file', async () => {
    const data = sqliteBytes();
    stubOpfs(
      fileHandleReturning({
        size: data.byteLength,
        arrayBuffer: async () => data.buffer as ArrayBuffer,
      }),
    );

    const result = await readOpfsSnapshot('graph.sqlite');
    expect(result.status).toBe('ok');
    expect(result.status === 'ok' && Array.from(result.data)).toEqual(Array.from(data));
  });

  it('fails and seals writes when the file exists but cannot be opened', async () => {
    stubOpfs(async () => {
      throw new Error('device is busy');
    });

    const result = await readOpfsSnapshot('graph.sqlite');
    expect(result.status).toBe('failed');
    expect(getPersistenceHealth().sealed).toBe(true);
  });

  it('fails and seals writes when the bytes are not a SQLite database', async () => {
    const junk = new TextEncoder().encode('this is not a database at all');
    stubOpfs(
      fileHandleReturning({
        size: junk.byteLength,
        arrayBuffer: async () => junk.buffer as ArrayBuffer,
      }),
    );

    const result = await readOpfsSnapshot('graph.sqlite');
    expect(result.status).toBe('failed');
    expect(getPersistenceHealth().sealed).toBe(true);
  });

  it('fails and seals writes when OPFS itself is unreachable', async () => {
    vi.stubGlobal('navigator', {
      storage: {
        getDirectory: async () => {
          throw new Error('SecurityError');
        },
      },
    });

    const result = await readOpfsSnapshot('graph.sqlite');
    expect(result.status).toBe('failed');
    expect(getPersistenceHealth().sealed).toBe(true);
  });
});

describe('writeOpfsSnapshot', () => {
  it('refuses to write once a read failure has sealed writes', async () => {
    stubOpfs(async () => {
      throw new Error('device is busy');
    });
    await readOpfsSnapshot('graph.sqlite');

    // The write must not even be attempted -- this is the overwrite we are
    // preventing, so a stub that would happily succeed still must not run.
    const createWritable = vi.fn();
    stubOpfs(async () => ({ getFile: async () => ({ size: 0 }), createWritable }));

    const result = await writeOpfsSnapshot('graph.sqlite', sqliteBytes());
    expect(result.status).toBe('failed');
    expect(createWritable).not.toHaveBeenCalled();
  });

  it('marks persistence degraded on write failure without sealing', async () => {
    stubOpfs(
      fileHandleReturning(
        { size: 0, arrayBuffer: async () => new ArrayBuffer(0) },
        {
          close: async () => {
            const error = new Error('quota');
            error.name = 'QuotaExceededError';
            throw error;
          },
        },
      ),
    );

    const result = await writeOpfsSnapshot('graph.sqlite', sqliteBytes());
    expect(result.status).toBe('failed');
    expect(getPersistenceHealth().state).toBe('degraded');
    // A failed write leaves the previous image intact, so retrying stays safe.
    expect(getPersistenceHealth().sealed).toBe(false);
  });

  it('recovers to healthy when a later write succeeds', async () => {
    stubOpfs(
      fileHandleReturning(
        { size: 0, arrayBuffer: async () => new ArrayBuffer(0) },
        {
          close: async () => {
            throw new Error('transient');
          },
        },
      ),
    );
    await writeOpfsSnapshot('graph.sqlite', sqliteBytes());
    expect(getPersistenceHealth().state).toBe('degraded');

    stubOpfs(fileHandleReturning({ size: 0, arrayBuffer: async () => new ArrayBuffer(0) }));
    expect(await writeOpfsSnapshot('graph.sqlite', sqliteBytes())).toEqual({ status: 'ok' });
    expect(getPersistenceHealth()).toEqual({ state: 'ok', reason: null, sealed: false });
  });
});
