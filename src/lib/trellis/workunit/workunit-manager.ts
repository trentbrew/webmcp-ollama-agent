/**
 * WorkUnit Manager — Persists WorkUnit lifecycle as entities in the Trellis graph.
 *
 * Provides CRUD operations, checkpoint management, and session recovery
 * for durable WorkUnits that survive browser restarts.
 *
 * Design: decisions, evidence, constraints, assumptions, and progress are real
 * linked entities (not JSON blobs), so they're queryable via EQL-S, linkable to
 * the entities they're about, and semantically diffable.
 *
 * @module webmcp/trellis/workunit
 */

import type { TrellisKernel, Atom, EntityRecord } from 'trellis/browser-core';
import { PROVENANCE } from 'trellis/browser-core';
import {
  createWorkUnitId,
  createCheckpointId,
  createDecisionId,
  createEvidenceId,
  createConstraintId,
  createAssumptionId,
  createProgressId,
} from './ontology.js';

const AGENT_CTX = { provenance: PROVENANCE.agent };

export type WorkUnitStatus = 'planning' | 'active' | 'paused' | 'completed' | 'archived' | 'cancelled';
export type WorkUnitDecisionKind = 'toolResult' | 'observation' | 'document' | 'userInput';
export type WorkUnitConstraintType = 'budget' | 'timeline' | 'scope' | 'policy' | 'technical';
export type WorkUnitAssumptionStatus = 'active' | 'contradicted' | 'validated' | 'superseded';

export interface WorkUnitData {
  id: string;
  title: string;
  description?: string;
  status: WorkUnitStatus;
  intent: string;
  resumeState?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  agentId?: string;
  sessionId?: string;
  parentWorkUnitId?: string;
  tags?: string[];
  decisions?: WorkUnitDecisionData[];
  evidence?: WorkUnitEvidenceData[];
  constraints?: WorkUnitConstraintData[];
  assumptions?: WorkUnitAssumptionData[];
  progress?: WorkUnitProgressData[];
}

export interface WorkUnitCheckpointData {
  id: string;
  workUnitId: string;
  name: string;
  description?: string;
  opHash: string;
  createdAt: string;
  createdBy?: string;
}

export interface WorkUnitDecisionData {
  id: string;
  workUnitId: string;
  summary: string;
  rationale?: string;
  alternatives?: unknown[];
  madeAt: string;
  madeBy?: string;
}

export interface WorkUnitEvidenceData {
  id: string;
  workUnitId: string;
  kind: WorkUnitDecisionKind;
  summary?: string;
  source?: string;
  capturedAt: string;
}

export interface WorkUnitConstraintData {
  id: string;
  workUnitId: string;
  kind: WorkUnitConstraintType;
  value?: string;
  description?: string;
}

export interface WorkUnitAssumptionData {
  id: string;
  workUnitId: string;
  statement: string;
  status: WorkUnitAssumptionStatus;
  contradictedAt?: string;
  contradictedBy?: string;
}

export interface WorkUnitProgressData {
  id: string;
  workUnitId: string;
  step?: string;
  completed?: boolean;
  blocker?: string;
  pct?: number;
  updatedAt?: string;
}

export interface CreateWorkUnitOptions {
  title: string;
  intent: string;
  description?: string;
  agentId?: string;
  sessionId?: string;
  parentWorkUnitId?: string;
  tags?: string[];
}

export interface UpdateWorkUnitOptions {
  title?: string;
  description?: string;
  status?: WorkUnitStatus;
  intent?: string;
  resumeState?: Record<string, unknown>;
  tags?: string[];
}

export class WorkUnitManager {
  private kernel: TrellisKernel;
  private activeWorkUnitId: string | null = null;

  constructor(kernel: TrellisKernel) {
    this.kernel = kernel;
  }

  // -------------------------------------------------------------------------
  // WorkUnit lifecycle
  // -------------------------------------------------------------------------

  async createWorkUnit(opts: CreateWorkUnitOptions): Promise<string> {
    const id = createWorkUnitId();
    const now = new Date().toISOString();

    const attrs: Record<string, Atom> = {
      title: opts.title,
      intent: opts.intent,
      status: 'planning',
      createdAt: now,
      updatedAt: now,
    };

    if (opts.description) attrs.description = opts.description;
    if (opts.agentId) attrs.agentId = opts.agentId;
    if (opts.sessionId) attrs.sessionId = opts.sessionId;
    if (opts.parentWorkUnitId) attrs.parentWorkUnitId = opts.parentWorkUnitId;
    if (opts.tags) attrs.tags = opts.tags.join(',');

    await this.kernel.createEntity(id, 'WorkUnit', attrs, undefined, AGENT_CTX);
    this.activeWorkUnitId = id;
    return id;
  }

  getWorkUnit(id: string): WorkUnitData | null {
    const entity = this.kernel.getEntity(id);
    if (!entity || entity.type !== 'WorkUnit') return null;
    return this.serializeWorkUnit(entity);
  }

  getActiveWorkUnit(): WorkUnitData | null {
    if (!this.activeWorkUnitId) return null;
    return this.getWorkUnit(this.activeWorkUnitId);
  }

  setActiveWorkUnit(id: string): void {
    const entity = this.kernel.getEntity(id);
    if (!entity || entity.type !== 'WorkUnit') {
      throw new Error(`WorkUnit "${id}" not found.`);
    }
    this.activeWorkUnitId = id;
  }

  async updateWorkUnit(id: string, opts: UpdateWorkUnitOptions): Promise<void> {
    const now = new Date().toISOString();
    const attrs: Record<string, Atom> = { updatedAt: now };

    if (opts.title) attrs.title = opts.title;
    if (opts.description !== undefined) attrs.description = opts.description;
    if (opts.status) attrs.status = opts.status;
    if (opts.intent) attrs.intent = opts.intent;
    if (opts.resumeState) attrs.resumeState = JSON.stringify(opts.resumeState);
    if (opts.tags) attrs.tags = opts.tags.join(',');
    if (opts.status === 'completed') attrs.completedAt = now;

    await this.kernel.updateEntity(id, attrs, AGENT_CTX);
  }

  async deleteWorkUnit(id: string): Promise<void> {
    await this.kernel.deleteEntity(id);
    if (this.activeWorkUnitId === id) {
      this.activeWorkUnitId = null;
    }
  }

  listWorkUnits(status?: WorkUnitStatus): WorkUnitData[] {
    const entities = this.kernel.listEntities('WorkUnit', status ? { status } : undefined);
    return entities
      .map((e: EntityRecord) => this.serializeWorkUnit(e))
      .filter((w): w is WorkUnitData => w !== null);
  }

  listActiveWorkUnits(): WorkUnitData[] {
    return this.listWorkUnits().filter(
      (w) => w.status === 'planning' || w.status === 'active' || w.status === 'paused'
    );
  }

  // -------------------------------------------------------------------------
  // Checkpoints
  // -------------------------------------------------------------------------

  async createCheckpoint(workUnitId: string, name: string, description?: string): Promise<string> {
    const opHash = this.kernel.getBackend().getOpCount().toString();
    const id = createCheckpointId(workUnitId);
    const now = new Date().toISOString();

    const attrs: Record<string, Atom> = {
      workUnitId,
      name,
      opHash,
      createdAt: now,
    };

    if (description) attrs.description = description;

    await this.kernel.createEntity(id, 'WorkUnitCheckpoint', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasCheckpoint', id, AGENT_CTX);

    return id;
  }

  getCheckpoints(workUnitId: string): WorkUnitCheckpointData[] {
    return this.readLinked<WorkUnitCheckpointData>(
      workUnitId,
      'hasCheckpoint',
      'WorkUnitCheckpoint',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          name: String(get('name') ?? ''),
          description: (get('description') as string) ?? undefined,
          opHash: String(get('opHash') ?? ''),
          createdAt: String(get('createdAt') ?? ''),
          createdBy: (get('createdBy') as string) ?? undefined,
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Decisions
  // -------------------------------------------------------------------------

  async addDecision(
    workUnitId: string,
    data: { summary: string; rationale?: string; alternatives?: unknown[]; madeBy?: string }
  ): Promise<string> {
    const id = createDecisionId(workUnitId);
    const attrs: Record<string, Atom> = {
      workUnitId,
      summary: data.summary,
      madeAt: new Date().toISOString(),
    };
    if (data.rationale) attrs.rationale = data.rationale;
    if (data.alternatives) attrs.alternatives = JSON.stringify(data.alternatives);
    if (data.madeBy) attrs.madeBy = data.madeBy;

    await this.kernel.createEntity(id, 'WorkUnitDecision', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasDecision', id, AGENT_CTX);
    return id;
  }

  getDecisions(workUnitId: string): WorkUnitDecisionData[] {
    return this.readLinked<WorkUnitDecisionData>(
      workUnitId,
      'hasDecision',
      'WorkUnitDecision',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          summary: String(get('summary') ?? ''),
          rationale: (get('rationale') as string) ?? undefined,
          alternatives: get('alternatives') ? JSON.parse(String(get('alternatives'))) : undefined,
          madeAt: String(get('madeAt') ?? ''),
          madeBy: (get('madeBy') as string) ?? undefined,
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Evidence
  // -------------------------------------------------------------------------

  async addEvidence(
    workUnitId: string,
    data: { kind: WorkUnitDecisionKind; summary?: string; source?: string }
  ): Promise<string> {
    const id = createEvidenceId(workUnitId);
    const attrs: Record<string, Atom> = {
      workUnitId,
      kind: data.kind,
      capturedAt: new Date().toISOString(),
    };
    if (data.summary) attrs.summary = data.summary;
    if (data.source) attrs.source = data.source;

    await this.kernel.createEntity(id, 'WorkUnitEvidence', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasEvidence', id, AGENT_CTX);
    return id;
  }

  getEvidence(workUnitId: string): WorkUnitEvidenceData[] {
    return this.readLinked<WorkUnitEvidenceData>(
      workUnitId,
      'hasEvidence',
      'WorkUnitEvidence',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          kind: (get('kind') as WorkUnitDecisionKind) ?? 'observation',
          summary: (get('summary') as string) ?? undefined,
          source: (get('source') as string) ?? undefined,
          capturedAt: String(get('capturedAt') ?? ''),
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Constraints
  // -------------------------------------------------------------------------

  async addConstraint(
    workUnitId: string,
    data: { kind: WorkUnitConstraintType; value?: string; description?: string }
  ): Promise<string> {
    const id = createConstraintId(workUnitId);
    const attrs: Record<string, Atom> = { workUnitId, kind: data.kind };
    if (data.value) attrs.value = data.value;
    if (data.description) attrs.description = data.description;

    await this.kernel.createEntity(id, 'WorkUnitConstraint', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasConstraint', id, AGENT_CTX);
    return id;
  }

  getConstraints(workUnitId: string): WorkUnitConstraintData[] {
    return this.readLinked<WorkUnitConstraintData>(
      workUnitId,
      'hasConstraint',
      'WorkUnitConstraint',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          kind: (get('kind') as WorkUnitConstraintType) ?? 'technical',
          value: (get('value') as string) ?? undefined,
          description: (get('description') as string) ?? undefined,
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Assumptions
  // -------------------------------------------------------------------------

  async addAssumption(
    workUnitId: string,
    data: { statement: string; status?: WorkUnitAssumptionStatus }
  ): Promise<string> {
    const id = createAssumptionId(workUnitId);
    const attrs: Record<string, Atom> = {
      workUnitId,
      statement: data.statement,
      status: data.status ?? 'active',
    };

    await this.kernel.createEntity(id, 'WorkUnitAssumption', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasAssumption', id, AGENT_CTX);
    return id;
  }

  getAssumptions(workUnitId: string): WorkUnitAssumptionData[] {
    return this.readLinked<WorkUnitAssumptionData>(
      workUnitId,
      'hasAssumption',
      'WorkUnitAssumption',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          statement: String(get('statement') ?? ''),
          status: (get('status') as WorkUnitAssumptionStatus) ?? 'active',
          contradictedAt: (get('contradictedAt') as string) ?? undefined,
          contradictedBy: (get('contradictedBy') as string) ?? undefined,
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Progress
  // -------------------------------------------------------------------------

  async addProgress(
    workUnitId: string,
    data: { step?: string; completed?: boolean; blocker?: string; pct?: number }
  ): Promise<string> {
    const id = createProgressId(workUnitId);
    const attrs: Record<string, Atom> = { workUnitId, updatedAt: new Date().toISOString() };
    if (data.step) attrs.step = data.step;
    if (data.completed !== undefined) attrs.completed = data.completed;
    if (data.blocker) attrs.blocker = data.blocker;
    if (data.pct !== undefined) attrs.pct = data.pct;

    await this.kernel.createEntity(id, 'WorkUnitProgress', attrs, undefined, AGENT_CTX);
    await this.kernel.addLink(workUnitId, 'hasProgress', id, AGENT_CTX);
    return id;
  }

  getProgress(workUnitId: string): WorkUnitProgressData[] {
    return this.readLinked<WorkUnitProgressData>(
      workUnitId,
      'hasProgress',
      'WorkUnitProgress',
      (entity) => {
        const get = this.getter(entity);
        return {
          id: entity.id,
          workUnitId: String(get('workUnitId') ?? ''),
          step: (get('step') as string) ?? undefined,
          completed: (get('completed') as boolean) ?? undefined,
          blocker: (get('blocker') as string) ?? undefined,
          pct: (get('pct') as number) ?? undefined,
          updatedAt: (get('updatedAt') as string) ?? undefined,
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // Session recovery
  // -------------------------------------------------------------------------

  findResumableWorkUnits(sessionId?: string): WorkUnitData[] {
    const all = this.listWorkUnits();
    return all.filter((wu) => {
      if (wu.status === 'completed' || wu.status === 'archived' || wu.status === 'cancelled') {
        return false;
      }
      if (sessionId && wu.sessionId !== sessionId) {
        return false;
      }
      return !!wu.resumeState;
    });
  }

  async resumeWorkUnit(id: string): Promise<WorkUnitData | null> {
    const workUnit = this.getWorkUnit(id);
    if (!workUnit) return null;

    this.activeWorkUnitId = id;
    return workUnit;
  }

  // -------------------------------------------------------------------------
  // Hierarchical WorkUnits
  // -------------------------------------------------------------------------

  async createChildWorkUnit(
    parentId: string,
    opts: Omit<CreateWorkUnitOptions, 'parentWorkUnitId'>
  ): Promise<string> {
    const childId = await this.createWorkUnit({ ...opts, parentWorkUnitId: parentId });
    await this.kernel.addLink(parentId, 'hasChildWorkUnit', childId, AGENT_CTX);
    return childId;
  }

  getChildWorkUnits(parentId: string): WorkUnitData[] {
    return this.readLinked<WorkUnitData>(
      parentId,
      'hasChildWorkUnit',
      'WorkUnit',
      (entity) => this.serializeWorkUnit(entity)
    ).filter((w): w is WorkUnitData => w !== null);
  }

  // -------------------------------------------------------------------------
  // Internal
  // -------------------------------------------------------------------------

  private getter(entity: { facts: Array<{ a: string; v: Atom }> }): (a: string) => Atom | undefined {
    return (a: string) => entity.facts.find((f: { a: string; v: Atom }) => f.a === a)?.v;
  }

  private readLinked<T>(
    sourceId: string,
    relation: string,
    targetType: string,
    mapper: (entity: EntityRecord) => T | null,
  ): T[] {
    const store = this.kernel.getStore();
    const links = store.getLinksByEntityAndAttribute(sourceId, relation);

    const results: T[] = [];
    for (const link of links) {
      const entity = this.kernel.getEntity(link.e2);
      if (!entity || entity.type !== targetType) continue;
      const mapped = mapper(entity);
      if (mapped !== null) results.push(mapped);
    }
    return results;
  }

  private serializeWorkUnit(entity: EntityRecord): WorkUnitData | null {
    if (entity.type !== 'WorkUnit') return null;

    const get = this.getter(entity);

    return {
      id: entity.id,
      title: String(get('title') ?? ''),
      description: (get('description') as string) ?? undefined,
      status: (get('status') as WorkUnitStatus) ?? 'planning',
      intent: String(get('intent') ?? ''),
      resumeState: get('resumeState') ? JSON.parse(String(get('resumeState'))) : undefined,
      createdAt: String(get('createdAt') ?? ''),
      updatedAt: String(get('updatedAt') ?? ''),
      completedAt: (get('completedAt') as string) ?? undefined,
      agentId: (get('agentId') as string) ?? undefined,
      sessionId: (get('sessionId') as string) ?? undefined,
      parentWorkUnitId: (get('parentWorkUnitId') as string) ?? undefined,
      tags: get('tags') ? String(get('tags')).split(',').filter(Boolean) : [],
      decisions: this.getDecisions(entity.id),
      evidence: this.getEvidence(entity.id),
      constraints: this.getConstraints(entity.id),
      assumptions: this.getAssumptions(entity.id),
      progress: this.getProgress(entity.id),
    };
  }
}
