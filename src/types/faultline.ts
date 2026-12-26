export type BuiltInLabId =
  | 'gradient-descent'
  | 'orbital-gravity'
  | 'recursion-stack'
  | 'dc-circuit';

export type LabId = BuiltInLabId | string;

export type LearningStage = 'predict' | 'autopsy' | 'breaklab' | 'repair';

export type NodeHealth = 'untested' | 'fault' | 'fragile' | 'repaired';

export type GhostViewMode = 'split' | 'reality';

export type EngineMode = 'gemini' | 'local';

export type CameraPreset = 'default' | 'overview' | 'top' | 'side';

export interface ShockwaveEvent {
  tone: 'crimson' | 'emerald' | 'cyan';
  origin?: [number, number, number];
  shake?: number;
}

export type ControlParamValue = number | boolean;

export type SimParams = Record<string, ControlParamValue>;

export interface KnowledgeNode {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  tier: number;
  /** Normalized horizontal position 0..100 inside graph canvas */
  x: number;
  /** Normalized vertical position 0..100 inside graph canvas */
  y: number;
  dependsOn: string[];
  isRootTrap?: boolean;
  masteryHint: string;
}

export interface PredictionOption {
  id: string;
  label: string;
  summary: string;
  isCorrect: boolean;
  misconceptionTag?: string;
  rootFaultNodeId?: string;
  ghostNarrative: string;
  realityNarrative: string;
  /** Preset simulation parameters used when illustrating this trap */
  demoParams?: SimParams;
}

export interface BreakLabControl {
  key: string;
  label: string;
  type: 'slider' | 'toggle';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue: ControlParamValue;
  dangerLabel?: string;
  accent: 'cyan' | 'crimson' | 'amber' | 'emerald';
  description: string;
  /** Triggers the linked experiment checkbox automatically when satisfied */
  experimentId?: string;
  experimentCheck?: (value: ControlParamValue) => boolean;
}

export interface ExperimentTask {
  id: string;
  label: string;
  instruction: string;
  controlKey: string;
  targetHint: string;
}

export type CustomVisualArchetype =
  | 'comparison-bars'
  | 'spacetime-waves'
  | 'network-nodes'
  | 'equilibrium-basin';

export interface CustomVisualizerConfig {
  mode: 'manifold' | 'orbit' | 'flow' | 'bars';
  visualArchetype?: CustomVisualArchetype;
  realityLabel?: string;
  ghostLabel?: string;
  primaryMetricLabel: string;
  primaryUnit?: string;
  primaryIsProbability?: boolean;
  secondaryMetricLabel: string;
  secondaryUnit?: string;
  secondaryIsProbability?: boolean;
  lawName: string;
  equation: string;
  breakLabel: string;
  stableLabel: string;
  axisLabels: [string, string, string];
  controlLabels: [string, string, string];
}

export interface CohortNodeFault {
  nodeId: string;
  nodeLabel: string;
  faultRatePct: number;
  avgConfidenceWhenWrong: number;
  repairedRatePct: number;
}

export interface LabDefinition {
  id: LabId;
  code: string;
  title: string;
  shortTitle: string;
  domain: string;
  accentHex: string;
  tagline: string;
  challengePrompt: string;
  challengeContext: string;
  physicsEquation: string;
  options: PredictionOption[];
  graphNodes: KnowledgeNode[];
  controls: BreakLabControl[];
  experimentTasks: ExperimentTask[];
  idealRepairKeywords: string[];
  repairPrompt: string;
  sampleMisconceptionExplanation: string;
  sampleRepairExplanation: string;
  cohortSummary: {
    students: number;
    preGapPct: number;
    postGapPct: number;
    lecturePriority: string;
    nodeFaults: CohortNodeFault[];
  };
  isCustom?: boolean;
  customVisualizer?: CustomVisualizerConfig;
  customSourcePrompt?: string;
}

export interface BluffHighlight {
  term: string;
  reason: string;
  severity: 'high' | 'medium';
}

export type VerdictType =
  | 'overconfident_wrong'
  | 'lucky_guess'
  | 'underconfident_right'
  | 'calibrated_mastery'
  | 'developing';

export interface DiagnosisResult {
  engineUsed: EngineMode;
  verdictType: VerdictType;
  verdictTitle: string;
  calibrationGap: number;
  accuracyEstimate: number;
  reasoningScore: number;
  clarityScore: number;
  bluffScore: number;
  rootFaultNodeId: string;
  rootFaultTitle: string;
  rootFaultDetail: string;
  socraticChallenge: string;
  recommendedControlKey: string;
  recommendedTargetText: string;
  bluffHighlights: BluffHighlight[];
  whatGhostShows: string;
  whatRealityShows: string;
  detectedConcepts: string[];
}

export interface RepairEvaluation {
  engineUsed: EngineMode;
  passed: boolean;
  repairScore: number;
  updatedConfidence: number;
  conceptualGain: number;
  feedback: string;
  healedSummary: string;
  remainingGap?: string;
}

export interface CalibrationEntry {
  id: string;
  labId: LabId;
  labTitle: string;
  timestamp: number;
  phase: 'pre' | 'post';
  confidence: number;
  accuracy: number;
  bluffScore: number;
  misconceptionTitle: string;
  repairDelta?: number;
  experimentsRun: number;
}

export interface LiveTelemetry {
  labId?: LabId;
  items: Array<{ label: string; value: string; tone?: 'cyan' | 'crimson' | 'amber' | 'emerald' | 'neutral' }>;
  statusText: string;
  statusTone: 'cyan' | 'crimson' | 'amber' | 'emerald';
  ghostNote?: string;
}

export interface DemoStepToast {
  step: number;
  total: number;
  badge: string;
  title: string;
  message: string;
  tone: 'cyan' | 'crimson' | 'amber' | 'emerald';
}
