import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useApi, useTitle } from '../hooks';
import { qs } from '../services/api';
import { useShop } from '../context/Shop';
import { Spinner, ErrorBox, Empty, Pager, Overlay } from '../components/ui';
import ProductCard from './ProductCard';

function Filters({ params, set, brands, category }) {
  const chosen = (params.get('brand') || '').split(',').filter(Boolean);
  const [price, setPrice] = useState({ min: params.get('minPrice') || '', max: params.get('maxPrice') || '' });
  const { categories } = useShop();
  const H = ({ children }) => <h3 className="mt-6 mb-2 font-semibold first:mt-0">{children}</h3>;
  return (
    <div className="text-sm">
      <H>{category ? 'In this category' : 'Categories'}</H>
      <ul className="space-y-1.5">{(category ? category.subcategories.map((s) => [s._id, s.name, `/category/${category.slug}/${s.slug}`]) : categories.map((c) => [c._id, c.name, `/category/${c.slug}`])).map(([id, name, to]) => <li key={id}><Link className="hover:text-volt" to={to}>{name}</Link></li>)}</ul>
      <H>Price (₹)</H>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); set({ minPrice: price.min, maxPrice: price.max }); }}>{['min', 'max'].map((k) => <input key={k} className="field !px-2" type="number" min="0" placeholder={k === 'min' ? 'Min' : 'Max'} aria-label={`${k}imum price`} value={price[k]} onChange={(e) => setPrice({ ...price, [k]: e.target.value })} />)}<button className="btn-dark !px-3">Go</button></form>
      {brands.length > 0 && <><H>Brand</H>{brands.map((b) => <label key={b} className="flex items-center gap-2 py-1"><input type="checkbox" className="accent-volt" checked={chosen.includes(b)} onChange={() => set({ brand: (chosen.includes(b) ? chosen.filter((x) => x !== b) : [...chosen, b]).join(',') })} />{b}</label>)}</>}
      <H>Customer rating</H>
      {[4, 3, ''].map((r) => <label key={r} className="flex items-center gap-2 py-1"><input type="radio" name="rating" className="accent-volt" checked={(params.get('rating') || '') === String(r)} onChange={() => set({ rating: r })} />{r ? `${r} stars and up` : 'Any rating'}</label>)}
      <H>Availability</H>
      <label className="flex items-center gap-2"><input type="checkbox" className="accent-volt" checked={params.get('inStock') === '1'} onChange={(e) => set({ inStock: e.target.checked ? '1' : '' })} />In stock only</label>
    </div>
  );
}

export default function Listing() {
  const { category: cslug, subcategory: sslug } = useParams();
  const [params, setParams] = useSearchParams();
  const { categories } = useShop();
  const [sheet, setSheet] = useState(false);
  const category = categories.find((c) => c.slug === cslug);
  const sub = category?.subcategories.find((s) => s.slug === sslug);
  const term = params.get('q');
  const title = term ? `Results for “${term}”` : sub?.name || category?.name || (cslug ? 'Category' : 'All products');
  useTitle(title);
  const query = Object.fromEntries(['brand', 'minPrice', 'maxPrice', 'rating', 'inStock', 'sort', 'page'].map((k) => [k, params.get(k)]));
  const { data, error, loading, reload } = useApi(`/products${qs({ ...query, search: term, category: cslug, subcategory: sslug })}`, { live: ['catalog:changed'] });
  const set = (changes) => {
    const next = new URLSearchParams(params);
    if (!('page' in changes)) next.delete('page');
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };
  const filterProps = { params, set, brands: data?.brands || [], category };
  return (
    <div className="wrap pt-8">
      <nav aria-label="Breadcrumb" className="text-sm text-stone"><Link to="/">Home</Link>{category && <> / <Link to={`/category/${category.slug}`}>{category.name}</Link></>}{sub && <> / {sub.name}</>}</nav>
      <h1 className="display mt-3 text-5xl sm:text-7xl">{title}</h1>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-y border-black/10 py-3">
        <p className="text-sm text-stone" aria-live="polite">{data ? `${data.total} product${data.total === 1 ? '' : 's'}` : ' '}</p>
        <div className="flex gap-3">
          <button className="btn-line !py-2 lg:hidden" onClick={() => setSheet(true)}><SlidersHorizontal size={15} />Filters</button>
          <select className="field !w-auto" aria-label="Sort products" value={params.get('sort') || 'newest'} onChange={(e) => set({ sort: e.target.value })}>{[['newest', 'Newest'], ['popular', 'Best selling'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Top rated'], ['discount', 'Biggest discount']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
      </div>
      <div className="mt-8 grid gap-10 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters"><Filters key={cslug} {...filterProps} />{[...params.keys()].some((k) => k !== 'q') && <button className="mt-6 text-sm font-semibold text-volt underline" onClick={() => setParams(term ? { q: term } : {})}>Clear filters</button>}</aside>
        <div>
          {error ? <ErrorBox error={error} retry={reload} /> : loading && !data ? <Spinner /> : !data?.items.length ? <Empty title="Nothing matches yet">Try removing a filter or searching for something broader.<div><Link className="btn-dark mt-6" to="/products">See all products</Link></div></Empty> : <>
            <div className={`grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4 ${loading ? 'opacity-50' : ''}`}>{data.items.map((p) => <ProductCard key={p._id} product={p} />)}</div>
            <Pager page={data.page} pages={data.pages} onChange={(page) => { set({ page: String(page) }); window.__lenis ? window.__lenis.scrollTo(0) : window.scrollTo(0, 0); }} />
          </>}
        </div>
      </div>
      <Overlay open={sheet} onClose={() => setSheet(false)} side="left" title="Filters"><Filters {...filterProps} /><button className="btn-dark mt-8 w-full" onClick={() => setSheet(false)}>Show results</button></Overlay>
    </div>
  );
}
