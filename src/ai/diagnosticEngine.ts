import { formatMathFormula } from '../utils/formatMath';
import type {
  BluffHighlight,
  DiagnosisResult,
  EngineMode,
  LabDefinition,
  PredictionOption,
  RepairEvaluation,
  VerdictType,
} from '../types/faultline';

const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
] as const;

export function getActiveGeminiLabel(): string {
  return 'GEMINI 3 FLASH';
}

function getGeminiApiKey(): string | null {
  const raw = import.meta.env.VITE_GEMINI_API_KEY;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed || trimmed === 'your_gemini_api_key_here') return null;
  return trimmed;
}

export function normalizePct(raw: number | undefined, fallback: number): number {
  if (typeof raw !== 'number' || Number.isNaN(raw)) return fallback;
  const scaled = raw > 0 && raw <= 1 ? raw * 100 : raw;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function sanitizeControlLeaks(text: string, lab: LabDefinition): string {
  if (!text) return text;
  let out = text;
  // Strip raw internal variable prefixes like "breakRule:", "paramA:", etc.
  out = out.replace(/\b(breakRule|paramA|paramB)\s*:\s*/gi, '');
  for (const ctrl of lab.controls) {
    const keyRegex = new RegExp(`\\b${ctrl.key}\\b`, 'g');
    out = out.replace(keyRegex, `"${ctrl.label}"`);
  }
  const hasCoupling = lab.controls.some((c) => c.label.toLowerCase().includes('coupling'));
  if (!hasCoupling) {
    out = out.replace(/['"]?Coupling Stiffness['"]?/gi, lab.controls[1]?.label ?? 'the secondary control');
  }
  return out;
}

function cleanShortTitle(raw: string, fallback: string): string {
  const clean = (raw || fallback).trim().replace(/\s+/g, ' ');
  if (clean.length <= 14) return clean;
  const words = clean.split(' ');
  let acc = '';
  for (const w of words) {
    const next = acc ? `${acc} ${w}` : w;
    if (next.length > 14) break;
    acc = next;
  }
  return acc || clean.slice(0, 14);
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

async function callGeminiJSON<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  timeoutMs = 12000
): Promise<T> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('NO_GEMINI_KEY');
  }

  let lastErr: unknown = new Error('GEMINI_FAILED');

  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json',
            responseSchema,
          },
        }),
      });

      if (!res.ok) {
        lastErr = new Error(`GEMINI_HTTP_${res.status}_${model}`);
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastErr = new Error(`GEMINI_EMPTY_${model}`);
        continue;
      }

      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastErr;
}

const VAGUE_BUZZWORDS: Array<{ pattern: RegExp; term: string; reason: string; severity: 'high' | 'medium' }> = [
  { pattern: /\bobviously\b/i, term: 'obviously', reason: 'Confidence filler masquerading as causal proof.', severity: 'high' },
  { pattern: /\bbasically\b/i, term: 'basically', reason: 'Hides the missing mechanism behind hand-waving.', severity: 'medium' },
  { pattern: /\bsimply\b/i, term: 'simply', reason: 'Masks edge cases where linear intuition breaks.', severity: 'medium' },
  { pattern: /\bnaturally\b/i, term: 'naturally', reason: 'Assumes an automatic law without naming the force or rule.', severity: 'high' },
  { pattern: /\bautomatically\b/i, term: 'automatically', reason: 'Computers & physics never auto-correct without an explicit rule.', severity: 'high' },
  { pattern: /\bjust\b/i, term: 'just', reason: 'Signals an oversimplified mental shortcut.', severity: 'medium' },
  { pattern: /\bfaster momentum\b/i, term: 'faster momentum', reason: 'Buzzword blend — doesn’t link step size to wall overshoot.', severity: 'high' },
  { pattern: /\bzero gravity\b/i, term: 'zero gravity', reason: 'Myth: orbital gravity is still ~89% of surface strength.', severity: 'high' },
  { pattern: /\buses up\b|\bused up\b/i, term: 'used up', reason: 'Conflates consumed energy (voltage) with conserved electrons (current).', severity: 'high' },
  { pattern: /\bmagic(?:ally)?\b/i, term: 'magic', reason: 'No physical mechanism supplied.', severity: 'high' },
  { pattern: /\balways\b/i, term: 'always', reason: 'Over-generalization that ignores stability bounds.', severity: 'medium' },
  { pattern: /\bquicker\b|\bfaster\b/i, term: 'faster/quicker', reason: 'States a speed claim without explaining curvature or stability.', severity: 'medium' },
  { pattern: /\bmore power\b/i, term: 'more power', reason: 'Vague energy word instead of specific voltage/force/rate.', severity: 'medium' },
  { pattern: /\babsorbs?\b/i, term: 'absorbs', reason: 'Resistors dissipate energy as heat; they do not store or destroy charge.', severity: 'medium' },
  { pattern: /\bcommon sense\b/i, term: 'common sense', reason: 'Intuition often fails in non-linear or high-speed regimes.', severity: 'high' },
];

function analyzeExplanationLocally(explanation: string, lab: LabDefinition) {
  const clean = explanation.trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const bluffHighlights: BluffHighlight[] = [];
  for (const rule of VAGUE_BUZZWORDS) {
    if (rule.pattern.test(clean)) {
      bluffHighlights.push({
        term: rule.term,
        reason: rule.reason,
        severity: rule.severity,
      });
    }
  }

  const lower = clean.toLowerCase();
  const detectedConcepts = lab.idealRepairKeywords.filter((kw) => lower.includes(kw.toLowerCase()));

  const lengthBonus = Math.min(28, wordCount * 1.4);
  const conceptBonus = Math.min(62, detectedConcepts.length * 16);
  const bluffPenalty = Math.min(48, bluffHighlights.reduce((acc, h) => acc + (h.severity === 'high' ? 14 : 8), 0));

  const reasoningScore = Math.max(8, Math.min(98, Math.round(14 + lengthBonus + conceptBonus - bluffPenalty * 0.55)));
  const bluffScore = Math.max(
    4,
    Math.min(
      96,
      Math.round(
        (wordCount < 6 ? 48 : 12) +
          bluffHighlights.reduce((acc, h) => acc + (h.severity === 'high' ? 22 : 12), 0) -
          Math.min(28, detectedConcepts.length * 7)
      )
    )
  );
  const clarityScore = Math.max(6, Math.min(98, Math.round(100 - bluffScore * 0.72 - (wordCount < 5 ? 18 : 0))));

  return { bluffHighlights, detectedConcepts, reasoningScore, bluffScore, clarityScore };
}

function pickRecommendedControl(lab: LabDefinition, option: PredictionOption) {
  const demoKeys = option.demoParams ? Object.keys(option.demoParams) : [];
  const matchedTask = lab.experimentTasks.find((t) => demoKeys.includes(t.controlKey));
  const preferredTask = matchedTask ?? lab.experimentTasks[0];
  const fallbackControl = lab.controls[0];
  if (preferredTask) {
    return {
      key: preferredTask.controlKey,
      target: preferredTask.targetHint,
      instruction: preferredTask.instruction,
    };
  }
  return {
    key: fallbackControl?.key ?? 'learningRate',
    target: fallbackControl?.dangerLabel ?? 'EXTREME',
    instruction: `Adjust ${fallbackControl?.label ?? 'the BreakLab slider'} to observe the failure boundary.`,
  };
}

function localDiagnose(
  lab: LabDefinition,
  option: PredictionOption,
  confidence: number,
  explanation: string
): DiagnosisResult {
  const { bluffHighlights, detectedConcepts, reasoningScore, bluffScore, clarityScore } =
    analyzeExplanationLocally(explanation, lab);

  const rootNode =
    lab.graphNodes.find((n) => n.id === option.rootFaultNodeId) ??
    lab.graphNodes.find((n) => n.isRootTrap) ??
    lab.graphNodes[Math.floor(lab.graphNodes.length / 2)] ??
    lab.graphNodes[0];

  let verdictType: VerdictType;
  let verdictTitle: string;
  let accuracyEstimate: number;

  if (!option.isCorrect) {
    accuracyEstimate = Math.min(26, Math.round(reasoningScore * 0.35));
    if (confidence >= 65) {
      verdictType = 'overconfident_wrong';
      verdictTitle = `DANGER: OVERCONFIDENT & WRONG (${accuracyEstimate - confidence}% Gap)`;
    } else {
      verdictType = 'developing';
      verdictTitle = `MISCONCEPTION DETECTED (${accuracyEstimate - confidence}% Gap)`;
    }
  } else {
    if (reasoningScore < 52 || bluffScore >= 46) {
      accuracyEstimate = Math.max(46, Math.min(68, Math.round(40 + reasoningScore * 0.45)));
      verdictType = 'lucky_guess';
      verdictTitle = 'LUCKY GUESS: RIGHT PICK, FRAGILE LOGIC';
    } else if (confidence < 45) {
      accuracyEstimate = Math.max(82, Math.min(96, Math.round(70 + reasoningScore * 0.25)));
      verdictType = 'underconfident_right';
      verdictTitle = 'UNDERCONFIDENT MASTERY: TRUST YOUR MODEL';
    } else {
      accuracyEstimate = Math.max(84, Math.min(98, Math.round(72 + reasoningScore * 0.28)));
      verdictType = 'calibrated_mastery';
      verdictTitle = 'CALIBRATED MASTERY: SOLID CAUSAL MODEL';
    }
  }

  const calibrationGap = accuracyEstimate - confidence;
  const rec = pickRecommendedControl(lab, option);

  const rootFaultDetail = option.isCorrect
    ? verdictType === 'lucky_guess'
      ? `You picked the right outcome, yet your explanation leaned on vague language (${bluffHighlights.length} bluff marker${bluffHighlights.length === 1 ? '' : 's'}). Stress-test "${rootNode.label}" before locking mastery.`
      : `Your mental model aligns with the governing law. Push "${lab.controls.find((c) => c.key === rec.key)?.label ?? rec.key}" in BreakLab to verify boundary collapse anyway.`
    : `${option.misconceptionTag ?? 'Broken causal link'}: ${option.summary} Notice how your belief breaks "${rootNode.label}" — ${rootNode.masteryHint}`;

  const socraticChallenge = option.isCorrect
    ? `Now try to BREAK the system deliberately: ${rec.instruction} What exact mechanism changes the moment you cross ${rec.target}?`
    : `Before reading any formula, test your own prediction: ${rec.instruction} Compare why the crimson ghost stays calm while the cyan reality object diverges.`;

  return {
    engineUsed: 'local',
    verdictType,
    verdictTitle,
    calibrationGap,
    accuracyEstimate,
    reasoningScore,
    clarityScore,
    bluffScore,
    rootFaultNodeId: rootNode.id,
    rootFaultTitle: option.isCorrect
      ? verdictType === 'lucky_guess'
        ? `Fragile Node: ${rootNode.label}`
        : `Verified Core: ${rootNode.label}`
      : option.misconceptionTag ?? rootNode.label,
    rootFaultDetail,
    socraticChallenge,
    recommendedControlKey: rec.key,
    recommendedTargetText: rec.target,
    bluffHighlights:
      bluffHighlights.length > 0
        ? bluffHighlights
        : explanation.trim().length < 22
          ? [
              {
                term: 'brief explanation',
                reason: 'Too short to verify causal reasoning — name the exact variable and consequence.',
                severity: 'medium',
              },
            ]
          : [],
    whatGhostShows: option.ghostNarrative,
    whatRealityShows: option.realityNarrative,
    detectedConcepts,
  };
}

export async function diagnosePrediction(
  lab: LabDefinition,
  option: PredictionOption,
  confidence: number,
  explanation: string
): Promise<{ result: DiagnosisResult; mode: EngineMode }> {
  const baseline = localDiagnose(lab, option, confidence, explanation);

  if (!isGeminiConfigured()) {
    return { result: baseline, mode: 'local' };
  }

  const prompt = `You are FAULTLINE 3D, a Socratic diagnostic tutor. NEVER give away the direct textbook answer in a boring lecture; ask a piercing counterfactual experiment question pointing to the BreakLab controls.
IMPORTANT: Refer ONLY to the exact human-readable control labels below — NEVER output internal code keys such as breakRule:, paramA:, paramB:, learningRate, cutGravity, baseCaseRemoved, or generic placeholders like "Coupling Stiffness".

Lab: ${lab.title} (${lab.domain})
Challenge: ${lab.challengePrompt}
Equation: ${lab.physicsEquation}
Available prerequisite nodes: ${lab.graphNodes.map((n) => `${n.id}: ${n.label}`).join('; ')}
Human-readable BreakLab controls: ${lab.controls.map((c) => `"${c.label}"${c.unit ? ` (${c.unit})` : ''}`).join('; ')}

Student selected option: "${option.label}" (isCorrect: ${option.isCorrect})
Student stated confidence: ${confidence}%
Student explanation: "${explanation || '(blank)'}"

Score reasoningScore, clarityScore, and bluffScore as INTEGER percentages from 0 to 100 (NOT 0.0 to 1.0 floats!). If you flag any bluffPhrases/bluffHighlights, set bluffScore realistically (>= 22 per flagged phrase). Analyze their misconception and emit a crisp Socratic counter-challenge.`;

  const schema = {
    type: 'object',
    properties: {
      verdictTitle: { type: 'string' },
      accuracyEstimate: { type: 'number' },
      reasoningScore: { type: 'number' },
      clarityScore: { type: 'number' },
      bluffScore: { type: 'number' },
      rootFaultNodeId: { type: 'string' },
      rootFaultTitle: { type: 'string' },
      rootFaultDetail: { type: 'string' },
      socraticChallenge: { type: 'string' },
      recommendedControlKey: { type: 'string' },
      recommendedTargetText: { type: 'string' },
      bluffHighlights: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            term: { type: 'string' },
            reason: { type: 'string' },
            severity: { type: 'string' },
          },
          required: ['term', 'reason', 'severity'],
        },
      },
    },
    required: [
      'verdictTitle',
      'accuracyEstimate',
      'reasoningScore',
      'clarityScore',
      'bluffScore',
      'rootFaultNodeId',
      'rootFaultTitle',
      'rootFaultDetail',
      'socraticChallenge',
    ],
  };

  try {
    const ai = await callGeminiJSON<Partial<DiagnosisResult>>(prompt, schema);
    const validNode = lab.graphNodes.some((n) => n.id === ai.rootFaultNodeId)
      ? (ai.rootFaultNodeId as string)
      : baseline.rootFaultNodeId;
    const validControl = lab.controls.some((c) => c.key === ai.recommendedControlKey)
      ? (ai.recommendedControlKey as string)
      : baseline.recommendedControlKey;

    const acc = normalizePct(ai.accuracyEstimate, baseline.accuracyEstimate);
    const highlights: BluffHighlight[] = Array.isArray(ai.bluffHighlights)
      ? ai.bluffHighlights.slice(0, 5).map((h) => ({
          term: String(h.term || 'vague claim'),
          reason: sanitizeControlLeaks(String(h.reason || 'Needs causal mechanism.'), lab),
          severity: h.severity === 'high' ? 'high' : 'medium',
        }))
      : baseline.bluffHighlights;

    let normalizedBluff = normalizePct(ai.bluffScore, baseline.bluffScore);
    if (highlights.length > 0 && normalizedBluff < 20) {
      normalizedBluff = Math.min(96, Math.max(normalizedBluff, highlights.length * 22));
    }
    const normalizedClarity = normalizePct(ai.clarityScore, baseline.clarityScore);
    const normalizedReasoning = normalizePct(ai.reasoningScore, baseline.reasoningScore);

    return {
      mode: 'gemini',
      result: {
        ...baseline,
        engineUsed: 'gemini',
        verdictTitle: sanitizeControlLeaks(ai.verdictTitle || baseline.verdictTitle, lab),
        accuracyEstimate: acc,
        calibrationGap: acc - confidence,
        reasoningScore: normalizedReasoning,
        clarityScore: normalizedClarity,
        bluffScore: normalizedBluff,
        rootFaultNodeId: validNode,
        rootFaultTitle: sanitizeControlLeaks(ai.rootFaultTitle || baseline.rootFaultTitle, lab),
        rootFaultDetail: sanitizeControlLeaks(ai.rootFaultDetail || baseline.rootFaultDetail, lab),
        socraticChallenge: sanitizeControlLeaks(ai.socraticChallenge || baseline.socraticChallenge, lab),
        recommendedControlKey: validControl,
        recommendedTargetText: sanitizeControlLeaks(ai.recommendedTargetText || baseline.recommendedTargetText, lab),
        bluffHighlights: highlights,
      },
    };
  } catch {
    return { result: baseline, mode: 'local' };
  }
}

function localEvaluateRepair(
  lab: LabDefinition,
  repairText: string,
  updatedConfidence: number,
  priorDiagnosis: DiagnosisResult | null
): RepairEvaluation {
  const { detectedConcepts, bluffScore, reasoningScore } = analyzeExplanationLocally(repairText, lab);
  const wordCount = repairText.trim().split(/\s+/).filter(Boolean).length;
  const hitRatio = detectedConcepts.length / Math.max(2, Math.min(5, lab.idealRepairKeywords.length * 0.3));
  const rawScore = Math.round(
    Math.min(98, Math.max(18, 22 + hitRatio * 55 + Math.min(20, wordCount * 0.9) - bluffScore * 0.28))
  );
  const passed = rawScore >= 60 && detectedConcepts.length >= 2 && wordCount >= 8;
  const priorAccuracy = priorDiagnosis?.accuracyEstimate ?? 25;
  const conceptualGain = Math.max(passed ? 24 : 5, rawScore - priorAccuracy);

  if (passed) {
    return {
      engineUsed: 'local',
      passed: true,
      repairScore: Math.max(76, rawScore),
      updatedConfidence,
      conceptualGain: Math.max(32, conceptualGain),
      feedback: `Strong causal repair! You correctly linked ${detectedConcepts
        .slice(0, 4)
        .map((k) => `"${k}"`)
        .join(', ')} to explain the boundary condition observed in BreakLab.`,
      healedSummary: `Root fault node healed to Verified Mastery. Reasoning clarity jumped from ${
        priorDiagnosis?.clarityScore ?? 28
      }% to ${Math.min(97, Math.max(82, reasoningScore + 18))}%.`,
    };
  }

  return {
    engineUsed: 'local',
    passed: false,
    repairScore: Math.min(58, rawScore),
    updatedConfidence,
    conceptualGain: Math.max(4, Math.min(18, conceptualGain)),
    feedback: `Getting closer — name the exact physical/CS mechanism rather than just the visual outcome. Hint terms to reason about: ${lab.idealRepairKeywords
      .slice(0, 4)
      .join(', ')}.`,
    healedSummary: 'Fault remains fragile until the causal link is stated explicitly.',
    remainingGap: `Mention how changing the governing variable drives the failure mode (${lab.physicsEquation}).`,
  };
}

export async function evaluateRepair(
  lab: LabDefinition,
  repairText: string,
  updatedConfidence: number,
  priorDiagnosis: DiagnosisResult | null
): Promise<{ result: RepairEvaluation; mode: EngineMode }> {
  const baseline = localEvaluateRepair(lab, repairText, updatedConfidence, priorDiagnosis);
  if (!isGeminiConfigured()) {
    return { result: baseline, mode: 'local' };
  }

  const prompt = `Evaluate whether the student has genuinely repaired their misconception in FAULTLINE 3D.
Lab: ${lab.title} (${lab.physicsEquation})
Repair prompt: ${lab.repairPrompt}
Prior root fault: ${priorDiagnosis?.rootFaultTitle ?? 'Unknown'}
Expected concepts: ${lab.idealRepairKeywords.join(', ')}
Student revised explanation: "${repairText}"
Student updated confidence: ${updatedConfidence}%

Be encouraging yet rigorous: pass=true only if they state a real causal mechanism, not vague buzzwords.`;

  const schema = {
    type: 'object',
    properties: {
      passed: { type: 'boolean' },
      repairScore: { type: 'number' },
      feedback: { type: 'string' },
      healedSummary: { type: 'string' },
      remainingGap: { type: 'string' },
    },
    required: ['passed', 'repairScore', 'feedback', 'healedSummary'],
  };

  try {
    const ai = await callGeminiJSON<{
      passed: boolean;
      repairScore: number;
      feedback: string;
      healedSummary: string;
      remainingGap?: string;
    }>(prompt, schema);

    const score = Math.max(0, Math.min(100, Math.round(ai.repairScore)));
    const priorAcc = priorDiagnosis?.accuracyEstimate ?? 25;
    return {
      mode: 'gemini',
      result: {
        engineUsed: 'gemini',
        passed: Boolean(ai.passed),
        repairScore: score,
        updatedConfidence,
        conceptualGain: Math.max(0, score - priorAcc),
        feedback: ai.feedback || baseline.feedback,
        healedSummary: ai.healedSummary || baseline.healedSummary,
        remainingGap: ai.remainingGap,
      },
    };
  } catch {
    return { result: baseline, mode: 'local' };
  }
}

function buildLocalCustomLab(rawQuestion: string): LabDefinition {
  const q = rawQuestion.trim();
  const lower = q.toLowerCase();
  const id = `custom-${Date.now()}`;

  if (lower.includes('0.1') || lower.includes('0.2') || lower.includes('float') || lower.includes('ieee')) {
    return {
      id,
      code: 'AI',
      title: 'IEEE-754 Floating Point Precision',
      shortTitle: 'Float 0.1+0.2',
      domain: 'CS Architecture',
      accentHex: '#00F0FF',
      tagline: 'Base-10 decimals repeat infinitely in base-2 binary mantissas',
      challengePrompt:
        'Why does `0.1 + 0.2 === 0.3` evaluate to `false` in JavaScript, Python, and C++?',
      challengeContext: 'IEEE-754 64-bit float reserves 52 mantissa bits in base-2 (binary).',
      physicsEquation: '0.1₁₀ = 0.0001100110011…₂  (truncated at 53 bits)',
      options: [
        {
          id: 'fp-trap-bug',
          label: 'JavaScript math engine rounding bug',
          summary: 'The language parser accidentally drops digits because dynamic typing is sloppy.',
          isCorrect: false,
          misconceptionTag: 'Language-Bug Attribution',
          rootFaultNodeId: 'fp-binary-rep',
          ghostNarrative: 'Red ghost expects exact decimal boxes inside CPU registers.',
          realityNarrative: 'Cyan manifold reveals repeating base-2 bits truncated to fit 53-bit mantissa!',
        },
        {
          id: 'fp-correct',
          label: '0.1 & 0.2 repeat infinitely in binary',
          summary: 'Truncating repeating binary fractions introduces a ~5.5×10⁻¹⁷ rounding residual.',
          isCorrect: true,
          ghostNarrative: 'Ghost illustrates clean decimal addition.',
          realityNarrative: 'Adding two rounded base-2 representations lands on 0.30000000000000004.',
        },
        {
          id: 'fp-trap-overflow',
          label: 'Integer overflow wraps the last bit',
          summary: 'Adding decimals exceeds the 32-bit integer ceiling and flips the sign bit.',
          isCorrect: false,
          misconceptionTag: 'Overflow-Precision Confusion',
          rootFaultNodeId: 'fp-mantissa-trunc',
          ghostNarrative: 'Red ghost predicts bit wraparound near 2³¹.',
          realityNarrative: 'The error happens at 2⁻⁵⁴ scale due to mantissa rounding, not overflow.',
        },
      ],
      graphNodes: [
        { id: 'fp-base', label: 'Base-2 vs Base-10', shortLabel: 'Base 2/10', description: 'Only fractions with prime factors of 2 terminate in binary.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: '1/10 has factor 5, so it repeats forever in binary.' },
        { id: 'fp-binary-rep', label: 'Binary Repeating Fractions', shortLabel: 'Repeat 2', description: '0.1₂ behaves like 1/3 = 0.3333… in base 10.', tier: 1, x: 78, y: 20, dependsOn: ['fp-base'], isRootTrap: true, masteryHint: 'Every language using IEEE-754 hits this exact phenomenon.' },
        { id: 'fp-mantissa-trunc', label: '53-Bit Mantissa Cap', shortLabel: '53-Bit Cap', description: 'Finite hardware bits force round-to-nearest-even at bit 53.', tier: 2, x: 25, y: 50, dependsOn: ['fp-binary-rep'], masteryHint: 'Truncating both operands shifts the sum slightly upward.' },
        { id: 'fp-epsilon', label: 'Machine Epsilon (ulp)', shortLabel: 'Epsilon ε', description: 'Smallest distinguishable step around 1.0 is 2⁻⁵² ≈ 2.22×10⁻¹⁶.', tier: 3, x: 74, y: 58, dependsOn: ['fp-mantissa-trunc'], masteryHint: 'Error scales proportionally with exponent magnitude.' },
        { id: 'fp-safe-eq', label: 'Tolerance Comparison', shortLabel: '|a-b| < ε', description: 'Compare floats with epsilon tolerance or integer minor units for currency.', tier: 4, x: 49, y: 84, dependsOn: ['fp-epsilon'], masteryHint: 'Use integer cents or Decimal libraries for exact finance.' },
      ],
      controls: [
        { key: 'paramA', label: 'Mantissa Precision', type: 'slider', unit: 'bits', min: 8, max: 53, step: 1, defaultValue: 16, dangerLabel: '< 20 bits DRIFTS', accent: 'crimson', description: 'Lower available binary bits to visibly magnify rounding drift.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v <= 14 },
        { key: 'paramB', label: 'Value Magnitude', type: 'slider', min: 0.1, max: 10, step: 0.1, defaultValue: 1.0, accent: 'cyan', description: 'Scales operand magnitude to reveal widening ulp spacing.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 5 },
        { key: 'breakRule', label: 'Force Decimal Exact', type: 'toggle', defaultValue: false, dangerLabel: 'EXACT VS FLOAT', accent: 'amber', description: 'Compare idealized decimal grid against rounded binary nodes.', experimentId: 'cust-c', experimentCheck: (v) => v === true },
      ],
      experimentTasks: [
        { id: 'cust-a', label: 'Shrink Mantissa ≤ 14 bits', instruction: 'Lower Mantissa Precision to amplify binary truncation error.', controlKey: 'paramA', targetHint: '≤ 14 bits' },
        { id: 'cust-b', label: 'Scale Magnitude ≥ 5', instruction: 'Increase Value Magnitude to inspect wider quantization gaps.', controlKey: 'paramB', targetHint: '≥ 5' },
        { id: 'cust-c', label: 'Toggle Exact Decimal View', instruction: 'Flip Force Decimal Exact ON to contrast base-10 vs base-2 grid.', controlKey: 'breakRule', targetHint: 'ON' },
      ],
      idealRepairKeywords: ['binary', 'base', 'repeat', 'truncate', 'mantissa', 'ieee', 'round', 'epsilon', 'finite', 'bits'],
      repairPrompt: 'Explain why `0.1 + 0.2 !== 0.3` happens in hardware across languages rather than being a JavaScript quirk.',
      sampleMisconceptionExplanation: 'JavaScript obviously just has a sloppy decimal rounding bug compared to Python.',
      sampleRepairExplanation: '0.1 and 0.2 are repeating fractions in base-2 binary. Because IEEE-754 stores a finite 53-bit mantissa, both values get rounded slightly before addition, leaving a tiny epsilon residual above 0.3.',
      cohortSummary: {
        students: 128,
        preGapPct: -32,
        postGapPct: -5,
        lecturePriority: '72% blame JavaScript instead of finite base-2 mantissa representation.',
        nodeFaults: [
          { nodeId: 'fp-binary-rep', nodeLabel: 'Binary Repeating Fractions', faultRatePct: 72, avgConfidenceWhenWrong: 87, repairedRatePct: 92 },
          { nodeId: 'fp-mantissa-trunc', nodeLabel: '53-Bit Mantissa Cap', faultRatePct: 58, avgConfidenceWhenWrong: 80, repairedRatePct: 90 },
          { nodeId: 'fp-epsilon', nodeLabel: 'Machine Epsilon', faultRatePct: 49, avgConfidenceWhenWrong: 71, repairedRatePct: 88 },
        ],
      },
      isCustom: true,
      customSourcePrompt: q,
      customVisualizer: {
        mode: 'bars',
        primaryMetricLabel: 'MANTISSA BITS',
        secondaryMetricLabel: 'SCALE',
        lawName: 'IEEE-754 Quantization',
        equation: 'ε = 2^(−p)',
        breakLabel: 'DRIFT DETECTED',
        stableLabel: 'HIGH PRECISION',
        axisLabels: ['BASE-2 BIT', 'RESIDUAL', 'MAGNITUDE'],
        controlLabels: ['Bits', 'Scale', 'Exact Mode'],
      },
    };
  }

  if (lower.includes('heavy') || lower.includes('light') || lower.includes('fall') || lower.includes('feather')) {
    return {
      id,
      code: 'AI',
      title: 'Equivalence of Free-Fall Acceleration',
      shortTitle: 'Heavy vs Light',
      domain: 'Classical Mechanics',
      accentHex: '#00F0FF',
      tagline: 'Mass doubles downward pull AND doubles inertial resistance simultaneously',
      challengePrompt:
        'Inside a vacuum chamber, a 10 kg steel ball and a 0.1 kg golf ball are released together. Which hits the floor first?',
      challengeContext: 'a = Fg / m = (G·M·m / r²) / m = G·M / r²',
      physicsEquation: 'a = (m · g) / m = g = 9.81 m/s²',
      options: [
        {
          id: 'ff-trap-heavy',
          label: '10 kg ball hits much sooner',
          summary: 'Heavier weight means stronger gravity force, so it always accelerates faster.',
          isCorrect: false,
          misconceptionTag: 'Force-Without-Inertia Fallacy',
          rootFaultNodeId: 'ff-inertia-cancel',
          ghostNarrative: 'Red ghost shoots the heavy mass downward ahead of the light sphere.',
          realityNarrative: 'Cyan spheres descend side-by-side because m cancels out in F = ma!',
        },
        {
          id: 'ff-correct',
          label: 'Both hit simultaneously at g',
          summary: 'Gravitational mass equals inertial mass, so extra force is exactly offset by extra inertia.',
          isCorrect: true,
          ghostNarrative: 'Ghost highlights the heavier-falls-faster intuition.',
          realityNarrative: 'Both trajectories lock at identical vertical velocity until air drag is enabled.',
        },
        {
          id: 'ff-trap-light',
          label: 'Light ball drops faster',
          summary: 'Less inertia makes it easier to move so gravity accelerates it quicker.',
          isCorrect: false,
          misconceptionTag: 'Inertia-Without-Weight Fallacy',
          rootFaultNodeId: 'ff-grav-pull',
          ghostNarrative: 'Red ghost drops the golf ball first.',
          realityNarrative: 'It also feels 100× less gravitational pull, canceling the inertia advantage.',
        },
      ],
      graphNodes: [
        { id: 'ff-grav-pull', label: 'Weight Force m·g', shortLabel: 'Fg = m·g', description: 'Earth pulls proportionally harder on larger gravitational mass.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: '10× mass ⇒ 10× downward force.' },
        { id: 'ff-inertia', label: 'Inertial Resistance', shortLabel: 'Inertia m', description: 'Larger mass requires proportionally more force to achieve the same acceleration.', tier: 1, x: 78, y: 20, dependsOn: ['ff-grav-pull'], masteryHint: 'a = F / m divides out inertia.' },
        { id: 'ff-inertia-cancel', label: 'Mass Cancellation', shortLabel: 'm / m = 1', description: 'Gravitational mass and inertial mass cancel in vacuum free-fall.', tier: 2, x: 50, y: 50, dependsOn: ['ff-grav-pull', 'ff-inertia'], isRootTrap: true, masteryHint: 'Acceleration is independent of object mass in vacuum.' },
        { id: 'ff-drag', label: 'Air Drag Asymmetry', shortLabel: 'Drag Fd', description: 'Air resistance depends on area/shape, NOT mass — explaining feathers.', tier: 3, x: 26, y: 78, dependsOn: ['ff-inertia-cancel'], masteryHint: 'Turn on air drag to see why everyday intuition confuses this.' },
        { id: 'ff-equiv', label: 'Equivalence Principle', shortLabel: 'Equivalence', description: 'Cornerstone connecting Newtonian gravity to General Relativity.', tier: 4, x: 74, y: 80, dependsOn: ['ff-inertia-cancel'], masteryHint: 'All bodies share identical spacetime curvature paths.' },
      ],
      controls: [
        { key: 'paramA', label: 'Mass Ratio (M₁/M₂)', type: 'slider', unit: '×', min: 1, max: 20, step: 1, defaultValue: 10, accent: 'cyan', description: 'Scales the heavy ball mass relative to the light ball.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v >= 15 },
        { key: 'paramB', label: 'Air Drag Density', type: 'slider', min: 0, max: 1, step: 0.05, defaultValue: 0, dangerLabel: 'DRAG BREAKS SYMMETRY', accent: 'amber', description: 'Introduce air molecules to reveal why intuition gets fooled outside vacuum.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 0.5 },
        { key: 'breakRule', label: 'Break m/m Cancel', type: 'toggle', defaultValue: false, dangerLabel: 'FANTASY LAW', accent: 'crimson', description: 'Simulates the misconception where F=mg ignores inertia m.', experimentId: 'cust-c', experimentCheck: (v) => v === true },
      ],
      experimentTasks: [
        { id: 'cust-a', label: 'Set Mass Ratio ≥ 15×', instruction: 'Crank mass ratio to confirm vacuum trajectories stay locked together.', controlKey: 'paramA', targetHint: '≥ 15×' },
        { id: 'cust-b', label: 'Add Air Drag ≥ 0.5', instruction: 'Raise Air Drag Density to recreate everyday feather vs stone separation.', controlKey: 'paramB', targetHint: '≥ 0.5' },
        { id: 'cust-c', label: 'Toggle Fantasy Law', instruction: 'Compare real m/m cancellation against uncoupled Fg motion.', controlKey: 'breakRule', targetHint: 'ON' },
      ],
      idealRepairKeywords: ['inertia', 'mass', 'cancel', 'drag', 'vacuum', 'force', 'acceleration', 'equal', 'ratio', 'simultaneous'],
      repairPrompt: 'Explain why a 10× heavier object feels 10× more gravitational force yet fails to outrun a light object in a vacuum.',
      sampleMisconceptionExplanation: 'A heavy ball obviously pulls stronger downward so common sense says it drops much faster.',
      sampleRepairExplanation: 'A 10× heavier ball experiences 10× greater downward force, but it also has 10× greater inertial mass resisting acceleration. In a = (m·g)/m, mass cancels so both accelerate at g in vacuum; only air drag separates them on Earth.',
      cohortSummary: {
        students: 128,
        preGapPct: -35,
        postGapPct: -4,
        lecturePriority: '65% quote F = mg without dividing by inertial mass m in F = ma.',
        nodeFaults: [
          { nodeId: 'ff-inertia-cancel', nodeLabel: 'Mass Cancellation', faultRatePct: 65, avgConfidenceWhenWrong: 89, repairedRatePct: 95 },
          { nodeId: 'ff-drag', nodeLabel: 'Air Drag Asymmetry', faultRatePct: 48, avgConfidenceWhenWrong: 76, repairedRatePct: 93 },
          { nodeId: 'ff-inertia', nodeLabel: 'Inertial Resistance', faultRatePct: 41, avgConfidenceWhenWrong: 72, repairedRatePct: 94 },
        ],
      },
      isCustom: true,
      customSourcePrompt: q,
      customVisualizer: {
        mode: 'orbit',
        primaryMetricLabel: 'MASS RATIO',
        secondaryMetricLabel: 'AIR DRAG',
        lawName: 'Equivalence Principle',
        equation: 'a = (mg)/m = g',
        breakLabel: 'SYMMETRY BROKEN',
        stableLabel: 'LOCKED FREE-FALL',
        axisLabels: ['MASS', 'DROP RATE', 'DRAG'],
        controlLabels: ['Mass Ratio', 'Air Drag', 'Break m/m'],
      },
    };
  }

  if (lower.includes('pointer') || lower.includes('array') || lower.includes('mutat') || lower.includes('reference')) {
    return {
      id,
      code: 'AI',
      title: 'Pointer & Reference Aliasing Lab',
      shortTitle: 'Pointer Aliasing',
      domain: 'Systems & Memory',
      accentHex: '#10B981',
      tagline: 'Passing a reference copies the address — both variables point to the same heap block',
      challengePrompt:
        'You pass an array `nums` into `modify(arr)` and set `arr[0] = 99`. Why does the caller’s `nums[0]` also turn into `99`?',
      challengeContext: 'Stack holds an 8-byte memory address (0x7F4A); heap holds the actual array bytes.',
      physicsEquation: 'alias(arr) == alias(nums) == 0x7F4A',
      options: [
        {
          id: 'ptr-trap-copy',
          label: 'Language auto-syncs variable names',
          summary: 'The runtime watches mutations inside functions and copies changes back into matching variables.',
          isCorrect: false,
          misconceptionTag: 'Auto-Sync Variable Myth',
          rootFaultNodeId: 'ptr-alias',
          ghostNarrative: 'Red ghost pictures two separate array boxes synced by a magic wire.',
          realityNarrative: 'Cyan flow reveals ONE heap buffer pointed to by two stack address arrows!',
        },
        {
          id: 'ptr-correct',
          label: 'Both hold the same heap address',
          summary: 'Only the pointer address is copied by value; mutating through it writes to the single shared heap array.',
          isCorrect: true,
          ghostNarrative: 'Ghost sketches cloned arrays on separate frames.',
          realityNarrative: 'Both stack frames route writes directly to address 0x7F4A on the heap.',
        },
        {
          id: 'ptr-trap-global',
          label: 'Arrays are always global variables',
          summary: 'Every array declared anywhere secretly lives in global scope outside stack rules.',
          isCorrect: false,
          misconceptionTag: 'Scope-Heap Conflation',
          rootFaultNodeId: 'ptr-stack-heap',
          ghostNarrative: 'Red ghost erases lexical scope entirely.',
          realityNarrative: 'The variable binding is local to the stack frame; only the heap payload is shared via pointer.',
        },
      ],
      graphNodes: [
        { id: 'ptr-stack-heap', label: 'Stack vs Heap Split', shortLabel: 'Stack/Heap', description: 'Local variables live on the stack; dynamic arrays allocate on the heap.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: 'The stack slot holds an address, not every array element.' },
        { id: 'ptr-address', label: 'Address Value Copy', shortLabel: 'Addr 0x7F', description: 'Function calls pass a copy of the 64-bit address pointing at the array.', tier: 1, x: 78, y: 20, dependsOn: ['ptr-stack-heap'], masteryHint: 'Copying a house key creates two keys to one house.' },
        { id: 'ptr-alias', label: 'Aliasing & Shared State', shortLabel: 'Aliasing', description: 'Two references aimed at one address observe every in-place mutation immediately.', tier: 2, x: 50, y: 50, dependsOn: ['ptr-address'], isRootTrap: true, masteryHint: 'Mutating arr[0] edits memory at 0x7F4A directly.' },
        { id: 'ptr-reassign', label: 'Rebind vs Mutate', shortLabel: 'Rebind ≠ Mut', description: 'Assigning `arr = []` redirects only the local copy of the arrow.', tier: 3, x: 25, y: 78, dependsOn: ['ptr-alias'], masteryHint: 'Changing which house the key opens leaves the caller’s key intact.' },
        { id: 'ptr-clone', label: 'Immutability / Deep Copy', shortLabel: 'Clone', description: 'Cloning allocates a distinct heap address so mutations stay isolated.', tier: 4, x: 75, y: 80, dependsOn: ['ptr-alias'], masteryHint: 'Defensive copies break shared aliasing.' },
      ],
      controls: [
        { key: 'paramA', label: 'Alias Depth', type: 'slider', min: 1, max: 8, step: 1, defaultValue: 3, accent: 'cyan', description: 'Number of functions sharing the same heap pointer address.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v >= 5 },
        { key: 'paramB', label: 'Mutation Rate', type: 'slider', min: 0.2, max: 2.0, step: 0.1, defaultValue: 1.0, accent: 'amber', description: 'Controls write pulse speed hitting the shared memory node.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 1.5 },
        { key: 'breakRule', label: 'Deep Clone Isolation', type: 'toggle', defaultValue: false, dangerLabel: 'DETACH ALIAS', accent: 'emerald', description: 'Splits the single shared heap node into isolated copies.', experimentId: 'cust-c', experimentCheck: (v) => v === true },
      ],
      experimentTasks: [
        { id: 'cust-a', label: 'Stack ≥ 5 Aliases', instruction: 'Raise Alias Depth ≥ 5 to see fan-in references collide on one address.', controlKey: 'paramA', targetHint: '≥ 5' },
        { id: 'cust-b', label: 'Amplify Writes ≥ 1.5×', instruction: 'Increase Mutation Rate to watch ripples propagate across all aliases.', controlKey: 'paramB', targetHint: '≥ 1.5×' },
        { id: 'cust-c', label: 'Isolate via Deep Clone', instruction: 'Toggle Deep Clone Isolation ON to break shared mutation coupling.', controlKey: 'breakRule', targetHint: 'ON' },
      ],
      idealRepairKeywords: ['address', 'pointer', 'heap', 'stack', 'shared', 'reference', 'alias', 'copy', 'mutate', 'clone'],
      repairPrompt: 'Use the house-key analogy (or stack/heap addresses) to explain why `arr[0] = 99` mutates the caller while `arr = []` does not.',
      sampleMisconceptionExplanation: 'Arrays automatically sync back to the caller variable after a function returns.',
      sampleRepairExplanation: 'Passing an array copies the stack pointer address by value so both names alias the same heap memory block. Mutating arr[0] modifies that shared address, whereas reassigning arr only moves the local reference copy.',
      cohortSummary: {
        students: 128,
        preGapPct: -31,
        postGapPct: -6,
        lecturePriority: '66% confuse mutating an aliased heap object with reassigning a local reference variable.',
        nodeFaults: [
          { nodeId: 'ptr-alias', nodeLabel: 'Aliasing & Shared State', faultRatePct: 66, avgConfidenceWhenWrong: 84, repairedRatePct: 91 },
          { nodeId: 'ptr-reassign', nodeLabel: 'Rebind vs Mutate', faultRatePct: 61, avgConfidenceWhenWrong: 78, repairedRatePct: 89 },
          { nodeId: 'ptr-stack-heap', nodeLabel: 'Stack vs Heap Split', faultRatePct: 39, avgConfidenceWhenWrong: 70, repairedRatePct: 96 },
        ],
      },
      isCustom: true,
      customSourcePrompt: q,
      customVisualizer: {
        mode: 'flow',
        primaryMetricLabel: 'ALIAS FAN-IN',
        secondaryMetricLabel: 'SHARED WRITES',
        lawName: 'Heap Pointer Aliasing',
        equation: '*arr ≡ *nums (0x7F4A)',
        breakLabel: 'ISOLATED CLONE',
        stableLabel: 'SHARED ALIAS',
        axisLabels: ['STACK', 'HEAP', 'ALIASES'],
        controlLabels: ['Alias Depth', 'Write Rate', 'Deep Clone'],
      },
    };
  }

    const montyOrTwin = buildSpecializedFallback(q, id);
    if (montyOrTwin) return montyOrTwin;
  // General dynamic concept lab fallback for ANY pasted STEM/CS question
  const titleWords = q
    .replace(/[?.,!]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  const shortTitle = titleWords.slice(0, 18) || 'Custom Concept';

  return {
    id,
    code: 'AI',
    title: `Concept Probe: ${titleWords || 'Custom Question'}`,
    shortTitle,
    domain: 'Custom AI Lab',
    accentHex: '#00F0FF',
    tagline: 'Stress-testing your causal mental model against edge-case law breaking',
    challengePrompt: q.length > 12 ? q : `What hidden constraint breaks naive intuition in "${q}"?`,
    challengeContext: 'Generated interactively by FAULTLINE 3D Local Concept Synthesizer.',
    physicsEquation: 'Outcome = f(Constraint, Coupling, Boundary)',
    options: [
      {
        id: 'gen-trap-linear',
        label: 'Scales linearly with no threshold',
        summary: 'Changing the primary input simply scales the output proportionally forever.',
        isCorrect: false,
        misconceptionTag: 'Linear Extrapolation Fallacy',
        rootFaultNodeId: 'gen-boundary',
        ghostNarrative: 'Red ghost expects smooth proportional scaling past the edge case.',
        realityNarrative: 'Cyan manifold bends sharply as hidden coupling hits a boundary limit!',
      },
      {
        id: 'gen-correct',
        label: 'Coupled constraint triggers regime shift',
        summary: 'Beyond a critical threshold, secondary constraints dominate and alter behavior non-linearly.',
        isCorrect: true,
        ghostNarrative: 'Ghost projects naive straight-line intuition.',
        realityNarrative: 'Reality captures the non-linear transition across the boundary.',
      },
      {
        id: 'gen-trap-const',
        label: 'Remains unaffected regardless of input',
        summary: 'System guards completely isolate the output from parameter changes.',
        isCorrect: false,
        misconceptionTag: 'Decoupling Assumption',
        rootFaultNodeId: 'gen-coupling',
        ghostNarrative: 'Red ghost freezes flat ignoring input perturbations.',
        realityNarrative: 'Coupled variables propagate changes throughout the manifold.',
      },
    ],
    graphNodes: [
      { id: 'gen-var', label: 'Primary State Variable', shortLabel: 'State Var', description: 'The main knob or quantity directly manipulated in the prompt.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: 'Identify what physically or logically changes first.' },
      { id: 'gen-coupling', label: 'Coupled Constraint', shortLabel: 'Coupling', description: 'The hidden rule linking two quantities together.', tier: 1, x: 78, y: 20, dependsOn: ['gen-var'], masteryHint: 'Nothing scales in isolation inside constrained systems.' },
      { id: 'gen-boundary', label: 'Critical Threshold', shortLabel: 'Threshold', description: 'The point where naive linear intuition collapses.', tier: 2, x: 50, y: 50, dependsOn: ['gen-var', 'gen-coupling'], isRootTrap: true, masteryHint: 'Push the BreakLab slider past the danger marker.' },
      { id: 'gen-feedback', label: 'Feedback Loop', shortLabel: 'Feedback', description: 'How error amplifies or stabilizes after crossing the boundary.', tier: 3, x: 26, y: 78, dependsOn: ['gen-boundary'], masteryHint: 'Check whether perturbation grows or damps out.' },
      { id: 'gen-invariant', label: 'Conserved Invariant', shortLabel: 'Invariant', description: 'What stays true even when superficial quantities shift.', tier: 4, x: 74, y: 80, dependsOn: ['gen-boundary'], masteryHint: 'Anchor your mental model around the invariant.' },
    ],
    controls: [
      { key: 'paramA', label: 'Primary Gain', type: 'slider', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.35, dangerLabel: '> 1.3 UNSTABLE', accent: 'crimson', description: 'Scales driving force past the linear regime.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v >= 1.5 },
      { key: 'paramB', label: 'Coupling Stiffness', type: 'slider', min: 0.1, max: 1.5, step: 0.05, defaultValue: 0.65, accent: 'cyan', description: 'Controls secondary constraint feedback strength.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 1.1 },
      { key: 'breakRule', label: 'Disable Constraint', type: 'toggle', defaultValue: false, dangerLabel: 'RULE BROKEN', accent: 'amber', description: 'Temporarily disables the governing invariant to expose divergence.', experimentId: 'cust-c', experimentCheck: (v) => v === true },
    ],
    experimentTasks: [
      { id: 'cust-a', label: 'Drive Gain ≥ 1.5', instruction: 'Push Primary Gain past the critical boundary.', controlKey: 'paramA', targetHint: '≥ 1.5' },
      { id: 'cust-b', label: 'Raise Coupling ≥ 1.1', instruction: 'Increase Coupling Stiffness to witness non-linear feedback.', controlKey: 'paramB', targetHint: '≥ 1.1' },
      { id: 'cust-c', label: 'Break the Constraint', instruction: 'Toggle Disable Constraint ON to observe counterfactual drift.', controlKey: 'breakRule', targetHint: 'ON' },
    ],
    idealRepairKeywords: ['constraint', 'threshold', 'boundary', 'coupled', 'invariant', 'feedback', 'linear', 'non-linear', 'rate', 'regime'],
    repairPrompt: 'Explain what constraint or boundary causes naive linear intuition to break down in this scenario.',
    sampleMisconceptionExplanation: 'It obviously just scales linearly with more input power automatically.',
    sampleRepairExplanation: 'Rather than scaling linearly forever, the primary variable is coupled to a boundary constraint. Crossing the critical threshold triggers a non-linear feedback regime shift while the conserved invariant governs stability.',
    cohortSummary: {
      students: 128,
      preGapPct: -30,
      postGapPct: -6,
      lecturePriority: 'Most learners extrapolate linearly past critical thresholds before testing boundary cases.',
      nodeFaults: [
        { nodeId: 'gen-boundary', nodeLabel: 'Critical Threshold', faultRatePct: 63, avgConfidenceWhenWrong: 81, repairedRatePct: 88 },
        { nodeId: 'gen-coupling', nodeLabel: 'Coupled Constraint', faultRatePct: 54, avgConfidenceWhenWrong: 76, repairedRatePct: 91 },
        { nodeId: 'gen-invariant', nodeLabel: 'Conserved Invariant', faultRatePct: 45, avgConfidenceWhenWrong: 72, repairedRatePct: 89 },
      ],
    },
    isCustom: true,
    customSourcePrompt: q,
    customVisualizer: {
      mode: 'manifold',
      primaryMetricLabel: 'REGIME GAIN',
      secondaryMetricLabel: 'COUPLING',
      lawName: 'Coupled Boundary Manifold',
      equation: 'y = f(x, k) · σ(threshold)',
      breakLabel: 'REGIME COLLAPSE',
      stableLabel: 'STABLE MANIFOLD',
      axisLabels: ['INPUT', 'OUTPUT', 'COUPLING'],
      controlLabels: ['Gain', 'Coupling', 'Break Rule'],
    },
  };
}

export async function generateCustomLab(
  question: string
): Promise<{ lab: LabDefinition; mode: EngineMode }> {
  const fallback = buildLocalCustomLab(question);
  if (!isGeminiConfigured()) {
    return { lab: fallback, mode: 'local' };
  }

  const prompt = `Design a compact, deeply accurate diagnostic counterfactual 3D learning lab for FAULTLINE 3D about this student confusion:
"${question}"

STRICT RULES:
1. shortTitle MUST be <= 14 characters (e.g., "Monty Hall", "Twin Paradox", "Bayes Rule"). Never truncate mid-word.
2. options MUST have EXACTLY 4 options (A, B, C, D): 1 correct + 3 realistic misconception traps.
3. Generate 3 topic-specific BreakLab controls:
   - controlA: numeric slider with accurate real-world min, max, step, defaultValue (inside [min,max]), unit, and human-readable label (e.g. "Switch Door Count" 3-20, or "Velocity (v/c)" 0.1-0.99).
   - controlB: numeric slider with accurate real-world min, max, step, defaultValue (inside [min,max]), unit, and human-readable label (e.g. "Host Bias" 0.0-1.0, or "Trip Distance" 1-20 "ly").
   - controlToggle: boolean law-breaker toggle with concise label (e.g. "Blindfold Host", "Remove Turnaround") and short dangerLabel.
4. visualArchetype MUST be one of: "comparison-bars", "spacetime-waves", "network-nodes", "equilibrium-basin".
   - Use "comparison-bars" for probability/statistics/comparisons (Monty Hall, Bayes, Simpson's Paradox).
   - Use "spacetime-waves" for relativity/waves/quantum/optics (Twin Paradox, Double Slit, Doppler).
   - Use "network-nodes" for graphs/memory/algorithms/distributed systems.
   - Use "equilibrium-basin" for economics/physics/feedback/optimization.
5. realityLabel & ghostLabel: 2 concise 3D callout strings (<= 22 chars), e.g. "Switch: 66.7%" vs "50/50 Illusion", or "Earth: 10.0 yr" vs "Ship: 4.4 yr".
6. primaryMetricLabel & secondaryMetricLabel must represent VALID measurable quantities matching the sliders (set primaryIsProbability=true for probabilities so they clamp to 0%-100%, NEVER >100%).
7. NEVER emit raw internal keys like breakRule:, paramA:, paramB: anywhere in prose.`;

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      shortTitle: { type: 'string' },
      domain: { type: 'string' },
      tagline: { type: 'string' },
      challengePrompt: { type: 'string' },
      challengeContext: { type: 'string' },
      physicsEquation: { type: 'string' },
      visualArchetype: { type: 'string' },
      realityLabel: { type: 'string' },
      ghostLabel: { type: 'string' },
      primaryMetricLabel: { type: 'string' },
      primaryUnit: { type: 'string' },
      primaryIsProbability: { type: 'boolean' },
      secondaryMetricLabel: { type: 'string' },
      secondaryUnit: { type: 'string' },
      secondaryIsProbability: { type: 'boolean' },
      lawName: { type: 'string' },
      repairPrompt: { type: 'string' },
      idealRepairKeywords: { type: 'array', items: { type: 'string' } },
      controlA: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          unit: { type: 'string' },
          min: { type: 'number' },
          max: { type: 'number' },
          step: { type: 'number' },
          defaultValue: { type: 'number' },
          description: { type: 'string' },
        },
        required: ['label', 'min', 'max', 'step', 'defaultValue'],
      },
      controlB: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          unit: { type: 'string' },
          min: { type: 'number' },
          max: { type: 'number' },
          step: { type: 'number' },
          defaultValue: { type: 'number' },
          description: { type: 'string' },
        },
        required: ['label', 'min', 'max', 'step', 'defaultValue'],
      },
      controlToggle: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          dangerLabel: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['label', 'dangerLabel'],
      },
      options: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            summary: { type: 'string' },
            isCorrect: { type: 'boolean' },
            misconceptionTag: { type: 'string' },
            ghostNarrative: { type: 'string' },
            realityNarrative: { type: 'string' },
          },
          required: ['label', 'summary', 'isCorrect', 'ghostNarrative', 'realityNarrative'],
        },
      },
      graphNodes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            shortLabel: { type: 'string' },
            description: { type: 'string' },
            masteryHint: { type: 'string' },
          },
          required: ['label', 'shortLabel', 'description', 'masteryHint'],
        },
      },
    },
    required: [
      'title',
      'shortTitle',
      'challengePrompt',
      'visualArchetype',
      'realityLabel',
      'ghostLabel',
      'controlA',
      'controlB',
      'controlToggle',
      'options',
      'graphNodes',
      'idealRepairKeywords',
    ],
  };

  try {
    const ai = await callGeminiJSON<{
      title: string;
      shortTitle: string;
      domain?: string;
      tagline?: string;
      challengePrompt: string;
      challengeContext?: string;
      physicsEquation?: string;
      visualArchetype?: string;
      realityLabel?: string;
      ghostLabel?: string;
      primaryMetricLabel?: string;
      primaryUnit?: string;
      primaryIsProbability?: boolean;
      secondaryMetricLabel?: string;
      secondaryUnit?: string;
      secondaryIsProbability?: boolean;
      lawName?: string;
      repairPrompt?: string;
      idealRepairKeywords: string[];
      controlA?: { label: string; unit?: string; min: number; max: number; step: number; defaultValue: number; description?: string };
      controlB?: { label: string; unit?: string; min: number; max: number; step: number; defaultValue: number; description?: string };
      controlToggle?: { label: string; dangerLabel?: string; description?: string };
      options: Array<{
        label: string;
        summary: string;
        isCorrect: boolean;
        misconceptionTag?: string;
        ghostNarrative: string;
        realityNarrative: string;
      }>;
      graphNodes: Array<{
        label: string;
        shortLabel: string;
        description: string;
        masteryHint: string;
      }>;
    }>(prompt, schema, 16000);

    const coords = [
      { x: 20, y: 16, tier: 0, deps: [] as string[] },
      { x: 78, y: 20, tier: 1, deps: ['n1'] },
      { x: 50, y: 50, tier: 2, deps: ['n1', 'n2'], isRootTrap: true },
      { x: 26, y: 78, tier: 3, deps: ['n3'] },
      { x: 74, y: 80, tier: 4, deps: ['n3'] },
    ];

    const nodes = ai.graphNodes.slice(0, 5).map((n, i) => ({
      id: `n${i + 1}`,
      label: n.label,
      shortLabel: n.shortLabel.slice(0, 14),
      description: n.description,
      tier: coords[i]?.tier ?? i,
      x: coords[i]?.x ?? 50,
      y: coords[i]?.y ?? 50,
      dependsOn: coords[i]?.deps ?? [],
      isRootTrap: coords[i]?.isRootTrap,
      masteryHint: n.masteryHint,
    }));

    // Sanitize numeric slider bounds safely
    const safeSlider = (
      spec: { label: string; unit?: string; min: number; max: number; step: number; defaultValue: number; description?: string } | undefined,
      key: string,
      fb: LabDefinition['controls'][0],
      accent: 'amber' | 'cyan'
    ): LabDefinition['controls'][0] => {
      if (!spec || !spec.label) return fb;
      const min = Number.isFinite(spec.min) ? spec.min : (fb.min ?? 0);
      const max = Number.isFinite(spec.max) && spec.max > min ? spec.max : min + 10;
      const def = Math.max(min, Math.min(max, Number.isFinite(spec.defaultValue) ? spec.defaultValue : (min + max) / 2));
      const step = Number.isFinite(spec.step) && spec.step > 0 ? Math.min(spec.step, (max - min) / 4) : (max - min) / 20;
      const mid = (min + max) / 2;
      return {
        key,
        label: cleanShortTitle(spec.label.trim(), spec.label.trim().slice(0, 20)).length >= 4
          ? spec.label.trim().split(' ').slice(0, 3).join(' ')
          : spec.label.trim(),
        type: 'slider',
        unit: spec.unit ? spec.unit.trim().slice(0, 6) : undefined,
        min,
        max,
        step,
        defaultValue: Number(def.toFixed(2)),
        accent,
        description: spec.description || fb.description,
        experimentId: key === 'paramA' ? 'cust-a' : 'cust-b',
        experimentCheck: (v) => typeof v === 'number' && Math.abs(v - def) >= (max - min) * 0.25 && v >= mid - (max - min) * 0.5,
      };
    };

    const ctrlA = safeSlider(ai.controlA, 'paramA', fallback.controls[0], 'cyan');
    const ctrlB = safeSlider(ai.controlB, 'paramB', fallback.controls[1], 'amber');
    const ctrlToggle: LabDefinition['controls'][2] = {
      key: 'breakRule',
      label: (ai.controlToggle?.label || fallback.controls[2].label).trim().split(' ').slice(0, 3).join(' '),
      type: 'toggle',
      defaultValue: false,
      dangerLabel: (ai.controlToggle?.dangerLabel || 'LAW BROKEN').trim().slice(0, 18),
      accent: 'crimson',
      description: ai.controlToggle?.description || fallback.controls[2].description,
      experimentId: 'cust-c',
      experimentCheck: (v) => v === true,
    };

    const validArchetypes = ['comparison-bars', 'spacetime-waves', 'network-nodes', 'equilibrium-basin'] as const;
    const arch = validArchetypes.includes(ai.visualArchetype as (typeof validArchetypes)[number])
      ? (ai.visualArchetype as (typeof validArchetypes)[number])
      : 'comparison-bars';

    const modeMap: Record<(typeof validArchetypes)[number], 'bars' | 'manifold' | 'flow' | 'orbit'> = {
      'comparison-bars': 'bars',
      'spacetime-waves': 'manifold',
      'network-nodes': 'flow',
      'equilibrium-basin': 'orbit',
    };

    const cleanedOptions = ai.options.slice(0, 4).map((o, i) => ({
      id: `opt-${i}`,
      label: formatMathFormula(o.label),
      summary: formatMathFormula(o.summary),
      isCorrect: Boolean(o.isCorrect),
      misconceptionTag: o.misconceptionTag,
      rootFaultNodeId: 'n3',
      ghostNarrative: formatMathFormula(o.ghostNarrative),
      realityNarrative: formatMathFormula(o.realityNarrative),
    }));

    // Ensure 4 options when possible
    const options = cleanedOptions.length >= 3 ? cleanedOptions : fallback.options;
    const shortTitle = cleanShortTitle(ai.shortTitle, fallback.shortTitle);

    const experimentTasks = [
      {
        id: 'cust-a',
        label: `Test ${ctrlA.label}`,
        instruction: `Shift "${ctrlA.label}" across its range (${ctrlA.min}–${ctrlA.max}${ctrlA.unit ?? ''}) and watch the 3D model respond.`,
        controlKey: 'paramA',
        targetHint: `${ctrlA.min}–${ctrlA.max}${ctrlA.unit ?? ''}`,
      },
      {
        id: 'cust-b',
        label: `Test ${ctrlB.label}`,
        instruction: `Adjust "${ctrlB.label}" to observe secondary coupling.`,
        controlKey: 'paramB',
        targetHint: `${ctrlB.min}–${ctrlB.max}${ctrlB.unit ?? ''}`,
      },
      {
        id: 'cust-c',
        label: ctrlToggle.label,
        instruction: `Toggle "${ctrlToggle.label}" ON to compare the counterfactual rule break.`,
        controlKey: 'breakRule',
        targetHint: 'ON',
      },
    ];

    const primaryLabel = (ai.primaryMetricLabel || ctrlA.label).toUpperCase().trim().split(' ').slice(0, 3).join(' ');
    const secondaryLabel = (ai.secondaryMetricLabel || ctrlB.label).toUpperCase().trim().split(' ').slice(0, 3).join(' ');
    const primaryIsProb =
      Boolean(ai.primaryIsProbability) || /prob|chance|win|odds|accuracy|rate/i.test(primaryLabel);
    const secondaryIsProb =
      Boolean(ai.secondaryIsProbability) || /prob|chance|win|odds|accuracy|rate/i.test(secondaryLabel);

    return {
      mode: 'gemini',
      lab: {
        ...fallback,
        title: ai.title || fallback.title,
        shortTitle,
        domain: ai.domain || 'Custom Lab',
        tagline: ai.tagline || fallback.tagline,
        challengePrompt: formatMathFormula(ai.challengePrompt || fallback.challengePrompt),
        challengeContext: formatMathFormula(ai.challengeContext || 'Synthesized live by Gemini 3 Flash.'),
        physicsEquation: formatMathFormula(ai.physicsEquation || fallback.physicsEquation),
        options,
        graphNodes: nodes.length >= 3 ? nodes : fallback.graphNodes,
        controls: [ctrlA, ctrlB, ctrlToggle],
        experimentTasks,
        idealRepairKeywords: ai.idealRepairKeywords.map((k) => k.toLowerCase()).slice(0, 12),
        repairPrompt: formatMathFormula(ai.repairPrompt || fallback.repairPrompt),
        customVisualizer: {
          mode: modeMap[arch],
          visualArchetype: arch,
          realityLabel: (ai.realityLabel || 'Reality').slice(0, 26),
          ghostLabel: (ai.ghostLabel || 'Naive Model').slice(0, 26),
          primaryMetricLabel: primaryLabel,
          primaryUnit: ai.primaryUnit || (primaryIsProb ? '%' : ctrlA.unit),
          primaryIsProbability: primaryIsProb,
          secondaryMetricLabel: secondaryLabel,
          secondaryUnit: ai.secondaryUnit || (secondaryIsProb ? '%' : ctrlB.unit),
          secondaryIsProbability: secondaryIsProb,
          lawName: ai.lawName || shortTitle,
          equation: formatMathFormula(ai.physicsEquation || fallback.physicsEquation),
          breakLabel: ctrlToggle.dangerLabel || 'LAW BROKEN',
          stableLabel: 'NOMINAL',
          axisLabels: [ctrlA.label, ctrlB.label, ctrlToggle.label],
          controlLabels: [ctrlA.label, ctrlB.label, ctrlToggle.label],
        },
      },
    };
  } catch {
    return { lab: fallback, mode: 'local' };
  }
}

function buildSpecializedFallback(q: string, id: string): LabDefinition | null {
  const lower = q.toLowerCase();
  if (lower.includes('monty') || lower.includes('three doors') || lower.includes('switch door')) {
    return {
      id,
      code: 'AI',
      title: 'Monty Hall Conditional Probability',
      shortTitle: 'Monty Hall',
      domain: 'Probability',
      accentHex: '#E5B454',
      tagline: 'Host knowledge transfers remaining probability mass onto the unchosen door',
      challengePrompt: 'After you pick 1 of 3 doors, the host knowingly reveals a goat behind another. Should you switch doors?',
      challengeContext: 'P(switch wins) = (N − 1) / N  |  P(stay wins) = 1 / N',
      physicsEquation: 'P(win | switch) = (N − 1) / N',
      options: [
        { id: 'mh-trap-50', label: 'No — it is 50/50 now', summary: 'Two closed doors remain, so each must carry equal 50% probability.', isCorrect: false, misconceptionTag: 'Equiprobability Illusion', rootFaultNodeId: 'mh-info', ghostNarrative: 'Red ghost bars lock at 50% vs 50%.', realityNarrative: 'Tungsten bar climbs to (N−1)/N = 66.7%!' },
        { id: 'mh-correct', label: 'Yes — switching doubles odds', summary: 'Your initial pick had 1/3 chance; switching inherits the remaining 2/3 mass.', isCorrect: true, ghostNarrative: 'Ghost assumes naive uniform split.', realityNarrative: 'Switching captures 2/3 (or 95% with 20 doors!).' },
        { id: 'mh-trap-stay', label: 'Stay — first guess is lucky', summary: 'Information revealed elsewhere never alters your original door.', isCorrect: false, misconceptionTag: 'Static Prior Fallacy', rootFaultNodeId: 'mh-info', ghostNarrative: 'Ghost freezes odds unchanged.', realityNarrative: 'Host elimination concentrates probability onto the closed switch door.' },
        { id: 'mh-trap-lower', label: 'Switching lowers odds to 1/4', summary: 'Opening a door adds extra uncertainty against changing choices.', isCorrect: false, misconceptionTag: 'Inverse Conditioning', rootFaultNodeId: 'mh-mass', ghostNarrative: 'Ghost shrinks switch probability bar.', realityNarrative: 'Eliminating goats strictly raises switching advantage with N.' },
      ],
      graphNodes: [
        { id: 'mh-prior', label: 'Initial Pick 1/N', shortLabel: 'Prior 1/N', description: 'Your first choice captures 1/N of the probability mass.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: 'With 3 doors, staying starts at 33.3%.' },
        { id: 'mh-complement', label: 'Complement (N−1)/N', shortLabel: '(N-1)/N', description: 'All other doors combined hold (N−1)/N probability.', tier: 1, x: 78, y: 20, dependsOn: ['mh-prior'], masteryHint: 'With 20 doors, the other 19 hold 95%!' },
        { id: 'mh-info', label: 'Informed Elimination', shortLabel: 'Host Filter', description: 'The host avoids the prize, channeling all (N−1)/N mass to 1 door.', tier: 2, x: 50, y: 50, dependsOn: ['mh-prior', 'mh-complement'], isRootTrap: true, masteryHint: 'Toggle Blindfold Host to see why knowledge matters!' },
        { id: 'mh-mass', label: 'Conditional Updating', shortLabel: 'Bayes Update', description: 'New evidence updates posterior odds asymmetrically.', tier: 3, x: 26, y: 78, dependsOn: ['mh-info'], masteryHint: 'Random elimination leaves odds 50/50 when prize survives.' },
        { id: 'mh-limit', label: 'Large-N Intuition', shortLabel: 'N → 20 Limit', description: 'Scaling doors makes the switching advantage unmistakable.', tier: 4, x: 74, y: 80, dependsOn: ['mh-info'], masteryHint: 'Drag Switch Door Count up to 20.' },
      ],
      controls: [
        { key: 'paramA', label: 'Switch Door Count', type: 'slider', min: 3, max: 20, step: 1, defaultValue: 3, accent: 'cyan', description: 'Total doors in the game; host opens N−2 goats.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v >= 10 },
        { key: 'paramB', label: 'Host Bias', type: 'slider', min: 0, max: 1, step: 0.05, defaultValue: 0.5, accent: 'amber', description: 'Bias when host chooses among multiple goat doors.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 0.85 },
        { key: 'breakRule', label: 'Blindfold Host', type: 'toggle', defaultValue: false, dangerLabel: 'RANDOM HOST', accent: 'crimson', description: 'Host picks blindly (drops switch advantage to 50/50!).', experimentId: 'cust-c', experimentCheck: (v) => v === true },
      ],
      experimentTasks: [
        { id: 'cust-a', label: 'Scale Doors ≥ 10', instruction: 'Raise "Switch Door Count" ≥ 10 to see switching climb past 90%.', controlKey: 'paramA', targetHint: '≥ 10' },
        { id: 'cust-b', label: 'Shift Host Bias', instruction: 'Slide "Host Bias" ≥ 0.85 to test asymmetric elimination.', controlKey: 'paramB', targetHint: '≥ 0.85' },
        { id: 'cust-c', label: 'Blindfold Host', instruction: 'Toggle "Blindfold Host" ON to destroy the information asymmetry.', controlKey: 'breakRule', targetHint: 'ON' },
      ],
      idealRepairKeywords: ['host', 'information', 'switch', 'conditional', 'probability', 'stay', 'random', 'goat', 'mass', 'bayes'],
      repairPrompt: 'Explain why a blindfolded host yields 50/50 odds while a knowledgeable host gives switching (N−1)/N.',
      sampleMisconceptionExplanation: 'Two doors remain so it is obviously always 50/50.',
      sampleRepairExplanation: 'Because the host knowingly avoids the prize, the remaining (N−1)/N probability mass concentrates onto the single unopened switch door. A blindfolded host conveys no selective information, reducing conditional odds to 50/50.',
      cohortSummary: { students: 128, preGapPct: -41, postGapPct: -5, lecturePriority: '79% fall for the 50/50 equiprobability illusion on 3 doors; scaling N to 20 instantly breaks it.', nodeFaults: [{ nodeId: 'mh-info', nodeLabel: 'Informed Elimination', faultRatePct: 79, avgConfidenceWhenWrong: 91, repairedRatePct: 94 }, { nodeId: 'mh-complement', nodeLabel: 'Complement (N−1)/N', faultRatePct: 58, avgConfidenceWhenWrong: 82, repairedRatePct: 92 }] },
      isCustom: true,
      customSourcePrompt: q,
      customVisualizer: {
        mode: 'bars',
        visualArchetype: 'comparison-bars',
        realityLabel: 'Switch: 66.7%',
        ghostLabel: '50/50 Illusion',
        primaryMetricLabel: 'SWITCH WIN',
        primaryUnit: '%',
        primaryIsProbability: true,
        secondaryMetricLabel: 'DOORS (N)',
        secondaryUnit: '',
        lawName: 'Conditional Probability',
        equation: 'P(switch) = (N − 1) / N',
        breakLabel: 'BLIND HOST (50%)',
        stableLabel: 'SWITCH EDGE',
        axisLabels: ['Doors', 'Host Bias', 'Blindfold'],
        controlLabels: ['Switch Door Count', 'Host Bias', 'Blindfold Host'],
      },
    };
  }
  if (lower.includes('twin paradox') || lower.includes('time dilation') || lower.includes('relativity')) {
    return {
      id,
      code: 'AI',
      title: 'Twin Paradox & Lorentz Time Dilation',
      shortTitle: 'Twin Paradox',
      domain: 'Relativity',
      accentHex: '#E5B454',
      tagline: 'Turnaround acceleration breaks symmetry between Earth and traveling frames',
      challengePrompt: 'One twin flies out at 0.8c and returns to Earth. When they reunite, who has aged less?',
      challengeContext: 'τ = t · √(1 − v²/c²)  |  γ = 1 / √(1 − v²/c²)',
      physicsEquation: 'τ = t · √(1 − v²/c²)',
      options: [
        { id: 'tp-trap-same', label: 'Exact same age — symmetric', summary: 'Motion is relative, so each twin slows the other identically.', isCorrect: false, misconceptionTag: 'False Symmetry Assumption', rootFaultNodeId: 'tp-turn', ghostNarrative: 'Ghost aligns both clocks identically.', realityNarrative: 'Ship clock accumulates far less proper time!' },
        { id: 'tp-correct', label: 'Traveling twin is younger', summary: 'Turning around shifts inertial frames, breaking symmetry cleanly.', isCorrect: true, ghostNarrative: 'Ghost forces equal aging.', realityNarrative: 'Earth accumulates 2× more years than ship at 0.87c.' },
        { id: 'tp-trap-earth', label: 'Earth twin is younger', summary: 'Earth gravity stops Earth clocks relative to free space.', isCorrect: false, misconceptionTag: 'Gravity-Dominance Myth', rootFaultNodeId: 'tp-gamma', ghostNarrative: 'Ghost slows Earth clock.', realityNarrative: 'Kinematic Lorentz factor dominates the round-trip worldline.' },
        { id: 'tp-trap-cancel', label: 'Outbound & return cancel out', summary: 'Flying home reverses time dilation back to zero difference.', isCorrect: false, misconceptionTag: 'Sign-Reversal Fallacy', rootFaultNodeId: 'tp-gamma', ghostNarrative: 'Ghost zeroes elapsed dilation.', realityNarrative: 'v² in √(1−v²/c²) is positive both outbound and inbound.' },
      ],
      graphNodes: [
        { id: 'tp-gamma', label: 'Lorentz Factor γ', shortLabel: 'Factor γ', description: 'Time slows by √(1−v²/c²) regardless of travel direction.', tier: 0, x: 20, y: 16, dependsOn: [], masteryHint: 'Speed squared removes sign — return does not undo dilation.' },
        { id: 'tp-worldline', label: 'Proper Time Worldline', shortLabel: 'Worldline', description: 'Elapsed wristwatch time measures spacetime path length.', tier: 1, x: 78, y: 20, dependsOn: ['tp-gamma'], masteryHint: 'A straight inertial path maximizes proper time.' },
        { id: 'tp-turn', label: 'Turnaround Break', shortLabel: 'Turnaround', description: 'Only the ship twin accelerates to switch inertial frames.', tier: 2, x: 50, y: 50, dependsOn: ['tp-gamma', 'tp-worldline'], isRootTrap: true, masteryHint: 'Toggle Remove Turnaround to inspect symmetric one-way drift.' },
        { id: 'tp-simul', label: 'Relativity of Simultaneity', shortLabel: 'Simultaneity', description: 'At turnaround, the traveler’s "now" plane sweeps forward on Earth.', tier: 3, x: 26, y: 78, dependsOn: ['tp-turn'], masteryHint: 'Explains the missing Earth years cleanly.' },
        { id: 'tp-reunion', label: 'Local Reunion Compare', shortLabel: 'Reunion', description: 'Comparing clocks at the same point gives an invariant age gap.', tier: 4, x: 74, y: 80, dependsOn: ['tp-turn'], masteryHint: 'At 0.8c for 4 ly each way, Earth = 10 yr vs Ship = 6 yr.' },
      ],
      controls: [
        { key: 'paramA', label: 'Velocity (v/c)', type: 'slider', unit: 'c', min: 0.1, max: 0.99, step: 0.01, defaultValue: 0.8, accent: 'cyan', description: 'Cruise speed as a fraction of light speed.', experimentId: 'cust-a', experimentCheck: (v) => typeof v === 'number' && v >= 0.9 },
        { key: 'paramB', label: 'Trip Distance', type: 'slider', unit: 'ly', min: 1, max: 20, step: 0.5, defaultValue: 4, accent: 'amber', description: 'One-way distance to destination star.', experimentId: 'cust-b', experimentCheck: (v) => typeof v === 'number' && v >= 12 },
        { key: 'breakRule', label: 'Remove Turnaround', type: 'toggle', defaultValue: false, dangerLabel: 'SYMMETRIC ONE-WAY', accent: 'crimson', description: 'Removes frame switch to restore special-relativity symmetry.', experimentId: 'cust-c', experimentCheck: (v) => v === true },
      ],
      experimentTasks: [
        { id: 'cust-a', label: 'Approach Light Speed', instruction: 'Push "Velocity (v/c)" ≥ 0.90c to amplify γ dilation.', controlKey: 'paramA', targetHint: '≥ 0.90c' },
        { id: 'cust-b', label: 'Extend Star Distance', instruction: 'Raise "Trip Distance" ≥ 12 ly to widen the clock gap.', controlKey: 'paramB', targetHint: '≥ 12 ly' },
        { id: 'cust-c', label: 'Remove Turnaround', instruction: 'Toggle "Remove Turnaround" ON to see pure frame symmetry.', controlKey: 'breakRule', targetHint: 'ON' },
      ],
      idealRepairKeywords: ['turnaround', 'symmetry', 'inertial', 'frame', 'proper time', 'lorentz', 'younger', 'acceleration', 'worldline', 'speed'],
      repairPrompt: 'Why is the situation NOT symmetric between the Earth twin and traveling twin?',
      sampleMisconceptionExplanation: 'Motion is relative so they obviously age the exact same.',
      sampleRepairExplanation: 'Only the traveling twin accelerates to reverse direction at turnaround, switching between two inertial frames. Because the straight inertial Earth worldline maximizes proper time, the traveler reunites younger by factor √(1 − v²/c²).',
      cohortSummary: { students: 128, preGapPct: -37, postGapPct: -6, lecturePriority: '73% invoke naive symmetry while missing the ship’s inertial-frame jump at turnaround.', nodeFaults: [{ nodeId: 'tp-turn', nodeLabel: 'Turnaround Break', faultRatePct: 73, avgConfidenceWhenWrong: 86, repairedRatePct: 91 }, { nodeId: 'tp-simul', nodeLabel: 'Relativity of Simultaneity', faultRatePct: 62, avgConfidenceWhenWrong: 79, repairedRatePct: 86 }] },
      isCustom: true,
      customSourcePrompt: q,
      customVisualizer: {
        mode: 'manifold',
        visualArchetype: 'spacetime-waves',
        realityLabel: 'Earth: 10.0 yr',
        ghostLabel: 'Ship: 6.0 yr',
        primaryMetricLabel: 'VELOCITY',
        primaryUnit: 'c',
        secondaryMetricLabel: 'SHIP TIME',
        secondaryUnit: 'yr',
        lawName: 'Lorentz Time Dilation',
        equation: 'τ = t · √(1 − v²/c²)',
        breakLabel: 'SYMMETRIC FRAMES',
        stableLabel: 'TIME DILATED',
        axisLabels: ['Velocity', 'Distance', 'Turnaround'],
        controlLabels: ['Velocity (v/c)', 'Trip Distance', 'Remove Turnaround'],
      },
    };
  }
  return null;
}
