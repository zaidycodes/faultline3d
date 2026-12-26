import { useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import { formatMathFormula } from '../../utils/formatMath';
import type { LabDefinition } from '../../types/faultline';

export function BreakLabBar() {
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);
  const simParamsMap = useFaultlineStore((s) => s.simParams);
  const stage = useFaultlineStore((s) => s.stage);
  const triggeredMap = useFaultlineStore((s) => s.triggeredExperiments);
  const ghostMode = useFaultlineStore((s) => s.ghostMode);
  const slowMo = useFaultlineStore((s) => s.slowMo);
  const isSimRunning = useFaultlineStore((s) => s.isSimRunning);
  const rightPanelOpen = useFaultlineStore((s) => s.rightPanelOpen);
  const showHero = useFaultlineStore((s) => s.showHero);

  const updateSimParam = useFaultlineStore((s) => s.updateSimParam);
  const setGhostMode = useFaultlineStore((s) => s.setGhostMode);
  const toggleSlowMo = useFaultlineStore((s) => s.toggleSlowMo);
  const replaySim = useFaultlineStore((s) => s.replaySim);

  const [showFormula, setShowFormula] = useState(false);

  if (showHero) return null;

  const lab: LabDefinition = labs.find((l) => l.id === activeLabId) ?? labs[0];
  const simParams = simParamsMap[lab.id] ?? {};
  const triggered = triggeredMap[lab.id] ?? [];

  return (
    <div
      className={`fixed bottom-4 -translate-x-1/2 z-30 pointer-events-none flex flex-col items-center gap-2 transition-all duration-200 ${
        rightPanelOpen
          ? 'left-[calc((100vw-364px)/2)] max-w-[calc(100vw-384px)]'
          : 'left-1/2 max-w-[calc(100vw-32px)]'
      }`}
    >
      {showFormula && (
        <div className="pointer-events-auto instrument-panel rounded-xl px-3.5 py-1.5 text-[11px] font-mono t-primary animate-fade-in whitespace-nowrap">
          {formatMathFormula(lab.physicsEquation)}
        </div>
      )}

      {/* Sleek single-row liquid-glass capsule — zero clipping on 1280px–1920px */}
      <div
        className={`pointer-events-auto instrument-panel rounded-2xl px-2.5 py-2 flex items-center gap-2 max-w-full overflow-x-auto custom-scroll ${
          stage === 'breaklab' ? 'ring-1 ring-[var(--accent-ghost)]/45' : ''
        }`}
      >
        {lab.controls.map((ctrl, idx) => {
          const val = simParams[ctrl.key] ?? ctrl.defaultValue;
          const done = ctrl.experimentId ? triggered.includes(ctrl.experimentId) : false;

          if (ctrl.type === 'toggle') {
            const active = val === true;
            return (
              <div key={ctrl.key} className="flex items-center gap-2 shrink-0">
                {idx > 0 && <span className="w-px h-4 shrink-0" style={{ backgroundColor: 'var(--divider)' }} />}
                <button
                  type="button"
                  onClick={() => updateSimParam(ctrl.key, !active)}
                  className={`shrink-0 whitespace-nowrap h-7 px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF4D2E]/14 border-[#FF4D2E] t-primary'
                      : 'instrument-surface t-primary'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-ghost)'
                        : done
                          ? 'var(--accent-verified)'
                          : 'var(--text-muted)',
                    }}
                  />
                  <span className="text-[10.5px] font-medium whitespace-nowrap">
                    {ctrl.label}
                  </span>
                  <span
                    className={`font-mono text-[9px] font-semibold tracking-[0.04em] px-1.5 py-0.5 rounded-md shrink-0 ${
                      active ? 'bg-[#FF4D2E] text-white' : 'bg-white/[0.08] t-secondary'
                    }`}
                  >
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            );
          }

          const numVal = typeof val === 'number' ? val : Number(ctrl.defaultValue);
          const min = ctrl.min ?? 0;
          const max = ctrl.max ?? 1;
          const pct = Math.max(0, Math.min(100, ((numVal - min) / (max - min)) * 100));
          const isDanger = ctrl.accent === 'crimson' && pct > 72;
          const fillColor = isDanger ? 'var(--accent-ghost)' : 'var(--text-primary)';
          const unitStr = ctrl.unit
            ? ctrl.unit.length > 2
              ? ` ${ctrl.unit}`
              : ctrl.unit
            : '';
          const display =
            ctrl.step && ctrl.step >= 1
              ? `${Math.round(numVal)}${unitStr}`
              : `${numVal.toFixed(2)}${unitStr}`;

          return (
            <div key={ctrl.key} className="flex items-center gap-2 shrink-0">
              {idx > 0 && <span className="w-px h-4 shrink-0" style={{ backgroundColor: 'var(--divider)' }} />}
              <div className="shrink-0 flex flex-col gap-1 min-w-[96px]">
                <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                  <span className="flex items-center gap-1 text-[10px] font-medium t-secondary whitespace-nowrap">
                    {done && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--accent-verified)' }}
                      />
                    )}
                    {ctrl.label}
                  </span>
                  <span
                    className="font-mono text-[10px] font-medium tabular-nums whitespace-nowrap shrink-0"
                    style={{ color: isDanger ? 'var(--accent-ghost)' : 'var(--text-primary)' }}
                  >
                    {display}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={ctrl.step}
                  value={numVal}
                  onChange={(e) => updateSimParam(ctrl.key, parseFloat(e.target.value))}
                  className="studio-slider w-full"
                  style={
                    {
                      '--slider-color': fillColor,
                      background: `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`,
                    } as React.CSSProperties
                  }
                />
              </div>
            </div>
          );
        })}

        <span className="w-px h-4 shrink-0" style={{ backgroundColor: 'var(--divider)' }} />

        {/* Right action group — strictly shrink-0 so Dual-Ghost, 0.3×, Run, f(x) NEVER clip */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setGhostMode(ghostMode === 'split' ? 'reality' : 'split')}
            className={`h-7 px-2 rounded-lg border font-mono text-[9.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              ghostMode === 'split'
                ? 'border-[#FF4D2E]/60 bg-[#FF4D2E]/12 t-primary font-medium'
                : 'instrument-surface t-secondary hover:t-primary'
            }`}
          >
            Dual-Ghost
          </button>
          <button
            type="button"
            onClick={toggleSlowMo}
            className={`h-7 px-1.5 rounded-lg border font-mono text-[9.5px] tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              slowMo
                ? 'border-[#E5B454]/60 bg-[#E5B454]/14 t-reality font-medium'
                : 'instrument-surface t-secondary hover:t-primary'
            }`}
          >
            0.3×
          </button>
          <button
            type="button"
            onClick={replaySim}
            title={isSimRunning ? 'Replay' : 'Run'}
            className="h-7 px-2 rounded-lg instrument-surface t-primary flex items-center gap-1 font-mono text-[9.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {isSimRunning ? (
              <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
            ) : (
              <Play className="w-3 h-3" strokeWidth={1.5} />
            )}
            <span>{isSimRunning ? 'Replay' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            title="Toggle equation"
            className={`h-7 px-1.5 rounded-lg border font-mono text-[9.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showFormula
                ? 'primary-cta border-transparent font-semibold'
                : 'instrument-surface t-secondary hover:t-primary'
            }`}
          >
            f(x)
          </button>
        </div>
      </div>
    </div>
  );
}
