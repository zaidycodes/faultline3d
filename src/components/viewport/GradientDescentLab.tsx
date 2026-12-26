import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { LabelSprite } from './LabelSprite';
import { emitShockwave, emitTelemetry } from '../../store/telemetryBus';
import { useFaultlineStore } from '../../store/useFaultlineStore';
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

const BASIN_R = 4.6;
const RINGS = 34;
const SEGS = 76;
const TRAIL_BEADS = 68;
const PREVIEW_BEADS = 24;
const SPARK_COUNT = 28;
const DEFAULT_START_X = -3.0;
const DEFAULT_START_Z = 2.25;

function lossHeight(x: number, z: number, nonConvex: boolean): number {
  const base = 0.086 * x * x + 0.124 * z * z;
  const ripple = nonConvex
    ? 0.3 * Math.sin(1.4 * x) * Math.cos(1.3 * z) + 0.18 * Math.cos(1.25 * z)
    : 0;
  return Math.max(0.02, base + ripple);
}

function lossGrad(x: number, z: number, nonConvex: boolean): [number, number] {
  const dxBase = 0.172 * x;
  const dzBase = 0.248 * z;
  if (!nonConvex) return [dxBase, dzBase];
  const dxRip = 0.3 * 1.4 * Math.cos(1.4 * x) * Math.cos(1.3 * z);
  const dzRip =
    -0.3 * 1.3 * Math.sin(1.4 * x) * Math.sin(1.3 * z) -
    0.18 * 1.25 * Math.sin(1.25 * z);
  return [dxBase + dxRip, dzBase + dzRip];
}

function buildPolarBasinGeometry(nonConvex: boolean, isDark: boolean): THREE.BufferGeometry {
  const verts: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const colFloor = new THREE.Color(isDark ? '#111626' : '#f8fafc');
  const colLow = new THREE.Color(isDark ? '#1b223d' : '#e2e8f0');
  const colMid = new THREE.Color(isDark ? '#2a2e55' : '#c7d2fe');
  const colHigh = new THREE.Color(isDark ? '#463f6e' : '#93c5fd');
  const tmp = new THREE.Color();

  for (let ir = 0; ir <= RINGS; ir++) {
    const r = (ir / RINGS) * BASIN_R;
    for (let is = 0; is <= SEGS; is++) {
      const th = (is / SEGS) * Math.PI * 2;
      const x = r * Math.cos(th);
      const z = r * Math.sin(th);
      const y = lossHeight(x, z, nonConvex);
      verts.push(x, y, z);

      const t = Math.min(1, Math.max(0, y / 2.85));
      if (t < 0.35) {
        tmp.lerpColors(colFloor, colLow, t / 0.35);
      } else if (t < 0.72) {
        tmp.lerpColors(colLow, colMid, (t - 0.35) / 0.37);
      } else {
        tmp.lerpColors(colMid, colHigh, (t - 0.72) / 0.28);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = SEGS + 1;
  for (let ir = 0; ir < RINGS; ir++) {
    for (let is = 0; is < SEGS; is++) {
      const a = ir * stride + is;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      // Upward-facing normals so overhead lighting softly illuminates inside the concave basin
      indices.push(a, b, d);
      indices.push(d, b, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildContourLoop(radius: number, nonConvex: boolean, color: string, opacity: number): THREE.LineLoop {
  const pts: number[] = [];
  const steps = 96;
  for (let i = 0; i < steps; i++) {
    const th = (i / steps) * Math.PI * 2;
    const x = radius * Math.cos(th);
    const z = radius * Math.sin(th);
    const y = lossHeight(x, z, nonConvex) + 0.025;
    pts.push(x, y, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geo, mat);
}

export function GradientDescentLab({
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
  const realityCore = isDark ? '#F8F7F4' : '#3B82F6';
  const ghostColor = isDark ? '#FF4D2E' : '#E63928';
  const verifiedColor = isDark ? '#34D399' : '#059669';
  const labelBg = isDark ? 'rgba(17, 19, 27, 0.9)' : 'rgba(255, 255, 255, 0.94)';

  const lr = typeof params.learningRate === 'number' ? params.learningRate : 1.15;
  const momentum = typeof params.momentum === 'number' ? params.momentum : 0.2;
  const nonConvex = params.nonConvex === true;
  const replaySim = useFaultlineStore((s) => s.replaySim);

  const realityOrbRef = useRef<THREE.Mesh>(null);
  const realityRingRef = useRef<THREE.Mesh>(null);
  const ghostGroupRef = useRef<THREE.Group>(null);
  const sparkMeshRef = useRef<THREE.InstancedMesh>(null);
  const realityBeadsRef = useRef<THREE.InstancedMesh>(null);
  const ghostBeadsRef = useRef<THREE.InstancedMesh>(null);
  const previewBeadsRef = useRef<THREE.InstancedMesh>(null);
  const beaconRingRef = useRef<THREE.Mesh>(null);
  const [explodedLabel, setExplodedLabel] = useState(false);

  const basinGeo = useMemo(() => buildPolarBasinGeometry(nonConvex, isDark), [nonConvex, isDark]);
  const contourLines = useMemo(
    () => [
      buildContourLoop(0.95, nonConvex, isDark ? '#CBD5E1' : '#334155', 0.18),
      buildContourLoop(1.85, nonConvex, isDark ? '#CBD5E1' : '#334155', 0.22),
      buildContourLoop(2.75, nonConvex, isDark ? '#E2E8F0' : '#1E3A8A', 0.25),
      buildContourLoop(3.65, nonConvex, isDark ? '#F2B84B' : '#2563EB', 0.34),
      buildContourLoop(BASIN_R, nonConvex, isDark ? '#F2B84B' : '#2563EB', 0.56),
    ],
    [nonConvex, isDark]
  );

  useEffect(() => {
    return () => {
      basinGeo.dispose();
    };
  }, [basinGeo]);

  useEffect(() => {
    return () => {
      contourLines.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
    };
  }, [contourLines]);

  const startRef = useRef<[number, number]>([DEFAULT_START_X, DEFAULT_START_Z]);
  const simRef = useRef({
    rx: DEFAULT_START_X,
    rz: DEFAULT_START_Z,
    rvx: 0,
    rvz: 0,
    prevRx: DEFAULT_START_X,
    prevRz: DEFAULT_START_Z,
    targetRx: DEFAULT_START_X,
    targetRz: DEFAULT_START_Z,
    stepAccum: 0,
    stepCount: 0,
    exploded: false,
    gx: DEFAULT_START_X,
    gz: DEFAULT_START_Z,
    elapsed: 0,
    rTrail: [] as Array<[number, number, number]>,
    gTrail: [] as Array<[number, number, number]>,
    sparks: Array.from({ length: SPARK_COUNT }, () => ({
      x: 0,
      y: -20,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    })),
  });

  const dummyObj = useMemo(() => new THREE.Object3D(), []);

  const hideAllInstanced = (mesh: THREE.InstancedMesh | null, count: number) => {
    if (!mesh) return;
    mesh.visible = false;
    dummyObj.position.set(0, -100, 0);
    dummyObj.scale.setScalar(0);
    dummyObj.updateMatrix();
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, dummyObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  // Ensure ZERO uninitialized identity-matrix instances ever appear at (0,0,0)!
  useEffect(() => {
    hideAllInstanced(sparkMeshRef.current, SPARK_COUNT);
    hideAllInstanced(realityBeadsRef.current, TRAIL_BEADS);
    hideAllInstanced(ghostBeadsRef.current, TRAIL_BEADS);
    hideAllInstanced(previewBeadsRef.current, PREVIEW_BEADS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetTo = (sx: number, sz: number) => {
    const s = simRef.current;
    s.rx = sx;
    s.rz = sz;
    s.prevRx = sx;
    s.prevRz = sz;
    s.targetRx = sx;
    s.targetRz = sz;
    s.rvx = 0;
    s.rvz = 0;
    s.stepAccum = 0;
    s.stepCount = 0;
    s.exploded = false;
    s.gx = sx;
    s.gz = sz;
    s.elapsed = 0;
    s.rTrail = [];
    s.gTrail = [];
    for (const sp of s.sparks) sp.life = 0;
    hideAllInstanced(sparkMeshRef.current, SPARK_COUNT);
    hideAllInstanced(realityBeadsRef.current, TRAIL_BEADS);
    hideAllInstanced(ghostBeadsRef.current, TRAIL_BEADS);
    setExplodedLabel(false);
  };

  useEffect(() => {
    resetTo(startRef.current[0], startRef.current[1]);
  }, [runId, lr, nonConvex, selectedOptionId]);

  // Direct 3D Click-to-Drop on the loss basin surface!
  const handleBasinClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const px = e.point.x;
    const pz = e.point.z;
    const r = Math.hypot(px, pz);
    const scale = r > 4.2 ? 4.2 / r : 1;
    const sx = px * scale;
    const sz = pz * scale;
    startRef.current = [sx, sz];
    resetTo(sx, sz);
    emitShockwave({ tone: 'cyan', origin: [sx, lossHeight(sx, sz, nonConvex) + 0.1, sz], shake: 0.05 });
    replaySim();
  };

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * (slowMo ? 0.3 : 1.0);
    const s = simRef.current;
    s.elapsed += dt;

    if (beaconRingRef.current) {
      const pulse = 1 + Math.sin(s.elapsed * 3.2) * 0.15;
      beaconRingRef.current.scale.set(pulse, pulse, 1);
    }

    // Live 3D Hover Preview Trajectory when hovering Hypothesis A/B/C/D!
    const activePreviewId = !isRunning ? hoveredOptionId : null;
    if (previewBeadsRef.current) {
      previewBeadsRef.current.visible = Boolean(activePreviewId);
      if (activePreviewId) {
        const [sx, sz] = startRef.current;
        for (let i = 0; i < PREVIEW_BEADS; i++) {
          const u = ((i / PREVIEW_BEADS) + s.elapsed * 0.25) % 1;
          let px = sx;
          let pz = sz;
          if (activePreviewId === 'gd-trap-stuck') {
            px = sx + Math.sin(u * Math.PI * 2) * 0.12;
            pz = sz + Math.cos(u * Math.PI * 2) * 0.12;
          } else if (activePreviewId === 'gd-correct-diverge') {
            const zig = i % 2 === 0 ? 1 : -1;
            px = sx * (1 - u * 0.25) + zig * u * 0.85;
            pz = zig * (1.2 + u * 2.55);
          } else if (activePreviewId === 'gd-trap-smooth') {
            const damp = Math.exp(-u * 2.6);
            px = sx * damp * Math.cos(u * 6.5);
            pz = sz * damp * Math.cos(u * 6.5);
          } else {
            // gd-trap-fast: smooth straight-line glide
            px = sx * (1 - u);
            pz = sz * (1 - u);
          }
          const pr = Math.hypot(px, pz);
          if (pr > 4.4) {
            px *= 4.4 / pr;
            pz *= 4.4 / pr;
          }
          const py = lossHeight(px, pz, nonConvex) + 0.3;
          dummyObj.position.set(px, py, pz);
          dummyObj.scale.setScalar(0.068 * Math.sin(u * Math.PI));
          dummyObj.updateMatrix();
          previewBeadsRef.current.setMatrixAt(i, dummyObj.matrix);
        }
        previewBeadsRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    if (!isRunning) {
      const [sx, sz] = startRef.current;
      const startY = lossHeight(sx, sz, nonConvex) + 0.28;
      const hover = Math.sin(s.elapsed * 2.4) * 0.06;
      if (realityOrbRef.current) {
        realityOrbRef.current.position.set(sx, startY + hover, sz);
        const mat = realityOrbRef.current.material as THREE.MeshPhysicalMaterial;
        mat.emissive.set(realityColor);
        mat.color.set(realityCore);
        mat.emissiveIntensity = isDark ? 0.55 : 0.25;
      }
      if (realityRingRef.current) {
        realityRingRef.current.position.set(sx, startY + hover, sz);
        realityRingRef.current.rotation.z = s.elapsed * 1.2;
      }
      if (ghostGroupRef.current) {
        ghostGroupRef.current.visible = ghostMode === 'split' && !activePreviewId;
        ghostGroupRef.current.position.set(sx + 0.35, startY + 0.14 - hover, sz - 0.28);
        ghostGroupRef.current.rotation.y = s.elapsed * 0.9;
      }
      // Explicitly park sparks & trails hidden when idle (prevents giant orange polygon at origin!)
      if (sparkMeshRef.current && sparkMeshRef.current.visible) {
        hideAllInstanced(sparkMeshRef.current, SPARK_COUNT);
      }
      if (realityBeadsRef.current && realityBeadsRef.current.visible) {
        hideAllInstanced(realityBeadsRef.current, TRAIL_BEADS);
      }
      if (ghostBeadsRef.current && ghostBeadsRef.current.visible) {
        hideAllInstanced(ghostBeadsRef.current, TRAIL_BEADS);
      }
      emitTelemetry({
        labId: 'gradient-descent',
        items: [
          { label: 'LOSS', value: lossHeight(sx, sz, nonConvex).toFixed(2), tone: 'cyan' },
          { label: 'η', value: lr.toFixed(2), tone: lr > 1.05 ? 'crimson' : 'emerald' },
          { label: 'STEP', value: '0', tone: 'neutral' },
        ],
        statusText: activePreviewId ? 'PREVIEWING HYPOTHESIS' : 'CLICK BASIN TO DROP',
        statusTone: activePreviewId ? 'amber' : 'cyan',
        ghostNote: 'Ghost: straight-line express drop',
      });
      return;
    }

    const stepInterval = 0.26;
    s.stepAccum += dt;
    if (s.stepAccum >= stepInterval && !s.exploded && s.stepCount < 45) {
      s.stepAccum -= stepInterval;
      s.prevRx = s.targetRx;
      s.prevRz = s.targetRz;

      const [gx, gz] = lossGrad(s.targetRx, s.targetRz, nonConvex);
      const effEta = lr * 7.5;
      s.rvx = momentum * 0.42 * s.rvx - effEta * gx;
      s.rvz = momentum * 0.42 * s.rvz - effEta * gz;
      s.targetRx = s.targetRx + s.rvx * 0.36;
      s.targetRz = s.targetRz + s.rvz * 0.36;
      s.stepCount += 1;

      if (Math.hypot(s.targetRx, s.targetRz) > BASIN_R) {
        s.exploded = true;
        setExplodedLabel(true);
        const rPrev = Math.hypot(s.prevRx, s.prevRz) || 1;
        const cx = (s.prevRx / rPrev) * Math.min(rPrev, BASIN_R - 0.3);
        const cz = (s.prevRz / rPrev) * Math.min(rPrev, BASIN_R - 0.3);
        const py = lossHeight(cx, cz, nonConvex);
        emitShockwave({ tone: 'crimson', origin: [cx, py + 0.2, cz], shake: 0.26 });
        for (const sp of s.sparks) {
          sp.x = cx;
          sp.y = py + 0.3;
          sp.z = cz;
          sp.vx = (Math.random() - 0.5) * 4.8;
          sp.vy = Math.random() * 4.0 + 1.2;
          sp.vz = (Math.random() - 0.5) * 4.8;
          sp.life = 1.0;
        }
      }
    }

    const lerpT = Math.min(1, s.stepAccum / stepInterval);
    if (!s.exploded) {
      s.rx = THREE.MathUtils.lerp(s.prevRx, s.targetRx, lerpT);
      s.rz = THREE.MathUtils.lerp(s.prevRz, s.targetRz, lerpT);
    } else {
      const rPrev = Math.hypot(s.prevRx, s.prevRz) || 1;
      const baseR = Math.min(rPrev, BASIN_R - 0.35);
      s.rx = (s.prevRx / rPrev) * baseR + Math.sin(s.elapsed * 9) * 0.28;
      s.rz = (s.prevRz / rPrev) * baseR + Math.cos(s.elapsed * 8) * 0.28;
    }

    const rad = Math.hypot(s.rx, s.rz);
    const clampedX = rad > BASIN_R - 0.15 ? (s.rx / rad) * (BASIN_R - 0.15) : s.rx;
    const clampedZ = rad > BASIN_R - 0.15 ? (s.rz / rad) * (BASIN_R - 0.15) : s.rz;
    const ry = s.exploded
      ? Math.min(4.8, lossHeight(clampedX, clampedZ, nonConvex) + 0.8 + Math.sin(s.elapsed * 7) * 0.18)
      : lossHeight(clampedX, clampedZ, nonConvex) + 0.24;

    if (realityOrbRef.current) {
      realityOrbRef.current.position.set(clampedX, ry, clampedZ);
      const mat = realityOrbRef.current.material as THREE.MeshPhysicalMaterial;
      mat.emissive.set(s.exploded ? ghostColor : realityColor);
      mat.color.set(s.exploded ? '#FFB0A0' : realityCore);
      mat.emissiveIntensity = s.exploded ? 1.35 : isDark ? 0.65 : 0.28;
    }
    if (realityRingRef.current) {
      realityRingRef.current.position.set(clampedX, ry, clampedZ);
      realityRingRef.current.rotation.z = s.elapsed * 3.0;
      (realityRingRef.current.material as THREE.MeshBasicMaterial).color.set(
        s.exploded ? ghostColor : isDark ? '#F4F3EE' : '#2563EB'
      );
    }

    const lastR = s.rTrail[s.rTrail.length - 1];
    if (!lastR || Math.hypot(clampedX - lastR[0], ry - lastR[1], clampedZ - lastR[2]) > 0.15) {
      s.rTrail.push([clampedX, ry, clampedZ]);
      if (s.rTrail.length > TRAIL_BEADS) s.rTrail.shift();
    }
    if (realityBeadsRef.current) {
      realityBeadsRef.current.visible = s.rTrail.length > 0;
      for (let i = 0; i < TRAIL_BEADS; i++) {
        const pt = s.rTrail[i];
        if (pt) {
          dummyObj.position.set(pt[0], pt[1], pt[2]);
          dummyObj.scale.setScalar(0.072 * (0.45 + (i / Math.max(1, s.rTrail.length)) * 0.55));
        } else {
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.setScalar(0);
        }
        dummyObj.updateMatrix();
        realityBeadsRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      realityBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    const [sx, sz] = startRef.current;
    if (selectedOptionId === 'gd-trap-stuck') {
      s.gx = sx;
      s.gz = sz;
    } else if (selectedOptionId === 'gd-trap-smooth') {
      const sp = Math.exp(-s.elapsed * 0.42);
      s.gx = sx * sp * Math.cos(s.elapsed * 2.0);
      s.gz = sz * sp * Math.cos(s.elapsed * 2.0) + 0.55 * sp * Math.sin(s.elapsed * 2.0);
    } else {
      const glide = Math.exp(-s.elapsed * 0.85);
      s.gx = sx * glide;
      s.gz = sz * glide;
    }
    const gy = lossHeight(s.gx, s.gz, nonConvex) + 0.3;

    if (ghostGroupRef.current) {
      ghostGroupRef.current.visible = ghostMode === 'split';
      ghostGroupRef.current.position.set(s.gx, gy, s.gz);
      ghostGroupRef.current.rotation.y = s.elapsed * 1.5;
    }

    const lastG = s.gTrail[s.gTrail.length - 1];
    if (ghostMode === 'split' && (!lastG || Math.hypot(s.gx - lastG[0], gy - lastG[1], s.gz - lastG[2]) > 0.15)) {
      s.gTrail.push([s.gx, gy, s.gz]);
      if (s.gTrail.length > TRAIL_BEADS) s.gTrail.shift();
    }
    if (ghostBeadsRef.current) {
      ghostBeadsRef.current.visible = ghostMode === 'split' && s.gTrail.length > 0;
      for (let i = 0; i < TRAIL_BEADS; i++) {
        const pt = s.gTrail[i];
        if (pt && ghostMode === 'split') {
          dummyObj.position.set(pt[0], pt[1], pt[2]);
          dummyObj.scale.setScalar(0.064 * (0.4 + (i / Math.max(1, s.gTrail.length)) * 0.6));
        } else {
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.setScalar(0);
        }
        dummyObj.updateMatrix();
        ghostBeadsRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      ghostBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (sparkMeshRef.current) {
      let anyAlive = false;
      for (let i = 0; i < SPARK_COUNT; i++) {
        const sp = s.sparks[i];
        if (sp.life > 0) {
          anyAlive = true;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.z += sp.vz * dt;
          sp.vy -= 6.5 * dt;
          sp.life = Math.max(0, sp.life - dt * 0.78);
          dummyObj.position.set(sp.x, sp.y, sp.z);
          dummyObj.scale.setScalar(sp.life * 0.16);
        } else {
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.setScalar(0);
        }
        dummyObj.updateMatrix();
        sparkMeshRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      sparkMeshRef.current.visible = anyAlive;
      sparkMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const currentLoss = lossHeight(clampedX, clampedZ, nonConvex);
    const diverging = s.exploded || (lr > 1.0 && s.stepCount >= 3);

    emitTelemetry({
      labId: 'gradient-descent',
      items: [
        { label: 'LOSS', value: s.exploded ? `${(currentLoss + 4.8).toFixed(2)}↑` : currentLoss.toFixed(2), tone: diverging ? 'crimson' : 'cyan' },
        { label: 'η', value: lr.toFixed(2), tone: lr > 1.05 ? 'crimson' : 'emerald' },
        { label: 'STEP', value: String(s.stepCount), tone: 'neutral' },
      ],
      statusText: s.exploded
        ? 'EXPLODED'
        : diverging
          ? 'OVERSHOOTING'
          : currentLoss < 0.08
            ? 'CONVERGED'
            : 'DESCENDING',
      statusTone: s.exploded ? 'crimson' : diverging ? 'amber' : currentLoss < 0.08 ? 'emerald' : 'cyan',
      ghostNote: 'Ghost: straight-line express drop',
    });
  });

  const minY = lossHeight(0, 0, nonConvex);

  return (
    <group position={[0, 0, 0]}>
      {/* Sculptural Satin-Ceramic / Obsidian-Glass Loss Basin */}
      <mesh
        geometry={basinGeo}
        receiveShadow
        onClick={handleBasinClick}
        onPointerOver={() => {
          document.body.style.cursor = 'crosshair';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <meshPhysicalMaterial
          vertexColors
          roughness={isDark ? 0.28 : 0.34}
          metalness={isDark ? 0.18 : 0.06}
          clearcoat={0.6}
          clearcoatRoughness={0.25}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Subtle Minimal Radial Lattice */}
      <mesh geometry={basinGeo} position={[0, 0.012, 0]}>
        <meshBasicMaterial
          color={isDark ? '#E2E8F0' : '#334155'}
          wireframe
          transparent
          opacity={isDark ? 0.06 : 0.08}
        />
      </mesh>

      {/* Razor-Sharp Elevation Contour Rings */}
      {contourLines.map((lineObj, idx) => (
        <primitive key={idx} object={lineObj} />
      ))}

      {/* Smooth 64-segment Emerald Minimum Target Torus */}
      <group position={[0, minY + 0.055, 0]}>
        <mesh ref={beaconRingRef} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.22, 0.015, 16, 64]} />
          <meshStandardMaterial
            color={verifiedColor}
            emissive={verifiedColor}
            emissiveIntensity={isDark ? 0.9 : 0.35}
            roughness={0.25}
          />
        </mesh>
        <LabelSprite
          text="min"
          position={[0, 0.44, 0]}
          accent={isDark ? 'rgba(52, 211, 153, 0.65)' : 'rgba(5, 150, 105, 0.55)'}
          bg={labelBg}
          textColor={verifiedColor}
          scale={0.7}
        />
      </group>

      {/* Reality Orb (Gleaming Physical Pearl/Gold in Obsidian, Cobalt in Daylight) */}
      <mesh ref={realityOrbRef} castShadow>
        <sphereGeometry args={[0.23, 36, 36]} />
        <meshPhysicalMaterial
          color={realityCore}
          emissive={realityColor}
          emissiveIntensity={isDark ? 0.6 : 0.25}
          roughness={0.16}
          metalness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.1}
        />
        {explodedLabel && (
          <LabelSprite
            text="DIVERGED"
            position={[0, 0.62, 0]}
            accent={ghostColor}
            bg={isDark ? 'rgba(28, 12, 10, 0.95)' : 'rgba(255, 245, 245, 0.96)'}
            textColor={ghostColor}
            scale={0.86}
          />
        )}
      </mesh>
      <mesh ref={realityRingRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.35, 0.014, 12, 48]} />
        <meshBasicMaterial color={isDark ? '#F4F3EE' : '#2563EB'} transparent opacity={0.55} />
      </mesh>

      {/* Student Hypothesis Ghost Orb (Signal Vermilion Hologram) */}
      <group ref={ghostGroupRef}>
        <mesh>
          <icosahedronGeometry args={[0.27, 1]} />
          <meshBasicMaterial color={ghostColor} wireframe transparent opacity={0.94} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshBasicMaterial color={ghostColor} transparent opacity={0.22} />
        </mesh>
      </group>

      {/* Hover Preview Trajectory Dots */}
      <instancedMesh ref={previewBeadsRef} visible={false} args={[undefined, undefined, PREVIEW_BEADS]}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial color={realityColor} transparent opacity={0.7} />
      </instancedMesh>

      {/* Reality & Ghost Trails */}
      <instancedMesh ref={realityBeadsRef} visible={false} args={[undefined, undefined, TRAIL_BEADS]}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshBasicMaterial color={realityColor} transparent opacity={0.92} />
      </instancedMesh>
      <instancedMesh ref={ghostBeadsRef} visible={false} args={[undefined, undefined, TRAIL_BEADS]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={ghostColor} transparent opacity={0.86} />
      </instancedMesh>

      {/* Vermilion Divergence Sparks (hidden by default — kills giant origin polygon!) */}
      <instancedMesh ref={sparkMeshRef} visible={false} args={[undefined, undefined, SPARK_COUNT]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={ghostColor} transparent opacity={0.94} />
      </instancedMesh>
    </group>
  );
}
