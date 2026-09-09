import { describe, expect, it, vi } from 'vitest';

vi.mock('../stores/navIndicators.svelte', () => ({
  clearChatNavUnread: vi.fn(),
  navIndicators: { chatUnread: false },
}));

import { get } from 'svelte/store';
import { currentPage, navigateTo } from '../stores/navigation';
import type { EntityRecord } from 'trellis/browser-core';

describe('Graph Navigation & Shell Integration', () => {
  it('navigates to "graph" page', () => {
    navigateTo('graph');
    expect(get(currentPage)).toBe('graph');
  });

  it('navigates to "facts" page as alias', () => {
    navigateTo('facts');
    expect(get(currentPage)).toBe('facts');
  });

  it('allows switching between chat and graph', () => {
    navigateTo('chat');
    expect(get(currentPage)).toBe('chat');
    navigateTo('graph');
    expect(get(currentPage)).toBe('graph');
  });
});

describe('Graph Entity and Network Logic', () => {
  const sampleEntities: EntityRecord[] = [
    {
      id: 'user-1',
      type: 'User',
      facts: [
        { e: 'user-1', a: 'name', v: 'Trent' },
        { e: 'user-1', a: 'role', v: 'Developer' },
      ],
      links: [{ e1: 'user-1', e2: 'proj-1', a: 'assignedTo' }],
    },
    {
      id: 'proj-1',
      type: 'Project',
      facts: [{ e: 'proj-1', a: 'title', v: 'WebMCP Graph' }],
      links: [],
    },
    {
      id: 'task-1',
      type: 'Task',
      facts: [{ e: 'task-1', a: 'title', v: 'Implement force graph' }],
      links: [
        { e1: 'task-1', e2: 'user-1', a: 'assignedTo' },
        { e1: 'task-1', e2: 'proj-1', a: 'partOf' },
      ],
    },
  ];

  it('extracts unique entity types', () => {
    const set = new Set<string>();
    for (const e of sampleEntities) set.add(e.type);
    const types = Array.from(set).sort();
    expect(types).toEqual(['Project', 'Task', 'User']);
  });

  it('resolves inbound links correctly', () => {
    const targetId = 'proj-1';
    const inbounds: Array<{ sourceId: string; sourceType: string; attribute: string }> = [];
    for (const e of sampleEntities) {
      for (const l of e.links) {
        if (l.e2 === targetId) {
          inbounds.push({ sourceId: e.id, sourceType: e.type, attribute: l.a });
        }
      }
    }
    expect(inbounds).toHaveLength(2);
    expect(inbounds.map((i) => i.sourceId).sort()).toEqual(['task-1', 'user-1']);
  });

  it('constructs edges from entity links', () => {
    const edges: Array<{ sourceId: string; targetId: string; attribute: string }> = [];
    for (const e of sampleEntities) {
      for (const l of e.links) {
        edges.push({ sourceId: e.id, targetId: l.e2, attribute: l.a });
      }
    }
    expect(edges).toHaveLength(3);
    expect(edges).toEqual([
      { sourceId: 'user-1', targetId: 'proj-1', attribute: 'assignedTo' },
      { sourceId: 'task-1', targetId: 'user-1', attribute: 'assignedTo' },
      { sourceId: 'task-1', targetId: 'proj-1', attribute: 'partOf' },
    ]);
  });
});
