import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { subscribeShockwave } from '../../store/telemetryBus';
import { useFaultlineStore } from '../../store/useFaultlineStore';

interface ActiveWave {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  active: boolean;
}

const POOL = 4;

export function ShockwavePulse() {
  const { camera } = useThree();
  const theme = useFaultlineStore((s) => s.theme);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const groupRefs = useRef<Array<THREE.Mesh | null>>([]);
  const wavesRef = useRef<ActiveWave[]>([]);
  const shakeRef = useRef(0);
  const offsetRef = useRef(new THREE.Vector3());

  useEffect(() => {
    const isLight = theme === 'daylight';
    for (const mesh of groupRefs.current) {
      if (!mesh) continue;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      mat.needsUpdate = true;
    }
  }, [theme]);

  useEffect(() => {
    wavesRef.current = groupRefs.current.map((mesh) => {
      if (mesh) {
        mesh.visible = false;
        mesh.scale.set(0.01, 0.01, 1);
      }
      return {
        mesh: mesh!,
        age: 0,
        maxAge: 1.1,
        active: false,
      };
    });

    return subscribeShockwave((evt) => {
      const slot = wavesRef.current.find((w) => !w.active && w.mesh) ?? wavesRef.current[0];
      if (slot && slot.mesh) {
        const isLight = themeRef.current === 'daylight';
        slot.active = true;
        slot.age = 0;
        slot.maxAge = evt.tone === 'emerald' ? 1.25 : 1.05;
        const [ox, oy, oz] = evt.origin ?? [0, 0.2, 0];
        slot.mesh.position.set(ox, oy, oz);
        slot.mesh.scale.set(0.2, 0.2, 1);
        slot.mesh.visible = true;
        const mat = slot.mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(
          evt.tone === 'emerald'
            ? isLight ? '#059669' : '#34D399'
            : evt.tone === 'crimson'
              ? isLight ? '#E63928' : '#FF4D2E'
              : isLight ? '#2563EB' : '#F2B84B'
        );
        mat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
        mat.opacity = isLight ? 0.72 : 0.9;
        mat.needsUpdate = true;
      }
      if (evt.shake) {
        shakeRef.current = Math.max(shakeRef.current, evt.shake);
      }
    });
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const isLight = themeRef.current === 'daylight';

    for (const w of wavesRef.current) {
      if (!w.active || !w.mesh) continue;
      w.age += dt;
      const p = w.age / w.maxAge;
      if (p >= 1) {
        w.active = false;
        w.mesh.visible = false;
        w.mesh.scale.set(0.01, 0.01, 1);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
        continue;
      }
      const ease = 1 - Math.pow(1 - p, 3);
      const scale = 0.35 + ease * 7.8;
      w.mesh.scale.set(scale, scale, 1);
      const mat = w.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * (isLight ? 0.65 : 0.82);
    }

    // Damped subtle camera impulse shake
    if (shakeRef.current > 0.002) {
      camera.position.sub(offsetRef.current);
      const mag = shakeRef.current * 0.35;
      offsetRef.current.set(
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag * 0.5
      );
      camera.position.add(offsetRef.current);
      shakeRef.current = Math.max(0, shakeRef.current - dt * 0.9);
    } else if (offsetRef.current.lengthSq() > 0) {
      camera.position.sub(offsetRef.current);
      offsetRef.current.set(0, 0, 0);
    }
  });

  return (
    <group>
      {Array.from({ length: POOL }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            groupRefs.current[i] = el;
          }}
          visible={false}
          scale={[0.01, 0.01, 1]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.92, 1.0, 64]} />
          <meshBasicMaterial
            color="#FF4D2E"
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={theme === 'daylight' ? THREE.NormalBlending : THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}
