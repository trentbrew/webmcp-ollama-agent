<script lang="ts">
  import type { KernelOp } from 'trellis/browser-core';
  import { Clock, Copy, Check, ChevronDown, ChevronRight, Hash, Activity } from '../../icons';

  let {
    ops = [],
  }: {
    ops: KernelOp[];
  } = $props();

  let expandedOpHashes = $state<Record<string, boolean>>({});
  let copiedHash = $state<string | null>(null);

  function toggleExpand(hash: string) {
    expandedOpHashes[hash] = !expandedOpHashes[hash];
  }

  async function copyHash(hash: string, e: MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(hash);
      copiedHash = hash;
      setTimeout(() => {
        if (copiedHash === hash) copiedHash = null;
      }, 1500);
    } catch {
      // ignore
    }
  }

  function formatTime(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return iso;
    }
  }
</script>

<div class="h-full flex flex-col min-h-0 space-y-2">
  <div class="flex items-center justify-between text-xs px-1 text-base-content/60">
    <span>Immutable Causal OpLog</span>
    <span>{ops.length} op{ops.length === 1 ? '' : 's'}</span>
  </div>

  <div class="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
    {#if ops.length === 0}
      <div class="h-32 flex flex-col items-center justify-center p-4 text-center text-xs text-base-content/50">
        <Activity size={20} class="opacity-40 mb-1.5" />
        <p>No operations recorded yet.</p>
      </div>
    {:else}
      {#each ops as op (op.hash)}
        {@const isExpanded = expandedOpHashes[op.hash] ?? false}
        {@const isCopied = copiedHash === op.hash}
        {@const factsAdded = op.facts?.length ?? 0}
        {@const factsDeleted = op.deleteFacts?.length ?? 0}
        {@const linksAdded = op.links?.length ?? 0}
        {@const linksDeleted = op.deleteLinks?.length ?? 0}
        <div class="card bg-base-200/50 hover:bg-base-200/80 border border-base-content/10 transition-colors rounded-lg overflow-hidden text-xs">
          <div
            role="button"
            tabindex="0"
            class="w-full text-left p-2.5 flex items-center justify-between gap-2 cursor-pointer select-none"
            onclick={() => toggleExpand(op.hash)}
            onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleExpand(op.hash); } }}
          >
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-base-content/40 flex-shrink-0">
                {#if isExpanded}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="badge badge-sm badge-outline font-mono text-[0.65rem] border-primary/40 text-primary">
                    {op.kind}
                  </span>
                  <span class="font-mono text-[0.68rem] text-base-content/85">
                    {op.hash.slice(0, 8)}…
                  </span>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle text-base-content/40 hover:text-base-content"
                    title="Copy Op Hash"
                    onclick={(e) => copyHash(op.hash, e)}
                  >
                    {#if isCopied}<Check size={11} class="text-success" />{:else}<Copy size={11} />{/if}
                  </button>
                </div>
                <div class="flex items-center gap-2 text-[0.62rem] text-base-content/45 font-mono mt-0.5">
                  <span>{formatTime(op.timestamp)}</span>
                  <span>•</span>
                  <span>{op.agentId}</span>
                </div>
              </div>
            </div>

            <!-- Deltas -->
            <div class="flex items-center gap-1 flex-shrink-0 text-[0.65rem] font-mono">
              {#if factsAdded > 0}
                <span class="badge badge-xs badge-success bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                  +{factsAdded}f
                </span>
              {/if}
              {#if factsDeleted > 0}
                <span class="badge badge-xs badge-error bg-rose-500/10 text-rose-400 border-rose-500/20">
                  -{factsDeleted}f
                </span>
              {/if}
              {#if linksAdded > 0}
                <span class="badge badge-xs badge-info bg-sky-500/10 text-sky-400 border-sky-500/20">
                  +{linksAdded}l
                </span>
              {/if}
              {#if linksDeleted > 0}
                <span class="badge badge-xs badge-warning bg-amber-500/10 text-amber-400 border-amber-500/20">
                  -{linksDeleted}l
                </span>
              {/if}
            </div>
          </div>

          <!-- Expanded detail -->
          {#if isExpanded}
            <div class="px-3 pb-3 pt-1 border-t border-base-content/5 space-y-1.5 bg-base-300/30 text-[0.68rem]">
              <div class="flex items-center justify-between font-mono text-[0.62rem] text-base-content/60">
                <span class="truncate">Full hash: {op.hash}</span>
              </div>
              {#if op.previousHash}
                <div class="font-mono text-[0.62rem] text-base-content/50">
                  <span>Parent: {op.previousHash.slice(0, 16)}…</span>
                </div>
              {/if}

              <!-- Facts diff -->
              {#if op.facts && op.facts.length > 0}
                <div class="space-y-1 mt-1">
                  <span class="text-[0.62rem] uppercase font-semibold text-emerald-400 tracking-wider block">
                    Added Facts ({op.facts.length})
                  </span>
                  <div class="space-y-0.5 max-h-32 overflow-y-auto font-mono text-[0.62rem]">
                    {#each op.facts as fact}
                      <div class="bg-base-300/60 px-2 py-0.5 rounded flex items-baseline gap-1.5 truncate">
                        <span class="text-base-content/40">{fact.e.slice(0, 8)}…</span>
                        <span class="text-primary font-medium">{fact.a}:</span>
                        <span class="text-base-content/90 truncate">{String(fact.v)}</span>
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}

              {#if op.links && op.links.length > 0}
                <div class="space-y-1 mt-1">
                  <span class="text-[0.62rem] uppercase font-semibold text-sky-400 tracking-wider block">
                    Added Links ({op.links.length})
                  </span>
                  <div class="space-y-0.5 font-mono text-[0.62rem]">
                    {#each op.links as link}
                      <div class="bg-base-300/60 px-2 py-0.5 rounded flex items-center gap-1.5 truncate">
                        <span class="text-base-content/40">{link.e1.slice(0, 8)}…</span>
                        <span class="text-secondary font-medium">-[{link.a}]-&gt;</span>
                        <span class="text-base-content/90">{link.e2.slice(0, 8)}…</span>
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</div>
