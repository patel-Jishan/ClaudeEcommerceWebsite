import { useState } from 'react';
export function useVariant(product) {
  const list = product?.variants || [];
  const [chosen, setChosen] = useState(null);
  const variant = list.find((v) => v._id === chosen) || list.find((v) => v.stock > 0) || list[0] || null;
  return { variant, setChosen, stock: variant ? variant.stock : product?.stock || 0 };
}
export default function VariantPicker({ product, state }) {
  const { variant, setChosen } = state;
  const list = product.variants || [];
  if (!list.length) return null;
  const group = (key, other, title) => {
    const values = [...new Set(list.map((v) => v[key]).filter(Boolean))];
    if (!values.length) return null;
    return (
      <fieldset><legend className="label">{title}: {variant?.[key]}</legend><div className="flex flex-wrap gap-2">
        {values.map((val) => {
          // Prefer the combination that keeps the other choice
          const match = list.find((v) => v[key] === val && v[other] === variant?.[other]) || list.find((v) => v[key] === val);
          return <button type="button" key={val} onClick={() => setChosen(match._id)} aria-pressed={variant?.[key] === val} className={`min-w-11 rounded-[3px] border px-3 py-2 text-sm ${variant?.[key] === val ? 'border-ink bg-ink text-white' : 'border-black/20'} ${match.stock ? '' : 'line-through opacity-40'}`}>{val}</button>;
        })}
      </div></fieldset>
    );
  };
  return <div className="space-y-3">{group('color', 'size', 'Colour')}{group('size', 'color', 'Size')}</div>;
}
