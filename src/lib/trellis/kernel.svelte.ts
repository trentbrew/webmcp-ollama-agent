import { SqlJsKernelBackend, TrellisKernel } from 'trellis/browser-core';
import { patchSqlJsKernelBackendForExtension } from './kernelShim';
import { isOpfsAvailable, onPersistenceHealthChange } from './opfs';
import { workUnitOntologies } from './workunit/ontology.js';
import { WorkUnitManager } from './workunit/workunit-manager.js';
import { browserOntologies } from './browser/ontology.js';

export const trellisState = $state({
  status: 'idle' as 'idle' | 'booting' | 'ready' | 'error',
  error: null as string | null,
  opsReplayed: 0,
  opCount: 0,
  // `degraded` means work is happening in memory but is NOT reaching disk --
  // it will be lost on reload. Worth showing in the UI, not just logging.
  persistence: 'ok' as 'ok' | 'degraded',
  persistenceError: null as string | null,
});

onPersistenceHealthChange((health) => {
  trellisState.persistence = health.state;
  trellisState.persistenceError = health.reason;
});

let kernelPromise: Promise<TrellisKernel> | null = null;
let workUnitManager: WorkUnitManager | null = null;

export function getTrellisKernel(): Promise<TrellisKernel> {
  if (!kernelPromise) kernelPromise = boot();
  return kernelPromise;
}

export function getWorkUnitManager(): WorkUnitManager {
  if (!workUnitManager) {
    throw new Error('WorkUnitManager not initialized. Call getTrellisKernel() first.');
  }
  return workUnitManager;
}

async function boot(): Promise<TrellisKernel> {
  trellisState.status = 'booting';
  trellisState.error = null;

  if (!isOpfsAvailable()) {
    trellisState.status = 'error';
    trellisState.error = 'OPFS is not available in this context.';
    throw new Error(trellisState.error);
  }

  try {
    patchSqlJsKernelBackendForExtension(SqlJsKernelBackend);

    const backend = await SqlJsKernelBackend.create({ dbPath: 'webmcp-trellis-graph.sqlite', autoFlushEvery: 20 });
    backend.init();

    const kernel = new TrellisKernel({ backend, agentId: 'webmcp-extension', autoReplay: true });

    // Register WorkUnit ontologies (kernel expects SchemaDefinition format)
    for (const ontology of workUnitOntologies) {
      try {
        if (!ontology || typeof ontology['@id'] !== 'string') {
          console.warn('[trellis] Skipping invalid ontology without @id:', ontology);
          continue;
        }
        kernel.createOntology(ontology);
      } catch (error) {
        // Ontology may already exist from previous session
        if (!String(error).includes('already exists')) {
          console.warn('[trellis] Failed to register WorkUnit ontology:', error);
        }
      }
    }

    // Register browser@0.1 vocabulary (the same SchemaDefinitions posted to the
    // hub's /ontologies route). Vocabulary only -- no browser facts are written
    // here; the local graph stays a cache of the one durable hub.
    for (const ontology of browserOntologies) {
      try {
        kernel.createOntology(ontology);
      } catch (error) {
        if (!String(error).includes('already exists')) {
          console.warn('[trellis] Failed to register browser ontology:', error);
        }
      }
    }

    const { opsReplayed } = kernel.boot();

    trellisState.opsReplayed = opsReplayed;
    trellisState.opCount = backend.getOpCount();
    trellisState.status = 'ready';

    // Initialize WorkUnitManager
    workUnitManager = new WorkUnitManager(kernel);

    return kernel;
  } catch (error) {
    trellisState.status = 'error';
    trellisState.error = error instanceof Error ? error.message : String(error);
    kernelPromise = null;
    throw error;
  }
}

export async function refreshTrellisOpCount(): Promise<void> {
  const kernel = await getTrellisKernel();
  trellisState.opCount = kernel.getBackend().getOpCount();
}
