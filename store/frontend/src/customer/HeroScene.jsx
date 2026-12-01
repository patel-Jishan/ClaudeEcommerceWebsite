// Procedural 3D scene: a lacquered shopping bag with the things you buy orbiting it
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Float, Lightformer, PresentationControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

const Lacquer = (p) => <meshPhysicalMaterial roughness={0.22} metalness={0.15} clearcoat={1} clearcoatRoughness={0.12} {...p} />;
const Chrome = (p) => <meshStandardMaterial color="#d9dae0" metalness={1} roughness={0.18} {...p} />;

function Bag() {
  const body = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-1.05, -1.25); s.lineTo(1.05, -1.25); s.lineTo(0.9, 0.95); s.lineTo(-0.9, 0.95); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.72, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 });
    g.translate(0, 0, -0.36);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={body}><Lacquer color="#4a2ee8" /></mesh>
      {[0.3, -0.3].map((z) => <mesh key={z} position={[0, 0.98, z]}><torusGeometry args={[0.48, 0.045, 16, 64, Math.PI]} /><Chrome /></mesh>)}
    </group>
  );
}
function Headphones() {
  return <group><mesh><torusGeometry args={[0.34, 0.05, 16, 48, Math.PI]} /><Chrome /></mesh>{[-0.34, 0.34].map((x) => <mesh key={x} position={[x, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.17, 0.17, 0.14, 32]} /><Lacquer color="#202126" /></mesh>)}</group>;
}
function Watch() {
  return <group><RoundedBox args={[0.2, 0.9, 0.05]} radius={0.02}><Lacquer color="#202126" /></RoundedBox><mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.27, 0.27, 0.12, 48]} /><Chrome /></mesh><mesh position={[0, 0, 0.065]}><circleGeometry args={[0.21, 48]} /><meshStandardMaterial color="#f4f4f1" /></mesh><mesh position={[0, 0.06, 0.07]}><boxGeometry args={[0.025, 0.13, 0.01]} /><meshStandardMaterial color="#151619" /></mesh></group>;
}
function Phone() {
  return <group><RoundedBox args={[0.44, 0.86, 0.07]} radius={0.034} smoothness={4}><Chrome /></RoundedBox><mesh position={[0, 0, 0.037]}><planeGeometry args={[0.38, 0.78]} /><Lacquer color="#0d0e12" /></mesh></group>;
}
function Parcel() {
  return <group><RoundedBox args={[0.55, 0.55, 0.55]} radius={0.03}><Lacquer color="#ececf2" /></RoundedBox><mesh><boxGeometry args={[0.57, 0.1, 0.57]} /><Lacquer color="#4a2ee8" /></mesh><mesh><boxGeometry args={[0.1, 0.57, 0.57]} /><Lacquer color="#4a2ee8" /></mesh></group>;
}

function Orbit({ animate }) {
  const ring = useRef(), items = useRef([]);
  const things = [Headphones, Watch, Phone, Parcel];
  useFrame(({ clock }) => {
    const t = animate ? clock.elapsedTime * 0.22 : 0.5;
    items.current.forEach((o, i) => {
      if (!o) return;
      const a = t + (i / things.length) * Math.PI * 2;
      o.position.set(Math.cos(a) * 2.25, Math.sin(a * 2) * 0.35 + (i % 2 ? 0.45 : -0.35), Math.sin(a) * 1.35);
      o.rotation.y = Math.sin(t + i) * 0.7; o.rotation.z = Math.sin(t * 0.8 + i) * 0.15;
    });
    if (ring.current) ring.current.rotation.z = t * 0.3;
  });
  return (
    <group>
      <mesh ref={ring} rotation={[Math.PI / 2.25, 0, 0]}><torusGeometry args={[2.25, 0.006, 8, 160]} /><meshBasicMaterial color="#a99bff" transparent opacity={0.45} /></mesh>
      {things.map((T, i) => <group key={i} ref={(el) => (items.current[i] = el)}><T /></group>)}
    </group>
  );
}

export default function HeroScene() {
  const host = useRef();
  const [visible, setVisible] = useState(true);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting)); o.observe(host.current); return () => o.disconnect(); }, []);
  const small = window.innerWidth < 768;
  return (
    <div ref={host} className="h-full w-full cursor-grab active:cursor-grabbing" role="img" aria-label="Interactive 3D shopping bag with headphones, a watch, a phone and a parcel orbiting it">
      <Canvas dpr={[1, small ? 1.25 : 1.75]} camera={{ position: [0, 0.4, small ? 8.2 : 6.6], fov: 38 }} frameloop={!visible ? 'never' : still ? 'demand' : 'always'} gl={{ antialias: true, alpha: true }} style={{ touchAction: 'pan-y' }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 5, 5]} intensity={1.6} />
        <pointLight position={[-4, 0, -2]} intensity={30} color="#7d5cff" />
        {/* Built from light shapes so no HDR file has to be downloaded */}
        <Environment resolution={128}><Lightformer position={[0, 4, 2]} scale={[8, 2, 1]} intensity={2.5} /><Lightformer position={[-5, 1, 1]} rotation-y={Math.PI / 2} scale={[4, 5, 1]} intensity={1.4} color="#c7bcff" /><Lightformer position={[5, 0, 1]} rotation-y={-Math.PI / 2} scale={[1, 5, 1]} intensity={2} /></Environment>
        <PresentationControls enabled={!small} global={false} cursor={false} snap speed={1.4} polar={[-0.2, 0.25]} azimuth={[-0.8, 0.8]}>
          <Float speed={still ? 0 : 1.4} rotationIntensity={0.25} floatIntensity={0.35}><group rotation={[0, -0.4, 0]}><Bag /></group></Float>
          <Orbit animate={!still} />
        </PresentationControls>
        <ContactShadows position={[0, -1.75, 0]} opacity={0.55} scale={9} blur={2.6} frames={1} />
      </Canvas>
    </div>
  );
}
