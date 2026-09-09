<script lang="ts">
  import type { WorkUnitData, WorkUnitCheckpointData } from '../../trellis/workunit/workunit-manager';
  import { ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Clock, Brain, File } from '../../icons';

  let {
    workUnit,
    checkpoints = [],
    onSelectEntity,
  }: {
    workUnit: WorkUnitData;
    checkpoints?: WorkUnitCheckpointData[];
    onSelectEntity?: (id: string) => void;
  } = $props();

  let showDecisions = $state(true);
  let showConstraints = $state(false);
  let showAssumptions = $state(false);
  let showEvidence = $state(false);
  let showProgress = $state(false);
  let showCheckpoints = $state(false);

  const statusColors: Record<string, { badge: string; dot: string }> = {
    active: { badge: 'badge-success bg-emerald-500/10 text-emerald-400 border-emerald-500/20', dot: 'bg-emerald-500' },
    planning: { badge: 'badge-info bg-sky-500/10 text-sky-400 border-sky-500/20', dot: 'bg-sky-500' },
    paused: { badge: 'badge-warning bg-amber-500/10 text-amber-400 border-amber-500/20', dot: 'bg-amber-500' },
    completed: { badge: 'badge-success bg-green-500/10 text-green-400 border-green-500/20', dot: 'bg-green-500' },
    cancelled: { badge: 'badge-error bg-rose-500/10 text-rose-400 border-rose-500/20', dot: 'bg-rose-500' },
    archived: { badge: 'badge-ghost bg-slate-500/10 text-slate-400 border-slate-500/20', dot: 'bg-slate-500' },
  };

  const statusStyle = $derived(statusColors[workUnit.status] ?? statusColors.active);

  // Compute average progress if available
  const overallPct = $derived.by(() => {
    if (!workUnit.progress || workUnit.progress.length === 0) {
      return workUnit.status === 'completed' ? 100 : workUnit.status === 'active' ? 50 : 15;
    }
    const withPct = workUnit.progress.filter((p) => p.pct !== undefined);
    if (withPct.length > 0) {
      const avg = withPct.reduce((acc, p) => acc + (p.pct ?? 0), 0) / withPct.length;
      return Math.round(avg);
    }
    const completedCount = workUnit.progress.filter((p) => p.completed).length;
    return Math.round((completedCount / workUnit.progress.length) * 100);
  });
</script>

<div
  class="card bg-base-200/60 hover:bg-base-200/90 transition-colors border border-base-content/10 shadow-sm rounded-lg overflow-hidden text-xs"
>
  <div class="card-body p-3.5 space-y-2.5">
    <!-- Header: Title, Status, Time -->
    <div class="flex items-start justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-2 min-w-0">
        <Brain size={15} class="text-primary flex-shrink-0" />
        <h3 class="font-semibold text-sm text-base-content leading-snug truncate">
          {workUnit.title}
        </h3>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <span class="badge badge-sm font-mono {statusStyle.badge} gap-1">
          <span class="size-1.5 rounded-full {statusStyle.dot}"></span>
          {workUnit.status}
        </span>
        {#if workUnit.completedAt}
          <CheckCircle2 size={13} class="text-success" title="Completed" />
        {/if}
      </div>
    </div>

    <!-- Intent -->
    <div class="bg-base-300/60 rounded px-2.5 py-1.5 border border-base-content/5 text-base-content/85">
      <span class="font-medium text-base-content/50 uppercase tracking-wider text-[0.65rem] block mb-0.5">Intent</span>
      <p class="leading-relaxed text-[0.72rem]">{workUnit.intent}</p>
    </div>

    <!-- Progress Bar -->
    <div class="space-y-1">
      <div class="flex justify-between text-[0.65rem] text-base-content/60 font-mono">
        <span>Progress</span>
        <span>{overallPct}%</span>
      </div>
      <progress
        class="progress progress-primary w-full h-1.5 bg-base-300"
        value={overallPct}
        max="100"
      ></progress>
    </div>

    <!-- Collapsible Sections -->
    <div class="divide-y divide-base-content/5 pt-1">
      <!-- Decisions -->
      {#if workUnit.decisions && workUnit.decisions.length > 0}
        <div class="py-1.5">
          <button
            type="button"
            class="flex items-center justify-between w-full text-left font-medium text-[0.7rem] text-base-content/75 hover:text-base-content"
            onclick={() => (showDecisions = !showDecisions)}
          >
            <span class="flex items-center gap-1">
              {#if showDecisions}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              Decisions ({workUnit.decisions.length})
            </span>
          </button>
          {#if showDecisions}
            <ul class="mt-1.5 space-y-1 pl-4">
              {#each workUnit.decisions as decision (decision.id)}
                <li class="text-[0.68rem] bg-base-300/40 p-1.5 rounded border border-base-content/5">
                  <span class="font-medium text-base-content/90 block">{decision.summary}</span>
                  {#if decision.rationale}
                    <span class="text-base-content/60 text-[0.62rem] block mt-0.5">Rationale: {decision.rationale}</span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- Constraints -->
      {#if workUnit.constraints && workUnit.constraints.length > 0}
        <div class="py-1.5">
          <button
            type="button"
            class="flex items-center justify-between w-full text-left font-medium text-[0.7rem] text-base-content/75 hover:text-base-content"
            onclick={() => (showConstraints = !showConstraints)}
          >
            <span class="flex items-center gap-1">
              {#if showConstraints}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              Constraints ({workUnit.constraints.length})
            </span>
          </button>
          {#if showConstraints}
            <div class="mt-1.5 flex flex-wrap gap-1 pl-4">
              {#each workUnit.constraints as constraint (constraint.id)}
                <span class="badge badge-sm badge-ghost text-[0.65rem] border-base-content/10 py-1">
                  <span class="font-semibold text-primary">{constraint.kind}:</span>
                  {constraint.value ?? constraint.description ?? ''}
                </span>
              {/each}
            </div>
          {/if}
        </div>
      {/if}

      <!-- Assumptions -->
      {#if workUnit.assumptions && workUnit.assumptions.length > 0}
        <div class="py-1.5">
          <button
            type="button"
            class="flex items-center justify-between w-full text-left font-medium text-[0.7rem] text-base-content/75 hover:text-base-content"
            onclick={() => (showAssumptions = !showAssumptions)}
          >
            <span class="flex items-center gap-1">
              {#if showAssumptions}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              Assumptions ({workUnit.assumptions.length})
            </span>
          </button>
          {#if showAssumptions}
            <ul class="mt-1.5 space-y-1 pl-4">
              {#each workUnit.assumptions as assumption (assumption.id)}
                <li class="text-[0.68rem] flex items-center justify-between gap-1 text-base-content/80">
                  <span>• {assumption.statement}</span>
                  <span class="badge badge-xs {assumption.status === 'active' ? 'badge-primary' : 'badge-ghost'}">
                    {assumption.status}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- Evidence -->
      {#if workUnit.evidence && workUnit.evidence.length > 0}
        <div class="py-1.5">
          <button
            type="button"
            class="flex items-center justify-between w-full text-left font-medium text-[0.7rem] text-base-content/75 hover:text-base-content"
            onclick={() => (showEvidence = !showEvidence)}
          >
            <span class="flex items-center gap-1">
              {#if showEvidence}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              Evidence ({workUnit.evidence.length})
            </span>
          </button>
          {#if showEvidence}
            <ul class="mt-1.5 space-y-1 pl-4">
              {#each workUnit.evidence as ev (ev.id)}
                <li class="text-[0.68rem] bg-base-300/40 p-1.5 rounded border border-base-content/5">
                  <span class="badge badge-xs badge-secondary mr-1">{ev.kind}</span>
                  <span class="text-base-content/85">{ev.summary}</span>
                  {#if ev.source}
                    <span class="text-[0.6rem] text-base-content/50 block mt-0.5 font-mono truncate">{ev.source}</span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- Checkpoints -->
      {#if checkpoints.length > 0}
        <div class="py-1.5">
          <button
            type="button"
            class="flex items-center justify-between w-full text-left font-medium text-[0.7rem] text-base-content/75 hover:text-base-content"
            onclick={() => (showCheckpoints = !showCheckpoints)}
          >
            <span class="flex items-center gap-1">
              {#if showCheckpoints}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              Checkpoints ({checkpoints.length})
            </span>
          </button>
          {#if showCheckpoints}
            <ul class="mt-1.5 space-y-1 pl-4">
              {#each checkpoints as cp (cp.id)}
                <li class="text-[0.68rem] flex items-center justify-between bg-base-300/40 px-2 py-1 rounded">
                  <span class="font-medium text-base-content/90">{cp.name}</span>
                  <span class="font-mono text-[0.62rem] text-base-content/50 truncate max-w-[5rem]">
                    {cp.opHash.slice(0, 8)}…
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Footer metadata -->
    <div class="flex items-center justify-between pt-1 text-[0.62rem] text-base-content/40 font-mono">
      <span>ID: {workUnit.id.slice(0, 14)}…</span>
      <span>{new Date(workUnit.createdAt).toLocaleDateString()}</span>
    </div>
  </div>
</div>
