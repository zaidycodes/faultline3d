import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LabelSprite } from './LabelSprite';
import { emitShockwave, emitTelemetry } from '../../store/telemetryBus';
import type { GhostViewMode, SimParams } from '../../types/faultline';

interface Props {
  params: SimParams;
  selectedOptionId: string | null;
  hoveredOptionId: string | null;
  ghostMode: GhostViewMode;
  slowMo: boolean;
  isRunning: boolean;
  runId: number;
  theme: 'obsidian' | 'daylight';
}

const MAX_SAFE_FRAMES = 9;
const POOL_SIZE = 18;
const FRAME_H = 0.34;
const FRAME_GAP = 0.1;
const STEP_Y = FRAME_H + FRAME_GAP;
const BASE_Y = 0.35;
const LIMIT_Y = BASE_Y + MAX_SAFE_FRAMES * STEP_Y + 0.12;
const SHARD_COUNT = 28;

function makeLabelTexture(text: string, sub: string, accent: string, isDark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isDark ? 'rgba(17, 19, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(0, 0, 320, 80);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 316, 76);
    ctx.fillStyle = accent;
    ctx.font = '600 25px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 18, 30);
    ctx.fillStyle = isDark ? '#9ca3b5' : '#5a5f6d';
    ctx.font = '400 17px "IBM Plex Mono", monospace';
    ctx.fillText(sub, 18, 57);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function RecursionStackLab({
  params,
  selectedOptionId,
  hoveredOptionId,
  ghostMode,
  slowMo,
  isRunning,
  runId,
  theme,
}: Props) {
  const isDark = theme === 'obsidian';
  const realityColor = isDark ? '#F2B84B' : '#2563EB';
  const ghostColor = isDark ? '#FF4D2E' : '#E63928';
  const verifiedColor = isDark ? '#34D399' : '#059669';
  const labelBg = isDark ? 'rgba(17, 19, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)';

  const baseCaseRemoved = params.baseCaseRemoved === true;
  const depthN = typeof params.depthN === 'number' ? Math.round(params.depthN) : 8;
  const memoization = params.memoization === true;
  const [inspectedFrame, setInspectedFrame] = useState<number | null>(null);

  const realityFrameRefs = useRef<Array<THREE.Group | null>>([]);
  const ghostFrameRefs = useRef<Array<THREE.Group | null>>([]);
  const limitRingRef = useRef<THREE.Mesh>(null);
  const pulseOrbRef = useRef<THREE.Mesh>(null);
  const shardRef = useRef<THREE.InstancedMesh>(null);

  const labelTextures = useMemo(() => {
    return Array.from({ length: POOL_SIZE }, (_, idx) => {
      const nVal = depthN - idx;
      const isNeg = nVal <= 0;
      const accent = isNeg ? ghostColor : memoization && idx % 2 === 1 ? verifiedColor : isDark ? '#F4F3EE' : '#111216';
      const addr = `0x${(0x4f00 + idx * 0x20).toString(16).toUpperCase()}`;
      const txt = memoization && !isNeg && idx > 0 ? `fact(${nVal}) HIT` : `fact(${nVal})`;
      return makeLabelTexture(txt, isNeg ? 'NO BASE CASE!' : `mem ${addr}`, accent, isDark);
    });
  }, [depthN, memoization, isDark, ghostColor, verifiedColor]);

  useEffect(() => {
    return () => {
      labelTextures.forEach((t) => t.dispose());
    };
  }, [labelTextures]);

  const ghostTextures = useMemo(() => {
    return Array.from({ length: 8 }, (_, idx) =>
      makeLabelTexture(
        selectedOptionId === 'rec-trap-o1' ? 'LOOP SLOT O(1)' : `ghost(${Math.max(0, 6 - idx)})`,
        selectedOptionId === 'rec-trap-o1' ? '1 recycled frame' : 'auto-stops at 0?',
        ghostColor,
        isDark
      )
    );
  }, [selectedOptionId, ghostColor, isDark]);

  useEffect(() => {
    return () => {
      ghostTextures.forEach((t) => t.dispose());
    };
  }, [ghostTextures]);

  const simRef = useRef({
    elapsed: 0,
    activeCount: 4,
    phase: 'push' as 'push' | 'unwind' | 'overflow',
    pushTimer: 0,
    overflowTriggered: false,
    shards: Array.from({ length: SHARD_COUNT }, () => ({
      x: 0,
      y: LIMIT_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    })),
  });

  const dummyObj = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const s = simRef.current;
    s.elapsed = 0;
    s.activeCount = isRunning ? 1 : Math.min(4, depthN);
    s.phase = 'push';
    s.pushTimer = 0;
    s.overflowTriggered = false;
    for (const sh of s.shards) sh.life = 0;
  }, [runId, baseCaseRemoved, depthN, memoization, isRunning, selectedOptionId]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * (slowMo ? 0.3 : 1.0);
    const s = simRef.current;
    s.elapsed += dt;

    const rX = ghostMode === 'split' ? -1.85 : 0;

    if (isRunning) {
      s.pushTimer += dt;
      const cadence = baseCaseRemoved ? 0.24 : 0.32;
      if (s.phase === 'push' && s.pushTimer >= cadence) {
        s.pushTimer = 0;
        s.activeCount += 1;
        if (s.activeCount > MAX_SAFE_FRAMES && (baseCaseRemoved || depthN > MAX_SAFE_FRAMES)) {
          s.phase = 'overflow';
          if (!s.overflowTriggered) {
            s.overflowTriggered = true;
            emitShockwave({ tone: 'crimson', origin: [rX, LIMIT_Y, 0], shake: 0.28 });
            for (const sh of s.shards) {
              const ang = Math.random() * Math.PI * 2;
              sh.x = Math.cos(ang) * 1.4;
              sh.y = LIMIT_Y;
              sh.z = Math.sin(ang) * 1.0;
              sh.vx = Math.cos(ang) * (2.2 + Math.random() * 2.5);
              sh.vy = 1.6 + Math.random() * 3.0;
              sh.vz = Math.sin(ang) * (2.2 + Math.random() * 2.5);
              sh.life = 1;
            }
          }
        } else if (!baseCaseRemoved && s.activeCount >= Math.min(depthN, MAX_SAFE_FRAMES)) {
          s.phase = 'unwind';
        }
      } else if (s.phase === 'overflow' && s.pushTimer >= 0.26 && s.activeCount < 14) {
        s.pushTimer = 0;
        s.activeCount += 1;
      } else if (s.phase === 'unwind' && s.pushTimer >= 0.38) {
        s.pushTimer = 0;
        if (s.activeCount > 1) s.activeCount -= 1;
        else s.phase = 'push';
      }
    }

    // Position Reality Stack Frames (with unstable tilting above MAX_SAFE_FRAMES!)
    for (let i = 0; i < POOL_SIZE; i++) {
      const grp = realityFrameRefs.current[i];
      if (!grp) continue;
      const visible = i < s.activeCount;
      grp.visible = visible;
      if (visible) {
        const targetY = BASE_Y + i * STEP_Y;
        const isOver = i >= MAX_SAFE_FRAMES;
        const tilt = isOver ? Math.sin(s.elapsed * 8 + i) * 0.08 + (i - MAX_SAFE_FRAMES + 1) * 0.045 : 0;
        const wobble = isOver ? Math.sin(s.elapsed * 18 + i) * 0.09 : 0;
        grp.position.set(rX + wobble, targetY, 0);
        grp.rotation.z = tilt;
      }
    }

    if (pulseOrbRef.current) {
      const showPulse = s.phase === 'unwind' && isRunning;
      pulseOrbRef.current.visible = showPulse;
      if (showPulse) {
        pulseOrbRef.current.position.set(rX + 1.2, BASE_Y + (s.activeCount - 1) * STEP_Y, 0);
      }
    }

    if (limitRingRef.current) {
      const isCrit = s.phase === 'overflow';
      limitRingRef.current.rotation.z = isCrit ? Math.sin(s.elapsed * 22) * 0.06 : 0;
      const mat = limitRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isCrit ? 0.6 + Math.abs(Math.sin(s.elapsed * 14)) * 0.4 : 0.85;
    }

    const activeOpt = !isRunning && hoveredOptionId ? hoveredOptionId : selectedOptionId;
    const ghostLimit =
      activeOpt === 'rec-trap-o1'
        ? 1
        : activeOpt === 'rec-trap-nan'
          ? 0
          : Math.min(6, Math.max(1, Math.min(s.activeCount, 6)));

    for (let i = 0; i < 8; i++) {
      const grp = ghostFrameRefs.current[i];
      if (!grp) continue;
      grp.visible = ghostMode === 'split' && i < ghostLimit;
      if (grp.visible) {
        grp.position.set(1.85, BASE_Y + i * STEP_Y, 0);
      }
    }

    if (shardRef.current) {
      let anyAlive = false;
      for (let i = 0; i < SHARD_COUNT; i++) {
        const sh = s.shards[i];
        if (sh.life > 0) {
          anyAlive = true;
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.z += sh.vz * dt;
          sh.vy -= 5.8 * dt;
          sh.life = Math.max(0, sh.life - dt * 0.62);
          dummyObj.position.set(rX + sh.x, sh.y, sh.z);
          dummyObj.rotation.set(s.elapsed * 5 + i, s.elapsed * 4, i);
          dummyObj.scale.setScalar(sh.life * 0.16);
        } else {
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.setScalar(0);
        }
        dummyObj.updateMatrix();
        shardRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      shardRef.current.visible = anyAlive;
      shardRef.current.instanceMatrix.needsUpdate = true;
    }

    const memPct = Math.round((s.activeCount / MAX_SAFE_FRAMES) * 100);
    emitTelemetry({
      labId: 'recursion-stack',
      items: [
        { label: 'FRAMES', value: `${s.activeCount} / ${MAX_SAFE_FRAMES}`, tone: s.phase === 'overflow' ? 'crimson' : 'cyan' },
        { label: 'STACK', value: `${Math.min(999, memPct)}%`, tone: memPct >= 100 ? 'crimson' : memPct >= 75 ? 'amber' : 'emerald' },
        { label: 'N', value: String(depthN), tone: 'neutral' },
      ],
      statusText:
        s.phase === 'overflow'
          ? 'STACK OVERFLOW — O(∞)!'
          : s.phase === 'unwind'
            ? memoization
              ? 'UNWINDING WITH MEMO HIT'
              : 'UNWINDING LIFO FRAMES'
            : !isRunning
              ? 'CHAMBER READY'
              : baseCaseRemoved
                ? 'PUSHING UNBOUNDED FRAMES'
                : 'PUSHING CALL FRAMES',
      statusTone: s.phase === 'overflow' ? 'crimson' : s.phase === 'unwind' ? 'emerald' : 'cyan',
      ghostNote:
        selectedOptionId === 'rec-trap-o1'
          ? 'Ghost: 1 reused O(1) slot'
          : selectedOptionId === 'rec-trap-nan'
            ? 'Ghost: aborts immediately'
            : 'Ghost: stops magically at n=0',
    });
  });

  const chamberX = ghostMode === 'split' ? -1.85 : 0;

  return (
    <group position={[0, 0, 0]}>
      {/* Memory Chamber */}
      <group position={[chamberX, 0, 0]}>
        <mesh position={[0, BASE_Y - 0.28, 0]}>
          <boxGeometry args={[2.8, 0.16, 1.9]} />
          <meshPhysicalMaterial
            color={isDark ? '#181a24' : '#e2e8f0'}
            roughness={0.32}
            metalness={isDark ? 0.35 : 0.12}
            clearcoat={0.5}
          />
        </mesh>

        {[
          [-1.3, -0.88],
          [1.3, -0.88],
          [-1.3, 0.88],
          [1.3, 0.88],
        ].map(([cx, cz], idx) => (
          <mesh key={idx} position={[cx, LIMIT_Y / 2, cz]}>
            <cylinderGeometry args={[0.024, 0.024, LIMIT_Y + 0.2, 12]} />
            <meshBasicMaterial color={isDark ? '#E2E8F0' : '#475569'} transparent opacity={isDark ? 0.22 : 0.26} />
          </mesh>
        ))}

        <mesh position={[0, LIMIT_Y / 2, 0]}>
          <boxGeometry args={[2.6, LIMIT_Y + 0.1, 1.76]} />
          <meshPhysicalMaterial
            color={isDark ? '#e2e8f0' : '#ffffff'}
            transparent
            opacity={isDark ? 0.045 : 0.16}
            roughness={0.12}
            clearcoat={0.8}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={limitRingRef} position={[0, LIMIT_Y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.65, 0.045, 14, 64]} />
          <meshBasicMaterial color={ghostColor} transparent opacity={0.9} />
        </mesh>
        <LabelSprite
          text={`MAX STACK (${MAX_SAFE_FRAMES})`}
          position={[0, LIMIT_Y + 0.52, 0]}
          accent={ghostColor}
          bg={isDark ? 'rgba(26, 12, 10, 0.94)' : 'rgba(255, 245, 245, 0.95)'}
          textColor={ghostColor}
          scale={0.88}
        />
      </group>

      {/* Frosted-Glass Reality Stack Frame Pool */}
      {Array.from({ length: POOL_SIZE }, (_, i) => {
        const isOver = i >= MAX_SAFE_FRAMES;
        return (
          <group
            key={`r-${i}`}
            ref={(el) => {
              realityFrameRefs.current[i] = el;
            }}
            visible={false}
            onPointerOver={(e) => {
              e.stopPropagation();
              setInspectedFrame(i);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setInspectedFrame(null);
              document.body.style.cursor = 'auto';
            }}
          >
            <mesh>
              <boxGeometry args={[2.25, FRAME_H, 1.35]} />
              <meshPhysicalMaterial
                color={isOver ? (isDark ? '#3a140e' : '#fecaca') : inspectedFrame === i ? (isDark ? '#2a261c' : '#dbeafe') : isDark ? '#1d202b' : '#f1f5f9'}
                emissive={inspectedFrame === i ? realityColor : isOver ? ghostColor : isDark ? '#1e293b' : '#cbd5e1'}
                emissiveIntensity={isOver ? 0.55 : inspectedFrame === i ? 0.45 : isDark ? 0.2 : 0.06}
                roughness={0.15}
                metalness={0.08}
                clearcoat={0.85}
                transparent
                opacity={isDark ? 0.92 : 0.9}
              />
            </mesh>
            {inspectedFrame === i && (
              <LabelSprite
                text={`n=${depthN - i} · 0x${(0x4f00 + i * 0x20).toString(16).toUpperCase()}`}
                position={[2.0, 0.05, 0]}
                accent={realityColor}
                bg={labelBg}
                textColor={realityColor}
                scale={0.82}
              />
            )}
            <mesh position={[0, 0, 0.69]}>
              <planeGeometry args={[2.0, FRAME_H * 0.86]} />
              <meshBasicMaterial map={labelTextures[i]} transparent />
            </mesh>
            <mesh position={[0, 0, -0.69]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[2.0, FRAME_H * 0.86]} />
              <meshBasicMaterial map={labelTextures[i]} transparent />
            </mesh>
          </group>
        );
      })}

      <mesh ref={pulseOrbRef} visible={false}>
        <sphereGeometry args={[0.16, 20, 20]} />
        <meshBasicMaterial color={realityColor} />
      </mesh>

      <instancedMesh ref={shardRef} visible={false} args={[undefined, undefined, SHARD_COUNT]}>
        <tetrahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={ghostColor} transparent opacity={0.92} />
      </instancedMesh>

      {/* Ghost Tower */}
      {ghostMode === 'split' && (
        <mesh position={[1.85, BASE_Y - 0.28, 0]}>
          <boxGeometry args={[2.5, 0.14, 1.7]} />
          <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.32} />
        </mesh>
      )}
      {Array.from({ length: 8 }, (_, i) => (
        <group
          key={`g-${i}`}
          ref={(el) => {
            ghostFrameRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh>
            <boxGeometry args={[2.1, FRAME_H, 1.25]} />
            <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.86} />
          </mesh>
          <mesh position={[0, 0, 0.64]}>
            <planeGeometry args={[1.85, FRAME_H * 0.82]} />
            <meshBasicMaterial map={ghostTextures[i]} transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
