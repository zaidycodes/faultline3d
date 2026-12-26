import { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { TelemetryGridMark } from '../icons/InstrumentIcons';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import type { CalibrationEntry } from '../../types/faultline';

const SAMPLE_GHOST_POINTS: Array<{ x: number; y: number; phase: 'pre' | 'post'; label: string }> = [
  { x: 90, y: 18, phase: 'pre', label: 'Class Pre (GD)' },
  { x: 86, y: 26, phase: 'pre', label: 'Class Pre (Orbit)' },
  { x: 82, y: 34, phase: 'pre', label: 'Class Pre (Circuit)' },
  { x: 84, y: 80, phase: 'post', label: 'Class Post (GD)' },
  { x: 78, y: 88, phase: 'post', label: 'Class Post (Orbit)' },
];

export function EvaluationModal() {
  const isOpen = useFaultlineStore((s) => s.isEvaluationOpen);
  const setOpen = useFaultlineStore((s) => s.setEvaluationOpen);
  const calibrationLog = useFaultlineStore((s) => s.calibrationLog);
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);

  const [tab, setTab] = useState<'telemetry' | 'cohort'>('telemetry');
  const [cohortLabId, setCohortLabId] = useState<string>(activeLabId);
  const [hoveredPinIdx, setHoveredPinIdx] = useState<number | null>(null);

  if (!isOpen) return null;

  const cohortLab = labs.find((l) => l.id === cohortLabId) ?? labs[0];

  const exportJSON = () => {
    const payload = {
      app: 'FAULTLINE 3D',
      exportedAt: new Date().toISOString(),
      totalEvents: calibrationLog.length,
      entries: calibrationLog,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `faultline-session-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const preEntries = calibrationLog.filter((e) => e.phase === 'pre');
  const postEntries = calibrationLog.filter((e) => e.phase === 'post');
  const avgPreGap =
    preEntries.length > 0
      ? Math.round(preEntries.reduce((sum, e) => sum + (e.accuracy - e.confidence), 0) / preEntries.length)
      : null;
  const avgPostGain =
    postEntries.length > 0
      ? Math.round(postEntries.reduce((sum, e) => sum + (e.repairDelta ?? 0), 0) / postEntries.length)
      : null;

  const padLeft = 44;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;
  const w = 500;
  const h = 260;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;
  const toX = (conf: number) => padLeft + (conf / 100) * plotW;
  const toY = (acc: number) => padTop + plotH - (acc / 100) * plotH;

  const plotPoints: Array<{ x: number; y: number; phase: 'pre' | 'post'; label: string; isLive: boolean }> = [
    ...(calibrationLog.length === 0
      ? SAMPLE_GHOST_POINTS.map((p) => ({ ...p, isLive: false }))
      : []),
    ...calibrationLog.map((e: CalibrationEntry) => ({
      x: e.confidence,
      y: e.accuracy,
      phase: e.phase,
      label: `${e.labTitle} (${e.phase.toUpperCase()})`,
      isLive: true,
    })),
  ];

  const isTelemetryTab = tab === 'telemetry';
  const isCohortTab = tab === 'cohort';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md p-4"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
    >
      <div className="instrument-panel rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <TelemetryGridMark size={16} className="text-[#F4F3EE]" />
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#F4F3EE]">
                Evaluation & Cohort Telemetry
              </h2>
              <p className="text-[10.5px] font-mono text-[#8E8E98]">
                Calibration Scatter · Fault Repair Log · N = 128 Simulated Cohort
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-7 h-7 rounded border border-white/[0.08] bg-[#17171B] text-[#8E8E98] hover:text-[#F4F3EE] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 flex-wrap bg-[#0B0B0D]/60">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('telemetry')}
              className={`px-3 py-1.5 rounded-xl text-[10.5px] font-mono border cursor-pointer transition-colors ${
                isTelemetryTab
                  ? 'primary-cta border-transparent font-semibold'
                  : 'instrument-surface t-secondary hover:t-primary'
              }`}
            >
              My Telemetry ({calibrationLog.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('cohort')}
              className={`px-3 py-1.5 rounded-xl text-[10.5px] font-mono border cursor-pointer transition-colors ${
                isCohortTab
                  ? 'primary-cta border-transparent font-semibold'
                  : 'instrument-surface t-secondary hover:t-primary'
              }`}
            >
              Educator Cohort (N=128)
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={exportJSON}
              className="px-2.5 py-1 rounded-md text-[10px] font-mono border border-white/[0.1] bg-[#17171B] text-[#F4F3EE] hover:border-white/[0.25] flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3 h-3" strokeWidth={1.5} />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1 rounded-md text-[10px] font-mono border border-white/[0.1] bg-[#17171B] text-[#8E8E98] hover:text-[#F4F3EE] flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3 h-3" strokeWidth={1.5} />
              Print
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-5">
          {isTelemetryTab ? (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-md instrument-surface p-3">
                  <div className="text-[9.5px] font-mono text-[#5A5A64]">ATTEMPTS</div>
                  <div className="text-xl font-mono font-semibold text-[#F4F3EE] mt-1 tabular-nums">
                    {calibrationLog.length}
                  </div>
                </div>
                <div className="rounded-md instrument-surface p-3">
                  <div className="text-[9.5px] font-mono text-[#5A5A64]">AVG PRE-GAP</div>
                  <div
                    className="text-xl font-mono font-semibold mt-1 tabular-nums"
                    style={{ color: avgPreGap !== null && avgPreGap < -20 ? '#FF4D2E' : '#E5B454' }}
                  >
                    {avgPreGap !== null ? `${avgPreGap > 0 ? '+' : ''}${avgPreGap}%` : '—'}
                  </div>
                </div>
                <div className="rounded-md instrument-surface p-3">
                  <div className="text-[9.5px] font-mono text-[#5A5A64]">AVG GAIN</div>
                  <div className="text-xl font-mono font-semibold text-[#34D399] mt-1 tabular-nums">
                    {avgPostGain !== null ? `+${avgPostGain}%` : '—'}
                  </div>
                </div>
                <div className="rounded-md instrument-surface p-3">
                  <div className="text-[9.5px] font-mono text-[#5A5A64]">HEALED</div>
                  <div className="text-xl font-mono font-semibold text-[#F4F3EE] mt-1 tabular-nums">
                    {postEntries.length}
                  </div>
                </div>
              </div>

              <div className="rounded-md bg-[#0B0B0D] border border-white/[0.08] p-4">
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <div>
                    <h3 className="text-[12.5px] font-semibold text-[#F4F3EE]">
                      Calibration Scatter
                    </h3>
                    <p className="text-[10px] font-mono text-[#8E8E98]">
                      X: Stated Confidence % · Y: Verified Accuracy %
                      {calibrationLog.length === 0 ? ' (reference baseline until first bet)' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[9.5px] font-mono">
                    <span className="flex items-center gap-1.5 text-[#8E8E98]">
                      <span className="w-2 h-2 rounded-full bg-[#FF4D2E]" />
                      PRE
                    </span>
                    <span className="flex items-center gap-1.5 text-[#8E8E98]">
                      <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                      POST
                    </span>
                  </div>
                </div>

                <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[700px] h-auto mx-auto">
                  <polygon
                    points={`${toX(0)},${toY(100)} ${toX(100)},${toY(100)} ${toX(0)},${toY(0)}`}
                    fill="rgba(229,180,84,0.04)"
                  />
                  <polygon
                    points={`${toX(0)},${toY(0)} ${toX(100)},${toY(100)} ${toX(100)},${toY(0)}`}
                    fill="rgba(255,77,46,0.065)"
                  />
                  <line
                    x1={toX(0)}
                    y1={toY(0)}
                    x2={toX(100)}
                    y2={toY(100)}
                    stroke="rgba(52,211,153,0.4)"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />

                  {[0, 25, 50, 75, 100].map((v) => (
                    <g key={v}>
                      <line x1={toX(v)} y1={toY(0)} x2={toX(v)} y2={toY(100)} stroke="rgba(255,255,255,0.06)" />
                      <line x1={toX(0)} y1={toY(v)} x2={toX(100)} y2={toY(v)} stroke="rgba(255,255,255,0.06)" />
                      <text x={toX(v)} y={toY(0) + 16} textAnchor="middle" fill="#5A5A64" fontSize="9" fontFamily="IBM Plex Mono">
                        {v}%
                      </text>
                      <text x={toX(0) - 9} y={toY(v) + 3} textAnchor="end" fill="#5A5A64" fontSize="9" fontFamily="IBM Plex Mono">
                        {v}%
                      </text>
                    </g>
                  ))}

                  <text x={toX(4)} y={toY(93)} fill="#E5B454" fontSize="8" fontFamily="IBM Plex Mono" opacity="0.8">
                    UNDERCONFIDENT
                  </text>
                  <text x={toX(96)} y={toY(6)} textAnchor="end" fill="#FF4D2E" fontSize="8" fontFamily="IBM Plex Mono" opacity="0.82">
                    ILLUSION OF COMPETENCE
                  </text>

                  {(() => {
                    const clusterCount = new Map<string, number>();
                    return plotPoints.map((pt, i) => {
                      const bucket = `${Math.round(pt.x / 5)}_${Math.round(pt.y / 5)}`;
                      const occ = clusterCount.get(bucket) ?? 0;
                      clusterCount.set(bucket, occ + 1);
                      const angle = occ * 1.15;
                      const spread = occ === 0 ? 0 : 12 + Math.floor((occ - 1) / 3) * 8;
                      const cx = Math.max(padLeft + 8, Math.min(w - padRight - 8, toX(pt.x) + Math.cos(angle) * spread));
                      const cy = Math.max(padTop + 8, Math.min(h - padBottom - 8, toY(pt.y) - Math.sin(angle) * spread));
                      const isHovered = hoveredPinIdx === i;
                      return (
                        <g
                          key={i}
                          opacity={pt.isLive ? 1 : 0.6}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPinIdx(i)}
                          onMouseLeave={() => setHoveredPinIdx(null)}
                        >
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isHovered ? 10 : 8}
                            fill={pt.phase === 'post' ? '#34D399' : '#FF4D2E'}
                            stroke={isHovered ? '#F4F3EE' : '#08080A'}
                            strokeWidth="1.5"
                          />
                          <text
                            x={cx}
                            y={cy + 3}
                            textAnchor="middle"
                            fill="#08080A"
                            fontSize="8"
                            fontWeight="600"
                            fontFamily="IBM Plex Mono"
                          >
                            {i + 1}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </svg>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 justify-center">
                  {plotPoints.map((pt, i) => (
                    <span
                      key={i}
                      onMouseEnter={() => setHoveredPinIdx(i)}
                      onMouseLeave={() => setHoveredPinIdx(null)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9.5px] font-mono border cursor-pointer tabular-nums ${
                        hoveredPinIdx === i
                          ? 'bg-[#222228] border-white/[0.3] text-[#F4F3EE]'
                          : 'bg-[#17171B] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[8px] font-semibold text-[#08080A]"
                        style={{ backgroundColor: pt.phase === 'post' ? '#34D399' : '#FF4D2E' }}
                      >
                        {i + 1}
                      </span>
                      <span>{pt.label}</span>
                      <span className="text-[#5A5A64]">({pt.x}%, {pt.y}%)</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-white/[0.08] overflow-hidden">
                <div className="px-4 py-2 bg-[#17171B] border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                  Repair Log
                </div>
                {calibrationLog.length === 0 ? (
                  <div className="p-5 text-center text-[11.5px] text-[#8E8E98]">
                    No live predictions yet. Lock a hypothesis or run AUTO-DEMO.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="text-[9.5px] font-mono uppercase text-[#5A5A64] border-b border-white/[0.08] bg-[#0B0B0D]">
                        <th className="py-2 px-3">Lab</th>
                        <th className="py-2 px-3">Phase</th>
                        <th className="py-2 px-3">Concept</th>
                        <th className="py-2 px-3">Conf</th>
                        <th className="py-2 px-3">Acc</th>
                        <th className="py-2 px-3">Bluff</th>
                        <th className="py-2 px-3">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="text-[11px] divide-y divide-white/[0.06]">
                      {calibrationLog.map((row) => (
                        <tr key={row.id} className="hover:bg-white/[0.02]">
                          <td className="py-2 px-3 text-[#F4F3EE] font-medium">{row.labTitle}</td>
                          <td className="py-2 px-3">
                            <span
                              className="text-[9.5px] font-mono font-semibold"
                              style={{ color: row.phase === 'post' ? '#34D399' : '#FF4D2E' }}
                            >
                              {row.phase.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#8E8E98]">{row.misconceptionTitle}</td>
                          <td className="py-2 px-3 font-mono text-[#E5B454] tabular-nums">{row.confidence}%</td>
                          <td className="py-2 px-3 font-mono text-[#F4F3EE] tabular-nums">{row.accuracy}%</td>
                          <td className="py-2 px-3 font-mono text-[#8E8E98] tabular-nums">{row.bluffScore}%</td>
                          <td className="py-2 px-3 font-mono font-medium text-[#34D399] tabular-nums">
                            {row.repairDelta ? `+${row.repairDelta}% Gain` : `${row.accuracy - row.confidence}% Gap`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {labs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setCohortLabId(l.id)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-mono border cursor-pointer transition-colors ${
                        cohortLab.id === l.id
                          ? 'primary-cta border-transparent font-semibold'
                          : 'instrument-surface t-secondary hover:t-primary'
                      }`}
                  >
                    {l.code} {l.shortTitle}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-md instrument-surface p-3.5">
                  <div className="text-[9.5px] font-mono text-[#5A5A64]">COHORT SAMPLE</div>
                  <div className="text-2xl font-mono font-semibold text-[#F4F3EE] mt-1 tabular-nums">
                    N = {cohortLab.cohortSummary.students}
                  </div>
                  <div className="text-[10.5px] text-[#8E8E98] mt-0.5">Undergrad STEM (Simulated)</div>
                </div>
                <div className="rounded-md border border-[#FF4D2E]/40 bg-[#FF4D2E]/[0.07] p-3.5">
                  <div className="text-[9.5px] font-mono text-[#FF4D2E]">PRE-INTERVENTION GAP</div>
                  <div className="text-2xl font-mono font-semibold text-[#FF4D2E] mt-1 tabular-nums">
                    {cohortLab.cohortSummary.preGapPct}%
                  </div>
                  <div className="text-[10.5px] text-[#8E8E98] mt-0.5">Avg Illusion of Competence Gap</div>
                </div>
                <div className="rounded-md border border-[#34D399]/40 bg-[#34D399]/[0.07] p-3.5">
                  <div className="text-[9.5px] font-mono text-[#34D399]">POST-FAULTLINE GAP</div>
                  <div className="text-2xl font-mono font-semibold text-[#34D399] mt-1 tabular-nums">
                    {cohortLab.cohortSummary.postGapPct}%
                  </div>
                  <div className="text-[10.5px] text-[#8E8E98] mt-0.5 tabular-nums">
                    +{Math.abs(cohortLab.cohortSummary.preGapPct - cohortLab.cohortSummary.postGapPct)}% Calibration Shift
                  </div>
                </div>
              </div>

              <div className="rounded-md bg-[#0B0B0D] border border-white/[0.08] p-4 flex flex-col gap-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8E8E98]">
                  Prerequisite Node Fracture Rates
                </div>
                {cohortLab.cohortSummary.nodeFaults.map((nf) => (
                  <div key={nf.nodeId} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#F4F3EE] font-medium">{nf.nodeLabel}</span>
                      <div className="flex items-center gap-3 font-mono text-[10px] tabular-nums">
                        <span className="text-[#FF4D2E]">{nf.faultRatePct}% fault</span>
                        <span className="text-[#E5B454]">{nf.avgConfidenceWhenWrong}% conf</span>
                        <span className="text-[#34D399]">{nf.repairedRatePct}% repaired</span>
                      </div>
                    </div>
                    <div className="h-[5px] bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full bg-[#FF4D2E]"
                        style={{ width: `${nf.faultRatePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-md instrument-surface p-4 border-l-2 border-l-[#E5B454]">
                <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#E5B454] mb-1">
                  Next Lecture Priority Brief
                </div>
                <p className="text-[12px] text-[#F4F3EE] leading-relaxed">
                  {cohortLab.cohortSummary.lecturePriority}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
