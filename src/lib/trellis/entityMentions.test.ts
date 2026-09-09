import { describe, expect, it } from 'vitest';
import type { EntityRecord } from 'trellis/browser-core';
import {
  describeEntity,
  entityFacts,
  entityTitle,
  extractEntityIdCandidates,
  filterEntityMentions,
  findReferencedEntities,
} from './entityMentions';

function makeEntity(id: string, type: string, attributes: Record<string, string | number | boolean> = {}): EntityRecord {
  return {
    id,
    type,
    facts: [
      { e: id, a: 'type', v: type },
      ...Object.entries(attributes).map(([a, v]) => ({ e: id, a, v })),
    ],
    links: [],
  };
}

const UUID_A = 'e224e1a4-b35d-47b0-bfe8-914fcfe29321';
const UUID_B = '9f0c2f60-6a91-4a8d-b8e1-0c9a3e2f0b11';
const customId = 'webmcp.toolTrace:abc123';

const entities = [
  makeEntity(UUID_A, 'Task', { title: 'Ship the card', dueDate: '2026-09-10' }),
  makeEntity(UUID_B, 'Note', { description: 'A note' }),
  makeEntity(customId, 'webmcp.toolTrace', { toolName: 'trellis_create_entity' }),
];

describe('extractEntityIdCandidates', () => {
  it('finds bare UUIDs in prose', () => {
    expect(extractEntityIdCandidates(`task ${UUID_A} is done`)).toEqual([UUID_A]);
  });

  it('finds @-prefixed entity tokens and strips trailing punctuation', () => {
    expect(extractEntityIdCandidates(`see @${UUID_A} and @${customId}.`)).toEqual([UUID_A, customId]);
  });

  it('deduplicates repeated ids', () => {
    expect(extractEntityIdCandidates(`@${UUID_A} ${UUID_A}`)).toEqual([UUID_A]);
  });

  it('does not pick up non-entity @ tokens', () => {
    expect(extractEntityIdCandidates('ping @support').filter((id) => entities.some((e) => e.id === id))).toEqual([]);
  });
});

describe('findReferencedEntities', () => {
  it('returns entities referenced by bare uuid or @mention', () => {
    const found = findReferencedEntities(`do this: @${UUID_A} and ${UUID_B}`, entities);
    expect(found.map((e) => e.id)).toEqual([UUID_A, UUID_B]);
  });

  it('ignores tokens that are not entities', () => {
    const found = findReferencedEntities(`use @trellis_create_entity tool`, entities);
    expect(found).toEqual([]);
  });
});

describe('filterEntityMentions', () => {
  it('matches by id, type, or title', () => {
    expect(filterEntityMentions(entities, 'ship')).toEqual([entities[0]]);
    expect(filterEntityMentions(entities, 'note')).toEqual([entities[1]]);
    expect(filterEntityMentions(entities, 'toolTrace')).toEqual([entities[2]]);
    expect(filterEntityMentions(entities, UUID_A.slice(0, 8))).toEqual([entities[0]]);
  });

  it('clamps to the limit', () => {
    expect(filterEntityMentions(entities, '', 2)).toHaveLength(2);
  });
});

describe('entity display helpers', () => {
  it('derives a title/name', () => {
    expect(entityTitle(entities[0])).toBe('Ship the card');
    expect(entityTitle(entities[1])).toBeNull();
  });

  it('derives non-type facts', () => {
    expect(entityFacts(entities[0]).map((f) => f.attribute)).toEqual(['title', 'dueDate']);
  });

  it('describes an entity compactly', () => {
    expect(describeEntity(entities[0])).toBe('Ship the card | title: Ship the card | dueDate: 2026-09-10');
  });
});
