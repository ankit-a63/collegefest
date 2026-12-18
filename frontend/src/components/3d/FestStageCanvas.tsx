import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { Pause, Play } from 'lucide-react';

function FestivalStageScene({ paused, lowPower }: { paused: boolean; lowPower: boolean }) {
  const stageGroupRef = useRef<THREE.Group>(null);
  const ringOuterRef = useRef<THREE.Mesh>(null);
  const ringInnerRef = useRef<THREE.Mesh>(null);
  const barsRef = useRef<THREE.InstancedMesh>(null);
  const lanternsRef = useRef<THREE.InstancedMesh>(null);
  const festoonRef = useRef<THREE.InstancedMesh>(null);

  const barCount = lowPower ? 14 : 26;
  const lanternCount = lowPower ? 20 : 42;
  const bulbCount = lowPower ? 18 : 28;

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lanternSeeds = useMemo(
    () =>
      Array.from({ length: lanternCount }, (_, i) => ({
        x: (Math.sin(i * 12.9898) * 43758.5453) % 1,
        z: (Math.cos(i * 78.233) * 19341.123) % 1,
        speed: 0.25 + ((i * 7) % 10) * 0.04,
        phase: i * 0.9
      })),
    [lanternCount]
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (festoonRef.current) {
      for (let i = 0; i < bulbCount; i++) {
        const u = i / (bulbCount - 1);
        const x = -4.2 + u * 8.4;
        const sag = Math.sin(u * Math.PI) * 0.85;
        const y = 2.65 - sag;
        dummy.position.set(x, y, -0.85);
        const pulse = paused ? 1 : 0.85 + Math.sin(t * 3 + i * 0.6) * 0.22;
        dummy.scale.setScalar(0.085 * pulse);
        dummy.updateMatrix();
        festoonRef.current.setMatrixAt(i, dummy.matrix);
      }
      festoonRef.current.instanceMatrix.needsUpdate = true;
    }

    if (paused) return;

    if (stageGroupRef.current) {
      stageGroupRef.current.rotation.y = Math.sin(t * 0.25) * 0.14 + state.pointer.x * 0.2;
      stageGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        stageGroupRef.current.rotation.x,
        state.pointer.y * 0.07,
        0.05
      );
    }

    if (ringOuterRef.current) ringOuterRef.current.rotation.z += delta * 0.35;
    if (ringInnerRef.current) ringInnerRef.current.rotation.z -= delta * 0.28;

    if (barsRef.current) {
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI - Math.PI / 2;
        const x = Math.sin(angle) * 4.25;
        const z = -Math.cos(angle) * 1.7 - 0.5;
        const scaleY = 0.55 + Math.abs(Math.sin(t * 2.6 + i * 0.42)) * 1.85;
        dummy.position.set(x, -1.05 + scaleY * 0.4, z);
        dummy.scale.set(0.16, scaleY, 0.16);
        dummy.updateMatrix();
        barsRef.current.setMatrixAt(i, dummy.matrix);
      }
      barsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lanternsRef.current) {
      for (let i = 0; i < lanternCount; i++) {
        const s = lanternSeeds[i];
        const x = s.x * 11;
        const z = s.z * 5 - 1.5;
        const y = ((t * s.speed + s.phase) % 6.5) - 2.2;
        const sway = Math.sin(t * 1.1 + s.phase) * 0.25;
        dummy.position.set(x + sway, y, z);
        dummy.scale.set(0.07, 0.11, 0.07);
        dummy.updateMatrix();
        lanternsRef.current.setMatrixAt(i, dummy.matrix);
      }
      lanternsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={['#060919']} />
      <fog attach="fog" args={['#060919', 9, 24]} />
      <ambientLight intensity={0.55} />
      <pointLight position={[0, 3.6, 2.5]} intensity={35} color="#f59e0b" />
      <pointLight position={[-4.2, 2.6, 1.8]} intensity={24} color="#3b82f6" />
      <pointLight position={[4.2, 2.6, 1.8]} intensity={24} color="#ec4899" />

      <Stars
        radius={28}
        depth={20}
        count={lowPower ? 500 : 1100}
        factor={3}
        saturation={0.8}
        fade
        speed={paused ? 0 : 0.65}
      />

      <group ref={stageGroupRef} position={[0, -0.3, 0]}>
        {/* Two-tier Festival Stage Deck */}
        <mesh position={[0, -1.65, 0]}>
          <cylinderGeometry args={[5.1, 5.5, 0.3, 48]} />
          <meshStandardMaterial color="#11193d" metalness={0.6} roughness={0.28} />
        </mesh>
        <mesh position={[0, -1.42, 0]}>
          <cylinderGeometry args={[4.45, 4.7, 0.2, 48]} />
          <meshStandardMaterial color="#1a123d" metalness={0.7} roughness={0.22} />
        </mesh>

        {/* Warm Amber + Magenta Stage Rim Lights */}
        <mesh position={[0, -1.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[4.52, 0.045, 12, 64]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>
        <mesh position={[0, -1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[5.15, 0.04, 12, 64]} />
          <meshBasicMaterial color="#ec4899" />
        </mesh>

        {/* Festival Stage Arch & Truss Pillars */}
        <mesh position={[-4.3, 0.65, -0.95]}>
          <boxGeometry args={[0.26, 4.5, 0.26]} />
          <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[4.3, 0.65, -0.95]}>
          <boxGeometry args={[0.26, 4.5, 0.26]} />
          <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0, 2.8, -0.95]}>
          <boxGeometry args={[9.0, 0.24, 0.26]} />
          <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.2} />
        </mesh>

        {/* Warm String Fairy Light Bulbs (College Fest Toran) */}
        <instancedMesh ref={festoonRef} args={[undefined, undefined, bulbCount]}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial color="#fbbf24" />
        </instancedMesh>

        {/* Concert Light Beams */}
        <mesh position={[-2.7, 0.65, -0.45]} rotation={[0.08, 0, -0.24]}>
          <coneGeometry args={[1.45, 4.4, 24, 1, true]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.75, -0.55]}>
          <coneGeometry args={[1.75, 4.6, 24, 1, true]} />
          <meshBasicMaterial color="#a855f7" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[2.7, 0.65, -0.45]} rotation={[0.08, 0, 0.24]}>
          <coneGeometry args={[1.45, 4.4, 24, 1, true]} />
          <meshBasicMaterial color="#ec4899" transparent opacity={0.15} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>

        {/* Center Backdrop Stage Portal Rings */}
        <Float speed={paused ? 0 : 1.5} rotationIntensity={0.2} floatIntensity={0.3}>
          <mesh ref={ringOuterRef} position={[0, 0.6, -1.6]}>
            <torusGeometry args={[1.9, 0.05, 16, 64]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
          <mesh ref={ringInnerRef} position={[0, 0.6, -1.6]}>
            <torusGeometry args={[1.38, 0.04, 16, 64]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        </Float>

        {/* Animated Stage Equalizer Towers */}
        <instancedMesh ref={barsRef} args={[undefined, undefined, barCount]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#c084fc" emissive="#9333ea" emissiveIntensity={1} />
        </instancedMesh>

        {/* Floating Festival Sky-Lantern / Spark Orbs */}
        <instancedMesh ref={lanternsRef} args={[undefined, undefined, lanternCount]}>
          <cylinderGeometry args={[1, 0.75, 1.5, 8]} />
          <meshBasicMaterial color="#fb923c" transparent opacity={0.75} />
        </instancedMesh>
      </group>
    </>
  );
}

export default function FestStageCanvas({ compact = false }: { compact?: boolean }) {
  const [paused, setPaused] = useState(false);
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    const prefersReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduce) setPaused(true);
    const cores = navigator.hardwareConcurrency || 4;
    if (cores <= 4 || window.innerWidth < 768) {
      setLowPower(true);
    }
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Canvas
        dpr={lowPower ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [0, 0.5, compact ? 9.0 : 8.1], fov: 46 }}
        gl={{ antialias: !lowPower, powerPreference: 'high-performance' }}
      >
        <FestivalStageScene paused={paused} lowPower={lowPower} />
      </Canvas>

      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-label={paused ? 'Play 3D stage animation' : 'Pause 3D stage animation'}
        className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-black/65 px-3 py-1.5 text-xs font-medium text-amber-100 backdrop-blur-md transition hover:bg-black/85"
      >
        {paused ? (
          <>
            <Play className="h-3.5 w-3.5" aria-hidden="true" /> Play Stage
          </>
        ) : (
          <>
            <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause Stage
          </>
        )}
      </button>
    </div>
  );
}
