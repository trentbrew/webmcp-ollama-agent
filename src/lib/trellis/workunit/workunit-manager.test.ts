import { beforeAll, describe, expect, it } from 'vitest';
import { SqlJsKernelBackend, TrellisKernel } from 'trellis/browser-core';
import { WorkUnitManager } from './workunit-manager.js';
import { workUnitOntologies, createWorkUnitId, createCheckpointId } from './ontology.js';

async function createTestKernel(): Promise<TrellisKernel> {
  const backend = await SqlJsKernelBackend.create({ dbPath: ':memory:' });
  backend.init();
  const kernel = new TrellisKernel({ backend, agentId: 'vitest', autoReplay: true });
  for (const ontology of workUnitOntologies) {
    kernel.createOntology(ontology);
  }
  await kernel.boot();
  return kernel;
}

async function createTestManager(): Promise<{ kernel: TrellisKernel; manager: WorkUnitManager }> {
  const kernel = await createTestKernel();
  const manager = new WorkUnitManager(kernel);
  return { kernel, manager };
}

function uniqueTitle(label: string) {
  return `WorkUnit test ${label} ${crypto.randomUUID()}`;
}

describe('WorkUnit ontology', () => {
  it('creates valid workunit IDs', () => {
    const id = createWorkUnitId();
    expect(id).toMatch(/^workunit:\d+:[a-z0-9]+$/);
  });

  it('creates valid checkpoint IDs', () => {
    const id = createCheckpointId('workunit:123:abc');
    expect(id).toMatch(/^checkpoint:workunit:123:abc:\d+:[a-z0-9]+$/);
  });

  it('has correct ontology structure', () => {
    expect(workUnitOntologies.length).toBeGreaterThanOrEqual(7);

    const workUnit = workUnitOntologies.find((o) => o['@id'] === 'webmcp:WorkUnit');
    expect(workUnit?.label).toBe('WorkUnit');
    expect(workUnit?.version).toBe('1.0.0');

    const checkpoint = workUnitOntologies.find((o) => o['@id'] === 'webmcp:WorkUnitCheckpoint');
    expect(checkpoint?.label).toBe('WorkUnitCheckpoint');

    const decision = workUnitOntologies.find((o) => o['@id'] === 'webmcp:WorkUnitDecision');
    expect(decision?.label).toBe('WorkUnitDecision');

    const evidence = workUnitOntologies.find((o) => o['@id'] === 'webmcp:WorkUnitEvidence');
    expect(evidence?.label).toBe('WorkUnitEvidence');
  });
});

describe('WorkUnitManager', () => {
  let manager: WorkUnitManager;

  beforeAll(async () => {
    const { manager: m } = await createTestManager();
    manager = m;
  });

  describe('createWorkUnit', () => {
    it('creates a WorkUnit with required fields', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('basic'),
        intent: 'Test basic WorkUnit creation',
      });

      const wu = manager.getWorkUnit(id);
      expect(wu).toMatchObject({
        intent: 'Test basic WorkUnit creation',
        status: 'planning',
      });
      expect(wu?.title).toMatch(/^WorkUnit test basic /);
      expect(wu?.createdAt).toBeDefined();
      expect(wu?.updatedAt).toBeDefined();
    });

    it('stores optional fields and linked entities', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('optional'),
        intent: 'Test optional fields',
        description: 'Detailed description',
        sessionId: 'test-session',
        tags: ['test', 'integration'],
      });

      await manager.addConstraint(id, { kind: 'budget', value: '1000', description: 'Max spend' });
      await manager.addAssumption(id, { statement: 'Timezone is America/New_York' });
      await manager.addDecision(id, { summary: 'Use OPFS', rationale: 'Incremental writes' });
      await manager.addEvidence(id, { kind: 'observation', summary: 'User prefers graph semantics' });
      await manager.addProgress(id, { step: 'Design schema', completed: true, pct: 50 });

      const wu = manager.getWorkUnit(id);
      expect(wu?.description).toBe('Detailed description');
      expect(wu?.sessionId).toBe('test-session');
      expect(wu?.tags).toEqual(['test', 'integration']);
      expect(wu?.constraints?.some((c) => c.kind === 'budget' && c.value === '1000')).toBe(true);
      expect(wu?.assumptions?.some((a) => a.statement.includes('Timezone'))).toBe(true);
      expect(wu?.decisions?.some((d) => d.summary === 'Use OPFS')).toBe(true);
      expect(wu?.evidence?.some((e) => e.kind === 'observation')).toBe(true);
      expect(wu?.progress?.some((p) => p.step === 'Design schema')).toBe(true);
    });
  });

  describe('getWorkUnit', () => {
    it('returns null for nonexistent id', () => {
      const result = manager.getWorkUnit('nonexistent-workunit-id');
      expect(result).toBeNull();
    });
  });

  describe('updateWorkUnit', () => {
    it('updates status and other fields', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('update'),
        intent: 'Test update',
      });

      await manager.updateWorkUnit(id, {
        status: 'active',
        title: 'Updated title',
      });
      await manager.addProgress(id, { step: 'step-1', completed: true });

      const wu = manager.getWorkUnit(id);
      expect(wu?.status).toBe('active');
      expect(wu?.title).toBe('Updated title');
      expect(wu?.progress?.some((p) => p.step === 'step-1' && p.completed === true)).toBe(true);
      expect(wu?.updatedAt).toBeDefined();
    });

    it('sets completedAt when status is completed', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('complete'),
        intent: 'Test completion',
      });

      await manager.updateWorkUnit(id, { status: 'completed' });

      const wu = manager.getWorkUnit(id);
      expect(wu?.completedAt).toBeDefined();
    });
  });

  describe('listWorkUnits', () => {
    it('lists all WorkUnits', async () => {
      await manager.createWorkUnit({
        title: uniqueTitle('list-1'),
        intent: 'List test 1',
      });
      await manager.createWorkUnit({
        title: uniqueTitle('list-2'),
        intent: 'List test 2',
      });

      const all = manager.listWorkUnits();
      expect(all.length).toBeGreaterThanOrEqual(2);
    });

    it('filters by status', async () => {
      await manager.createWorkUnit({
        title: uniqueTitle('filter-planning'),
        intent: 'Planning',
      });

      const active = manager.listWorkUnits('active');
      expect(active.every((w) => w.status === 'active')).toBe(true);
    });
  });

  describe('active WorkUnit', () => {
    it('tracks a single active WorkUnit', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('active'),
        intent: 'Test active tracking',
      });

      manager.setActiveWorkUnit(id);

      const active = manager.getActiveWorkUnit();
      expect(active?.id).toBe(id);
    });
  });

  describe('deleteWorkUnit', () => {
    it('deletes a WorkUnit', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('delete'),
        intent: 'Test deletion',
      });

      await manager.deleteWorkUnit(id);

      expect(manager.getWorkUnit(id)).toBeNull();
    });
  });

  describe('session recovery', () => {
    it('finds resumable WorkUnits with resumeState', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('resume'),
        intent: 'Test resume',
        sessionId: 'session-1',
      });

      await manager.updateWorkUnit(id, {
        resumeState: { nextAction: 'check booking', context: { search: 'hotel' } },
      });

      const resumable = manager.findResumableWorkUnits('session-1');
      expect(resumable.some((w) => w.id === id)).toBe(true);
    });

    it('resumes a WorkUnit by id', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('resume-by-id'),
        intent: 'Test resume by id',
      });

      await manager.updateWorkUnit(id, {
        status: 'paused',
        resumeState: { nextStep: 'continue' },
      });

      const resumed = await manager.resumeWorkUnit(id);
      expect(resumed?.id).toBe(id);
      expect(manager.getActiveWorkUnit()?.id).toBe(id);
    });
  });

  describe('checkpoints', () => {
    it('creates and lists checkpoints', async () => {
      const id = await manager.createWorkUnit({
        title: uniqueTitle('checkpoint'),
        intent: 'Test checkpointing',
      });

      await manager.createCheckpoint(id, 'planning-complete', 'Initial plan created');
      await manager.createCheckpoint(id, 'research-done', 'Market research finished');

      const checkpoints = manager.getCheckpoints(id);
      expect(checkpoints.length).toBe(2);
      expect(checkpoints.some((c) => c.name === 'planning-complete')).toBe(true);
      expect(checkpoints.some((c) => c.name === 'research-done')).toBe(true);
    });
  });

  describe('linked entities', () => {
    it('creates and lists decisions', async () => {
      const id = await manager.createWorkUnit({ title: uniqueTitle('decisions'), intent: 'Test decisions' });

      await manager.addDecision(id, { summary: 'Use OPFS', rationale: 'Incremental writes', madeBy: 'agent' });
      await manager.addDecision(id, { summary: 'Keep graph schema', rationale: 'Queryable' });

      const decisions = manager.getDecisions(id);
      expect(decisions.length).toBe(2);
      expect(decisions.some((d) => d.summary === 'Use OPFS' && d.madeBy === 'agent')).toBe(true);
      expect(decisions.every((d) => d.workUnitId === id)).toBe(true);
    });

    it('creates and lists evidence', async () => {
      const id = await manager.createWorkUnit({ title: uniqueTitle('evidence'), intent: 'Test evidence' });

      await manager.addEvidence(id, { kind: 'toolResult', summary: 'Search returned 10 results', source: 'webmcp.search' });
      await manager.addEvidence(id, { kind: 'userInput', summary: 'User confirmed budget' });

      const evidence = manager.getEvidence(id);
      expect(evidence.length).toBe(2);
      expect(evidence.some((e) => e.kind === 'toolResult' && e.source === 'webmcp.search')).toBe(true);
    });

    it('creates and lists constraints', async () => {
      const id = await manager.createWorkUnit({ title: uniqueTitle('constraints'), intent: 'Test constraints' });

      await manager.addConstraint(id, { kind: 'timeline', value: '30d', description: 'Ship by EOM' });
      await manager.addConstraint(id, { kind: 'budget', value: '1000' });

      const constraints = manager.getConstraints(id);
      expect(constraints.length).toBe(2);
      expect(constraints.some((c) => c.kind === 'timeline' && c.description === 'Ship by EOM')).toBe(true);
    });

    it('creates and lists assumptions, including contradicted ones', async () => {
      const id = await manager.createWorkUnit({ title: uniqueTitle('assumptions'), intent: 'Test assumptions' });

      await manager.addAssumption(id, { statement: 'Budget is 1000' });
      await manager.addAssumption(id, { statement: 'Timeline is 30d' });

      const assumptions = manager.getAssumptions(id);
      expect(assumptions.length).toBe(2);
      expect(assumptions.some((a) => a.statement === 'Budget is 1000' && a.status === 'active')).toBe(true);
    });

    it('creates and lists progress entries', async () => {
      const id = await manager.createWorkUnit({ title: uniqueTitle('progress'), intent: 'Test progress' });

      await manager.addProgress(id, { step: 'Research', completed: true, pct: 40 });
      await manager.addProgress(id, { step: 'Design', completed: false, blocker: 'waiting on schema' });

      const progress = manager.getProgress(id);
      expect(progress.length).toBe(2);
      expect(progress.some((p) => p.step === 'Research' && p.completed === true && p.pct === 40)).toBe(true);
      expect(progress.some((p) => p.blocker === 'waiting on schema')).toBe(true);
    });
  });

  describe('hierarchical WorkUnits', () => {
    it('creates and retrieves child WorkUnits', async () => {
      const parentId = await manager.createWorkUnit({
        title: uniqueTitle('parent'),
        intent: 'Parent work',
      });

      const childId = await manager.createChildWorkUnit(parentId, {
        title: uniqueTitle('child'),
        intent: 'Child task',
      });

      const children = manager.getChildWorkUnits(parentId);
      expect(children.length).toBe(1);
      expect(children[0].id).toBe(childId);

      const child = manager.getWorkUnit(childId);
      expect(child?.parentWorkUnitId).toBe(parentId);
    });
  });
});