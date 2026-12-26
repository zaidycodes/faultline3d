import { ChevronLeft } from 'lucide-react';
import { ConstellationMark } from '../icons/InstrumentIcons';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import type { NodeHealth } from '../../types/faultline';

const HEALTH_STYLE: Record<
  NodeHealth,
  { border: string; bg: string; dot: string; text: string; badge: string; anim: string }
> = {
  untested: {
    border: 'border-white/[0.1]',
    bg: 'bg-[#141418]',
    dot: 'bg-[#5A5A64]',
    text: 'text-[#C8C8D0]',
    badge: 'UNTESTED',
    anim: '',
  },
  fault: {
    border: 'border-[#FF4D2E]',
    bg: 'bg-[#1E1210]',
    dot: 'bg-[#FF4D2E]',
    text: 'text-[#F4F3EE]',
    badge: 'ROOT FAULT',
    anim: 'node-pulse-fault',
  },
  fragile: {
    border: 'border-[#E5B454]',
    bg: 'bg-[#1C1810]',
    dot: 'bg-[#E5B454]',
    text: 'text-[#F4F3EE]',
    badge: 'FRAGILE',
    anim: '',
  },
  repaired: {
    border: 'border-[#34D399]/75',
    bg: 'bg-[#101C17]',
    dot: 'bg-[#34D399]',
    text: 'text-[#F4F3EE]',
    badge: 'VERIFIED',
    anim: '',
  },
};

export function PrerequisiteGraph() {
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);
  const nodeHealth = useFaultlineStore((s) => s.nodeHealthMap[s.activeLabId] ?? {});
  const selectedNodeId = useFaultlineStore((s) => s.selectedNodeId);
  const selectNode = useFaultlineStore((s) => s.selectNode);
  const confidence = useFaultlineStore((s) => s.confidence);
  const diagnosis = useFaultlineStore((s) => s.diagnosis);
  const repairResult = useFaultlineStore((s) => s.repairResult);
  const leftPanelOpen = useFaultlineStore((s) => s.leftPanelOpen);
  const setLeftPanelOpen = useFaultlineStore((s) => s.setLeftPanelOpen);
  const showHero = useFaultlineStore((s) => s.showHero);

  if (showHero) return null;

  const lab = labs.find((l) => l.id === activeLabId) ?? labs[0];
  const faultCount = Object.values(nodeHealth).filter((v) => v === 'fault').length;
  const repairedCount = Object.values(nodeHealth).filter((v) => v === 'repaired').length;

  if (!leftPanelOpen) {
    return (
      <button
        type="button"
        onClick={() => setLeftPanelOpen(true)}
        className={`fixed top-[66px] left-4 z-30 instrument-panel rounded-xl h-8 px-3 flex items-center gap-2 text-[11px] font-mono cursor-pointer transition-all hover:scale-[1.02] ${
          faultCount > 0 ? 'border-[#FF4D2E]/70' : ''
        }`}
      >
        <ConstellationMark
          size={13}
          className={faultCount > 0 ? 'text-[#FF4D2E]' : 'text-[#8E8E98]'}
        />
        <span className="text-[#F4F3EE] font-medium">Knowledge Graph</span>
        <span className="text-[#5A5A64]">·</span>
        <span className="text-[#8E8E98] tabular-nums">{lab.graphNodes.length}</span>
        {faultCount > 0 && (
          <>
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D2E] animate-pulse" />
            <span className="text-[#FF4D2E] font-medium tabular-nums">
              {faultCount} Fault{faultCount > 1 ? 's' : ''}
            </span>
          </>
        )}
        {faultCount === 0 && repairedCount > 0 && (
          <span className="text-[#34D399] tabular-nums">{repairedCount} Verified</span>
        )}
      </button>
    );
  }

  const selectedNode =
    lab.graphNodes.find((n) => n.id === selectedNodeId) ??
    lab.graphNodes.find((n) => nodeHealth[n.id] === 'fault') ??
    lab.graphNodes.find((n) => n.isRootTrap) ??
    lab.graphNodes[0];

  const selectedHealth: NodeHealth = nodeHealth[selectedNode.id] ?? 'untested';
  const activeConf = repairResult?.passed ? repairResult.updatedConfidence : confidence;
  const verifiedAcc = repairResult?.passed
    ? repairResult.repairScore
    : diagnosis
      ? diagnosis.accuracyEstimate
      : null;
  const gap = verifiedAcc !== null ? verifiedAcc - activeConf : 0;

  return (
    <aside className="fixed top-[66px] left-4 bottom-[86px] w-[248px] z-30 instrument-panel rounded-2xl p-3 flex flex-col gap-2.5 overflow-y-auto custom-scroll animate-fade-in">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.07]">
        <div className="flex items-center gap-1.5 text-[#F4F3EE]">
          <ConstellationMark size={13} className="text-[#8E8E98]" />
          <span className="text-[10.5px] font-mono uppercase tracking-[0.08em] font-medium">
            Constellation
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLeftPanelOpen(false)}
          className="px-1.5 py-0.5 rounded bg-[#17171B] border border-white/[0.07] hover:border-white/[0.18] text-[#8E8E98] hover:text-[#F4F3EE] text-[9.5px] font-mono flex items-center gap-0.5 cursor-pointer"
        >
          <ChevronLeft className="w-3 h-3" strokeWidth={1.5} />
          Hide
        </button>
      </div>

      {/* Architectural Node Graph */}
      <div className="relative h-[196px] shrink-0 rounded-md border border-white/[0.08] bg-[#0B0B0D] overflow-hidden">
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
          {lab.graphNodes.flatMap((node) =>
            node.dependsOn.map((depId) => {
              const parent = lab.graphNodes.find((n) => n.id === depId);
              if (!parent) return null;
              const targetHealth = nodeHealth[node.id] ?? 'untested';
              const stroke =
                targetHealth === 'fault'
                  ? '#FF4D2E'
                  : targetHealth === 'repaired'
                    ? '#34D399'
                    : targetHealth === 'fragile'
                      ? '#E5B454'
                      : 'rgba(244,243,238,0.2)';
              return (
                <g key={`${depId}-${node.id}`}>
                  <line
                    x1={parent.x}
                    y1={parent.y}
                    x2={node.x}
                    y2={node.y}
                    stroke={stroke}
                    strokeOpacity={0.28}
                    strokeWidth={0.9}
                  />
                  {targetHealth !== 'untested' && (
                    <line
                      x1={parent.x}
                      y1={parent.y}
                      x2={node.x}
                      y2={node.y}
                      stroke={stroke}
                      strokeWidth={0.9}
                      className="edge-flow"
                    />
                  )}
                </g>
              );
            })
          )}
        </svg>

        {lab.graphNodes.map((node) => {
          const health: NodeHealth = nodeHealth[node.id] ?? 'untested';
          const st = HEALTH_STYLE[health];
          const isSelected = selectedNode.id === node.id;

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => selectNode(node.id)}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-1 rounded border text-left transition-colors cursor-pointer whitespace-nowrap ${st.border} ${st.bg} ${st.anim} ${
                isSelected ? 'ring-1 ring-[#F4F3EE]/70 z-20' : 'hover:border-white/[0.3] z-10'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                <span className={`text-[9px] font-mono font-medium ${st.text}`}>
                  {node.shortLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Node Spec Card */}
      <div className="rounded-md instrument-surface p-2.5 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11.5px] font-medium text-[#F4F3EE] leading-tight">
            {selectedNode.label}
          </span>
          <span
            className="text-[9px] font-mono font-medium shrink-0"
            style={{
              color:
                selectedHealth === 'fault'
                  ? '#FF4D2E'
                  : selectedHealth === 'fragile'
                    ? '#E5B454'
                    : selectedHealth === 'repaired'
                      ? '#34D399'
                      : '#5A5A64',
            }}
          >
            {HEALTH_STYLE[selectedHealth].badge}
          </span>
        </div>
        <p className="text-[10.5px] text-[#8E8E98] leading-snug">{selectedNode.description}</p>
        <div className="text-[10px] font-mono text-[#F4F3EE]/90 border-t border-white/[0.07] pt-1.5 leading-snug">
          {selectedNode.masteryHint}
        </div>
      </div>

      {/* Calibration Readout */}
      <div className="mt-auto rounded-md instrument-surface p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#5A5A64]">
            Calibration
          </span>
          <span
            className="text-[10px] font-mono font-semibold tabular-nums"
            style={{
              color:
                verifiedAcc === null
                  ? '#5A5A64'
                  : gap < -25
                    ? '#FF4D2E'
                    : gap < -10
                      ? '#E5B454'
                      : '#34D399',
            }}
          >
            {verifiedAcc === null ? 'PENDING' : `${gap > 0 ? '+' : ''}${gap}%`}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[9.5px] font-mono">
          <span className="w-12 text-[#8E8E98]">Bet</span>
          <div className="flex-1 h-[3px] bg-white/[0.09]">
            <div className="h-full bg-[#F4F3EE]" style={{ width: `${activeConf}%` }} />
          </div>
          <span className="w-8 text-right text-[#F4F3EE] tabular-nums">{activeConf}%</span>
        </div>
        <div className="flex items-center gap-2 text-[9.5px] font-mono">
          <span className="w-12 text-[#8E8E98]">Verif</span>
          <div className="flex-1 h-[3px] bg-white/[0.09]">
            <div
              className="h-full"
              style={{
                width: `${verifiedAcc ?? 0}%`,
                backgroundColor: verifiedAcc !== null && verifiedAcc < 45 ? '#FF4D2E' : '#34D399',
              }}
            />
          </div>
          <span className="w-8 text-right text-[#F4F3EE] tabular-nums">
            {verifiedAcc !== null ? `${verifiedAcc}%` : '—'}
          </span>
        </div>
      </div>
    </aside>
  );
}
