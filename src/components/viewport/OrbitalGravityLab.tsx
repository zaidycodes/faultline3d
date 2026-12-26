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

const TRAIL_BEADS = 80;
const ORBIT_R = 3.2;
const WELL_SIZE = 11.4;
const WELL_SEGS = 48;

export function OrbitalGravityLab({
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
  const labelBg = isDark ? 'rgba(17, 19, 27, 0.92)' : 'rgba(255, 255, 255, 0.95)';
  const labelText = isDark ? '#F4F3EE' : '#111216';

  const gravityExp = typeof params.gravityExp === 'number' ? params.gravityExp : 2.0;
  const launchVel = typeof params.launchVel === 'number' ? params.launchVel : 1.0;
  const cutGravity = params.cutGravity === true;
  const [inspectSat, setInspectSat] = useState(false);

  const realityCraftRef = useRef<THREE.Group>(null);
  const ghostGroupRef = useRef<THREE.Group>(null);
  const planetRef = useRef<THREE.Mesh>(null);
  const velArrowRef = useRef<THREE.ArrowHelper>(null);
  const gravArrowRef = useRef<THREE.ArrowHelper>(null);
  const realityBeadsRef = useRef<THREE.InstancedMesh>(null);
  const ghostBeadsRef = useRef<THREE.InstancedMesh>(null);

  const wellGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(WELL_SIZE, WELL_SIZE, WELL_SEGS, WELL_SEGS);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  useEffect(() => {
    const pos = wellGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colRim = new THREE.Color(isDark ? '#272a36' : '#cbd5e1');
    const colMid = new THREE.Color(isDark ? '#5a6073' : '#94a3b8');
    const colDeep = new THREE.Color(realityColor);
    const colCut = new THREE.Color(ghostColor);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const depth = cutGravity
        ? 0
        : -3.2 / Math.pow(r * 0.52 + 0.85, Math.max(0.75, gravityExp * 0.58));
      pos.setY(i, depth);

      if (cutGravity) {
        tmp.copy(colCut);
      } else {
        const t = Math.min(1, Math.abs(depth) / 3.0);
        tmp.lerpColors(t < 0.5 ? colRim : colMid, t < 0.5 ? colMid : colDeep, t < 0.5 ? t * 2 : (t - 0.5) * 2);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    pos.needsUpdate = true;
    wellGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    wellGeo.computeVertexNormals();
  }, [wellGeo, gravityExp, cutGravity, isDark, realityColor, ghostColor]);

  useEffect(() => {
    return () => {
      wellGeo.dispose();
    };
  }, [wellGeo]);

  const velArrow = useMemo(
    () => new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(), 1, 0xf4f3ee, 0.32, 0.18),
    []
  );
  const gravArrow = useMemo(
    () => new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(), 1, 0xe5b454, 0.32, 0.18),
    []
  );

  useEffect(() => {
    velArrow.setColor(new THREE.Color(isDark ? '#F4F3EE' : '#111216'));
    gravArrow.setColor(new THREE.Color(realityColor));
  }, [isDark, realityColor, velArrow, gravArrow]);

  useEffect(() => {
    return () => {
      velArrow.dispose();
      gravArrow.dispose();
    };
  }, [velArrow, gravArrow]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);

  const simRef = useRef({
    rx: ORBIT_R,
    rz: 0,
    rvx: 0,
    rvz: -1.85,
    angle: 0,
    crashed: false,
    escaped: false,
    elapsed: 0,
    rTrail: [] as Array<[number, number, number]>,
    gTrail: [] as Array<[number, number, number]>,
    shockFired: false,
  });

  useEffect(() => {
    const s = simRef.current;
    const muBase = 1.85 * 1.85 * ORBIT_R;
    const vCirc = Math.sqrt(muBase / ORBIT_R) * launchVel;
    s.rx = ORBIT_R;
    s.rz = 0;
    s.rvx = 0;
    s.rvz = -vCirc;
    s.angle = 0;
    s.crashed = false;
    s.escaped = false;
    s.elapsed = 0;
    s.rTrail = [];
    s.gTrail = [];
    s.shockFired = false;
  }, [runId, launchVel, gravityExp, selectedOptionId]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * (slowMo ? 0.3 : 1.0);
    const s = simRef.current;
    s.elapsed += dt;

    if (planetRef.current) {
      planetRef.current.rotation.y += dt * 0.26;
    }

    const mu = 1.85 * 1.85 * Math.pow(ORBIT_R, gravityExp - 1);

    if (isRunning && !s.crashed && !s.escaped) {
      const subSteps = 6;
      const h = dt / subSteps;
      for (let i = 0; i < subSteps; i++) {
        const r = Math.hypot(s.rx, s.rz);
        if (r < 0.92) {
          s.crashed = true;
          if (!s.shockFired) {
            s.shockFired = true;
            emitShockwave({ tone: 'crimson', origin: [0, 0.2, 0], shake: 0.28 });
          }
          break;
        }
        if (r > 7.4) {
          s.escaped = true;
          if (!s.shockFired) {
            s.shockFired = true;
            emitShockwave({ tone: 'crimson', origin: [s.rx * 0.6, 0.2, s.rz * 0.6], shake: 0.14 });
          }
          break;
        }
        if (!cutGravity) {
          const accMag = -mu / Math.pow(r, gravityExp);
          s.rvx += accMag * (s.rx / r) * h;
          s.rvz += accMag * (s.rz / r) * h;
        }
        s.rx += s.rvx * h;
        s.rz += s.rvz * h;
      }
      s.angle += dt * (1.85 / ORBIT_R) * launchVel;
    } else if (!isRunning) {
      const previewAngle = s.elapsed * 0.52;
      s.rx = Math.cos(previewAngle) * ORBIT_R;
      s.rz = -Math.sin(previewAngle) * ORBIT_R;
      s.rvx = -Math.sin(previewAngle) * 1.85;
      s.rvz = -Math.cos(previewAngle) * 1.85;
    }

    const craftY = 0.4;
    if (realityCraftRef.current) {
      realityCraftRef.current.position.set(s.rx, craftY, s.rz);
      realityCraftRef.current.rotation.y = Math.atan2(-s.rvx, -s.rvz);
    }

    const speed = Math.hypot(s.rvx, s.rvz);
    if (velArrowRef.current && speed > 0.05) {
      velArrowRef.current.position.set(s.rx, craftY, s.rz);
      tmpVec.set(s.rvx / speed, 0, s.rvz / speed);
      velArrowRef.current.setDirection(tmpVec);
      velArrowRef.current.setLength(Math.min(2.2, speed * 0.78), 0.32, 0.18);
    }

    const dist = Math.hypot(s.rx, s.rz);
    if (gravArrowRef.current) {
      gravArrowRef.current.visible = !cutGravity && dist > 0.25;
      if (!cutGravity && dist > 0.25) {
        gravArrowRef.current.position.set(s.rx, craftY, s.rz);
        tmpVec.set(-s.rx / dist, 0, -s.rz / dist);
        gravArrowRef.current.setDirection(tmpVec);
        const fLen = THREE.MathUtils.clamp((mu / Math.pow(dist, gravityExp)) * 1.05, 0.4, 2.2);
        gravArrowRef.current.setLength(fLen, 0.32, 0.18);
      }
    }

    // Crimson Ghost
    let gx = s.rx;
    let gz = s.rz;
    if (isRunning) {
      if (selectedOptionId === 'orb-trap-drop') {
        gx = Math.max(0.95, ORBIT_R - s.elapsed * 1.3);
        gz = 0;
      } else if (selectedOptionId === 'orb-trap-stop') {
        gx = ORBIT_R;
        gz = 0;
      } else {
        gx = Math.cos(s.angle) * ORBIT_R;
        gz = -Math.sin(s.angle) * ORBIT_R;
      }
    } else {
      gx = Math.cos(s.elapsed * 0.52) * ORBIT_R;
      gz = -Math.sin(s.elapsed * 0.52) * ORBIT_R;
    }

    if (ghostGroupRef.current) {
      ghostGroupRef.current.visible = ghostMode === 'split';
      ghostGroupRef.current.position.set(gx, craftY + 0.16, gz);
      ghostGroupRef.current.rotation.y = s.elapsed * 1.5;
    }

    // Breadcrumb trails
    if (isRunning) {
      const lastR = s.rTrail[s.rTrail.length - 1];
      if (!lastR || Math.hypot(s.rx - lastR[0], s.rz - lastR[2]) > 0.22) {
        s.rTrail.push([s.rx, craftY, s.rz]);
        if (s.rTrail.length > TRAIL_BEADS) s.rTrail.shift();
      }
      if (ghostMode === 'split') {
        const lastG = s.gTrail[s.gTrail.length - 1];
        if (!lastG || Math.hypot(gx - lastG[0], gz - lastG[2]) > 0.22) {
          s.gTrail.push([gx, craftY + 0.16, gz]);
          if (s.gTrail.length > TRAIL_BEADS) s.gTrail.shift();
        }
      }
    }

    if (realityBeadsRef.current) {
      realityBeadsRef.current.visible = s.rTrail.length > 0;
      for (let i = 0; i < TRAIL_BEADS; i++) {
        const pt = s.rTrail[i];
        if (pt) {
          dummy.position.set(pt[0], pt[1], pt[2]);
          dummy.scale.setScalar(0.068 * (0.4 + (i / Math.max(1, s.rTrail.length)) * 0.6));
        } else {
          dummy.position.set(0, -100, 0);
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        realityBeadsRef.current.setMatrixAt(i, dummy.matrix);
      }
      realityBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ghostBeadsRef.current) {
      ghostBeadsRef.current.visible = ghostMode === 'split' && s.gTrail.length > 0;
      for (let i = 0; i < TRAIL_BEADS; i++) {
        const pt = s.gTrail[i];
        if (pt && ghostMode === 'split') {
          dummy.position.set(pt[0], pt[1], pt[2]);
          dummy.scale.setScalar(0.062 * (0.4 + (i / Math.max(1, s.gTrail.length)) * 0.6));
        } else {
          dummy.position.set(0, -100, 0);
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        ghostBeadsRef.current.setMatrixAt(i, dummy.matrix);
      }
      ghostBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    const rNorm = dist / ORBIT_R;
    emitTelemetry({
      labId: 'orbital-gravity',
      items: [
        { label: 'LAW', value: cutGravity ? 'OFF (0G)' : `1/r^${gravityExp.toFixed(2)}`, tone: cutGravity ? 'crimson' : Math.abs(gravityExp - 2) > 0.4 ? 'amber' : 'cyan' },
        { label: 'r/r₀', value: rNorm.toFixed(2), tone: 'neutral' },
        { label: 'v', value: speed.toFixed(2), tone: 'cyan' },
      ],
      statusText: !isRunning
        ? 'PREVIEW ORBIT — READY'
        : s.crashed
          ? 'SPIRAL IMPACT!'
          : s.escaped
            ? cutGravity
              ? 'TANGENT ESCAPE (INERTIA)'
              : 'GRAVITY ESCAPE'
            : cutGravity
              ? 'GRAVITY CUT — TANGENT!'
              : Math.abs(gravityExp - 2) > 0.45
                ? 'UNSTABLE NON-KEPLER ORBIT'
                : 'CONTINUOUS FREE-FALL',
      statusTone: s.crashed || cutGravity || s.escaped ? 'crimson' : Math.abs(gravityExp - 2) > 0.45 ? 'amber' : 'cyan',
      ghostNote:
        selectedOptionId === 'orb-trap-drop'
          ? 'Ghost: drops vertically'
          : selectedOptionId === 'orb-trap-stop'
            ? 'Ghost: freezes motionless'
            : 'Ghost: keeps circling in 0G',
    });
  });

  return (
    <group position={[0, -0.2, 0]}>
      {/* Luminous Spacetime Gravity Well Wireframe */}
      <mesh geometry={wellGeo} position={[0, -0.25, 0]}>
        <meshBasicMaterial
          vertexColors
          wireframe
          transparent
          opacity={cutGravity ? 0.25 : 0.34}
        />
      </mesh>

      {/* Circular reference orbit */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.38, 0]}>
        <ringGeometry args={[ORBIT_R - 0.028, ORBIT_R + 0.028, 96]} />
        <meshBasicMaterial color={isDark ? '#E2E8F0' : '#0F172A'} transparent opacity={isDark ? 0.2 : 0.14} side={THREE.DoubleSide} />
      </mesh>

      {/* Satin Ceramic Planet Core + Atmospheric Fresnel Corona */}
      <group>
        <mesh ref={planetRef}>
          <sphereGeometry args={[0.92, 48, 48]} />
          <meshPhysicalMaterial
            color={isDark ? '#272936' : '#f1f5f9'}
            emissive={cutGravity ? ghostColor : isDark ? '#8a6522' : '#2563eb'}
            emissiveIntensity={cutGravity ? 0.38 : isDark ? 0.55 : 0.22}
            roughness={0.3}
            metalness={isDark ? 0.24 : 0.1}
            clearcoat={0.55}
            clearcoatRoughness={0.22}
          />
        </mesh>
        <mesh>
          <sphereGeometry args={[1.08, 36, 36]} />
          <meshBasicMaterial
            color={cutGravity ? ghostColor : realityColor}
            transparent
            opacity={isDark ? 0.14 : 0.1}
            side={THREE.BackSide}
            blending={isDark ? THREE.AdditiveBlending : THREE.NormalBlending}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2.25, 0.22, 0]}>
          <torusGeometry args={[1.28, 0.015, 12, 72]} />
          <meshBasicMaterial color={isDark ? '#F4F3EE' : '#334155'} transparent opacity={0.34} />
        </mesh>
      </group>

      {/* Reality Satellite */}
      <group
        ref={realityCraftRef}
        onPointerOver={() => {
          setInspectSat(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setInspectSat(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          setInspectSat((v) => !v);
        }}
      >
        <mesh>
          <octahedronGeometry args={[0.24, 1]} />
          <meshPhysicalMaterial
            color={isDark ? '#F8F7F4' : '#2563EB'}
            emissive={realityColor}
            emissiveIntensity={inspectSat ? 1.25 : isDark ? 0.6 : 0.25}
            roughness={0.2}
            clearcoat={0.9}
          />
        </mesh>
        <mesh position={[0.38, 0, 0]}>
          <boxGeometry args={[0.42, 0.025, 0.2]} />
          <meshStandardMaterial color={isDark ? '#3c3f4c' : '#334155'} metalness={0.6} roughness={0.32} />
        </mesh>
        <mesh position={[-0.38, 0, 0]}>
          <boxGeometry args={[0.42, 0.025, 0.2]} />
          <meshStandardMaterial color={isDark ? '#3c3f4c' : '#334155'} metalness={0.6} roughness={0.32} />
        </mesh>
        <LabelSprite
          text={
            inspectSat
              ? `v=${launchVel.toFixed(2)}x · Fg∝1/r^${gravityExp.toFixed(1)} · E=${(0.5 * launchVel * launchVel - (cutGravity ? 0 : 1)).toFixed(2)}`
              : hoveredOptionId === 'orb-correct-tangent' && !isRunning
                ? 'preview: tangent'
                : cutGravity
                  ? '0G INERTIA'
                  : `Fg ∝ 1/r^${gravityExp.toFixed(1)}`
          }
          position={[0, 0.74, 0]}
          accent={cutGravity ? ghostColor : inspectSat ? realityColor : isDark ? 'rgba(244,243,238,0.32)' : 'rgba(15,23,42,0.2)'}
          bg={labelBg}
          textColor={cutGravity ? ghostColor : inspectSat ? realityColor : labelText}
          scale={0.86}
        />
      </group>

      {/* Velocity & Gravity Force Arrows */}
      <primitive ref={velArrowRef} object={velArrow} />
      <primitive ref={gravArrowRef} object={gravArrow} />

      {/* Signal Vermilion Wireframe Ghost */}
      <group ref={ghostGroupRef}>
        <mesh>
          <icosahedronGeometry args={[0.29, 1]} />
          <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.94} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshBasicMaterial color={ghostColor} transparent opacity={0.22} />
        </mesh>
      </group>

      <instancedMesh ref={realityBeadsRef} visible={false} args={[undefined, undefined, TRAIL_BEADS]}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial color={realityColor} transparent opacity={0.88} />
      </instancedMesh>
      <instancedMesh ref={ghostBeadsRef} visible={false} args={[undefined, undefined, TRAIL_BEADS]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={ghostColor} transparent opacity={0.84} />
      </instancedMesh>
    </group>
  );
}
