import type { EntityRecord } from 'trellis/browser-core';
import { getTrellisKernel } from './kernel.svelte';

// Reactive cache of entities in the embedded graph, shared by the chat composer
// (`@` autocomplete) and the transcript's inline entity cards. Entities are
// re-read from the kernel on demand so a card or menu never goes stale as the
// agent writes to the graph during a conversation.
export const entityStore = $state({
  entities: [] as EntityRecord[],
  byId: {} as Record<string, EntityRecord | null>,
});

export function getEntities(): EntityRecord[] {
  return entityStore.entities;
}

export function getEntityById(id: string): EntityRecord | null {
  return entityStore.byId[id] ?? null;
}

function sameEntityList(a: EntityRecord[], b: EntityRecord[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id) return false;
  }
  return true;
}

/** Load the full entity list into the reactive cache. */
export async function ensureEntitiesLoaded(): Promise<EntityRecord[]> {
  try {
    const kernel = await getTrellisKernel();
    const list = kernel.listEntities();
    if (!sameEntityList(entityStore.entities, list)) {
      entityStore.entities = list;
      const nextById: Record<string, EntityRecord | null> = {};
      for (const entity of list) nextById[entity.id] = entity;
      entityStore.byId = nextById;
    }
    return entityStore.entities;
  } catch (err) {
    console.warn('[entities] Failed to load entities from kernel:', err);
    return entityStore.entities;
  }
}
