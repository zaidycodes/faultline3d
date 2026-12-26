import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { useFaultlineStore } from '../../store/useFaultlineStore';
import { buildInitialTelemetry, getLatestTelemetry, subscribeTelemetry } from '../../store/telemetryBus';
import type { CameraPreset, LiveTelemetry } from '../../types/faultline';
import { GradientDescentLab } from './GradientDescentLab';
import { OrbitalGravityLab } from './OrbitalGravityLab';
import { RecursionStackLab } from './RecursionStackLab';
import { CircuitFlowLab } from './CircuitFlowLab';
import { CustomConceptLab } from './CustomConceptLab';
import { ShockwavePulse } from './ShockwavePulse';

function isOrbitLike(
  value: unknown
): value is { target: THREE.Vector3; update: () => void } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'target' in value &&
    'update' in value &&
    typeof (value as { update?: unknown }).update === 'function'
  );
}

interface CamView {
  pos: [number, number, number];
  target: [number, number, number];
}

function getCameraView(
  labId: string,
  preset: CameraPreset,
  rightPanelOpen: boolean,
  leftPanelOpen: boolean,
  showHero: boolean
): CamView {
  // Cinematic Hero framing: gently offset sculpture right so left editorial title breathes
  if (showHero) {
    return {
      pos: [7.6, 6.2, 8.8],
      target: [-1.45, 0.55, 0],
    };
  }

  const bothOpen = leftPanelOpen && rightPanelOpen;
  // Auto-zoom out (+18% when both panels open, +14% on Orbit when graph open)
  const zoom = bothOpen ? 1.18 : leftPanelOpen && labId === 'orbital-gravity' ? 1.14 : 1.0;

  // Shift target X right when right Mission Panel is open to center object in open space
  const targetX = bothOpen
    ? labId === 'dc-circuit'
      ? 0.65
      : labId === 'orbital-gravity'
        ? 0.85
        : 0.25
    : rightPanelOpen
      ? labId === 'dc-circuit'
        ? 1.55
        : labId === 'orbital-gravity'
          ? 1.45
          : labId === 'recursion-stack'
            ? 0.75
            : 0.8
      : 0;

  const base: CamView =
    labId === 'recursion-stack'
      ? { pos: [10.4, 6.2, 12.8], target: [targetX, 2.55, 0] }
      : labId === 'dc-circuit'
        ? { pos: [targetX, 9.2, 13.4], target: [targetX, 0.2, 0] }
        : labId === 'orbital-gravity'
          ? { pos: [targetX, 9.8, 13.8], target: [targetX, -0.3, 0] }
          : { pos: [7.2, 9.2, 8.2], target: [targetX, 0.9, 0] };

  const scaledPos: [number, number, number] = [
    base.target[0] + (base.pos[0] - base.target[0]) * zoom,
    base.target[1] + (base.pos[1] - base.target[1]) * zoom,
    base.target[2] + (base.pos[2] - base.target[2]) * zoom,
  ];

  if (preset === 'top') {
    return {
      pos: [base.target[0], base.target[1] + 14.5 * zoom, base.target[2] + 0.01],
      target: base.target,
    };
  }
  if (preset === 'side') {
    return {
      pos: [base.target[0] + 14.2 * zoom, base.target[1] + 2.0, base.target[2] + 0.4],
      target: base.target,
    };
  }
  if (preset === 'overview') {
    return {
      pos: [
        base.target[0] + (scaledPos[0] - base.target[0]) * 1.16,
        base.target[1] + (scaledPos[1] - base.target[1]) * 1.16,
        base.target[2] + (scaledPos[2] - base.target[2]) * 1.16,
      ],
      target: base.target,
    };
  }
  return { pos: scaledPos, target: base.target };
}

function CameraRig({
  view,
  triggerKey,
  userDraggingRef,
}: {
  view: CamView;
  triggerKey: string;
  userDraggingRef: React.MutableRefObject<boolean>;
}) {
  const { camera, controls } = useThree();
  const goalPos = useRef(new THREE.Vector3(...view.pos));
  const goalTarget = useRef(new THREE.Vector3(...view.target));
  const lerping = useRef(false);
  const firstMount = useRef(true);

  useEffect(() => {
    goalPos.current.set(...view.pos);
    goalTarget.current.set(...view.target);
    if (firstMount.current) {
      firstMount.current = false;
      camera.position.copy(goalPos.current);
      if (isOrbitLike(controls)) {
        controls.target.copy(goalTarget.current);
        controls.update();
      } else {
        camera.lookAt(goalTarget.current);
      }
      return;
    }
    lerping.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey]);

  useFrame((_, rawDelta) => {
    if (!lerping.current || userDraggingRef.current) {
      if (userDraggingRef.current) lerping.current = false;
      return;
    }
    const alpha = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 6.5);
    camera.position.lerp(goalPos.current, alpha);
    if (isOrbitLike(controls)) {
      controls.target.lerp(goalTarget.current, alpha);
      controls.update();
    } else {
      camera.lookAt(goalTarget.current);
    }
    if (camera.position.distanceTo(goalPos.current) < 0.04) {
      lerping.current = false;
    }
  });

  return null;
}

/** Theme-reactive illuminated studio floor ring (zero harsh wireframe grid). */
function CoordinateStage({ visible, isDark }: { visible: boolean; isDark: boolean }) {
  if (!visible) return null;
  return (
    <group position={[0, -0.06, 0]}>
      {isDark && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[6.6, 96]} />
          <meshStandardMaterial color="#0d0f17" roughness={0.86} metalness={0.18} />
        </mesh>
      )}
      {[2.2, 4.4, 6.55].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
          <ringGeometry args={[r - 0.012, r + 0.012, 96]} />
          <meshBasicMaterial
            color={isDark ? '#E2E8F0' : '#0F172A'}
            transparent
            opacity={isDark ? (i === 2 ? 0.14 : 0.06) : (i === 2 ? 0.1 : 0.05)}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

class CanvasErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--bg-void)] t-primary p-6 text-center">
          <div className="text-xs font-mono t-ghost mb-2">WEBGL STAGE UNAVAILABLE</div>
          <p className="text-xs t-secondary max-w-sm">
            {this.state.message || 'Could not initialize a WebGL rendering context.'}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

const TONE_TEXT: Record<string, string> = {
  cyan: 't-primary',
  crimson: 't-ghost',
  amber: 't-reality',
  emerald: 't-verified',
  neutral: 't-primary',
};

const TONE_DOT: Record<string, string> = {
  cyan: 'bg-[var(--accent-reality)]',
  crimson: 'bg-[var(--accent-ghost)]',
  amber: 'bg-[var(--accent-reality)]',
  emerald: 'bg-[var(--accent-verified)]',
};

export function StageCanvas() {
  const labs = useFaultlineStore((s) => s.labs);
  const activeLabId = useFaultlineStore((s) => s.activeLabId);
  const simParamsMap = useFaultlineStore((s) => s.simParams);
  const selectedOptionId = useFaultlineStore((s) => s.selectedOptionId);
  const hoveredOptionId = useFaultlineStore((s) => s.hoveredOptionId);
  const ghostMode = useFaultlineStore((s) => s.ghostMode);
  const slowMo = useFaultlineStore((s) => s.slowMo);
  const isSimRunning = useFaultlineStore((s) => s.isSimRunning);
  const simRunId = useFaultlineStore((s) => s.simRunId);
  const cameraPreset = useFaultlineStore((s) => s.cameraPreset);
  const cameraPresetVersion = useFaultlineStore((s) => s.cameraPresetVersion);
  const leftPanelOpen = useFaultlineStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useFaultlineStore((s) => s.rightPanelOpen);
  const demoToastActive = useFaultlineStore((s) => Boolean(s.demoToast));
  const theme = useFaultlineStore((s) => s.theme);
  const showHero = useFaultlineStore((s) => s.showHero);

  const isDark = theme === 'obsidian';
  const lab = labs.find((l) => l.id === activeLabId) ?? labs[0];
  const params = simParamsMap[lab.id] ?? {};

  const [telemetry, setTelemetry] = useState<LiveTelemetry>(() => {
    const latest = getLatestTelemetry();
    if (latest.labId === lab.id) return latest;
    return buildInitialTelemetry(lab, params);
  });
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const userDraggingRef = useRef(false);

  useEffect(() => {
    setTelemetry(buildInitialTelemetry(lab, params));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab.id]);

  useEffect(() => {
    return subscribeTelemetry((next) => {
      if (!next.labId || next.labId === useFaultlineStore.getState().activeLabId) {
        setTelemetry(next);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const activeSceneId = showHero ? 'gradient-descent' : lab.id;
  const camView = useMemo(
    () => getCameraView(activeSceneId, cameraPreset, rightPanelOpen, leftPanelOpen, showHero),
    [activeSceneId, cameraPreset, rightPanelOpen, leftPanelOpen, showHero]
  );

  const triggerKey = `${activeSceneId}-${cameraPreset}-${cameraPresetVersion}-${rightPanelOpen ? 'R' : 'F'}-${leftPanelOpen ? 'L' : 'C'}-${showHero ? 'H' : 'S'}`;

  return (
    <div
      className="relative z-0 isolate w-full h-full overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: 'var(--bg-void)' }}
    >
      {/* Volumetric radial studio spotlight behind transparent WebGL canvas */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-300"
        style={{ background: 'var(--bg-spotlight)' }}
      />

      <CanvasErrorBoundary>
        <Canvas
          camera={{ position: camView.pos, fov: 39, near: 0.1, far: 140 }}
          dpr={[1, 2]}
          gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
          onCreated={({ gl }) => {
            cleanupRef.current?.();
            setContextLost(false);
            let active = true;
            const onLost = (e: Event) => {
              e.preventDefault();
              if (active) setContextLost(true);
            };
            const onRestored = () => {
              if (active) setContextLost(false);
            };
            gl.domElement.addEventListener('webglcontextlost', onLost);
            gl.domElement.addEventListener('webglcontextrestored', onRestored);
            cleanupRef.current = () => {
              active = false;
              gl.domElement.removeEventListener('webglcontextlost', onLost);
              gl.domElement.removeEventListener('webglcontextrestored', onRestored);
            };
          }}
        >
          <fog attach="fog" args={[isDark ? '#07080c' : '#f5f4ef', 25, 55]} />

          {/* Procedural Studio Softbox Reflections (zero external HDR network fetches) */}
          <Environment resolution={256} frames={1}>
            <Lightformer
              form="rect"
              intensity={isDark ? 2.2 : 2.6}
              color="#fffdf8"
              position={[0, 10, 2]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[14, 8, 1]}
            />
            <Lightformer
              form="rect"
              intensity={isDark ? 1.5 : 1.4}
              color={isDark ? '#93c5fd' : '#dbeafe'}
              position={[-10, 4, 2]}
              rotation={[0, Math.PI / 2, 0]}
              scale={[8, 6, 1]}
            />
            <Lightformer
              form="rect"
              intensity={isDark ? 1.35 : 1.0}
              color={isDark ? '#fde68a' : '#fef3c7'}
              position={[10, 3, -3]}
              rotation={[0, -Math.PI / 2, 0]}
              scale={[8, 5, 1]}
            />
          </Environment>

          {/* Studio 3-Point Key / Fill / Rim Lighting */}
          <ambientLight intensity={isDark ? 0.58 : 0.78} color={isDark ? '#f4f6fb' : '#ffffff'} />
          <hemisphereLight
            args={isDark ? ['#dbeafe', '#0f172a', 0.55] : ['#ffffff', '#e2e0d8', 0.72]}
          />
          <directionalLight
            position={[9, 13, 8]}
            intensity={isDark ? 1.1 : 1.15}
            color="#fffcf5"
          />
          <directionalLight
            position={[-8, 6, -7]}
            intensity={isDark ? 0.55 : 0.45}
            color={isDark ? '#93c5fd' : '#e0e7ff'}
          />
          <pointLight
            position={[0, 4.5, 0]}
            intensity={isDark ? 0.4 : 0.18}
            color={isDark ? '#f2b84b' : '#2563eb'}
            distance={18}
          />

          <Sparkles
            count={isDark ? 55 : 22}
            scale={12}
            size={isDark ? 1.3 : 1.0}
            speed={0.18}
            opacity={isDark ? 0.24 : 0.14}
            color={isDark ? '#e0e7ff' : '#2563eb'}
          />

          <ShockwavePulse />
          <CoordinateStage visible={activeSceneId !== 'orbital-gravity'} isDark={isDark} />

          {!isDark && activeSceneId !== 'orbital-gravity' && (
            <ContactShadows
              position={[0, -0.05, 0]}
              opacity={0.28}
              scale={15}
              blur={2.2}
              far={8}
              resolution={256}
              color="#1e293b"
            />
          )}

          <CameraRig view={camView} triggerKey={triggerKey} userDraggingRef={userDraggingRef} />

          {(showHero || lab.id === 'gradient-descent') && (
            <GradientDescentLab
              params={showHero ? { learningRate: 0.22, momentum: 0.25, nonConvex: false } : params}
              selectedOptionId={showHero ? null : selectedOptionId}
              hoveredOptionId={showHero ? null : hoveredOptionId}
              ghostMode={showHero ? 'split' : ghostMode}
              slowMo={showHero ? false : slowMo}
              isRunning={showHero ? false : isSimRunning}
              runId={showHero ? 0 : simRunId}
              theme={theme}
            />
          )}
          {!showHero && lab.id === 'orbital-gravity' && (
            <OrbitalGravityLab
              params={params}
              selectedOptionId={selectedOptionId}
              hoveredOptionId={hoveredOptionId}
              ghostMode={ghostMode}
              slowMo={slowMo}
              isRunning={isSimRunning}
              runId={simRunId}
              theme={theme}
            />
          )}
          {!showHero && lab.id === 'recursion-stack' && (
            <RecursionStackLab
              params={params}
              selectedOptionId={selectedOptionId}
              hoveredOptionId={hoveredOptionId}
              ghostMode={ghostMode}
              slowMo={slowMo}
              isRunning={isSimRunning}
              runId={simRunId}
              theme={theme}
            />
          )}
          {!showHero && lab.id === 'dc-circuit' && (
            <CircuitFlowLab
              params={params}
              selectedOptionId={selectedOptionId}
              hoveredOptionId={hoveredOptionId}
              ghostMode={ghostMode}
              slowMo={slowMo}
              isRunning={isSimRunning}
              runId={simRunId}
              theme={theme}
            />
          )}
          {!showHero && lab.isCustom && lab.customVisualizer && (
            <CustomConceptLab
              labId={lab.id}
              config={lab.customVisualizer}
              params={params}
              ghostMode={ghostMode}
              slowMo={slowMo}
              isRunning={isSimRunning}
              theme={theme}
            />
          )}

          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.06}
            autoRotate={showHero}
            autoRotateSpeed={0.55}
            minDistance={4}
            maxDistance={30}
            maxPolarAngle={Math.PI * 0.56}
            onStart={() => {
              userDraggingRef.current = true;
            }}
            onEnd={() => {
              userDraggingRef.current = false;
            }}
          />
        </Canvas>
      </CanvasErrorBoundary>

      {contextLost && (
        <div
          className="absolute inset-0 flex items-center justify-center z-40"
          style={{ backgroundColor: 'var(--modal-backdrop)' }}
        >
          <div className="instrument-panel rounded-2xl px-6 py-4 text-center">
            <div className="text-xs font-mono t-ghost mb-1">WEBGL CONTEXT LOST</div>
            <p className="text-[11px] t-secondary">Restoring stage...</p>
          </div>
        </div>
      )}

      {/* Minimal Liquid-Glass Telemetry Strip (hidden during Hero showcase) */}
      {!showHero && (
        <div
          className={`pointer-events-none fixed z-20 transition-all duration-200 ${
            leftPanelOpen
              ? `${demoToastActive ? 'top-[136px]' : 'top-[62px]'} left-[276px]`
              : 'top-[104px] left-4'
          }`}
        >
          <div className="instrument-panel rounded-xl h-7 px-3 inline-flex items-center gap-2.5 whitespace-nowrap">
            {telemetry.items.slice(0, 3).map((item) => (
              <div key={item.label} className="flex items-center gap-1 whitespace-nowrap shrink-0">
                <span className="text-[9.5px] font-mono t-muted">{item.label}</span>
                <span className={`text-[10.5px] font-mono font-medium tabular-nums ${TONE_TEXT[item.tone ?? 'neutral']}`}>
                  {item.value}
                </span>
              </div>
            ))}
            <span className="w-px h-3 shrink-0" style={{ backgroundColor: 'var(--divider)' }} />
            <span className="inline-flex items-center gap-1.5 text-[9.5px] font-mono tracking-[0.04em] t-secondary whitespace-nowrap">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${TONE_DOT[telemetry.statusTone] ?? 'bg-[var(--accent-reality)]'}`} />
              <span>{telemetry.statusText}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
