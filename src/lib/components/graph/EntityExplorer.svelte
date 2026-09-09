<script lang="ts">
  import type { EntityRecord } from 'trellis/browser-core';
  import { Search, X, Layers, ExternalLink, Network, Layout } from '../../icons';
  import GraphNetworkView from './GraphNetworkView.svelte';

  let {
    entities = [],
    selectedEntityId = $bindable<string | null>(null),
  }: {
    entities: EntityRecord[];
    selectedEntityId?: string | null;
  } = $props();

  let viewMode = $state<'cards' | 'network'>('cards');
  let searchQuery = $state('');
  let activeTypeFilter = $state<string>('all');

  // Extract distinct entity types
  const availableTypes = $derived.by(() => {
    const set = new Set<string>();
    for (const e of entities) set.add(e.type);
    return Array.from(set).sort();
  });

  // Filter entities
  const filteredEntities = $derived.by(() => {
    let list = entities;
    if (activeTypeFilter !== 'all') {
      list = list.filter((e) => e.type === activeTypeFilter);
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter((e) => {
      if (e.id.toLowerCase().includes(q) || e.type.toLowerCase().includes(q)) return true;
      return e.facts.some(
        (f) => f.a.toLowerCase().includes(q) || String(f.v).toLowerCase().includes(q),
      );
    });
  });

  const selectedEntity = $derived(
    selectedEntityId ? entities.find((e) => e.id === selectedEntityId) ?? null : null,
  );

  // Inbound links to the selected entity
  const inboundLinks = $derived.by(() => {
    if (!selectedEntityId) return [];
    const inbounds: Array<{ sourceId: string; sourceType: string; attribute: string }> = [];
    for (const e of entities) {
      for (const l of e.links) {
        if (l.e2 === selectedEntityId) {
          inbounds.push({ sourceId: e.id, sourceType: e.type, attribute: l.a });
        }
      }
    }
    return inbounds;
  });

  function getTitleOrName(e: EntityRecord): string | null {
    const f = e.facts.find((fact) => fact.a === 'title' || fact.a === 'name');
    return f?.v ? String(f.v) : null;
  }
</script>

<div class="h-full flex flex-col min-h-0 space-y-2.5">
  <!-- Top bar: Search + View Toggle -->
  <div class="flex items-center justify-between gap-2 flex-wrap">
    <!-- Search -->
    <div class="relative flex-1 min-w-[140px]">
      <Search size={13} class="absolute left-2.5 top-1/2 -translate-y-1/2 text-base-content/40 pointer-events-none" />
      <input
        type="search"
        placeholder="Filter entities or facts…"
        class="input input-xs input-bordered w-full pl-7 pr-7 bg-base-200/60 rounded text-xs"
        bind:value={searchQuery}
      />
      {#if searchQuery.trim()}
        <button
          type="button"
          class="absolute right-2 top-1/2 -translate-y-1/2 text-base-content/40 hover:text-base-content"
          onclick={() => (searchQuery = '')}
          aria-label="Clear search"
        >
          <X size={11} />
        </button>
      {/if}
    </div>

    <!-- Mode toggle: Cards vs Force Graph -->
    <div class="join bg-base-200/70 p-0.5 rounded-lg border border-base-content/10">
      <button
        type="button"
        class="btn btn-xs join-item gap-1 {viewMode === 'cards' ? 'btn-active btn-primary' : 'btn-ghost'}"
        onclick={() => (viewMode = 'cards')}
        title="Card & List View"
      >
        <Layout size={12} />
        Cards
      </button>
      <button
        type="button"
        class="btn btn-xs join-item gap-1 {viewMode === 'network' ? 'btn-active btn-primary' : 'btn-ghost'}"
        onclick={() => (viewMode = 'network')}
        title="Force-Directed Network Graph"
      >
        <Network size={12} />
        Network
      </button>
    </div>
  </div>

  <!-- Type filter pills -->
  {#if availableTypes.length > 1}
    <div class="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
      <button
        type="button"
        class="badge badge-sm cursor-pointer transition-colors {activeTypeFilter === 'all'
          ? 'badge-primary'
          : 'badge-ghost hover:badge-neutral'}"
        onclick={() => (activeTypeFilter = 'all')}
      >
        All ({entities.length})
      </button>
      {#each availableTypes as type}
        {@const count = entities.filter((e) => e.type === type).length}
        <button
          type="button"
          class="badge badge-sm cursor-pointer font-mono text-[0.65rem] transition-colors {activeTypeFilter === type
            ? 'badge-primary'
            : 'badge-ghost hover:badge-neutral'}"
          onclick={() => (activeTypeFilter = type)}
        >
          {type} ({count})
        </button>
      {/each}
    </div>
  {/if}

  <!-- Main content area -->
  <div class="flex-1 min-h-0 overflow-y-auto">
    {#if entities.length === 0}
      <div class="h-48 flex flex-col items-center justify-center surface-dot-matrix rounded-lg border border-base-content/10 p-6 text-center text-xs">
        <Layers size={24} class="text-base-content/30 mb-2" />
        <p class="font-medium text-base-content/80">No entities in the graph</p>
        <p class="text-[0.72rem] text-base-content/50 mt-1 max-w-xs">
          Ask the chat agent to create entities (e.g. User, Task, Project) or click "Add test fact" above.
        </p>
      </div>
    {:else if filteredEntities.length === 0}
      <div class="h-32 flex flex-col items-center justify-center p-4 text-center text-xs text-base-content/50">
        <p>No entities matching "{searchQuery}"</p>
      </div>
    {:else if viewMode === 'network'}
      <!-- Force Directed Graph View -->
      <div class="h-full flex flex-col">
        <div class="flex-1 min-h-[360px]">
          <GraphNetworkView {entities} bind:selectedEntityId />
        </div>

        {#if selectedEntity}
          <div class="mt-2 p-2.5 bg-base-200/80 rounded-lg border border-base-content/10 text-xs">
            <div class="flex items-center justify-between mb-1">
              <span class="font-semibold text-primary">{selectedEntity.type}</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle"
                onclick={() => (selectedEntityId = null)}
              >
                <X size={12} />
              </button>
            </div>
            <div class="font-mono text-[0.68rem] text-base-content/70 truncate mb-1.5">
              {selectedEntity.id}
            </div>
            <!-- Facts list -->
            <div class="grid grid-cols-2 gap-1 text-[0.68rem]">
              {#each selectedEntity.facts.filter((f) => f.a !== 'type') as fact}
                <div class="bg-base-300/60 px-1.5 py-1 rounded truncate">
                  <span class="text-base-content/50 font-medium">{fact.a}:</span>
                  <span class="font-mono text-base-content/90">{String(fact.v)}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    {:else}
      <!-- Cards List View -->
      <div class="space-y-2">
        {#each filteredEntities as entity (entity.id)}
          {@const title = getTitleOrName(entity)}
          {@const isSelected = selectedEntityId === entity.id}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <div
            class="card bg-base-200/50 hover:bg-base-200/80 border transition-all rounded-lg p-3 text-xs {isSelected
              ? 'border-primary shadow-sm bg-base-200/90'
              : 'border-base-content/10'}"
            onclick={() => (selectedEntityId = isSelected ? null : entity.id)}
          >
            <!-- Card Head -->
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="badge badge-sm badge-outline font-mono text-[0.65rem] border-primary/40 text-primary">
                    {entity.type}
                  </span>
                  {#if title}
                    <span class="font-semibold text-base-content text-[0.8rem] truncate">{title}</span>
                  {/if}
                </div>
                <div class="font-mono text-[0.62rem] text-base-content/45 truncate mt-0.5">
                  {entity.id}
                </div>
              </div>
            </div>

            <!-- Primitive Attributes -->
            <div class="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[0.68rem]">
              {#each entity.facts.filter((f) => f.a !== 'type' && (title ? f.a !== 'title' && f.a !== 'name' : true)) as fact}
                <div class="flex items-baseline gap-1.5 bg-base-300/40 px-2 py-1 rounded border border-base-content/5 min-w-0">
                  <span class="font-medium text-base-content/50 flex-shrink-0">{fact.a}:</span>
                  <span class="text-base-content/90 truncate font-mono">{String(fact.v)}</span>
                </div>
              {/each}
            </div>

            <!-- Outbound Links -->
            {#if entity.links.length > 0}
              <div class="mt-2 pt-1.5 border-t border-base-content/5">
                <span class="text-[0.62rem] font-medium text-base-content/50 uppercase tracking-wider block mb-1">
                  Outbound Links ({entity.links.length})
                </span>
                <div class="flex flex-wrap gap-1">
                  {#each entity.links as link}
                    <span class="badge badge-sm badge-secondary bg-secondary/10 text-secondary-content border-secondary/20 font-mono text-[0.65rem] gap-1">
                      <span>{link.a} &rarr;</span>
                      <span class="opacity-75">{link.e2.slice(0, 8)}…</span>
                    </span>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
