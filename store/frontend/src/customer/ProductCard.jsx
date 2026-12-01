import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, Eye, Plus } from 'lucide-react';
import { inr } from '../utils/format';
import { asset } from '../services/api';
import { useShop } from '../context/Shop';
import { Overlay, Stars } from '../components/ui';
import VariantPicker, { useVariant } from './VariantPicker';

export const Price = ({ p, big }) => (
  <span className={`flex flex-wrap items-baseline gap-x-2 ${big ? 'text-3xl' : 'text-sm'}`}>
    <span className="font-semibold">{inr(p.sellingPrice)}</span>
    {p.discountPercent > 0 && <><s className="text-stone" style={{ fontSize: big ? '1rem' : undefined }}>{inr(p.price)}</s><span className="font-semibold text-volt" style={{ fontSize: big ? '1rem' : undefined }}>{p.discountPercent}% off</span></>}
  </span>
);

function QuickView({ product: p, open, onClose }) {
  const { addToCart } = useShop();
  const v = useVariant(p);
  return (
    <Overlay open={open} onClose={onClose} title={p.name}>
      <div className="grid gap-6 sm:grid-cols-2">
        <img src={asset(p.images[0])} alt={p.name} className="aspect-[4/5] w-full object-cover" />
        <div className="space-y-4">
          <p className="text-stone">{p.brand}</p><Price p={p} /><p className="line-clamp-4 text-sm leading-relaxed">{p.description}</p>
          <VariantPicker product={p} state={v} />
          <div className="flex flex-wrap gap-3"><button className="btn-volt" disabled={!v.stock} onClick={async () => { if (await addToCart(p._id, v.variant?._id)) onClose(); }}>{v.stock ? 'Add to bag' : 'Out of stock'}</button><Link className="btn-line" to={`/product/${p.slug}`} onClick={onClose}>View full details</Link></div>
        </div>
      </div>
    </Overlay>
  );
}

export default function ProductCard({ product: p, dark }) {
  const { addToCart, toggleWish, wished } = useShop();
  const [quick, setQuick] = useState(false);
  const liked = wished(p._id);
  return (
    <article className="group">
      <div className="relative overflow-hidden bg-mist">
        <Link to={`/product/${p.slug}`} aria-label={p.name}>
          <img src={asset(p.images[0])} alt="" loading="lazy" width="800" height="1000" className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.04]" />
          {p.images[1] && <img src={asset(p.images[1])} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:opacity-100" />}
        </Link>
        {p.stock === 0 && <span className="absolute top-3 left-3 bg-ink px-2 py-1 text-xs text-white">Sold out</span>}
        <motion.button whileTap={{ scale: 0.8 }} onClick={() => toggleWish(p._id)} aria-pressed={liked} aria-label={liked ? `Remove ${p.name} from wishlist` : `Save ${p.name} to wishlist`} className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-white/90 text-ink"><Heart size={17} className={liked ? 'fill-volt text-volt' : ''} /></motion.button>
        <div className="absolute inset-x-2 bottom-2 flex justify-end gap-2 transition duration-300 md:translate-y-14 md:group-focus-within:translate-y-0 md:group-hover:translate-y-0">
          <button onClick={() => setQuick(true)} aria-label={`Quick view ${p.name}`} className="grid size-10 place-items-center rounded-[3px] bg-white text-ink hover:bg-ink hover:text-white"><Eye size={17} /></button>
          <button disabled={!p.stock} onClick={() => (p.variants?.length ? setQuick(true) : addToCart(p._id))} aria-label={`Add ${p.name} to bag`} className="flex h-10 items-center justify-center gap-2 rounded-[3px] bg-ink px-3 text-sm font-semibold text-white hover:bg-volt disabled:opacity-40 md:flex-1"><Plus size={16} /><span className="hidden md:inline">{p.variants?.length ? 'Choose options' : 'Add to bag'}</span></button>
        </div>
      </div>
      <div className="mt-3 space-y-1">
        <p className={`text-xs ${dark ? 'text-white/60' : 'text-stone'}`}>{p.brand}</p>
        <h3 className="line-clamp-2 font-medium leading-snug"><Link to={`/product/${p.slug}`}>{p.name}</Link></h3>
        {p.reviewCount > 0 && <p className="flex items-center gap-1 text-xs"><Stars value={p.rating} size={12} />({p.reviewCount})</p>}
        <Price p={p} />
      </div>
      {quick && <QuickView product={p} open={quick} onClose={() => setQuick(false)} />}
    </article>
  );
}
