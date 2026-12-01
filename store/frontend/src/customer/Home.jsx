import { lazy, Suspense, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, Navigation, A11y } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import { useEffect, useState } from 'react';
import { useApi, useTitle } from '../hooks';
import { asset } from '../services/api';
import { recentlyViewed } from '../utils/format';
import { Spinner, ErrorBox } from '../components/ui';
import { gsap, useGSAP, useScrollEffects, reduced } from '../animations';
import ProductCard from './ProductCard';

const HeroScene = lazy(() => import('./HeroScene'));
const ProductShowcase = lazy(() => import('./ProductShowcase'));
// Loads its children only once the visitor scrolls close, so the 3D code is not fetched up front
function NearViewport({ children, height }) {
  const ref = useRef();
  const [near, setNear] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); o.disconnect(); } }, { rootMargin: '500px' }); o.observe(ref.current); return () => o.disconnect(); }, []);
  return <div ref={ref} style={near ? undefined : { minHeight: height }}>{near && children}</div>;
}
const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

const Heading = ({ title, to, note }) => (
  <div data-rise className="mb-8 flex flex-wrap items-end justify-between gap-3"><div><h2 className="display text-4xl sm:text-6xl">{title}</h2>{note && <p className="mt-3 text-stone">{note}</p>}</div>{to && <Link to={to} className="border-b border-current pb-0.5 text-sm font-semibold">View all</Link>}</div>
);
export function Carousel({ products, dark }) {
  return (
    <Swiper modules={[Navigation, A11y]} navigation spaceBetween={16} slidesPerView={1.6} breakpoints={{ 640: { slidesPerView: 2.6 }, 900: { slidesPerView: 3.4 }, 1200: { slidesPerView: 4.3 } }}>
      {products.map((p) => <SwiperSlide key={p._id}><ProductCard product={p} dark={dark} /></SwiperSlide>)}
    </Swiper>
  );
}
const Shelf = ({ title, to, products, note }) => products?.length > 0 && <section className="wrap mt-24"><Heading title={title} to={to} note={note} /><Carousel products={products} /></section>;

function Hero({ banners }) {
  const ref = useRef();
  const [index, setIndex] = useState(0);
  const banner = banners[Math.min(index, banners.length - 1)] || { title: 'Everything worth owning', ctaText: 'Shop all products', ctaUrl: '/products' };
  useGSAP(() => {
    if (reduced()) return;
    gsap.fromTo('.swiper-slide-active .word > span', { yPercent: 110 }, { yPercent: 0, duration: 1, ease: 'power4.out', stagger: 0.07 });
  }, { scope: ref, dependencies: [index, banners.length] });
  const slides = banners.length ? banners : [banner];
  return (
    <section ref={ref} className="relative overflow-hidden bg-ink text-white">
      <div className="absolute inset-0 bg-[radial-gradient(60%_70%_at_75%_45%,rgba(74,46,232,.38),transparent_70%)]" />
      <div className="wrap relative grid items-center lg:min-h-[640px] lg:grid-cols-[1.05fr_1fr]">
        <Swiper className="w-full min-w-0 !pb-10" modules={[Autoplay, Pagination, A11y]} pagination={{ clickable: true }} onSlideChange={(s) => setIndex(s.realIndex)} autoplay={reduced() || slides.length < 2 ? false : { delay: 7000, pauseOnMouseEnter: true }} autoHeight>
          {slides.map((b, i) => (
            <SwiperSlide key={b._id || i}>
              <div className="py-12 lg:py-20">
                {b.subtitle && <p className="mb-5 text-lg text-volt-soft">{b.subtitle}</p>}
                <h1 className="display text-[clamp(3.2rem,7.6vw,7.5rem)]">{b.title.split(' ').map((w, k) => <span key={k} className="word mr-[0.22em] inline-block overflow-hidden pb-[0.08em] align-bottom"><span className="inline-block">{w}</span></span>)}</h1>
                {b.description && <p className="mt-6 max-w-md text-lg text-white/70">{b.description}</p>}
                {b.ctaText && <Link to={b.ctaUrl || '/products'} className="btn mt-8 bg-white !px-7 !py-4 text-ink hover:bg-volt hover:text-white">{b.ctaText}</Link>}
                {(b.desktopImage || b.mobileImage) && <picture><source media="(max-width: 767px)" srcSet={asset(b.mobileImage || b.desktopImage)} /><img src={asset(b.desktopImage || b.mobileImage)} alt="" className="mt-8 aspect-[16/7] w-full object-cover" /></picture>}
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
        <div className="h-[360px] min-w-0 sm:h-[440px] lg:h-[600px]">{hasWebGL() && <Suspense fallback={<Spinner className="h-full" />}><HeroScene /></Suspense>}</div>
      </div>
    </section>
  );
}

function Countdown({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((new Date(until) - now) / 1000));
  return <div className="flex gap-3" aria-label="Time left">{[['days', Math.floor(s / 86400)], ['hours', Math.floor(s / 3600) % 24], ['min', Math.floor(s / 60) % 60], ['sec', s % 60]].map(([l, v]) => <div key={l} className="w-16 border border-white/25 py-2 text-center"><div className="font-display text-3xl tabular-nums">{String(v).padStart(2, '0')}</div><div className="text-xs text-white/60">{l}</div></div>)}</div>;
}

// Pinned horizontal showcase on desktop, native swipe on touch screens
function Showcase({ products }) {
  const section = useRef(), track = useRef();
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const distance = () => Math.max(0, track.current.scrollWidth - section.current.clientWidth);
      gsap.to(track.current, { x: () => -distance(), ease: 'none', scrollTrigger: { trigger: section.current, start: 'top 64px', end: () => `+=${distance()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true } });
    });
  }, { scope: section, dependencies: [products.length] });
  return (
    <section ref={section} className="mt-24 overflow-x-auto bg-ink py-14 text-white lg:overflow-hidden">
      <div ref={track} className="flex w-max items-center gap-6 px-4 sm:px-8">
        <div className="w-[min(420px,75vw)] shrink-0 pr-6"><h2 className="display text-5xl sm:text-7xl">Best sellers</h2><p className="mt-5 max-w-xs text-white/60">What shoppers are buying most.</p><Link to="/products?sort=popular" className="mt-6 inline-block border-b border-white pb-0.5 text-sm font-semibold">View all</Link></div>
        {products.map((p) => <div key={p._id} className="w-[230px] shrink-0 lg:w-[270px]"><ProductCard product={p} dark /></div>)}
      </div>
    </section>
  );
}

const ImageTile = ({ b, className = '' }) => (
  <Link to={b.ctaUrl || '/products'} data-reveal className={`group relative block overflow-hidden bg-ink text-white ${className}`}>
    <picture>{b.mobileImage && <source media="(max-width: 767px)" srcSet={asset(b.mobileImage)} />}<img data-parallax src={asset(b.desktopImage || b.mobileImage)} alt="" loading="lazy" className="absolute inset-x-0 -top-[7%] h-[114%] w-full object-cover object-right transition-opacity group-hover:opacity-80" /></picture>
    <div className="relative flex h-full flex-col justify-end bg-gradient-to-t from-black/75 to-transparent p-6 sm:p-9">{b.subtitle && <p className="text-white/80">{b.subtitle}</p>}<h3 className="display mt-1 max-w-md text-4xl">{b.title}</h3>{b.description && <p className="mt-2 text-white/80">{b.description}</p>}{b.ctaText && <span className="mt-4 w-fit border-b border-white text-sm font-semibold">{b.ctaText}</span>}</div>
  </Link>
);

export default function Home() {
  useTitle('');
  const { data, error, loading, reload } = useApi('/store/home', { live: ['catalog:changed'] });
  const [ids] = useState(() => recentlyViewed.get());
  const recent = useApi(ids.length ? `/products?ids=${ids.join(',')}&limit=10` : null).data?.items;
  const root = useRef();
  useScrollEffects(root, [!!data]);
  if (loading && !data) return <Spinner className="min-h-[70vh]" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const of = (p) => data.banners.filter((b) => b.placement === p);
  return (
    <div ref={root}>
      <Hero banners={of('hero')} />
      {of('promo').length > 0 && <section className="wrap mt-6"><Swiper modules={[Pagination, A11y]} spaceBetween={16} slidesPerView={1} breakpoints={{ 900: { slidesPerView: 2 } }} pagination={{ clickable: true }}>{of('promo').map((b) => <SwiperSlide key={b._id}><ImageTile b={b} className="h-[300px]" /></SwiperSlide>)}</Swiper></section>}
      <section className="wrap mt-24"><Heading title="Shop by category" to="/products" />
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-7">
          {data.categories.map((c, i) => <li key={c._id} className={i === 0 ? 'col-span-2 row-span-2' : ''}><Link to={`/category/${c.slug}`} className="group flex h-full flex-col"><div className="min-h-0 flex-1 overflow-hidden bg-mist">{c.image && <img src={asset(c.image)} alt="" loading="lazy" className="aspect-[4/5] h-full w-full object-cover transition duration-500 group-hover:scale-105" />}</div><span className="mt-2 text-sm font-semibold">{c.name}</span></Link></li>)}
        </ul>
      </section>
      <Shelf title="Trending now" products={data.trending} />
      {data.bestSellers.length > 0 && <Showcase products={data.bestSellers} />}
      <Shelf title="New arrivals" to="/products?sort=newest" products={data.newArrivals} />
      {data.deals.length > 0 && <section className="wrap mt-24"><Heading title="Today’s deals" to="/products?sort=discount" note="The biggest markdowns in stock right now." /><div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">{data.deals.map((p) => <ProductCard key={p._id} product={p} />)}</div></section>}
      {data.flashSale && <section className="mt-24 bg-volt py-16 text-white"><div className="wrap"><div className="mb-10 flex flex-wrap items-end justify-between gap-6"><div><h2 className="display text-5xl sm:text-7xl">{data.flashSale.name}</h2><p className="mt-3 text-white/80">{data.flashSale.tagline}</p></div><Countdown until={data.flashSale.endsAt} /></div><Carousel products={data.flashSale.products} dark /></div></section>}
      {data.brands.length > 0 && <section className="wrap mt-24"><Heading title="Featured brands" /><ul className="grid grid-cols-2 border-t border-l border-black/15 sm:grid-cols-4 lg:grid-cols-6">{data.brands.map((b) => <li key={b.name} className="border-r border-b border-black/15"><Link to={`/products?brand=${encodeURIComponent(b.name)}`} className="grid h-28 place-items-center px-2 text-center font-display text-2xl font-semibold transition-colors hover:bg-ink hover:text-white">{b.name}</Link></li>)}</ul></section>}
      {of('collection').length > 0 && <section className="wrap mt-24"><Heading title="Collections" /><Swiper modules={[Pagination, A11y]} spaceBetween={16} slidesPerView={1.1} breakpoints={{ 900: { slidesPerView: 2 } }}>{of('collection').map((b) => <SwiperSlide key={b._id}><ImageTile b={b} className="h-[460px]" /></SwiperSlide>)}</Swiper></section>}
      {data.recommended.length >= 3 && hasWebGL() && <NearViewport height={720}><Suspense fallback={<Spinner className="h-[720px]" />}><ProductShowcase products={data.recommended} /></Suspense></NearViewport>}
      {data.festivals.map((f) => <section key={f._id} className="wrap mt-24"><div data-rise className="grid gap-8 bg-ink p-6 text-white sm:p-12 lg:grid-cols-[1fr_2fr]"><div><h2 className="display text-5xl">{f.name}</h2><p className="mt-4 text-white/70">{f.tagline}</p>{f.endsAt && <p className="mt-4 text-sm text-volt-soft">Ends {new Date(f.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}</p>}<Link to="/products?sort=discount" className="btn mt-6 bg-white text-ink">Shop offers</Link></div><div className="min-w-0">{f.products.length > 0 && <Carousel products={f.products} dark />}</div></div></section>)}
      <Shelf title="Recommended for you" products={data.recommended} note="Our current picks." />
      <Shelf title="Recently viewed" products={recent} />
    </div>
  );
}
