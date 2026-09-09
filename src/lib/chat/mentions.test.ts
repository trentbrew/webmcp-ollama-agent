import { describe, expect, it } from 'vitest';
import type { EntityRecord } from 'trellis/browser-core';
import type { ToolCallTrace, WebMcpToolSummary } from '../webmcp/protocol';
import { expandMentions } from './mentions';

const UUID = 'e224e1a4-b35d-47b0-bfe8-914fcfe29321';

const tools: WebMcpToolSummary[] = [
  {
    name: 'trellis_create_entity',
    description: 'Create an entity.',
    inputSchema: { type: 'object' },
    origin: 'webmcp-extension',
    invokable: true,
  },
];

const entities: EntityRecord[] = [
  {
    id: UUID,
    type: 'Task',
    facts: [
      { e: UUID, a: 'type', v: 'Task' },
      { e: UUID, a: 'title', v: 'Ship the card' },
      { e: UUID, a: 'dueDate', v: '2026-09-10' },
    ],
    links: [],
  },
];

const traces: ToolCallTrace[] = [
  {
    id: 'trace-1234',
    tabId: 1,
    toolName: 'trellis_create_entity',
    origin: 'webmcp-extension',
    args: { type: 'Task' },
    result: { id: UUID },
    ok: true,
    startedAt: 1,
    durationMs: 5,
    source: 'agent',
  },
];

describe('expandMentions', () => {
  it('expands an @entity mention with the entity summary', () => {
    const out = expandMentions(`@${UUID}`, tools, traces, entities);
    expect(out).toContain(`[Entity "Task": Ship the card | title: Ship the card | dueDate: 2026-09-10]`);
  });

  it('keeps the raw @entity token visible', () => {
    const out = expandMentions(`@${UUID}`, tools, traces, entities);
    expect(out).toContain(`@${UUID}`);
  });

  it('expands @tool mentions as before', () => {
    const out = expandMentions('@trellis_create_entity', tools, traces, entities);
    expect(out).toContain('[Tool "trellis_create_entity": Create an entity.');
  });

  it('leaves unknown @ tokens untouched', () => {
    const out = expandMentions('@nope', tools, traces, entities);
    expect(out).toBe('@nope');
  });

  it('handles a sentence-final entity mention', () => {
    const out = expandMentions(`done with @${UUID}.`, tools, traces, entities);
    expect(out).toContain(`[Entity "Task": Ship the card`);
  });
});
