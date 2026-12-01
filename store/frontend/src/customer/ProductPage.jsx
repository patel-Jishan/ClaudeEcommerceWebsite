import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Truck, Rotate3d } from 'lucide-react';
import { useApi, useTitle } from '../hooks';
import { api, asset } from '../services/api';
import { day, recentlyViewed } from '../utils/format';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';
import { Spinner, ErrorBox, Stars, Form } from '../components/ui';
import { Price } from './ProductCard';
import VariantPicker, { useVariant } from './VariantPicker';
import { Carousel } from './Home';

function Gallery({ images, name }) {
  const [at, setAt] = useState(0), [zoom, setZoom] = useState(null);
  const [tilt, setTilt] = useState(false), [angle, setAngle] = useState({ x: 0, y: 0 });
  const src = asset(images[at]);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (tilt) setAngle({ x: (0.5 - y) * 16, y: (x - 0.5) * 22 });
    else if (zoom) setZoom({ x: x * 100, y: y * 100 });
  };
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row">
      <div className="flex gap-2 sm:flex-col">{images.map((im, i) => <button key={im + i} onClick={() => setAt(i)} aria-label={`Image ${i + 1}`} aria-pressed={i === at} className={`w-16 border-2 ${i === at ? 'border-volt' : 'border-transparent'}`}><img src={asset(im)} alt="" className="aspect-[4/5] w-full object-cover" /></button>)}</div>
      <div className="relative flex-1 [perspective:1200px]">
        <button type="button" onMouseMove={move} onMouseLeave={() => { setZoom(null); setAngle({ x: 0, y: 0 }); }} onClick={(e) => { if (tilt) return; if (zoom) setZoom(null); else { const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100 || 50, y: ((e.clientY - r.top) / r.height) * 100 || 50 }); } }}
          aria-label={tilt ? 'Showcase view' : zoom ? 'Zoom out' : 'Zoom in'} className={`block w-full overflow-hidden bg-mist transition-transform duration-200 ${tilt ? 'shadow-2xl' : zoom ? 'cursor-zoom-out' : 'cursor-zoom-in'}`} style={{ transform: tilt ? `rotateX(${angle.x}deg) rotateY(${angle.y}deg)` : undefined }}>
          {src ? <img src={src} alt={name} className="aspect-[4/5] w-full object-cover transition-transform duration-200" style={zoom ? { transform: 'scale(2.3)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} /> : <div className="aspect-[4/5]" />}
        </button>
        <button onClick={() => { setTilt(!tilt); setZoom(null); setAngle({ x: 0, y: 0 }); }} aria-pressed={tilt} className={`absolute right-3 bottom-3 flex items-center gap-2 px-3 py-2 text-sm font-medium ${tilt ? 'bg-volt text-white' : 'bg-white'}`}><Rotate3d size={16} />Tilt view</button>
      </div>
    </div>
  );
}

function Pincode() {
  const [pin, setPin] = useState(''), [result, setResult] = useState(null), [busy, setBusy] = useState(false);
  return (
    <div><form className="flex max-w-sm gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { setResult(await api(`/shipping/serviceability/${pin}`)); } catch (err) { setResult({ message: err.message, serviceable: false }); } setBusy(false); }}>
      <input className="field" inputMode="numeric" maxLength={6} placeholder="Delivery pincode" aria-label="Delivery pincode" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setResult(null); }} /><button className="btn-line" disabled={pin.length !== 6 || busy}><Truck size={16} />Check</button></form>
      {result && <p role="status" className={`mt-2 text-sm ${result.serviceable === false ? 'text-red-700' : result.serviceable ? 'text-green-700' : 'text-stone'}`}>{result.message}</p>}</div>
  );
}

function Detail({ data }) {
  const { product: p, related, reviews } = data;
  const { addToCart, toggleWish, wished, user } = useShop();
  const toast = useToast(), navigate = useNavigate();
  const v = useVariant(p);
  const [rating, setRating] = useState(5);
  useEffect(() => { recentlyViewed.add(p._id); }, [p._id]);
  return (
    <div className="wrap pt-6 pb-24 lg:pb-0">
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-stone"><Link to="/">Home</Link> / <Link to={`/category/${p.category.slug}`}>{p.category.name}</Link>{p.subcategory && <> / <Link to={`/category/${p.category.slug}/${p.subcategory.slug}`}>{p.subcategory.name}</Link></>}</nav>
      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr]">
        <Gallery images={p.images} name={p.name} />
        <div className="space-y-6 lg:sticky lg:top-32 lg:self-start">
          <div><Link to={`/products?brand=${encodeURIComponent(p.brand || '')}`} className="text-volt">{p.brand}</Link><h1 className="display mt-2 text-4xl sm:text-6xl">{p.name}</h1>
            <p className="mt-3 flex items-center gap-2 text-sm">{p.reviewCount ? <><Stars value={p.rating} />{p.rating} from {p.reviewCount} review{p.reviewCount > 1 ? 's' : ''}</> : 'No reviews yet'}</p></div>
          <div><Price p={p} big /><p className="mt-1 text-xs text-stone">Inclusive of all taxes</p></div>
          <VariantPicker product={p} state={v} />
          <p className={`text-sm font-semibold ${v.stock === 0 ? 'text-red-700' : v.stock <= 5 ? 'text-amber-700' : 'text-green-700'}`}>{v.stock === 0 ? 'Out of stock' : v.stock <= 5 ? `Only ${v.stock} left` : 'In stock'}</p>
          <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-black/10 bg-paper p-3 lg:static lg:border-0 lg:p-0">
            <button className="btn-line flex-1 !py-4" disabled={!v.stock} onClick={() => addToCart(p._id, v.variant?._id)}>Add to bag</button>
            <button className="btn-volt flex-1 !py-4" disabled={!v.stock} onClick={async () => { if (await addToCart(p._id, v.variant?._id, 1, false)) navigate('/checkout'); }}>Buy now</button>
            <button className="btn-line !px-4" onClick={() => toggleWish(p._id)} aria-pressed={wished(p._id)} aria-label="Wishlist"><Heart size={18} className={wished(p._id) ? 'fill-volt text-volt' : ''} /></button>
          </div>
          <p className="text-xs text-stone">Buy now adds this item to your bag and opens checkout with everything in the bag.</p>
          <Pincode />
          <div className="border-t border-black/10 pt-6"><h2 className="font-display text-xl font-semibold">Description</h2><p className="mt-2 leading-relaxed whitespace-pre-line text-stone">{p.description}</p></div>
          {p.specifications.length > 0 && <div><h2 className="font-display text-xl font-semibold">Specifications</h2><dl className="mt-2">{[...p.specifications, { key: 'SKU', value: v.variant?.sku || p.sku }].map((s) => <div key={s.key} className="flex justify-between gap-4 border-b border-black/10 py-2 text-sm"><dt className="text-stone">{s.key}</dt><dd className="text-right">{s.value}</dd></div>)}</dl></div>}
        </div>
      </div>
      <section className="mt-24 grid gap-10 lg:grid-cols-2" aria-label="Reviews">
        <div><h2 className="display text-4xl">Ratings and reviews</h2>
          {!reviews.length && <p className="mt-4 text-stone">No approved reviews yet.</p>}
          <ul className="mt-4 divide-y divide-black/10">{reviews.map((r) => <li key={r._id} className="py-4"><Stars value={r.rating} /><p className="mt-1 font-semibold">{r.title}</p><p className="text-stone">{r.comment}</p><p className="mt-1 text-xs text-stone">{r.user?.name || 'Customer'}, {day(r.createdAt)}{r.verifiedPurchase && '. Verified purchase'}</p></li>)}</ul></div>
        <div>{user ? <><h3 className="font-display text-xl font-semibold">Write a review</h3><fieldset className="my-3"><legend className="label">Your rating</legend>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} stars`} aria-pressed={rating === n} className={`mr-1 size-10 border ${n <= rating ? 'border-volt bg-volt text-white' : 'border-black/20'}`}>{n}</button>)}</fieldset>
          <Form fields={[{ name: 'title', label: 'Headline', full: true, required: false }, { name: 'comment', label: 'Your review', type: 'textarea' }]} reset submitLabel="Submit review" onSubmit={async (b) => toast((await api(`/products/${p._id}/reviews`, { method: 'POST', body: { ...b, rating } })).message)} /></> : <p><Link className="font-semibold text-volt underline" to="/login">Sign in</Link> to write a review.</p>}</div>
      </section>
      {related.length > 0 && <section className="mt-24"><h2 className="display mb-8 text-4xl sm:text-5xl">You may also like</h2><Carousel products={related} /></section>}
    </div>
  );
}
export default function ProductPage() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useApi(`/products/${encodeURIComponent(slug)}`, { live: ['catalog:changed'] });
  useTitle(data?.product.name);
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (loading || !data || data.product.slug !== slug) return <Spinner className="min-h-[60vh]" />;
  return <Detail key={data.product._id} data={data} />;
}
