import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Moon, Plus, Sun, Volume2, VolumeX } from 'lucide-react';
import {
  DemoPlayMark,
  EngineDot,
  FaultlineMark,
  TelemetryGridMark,
} from '../icons/InstrumentIcons';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import type { LearningStage } from '../../types/faultline';

const STAGES: Array<{ id: LearningStage; label: string }> = [
  { id: 'predict', label: '01 Bet' },
  { id: 'autopsy', label: '02 Autopsy' },
  { id: 'breaklab', label: '03 BreakLab' },
  { id: 'repair', label: '04 Repair' },
];

const NAV_LABELS: Record<string, string> = {
  'gradient-descent': 'Gradient',
  'orbital-gravity': 'Orbit',
  'recursion-stack': 'Stack',
  'dc-circuit': 'Circuit',
};

export function TopBar() {
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);
  const stage = useFaultlineStore((s) => s.stage);
  const engineMode = useFaultlineStore((s) => s.engineMode);
  const isDemoRunning = useFaultlineStore((s) => s.isDemoRunning);
  const calibrationCount = useFaultlineStore((s) => s.calibrationLog.length);
  const xp = useFaultlineStore((s) => s.xp);
  const soundEnabled = useFaultlineStore((s) => s.soundEnabled);
  const theme = useFaultlineStore((s) => s.theme);
  const showHero = useFaultlineStore((s) => s.showHero);

  const selectLab = useFaultlineStore((s) => s.selectLab);
  const setStage = useFaultlineStore((s) => s.setStage);
  const toggleSound = useFaultlineStore((s) => s.toggleSound);
  const toggleTheme = useFaultlineStore((s) => s.toggleTheme);
  const openHero = useFaultlineStore((s) => s.openHero);
  const setCustomLabOpen = useFaultlineStore((s) => s.setCustomLabOpen);
  const setEvaluationOpen = useFaultlineStore((s) => s.setEvaluationOpen);
  const runJudgeAutoDemo = useFaultlineStore((s) => s.runJudgeAutoDemo);

  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAiMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (showHero) return null;

  const builtInLabs = labs.filter((l) => !l.isCustom);
  const customLabs = labs.filter((l) => l.isCustom);
  const activeCustom = customLabs.find((l) => l.id === activeLabId);
  const stageIndex = STAGES.findIndex((st) => st.id === stage);

  return (
    <header className="fixed top-2.5 left-4 right-4 h-12 z-40 instrument-panel rounded-2xl px-3.5 flex items-center justify-between gap-2.5">
      {/* Left: Brand Button (returns to Hero) + Segmented Lab Tabs */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={openHero}
          title="Return to Studio Overview"
          className="flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <FaultlineMark size={18} />
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span
              className="text-[13px] font-semibold tracking-[0.06em] t-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              FAULTLINE
            </span>
            <span className="text-[11px] font-mono font-semibold t-ghost tabular-nums">
              3D
            </span>
          </div>
        </button>

        <span className="w-px h-5 shrink-0 hidden md:block" style={{ backgroundColor: 'var(--divider)' }} />

        <nav className="flex items-center h-8 shrink-0">
          {builtInLabs.map((lab, idx) => {
            const active = lab.id === activeLabId;
            return (
              <div key={lab.id} className="flex items-center h-full shrink-0">
                {idx > 0 && <span className="w-px h-3.5" style={{ backgroundColor: 'var(--surface-border)' }} />}
                <button
                  type="button"
                  onClick={() => selectLab(lab.id)}
                  title={`${lab.code} ${lab.title}`}
                  className={`relative whitespace-nowrap shrink-0 px-2 h-7 rounded-lg text-[11.5px] transition-colors cursor-pointer flex items-center gap-1 ${
                    active
                      ? 't-primary font-semibold bg-[#1C1C21]/70'
                      : 't-secondary hover:t-primary'
                  }`}
                >
                  <span className={`font-mono text-[10px] tabular-nums ${active ? 't-reality' : 't-muted'}`}>
                    {lab.code}
                  </span>
                  <span className="hidden lg:inline">{NAV_LABELS[lab.id] ?? lab.shortTitle}</span>
                </button>
              </div>
            );
          })}

          {customLabs.length > 0 && (
            <div className="relative flex items-center h-full shrink-0" ref={menuRef}>
              <span className="w-px h-3.5" style={{ backgroundColor: 'var(--surface-border)' }} />
              <button
                type="button"
                onClick={() => setAiMenuOpen((v) => !v)}
                className={`whitespace-nowrap shrink-0 px-2 h-7 rounded-lg text-[11px] font-mono transition-colors cursor-pointer flex items-center gap-1 ${
                  activeCustom
                    ? 't-primary bg-[#1C1C21]/70 font-medium'
                    : 't-secondary hover:t-primary'
                }`}
              >
                <span>{activeCustom ? activeCustom.shortTitle : `AI (${customLabs.length})`}</span>
                <ChevronDown className="w-3 h-3" strokeWidth={1.5} />
              </button>

              {aiMenuOpen && (
                <div className="absolute top-[calc(100%+8px)] left-0 min-w-[220px] instrument-panel rounded-xl p-1.5 z-50 flex flex-col gap-0.5">
                  <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-[0.08em] t-muted">
                    Custom Labs ({customLabs.length})
                  </div>
                  {customLabs.map((cl) => (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() => {
                        selectLab(cl.id);
                        setAiMenuOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        cl.id === activeLabId
                          ? 'bg-[#1C1C21] t-primary font-medium'
                          : 't-secondary hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="truncate">{cl.shortTitle}</span>
                      <span className="text-[10px] font-mono t-muted">AI</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <span className="w-px h-3.5 ml-0.5" style={{ backgroundColor: 'var(--surface-border)' }} />
          <button
            type="button"
            onClick={() => setCustomLabOpen(true)}
            className="whitespace-nowrap shrink-0 ml-1.5 px-2 h-7 rounded-lg instrument-surface text-[11px] font-medium t-secondary hover:t-primary transition-colors cursor-pointer flex items-center gap-1"
            title="Create Custom Lab"
          >
            <Plus className="w-3 h-3" strokeWidth={1.5} />
            <span className="hidden xl:inline">Custom</span>
            <span>AI</span>
          </button>
        </nav>
      </div>

      {/* Center: Compact 4-Stage Stepper */}
      <div className="hidden xl:flex items-center gap-0.5 instrument-surface rounded-xl p-0.5 shrink-0">
        {STAGES.map((st, idx) => {
          const isCurrent = st.id === stage;
          const isPast = idx < stageIndex;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStage(st.id)}
              className={`whitespace-nowrap px-2 py-1 rounded-lg text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                isCurrent
                  ? 'primary-cta font-semibold'
                  : isPast
                    ? 't-verified hover:opacity-80'
                    : 't-secondary hover:t-primary'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Right: Theme Switch + Sound + Demo + Eval + Engine Status */}
      <div className="flex items-center gap-1.5 shrink-0">
        {xp > 0 && (
          <span className="hidden 2xl:inline-flex items-center px-2 h-7 rounded-lg instrument-surface font-mono text-[10px] t-reality tabular-nums whitespace-nowrap">
            {xp} XP
          </span>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'obsidian' ? 'Switch to Daylight Museum' : 'Switch to Obsidian Glass'}
          aria-label="Toggle Obsidian / Daylight theme"
          className="shrink-0 w-7 h-7 rounded-lg instrument-surface t-secondary hover:t-primary flex items-center justify-center transition-colors cursor-pointer"
        >
          {theme === 'obsidian' ? (
            <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />
          ) : (
            <Moon className="w-3.5 h-3.5" strokeWidth={1.6} />
          )}
        </button>

        <button
          type="button"
          onClick={toggleSound}
          title={soundEnabled ? 'Mute sound' : 'Enable sound'}
          className="shrink-0 w-7 h-7 rounded-lg instrument-surface t-secondary hover:t-primary flex items-center justify-center transition-colors cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
          ) : (
            <VolumeX className="w-3.5 h-3.5" strokeWidth={1.5} />
          )}
        </button>

        <button
          type="button"
          onClick={runJudgeAutoDemo}
          className={`whitespace-nowrap shrink-0 h-7 px-2.5 rounded-lg border text-[10px] font-mono font-medium tracking-[0.04em] transition-colors cursor-pointer flex items-center gap-1.5 ${
            isDemoRunning
              ? 'bg-[#FF4D2E]/15 border-[#FF4D2E] t-primary'
              : 'instrument-surface t-primary'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${isDemoRunning ? 'animate-pulse' : ''}`}
            style={{ backgroundColor: 'var(--accent-ghost)' }}
          />
          <DemoPlayMark size={11} />
          <span>{isDemoRunning ? 'DEMO' : 'AUTO-DEMO'}</span>
        </button>

        <button
          type="button"
          onClick={() => setEvaluationOpen(true)}
          className="whitespace-nowrap shrink-0 h-7 px-2.5 rounded-lg instrument-surface text-[10px] font-mono t-secondary hover:t-primary transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <TelemetryGridMark size={11} />
          <span className="hidden md:inline">EVAL</span>
          {calibrationCount > 0 && (
            <span className="px-1 rounded bg-white/[0.1] t-primary text-[9.5px] tabular-nums">
              {calibrationCount}
            </span>
          )}
        </button>

        <div
          className="whitespace-nowrap shrink-0 h-7 px-2.5 rounded-lg instrument-surface text-[10px] font-mono font-medium tracking-[0.04em] t-primary flex items-center gap-1.5"
          title={
            engineMode === 'gemini'
              ? 'Live Gemini 3 Flash API active'
              : 'Deterministic Local Diagnostic Engine'
          }
        >
          <EngineDot live={engineMode === 'gemini'} />
          <span>{engineMode === 'gemini' ? 'GEMINI 3 FLASH' : 'LOCAL ENGINE'}</span>
        </div>
      </div>
    </header>
  );
}
