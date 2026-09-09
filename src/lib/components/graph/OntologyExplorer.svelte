<script lang="ts">
  import type { SchemaDefinition } from '../../trellis/types';
  import { Search, X, Layers, ChevronDown, ChevronRight, Book } from '../../icons';

  let {
    ontologies = [],
  }: {
    ontologies: SchemaDefinition[];
  } = $props();

  let searchQuery = $state('');
  let expandedSchemas = $state<Record<string, boolean>>({});

  const filteredOntologies = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ontologies;
    return ontologies.filter((s) => {
      if (s['@id']?.toLowerCase().includes(q) || s.label?.toLowerCase().includes(q)) return true;
      return s.fields?.some(
        (f: { name: string; valueType: string }) =>
          f.name.toLowerCase().includes(q) || f.valueType.toLowerCase().includes(q),
      );
    });
  });

  // Group by tier
  const coreSchemas = $derived(filteredOntologies.filter((s) => s.tier === 'core'));
  const appSchemas = $derived(
    filteredOntologies.filter((s) => s.tier !== 'core' && s['@id']?.startsWith('webmcp:')),
  );
  const otherSchemas = $derived(
    filteredOntologies.filter((s) => s.tier !== 'core' && !s['@id']?.startsWith('webmcp:')),
  );

  function toggleExpand(id: string) {
    expandedSchemas[id] = !expandedSchemas[id];
  }

  function tierBadge(tier?: string): string {
    if (tier === 'core') return 'badge-ghost text-base-content/60';
    if (tier === 'system') return 'badge-secondary bg-secondary/10 text-secondary-content border-secondary/20';
    return 'badge-primary bg-primary/10 text-primary border-primary/20';
  }
</script>

<div class="h-full flex flex-col min-h-0 space-y-2.5">
  <!-- Search -->
  <div class="relative">
    <Search size={13} class="absolute left-2.5 top-1/2 -translate-y-1/2 text-base-content/40 pointer-events-none" />
    <input
      type="search"
      placeholder="Search ontologies, fields, or value types…"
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

  <!-- Schema List grouped by tier -->
  <div class="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-0.5">
    {#if filteredOntologies.length === 0}
      <div class="h-32 flex flex-col items-center justify-center p-4 text-center text-xs text-base-content/50">
        <p>No ontologies matching "{searchQuery}"</p>
      </div>
    {:else}
      <!-- App / WorkUnit Schemas -->
      {#if appSchemas.length > 0}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[0.65rem] uppercase tracking-wider font-semibold text-primary px-1">
            <span>WorkUnit Ontologies ({appSchemas.length})</span>
          </div>
          <div class="space-y-1.5">
            {#each appSchemas as schema (schema['@id'])}
              {@render schemaCard(schema)}
            {/each}
          </div>
        </div>
      {/if}

      <!-- Custom / User Schemas -->
      {#if otherSchemas.length > 0}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[0.65rem] uppercase tracking-wider font-semibold text-secondary px-1">
            <span>Domain Schemas ({otherSchemas.length})</span>
          </div>
          <div class="space-y-1.5">
            {#each otherSchemas as schema (schema['@id'])}
              {@render schemaCard(schema)}
            {/each}
          </div>
        </div>
      {/if}

      <!-- Core Ontologies -->
      {#if coreSchemas.length > 0}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[0.65rem] uppercase tracking-wider font-semibold text-base-content/40 px-1">
            <span>Core Trellis Ontologies ({coreSchemas.length})</span>
          </div>
          <div class="space-y-1.5">
            {#each coreSchemas as schema (schema['@id'])}
              {@render schemaCard(schema)}
            {/each}
          </div>
        </div>
      {/if}
    {/if}
  </div>
</div>

{#snippet schemaCard(schema: SchemaDefinition)}
  {@const id = schema['@id'] ?? ''}
  {@const isExpanded = expandedSchemas[id] ?? false}
  <div class="card bg-base-200/50 hover:bg-base-200/80 border border-base-content/10 transition-colors rounded-lg overflow-hidden text-xs">
    <button
      type="button"
      class="w-full text-left p-2.5 flex items-center justify-between gap-2"
      onclick={() => toggleExpand(id)}
    >
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-base-content/40 flex-shrink-0">
          {#if isExpanded}<ChevronDown size={13} />{:else}<ChevronRight size={13} />{/if}
        </span>
        <div class="min-w-0">
          <span class="font-semibold text-base-content text-[0.78rem] block truncate">
            {schema.label ?? id}
          </span>
          <span class="font-mono text-[0.62rem] text-base-content/45 block truncate">
            {id}
          </span>
        </div>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <span class="badge badge-xs {tierBadge(schema.tier)}">
          {schema.tier ?? 'user'}
        </span>
        {#if schema.fields}
          <span class="badge badge-xs badge-ghost text-[0.6rem]">
            {schema.fields.length} field{schema.fields.length === 1 ? '' : 's'}
          </span>
        {/if}
      </div>
    </button>

    {#if isExpanded && schema.fields}
      <div class="px-3 pb-3 pt-1 border-t border-base-content/5 space-y-1.5 bg-base-300/20">
        {#if schema.subClassOf}
          <div class="text-[0.65rem] text-base-content/60 font-mono">
            <span>subClassOf:</span> <span class="text-primary">{schema.subClassOf}</span>
          </div>
        {/if}
        <div class="overflow-x-auto">
          <table class="table table-xs w-full text-[0.68rem]">
            <thead>
              <tr class="text-base-content/40 border-b border-base-content/10">
                <th class="py-1 px-1.5">Field</th>
                <th class="py-1 px-1.5">Type</th>
                <th class="py-1 px-1.5">Req</th>
                <th class="py-1 px-1.5">Details</th>
              </tr>
            </thead>
            <tbody>
              {#each schema.fields as field}
                <tr class="border-b border-base-content/5">
                  <td class="font-mono font-medium py-1 px-1.5">{field.name}</td>
                  <td class="py-1 px-1.5 text-primary/80 font-mono">{field.valueType}</td>
                  <td class="py-1 px-1.5 text-[0.6rem]">
                    {#if field.required}
                      <span class="text-error font-semibold">yes</span>
                    {:else}
                      <span class="opacity-40">no</span>
                    {/if}
                  </td>
                  <td class="py-1 px-1.5 text-[0.62rem] text-base-content/60 truncate max-w-[8rem]">
                    {#if field.relation}
                      &rarr; {field.relation.targetSchema} ({field.relation.cardinality})
                    {:else if field.selectOptions}
                      [{field.selectOptions.slice(0, 3).join(', ')}{field.selectOptions.length > 3 ? '…' : ''}]
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}
  </div>
{/snippet}
