import * as THREE from 'three';
import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, PerformanceMonitor, Preload } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useStore } from './store';
import { World, Petals } from './world/World';
import { Character } from './chars/Character';
import { Celebration, Systems } from './Systems';
import { UI } from './ui/UI';

function Effects() {
  const q = useStore((s) => s.quality);
  if (q === 'low') return null;
  return (
    <EffectComposer multisampling={q === 'high' ? 4 : 0} enableNormalPass={false}>
      <Bloom luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={0.45} mipmapBlur />
      <Vignette offset={0.25} darkness={0.55} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export default function App() {
  const quality = useStore((s) => s.quality);
  const answer = useStore((s) => s.answer);
  const [dpr, setDpr] = useState(quality === 'high' ? 1.75 : quality === 'medium' ? 1.25 : 1);
  if (!hasWebGL())
    return <div className="nogl"><h1>Our Museum</h1><p>This experience needs WebGL. Please open it in an up-to-date browser (Chrome, Edge, Safari or Firefox) with hardware acceleration enabled.</p></div>;
  return (
    <>
      <Canvas
        shadows={quality !== 'low' ? 'soft' : false}
        dpr={[0.75, dpr]}
        camera={{ fov: 50, near: 0.1, far: 400, position: [0, 2.5, 17] }}
        gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: quality === 'low' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
      >
        <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))} onIncline={() => setDpr((d) => Math.min(quality === 'high' ? 2 : 1.5, d + 0.25))} />
        <AdaptiveDpr pixelated={false} />
        <fog attach="fog" args={['#1a1414', 40, 140]} />
        <Suspense fallback={null}>
          <World />
          <Character role="player" />
          <Character role="companion" />
          {answer === 'yes' && <Petals count={260} area={[14, 14]} center={[16, -6]} />}
          <Celebration />
          <Systems />
          <Preload all />
        </Suspense>
        <Effects />
      </Canvas>
      <UI />
    </>
  );
}
