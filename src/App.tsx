import { X } from 'lucide-react';
import { TopBar } from './components/layout/TopBar';
import { PrerequisiteGraph } from './components/graph/PrerequisiteGraph';
import { StageCanvas } from './components/viewport/StageCanvas';
import { DiagnosticConsole } from './components/console/DiagnosticConsole';
import { BreakLabBar } from './components/viewport/BreakLabBar';
import { EvaluationModal } from './components/analytics/EvaluationModal';
import { CustomLabModal } from './components/modals/CustomLabModal';
import { HeroOverlay } from './components/hero/HeroOverlay';
import { useFaultlineStore } from './store/useFaultlineStore';

const TOAST_ACCENT: Record<string, string> = {
  cyan: 'var(--accent-reality)',
  crimson: 'var(--accent-ghost)',
  amber: 'var(--accent-reality)',
  emerald: 'var(--accent-verified)',
};

export default function App() {
  const demoToast = useFaultlineStore((s) => s.demoToast);
  const stopDemo = useFaultlineStore((s) => s.stopDemo);
  const rightPanelOpen = useFaultlineStore((s) => s.rightPanelOpen);
  const leftPanelOpen = useFaultlineStore((s) => s.leftPanelOpen);
  const showHero = useFaultlineStore((s) => s.showHero);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden t-primary transition-colors duration-300"
      style={{ backgroundColor: 'var(--bg-void)' }}
    >
      {/* Full-Bleed Dual-Theme 3D Studio Stage (live behind Hero & Studio) */}
      <StageCanvas />

      {/* Flagship Interactive 3D Hero Landing Overlay */}
      <HeroOverlay visible={showHero} />

      {/* Liquid-Glass Floating Top Bar */}
      <TopBar />

      {/* Collapsible Knowledge Constellation (collapsed by default) */}
      <PrerequisiteGraph />

      {/* Floating Right Mission Card */}
      <DiagnosticConsole />

      {/* Centered Single-Row Liquid-Glass BreakLab Dock */}
      <BreakLabBar />

      {/* Compact Auto-Demo Toast — cleanly centered between left HUD/Graph and right Mission Card */}
      {demoToast && !showHero && (
        <div
          className={`fixed top-[66px] -translate-x-1/2 z-40 instrument-panel rounded-2xl px-3.5 py-2 max-w-[360px] min-w-[250px] animate-fade-in ${
            rightPanelOpen
              ? leftPanelOpen
                ? 'left-[calc(272px+(100vw-636px)/2)] w-[min(360px,calc(100vw-668px))]'
                : 'left-[calc((100vw-364px)/2)] w-[min(360px,calc(100vw-580px))]'
              : 'left-1/2 w-[min(360px,90vw)]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-[9.5px] font-semibold tracking-[0.06em] whitespace-nowrap"
                  style={{ color: TOAST_ACCENT[demoToast.tone] ?? 'var(--accent-reality)' }}
                >
                  {demoToast.badge}
                </span>
                <span className="text-[11.5px] font-medium t-primary truncate">
                  {demoToast.title}
                </span>
              </div>
              <p className="text-[10.5px] t-secondary mt-0.5 leading-snug line-clamp-2">
                {demoToast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={stopDemo}
              className="t-muted hover:t-primary p-0.5 cursor-pointer shrink-0"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
          <div className="mt-1.5 h-[2px] rounded-full overflow-hidden" style={{ backgroundColor: 'var(--divider)' }}>
            <div
              className="h-full transition-all duration-500"
              style={{
                width: `${(demoToast.step / demoToast.total) * 100}%`,
                backgroundColor: TOAST_ACCENT[demoToast.tone] ?? 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      <EvaluationModal />
      <CustomLabModal />
    </div>
  );
}
