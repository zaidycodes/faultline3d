import { ArrowRight, Moon, Plus, Sun } from 'lucide-react';
import { DemoPlayMark, EngineDot, FaultlineMark } from '../icons/InstrumentIcons';
import { useFaultlineStore } from '../../store/useFaultlineStore';

interface Props {
  visible: boolean;
}

const PREVIEW_META: Record<string, { metric: string; hint: string }> = {
  'gradient-descent': { metric: 'η · ∇L', hint: 'Optimization' },
  'orbital-gravity': { metric: '1 / r²', hint: 'Astrophysics' },
  'recursion-stack': { metric: 'O(∞) RAM', hint: 'Call Stack' },
  'dc-circuit': { metric: 'I = V/R', hint: 'Electronics' },
};

export function HeroOverlay({ visible }: Props) {
  const labs = useFaultlineStore((s) => s.labs);
  const engineMode = useFaultlineStore((s) => s.engineMode);
  const theme = useFaultlineStore((s) => s.theme);
  const toggleTheme = useFaultlineStore((s) => s.toggleTheme);
  const dismissHero = useFaultlineStore((s) => s.dismissHero);
  const selectLab = useFaultlineStore((s) => s.selectLab);
  const runJudgeAutoDemo = useFaultlineStore((s) => s.runJudgeAutoDemo);
  const setCustomLabOpen = useFaultlineStore((s) => s.setCustomLabOpen);

  const builtInLabs = labs.filter((l) => !l.isCustom).slice(0, 4);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between p-6 md:p-9 transition-all duration-300 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none scale-[1.015]'
      }`}
    >
      {/* Top Minimal Hero Bar */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <FaultlineMark size={20} />
          <div className="flex items-baseline gap-1.5">
            <span
              className="text-[14px] font-semibold tracking-[0.07em] t-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              FAULTLINE
            </span>
            <span className="text-[11px] font-mono font-semibold t-ghost">3D</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="instrument-panel rounded-xl h-8 px-3 flex items-center gap-2 text-[10.5px] font-mono font-medium t-primary">
            <EngineDot live={engineMode === 'gemini'} />
            <span>{engineMode === 'gemini' ? 'GEMINI 3 FLASH' : 'LOCAL ENGINE'}</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Obsidian / Daylight theme"
            className="instrument-panel rounded-xl h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-mono cursor-pointer transition-all hover:scale-[1.02]"
          >
            {theme === 'obsidian' ? (
              <>
                <Sun className="w-3.5 h-3.5 t-secondary" strokeWidth={1.6} />
                <span className="t-secondary hidden sm:inline">Daylight</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 t-secondary" strokeWidth={1.6} />
                <span className="t-secondary hidden sm:inline">Obsidian</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Center-Left Editorial Hero Block (Right side leaves the orbiting 3D sculpture glowing wide open!) */}
      <div className="max-w-xl my-auto flex flex-col items-start gap-5">
        <div className="instrument-panel rounded-full px-3.5 py-1 text-[10px] font-mono tracking-[0.14em] uppercase t-secondary">
          Diagnostic 3D Learning Studio
        </div>

        <h1
          className="text-4xl md:text-6xl font-semibold tracking-[-0.035em] leading-[1.04] t-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          See where your intuition breaks.
        </h1>

        <p className="text-[15.5px] md:text-[16.5px] leading-[1.55] t-secondary max-w-md">
          Predict the outcome, watch your flawed mental model diverge in 3D, break the rules live, and repair understanding.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={dismissHero}
            className="primary-cta rounded-xl px-6 py-3 text-[13.5px] font-semibold flex items-center gap-2 cursor-pointer"
          >
            <span>Enter Studio</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={runJudgeAutoDemo}
            className="instrument-panel rounded-xl px-5 py-3 text-[13.5px] font-medium t-primary flex items-center gap-2 cursor-pointer transition-all hover:-translate-y-[1px]"
          >
            <DemoPlayMark size={14} className="t-ghost" />
            <span>Run 12s Judge Demo</span>
          </button>
        </div>
      </div>

      {/* Bottom Compact 4-Lab Visual Preview Strip + Custom Lab */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 max-w-5xl">
        {builtInLabs.map((lab) => {
          const meta = PREVIEW_META[lab.id];
          return (
            <button
              key={lab.id}
              type="button"
              onClick={() => selectLab(lab.id)}
              className="instrument-panel rounded-2xl p-3.5 text-left transition-all duration-200 hover:-translate-y-1 cursor-pointer group flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] t-muted tabular-nums">{lab.code}</span>
                <span className="font-mono text-[10px] t-reality">{meta?.metric ?? lab.domain}</span>
              </div>
              <div>
                <div
                  className="text-[13px] font-semibold t-primary leading-tight group-hover:translate-x-0.5 transition-transform"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {lab.title}
                </div>
                <div className="text-[10.5px] t-secondary mt-0.5">{meta?.hint ?? lab.domain}</div>
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            dismissHero();
            setCustomLabOpen(true);
          }}
          className="instrument-panel rounded-2xl p-3.5 text-left transition-all duration-200 hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-2.5 border-dashed"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] t-muted">AI</span>
            <Plus className="w-3.5 h-3.5 t-secondary" strokeWidth={1.6} />
          </div>
          <div>
            <div
              className="text-[13px] font-semibold t-primary leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Custom AI Lab
            </div>
            <div className="text-[10.5px] t-secondary mt-0.5">Any STEM paradox</div>
          </div>
        </button>
      </div>
    </div>
  );
}
