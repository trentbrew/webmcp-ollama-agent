/**
 * WorkUnit Ontology — Schema definitions for WorkUnit entities.
 *
 * WorkUnit: A durable task with intent, constraints, progress, decisions,
 * evidence, and resume state. Persisted in the Trellis graph for
 * cross-session recovery and VCS tracking.
 *
 * Design principle: the high-value content (decisions, evidence, constraints,
 * assumptions) is modeled as real linked entities with relations — not as
 * JSON-serialized strings in EAV attributes. That keeps them queryable via
 * EQL-S, linkable to the entities they're about, and semantically diffable.
 * Only truly scalar/transient state (status, timestamps, a resume cursor)
 * lives as plain attributes on the WorkUnit itself.
 *
 * Each schema is a kernel-compatible `SchemaDefinition` so it can be registered
 * via `kernel.createOntology()` and validated by `findSchemaForType`.
 *
 * @module webmcp/trellis/workunit
 */

import type { TrellisKernel } from 'trellis/browser-core';

// `SchemaDefinition` is not a public export, so derive it from the kernel's
// `createOntology` parameter to stay typed without importing an internal path.
type SchemaDefinition = Parameters<TrellisKernel['createOntology']>[0];

const WORKUNIT_FIELDS = [
  { name: 'title', valueType: 'rich_text' as const, required: true },
  { name: 'description', valueType: 'rich_text' as const },
  {
    name: 'status',
    valueType: 'select' as const,
    selectOptions: ['planning', 'active', 'paused', 'completed', 'archived', 'cancelled'],
  },
  { name: 'intent', valueType: 'rich_text' as const, required: true },
  { name: 'resumeState', valueType: 'json' as const },
  { name: 'createdAt', valueType: 'date' as const, required: true },
  { name: 'updatedAt', valueType: 'date' as const, required: true },
  { name: 'completedAt', valueType: 'date' as const },
  { name: 'agentId', valueType: 'rich_text' as const },
  { name: 'sessionId', valueType: 'rich_text' as const },
  { name: 'parentWorkUnitId', valueType: 'rich_text' as const },
  { name: 'tags', valueType: 'rich_text' as const },
];

const CHECKPOINT_FIELDS = [
  { name: 'workUnitId', valueType: 'rich_text' as const, required: true },
  { name: 'name', valueType: 'rich_text' as const, required: true },
  { name: 'description', valueType: 'rich_text' as const },
  { name: 'opHash', valueType: 'rich_text' as const, required: true },
  { name: 'createdAt', valueType: 'date' as const, required: true },
  { name: 'createdBy', valueType: 'rich_text' as const },
];

const DECISION_FIELDS = [
  { name: 'summary', valueType: 'rich_text' as const, required: true },
  { name: 'rationale', valueType: 'rich_text' as const },
  { name: 'alternatives', valueType: 'json' as const },
  { name: 'madeAt', valueType: 'date' as const, required: true },
  { name: 'madeBy', valueType: 'rich_text' as const },
];

const EVIDENCE_FIELDS = [
  { name: 'kind', valueType: 'select' as const, selectOptions: ['toolResult', 'observation', 'document', 'userInput'] },
  { name: 'summary', valueType: 'rich_text' as const },
  { name: 'source', valueType: 'rich_text' as const },
  { name: 'capturedAt', valueType: 'date' as const, required: true },
];

const CONSTRAINT_FIELDS = [
  { name: 'kind', valueType: 'select' as const, selectOptions: ['budget', 'timeline', 'scope', 'policy', 'technical'] },
  { name: 'value', valueType: 'rich_text' as const },
  { name: 'description', valueType: 'rich_text' as const },
];

const ASSUMPTION_FIELDS = [
  { name: 'statement', valueType: 'rich_text' as const, required: true },
  {
    name: 'status',
    valueType: 'select' as const,
    selectOptions: ['active', 'contradicted', 'validated', 'superseded'],
  },
  { name: 'contradictedAt', valueType: 'date' as const },
  { name: 'contradictedBy', valueType: 'rich_text' as const },
];

const PROGRESS_FIELDS = [
  { name: 'step', valueType: 'rich_text' as const },
  { name: 'completed', valueType: 'checkbox' as const },
  { name: 'blocker', valueType: 'rich_text' as const },
  { name: 'pct', valueType: 'number' as const },
  { name: 'updatedAt', valueType: 'date' as const },
];

export const workUnitOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnit',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnit',
  labelPlural: 'WorkUnits',
  tier: 'user',
  fields: WORKUNIT_FIELDS,
};

export const workUnitCheckpointOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitCheckpoint',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitCheckpoint',
  labelPlural: 'WorkUnitCheckpoints',
  tier: 'user',
  fields: CHECKPOINT_FIELDS,
};

export const workUnitDecisionOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitDecision',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitDecision',
  labelPlural: 'WorkUnitDecisions',
  tier: 'user',
  fields: DECISION_FIELDS,
};

export const workUnitEvidenceOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitEvidence',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitEvidence',
  labelPlural: 'WorkUnitEvidence',
  tier: 'user',
  fields: EVIDENCE_FIELDS,
};

export const workUnitConstraintOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitConstraint',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitConstraint',
  labelPlural: 'WorkUnitConstraints',
  tier: 'user',
  fields: CONSTRAINT_FIELDS,
};

export const workUnitAssumptionOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitAssumption',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitAssumption',
  labelPlural: 'WorkUnitAssumptions',
  tier: 'user',
  fields: ASSUMPTION_FIELDS,
};

export const workUnitProgressOntology: SchemaDefinition = {
  '@id': 'webmcp:WorkUnitProgress',
  '@type': 'trellis:Schema',
  version: '1.0.0',
  label: 'WorkUnitProgress',
  labelPlural: 'WorkUnitProgress',
  tier: 'user',
  fields: PROGRESS_FIELDS,
};

export const workUnitOntologies: SchemaDefinition[] = [
  workUnitOntology,
  workUnitCheckpointOntology,
  workUnitDecisionOntology,
  workUnitEvidenceOntology,
  workUnitConstraintOntology,
  workUnitAssumptionOntology,
  workUnitProgressOntology,
];

export function createWorkUnitId(): string {
  return `workunit:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createCheckpointId(workUnitId: string): string {
  return `checkpoint:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createDecisionId(workUnitId: string): string {
  return `decision:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createEvidenceId(workUnitId: string): string {
  return `evidence:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createConstraintId(workUnitId: string): string {
  return `constraint:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createAssumptionId(workUnitId: string): string {
  return `assumption:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function createProgressId(workUnitId: string): string {
  return `progress:${workUnitId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}
