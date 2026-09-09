<script lang="ts">
  import type { EntityRecord } from 'trellis/browser-core';
  import { Layers, Network } from '../../icons';
  import { entityFacts, entityTitle } from '../../trellis/entityMentions';

  let { entity }: { entity: EntityRecord } = $props();

  const title = $derived(entityTitle(entity));
  const facts = $derived(entityFacts(entity));
</script>

<div class="entity-card">
  <div class="entity-card__head">
    <Layers size={13} class="entity-card__icon" />
    <span class="entity-card__type">{entity.type}</span>
    {#if title}
      <span class="entity-card__title">{title}</span>
    {/if}
  </div>

  <div class="entity-card__id">{entity.id}</div>

  {#if facts.length > 0}
    <div class="entity-card__facts">
      {#each facts.slice(0, 8) as fact (fact.attribute)}
        <span class="entity-card__fact">
          <span class="entity-card__fact-key">{fact.attribute}</span>
          <span class="entity-card__fact-val">{fact.value}</span>
        </span>
      {/each}
    </div>
  {/if}

  {#if entity.links.length > 0}
    <div class="entity-card__links">
      <Network size={11} class="entity-card__links-icon" />
      <span>{entity.links.length} link{entity.links.length === 1 ? '' : 's'}</span>
    </div>
  {/if}
</div>

<style>
  .entity-card {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    margin: 0.375rem 0;
    padding: 0.5rem 0.625rem;
    border: 1px solid oklch(var(--bc) / 0.14);
    border-radius: 0.5rem;
    background: oklch(var(--b1));
    font-size: 0.75rem;
  }

  .entity-card__head {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
  }

  :global(.entity-card__icon) {
    flex-shrink: 0;
    color: oklch(var(--p));
  }

  .entity-card__type {
    flex-shrink: 0;
    padding: 0.05rem 0.375rem;
    border: 1px solid color-mix(in oklab, var(--p) 40%, transparent);
    border-radius: 999px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.65rem;
    color: oklch(var(--p));
  }

  .entity-card__title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .entity-card__id {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.65rem;
    color: oklch(var(--bc) / 0.5);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .entity-card__facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 0.25rem;
  }

  .entity-card__fact {
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
    min-width: 0;
    padding: 0.125rem 0.375rem;
    border: 1px solid oklch(var(--bc) / 0.06);
    border-radius: 0.25rem;
    background: oklch(var(--bc) / 0.06);
  }

  .entity-card__fact-key {
    flex-shrink: 0;
    font-weight: 500;
    color: oklch(var(--bc) / 0.5);
  }

  .entity-card__fact-val {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: oklch(var(--bc) / 0.9);
  }

  .entity-card__links {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.65rem;
    color: oklch(var(--bc) / 0.5);
  }

  :global(.entity-card__links-icon) {
    opacity: 0.7;
  }
</style>
