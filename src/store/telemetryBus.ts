import type { LabDefinition, LiveTelemetry, ShockwaveEvent, SimParams } from '../types/faultline';

type TelemetryListener = (data: LiveTelemetry) => void;
type ShockwaveListener = (event: ShockwaveEvent) => void;

const listeners = new Set<TelemetryListener>();
const shockwaveListeners = new Set<ShockwaveListener>();
let lastEmit = 0;
let lastLabId = '';
let latestTelemetry: LiveTelemetry = {
  items: [],
  statusText: 'READY',
  statusTone: 'cyan',
};

export function buildInitialTelemetry(lab: LabDefinition, params: SimParams = {}): LiveTelemetry {
  if (lab.id === 'gradient-descent') {
    const lr = typeof params.learningRate === 'number' ? params.learningRate : 1.15;
    return {
      labId: lab.id,
      items: [
        { label: 'LOSS', value: '2.38', tone: 'cyan' },
        { label: 'η', value: lr.toFixed(2), tone: lr > 1.05 ? 'crimson' : 'emerald' },
        { label: 'STEP', value: '0', tone: 'neutral' },
      ],
      statusText: 'READY — LOCK HYPOTHESIS',
      statusTone: 'cyan',
      ghostNote: 'Ghost: straight-line express drop',
    };
  }
  if (lab.id === 'orbital-gravity') {
    const exp = typeof params.gravityExp === 'number' ? params.gravityExp : 2.0;
    const cut = params.cutGravity === true;
    return {
      labId: lab.id,
      items: [
        { label: 'LAW', value: cut ? 'OFF (0G)' : `1/r^${exp.toFixed(2)}`, tone: cut ? 'crimson' : 'cyan' },
        { label: 'r/r₀', value: '1.00', tone: 'neutral' },
        { label: 'v', value: '1.65', tone: 'cyan' },
      ],
      statusText: 'PREVIEW ORBIT — READY',
      statusTone: 'cyan',
      ghostNote: 'Ghost: keeps circling in 0G',
    };
  }
  if (lab.id === 'recursion-stack') {
    const depthN = typeof params.depthN === 'number' ? Math.round(params.depthN) : 8;
    return {
      labId: lab.id,
      items: [
        { label: 'FRAMES', value: '4 / 10', tone: 'cyan' },
        { label: 'STACK', value: '40%', tone: 'emerald' },
        { label: 'N', value: String(depthN), tone: 'neutral' },
      ],
      statusText: 'CHAMBER READY',
      statusTone: 'cyan',
      ghostNote: 'Ghost: stops magically at n=0',
    };
  }
  if (lab.id === 'dc-circuit') {
    const r1 = typeof params.r1 === 'number' ? params.r1 : 16;
    const voltage = typeof params.voltage === 'number' ? params.voltage : 12;
    const open = params.openSwitch === true;
    const current = open ? 0 : voltage / (r1 + 4);
    return {
      labId: lab.id,
      items: [
        { label: 'I (LOOP)', value: `${current.toFixed(2)} A`, tone: open ? 'crimson' : 'cyan' },
        { label: 'R1/R2', value: `${r1.toFixed(0)}Ω / 4Ω`, tone: r1 > 12 ? 'amber' : 'neutral' },
        { label: 'POWER', value: `${(voltage * current).toFixed(1)} W`, tone: 'emerald' },
      ],
      statusText: open ? 'OPEN LOOP — FROZEN' : `UNIFORM: ${current.toFixed(2)} A`,
      statusTone: open ? 'crimson' : 'emerald',
      ghostNote: 'Ghost: current "used up" after R1',
    };
  }
  const cfg = lab.customVisualizer;
  const pA = typeof params.paramA === 'number' ? params.paramA : 16;
  const pB = typeof params.paramB === 'number' ? params.paramB : 1.0;
  const fmt = (val: number, isProb?: boolean, unit?: string) => {
    if (isProb) {
      const pct = val >= 0 && val <= 1 ? val * 100 : Math.min(100, Math.max(0, val));
      return `${pct.toFixed(1)}%`;
    }
    const r = Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2);
    return unit ? `${r}${unit === '%' ? '%' : ` ${unit}`}` : r;
  };
  return {
    labId: lab.id,
    items: [
      { label: cfg?.primaryMetricLabel ?? 'PARAM A', value: fmt(pA, cfg?.primaryIsProbability, cfg?.primaryUnit), tone: 'cyan' },
      { label: cfg?.secondaryMetricLabel ?? 'PARAM B', value: fmt(pB, cfg?.secondaryIsProbability, cfg?.secondaryUnit), tone: 'neutral' },
    ],
    statusText: cfg?.stableLabel ?? 'NOMINAL',
    statusTone: 'emerald',
    ghostNote: cfg?.ghostLabel ?? 'Naive Model',
  };
}

export function emitTelemetry(data: LiveTelemetry, force = false): void {
  const now = performance.now();
  const labChanged = Boolean(data.labId && data.labId !== lastLabId);
  if (!force && !labChanged && now - lastEmit < 110) return;
  lastEmit = now;
  if (data.labId) lastLabId = data.labId;
  latestTelemetry = data;
  listeners.forEach((fn) => fn(data));
}

export function getLatestTelemetry(): LiveTelemetry {
  return latestTelemetry;
}

export function subscribeTelemetry(fn: TelemetryListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitShockwave(event: ShockwaveEvent): void {
  shockwaveListeners.forEach((fn) => fn(event));
}

export function subscribeShockwave(fn: ShockwaveListener): () => void {
  shockwaveListeners.add(fn);
  return () => {
    shockwaveListeners.delete(fn);
  };
}
