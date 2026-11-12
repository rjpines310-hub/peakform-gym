import { useMemo, useState } from 'react';
import { Expand, Images } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { FadeImage, Reveal } from '../components/motion';
import Lightbox, { thumb, type LightboxImage } from '../components/Lightbox';
import { EmptyState, ErrorState, SkeletonRows } from '../components/ui';
import { useApi } from '../lib/useApi';

const Gallery = () => {
  const { data, loading, error, reload } = useApi<LightboxImage[]>('/public/gallery');
  const [category, setCategory] = useState('All');
  const [open, setOpen] = useState<number | null>(null);

  const categories = useMemo(() => ['All', ...new Set((data ?? []).map((g) => g.category ?? 'Other'))], [data]);
  const shown = useMemo(() => (data ?? []).filter((g) => category === 'All' || g.category === category), [data, category]);

  return (
    <div>
      <PageHero eyebrow="Gallery" title="Inside" highlight="PEAKFORM">
        Take a look around — the floor, the classes and the community that keeps showing up.
      </PageHero>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {categories.length > 2 && (
          <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter photos by category">
            {categories.map((c) => (
              <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c} className={`btn btn-sm ${category === c ? 'btn-primary' : 'btn-outline'}`}>
                {c}
                {c !== 'All' && <span className="text-xs opacity-60">{(data ?? []).filter((g) => g.category === c).length}</span>}
              </button>
            ))}
          </div>
        )}

        {loading && <SkeletonRows rows={4} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data && !shown.length && (
          <EmptyState icon={Images} title="Photos coming soon">
            We're putting together shots of the gym. Check back soon.
          </EmptyState>
        )}

        {/* Masonry via CSS columns keeps each photo's natural shape */}
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {shown.map((g, i) => (
            <Reveal key={g.id} delay={(i % 3) * 90} className="mb-4 break-inside-avoid">
              <button
                onClick={() => setOpen(i)}
                className="group relative block w-full overflow-hidden rounded-xl bg-paper-3 focus-visible:outline-offset-4"
                aria-label={`View photo${g.caption ? `: ${g.caption}` : ''}`}
              >
                <FadeImage src={thumb(g.url)} alt={g.caption ?? 'Gym photo'} loading="lazy" className="w-full transition-transform duration-700 ease-(--ease-snap) group-hover:scale-105" />
                <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-black/75 via-black/10 to-transparent p-4 text-left opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <span className="font-display text-xs font-bold tracking-widest text-brand uppercase">{g.category}</span>
                  {g.caption && <span className="font-semibold text-white">{g.caption}</span>}
                </div>
                <span className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-ink opacity-0 shadow transition-opacity duration-300 group-hover:opacity-100" aria-hidden>
                  <Expand className="h-4 w-4" />
                </span>
              </button>
            </Reveal>
          ))}
        </div>
      </section>

      {open !== null && <Lightbox images={shown} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
};

export default Gallery;
