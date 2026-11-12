import { useMemo, useState } from 'react';
import { Coffee, Cookie, Dumbbell, Package, Search, Shirt, Store } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { FadeImage, Reveal } from '../components/motion';
import { Badge, EmptyState, ErrorState, SkeletonRows } from '../components/ui';
import { useApi } from '../lib/useApi';
import { money } from '../lib/format';
import { assetUrl } from '../lib/api';

interface ShopProduct {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  image?: string | null;
  inStock: boolean;
  price: string | number;
}

const categoryIcon = (c: string) => {
  const k = c.toLowerCase();
  if (/drink|beverage/.test(k)) return Coffee;
  if (/snack|food|bar/.test(k)) return Cookie;
  if (/merch|apparel|shirt|towel/.test(k)) return Shirt;
  if (/gear|equipment|accessor/.test(k)) return Dumbbell;
  return Package;
};

const Shop = () => {
  const { data, loading, error, reload } = useApi<ShopProduct[]>('/public/products');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  const categories = useMemo(() => ['All', ...new Set((data ?? []).map((p) => p.category))], [data]);
  const shown = (data ?? []).filter((p) => (category === 'All' || p.category === category) && `${p.name} ${p.description ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <PageHero eyebrow="Pro shop" title="Products &" highlight="Merch">
        Drinks, supplements, gear and PEAKFORM merch — available at the front desk.
      </PageHero>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
          </div>
          {categories.length > 2 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
              {categories.map((c) => (
                <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c} className={`btn btn-sm ${category === c ? 'btn-primary' : 'btn-outline'}`}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && <SkeletonRows rows={4} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data && !shown.length && (
          <EmptyState icon={Store} title={data.length ? 'No matching products' : 'Shop coming soon'}>
            {data.length ? 'Try a different search or category.' : 'Our product range is being stocked. Check back soon.'}
          </EmptyState>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((p, i) => {
            const Icon = categoryIcon(p.category);
            return (
              <Reveal key={p.id} delay={(i % 4) * 80}>
                <div className={`card card-hover group flex h-full flex-col overflow-hidden ${p.inStock ? '' : 'opacity-70'}`}>
                  <div className="stripe-bg relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-paper-2">
                    {p.image ? (
                      <FadeImage src={assetUrl(p.image)} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    ) : (
                      <div className="rounded-2xl bg-brand-soft p-5 transition-colors duration-300 group-hover:bg-brand">
                        <Icon className="h-12 w-12 text-brand-deep transition-colors duration-300 group-hover:text-ink" />
                      </div>
                    )}
                    {/* Solid white backing keeps the badges readable over light photos */}
                    <div className="absolute top-3 left-3 rounded-full bg-white shadow-sm">
                      <Badge tone="gray">{p.category}</Badge>
                    </div>
                    <div className="absolute top-3 right-3 rounded-full bg-white shadow-sm">{p.inStock ? <Badge tone="green">In stock</Badge> : <Badge tone="red">Sold out</Badge>}</div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-xl font-extrabold uppercase italic">{p.name}</h3>
                    {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>}
                    <div className="mt-auto pt-4">
                      <p className="font-display text-3xl font-extrabold text-brand-deep">{money(p.price)}</p>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>

        {!!data?.length && <p className="mt-10 text-center text-sm text-muted">All products are sold at the front desk. Cash, GCash, Maya and bank transfer accepted.</p>}
      </section>
    </div>
  );
};

export default Shop;
