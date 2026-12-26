import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Loader2,
  Mic,
  MicOff,
} from 'lucide-react';
import { HintCrosshairMark } from '../icons/InstrumentIcons';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import { formatMathFormula } from '../../utils/formatMath';
import type { LabDefinition } from '../../types/faultline';

const LETTERS = ['A', 'B', 'C', 'D'];

function confidenceMood(val: number): string {
  if (val < 30) return 'Guess';
  if (val < 58) return 'Hunch';
  if (val < 82) return 'Confident';
  return 'Certain';
}

/** Formats inline `code` spans cleanly as monospace chips and applies LaTeX-to-Unicode outside code. */
function renderRichText(raw: string): ReactNode[] {
  const formatted = raw;
  const parts = formatted.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="bg-white/[0.08] border border-white/[0.08] px-1.5 py-0.5 rounded font-mono text-[11px] text-[#F4F3EE]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{formatMathFormula(part)}</span>;
  });
}

function renderBluffText(text: string, terms: string[]) {
  if (!text.trim() || terms.length === 0) return text;
  const cleanTerms = terms.filter((t) => t.length >= 3).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (cleanTerms.length === 0) return text;
  const regex = new RegExp(`(${cleanTerms.join('|')})`, 'gi');
  return text.split(regex).map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-[#FF4D2E]/22 text-[#FF8A73] border-b border-[#FF4D2E] px-0.5"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function DiagnosticConsole() {
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);
  const stage = useFaultlineStore((s) => s.stage);
  const selectedOptionId = useFaultlineStore((s) => s.selectedOptionId);
  const confidence = useFaultlineStore((s) => s.confidence);
  const explanation = useFaultlineStore((s) => s.explanation);
  const diagnosis = useFaultlineStore((s) => s.diagnosis);
  const isDiagnosing = useFaultlineStore((s) => s.isDiagnosing);
  const repairText = useFaultlineStore((s) => s.repairText);
  const repairConfidence = useFaultlineStore((s) => s.repairConfidence);
  const repairResult = useFaultlineStore((s) => s.repairResult);
  const isEvaluatingRepair = useFaultlineStore((s) => s.isEvaluatingRepair);
  const triggered = useFaultlineStore((s) => s.triggeredExperiments[s.activeLabId] ?? []);
  const rightPanelOpen = useFaultlineStore((s) => s.rightPanelOpen);
  const showHero = useFaultlineStore((s) => s.showHero);

  const setRightPanelOpen = useFaultlineStore((s) => s.setRightPanelOpen);
  const setSelectedOption = useFaultlineStore((s) => s.setSelectedOption);
  const setHoveredOption = useFaultlineStore((s) => s.setHoveredOption);
  const setConfidence = useFaultlineStore((s) => s.setConfidence);
  const setExplanation = useFaultlineStore((s) => s.setExplanation);
  const setStage = useFaultlineStore((s) => s.setStage);
  const setRepairText = useFaultlineStore((s) => s.setRepairText);
  const setRepairConfidence = useFaultlineStore((s) => s.setRepairConfidence);
  const lockPredictionAndRun = useFaultlineStore((s) => s.lockPredictionAndRun);
  const submitRepair = useFaultlineStore((s) => s.submitRepair);
  const selectLab = useFaultlineStore((s) => s.selectLab);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [showClue, setShowClue] = useState(false);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setShowClue(false);
  }, [activeLabId, stage]);

  const lab: LabDefinition = labs.find((l) => l.id === activeLabId) ?? labs[0];
  const nextLab = useMemo(() => {
    const idx = labs.findIndex((l) => l.id === lab.id);
    return labs[(idx + 1) % labs.length];
  }, [labs, lab.id]);

  const speechSupported = useMemo(
    () => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );
  const [listeningTarget, setListeningTarget] = useState<'predict' | 'repair' | null>(null);
  const recognitionRef = useRef<{ stop(): void; abort(): void } | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const toggleVoiceViva = (target: 'predict' | 'repair') => {
    if (!speechSupported) return;
    if (listeningTarget === target) {
      recognitionRef.current?.stop();
      setListeningTarget(null);
      return;
    }
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      const initialText = target === 'predict' ? explanation : repairText;
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        const merged = [initialText.trim(), transcript.trim()].filter(Boolean).join(' ');
        if (target === 'predict') setExplanation(merged);
        else setRepairText(merged);
      };
      rec.onerror = () => setListeningTarget(null);
      rec.onend = () => setListeningTarget(null);
      recognitionRef.current = rec;
      setListeningTarget(target);
      rec.start();
    } catch {
      setListeningTarget(null);
    }
  };

  if (showHero) return null;

  if (!rightPanelOpen) {
    return (
      <button
        type="button"
        onClick={() => setRightPanelOpen(true)}
        className="fixed top-[66px] right-4 z-30 instrument-panel rounded-xl h-8 px-3 text-[11px] font-mono t-primary cursor-pointer hover:scale-[1.02] transition-all"
      >
        Show Mission
      </button>
    );
  }

  const rootHintNode =
    lab.graphNodes.find((n) => n.isRootTrap) ?? lab.graphNodes[Math.floor(lab.graphNodes.length / 2)];
  const sliderFill = confidence >= 80 ? 'var(--accent-ghost)' : 'var(--text-primary)';

  return (
    <aside
      ref={scrollRef}
      className="fixed top-[66px] right-4 max-h-[calc(100vh-82px)] w-[348px] max-w-[calc(100vw-32px)] z-30 instrument-panel rounded-2xl p-3.5 pb-4 flex flex-col gap-2.5 overflow-y-auto custom-scroll"
    >
      {/* Editorial Header */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b shrink-0" style={{ borderColor: 'var(--surface-border)' }}>
        <div className="min-w-0">
          <div className="text-[10px] font-mono t-secondary tabular-nums">
            {lab.code} / {lab.domain}
          </div>
          <h1
            className="text-[15.5px] font-semibold tracking-[-0.02em] t-primary leading-tight mt-0.5 truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {lab.title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setRightPanelOpen(false)}
          className="shrink-0 w-6 h-6 rounded-lg instrument-surface t-secondary hover:t-primary flex items-center justify-center cursor-pointer"
          title="Hide Mission Panel"
        >
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* STAGE 1: PREDICT & BET (Guaranteed 100% above the fold on 1440×900 and 1366×768) */}
      {stage === 'predict' && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[#E4E3DE] leading-[1.42]">
            {renderRichText(lab.challengePrompt)}
          </p>

          {/* Compact A/B/C/D Hypothesis Cards */}
          <div className="space-y-1.5" onMouseLeave={() => setHoveredOption(null)}>
            {lab.options.map((opt, idx) => {
              const active = selectedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onMouseEnter={() => setHoveredOption(opt.id)}
                  onFocus={() => setHoveredOption(opt.id)}
                  onBlur={() => setHoveredOption(null)}
                  onClick={() => setSelectedOption(opt.id)}
                  className={`w-full text-left rounded-xl px-3 py-1.5 border transition-all duration-150 hover:-translate-y-[1px] cursor-pointer flex items-start gap-2 ${
                    active
                      ? 'bg-white/[0.055] border-white/[0.12] border-l-2 border-l-[#F4F3EE]'
                      : 'instrument-surface hover:border-white/[0.18]'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] font-semibold mt-0.5 shrink-0 w-4 h-4 rounded-md inline-flex items-center justify-center ${
                      active ? 'primary-cta' : 'bg-white/[0.07] t-muted'
                    }`}
                  >
                    {LETTERS[idx] ?? idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div
                      className="text-[11.5px] font-semibold t-primary leading-snug"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {renderRichText(opt.label)}
                    </div>
                    <div className="text-[10.5px] t-secondary leading-snug mt-0.5 line-clamp-2">
                      {renderRichText(opt.summary)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Tight Precision Confidence Slider */}
          <div className="rounded-md instrument-surface px-3 py-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                Confidence
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-[9.5px] font-mono text-[#8E8E98]">
                  {confidenceMood(confidence)}
                </span>
                <span
                  className="text-[13px] font-mono font-semibold tabular-nums"
                  style={{ color: confidence >= 80 ? '#FF4D2E' : '#F4F3EE' }}
                >
                  {confidence}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={confidence}
              onChange={(e) => setConfidence(Number(e.target.value))}
              className="studio-slider"
              style={
                {
                  '--slider-color': sliderFill,
                  background: `linear-gradient(to right, ${sliderFill} 0%, ${sliderFill} ${confidence}%, rgba(255,255,255,0.14) ${confidence}%, rgba(255,255,255,0.14) 100%)`,
                } as React.CSSProperties
              }
            />
            <div className="flex justify-between mt-1 font-mono text-[8.5px] text-[#5A5A64] tabular-nums">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100%</span>
            </div>
          </div>

          {/* Compact Reasoning + Voice + Clue */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                Reasoning
              </span>
              <button
                type="button"
                disabled={!speechSupported}
                onClick={() => toggleVoiceViva('predict')}
                className={`px-2 py-0.5 rounded border font-mono text-[9.5px] flex items-center gap-1 transition-colors ${
                  !speechSupported
                    ? 'opacity-40 cursor-not-allowed border-white/[0.08] text-[#5A5A64]'
                    : listeningTarget === 'predict'
                      ? 'bg-[#FF4D2E]/15 border-[#FF4D2E] text-[#FF4D2E] cursor-pointer'
                      : 'bg-[#17171B] border-white/[0.09] text-[#8E8E98] hover:text-[#F4F3EE] cursor-pointer'
                }`}
              >
                {listeningTarget === 'predict' ? (
                  <MicOff className="w-2.5 h-2.5" strokeWidth={1.5} />
                ) : (
                  <Mic className="w-2.5 h-2.5" strokeWidth={1.5} />
                )}
                {listeningTarget === 'predict' ? 'Stop' : 'Voice'}
              </button>
            </div>
            <textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              rows={2}
              placeholder="Explain why in one sentence..."
              className="w-full h-12 rounded-md bg-[#17171B] border border-white/[0.09] focus:border-white/[0.3] outline-none px-2.5 py-1.5 text-[11px] text-[#F4F3EE] placeholder:text-[#5A5A64] resize-none selectable"
            />
            <div className="flex items-center justify-between text-[9.5px] font-mono">
              <button
                type="button"
                onClick={() => setExplanation(lab.sampleMisconceptionExplanation)}
                className="text-[#5A5A64] hover:text-[#E5B454] cursor-pointer"
              >
                ↳ Sample flaw
              </button>
              <button
                type="button"
                onClick={() => setShowClue((v) => !v)}
                className="text-[#8E8E98] hover:text-[#F4F3EE] flex items-center gap-1 cursor-pointer"
              >
                <HintCrosshairMark size={11} />
                {showClue ? 'Hide clue' : 'Need a clue?'}
              </button>
            </div>
            {showClue && rootHintNode && (
              <div className="rounded-md bg-[#17171B] border border-[#E5B454]/35 px-2.5 py-1.5 text-[10px] text-[#E5B454] leading-snug">
                {renderRichText(rootHintNode.masteryHint)}
              </div>
            )}
          </div>

          {/* Primary High-Contrast CTA */}
          <button
            type="button"
            disabled={isDiagnosing || !selectedOptionId}
            onClick={() => void lockPredictionAndRun()}
            className="w-full h-9 rounded-xl primary-cta disabled:opacity-45 font-semibold text-[12px] tracking-[-0.01em] flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            {isDiagnosing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                <span>Diagnosing...</span>
              </>
            ) : (
              <>
                <span>Lock Hypothesis & Run 3D</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </>
            )}
          </button>
        </div>
      )}

      {/* STAGE 2: AUTOPSY */}
      {stage === 'autopsy' && (
        <div className="flex flex-col gap-3">
          {!diagnosis ? (
            <div className="rounded-md instrument-surface p-4 text-center">
              <p className="text-[11.5px] text-[#8E8E98] mb-3">
                Lock a hypothesis in Step 01 first.
              </p>
              <button
                type="button"
                onClick={() => setStage('predict')}
                className="px-3 py-1.5 rounded-md bg-[#F4F3EE] text-[#08080A] text-[11px] font-medium cursor-pointer"
              >
                Go to 01 Bet
              </button>
            </div>
          ) : (
            <>
              <div
                className={`rounded-md border p-3 ${
                  diagnosis.verdictType === 'overconfident_wrong' || diagnosis.verdictType === 'developing'
                    ? 'bg-[#FF4D2E]/10 border-[#FF4D2E]/55'
                    : diagnosis.verdictType === 'lucky_guess'
                      ? 'bg-[#E5B454]/10 border-[#E5B454]/55'
                      : 'bg-[#34D399]/10 border-[#34D399]/55'
                }`}
              >
                <div className="text-[12px] font-semibold text-[#F4F3EE] leading-snug">
                  {diagnosis.verdictTitle}
                </div>
                <div className="text-[9.5px] font-mono text-[#8E8E98] mt-1 tabular-nums">
                  {diagnosis.engineUsed === 'gemini' ? 'GEMINI 3 FLASH' : 'LOCAL ENGINE'} · ACC EST {diagnosis.accuracyEstimate}%
                </div>
              </div>

              <div className="rounded-md instrument-surface p-3 flex flex-col gap-1">
                <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#FF4D2E]">
                  Root Fault
                </span>
                <div className="text-[12.5px] font-semibold text-[#F4F3EE]">
                  {diagnosis.rootFaultTitle}
                </div>
                <p className="text-[11px] text-[#8E8E98] leading-relaxed">
                  {renderRichText(diagnosis.rootFaultDetail)}
                </p>
              </div>

              <div className="rounded-md instrument-surface p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                    Bluff Detector
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[9.5px] tabular-nums">
                    <span className="text-[#34D399]">Clarity {diagnosis.clarityScore}%</span>
                    <span className="text-[#FF4D2E]">Bluff {diagnosis.bluffScore}%</span>
                  </div>
                </div>
                <div className="h-[3px] bg-white/[0.08] flex overflow-hidden">
                  <div className="h-full bg-[#34D399]" style={{ width: `${diagnosis.clarityScore}%` }} />
                  <div
                    className="h-full bg-[#FF4D2E]"
                    style={{ width: `${Math.min(100 - diagnosis.clarityScore, diagnosis.bluffScore)}%` }}
                  />
                </div>
                {explanation.trim() && (
                  <p className="text-[11px] text-[#E4E3DE] leading-relaxed bg-[#0B0B0D] rounded p-2 border border-white/[0.06] selectable">
                    {renderBluffText(
                      explanation,
                      diagnosis.bluffHighlights.map((b) => b.term)
                    )}
                  </p>
                )}
                {diagnosis.bluffHighlights.length > 0 && (
                  <div className="flex flex-col gap-1">
                    {diagnosis.bluffHighlights.slice(0, 4).map((bh, i) => (
                      <div key={i} className="text-[10px] text-[#8E8E98] leading-snug">
                        <span className="text-[#FF4D2E] font-mono mr-1.5">[{bh.term}]</span>
                        {bh.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-md border border-white/[0.1] bg-[#141418] p-3">
                <div className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#E5B454] mb-1">
                  Socratic Prompt
                </div>
                <p className="text-[11.5px] text-[#F4F3EE] leading-relaxed">
                  {renderRichText(diagnosis.socraticChallenge)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setStage('breaklab')}
                className="w-full h-10 rounded-xl primary-cta font-semibold text-[12px] flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Open BreakLab Controls</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </>
          )}
        </div>
      )}

      {/* STAGE 3: BREAKLAB */}
      {stage === 'breaklab' && (
        <div className="flex flex-col gap-2.5">
          <p className="text-[12px] text-[#8E8E98] leading-relaxed">
            Adjust the controls along the bottom instrument strip to break the governing rule and observe the divergence.
          </p>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#5A5A64]">
              <span>EXPERIMENTS</span>
              <span className="text-[#34D399] tabular-nums">
                {triggered.length}/{lab.experimentTasks.length}
              </span>
            </div>
            {lab.experimentTasks.map((task) => {
              const done = triggered.includes(task.id);
              return (
                <div
                  key={task.id}
                  className={`rounded-md border p-2.5 ${
                    done ? 'bg-[#34D399]/[0.08] border-[#34D399]/50' : 'instrument-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          done ? 'bg-[#34D399]' : 'bg-[#5A5A64]'
                        }`}
                      />
                      <span className="text-[11.5px] font-medium text-[#F4F3EE] truncate">
                        {task.label}
                      </span>
                    </div>
                    <span className="text-[9.5px] font-mono text-[#8E8E98] whitespace-nowrap shrink-0">
                      {task.targetHint}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#8E8E98] pl-3.5 mt-1 leading-snug">
                    {renderRichText(task.instruction)}
                  </p>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStage('repair')}
            className="w-full h-10 rounded-xl primary-cta font-semibold text-[12px] flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Defend Repaired Model</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* STAGE 4: REPAIR */}
      {stage === 'repair' && (
        <div className="flex flex-col gap-3">
          <p className="text-[12px] text-[#E4E3DE] leading-relaxed">
            {renderRichText(lab.repairPrompt)}
          </p>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                Revised Model
              </span>
              <button
                type="button"
                disabled={!speechSupported}
                onClick={() => toggleVoiceViva('repair')}
                className="px-2 py-0.5 rounded border border-white/[0.09] bg-[#17171B] text-[#8E8E98] font-mono text-[9.5px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                {listeningTarget === 'repair' ? (
                  <MicOff className="w-2.5 h-2.5 text-[#FF4D2E]" strokeWidth={1.5} />
                ) : (
                  <Mic className="w-2.5 h-2.5" strokeWidth={1.5} />
                )}
                {listeningTarget === 'repair' ? 'Stop' : 'Voice'}
              </button>
            </div>
            <textarea
              value={repairText}
              onChange={(e) => setRepairText(e.target.value)}
              rows={3}
              placeholder="State the causal mechanism clearly..."
              className="w-full rounded-md bg-[#17171B] border border-white/[0.09] focus:border-white/[0.3] outline-none px-2.5 py-2 text-[11.5px] text-[#F4F3EE] placeholder:text-[#5A5A64] resize-none selectable"
            />
            <button
              type="button"
              onClick={() => setRepairText(lab.sampleRepairExplanation)}
              className="self-start text-[10px] font-mono text-[#5A5A64] hover:text-[#34D399] cursor-pointer"
            >
              ↳ Sample causal defense
            </button>
          </div>

          <div className="rounded-md instrument-surface px-3 py-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-mono uppercase text-[#8E8E98]">Confidence</span>
              <span className="text-[12px] font-mono font-semibold text-[#34D399] tabular-nums">
                {repairConfidence}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={repairConfidence}
              onChange={(e) => setRepairConfidence(Number(e.target.value))}
              className="studio-slider"
              style={
                {
                  '--slider-color': '#34D399',
                  background: `linear-gradient(to right, #34D399 0%, #34D399 ${repairConfidence}%, rgba(255,255,255,0.14) ${repairConfidence}%, rgba(255,255,255,0.14) 100%)`,
                } as React.CSSProperties
              }
            />
          </div>

          <button
            type="button"
            disabled={isEvaluatingRepair || !repairText.trim()}
            onClick={() => void submitRepair()}
            className="w-full h-10 rounded-xl primary-cta disabled:opacity-45 font-semibold text-[12px] flex items-center justify-center gap-2 cursor-pointer"
          >
            {isEvaluatingRepair ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                <span>Evaluating...</span>
              </>
            ) : (
              <span>Verify & Heal Node</span>
            )}
          </button>

          {repairResult && (
            <div
              className={`rounded-md border p-3 flex flex-col gap-1.5 ${
                repairResult.passed
                  ? 'bg-[#34D399]/[0.08] border-[#34D399]/55'
                  : 'bg-[#E5B454]/[0.08] border-[#E5B454]/55'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-semibold text-[#F4F3EE]">
                  {repairResult.passed ? 'FAULT REPAIRED' : 'PARTIAL REPAIR'}
                </span>
                <span className="text-[10px] font-mono font-semibold text-[#34D399] tabular-nums">
                  +{repairResult.conceptualGain}%
                </span>
              </div>
              <p className="text-[11px] text-[#E4E3DE] leading-snug">
                {renderRichText(repairResult.feedback)}
              </p>
              {repairResult.passed && nextLab && nextLab.id !== lab.id && (
                <button
                  type="button"
                  onClick={() => selectLab(nextLab.id)}
                  className="mt-1 h-8 px-3 rounded bg-[#17171B] border border-white/[0.12] hover:border-white/[0.3] text-[#F4F3EE] font-mono text-[10.5px] cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Next: {nextLab.code} {nextLab.shortTitle}</span>
                  <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
