/**
 * WorkUnit Plugin — Trellis plugin for WorkUnit persistence and lifecycle.
 *
 * Note: the plugin is a lightweight event-hook facade. The WorkUnit ontologies
 * are registered directly via `kernel.createOntology()` in kernel.svelte.ts; this
 * plugin is reserved for lifecycle event handling once the plugin registry is
 * wired into the embedded kernel. `PluginDef` is not a public trellis export, so
 * a minimal structural type is declared here.
 *
 * @module webmcp/trellis/workunit
 */

type PluginCtx = { log: (msg: string) => void };
type PluginEvent = 'entity:created' | 'entity:updated' | 'entity:deleted';
type EventHandler = (data: unknown) => void;

export interface WorkUnitPluginDef {
  id: string;
  name: string;
  version: string;
  description: string;
  eventHandlers: Array<{ event: PluginEvent; handler: EventHandler }>;
  onLoad?: (ctx: PluginCtx) => Promise<void> | void;
  onUnload?: (ctx: PluginCtx) => Promise<void> | void;
}

const WORKUNIT_TYPES = new Set(['WorkUnit', 'WorkUnitCheckpoint']);

function isWorkUnitEntity(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return WORKUNIT_TYPES.has(d.type as string);
}

export function createWorkUnitPlugin(): WorkUnitPluginDef {
  return {
    id: 'webmcp:workunit',
    name: 'WorkUnit',
    version: '1.0.0',
    description: 'Durable task units with intent, constraints, progress, decisions, evidence, and resume state',

    eventHandlers: [
      {
        event: 'entity:created',
        handler: (data) => {
          if (!isWorkUnitEntity(data)) return;
          // Future: trigger WorkUnit lifecycle events, notify watchers
        },
      },
      {
        event: 'entity:updated',
        handler: (data) => {
          if (!isWorkUnitEntity(data)) return;
          // Future: handle status transitions, checkpoint creation
        },
      },
      {
        event: 'entity:deleted',
        handler: (data) => {
          if (!isWorkUnitEntity(data)) return;
          // Future: capture for audit trail
        },
      },
    ],

    onLoad: async (ctx: PluginCtx) => {
      ctx.log('WorkUnit system loaded');
    },

    onUnload: async (ctx: PluginCtx) => {
      ctx.log('WorkUnit system unloaded');
    },
  };
}
