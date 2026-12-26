import { create } from 'zustand';
import { BUILT_IN_LABS, getDefaultSimParams } from '../data/labs';
import {
  diagnosePrediction,
  evaluateRepair,
  generateCustomLab,
  isGeminiConfigured,
} from '../ai/diagnosticEngine';
import {
  playClick,
  playFault,
  playLaunch,
  playRepair,
  setSfxEnabled,
} from '../audio/soundFx';
import { buildInitialTelemetry, emitShockwave, emitTelemetry } from './telemetryBus';
import type {
  CalibrationEntry,
  CameraPreset,
  ControlParamValue,
  DemoStepToast,
  DiagnosisResult,
  EngineMode,
  GhostViewMode,
  LabDefinition,
  LabId,
  LearningStage,
  NodeHealth,
  RepairEvaluation,
  SimParams,
} from '../types/faultline';

function buildInitialNodeHealth(labs: LabDefinition[]): Record<string, Record<string, NodeHealth>> {
  const map: Record<string, Record<string, NodeHealth>> = {};
  for (const lab of labs) {
    map[lab.id] = {};
    for (const node of lab.graphNodes) {
      map[lab.id][node.id] = 'untested';
    }
  }
  return map;
}

function buildInitialSimParams(labs: LabDefinition[]): Record<string, SimParams> {
  const map: Record<string, SimParams> = {};
  for (const lab of labs) {
    map[lab.id] = getDefaultSimParams(lab);
  }
  return map;
}

function buildInitialExperiments(labs: LabDefinition[]): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const lab of labs) {
    map[lab.id] = [];
  }
  return map;
}

function buildInitialStages(labs: LabDefinition[]): Record<string, LearningStage> {
  const map: Record<string, LearningStage> = {};
  for (const lab of labs) {
    map[lab.id] = 'predict';
  }
  return map;
}

const demoTimers: number[] = [];
function clearDemoTimers() {
  while (demoTimers.length > 0) {
    const id = demoTimers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
}

export interface FaultlineState {
  labs: LabDefinition[];
  activeLabId: LabId;
  stage: LearningStage;
  labStages: Record<string, LearningStage>;
  engineMode: EngineMode;

  xp: number;
  streak: number;
  soundEnabled: boolean;
  theme: 'obsidian' | 'daylight';
  showHero: boolean;

  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  cameraPreset: CameraPreset;
  cameraPresetVersion: number;

  nodeHealthMap: Record<string, Record<string, NodeHealth>>;
  selectedNodeId: string | null;

  selectedOptionId: string | null;
  hoveredOptionId: string | null;
  confidence: number;
  explanation: string;

  diagnosisMap: Record<string, DiagnosisResult | null>;
  diagnosis: DiagnosisResult | null;
  isDiagnosing: boolean;

  repairText: string;
  repairConfidence: number;
  repairResultMap: Record<string, RepairEvaluation | null>;
  repairResult: RepairEvaluation | null;
  isEvaluatingRepair: boolean;

  simParams: Record<string, SimParams>;
  triggeredExperiments: Record<string, string[]>;

  ghostMode: GhostViewMode;
  slowMo: boolean;
  isSimRunning: boolean;
  simRunId: number;

  calibrationLog: CalibrationEntry[];

  isEvaluationOpen: boolean;
  isCustomLabOpen: boolean;
  isGeneratingCustomLab: boolean;

  isDemoRunning: boolean;
  demoToast: DemoStepToast | null;

  // Actions
  selectLab: (labId: LabId) => void;
  setStage: (stage: LearningStage) => void;
  toggleSound: () => void;
  toggleTheme: () => void;
  dismissHero: () => void;
  openHero: () => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  selectNode: (nodeId: string | null) => void;
  setSelectedOption: (optionId: string) => void;
  setHoveredOption: (optionId: string | null) => void;
  setConfidence: (value: number) => void;
  setExplanation: (text: string) => void;
  setRepairText: (text: string) => void;
  setRepairConfidence: (value: number) => void;

  lockPredictionAndRun: () => Promise<void>;
  submitRepair: () => Promise<void>;

  updateSimParam: (key: string, value: ControlParamValue) => void;
  resetSimParams: () => void;
  setGhostMode: (mode: GhostViewMode) => void;
  toggleSlowMo: () => void;
  replaySim: () => void;

  setEvaluationOpen: (open: boolean) => void;
  setCustomLabOpen: (open: boolean) => void;
  createCustomLab: (question: string) => Promise<void>;

  runJudgeAutoDemo: () => void;
  stopDemo: () => void;
}

export const useFaultlineStore = create<FaultlineState>((set, get) => ({
  labs: BUILT_IN_LABS,
  activeLabId: BUILT_IN_LABS[0].id,
  stage: 'predict',
  labStages: buildInitialStages(BUILT_IN_LABS),
  engineMode: isGeminiConfigured() ? 'gemini' : 'local',

  xp: 0,
  streak: 0,
  soundEnabled: true,
  theme: 'obsidian',
  showHero: true,

  leftPanelOpen: false,
  rightPanelOpen: true,
  cameraPreset: 'default',
  cameraPresetVersion: 1,

  nodeHealthMap: buildInitialNodeHealth(BUILT_IN_LABS),
  selectedNodeId: null,

  selectedOptionId: BUILT_IN_LABS[0].options[0].id,
  hoveredOptionId: null,
  confidence: 78,
  explanation: '',

  diagnosisMap: {},
  diagnosis: null,
  isDiagnosing: false,

  repairText: '',
  repairConfidence: 82,
  repairResultMap: {},
  repairResult: null,
  isEvaluatingRepair: false,

  simParams: buildInitialSimParams(BUILT_IN_LABS),
  triggeredExperiments: buildInitialExperiments(BUILT_IN_LABS),

  ghostMode: 'split',
  slowMo: false,
  isSimRunning: false,
  simRunId: 1,

  calibrationLog: [],

  isEvaluationOpen: false,
  isCustomLabOpen: false,
  isGeneratingCustomLab: false,

  isDemoRunning: false,
  demoToast: null,

  selectLab: (labId) => {
    clearDemoTimers();
    playClick();
    const state = get();
    const lab = state.labs.find((l) => l.id === labId);
    if (!lab) return;
    const params = state.simParams[lab.id] ?? getDefaultSimParams(lab);
    // Synchronously flush telemetry so zero stale metrics from prior lab ever appear
    emitTelemetry(buildInitialTelemetry(lab, params), true);
    const labStage = state.labStages[lab.id] ?? 'predict';
    const existingDiag = state.diagnosisMap[lab.id] ?? null;
    const existingRepair = state.repairResultMap[lab.id] ?? null;

    set({
      activeLabId: labId,
      stage: labStage,
      selectedNodeId: existingDiag?.rootFaultNodeId ?? null,
      selectedOptionId: lab.options[0]?.id ?? null,
      hoveredOptionId: null,
      confidence: 75,
      explanation: '',
      diagnosis: existingDiag,
      isDiagnosing: false,
      repairText: '',
      repairConfidence: 80,
      repairResult: existingRepair,
      isEvaluatingRepair: false,
      isSimRunning: false,
      ghostMode: 'split',
      slowMo: false,
      cameraPreset: 'default',
      cameraPresetVersion: state.cameraPresetVersion + 1,
      simRunId: state.simRunId + 1,
      isDemoRunning: false,
      demoToast: null,
      showHero: false,
      rightPanelOpen: true,
    });
  },

  setStage: (stage) => {
    playClick();
    set((s) => ({
      stage,
      labStages: { ...s.labStages, [s.activeLabId]: stage },
    }));
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    setSfxEnabled(next);
    if (next) playClick();
    set({ soundEnabled: next });
  },

  toggleTheme: () => {
    playClick();
    const next = get().theme === 'obsidian' ? 'daylight' : 'obsidian';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
    }
    set({ theme: next });
  },

  dismissHero: () => {
    playClick();
    set({ showHero: false });
  },

  openHero: () => {
    playClick();
    clearDemoTimers();
    set({ showHero: true, isDemoRunning: false, demoToast: null });
  },

  setLeftPanelOpen: (open) => {
    playClick();
    set({ leftPanelOpen: open });
  },

  setRightPanelOpen: (open) => {
    playClick();
    set({ rightPanelOpen: open });
  },

  setCameraPreset: (preset) => {
    playClick();
    set((s) => ({ cameraPreset: preset, cameraPresetVersion: s.cameraPresetVersion + 1 }));
  },

  selectNode: (nodeId) => {
    playClick();
    set({ selectedNodeId: nodeId });
  },
  setSelectedOption: (optionId) => {
    playClick();
    set({ selectedOptionId: optionId });
  },
  setHoveredOption: (optionId) => set({ hoveredOptionId: optionId }),
  setConfidence: (value) => set({ confidence: Math.max(0, Math.min(100, Math.round(value))) }),
  setExplanation: (text) => set({ explanation: text }),
  setRepairText: (text) => set({ repairText: text }),
  setRepairConfidence: (value) =>
    set({ repairConfidence: Math.max(0, Math.min(100, Math.round(value))) }),

  lockPredictionAndRun: async () => {
    playLaunch();
    const state = get();
    const lab = state.labs.find((l) => l.id === state.activeLabId);
    if (!lab) return;
    const option =
      lab.options.find((o) => o.id === state.selectedOptionId) ?? lab.options[0];
    if (!option) return;

    const demoPreset = option.demoParams ?? {};
    const currentParams = state.simParams[lab.id] ?? getDefaultSimParams(lab);
    const mergedParams = { ...currentParams, ...demoPreset };

    set({
      isDiagnosing: true,
      isSimRunning: true,
      ghostMode: 'split',
      simRunId: state.simRunId + 1,
      simParams: { ...state.simParams, [lab.id]: mergedParams },
    });

    const { result, mode } = await diagnosePrediction(
      lab,
      option,
      state.confidence,
      state.explanation
    );

    const prevHealth = { ...(get().nodeHealthMap[lab.id] ?? {}) };
    if (result.verdictType === 'overconfident_wrong' || result.verdictType === 'developing') {
      prevHealth[result.rootFaultNodeId] = 'fault';
      playFault();
      emitShockwave({ tone: 'crimson', shake: 0.25 });
    } else if (result.verdictType === 'lucky_guess') {
      prevHealth[result.rootFaultNodeId] = 'fragile';
      emitShockwave({ tone: 'crimson', shake: 0.12 });
    } else {
      prevHealth[result.rootFaultNodeId] = 'repaired';
      playRepair();
      emitShockwave({ tone: 'emerald', shake: 0.08 });
    }

    const entry: CalibrationEntry = {
      id: `${lab.id}-pre-${Date.now()}`,
      labId: lab.id,
      labTitle: lab.shortTitle,
      timestamp: Date.now(),
      phase: 'pre',
      confidence: state.confidence,
      accuracy: result.accuracyEstimate,
      bluffScore: result.bluffScore,
      misconceptionTitle: result.rootFaultTitle,
      experimentsRun: (get().triggeredExperiments[lab.id] ?? []).length,
    };

    const triggered = new Set(get().triggeredExperiments[lab.id] ?? []);
    for (const c of lab.controls) {
      if (c.experimentId && c.experimentCheck && c.experimentCheck(mergedParams[c.key])) {
        triggered.add(c.experimentId);
      }
    }

    set((s) => ({
      engineMode: mode,
      diagnosis: result,
      diagnosisMap: { ...s.diagnosisMap, [lab.id]: result },
      isDiagnosing: false,
      stage: 'autopsy',
      labStages: { ...s.labStages, [lab.id]: 'autopsy' },
      selectedNodeId: result.rootFaultNodeId,
      nodeHealthMap: { ...s.nodeHealthMap, [lab.id]: prevHealth },
      triggeredExperiments: { ...s.triggeredExperiments, [lab.id]: Array.from(triggered) },
      calibrationLog: [...s.calibrationLog, entry],
      xp: s.xp + 25,
    }));
  },

  submitRepair: async () => {
    const state = get();
    const lab = state.labs.find((l) => l.id === state.activeLabId);
    if (!lab) return;

    set({ isEvaluatingRepair: true });
    const { result, mode } = await evaluateRepair(
      lab,
      state.repairText,
      state.repairConfidence,
      state.diagnosis
    );

    const prevHealth = { ...(get().nodeHealthMap[lab.id] ?? {}) };
    if (result.passed) {
      const targetNode =
        state.diagnosis?.rootFaultNodeId ??
        lab.graphNodes.find((n) => n.isRootTrap)?.id ??
        lab.graphNodes[0].id;
      prevHealth[targetNode] = 'repaired';
      for (const n of lab.graphNodes) {
        if (prevHealth[n.id] === 'fault' || prevHealth[n.id] === 'fragile') {
          prevHealth[n.id] = 'repaired';
        }
      }
      playRepair();
      emitShockwave({ tone: 'emerald', shake: 0.16 });
    } else {
      playFault();
    }

    const entry: CalibrationEntry = {
      id: `${lab.id}-post-${Date.now()}`,
      labId: lab.id,
      labTitle: lab.shortTitle,
      timestamp: Date.now(),
      phase: 'post',
      confidence: state.repairConfidence,
      accuracy: result.repairScore,
      bluffScore: result.passed ? 8 : 34,
      misconceptionTitle: state.diagnosis?.rootFaultTitle ?? lab.shortTitle,
      repairDelta: result.conceptualGain,
      experimentsRun: (get().triggeredExperiments[lab.id] ?? []).length,
    };

    set((s) => ({
      engineMode: mode,
      repairResult: result,
      repairResultMap: { ...s.repairResultMap, [lab.id]: result },
      isEvaluatingRepair: false,
      nodeHealthMap: { ...s.nodeHealthMap, [lab.id]: prevHealth },
      calibrationLog: [...s.calibrationLog, entry],
      xp: result.passed ? s.xp + 120 : s.xp + 20,
      streak: result.passed ? s.streak + 1 : s.streak,
    }));
  },

  updateSimParam: (key, value) => {
    const state = get();
    const lab = state.labs.find((l) => l.id === state.activeLabId);
    if (!lab) return;

    const current = state.simParams[lab.id] ?? getDefaultSimParams(lab);
    const updated = { ...current, [key]: value };
    const triggered = new Set(state.triggeredExperiments[lab.id] ?? []);
    const prevCount = triggered.size;

    for (const c of lab.controls) {
      if (c.key === key && c.experimentId && c.experimentCheck?.(value)) {
        triggered.add(c.experimentId);
      }
    }

    const earnedNewExp = triggered.size > prevCount;
    if (earnedNewExp) {
      playLaunch();
      if (typeof value === 'boolean' && value === true) {
        emitShockwave({ tone: 'crimson', shake: 0.2 });
      }
    }

    set((s) => ({
      simParams: { ...s.simParams, [lab.id]: updated },
      triggeredExperiments: { ...s.triggeredExperiments, [lab.id]: Array.from(triggered) },
      isSimRunning: true,
      xp: earnedNewExp ? s.xp + 35 : s.xp,
    }));
  },

  resetSimParams: () => {
    playClick();
    const state = get();
    const lab = state.labs.find((l) => l.id === state.activeLabId);
    if (!lab) return;
    const defaults = getDefaultSimParams(lab);
    emitTelemetry(buildInitialTelemetry(lab, defaults), true);
    set({
      simParams: { ...state.simParams, [lab.id]: defaults },
      simRunId: state.simRunId + 1,
      isSimRunning: true,
    });
  },

  setGhostMode: (mode) => {
    playClick();
    set({ ghostMode: mode });
  },
  toggleSlowMo: () => {
    playClick();
    set((s) => ({ slowMo: !s.slowMo }));
  },
  replaySim: () => {
    playLaunch();
    set((s) => ({ isSimRunning: true, simRunId: s.simRunId + 1 }));
  },

  setEvaluationOpen: (open) => {
    playClick();
    set({ isEvaluationOpen: open });
  },
  setCustomLabOpen: (open) => {
    playClick();
    set({ isCustomLabOpen: open });
  },

  createCustomLab: async (question) => {
    const clean = question.trim();
    if (!clean) return;
    set({ isGeneratingCustomLab: true });

    const { lab, mode } = await generateCustomLab(clean);
    const defaults = getDefaultSimParams(lab);
    const healthEntry: Record<string, NodeHealth> = {};
    for (const n of lab.graphNodes) healthEntry[n.id] = 'untested';
    emitTelemetry(buildInitialTelemetry(lab, defaults), true);
    playRepair();

    set((s) => ({
      labs: [...s.labs, lab],
      activeLabId: lab.id,
      engineMode: mode,
      nodeHealthMap: { ...s.nodeHealthMap, [lab.id]: healthEntry },
      simParams: { ...s.simParams, [lab.id]: defaults },
      triggeredExperiments: { ...s.triggeredExperiments, [lab.id]: [] },
      labStages: { ...s.labStages, [lab.id]: 'predict' },
      stage: 'predict',
      selectedNodeId: null,
      selectedOptionId: lab.options[0]?.id ?? null,
      confidence: 76,
      explanation: '',
      diagnosis: null,
      repairText: '',
      repairResult: null,
      isSimRunning: false,
      simRunId: s.simRunId + 1,
      cameraPreset: 'default',
      cameraPresetVersion: s.cameraPresetVersion + 1,
      isCustomLabOpen: false,
      isGeneratingCustomLab: false,
      rightPanelOpen: true,
      xp: s.xp + 50,
    }));
  },

  stopDemo: () => {
    clearDemoTimers();
    set({ isDemoRunning: false, demoToast: null });
  },

  runJudgeAutoDemo: () => {
    clearDemoTimers();
    playLaunch();
    const state = get();
    const gdLab = state.labs.find((l) => l.id === 'gradient-descent') ?? state.labs[0];
    const demoParams = { learningRate: 1.15, momentum: 0.12, nonConvex: false };
    emitTelemetry(buildInitialTelemetry(gdLab, demoParams), true);

    // Step 1: Prepare Lab 01 with classic overconfident trap
    set({
      activeLabId: gdLab.id,
      isEvaluationOpen: false,
      isCustomLabOpen: false,
      showHero: false,
      isDemoRunning: true,
      leftPanelOpen: false,
      rightPanelOpen: true,
      stage: 'predict',
      labStages: { ...state.labStages, [gdLab.id]: 'predict' },
      selectedOptionId: gdLab.options[0].id,
      confidence: 92,
      explanation: gdLab.sampleMisconceptionExplanation,
      diagnosis: null,
      repairResult: null,
      isSimRunning: false,
      ghostMode: 'split',
      slowMo: false,
      cameraPreset: 'default',
      cameraPresetVersion: state.cameraPresetVersion + 1,
      simRunId: state.simRunId + 1,
      simParams: {
        ...state.simParams,
        [gdLab.id]: demoParams,
      },
      nodeHealthMap: {
        ...state.nodeHealthMap,
        [gdLab.id]: Object.fromEntries(gdLab.graphNodes.map((n) => [n.id, 'untested'])),
      },
      demoToast: {
        step: 1,
        total: 4,
        badge: 'AUTO-DEMO · STEP 1/4',
        title: 'Classic Misconception Locked (92% Confidence)',
        message: 'Student bets 92% that η = 1.15 reaches the bottom 10× faster — packed with buzzwords.',
        tone: 'amber',
      },
    });

    // Step 2: Launch Dual-Ghost divergence & crimson shockwave
    demoTimers.push(
      window.setTimeout(() => {
        void get().lockPredictionAndRun();
        set({
          demoToast: {
            step: 2,
            total: 4,
            badge: 'AUTO-DEMO · STEP 2/4',
            title: 'Your Universe (Red Ghost) vs. Reality (Cyan Orb)',
            message: 'Watch the crimson ghost glide smoothly down while the real cyan orb violently overshoots!',
            tone: 'crimson',
          },
        });
      }, 2200)
    );

    // Step 3: Reveal Knowledge Constellation with fractured Overshoot node
    demoTimers.push(
      window.setTimeout(() => {
        set((s) => ({
          leftPanelOpen: true,
          stage: 'autopsy',
          labStages: { ...s.labStages, [gdLab.id]: 'autopsy' },
          selectedNodeId: 'curvature-overshoot',
          demoToast: {
            step: 3,
            total: 4,
            badge: 'AUTO-DEMO · STEP 3/4',
            title: 'Root Fault Isolated & Bluff Flagged',
            message: '"Curvature & Overshoot" pulses crimson in the Knowledge Constellation. Inspect the Bluff Detector!',
            tone: 'crimson',
          },
        }));
      }, 6400)
    );

    // Step 4: Tune η down to 0.18 with emerald healing wave
    demoTimers.push(
      window.setTimeout(() => {
        get().updateSimParam('learningRate', 0.18);
        get().updateSimParam('momentum', 0.68);
        emitShockwave({ tone: 'emerald', shake: 0.1 });
        playRepair();
        set((s) => ({
          stage: 'breaklab',
          labStages: { ...s.labStages, [gdLab.id]: 'breaklab' },
          simRunId: s.simRunId + 1,
          demoToast: {
            step: 4,
            total: 4,
            badge: 'AUTO-DEMO · STEP 4/4',
            title: 'Stability Restored at η = 0.18 — Your Turn!',
            message: 'Cyan orb glides straight into the emerald valley floor. Orbit freely, break laws, or repair the node.',
            tone: 'emerald',
          },
        }));
      }, 9800)
    );

    demoTimers.push(
      window.setTimeout(() => {
        set({ isDemoRunning: false });
      }, 15000)
    );
  },
}));
