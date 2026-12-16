import type { AgentState } from '@agentdeck/shared';

export const C = {
  bg: '#07080b',
  ink: '#f4f5f7',
  softInk: '#bec1ca',
  dim: '#8c8f9a',
  darkInk: '#1b1300',
  blue: '#4d8eff',
  sky: '#45c8f5',
  indigo: '#9288ff',
  orange: '#ff8a00',
  red: '#ff5c5c',
  green: '#30d17c',
  gray: '#7a7d88',
  purple: '#a87bff',
};

export interface Look {
  label: string;
  color: string;
  aura: number;
  title: string;
}

export const LOOK: Record<AgentState, Look> = {
  'needs-you': { label: 'NEEDS YOU', color: C.orange, aura: 0, title: C.darkInk },
  working: { label: 'WORKING', color: C.blue, aura: 0.3, title: C.ink },
  starting: { label: 'STARTING', color: C.sky, aura: 0.2, title: C.ink },
  waiting: { label: 'WAITING', color: C.indigo, aura: 0.22, title: C.ink },
  failed: { label: 'FAILED', color: C.red, aura: 0.3, title: C.ink },
  done: { label: 'DONE', color: C.green, aura: 0.24, title: C.ink },
  stopped: { label: 'STOPPED', color: C.gray, aura: 0.1, title: C.softInk },
  idle: { label: 'IDLE', color: C.gray, aura: 0, title: C.softInk },
};
