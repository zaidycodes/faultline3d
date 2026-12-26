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

const R2 = 4.0;
const ELECTRON_COUNT = 42;
const GHOST_COUNT = 28;
const HALF_W = 2.3;
const HALF_D = 1.45;

function sampleCircuitPoint(
  s: number,
  vNorm: number,
  vDrop1: number,
  out: THREE.Vector3,
  offset = 0
): number {
  const u = ((s % 1) + 1) % 1;
  const hw = HALF_W + offset;
  const hd = HALF_D + offset;
  const highY = 0.42 + vNorm * 0.96;
  const midY = 0.42 + Math.max(0.2, vNorm - vDrop1) * 0.96;
  const lowY = 0.28;

  let x = 0;
  let y = lowY;
  let z = 0;
  let seg = 0;

  if (u < 0.25) {
    const t = u / 0.25;
    x = -hw;
    z = THREE.MathUtils.lerp(hd, -hd, t);
    y = THREE.MathUtils.lerp(lowY, highY, Math.min(1, t * 2.1));
    seg = 0;
  } else if (u < 0.5) {
    const t = (u - 0.25) / 0.25;
    x = THREE.MathUtils.lerp(-hw, hw, t);
    z = -hd;
    y = t < 0.38 ? highY : t > 0.62 ? midY : THREE.MathUtils.lerp(highY, midY, (t - 0.38) / 0.24);
    seg = 1;
  } else if (u < 0.75) {
    const t = (u - 0.5) / 0.25;
    x = hw;
    z = THREE.MathUtils.lerp(-hd, hd, t);
    y = t < 0.34 ? midY : t > 0.66 ? lowY : THREE.MathUtils.lerp(midY, lowY, (t - 0.34) / 0.32);
    seg = 2;
  } else {
    const t = (u - 0.75) / 0.25;
    x = THREE.MathUtils.lerp(hw, -hw, t);
    z = hd;
    y = lowY;
    seg = 3;
  }
  out.set(x, y, z);
  return seg;
}

function makeHelixGeometry(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  turns: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const count = turns * 14;
  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3().crossVectors(dir, up).normalize();
  if (sideA.lengthSq() < 0.01) sideA.set(1, 0, 0);
  const sideB = new THREE.Vector3().crossVectors(dir, sideA).normalize();

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    const ang = t * turns * Math.PI * 2;
    const env = Math.sin(t * Math.PI);
    p.addScaledVector(sideA, Math.cos(ang) * radius * (0.45 + 0.55 * env));
    p.addScaledVector(sideB, Math.sin(ang) * radius * (0.45 + 0.55 * env));
    pts.push(p);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), count, 0.062, 8, false);
}

export function CircuitFlowLab({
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
  const labelBg = isDark ? 'rgba(17, 19, 27, 0.92)' : 'rgba(255, 255, 255, 0.95)';
  const labelText = isDark ? '#F4F3EE' : '#111216';

  const r1 = typeof params.r1 === 'number' ? params.r1 : 16;
  const voltage = typeof params.voltage === 'number' ? params.voltage : 12;
  const openSwitch = params.openSwitch === true;

  const realityInstRef = useRef<THREE.InstancedMesh>(null);
  const ghostInstRef = useRef<THREE.InstancedMesh>(null);
  const switchArmRef = useRef<THREE.Group>(null);
  const r1MatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const r2MatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const [hoveredPart, setHoveredPart] = useState<'battery' | 'r1' | 'r2' | null>(null);
  const [selectedPart, setSelectedPart] = useState<'battery' | 'r1' | 'r2' | null>(null);

  const vNorm = Math.min(1, Math.max(0.18, voltage / 24));
  const totalR = r1 + R2;
  const currentAmps = openSwitch ? 0 : voltage / totalR;
  const vDrop1 = (r1 / totalR) * vNorm;
  const vDrop1Volts = openSwitch ? 0 : currentAmps * r1;
  const vDrop2Volts = openSwitch ? 0 : currentAmps * R2;

  const prevOpenRef = useRef(openSwitch);
  useEffect(() => {
    if (openSwitch && !prevOpenRef.current) {
      emitShockwave({ tone: 'crimson', origin: [0, 0.25, HALF_D], shake: 0.16 });
    }
    prevOpenRef.current = openSwitch;
  }, [openSwitch]);

  const railGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 120; i++) {
      const p = new THREE.Vector3();
      sampleCircuitPoint(i / 120, vNorm, vDrop1, p, 0);
      pts.push(p);
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 140, 0.052, 10, true);
  }, [vNorm, vDrop1]);

  const highY = 0.42 + vNorm * 0.96;
  const midY = 0.42 + Math.max(0.2, vNorm - vDrop1) * 0.96;

  const r1Helix = useMemo(
    () =>
      makeHelixGeometry(
        new THREE.Vector3(-0.78, highY, -HALF_D),
        new THREE.Vector3(0.78, midY, -HALF_D),
        0.21,
        5
      ),
    [highY, midY]
  );

  const r2Helix = useMemo(
    () =>
      makeHelixGeometry(
        new THREE.Vector3(HALF_W, midY, -0.64),
        new THREE.Vector3(HALF_W, 0.28, 0.64),
        0.21,
        4
      ),
    [midY]
  );

  useEffect(() => {
    return () => {
      railGeo.dispose();
      r1Helix.dispose();
      r2Helix.dispose();
    };
  }, [railGeo, r1Helix, r2Helix]);

  const simRef = useRef({
    phase: 0,
    ghostPhase: 0,
    switchAngle: 0,
    elapsed: 0,
  });

  useEffect(() => {
    simRef.current.phase = 0;
    simRef.current.ghostPhase = 0;
    simRef.current.elapsed = 0;
  }, [runId]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * (slowMo ? 0.3 : 1.0);
    const s = simRef.current;
    s.elapsed += dt;

    s.switchAngle = THREE.MathUtils.lerp(s.switchAngle, openSwitch ? 0.95 : 0, Math.min(1, dt * 8));
    if (switchArmRef.current) switchArmRef.current.rotation.z = s.switchAngle;

    const p1 = currentAmps * currentAmps * r1;
    const p2 = currentAmps * currentAmps * R2;
    if (r1MatRef.current) r1MatRef.current.emissiveIntensity = 0.4 + Math.min(2.6, p1 * 0.09);
    if (r2MatRef.current) r2MatRef.current.emissiveIntensity = 0.35 + Math.min(2.2, p2 * 0.09);

    const activeFlow = isRunning ? 1.0 : 0.42;
    const driftSpeed = openSwitch ? 0 : Math.min(0.45, currentAmps * 0.055) * activeFlow;
    s.phase = (s.phase + dt * driftSpeed) % 1;
    s.ghostPhase = (s.ghostPhase + dt * (openSwitch ? 0 : 0.14) * activeFlow) % 1;

    if (realityInstRef.current) {
      for (let i = 0; i < ELECTRON_COUNT; i++) {
        sampleCircuitPoint((i / ELECTRON_COUNT + s.phase) % 1, vNorm, vDrop1, tmpPos, 0);
        dummy.position.copy(tmpPos);
        dummy.scale.setScalar(openSwitch ? 0.075 : 0.088);
        dummy.updateMatrix();
        realityInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      realityInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ghostInstRef.current) {
      ghostInstRef.current.visible = ghostMode === 'split';
      if (ghostMode === 'split') {
        const activeOpt = !isRunning && hoveredOptionId ? hoveredOptionId : selectedOptionId;
        for (let i = 0; i < GHOST_COUNT; i++) {
          let u = (i / GHOST_COUNT + s.ghostPhase) % 1;
          let scale = 0.075;
          if (activeOpt === 'cir-trap-usedup') {
            const base = i / GHOST_COUNT;
            if (base < 0.38) {
              u = (base + s.ghostPhase * 1.45) % 0.38;
              scale = 0.092;
            } else {
              u = 0.38 + ((base - 0.38 + s.ghostPhase * 0.25) % 0.62);
              scale = i % 2 === 0 ? 0.05 : 0.001;
            }
          } else if (activeOpt === 'cir-trap-stop') {
            u = Math.min(0.32, (i / GHOST_COUNT) * 0.3 + Math.sin(s.elapsed * 3 + i) * 0.005);
          } else {
            u = (i / GHOST_COUNT + s.elapsed * 0.22) % 1;
          }
          sampleCircuitPoint(u, vNorm, vDrop1, tmpPos, 0.36);
          dummy.position.set(tmpPos.x, tmpPos.y + 0.08, tmpPos.z);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          ghostInstRef.current.setMatrixAt(i, dummy.matrix);
        }
        ghostInstRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    const powerW = voltage * currentAmps;
    emitTelemetry({
      labId: 'dc-circuit',
      items: [
        { label: 'I (LOOP)', value: `${currentAmps.toFixed(2)} A`, tone: openSwitch ? 'crimson' : 'cyan' },
        { label: 'R1/R2', value: `${r1.toFixed(0)}Ω / 4Ω`, tone: r1 > 12 ? 'amber' : 'neutral' },
        { label: 'POWER', value: `${powerW.toFixed(1)} W`, tone: powerW > 40 ? 'amber' : 'emerald' },
      ],
      statusText: openSwitch
        ? 'OPEN LOOP — FROZEN'
        : `UNIFORM: ${currentAmps.toFixed(2)} A`,
      statusTone: openSwitch ? 'crimson' : r1 > 14 ? 'amber' : 'emerald',
      ghostNote:
        selectedOptionId === 'cir-trap-stop'
          ? 'Ghost: piles up before R1'
          : selectedOptionId === 'cir-trap-unchanged'
            ? 'Ghost: ignores R1 load'
            : 'Ghost: current "used up" after R1',
    });
  });

  return (
    <group position={[0, -0.25, 0]}>
      {/* Anodized Matte PCB Board */}
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[5.8, 0.16, 3.8]} />
        <meshPhysicalMaterial
          color={isDark ? '#141722' : '#e7e5df'}
          roughness={isDark ? 0.42 : 0.48}
          metalness={isDark ? 0.32 : 0.08}
          clearcoat={0.28}
        />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.5, 3.5, 10, 8]} />
        <meshBasicMaterial color={isDark ? '#E2E8F0' : '#334155'} wireframe transparent opacity={isDark ? 0.055 : 0.08} />
      </mesh>

      {/* Voltage-Potential Translucent Curtains */}
      <mesh position={[-1.46, highY / 2, -HALF_D]}>
        <planeGeometry args={[1.66, highY]} />
        <meshBasicMaterial color={realityColor} transparent opacity={isDark ? 0.14 : 0.12} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[1.46, midY / 2, -HALF_D]}>
        <planeGeometry args={[1.66, midY]} />
        <meshBasicMaterial color={isDark ? '#E2E8F0' : '#64748B'} transparent opacity={isDark ? 0.09 : 0.1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Circuit Tube Rail */}
      <mesh geometry={railGeo}>
        <meshPhysicalMaterial
          color={isDark ? '#2c3040' : '#94a3b8'}
          emissive={openSwitch ? ghostColor : isDark ? '#8A7340' : '#2563EB'}
          emissiveIntensity={openSwitch ? 0.42 : isDark ? 0.32 + vNorm * 0.25 : 0.12}
          roughness={0.32}
          metalness={0.58}
          clearcoat={0.5}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Interactive Brushed Metallic Battery */}
      <group
        position={[-HALF_W, 0.72, 0]}
        onPointerOver={() => setHoveredPart('battery')}
        onPointerOut={() => setHoveredPart(null)}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedPart(selectedPart === 'battery' ? null : 'battery');
        }}
      >
        {(hoveredPart === 'battery' || selectedPart === 'battery') && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.68, 0]}>
            <ringGeometry args={[0.68, 0.79, 48]} />
            <meshBasicMaterial color={isDark ? '#F4F3EE' : '#2563EB'} transparent opacity={0.8} side={THREE.DoubleSide} />
          </mesh>
        )}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.42, 0.42, 1.45, 36]} />
          <meshPhysicalMaterial color={isDark ? '#222634' : '#334155'} roughness={0.28} metalness={0.78} clearcoat={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.44, 0.44, 0.34, 36]} />
          <meshPhysicalMaterial color={realityColor} emissive={realityColor} emissiveIntensity={isDark ? 0.45 + vNorm * 0.55 : 0.18} roughness={0.24} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0, -0.78]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.18, 24]} />
          <meshStandardMaterial color={isDark ? '#F4F3EE' : '#e2e8f0'} metalness={0.85} roughness={0.22} />
        </mesh>
        <LabelSprite
          text={
            selectedPart === 'battery'
              ? `EMF ${voltage.toFixed(1)}V · I=${currentAmps.toFixed(2)}A`
              : `BAT ${voltage.toFixed(1)}V`
          }
          position={[0, 0.88, 0]}
          accent={selectedPart === 'battery' || hoveredPart === 'battery' ? realityColor : isDark ? 'rgba(244,243,238,0.28)' : 'rgba(15,23,42,0.2)'}
          bg={labelBg}
          textColor={labelText}
          scale={0.84}
        />
      </group>

      {/* Interactive Glass-Encased Heat-Reactive Resistor R1 */}
      <group
        onPointerOver={() => setHoveredPart('r1')}
        onPointerOut={() => setHoveredPart(null)}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedPart(selectedPart === 'r1' ? null : 'r1');
        }}
      >
        <mesh geometry={r1Helix}>
          <meshPhysicalMaterial
            ref={r1MatRef}
            color={realityColor}
            emissive={isDark ? '#B88228' : '#1D4ED8'}
            emissiveIntensity={0.55}
            roughness={0.24}
            metalness={0.52}
            clearcoat={0.75}
          />
        </mesh>
        <LabelSprite
          text={
            selectedPart === 'r1'
              ? `R1: ΔV=${vDrop1Volts.toFixed(1)}V · ${(currentAmps * currentAmps * r1).toFixed(1)}W`
              : `R1 ${r1.toFixed(0)}Ω · ΔV=${vDrop1Volts.toFixed(1)}V`
          }
          position={[0, (highY + midY) / 2 + 0.52, -HALF_D]}
          accent={selectedPart === 'r1' || hoveredPart === 'r1' ? labelText : realityColor}
          bg={labelBg}
          textColor={selectedPart === 'r1' ? labelText : realityColor}
          scale={0.82}
        />
      </group>

      {/* Interactive Glass-Encased Resistor R2 */}
      <group
        onPointerOver={() => setHoveredPart('r2')}
        onPointerOut={() => setHoveredPart(null)}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedPart(selectedPart === 'r2' ? null : 'r2');
        }}
      >
        <mesh geometry={r2Helix}>
          <meshPhysicalMaterial
            ref={r2MatRef}
            color={isDark ? '#d4b97c' : '#60a5fa'}
            emissive={isDark ? '#967432' : '#2563eb'}
            emissiveIntensity={0.4}
            roughness={0.26}
            metalness={0.5}
            clearcoat={0.75}
          />
        </mesh>
        <LabelSprite
          text={
            selectedPart === 'r2'
              ? `R2: ΔV=${vDrop2Volts.toFixed(1)}V · ${(currentAmps * currentAmps * R2).toFixed(1)}W`
              : `R2 4Ω · ΔV=${vDrop2Volts.toFixed(1)}V`
          }
          position={[HALF_W, midY * 0.5 + 0.52, 0]}
          accent={selectedPart === 'r2' || hoveredPart === 'r2' ? labelText : realityColor}
          bg={labelBg}
          textColor={labelText}
          scale={0.82}
        />
      </group>

      {/* Knife Switch */}
      <group position={[-0.7, 0.28, HALF_D]}>
        <mesh>
          <cylinderGeometry args={[0.09, 0.09, 0.18, 18]} />
          <meshStandardMaterial color={isDark ? '#94a3b8' : '#475569'} metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[1.4, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.18, 18]} />
          <meshStandardMaterial color={isDark ? '#94a3b8' : '#475569'} metalness={0.8} roughness={0.25} />
        </mesh>
        <group ref={switchArmRef}>
          <mesh position={[0.7, 0.06, 0]}>
            <boxGeometry args={[1.42, 0.065, 0.085]} />
            <meshPhysicalMaterial
              color={openSwitch ? ghostColor : verifiedColor}
              emissive={openSwitch ? ghostColor : verifiedColor}
              emissiveIntensity={isDark ? 0.65 : 0.22}
              roughness={0.22}
              clearcoat={0.6}
            />
          </mesh>
        </group>
      </group>

      {/* Uniform Pearlescent Reality Electrons */}
      <instancedMesh ref={realityInstRef} args={[undefined, undefined, ELECTRON_COUNT]}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshPhysicalMaterial
          color={isDark ? '#F8FAFC' : '#2563EB'}
          emissive={isDark ? '#E2E8F0' : '#2563EB'}
          emissiveIntensity={isDark ? 0.72 : 0.35}
          roughness={0.14}
          clearcoat={1}
        />
      </instancedMesh>

      {/* Signal Vermilion Ghost Electrons */}
      <instancedMesh ref={ghostInstRef} args={[undefined, undefined, GHOST_COUNT]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.94} />
      </instancedMesh>
    </group>
  );
}
