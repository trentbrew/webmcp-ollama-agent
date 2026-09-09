import type { EntityRecord } from 'trellis/browser-core';

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const AT_TOKEN_RE = /@([\w.:-]+)/g;

/** The display title/name for an entity, if it has one. */
export function entityTitle(entity: EntityRecord): string | null {
  const fact = entity.facts.find((f) => f.a === 'title' || f.a === 'name');
  return fact?.v ? String(fact.v) : null;
}

/** Non-`type` facts as display-ready {attribute, value} pairs. */
export function entityFacts(entity: EntityRecord): Array<{ attribute: string; value: string }> {
  return entity.facts
    .filter((f) => f.a !== 'type')
    .map((f) => ({ attribute: f.a, value: String(f.v) }));
}

/** Compose a compact, model-readable summary of an entity. */
export function describeEntity(entity: EntityRecord): string {
  const parts: string[] = [];
  const title = entityTitle(entity);
  if (title) parts.push(title);
  const facts = entityFacts(entity).slice(0, 8);
  for (const fact of facts) parts.push(`${fact.attribute}: ${fact.value}`);
  return parts.join(' | ');
}

/**
 * Pull every candidate entity id out of a blob of text. Catches bare UUIDs (the
 * shape `trellis_create_entity` emits) and `@`-prefixed tokens (the composer's
 * entity mention). Returns only the raw tokens; existence is checked elsewhere.
 */
export function extractEntityIdCandidates(text: string): string[] {
  const tokens = new Set<string>();
  for (const match of text.matchAll(UUID_RE)) tokens.add(match[0]);
  for (const match of text.matchAll(AT_TOKEN_RE)) {
    const token = match[1].replace(/[.,;:!?)]+$/, '');
    if (token) tokens.add(token);
  }
  return [...tokens];
}

/** The subset of `entities` referenced by the given text, in first-seen order. */
export function findReferencedEntities(text: string, entities: EntityRecord[]): EntityRecord[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const found: EntityRecord[] = [];
  for (const id of extractEntityIdCandidates(text)) {
    const entity = byId.get(id);
    if (entity) found.push(entity);
  }
  return found;
}

/** Filter entities for the composer's `@` autocomplete, by id/type/title. */
export function filterEntityMentions(entities: EntityRecord[], query: string, limit = 8): EntityRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return entities.slice(0, limit);
  return entities
    .filter((entity) => {
      if (entity.id.toLowerCase().includes(q)) return true;
      if (entity.type.toLowerCase().includes(q)) return true;
      const title = entityTitle(entity);
      return title ? title.toLowerCase().includes(q) : false;
    })
    .slice(0, limit);
}

export function formatEntityMention(id: string): string {
  return `@${id}`;
}
