<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import type { EntityRecord } from 'trellis/browser-core';
  import { RotateCw, ZoomIn, ZoomOut, Maximize2 } from '../../icons';

  interface GraphNode {
    id: string;
    label: string;
    type: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    facts: Array<{ a: string; v: unknown }>;
  }

  interface GraphEdge {
    sourceId: string;
    targetId: string;
    source: GraphNode;
    target: GraphNode;
    attribute: string;
  }

  let {
    entities = [],
    selectedEntityId = $bindable<string | null>(null),
  }: {
    entities: EntityRecord[];
    selectedEntityId?: string | null;
  } = $props();

  let svgEl: SVGSVGElement | undefined = $state();
  let width = $state(600);
  let height = $state(420);
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let isPanning = $state(false);
  let panStart = { x: 0, y: 0 };
  let draggedNode: GraphNode | null = null;

  let nodes = $state<GraphNode[]>([]);
  let edges = $state<GraphEdge[]>([]);
  let hoveredNode = $state<GraphNode | null>(null);

  // Persistent non-reactive position cache so buildGraph does not read $state(nodes)
  const positionMap = new Map<string, { x: number; y: number; vx: number; vy: number }>();

  let animFrameId: number | null = null;
  let alpha = 1.0;
  const ALPHA_MIN = 0.002;
  const ALPHA_DECAY = 0.025; // Settles in ~100 frames (~1.6s)

  function typeColor(type: string): { bg: string; border: string; text: string; glow: string } {
    const t = type.toLowerCase();
    if (t === 'user' || t.includes('person') || t.includes('member')) {
      return { bg: '#0284c7', border: '#38bdf8', text: '#e0f2fe', glow: 'rgba(56, 189, 248, 0.4)' };
    }
    if (t === 'project' || t.includes('workspace')) {
      return { bg: '#059669', border: '#34d399', text: '#d1fae5', glow: 'rgba(52, 211, 153, 0.4)' };
    }
    if (t === 'task' || t.includes('todo') || t.includes('action')) {
      return { bg: '#d97706', border: '#fbbf24', text: '#fef3c7', glow: 'rgba(251, 191, 36, 0.4)' };
    }
    if (t.includes('workunit')) {
      return { bg: '#7c3aed', border: '#a78bfa', text: '#ede9fe', glow: 'rgba(167, 139, 250, 0.4)' };
    }
    if (t.includes('pageobservation') || t.includes('observation') || t.includes('evidence')) {
      return { bg: '#db2777', border: '#f472b6', text: '#fce7f3', glow: 'rgba(244, 114, 182, 0.4)' };
    }
    return { bg: '#475569', border: '#94a3b8', text: '#f1f5f9', glow: 'rgba(148, 163, 184, 0.3)' };
  }

  function getEntityLabel(entity: EntityRecord): string {
    const titleFact = entity.facts.find((f) => f.a === 'title' || f.a === 'name');
    if (titleFact && titleFact.v) return String(titleFact.v);
    const shortId = entity.id.length > 12 ? entity.id.slice(0, 8) + '…' : entity.id;
    return `${entity.type}: ${shortId}`;
  }

  function buildGraph() {
    const currentIds = new Set(entities.map((e) => e.id));
    for (const id of positionMap.keys()) {
      if (!currentIds.has(id)) positionMap.delete(id);
    }

    const nodeMap = new Map<string, GraphNode>();

    const nextNodes: GraphNode[] = entities.map((e, index) => {
      let pos = positionMap.get(e.id);
      if (!pos) {
        const angle = (index / Math.max(1, entities.length)) * 2 * Math.PI;
        const radiusDist = Math.min(width, height) * 0.32;
        pos = {
          x: width / 2 + Math.cos(angle) * radiusDist,
          y: height / 2 + Math.sin(angle) * radiusDist,
          vx: 0,
          vy: 0,
        };
        positionMap.set(e.id, pos);
      }

      const node: GraphNode = {
        id: e.id,
        label: getEntityLabel(e),
        type: e.type,
        x: pos.x,
        y: pos.y,
        vx: pos.vx,
        vy: pos.vy,
        radius: 20,
        facts: e.facts,
      };
      nodeMap.set(e.id, node);
      return node;
    });

    const nextEdges: GraphEdge[] = [];
    for (const e of entities) {
      const source = nodeMap.get(e.id);
      if (!source) continue;
      for (const link of e.links) {
        const target = nodeMap.get(link.e2);
        if (target) {
          nextEdges.push({
            sourceId: e.id,
            targetId: link.e2,
            source,
            target,
            attribute: link.a,
          });
        }
      }
    }

    nodes = nextNodes;
    edges = nextEdges;
  }

  function startSimulation(heat = 1.0) {
    alpha = Math.max(alpha, heat);
    if (animFrameId === null) {
      animFrameId = requestAnimationFrame(stepSimulation);
    }
  }

  function stopSimulation() {
    if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function stepSimulation() {
    if (nodes.length === 0) {
      stopSimulation();
      return;
    }

    if (alpha < ALPHA_MIN && !draggedNode) {
      stopSimulation();
      return;
    }

    // Exponential cooling
    alpha += (0 - alpha) * ALPHA_DECAY;

    const damping = 0.84;
    const centerAttraction = 0.0035 * alpha;
    const repulsion = 4000 * alpha;
    const springLength = 110;
    const springK = 0.045 * alpha;

    const cx = width / 2;
    const cy = height / 2;

    for (let i = 0; i < nodes.length; i++) {
      const n1 = nodes[i];
      if (n1 === draggedNode) continue;

      n1.vx += (cx - n1.x) * centerAttraction;
      n1.vy += (cy - n1.y) * centerAttraction;

      for (let j = i + 1; j < nodes.length; j++) {
        const n2 = nodes[j];
        const dx = n1.x - n2.x;
        const dy = n1.y - n2.y;
        const distSq = dx * dx + dy * dy + 16;
        const dist = Math.sqrt(distSq);
        const force = repulsion / distSq;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        n1.vx += fx;
        n1.vy += fy;
        if (n2 !== draggedNode) {
          n2.vx -= fx;
          n2.vy -= fy;
        }
      }
    }

    for (const edge of edges) {
      const { source: n1, target: n2 } = edge;
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const delta = dist - springLength;
      const force = delta * springK;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;

      if (n1 !== draggedNode) {
        n1.vx += fx;
        n1.vy += fy;
      }
      if (n2 !== draggedNode) {
        n2.vx -= fx;
        n2.vy -= fy;
      }
    }

    const pad = 30;
    for (const n of nodes) {
      if (n === draggedNode) continue;
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx;
      n.y += n.vy;

      n.x = Math.max(pad, Math.min(width - pad, n.x));
      n.y = Math.max(pad, Math.min(height - pad, n.y));

      const p = positionMap.get(n.id);
      if (p) {
        p.x = n.x;
        p.y = n.y;
        p.vx = n.vx;
        p.vy = n.vy;
      }
    }

    animFrameId = requestAnimationFrame(stepSimulation);
  }

  function handleWheel(e: WheelEvent) {
    if (!svgEl) return;
    e.preventDefault();

    // Figma / Trellis style:
    // Trackpad pinch-to-zoom emits wheel with ctrlKey = true (or metaKey).
    // Trackpad two-finger swipe emits wheel with ctrlKey = false.
    if (e.ctrlKey || e.metaKey) {
      const rect = svgEl.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Smooth exponential scaling based on trackpad delta
      const zoomFactor = Math.exp(-e.deltaY * 0.008);
      const newZoom = Math.min(4.0, Math.max(0.15, zoom * zoomFactor));

      if (newZoom !== zoom) {
        panX = cursorX - (cursorX - panX) * (newZoom / zoom);
        panY = cursorY - (cursorY - panY) * (newZoom / zoom);
        zoom = newZoom;
      }
    } else {
      // Two-finger trackpad scroll = Pan
      panX -= e.deltaX;
      panY -= e.deltaY;
    }
  }

  $effect(() => {
    // Track entities change by ID signature
    const _sig = entities.map((e) => e.id).join(',');
    untrack(() => {
      buildGraph();
      startSimulation(1.0);
    });
  });

  onMount(() => {
    if (svgEl) {
      const rect = svgEl.getBoundingClientRect();
      if (rect.width > 0) width = Math.max(320, rect.width);
      if (rect.height > 0) height = Math.max(300, rect.height);
      svgEl.addEventListener('wheel', handleWheel, { passive: false });
    }
    buildGraph();
    startSimulation(1.0);
  });

  onDestroy(() => {
    stopSimulation();
    svgEl?.removeEventListener('wheel', handleWheel);
    window.removeEventListener('mousemove', handleWindowMouseMove);
    window.removeEventListener('mouseup', handleWindowMouseUp);
  });

  function handleMouseDownNode(e: MouseEvent, node: GraphNode) {
    e.stopPropagation();
    draggedNode = node;
    selectedEntityId = node.id;
    startSimulation(0.3);
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  }

  function handleWindowMouseMove(e: MouseEvent) {
    if (draggedNode && svgEl) {
      const rect = svgEl.getBoundingClientRect();
      const x = (e.clientX - rect.left - panX) / zoom;
      const y = (e.clientY - rect.top - panY) / zoom;
      draggedNode.x = x;
      draggedNode.y = y;
      draggedNode.vx = 0;
      draggedNode.vy = 0;
      const p = positionMap.get(draggedNode.id);
      if (p) {
        p.x = x;
        p.y = y;
        p.vx = 0;
        p.vy = 0;
      }
      startSimulation(0.3);
    } else if (isPanning) {
      panX += e.clientX - panStart.x;
      panY += e.clientY - panStart.y;
      panStart = { x: e.clientX, y: e.clientY };
    }
  }

  function handleWindowMouseUp() {
    draggedNode = null;
    isPanning = false;
    window.removeEventListener('mousemove', handleWindowMouseMove);
    window.removeEventListener('mouseup', handleWindowMouseUp);
  }

  function handleMouseDownBg(e: MouseEvent) {
    if (e.target === svgEl) {
      isPanning = true;
      panStart = { x: e.clientX, y: e.clientY };
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
    }
  }

  function zoomIn() {
    zoom = Math.min(2.5, zoom + 0.2);
  }

  function zoomOut() {
    zoom = Math.max(0.4, zoom - 0.2);
  }

  function resetView() {
    zoom = 1;
    panX = 0;
    panY = 0;
  }

  function recenterLayout() {
    positionMap.clear();
    buildGraph();
    startSimulation(1.0);
  }
</script>

<div
  class="relative w-full h-full flex flex-col min-h-[320px] bg-base-300/40 rounded-lg overflow-hidden border border-base-content/10"
>
  <!-- Controls toolbar -->
  <div
    class="absolute top-2 right-2 z-10 flex items-center gap-1 bg-base-300/80 backdrop-blur-sm px-1.5 py-1 rounded-md border border-base-content/10 shadow-sm"
  >
    <button
      type="button"
      class="btn btn-ghost btn-xs btn-square"
      title="Zoom In"
      aria-label="Zoom In"
      onclick={zoomIn}
    >
      <ZoomIn size={14} />
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-xs btn-square"
      title="Zoom Out"
      aria-label="Zoom Out"
      onclick={zoomOut}
    >
      <ZoomOut size={14} />
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-xs btn-square"
      title="Reset View"
      aria-label="Reset View"
      onclick={resetView}
    >
      <Maximize2 size={13} />
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-xs btn-square"
      title="Recenter Force Layout"
      aria-label="Recenter Force Layout"
      onclick={recenterLayout}
    >
      <RotateCw size={13} />
    </button>
  </div>

  <!-- Legend -->
  <div
    class="absolute bottom-2 left-2 z-10 flex items-center gap-2 flex-wrap bg-base-300/80 backdrop-blur-sm px-2 py-1 rounded-md border border-base-content/10 text-[0.65rem] text-base-content/70 pointer-events-none"
  >
    <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-sky-500"></span> User/Person</span>
    <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-emerald-500"></span> Project</span>
    <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-amber-500"></span> Task</span>
    <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-purple-500"></span> WorkUnit</span>
  </div>

  <!-- SVG Interactive Canvas -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <svg
    bind:this={svgEl}
    class="w-full h-full cursor-grab active:cursor-grabbing select-none"
    onmousedown={handleMouseDownBg}
  >
    <defs>
      <!-- Arrow marker for directed edges -->
      <marker
        id="arrow"
        viewBox="0 0 10 10"
        refX="22"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" class="text-base-content/40" />
      </marker>
      <marker
        id="arrow-active"
        viewBox="0 0 10 10"
        refX="22"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" class="text-primary" />
      </marker>
    </defs>

    <g transform="translate({panX}, {panY}) scale({zoom})">
      <!-- Edges -->
      {#each edges as edge (`${edge.sourceId}-${edge.attribute}-${edge.targetId}`)}
        {@const isConnectedToSelected =
          selectedEntityId === edge.sourceId || selectedEntityId === edge.targetId}
        <line
          x1={edge.source.x}
          y1={edge.source.y}
          x2={edge.target.x}
          y2={edge.target.y}
          stroke="currentColor"
          stroke-width={isConnectedToSelected ? 2 : 1.2}
          stroke-dasharray={isConnectedToSelected ? 'none' : '3 2'}
          class={isConnectedToSelected ? 'text-primary' : 'text-base-content/20'}
          marker-end={isConnectedToSelected ? 'url(#arrow-active)' : 'url(#arrow)'}
        />
        <!-- Edge label with text halo outline for clear readability -->
        <text
          x={(edge.source.x + edge.target.x) / 2}
          y={(edge.source.y + edge.target.y) / 2 - 4}
          font-size="9"
          text-anchor="middle"
          fill="currentColor"
          class={isConnectedToSelected ? 'text-primary font-medium' : 'text-base-content/65'}
          style="paint-order: stroke; stroke: #181b20; stroke-width: 3px; stroke-linejoin: round;"
        >
          {edge.attribute}
        </text>
      {/each}

      <!-- Nodes -->
      {#each nodes as node (node.id)}
        {@const colors = typeColor(node.type)}
        {@const isSelected = selectedEntityId === node.id}
        {@const isHovered = hoveredNode?.id === node.id}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <g
          transform="translate({node.x}, {node.y})"
          class="cursor-pointer transition-transform duration-75"
          onmousedown={(e) => handleMouseDownNode(e, node)}
          onmouseenter={() => (hoveredNode = node)}
          onmouseleave={() => (hoveredNode = null)}
        >
          <!-- Outer glow for selected node -->
          {#if isSelected}
            <circle r={node.radius + 6} fill={colors.glow} />
          {/if}

          <!-- Node circle -->
          <circle
            r={node.radius}
            fill={colors.bg}
            stroke={isSelected ? '#ffffff' : colors.border}
            stroke-width={isSelected ? 2.5 : 1.5}
            class="shadow-lg"
          />

          <!-- Node Type initial / Icon text -->
          <text
            y="4"
            font-size="11"
            font-weight="bold"
            text-anchor="middle"
            fill={colors.text}
          >
            {node.type.slice(0, 1).toUpperCase()}
          </text>

          <!-- Label below node -->
          <text
            y={node.radius + 14}
            font-size="10"
            font-weight={isSelected ? '600' : '400'}
            text-anchor="middle"
            fill="currentColor"
            class={isSelected ? 'text-primary' : 'text-base-content/85'}
          >
            {node.label.length > 18 ? node.label.slice(0, 16) + '…' : node.label}
          </text>
        </g>
      {/each}
    </g>
  </svg>
</div>
