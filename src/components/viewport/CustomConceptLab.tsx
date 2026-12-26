import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LabelSprite } from './LabelSprite';
import { emitTelemetry } from '../../store/telemetryBus';
import type { CustomVisualizerConfig, GhostViewMode, SimParams } from '../../types/faultline';

interface Props {
  labId: string;
  config: CustomVisualizerConfig;
  params: SimParams;
  ghostMode: GhostViewMode;
  slowMo: boolean;
  isRunning: boolean;
  theme: 'obsidian' | 'daylight';
}

const NODE_COUNT = 16;

function clampMetric(value: number, isProb: boolean | undefined, unit: string | undefined): string {
  if (isProb) {
    // Normalize 0..1 floats or raw percentages strictly into 0%..100% — never "1.4"
    const pct = value >= 0 && value <= 1 ? value * 100 : Math.min(100, Math.max(0, value));
    return `${pct.toFixed(1)}%`;
  }
  const rounded = Math.abs(value) >= 10 ? value.toFixed(1) : value.toFixed(2);
  return unit ? `${rounded}${unit === '%' ? '%' : ` ${unit}`}` : rounded;
}

export function CustomConceptLab({ labId, config, params, ghostMode, slowMo, isRunning, theme }: Props) {
  const isDark = theme === 'obsidian';
  const realityColor = isDark ? '#F2B84B' : '#2563EB';
  const ghostColor = isDark ? '#FF4D2E' : '#E63928';
  const labelBg = isDark ? 'rgba(17, 19, 27, 0.92)' : 'rgba(255, 255, 255, 0.95)';
  const ghostBg = isDark ? 'rgba(28, 12, 10, 0.94)' : 'rgba(255, 245, 245, 0.96)';
  const labelText = isDark ? '#F4F3EE' : '#111216';

  const paramA = typeof params.paramA === 'number' ? params.paramA : 1.0;
  const paramB = typeof params.paramB === 'number' ? params.paramB : 0.5;
  const breakRule = params.breakRule === true;

  const arch =
    config.visualArchetype ??
    (config.mode === 'bars'
      ? 'comparison-bars'
      : config.mode === 'flow'
        ? 'network-nodes'
        : config.mode === 'orbit'
          ? 'equilibrium-basin'
          : 'spacetime-waves');

  const isMonty = /monty|door|switch/i.test(`${config.lawName} ${config.equation} ${config.realityLabel ?? ''}`);
  const isRelativity = /lorentz|twin|relativ|time/i.test(`${config.lawName} ${config.equation} ${config.realityLabel ?? ''}`);

  // Compute physically/mathematically valid domain readouts (zero unbound multipliers!)
  let realityRatio = 0.67;
  let ghostRatio = 0.5;
  let liveRealityLabel = config.realityLabel ?? 'Reality';
  let liveGhostLabel = config.ghostLabel ?? 'Naive Model';
  let hudALabel = config.primaryMetricLabel;
  let hudBLabel = config.secondaryMetricLabel;
  let hudAVal = clampMetric(paramA, config.primaryIsProbability, config.primaryUnit);
  let hudBVal = clampMetric(paramB, config.secondaryIsProbability, config.secondaryUnit);

  if (isMonty) {
    const doors = Math.max(3, Math.min(20, Math.round(paramA)));
    const pSwitch = breakRule ? 0.5 : (doors - 1) / doors;
    const pStay = breakRule ? 0.5 : 1 / doors;
    realityRatio = pSwitch;
    ghostRatio = 0.5;
    liveRealityLabel = `Switch: ${(pSwitch * 100).toFixed(1)}%`;
    liveGhostLabel = breakRule ? `Stay: ${(pStay * 100).toFixed(1)}%` : '50/50 Illusion';
    hudALabel = 'SWITCH WIN';
    hudBLabel = 'STAY WIN';
    hudAVal = `${(pSwitch * 100).toFixed(1)}%`;
    hudBVal = `${(pStay * 100).toFixed(1)}%`;
  } else if (isRelativity) {
    const beta = Math.max(0.1, Math.min(0.99, paramA));
    const distLy = Math.max(1, Math.min(20, paramB));
    const earthYr = (2 * distLy) / beta;
    const gammaInv = Math.sqrt(Math.max(0.01, 1 - beta * beta));
    const shipYr = breakRule ? earthYr : earthYr * gammaInv;
    realityRatio = Math.min(1, earthYr / 40);
    ghostRatio = Math.min(1, shipYr / 40);
    liveRealityLabel = `Earth: ${earthYr.toFixed(1)} yr`;
    liveGhostLabel = `Ship: ${shipYr.toFixed(1)} yr`;
    hudALabel = 'EARTH TIME';
    hudBLabel = 'SHIP TIME';
    hudAVal = `${earthYr.toFixed(1)} yr`;
    hudBVal = `${shipYr.toFixed(1)} yr`;
  } else if (config.primaryIsProbability) {
    const p = Math.max(0, Math.min(1, paramA > 1 ? paramA / 100 : paramA));
    realityRatio = breakRule ? 0.5 : p;
    ghostRatio = 0.5;
  }

  const realBarRef = useRef<THREE.Mesh>(null);
  const ghostBarRef = useRef<THREE.Mesh>(null);
  const waveGroupRef = useRef<THREE.Mesh>(null);
  const clockARef = useRef<THREE.Mesh>(null);
  const clockBRef = useRef<THREE.Mesh>(null);
  const nodesRef = useRef<THREE.InstancedMesh>(null);
  const orbARef = useRef<THREE.Mesh>(null);
  const orbBRef = useRef<THREE.Mesh>(null);
  const tRef = useRef(0);

  const waveGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(7.0, 5.2, 36, 28);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const basinGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(3.4, 1.2, 2.2, 48, 12, true);
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      waveGeo.dispose();
      basinGeo.dispose();
    };
  }, [waveGeo, basinGeo]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * (slowMo ? 0.3 : 1.0);
    tRef.current += dt * (isRunning ? 1.0 : 0.55);
    const t = tRef.current;

    if (arch === 'comparison-bars') {
      const targetRH = 0.6 + realityRatio * 3.8;
      const targetGH = 0.6 + ghostRatio * 3.8;
      if (realBarRef.current) {
        realBarRef.current.scale.y = THREE.MathUtils.lerp(realBarRef.current.scale.y, targetRH, Math.min(1, dt * 8));
        realBarRef.current.position.y = realBarRef.current.scale.y / 2;
      }
      if (ghostBarRef.current) {
        ghostBarRef.current.visible = ghostMode === 'split';
        ghostBarRef.current.scale.y = THREE.MathUtils.lerp(ghostBarRef.current.scale.y, targetGH, Math.min(1, dt * 8));
        ghostBarRef.current.position.y = ghostBarRef.current.scale.y / 2;
      }
    } else if (arch === 'spacetime-waves') {
      const pos = waveGeo.attributes.position;
      const amp = breakRule ? 0.16 : 0.35 + Math.min(0.6, paramA * 0.45);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        const y = Math.sin(r * 1.45 - t * 2.1) * amp * Math.exp(-r * 0.14);
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      waveGeo.computeVertexNormals();
      if (clockARef.current) clockARef.current.rotation.z = -t * 1.6;
      if (clockBRef.current) {
        const rate = isRelativity && !breakRule ? Math.sqrt(Math.max(0.05, 1 - Math.min(0.99, paramA) ** 2)) : 1;
        clockBRef.current.rotation.z = -t * 1.6 * rate;
      }
    } else if (arch === 'network-nodes' && nodesRef.current) {
      for (let i = 0; i < NODE_COUNT; i++) {
        const ang = (i / NODE_COUNT) * Math.PI * 2;
        const radius = breakRule ? 2.85 : 1.7 + Math.sin(t + i) * 0.18;
        dummy.position.set(
          Math.cos(ang + t * 0.25) * radius,
          1.2 + Math.sin(t * 1.2 + i * 0.8) * 0.48,
          Math.sin(ang + t * 0.25) * radius
        );
        dummy.scale.setScalar(i === 0 ? 0.34 : 0.16);
        dummy.rotation.set(t * 0.4, t * 0.6, 0);
        dummy.updateMatrix();
        nodesRef.current.setMatrixAt(i, dummy.matrix);
      }
      nodesRef.current.instanceMatrix.needsUpdate = true;
    } else if (arch === 'equilibrium-basin') {
      const sway = breakRule ? 1.85 : 0.75;
      if (orbARef.current) {
        orbARef.current.position.set(Math.sin(t * 1.1) * sway, 1.3 + Math.abs(Math.sin(t * 1.1)) * 0.85, Math.cos(t * 1.1) * 0.9);
      }
      if (orbBRef.current) {
        orbBRef.current.visible = ghostMode === 'split';
        orbBRef.current.position.set(-Math.sin(t * 0.6) * 0.6, 1.2, 0.3);
      }
    }

    emitTelemetry({
      labId,
      items: [
        { label: hudALabel, value: hudAVal, tone: breakRule ? 'crimson' : 'cyan' },
        { label: hudBLabel, value: hudBVal, tone: 'neutral' },
      ],
      statusText: breakRule ? config.breakLabel : config.stableLabel,
      statusTone: breakRule ? 'crimson' : 'emerald',
      ghostNote: liveGhostLabel,
    });
  });

  return (
    <group position={[0, 0, 0]}>
      {/* ARCHETYPE 1: Satin Physical Comparison Bars (Probability / Statistics / Paradoxes) */}
      {arch === 'comparison-bars' && (
        <group position={[0, 0, 0]}>
          <mesh position={[0, 0.02, 0]} receiveShadow>
            <boxGeometry args={[5.4, 0.06, 2.8]} />
            <meshPhysicalMaterial color={isDark ? '#151822' : '#e2e8f0'} roughness={0.4} metalness={isDark ? 0.25 : 0.06} />
          </mesh>

          <mesh ref={realBarRef} position={[-1.15, 1.2, 0]} castShadow>
            <boxGeometry args={[1.25, 1, 1.25]} />
            <meshPhysicalMaterial color={realityColor} roughness={0.24} metalness={0.2} clearcoat={0.65} />
          </mesh>
          <LabelSprite
            text={liveRealityLabel}
            position={[-1.15, 0.9 + realityRatio * 3.8, 0]}
            accent={realityColor}
            bg={labelBg}
            textColor={labelText}
            scale={0.9}
          />

          <mesh ref={ghostBarRef} position={[1.15, 1.0, 0]}>
            <boxGeometry args={[1.25, 1, 1.25]} />
            <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.9} />
          </mesh>
          {ghostMode === 'split' && (
            <LabelSprite
              text={liveGhostLabel}
              position={[1.15, 0.9 + ghostRatio * 3.8, 0]}
              accent={ghostColor}
              bg={ghostBg}
              textColor={ghostColor}
              scale={0.9}
            />
          )}
        </group>
      )}

      {/* ARCHETYPE 2: Spacetime Waves & Synchronized Clocks (Relativity / Waves) */}
      {arch === 'spacetime-waves' && (
        <group position={[0, 0.4, 0]}>
          <mesh ref={waveGroupRef} geometry={waveGeo} position={[0, 0.25, 0]}>
            <meshBasicMaterial
              color={breakRule ? ghostColor : isDark ? '#94a3b8' : '#475569'}
              wireframe
              transparent
              opacity={isDark ? 0.34 : 0.28}
            />
          </mesh>

          <group position={[-1.8, 1.65, 0]}>
            <mesh>
              <torusGeometry args={[0.82, 0.042, 16, 64]} />
              <meshPhysicalMaterial color={isDark ? '#F4F3EE' : '#334155'} roughness={0.26} metalness={0.45} clearcoat={0.6} />
            </mesh>
            <mesh ref={clockARef}>
              <boxGeometry args={[0.06, 0.68, 0.04]} />
              <meshStandardMaterial color={realityColor} emissive={realityColor} emissiveIntensity={isDark ? 0.45 : 0.2} />
            </mesh>
            <LabelSprite
              text={liveRealityLabel}
              position={[0, 1.25, 0]}
              accent={realityColor}
              bg={labelBg}
              textColor={labelText}
              scale={0.86}
            />
          </group>

          {ghostMode === 'split' && (
            <group position={[1.8, 1.65, 0]}>
              <mesh>
                <torusGeometry args={[0.82, 0.04, 16, 64]} />
                <meshBasicMaterial color={ghostColor} wireframe />
              </mesh>
              <mesh ref={clockBRef}>
                <boxGeometry args={[0.06, 0.68, 0.04]} />
                <meshStandardMaterial color={ghostColor} emissive={ghostColor} emissiveIntensity={isDark ? 0.5 : 0.2} />
              </mesh>
              <LabelSprite
                text={liveGhostLabel}
                position={[0, 1.25, 0]}
                accent={ghostColor}
                bg={ghostBg}
                textColor={ghostColor}
                scale={0.86}
              />
            </group>
          )}
        </group>
      )}

      {/* ARCHETYPE 3: Interconnected Node Constellation (CS / Memory / Systems) */}
      {arch === 'network-nodes' && (
        <group>
          <mesh position={[0, 1.2, 0]}>
            <octahedronGeometry args={[0.55, 1]} />
            <meshPhysicalMaterial color={isDark ? '#F4F3EE' : '#2563EB'} emissive={realityColor} emissiveIntensity={isDark ? 0.42 : 0.2} roughness={0.22} clearcoat={0.8} />
          </mesh>
          <instancedMesh ref={nodesRef} args={[undefined, undefined, NODE_COUNT]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshPhysicalMaterial
              color={breakRule ? ghostColor : isDark ? '#2a2f40' : '#94a3b8'}
              emissive={breakRule ? ghostColor : realityColor}
              emissiveIntensity={isDark ? 0.3 : 0.14}
              roughness={0.3}
              clearcoat={0.55}
            />
          </instancedMesh>
          <LabelSprite
            text={liveRealityLabel}
            position={[-1.4, 2.55, 0]}
            accent={realityColor}
            bg={labelBg}
            textColor={labelText}
            scale={0.85}
          />
          {ghostMode === 'split' && (
            <LabelSprite
              text={liveGhostLabel}
              position={[1.5, 2.55, 0]}
              accent={ghostColor}
              bg={ghostBg}
              textColor={ghostColor}
              scale={0.85}
            />
          )}
        </group>
      )}

      {/* ARCHETYPE 4: Equilibrium Basin (Physics / Economics / Feedback) */}
      {arch === 'equilibrium-basin' && (
        <group>
          <mesh geometry={basinGeo} position={[0, 1.1, 0]}>
            <meshStandardMaterial color={isDark ? '#334155' : '#64748b'} wireframe roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
          <mesh ref={orbARef}>
            <sphereGeometry args={[0.3, 32, 32]} />
            <meshPhysicalMaterial color={isDark ? '#F4F3EE' : '#2563EB'} emissive={realityColor} emissiveIntensity={isDark ? 0.65 : 0.22} roughness={0.18} clearcoat={1} />
          </mesh>
          <mesh ref={orbBRef}>
            <icosahedronGeometry args={[0.32, 1]} />
            <meshBasicMaterial color={ghostColor} wireframe />
          </mesh>
          <LabelSprite
            text={liveRealityLabel}
            position={[-1.5, 2.8, 0]}
            accent={realityColor}
            bg={labelBg}
            textColor={labelText}
            scale={0.85}
          />
          {ghostMode === 'split' && (
            <LabelSprite
              text={liveGhostLabel}
              position={[1.5, 2.8, 0]}
              accent={ghostColor}
              bg={ghostBg}
              textColor={ghostColor}
              scale={0.85}
            />
          )}
        </group>
      )}
    </group>
  );
}
