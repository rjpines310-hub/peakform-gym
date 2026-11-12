import type { ReactNode } from 'react';

/** Dark banner used at the top of public pages. */
export function PageHero({ eyebrow, title, highlight, children }: { eyebrow: string; title: string; highlight?: string; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-paper-2 pt-32 pb-16 md:pt-40 md:pb-20">
      <div className="stripe-bg absolute inset-0 opacity-60" aria-hidden />
      <div className="anim-slash-in absolute top-0 right-16 hidden h-full w-4 rotate-[24deg] bg-brand md:block" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="eyebrow anim-fade-in mb-4">{eyebrow}</p>
        <h1 className="display text-6xl md:text-8xl">
          <span className="line-mask">
            <span>
              {title} {highlight && <span className="text-brand-deep">{highlight}</span>}
            </span>
          </span>
        </h1>
        {children && (
          <div className="page-enter mt-5 max-w-2xl text-lg text-muted" style={{ animationDelay: '250ms' }}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
