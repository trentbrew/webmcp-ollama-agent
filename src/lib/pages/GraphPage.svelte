<script lang="ts">
  import { onMount } from 'svelte';
  import { getTrellisKernel, getWorkUnitManager, trellisState } from '../trellis/kernel.svelte';
  import type { EntityRecord, KernelOp } from 'trellis/browser-core';
import type { SchemaDefinition } from '../trellis/types';
  import type { WorkUnitData, WorkUnitCheckpointData } from '../trellis/workunit/workunit-manager';
  import { RotateCw, Plus, Layers, Brain, Network, Book, Activity, Check } from '../icons';

  import WorkUnitCard from '../components/graph/WorkUnitCard.svelte';
  import EntityExplorer from '../components/graph/EntityExplorer.svelte';
  import OntologyExplorer from '../components/graph/OntologyExplorer.svelte';
  import OpLogStream from '../components/graph/OpLogStream.svelte';

  type SubTab = 'workunits' | 'entities' | 'ontologies' | 'oplog';

  let activeTab = $state<SubTab>('workunits');
  let entities = $state<EntityRecord[]>([]);
  let ontologies = $state<SchemaDefinition[]>([]);
  let ops = $state<KernelOp[]>([]);
  let workUnits = $state<WorkUnitData[]>([]);
  let checkpointsByWorkUnit = $state<Record<string, WorkUnitCheckpointData[]>>({});

  let isLoading = $state(false);
  let isCreatingTest = $state(false);
  let testCreatedToast = $state(false);

  async function loadKernelData() {
    isLoading = true;
    try {
      const kernel = await getTrellisKernel();
      entities = kernel.listEntities();
      ontologies = kernel.listOntologies();
      ops = kernel.readAllOps().slice(-50).reverse();

      try {
        const wuManager = getWorkUnitManager();
        const wus = wuManager.listWorkUnits();
        workUnits = wus;

        const cps: Record<string, WorkUnitCheckpointData[]> = {};
        for (const wu of wus) {
          cps[wu.id] = wuManager.getCheckpoints(wu.id);
        }
        checkpointsByWorkUnit = cps;
      } catch (err) {
        console.warn('[GraphPage] WorkUnitManager not ready yet:', err);
      }
    } catch (err) {
      console.error('[GraphPage] Failed to load kernel data:', err);
    } finally {
      isLoading = false;
    }
  }

  async function createTestEntity() {
    isCreatingTest = true;
    try {
      const kernel = await getTrellisKernel();
      const id = crypto.randomUUID();
      await kernel.createEntity(id, 'webmcp.pageObservation', {
        title: `Observation at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        source: 'user.test',
        confidence: 0.95,
      });
      trellisState.opCount = kernel.getBackend().getOpCount();
      await loadKernelData();

      testCreatedToast = true;
      setTimeout(() => {
        testCreatedToast = false;
      }, 2000);
    } finally {
      isCreatingTest = false;
    }
  }

  // Live reactivity whenever opCount changes
  $effect(() => {
    void trellisState.opCount;
    void loadKernelData();
  });

  onMount(() => {
    void loadKernelData();
  });
</script>

<div class="graph-page flex flex-col h-full bg-base-300 text-base-content overflow-hidden select-none">
  <!-- Top status banner -->
  <div class="flex items-center justify-between gap-2 px-3 py-2 border-b border-base-content/10 bg-base-300/90 text-xs">
    <div class="flex items-center gap-2 min-w-0">
      <span
        class="size-2 rounded-full flex-shrink-0 {trellisState.status === 'ready'
          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
          : trellisState.status === 'booting'
            ? 'bg-amber-500 animate-pulse'
            : 'bg-rose-500'}"
      ></span>
      <span class="text-base-content/75 truncate text-[0.75rem]">
        {#if trellisState.status === 'ready'}
          <span class="font-medium">Trellis Graph</span>
          <span class="opacity-40">•</span>
          <span>{trellisState.opCount} op{trellisState.opCount === 1 ? '' : 's'}</span>
          <span class="opacity-40">•</span>
          <span>{entities.length} node{entities.length === 1 ? '' : 's'}</span>
          <span class="opacity-40">•</span>
          <span class="text-emerald-400 font-mono text-[0.7rem]">OPFS Ready</span>
        {:else if trellisState.status === 'booting'}
          <span>Booting local-first graph…</span>
        {:else}
          <span class="text-rose-400">{trellisState.error ?? 'Kernel error'}</span>
        {/if}
      </span>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-1.5 flex-shrink-0">
      {#if testCreatedToast}
        <span class="text-[0.68rem] text-emerald-400 flex items-center gap-1 animate-fade-in">
          <Check size={12} /> Fact added
        </span>
      {/if}
      <button
        type="button"
        class="btn btn-ghost btn-xs gap-1 text-[0.7rem] hover:bg-base-content/10"
        disabled={isCreatingTest}
        onclick={createTestEntity}
        title="Add sample fact for testing"
      >
        <Plus size={12} />
        <span class="hidden sm:inline">Add Fact</span>
      </button>
      <button
        type="button"
        class="btn btn-ghost btn-xs btn-square text-base-content/60 hover:text-base-content"
        disabled={isLoading}
        onclick={loadKernelData}
        title="Refresh Graph State"
        aria-label="Refresh Graph State"
      >
        <RotateCw size={12} class={isLoading ? 'animate-spin' : ''} />
      </button>
    </div>
  </div>

  <!-- Sub-tabs navigation strip -->
  <div class="flex items-center border-b border-base-content/10 px-3 bg-base-300/60 overflow-x-auto no-scrollbar">
    <button
      type="button"
      class="sub-tab {activeTab === 'workunits' ? 'is-active' : ''}"
      onclick={() => (activeTab = 'workunits')}
    >
      <Brain size={13} />
      <span>WorkUnits</span>
      <span class="sub-tab-count">{workUnits.length}</span>
    </button>
    <button
      type="button"
      class="sub-tab {activeTab === 'entities' ? 'is-active' : ''}"
      onclick={() => (activeTab = 'entities')}
    >
      <Layers size={13} />
      <span>Entities</span>
      <span class="sub-tab-count">{entities.length}</span>
    </button>
    <button
      type="button"
      class="sub-tab {activeTab === 'ontologies' ? 'is-active' : ''}"
      onclick={() => (activeTab = 'ontologies')}
    >
      <Book size={13} />
      <span>Ontologies</span>
      <span class="sub-tab-count">{ontologies.length}</span>
    </button>
    <button
      type="button"
      class="sub-tab {activeTab === 'oplog' ? 'is-active' : ''}"
      onclick={() => (activeTab = 'oplog')}
    >
      <Activity size={13} />
      <span>OpLog</span>
      <span class="sub-tab-count">{ops.length}</span>
    </button>
  </div>

  <!-- Sub-tab view body -->
  <div class="flex-1 min-h-0 overflow-y-auto p-3">
    {#if activeTab === 'workunits'}
      {#if workUnits.length === 0}
        <div class="h-48 flex flex-col items-center justify-center surface-dot-matrix rounded-lg border border-base-content/10 p-6 text-center text-xs">
          <Brain size={26} class="text-base-content/30 mb-2" />
          <p class="font-medium text-base-content/80">No WorkUnits active</p>
          <p class="text-[0.72rem] text-base-content/50 mt-1 max-w-xs leading-relaxed">
            WorkUnits track durable task intent, decisions, constraints, and checkpoints across chat sessions.
          </p>
        </div>
      {:else}
        <div class="space-y-3">
          {#each workUnits as wu (wu.id)}
            <WorkUnitCard workUnit={wu} checkpoints={checkpointsByWorkUnit[wu.id] ?? []} />
          {/each}
        </div>
      {/if}
    {:else if activeTab === 'entities'}
      <EntityExplorer {entities} />
    {:else if activeTab === 'ontologies'}
      <OntologyExplorer {ontologies} />
    {:else if activeTab === 'oplog'}
      <OpLogStream {ops} />
    {/if}
  </div>
</div>

<style>
  .sub-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.5rem 0.75rem;
    font-size: 0.72rem;
    font-weight: 500;
    color: oklch(var(--bc) / 0.6);
    border-bottom: 2px solid transparent;
    transition: all 120ms ease;
    white-space: nowrap;
    cursor: pointer;
  }

  .sub-tab:hover {
    color: oklch(var(--bc) / 0.9);
  }

  .sub-tab.is-active {
    color: oklch(var(--p));
    border-bottom-color: oklch(var(--p));
  }

  .sub-tab-count {
    font-size: 0.62rem;
    font-family: monospace;
    padding: 0.1rem 0.35rem;
    border-radius: 9999px;
    background: oklch(var(--bc) / 0.08);
    color: oklch(var(--bc) / 0.7);
  }

  .sub-tab.is-active .sub-tab-count {
    background: oklch(var(--p) / 0.15);
    color: oklch(var(--p));
  }
</style>
