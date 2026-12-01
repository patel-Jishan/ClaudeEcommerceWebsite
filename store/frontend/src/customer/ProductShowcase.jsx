// 3D turntable of the products marked "featured" in the admin panel
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { asset } from '../services/api';
import { inr } from '../utils/format';

const W = 640, H = 800;

// Drawn onto a fixed-size canvas so SVG and photo sources behave the same, cropped like object-fit: cover
function useProductTexture(src) {
  const [texture, setTexture] = useState(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!src) return;
    let made, cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
      const iw = img.naturalWidth || W, ih = img.naturalHeight || H, s = Math.max(W / iw, H / ih);
      canvas.getContext('2d').drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
      made = new THREE.CanvasTexture(canvas);
      made.colorSpace = THREE.SRGBColorSpace;
      made.anisotropy = 4;
      setTexture(made);
      invalidate();
    };
    img.src = src;
    return () => { cancelled = true; made?.dispose(); };
  }, [src, invalidate]);
  return texture;
}

function Panel({ product, angle, radius, onPick }) {
  const texture = useProductTexture(asset(product.images?.[0]));
  return (
    <group position={[Math.sin(angle) * radius, 0, Math.cos(angle) * radius]} rotation-y={angle}>
      <mesh onClick={(e) => { e.stopPropagation(); onPick(); }}>
        <planeGeometry args={[1.6, 2]} />
        {/* The key forces a new material once the image arrives */}
        <meshBasicMaterial key={texture ? 'image' : 'blank'} map={texture} color={texture ? '#ffffff' : '#2b2c33'} toneMapped={false} />
      </mesh>
      <mesh position-z={-0.012}><planeGeometry args={[1.66, 2.06]} /><meshBasicMaterial color="#7d68ff" side={THREE.DoubleSide} /></mesh>
    </group>
  );
}

function Turntable({ products, turn, radius, still, onPick }) {
  const ring = useRef();
  const step = (Math.PI * 2) / products.length;
  useFrame((state, delta) => {
    const target = -turn * step;
    if (still) { ring.current.rotation.y = target; return; }
    ring.current.rotation.y = THREE.MathUtils.damp(ring.current.rotation.y, target, 5, delta);
    ring.current.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.05;
  });
  return (
    <group position-z={-radius}>
      <group ref={ring}>
        {products.map((p, i) => <Panel key={p._id} product={p} angle={i * step} radius={radius} onPick={() => onPick(i)} />)}
      </group>
      <mesh rotation-x={Math.PI / 2} position-y={-1.2}><torusGeometry args={[radius, 0.006, 8, 160]} /><meshBasicMaterial color="#a99bff" transparent opacity={0.5} /></mesh>
    </group>
  );
}

export default function ProductShowcase({ products }) {
  const host = useRef(), drag = useRef(null);
  const [turn, setTurn] = useState(0), [visible, setVisible] = useState(false);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = window.innerWidth < 768;
  useEffect(() => { const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '100px' }); o.observe(host.current); return () => o.disconnect(); }, []);
  const n = products.length;
  const index = ((turn % n) + n) % n;
  const current = products[index];
  const radius = Math.max(2.4, (n * 1.95) / (Math.PI * 2));
  // Rotate the short way round to a clicked panel
  const pick = (i) => { let d = i - index; if (d > n / 2) d -= n; if (d < -n / 2) d += n; setTurn(turn + d); };
  const button = 'grid size-12 place-items-center border border-white/30 hover:bg-white hover:text-ink';
  return (
    <section ref={host} className="mt-24 bg-ink py-14 text-white" aria-label="Product showcase">
      <div className="wrap"><h2 className="display text-4xl sm:text-6xl">The showcase</h2><p className="mt-3 text-white/60">Drag to turn, or select a piece.</p></div>
      <div className="mt-6 h-[360px] cursor-grab active:cursor-grabbing sm:h-[460px]"
        onPointerDown={(e) => { drag.current = e.clientX; }}
        onPointerUp={(e) => { const d = drag.current === null ? 0 : e.clientX - drag.current; drag.current = null; if (Math.abs(d) > 40) setTurn((t) => t + (d < 0 ? 1 : -1)); }}>
        <Canvas dpr={[1, small ? 1.25 : 1.75]} camera={{ position: [0, 0.15, small ? 5.2 : 4.2], fov: 38 }} frameloop={!visible ? 'never' : still ? 'demand' : 'always'} style={{ touchAction: 'pan-y' }} aria-hidden="true">
          <fog attach="fog" args={['#151619', small ? 5.5 : 4.6, (small ? 5.5 : 4.6) + radius * 2.1]} />
          <Turntable products={products} turn={turn} radius={radius} still={still} onPick={pick} />
        </Canvas>
      </div>
      <div className="wrap mt-4 flex items-center justify-center gap-4">
        <button className={button} onClick={() => setTurn(turn - 1)} aria-label="Previous product"><ChevronLeft /></button>
        <div className="w-64 text-center" aria-live="polite">
          <p className="truncate font-semibold">{current.name}</p>
          <p className="text-sm text-white/70">{inr(current.sellingPrice)}</p>
          <Link to={`/product/${current.slug}`} className="mt-2 inline-block border-b border-white text-sm font-semibold">View product</Link>
        </div>
        <button className={button} onClick={() => setTurn(turn + 1)} aria-label="Next product"><ChevronRight /></button>
      </div>
    </section>
  );
}
