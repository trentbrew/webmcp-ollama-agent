import type { Component } from 'svelte';
import type { PageType } from '../../stores/navigation';
import type { PageVariant } from './types';
import McpLogo from '../icons/McpLogo.svelte';
import {
  HelpCircle,
  Home,
  Layers,
  Settings,
  Activity,
  FlaskConical,
} from '../../icons';

export interface PageShellMeta {
  variant: PageVariant;
  title: string;
  description?: string;
  icon?: Component;
}

export const PAGE_SHELL_CONFIG: Partial<Record<PageType, PageShellMeta>> = {
  home: {
    variant: 'prose',
    title: 'Home',
    description: 'WebMCP extension overview',
    icon: Home,
  },
  settings: {
    variant: 'settings',
    title: 'Settings',
    description: 'Customize your extension preferences',
    icon: Settings,
  },
  help: {
    variant: 'prose',
    title: 'Help & Support',
    description: 'Get answers to your questions',
    icon: HelpCircle,
  },
  graph: {
    variant: 'fullBleed',
    title: 'Graph',
    description: 'Trellis causal graph, WorkUnits, and memory',
    icon: Layers,
  },
  facts: {
    variant: 'fullBleed',
    title: 'Graph',
    description: 'Trellis causal graph, WorkUnits, and memory',
    icon: Layers,
  },
  mcp: {
    variant: 'fullBleed',
    title: 'MCP',
    description: 'WebMCP tools on the active tab',
    icon: McpLogo,
  },
  traces: {
    variant: 'fullBleed',
    title: 'Traces',
    description: 'Tool call waterfall and console',
    icon: Activity,
  },
  evals: {
    variant: 'fullBleed',
    title: 'Evals',
    description: 'Grade page tools against the model',
    icon: FlaskConical,
  },
  components: {
    variant: 'settings',
    title: 'Components',
    description: 'Shell UI primitive showcase',
    icon: Settings,
  },
};

export function getPageShellMeta(page: PageType): PageShellMeta | undefined {
  return PAGE_SHELL_CONFIG[page];
}
