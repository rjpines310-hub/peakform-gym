import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarCheck, Clock, Dumbbell, LineChart, QrCode, Users, Zap } from 'lucide-react';
import { Counter, FadeImage, Reveal, Spotlight, Tilt, prefersReducedMotion, useParallax } from '../components/motion';
import { ClassRow, PlanCard, TrainerCard, bestValueId, planPeriod, trainerName } from '../components/cards';
import Logo from '../components/Logo';
import { SkeletonRows } from '../components/ui';
import { full, thumb, type LightboxImage } from '../components/Lightbox';
import { useSettings } from '../context/SettingsContext';
import { useApi } from '../lib/useApi';
import { money, time } from '../lib/format';
import type { GymClass, Plan, Trainer } from '../lib/types';

const FALLBACK_HERO = [
  'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800&q=75&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=75&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517438322307-e67111335449?w=800&q=75&auto=format&fit=crop',
];

const SLIDE_MS = 6000;

/** Round-robin across categories: Facility, Training, Classes, Facility, … */
const interleave = (items: LightboxImage[]) => {
  const groups = new Map<string, LightboxImage[]>();
  items.forEach((g) => groups.set(g.category ?? '', [...(groups.get(g.category ?? '') ?? []), g]));
  const out: LightboxImage[] = [];
  for (let i = 0; out.length < items.length; i++) groups.forEach((list) => list[i] && out.push(list[i]));
  return out;
};

/** Cross-fading, slowly zooming slideshow with story-style progress bars. */
function HeroSlides({ slides }: { slides: LightboxImage[] }) {
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set([0, 1]));
  const reduced = prefersReducedMotion();

  const go = useCallback(
    (i: number) => {
      setIndex((cur) => {
        if (cur !== i) setPrev(cur);
        return i;
      });
      setLoaded((s) => new Set(s).add(i).add((i + 1) % slides.length));
    },
    [slides.length],
  );

  useEffect(() => {
    if (paused || reduced || slides.length < 2) return;
    const t = setTimeout(() => go((index + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, paused, reduced, slides.length, go]);

  const current = slides[index];
  return (
    <div className="absolute inset-0" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="parallax absolute -inset-5" style={{ '--depth': '10px' } as CSSProperties}>
        {slides.map((s, i) => (
          <div key={s.id} className={`absolute inset-0 transition-opacity duration-[1200ms] ease-out ${i === index ? 'opacity-100' : 'opacity-0'}`} aria-hidden={i !== index}>
            {loaded.has(i) && <img src={full(s.url)} alt={i === index ? (s.caption ?? 'Inside PEAKFORM') : ''} className={`h-full w-full object-cover ${i === index || i === prev ? 'hero-kb' : ''}`} />}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/75 via-black/5 to-black/20" />

      <div className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-7 lg:pl-12">
        {current?.caption && (
          <p key={current.id} className="page-enter mb-4 max-w-md text-white">
            {current.category && <span className="block font-display text-xs font-bold tracking-[0.2em] text-brand uppercase">{current.category}</span>}
            <span className="font-display text-2xl font-extrabold uppercase italic sm:text-3xl">{current.caption}</span>
          </p>
        )}
        {slides.length > 1 && (
          <div className="flex gap-1.5" role="tablist" aria-label="Hero photos">
            {slides.map((s, i) => (
              <button key={s.id} onClick={() => go(i)} role="tab" aria-selected={i === index} aria-label={`Show photo ${i + 1}`} className="group h-6 flex-1 py-2.5">
                <span className="block h-1 overflow-hidden rounded-full bg-white/30 transition-colors group-hover:bg-white/50">
                  <span
                    key={i === index ? `on-${index}` : 'off'}
                    className={`block h-full rounded-full bg-brand ${i < index ? 'w-full' : i === index ? (paused || reduced ? 'w-full' : 'slide-progress') : 'w-0'}`}
                    style={{ '--slide-ms': `${SLIDE_MS}ms` } as CSSProperties}
                  />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const TICKER = ['Strength', 'HIIT', 'Boxing', 'Yoga', 'Mobility', 'Powerlifting', 'Conditioning', 'Community'];

const smallFeatures = [
  { icon: CalendarCheck, title: 'Book in seconds', text: 'Reserve classes online. Full? Join the waitlist and get auto-booked when a spot opens.' },
  { icon: QrCode, title: 'Tap-in check-in', text: 'Your phone is your pass — scan your QR at the desk and start training.' },
  { icon: LineChart, title: 'Track progress', text: 'Log workouts, measurements and goals, and watch the chart climb.' },
  { icon: Dumbbell, title: 'Serious equipment', text: 'Racks, platforms, plates and dumbbells for every level.' },
];

const d = (ms: number) => ({ '--d': `${ms}ms`, animationDelay: `${ms}ms` }) as CSSProperties;

/** One row of an endlessly scrolling band. Children are rendered twice so the loop is seamless. */
function Ticker({ children, reverse, speed = '40s', className = '' }: { children: ReactNode; reverse?: boolean; speed?: string; className?: string }) {
  return (
    <div className={`overflow-hidden ${className}`}>
      <div className={`marquee ${reverse ? 'marquee-reverse' : ''}`} style={{ '--speed': speed } as CSSProperties}>
        <div className="flex shrink-0 items-center">{children}</div>
        <div className="flex shrink-0 items-center" aria-hidden>
          {children}
        </div>
      </div>
    </div>
  );
}

const Home = () => {
  const { settings } = useSettings();
  const stats = useApi<{ activeMembers: number; trainers: number; classesThisWeek: number; plans: number }>('/public/stats');
  const plans = useApi<Plan[]>('/public/plans');
  const classes = useApi<GymClass[]>('/public/classes');
  const trainers = useApi<Trainer[]>('/public/trainers');
  const gallery = useApi<LightboxImage[]>('/public/gallery');
  const hero = useParallax<HTMLElement>();

  const best = bestValueId(plans.data ?? []);
  const title = settings.heroTitle || 'REACH YOUR';
  const highlight = settings.heroHighlight || 'PEAK FORM.';
  const photos = gallery.data ?? [];
  // Up to 6 slides, mixing categories so the hero shows the floor, training and classes.
  const heroSlides: LightboxImage[] = photos.length >= 3 ? interleave(photos).slice(0, 6) : FALLBACK_HERO.map((url, i) => ({ id: `f${i}`, url }));
  const nextClass = (classes.data ?? []).find((c) => new Date(c.schedule) > new Date());
  const spotsLeft = nextClass ? Math.max(0, nextClass.capacity - nextClass.bookedCount) : 0;
  const bigTile = photos.find((p) => p.category === 'Classes') ?? photos[0];
  const rowA = photos.slice(0, Math.ceil(photos.length / 2));
  const rowB = photos.slice(Math.ceil(photos.length / 2));

  return (
    <div className="overflow-x-clip">
      {/* ================= HERO ================= */}
      <section ref={hero.ref} onMouseMove={hero.onMouseMove} onMouseLeave={hero.onMouseLeave} className="relative overflow-hidden bg-paper pt-24 lg:flex lg:min-h-[max(100svh,720px)] lg:items-center lg:pb-16">
        {/* drifting outlined wordmark */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 opacity-[0.07] select-none" aria-hidden>
          <Ticker speed="60s">
            {Array.from({ length: 4 }, (_, i) => (
              <span key={i} className="display text-outline pr-16 text-[18vw] leading-none">
                PEAKFORM
              </span>
            ))}
          </Ticker>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="lg:w-[44%]">
            <p className="page-enter mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-semibold shadow-sm" style={d(100)}>
              <span className="live-dot h-2 w-2 rounded-full bg-emerald-500" />
              {stats.data ? (
                <>
                  <Counter value={stats.data.activeMembers} /> active members and counting
                </>
              ) : (
                settings.tagline || 'Fitness · Strength · Conditioning'
              )}
            </p>
            <h1 className="display text-[clamp(3.2rem,7.5vw,6.5rem)] whitespace-nowrap max-[420px]:whitespace-normal">
              <span className="line-mask">
                <span style={d(150)}>{title}</span>
              </span>
              <span className="line-mask">
                <span className="text-gradient" style={d(330)}>
                  {highlight}
                </span>
              </span>
            </h1>
            <p className="page-enter mt-6 max-w-xl text-lg text-fg/70 md:text-xl" style={d(600)}>
              {settings.heroSubtitle || 'Expert coaching, high-energy classes and a community that pushes you further — every single day.'}
            </p>
            <div className="page-enter mt-9 flex flex-col gap-3 sm:flex-row" style={d(750)}>
              <Link to="/register" className="btn btn-primary btn-lg btn-shine group">
                Start training <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link to="/classes" className="btn btn-outline btn-lg">
                See the schedule
              </Link>
            </div>
          </div>
        </div>

        {/* Big slanted photo panel: black + yellow stripes run parallel to the cut, like the logo */}
        {/* Width = right half minus the stripes, so it never collides with the text column at any screen size. */}
        <div className="relative mt-12 h-[min(82vw,560px)] lg:absolute lg:top-20 lg:right-0 lg:bottom-0 lg:mt-0 lg:h-auto lg:w-[calc(50%-10px)]">
          {/* The slant lives on the outer layer; the wipe-in animation runs on the inner one (both use clip-path). */}
          <div className="hero-cut absolute inset-y-0 right-0 hidden w-[calc(100%+46px)] lg:block" aria-hidden>
            <div className="anim-slash-in h-full w-full bg-ink" style={{ animationDelay: '200ms' }} />
          </div>
          <div className="hero-cut absolute inset-y-0 right-0 hidden w-[calc(100%+24px)] lg:block" aria-hidden>
            <div className="anim-slash-in h-full w-full bg-brand" style={{ animationDelay: '320ms' }} />
          </div>
          <div className="hero-cut absolute inset-0 overflow-hidden">
            <div className="anim-slash-in absolute inset-0 bg-ink" style={{ animationDelay: '440ms' }}>
              <HeroSlides slides={heroSlides} />
            </div>
          </div>

          {nextClass && (
            <div className="parallax absolute top-4 left-4 z-20 lg:top-auto lg:bottom-[24%] lg:-left-10" style={{ '--depth': '-16px' } as CSSProperties}>
              <Link to="/classes" className="anim-float page-enter flex items-center gap-3 rounded-2xl border border-line bg-white/95 p-3 pr-5 shadow-2xl backdrop-blur" style={d(1100)}>
                <span className="rounded-xl bg-brand p-2.5">
                  <Zap className="h-5 w-5 text-ink" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[11px] font-bold tracking-widest text-muted uppercase">Next class</span>
                  <span className="block font-display text-lg font-extrabold uppercase italic">{nextClass.name}</span>
                  <span className="flex items-center gap-1 text-xs text-fg/70">
                    <Clock className="h-3 w-3" /> {new Date(nextClass.schedule).toLocaleDateString(undefined, { weekday: 'short' })} {time(nextClass.schedule)} ·{' '}
                    <span className={spotsLeft <= 3 ? 'font-semibold text-red-700' : ''}>{spotsLeft ? `${spotsLeft} spots left` : 'Waitlist open'}</span>
                  </span>
                </span>
              </Link>
            </div>
          )}
          {!!stats.data?.trainers && (
            <div className="parallax absolute top-8 right-8 z-20 hidden lg:block" style={{ '--depth': '-22px' } as CSSProperties}>
              <Link to="/trainers" className="anim-float page-enter block rounded-2xl bg-ink/90 p-4 text-white shadow-2xl backdrop-blur" style={{ ...d(1250), animationDuration: '6s' }}>
                <p className="font-display text-4xl leading-none font-extrabold text-brand">
                  <Counter value={stats.data.trainers} />
                </p>
                <p className="text-xs font-semibold tracking-widest uppercase">Expert coaches</p>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ================= CROSSING TICKERS ================= */}
      <section className="relative z-10 h-40 sm:h-48" aria-label="What we train">
        <div className="absolute inset-x-[-5%] top-1/2 -translate-y-1/2 -rotate-3 bg-brand py-4 shadow-lg">
          <Ticker reverse speed="45s">
            {TICKER.map((t) => (
              <span key={t} className="flex items-center gap-6 pr-6 font-display text-3xl font-extrabold text-ink uppercase italic sm:text-4xl">
                {t} <span className="h-3 w-3 rotate-45 bg-ink" />
              </span>
            ))}
          </Ticker>
        </div>
        <div className="absolute inset-x-[-5%] top-1/2 -translate-y-1/2 rotate-2 bg-ink py-4 shadow-2xl">
          <Ticker speed="38s">
            {TICKER.map((t) => (
              <span key={t} className="flex items-center gap-6 pr-6 font-display text-3xl font-extrabold text-white uppercase italic sm:text-4xl">
                {t} <Logo variant="mark" on="dark" className="h-7" />
              </span>
            ))}
          </Ticker>
        </div>
      </section>

      {/* ================= STATS ================= */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-y-10 lg:grid-cols-4">
          {[
            { v: stats.data?.activeMembers, l: 'Active members', s: '' },
            { v: stats.data?.trainers, l: 'Certified coaches', s: '' },
            { v: stats.data?.classesThisWeek, l: 'Classes this week', s: '' },
            { v: stats.data?.plans, l: 'Ways to join', s: '' },
          ].map((s, i) => (
            <Reveal key={s.l} delay={i * 100} className="border-l-4 border-brand pl-5">
              <div className="display text-6xl md:text-7xl">{s.v === undefined ? '—' : <Counter value={s.v} suffix={s.s} />}</div>
              <div className="mt-1 text-sm font-semibold tracking-widest text-muted uppercase">{s.l}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= BENTO FEATURES ================= */}
      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
        <Reveal className="mb-10 max-w-2xl">
          <p className="eyebrow mb-3">Why PEAKFORM</p>
          <h2 className="display text-5xl md:text-6xl">
            Built to keep you <span className="text-outline">moving</span>
          </h2>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
          <Reveal className="md:col-span-2 lg:row-span-2">
            <Link to="/trainers" className="group relative flex h-full min-h-[360px] flex-col justify-end overflow-hidden rounded-2xl bg-ink p-8 text-white">
              {bigTile && <FadeImage src={thumb(bigTile.url)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 transition-transform duration-1000 group-hover:scale-105" />}
              <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/40 to-transparent" />
              <div className="relative">
                <span className="mb-4 inline-flex rounded-xl bg-brand p-3">
                  <Users className="h-7 w-7 text-ink" />
                </span>
                <h3 className="display text-5xl">Expert coaches</h3>
                <p className="mt-2 max-w-md text-white/80">Certified trainers who build programs around your goals — not a template. Book 1-on-1 sessions right from the app.</p>
                <span className="mt-5 inline-flex items-center gap-2 font-display font-bold tracking-wide text-brand uppercase">
                  Meet the team <ArrowUpRight className="h-5 w-5 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                </span>
              </div>
            </Link>
          </Reveal>
          {smallFeatures.map((f, i) => (
            <Reveal key={f.title} delay={(i + 1) * 90}>
              <Spotlight className="card group h-full overflow-hidden p-6">
                <div className="mb-4 inline-flex rounded-xl bg-brand-soft p-3 transition-all duration-300 group-hover:rotate-[-6deg] group-hover:bg-brand">
                  <f.icon className="h-6 w-6 text-brand-deep transition-colors group-hover:text-ink" />
                </div>
                <h3 className="text-2xl font-extrabold uppercase italic">{f.title}</h3>
                <p className="mt-1 text-sm text-muted">{f.text}</p>
              </Spotlight>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= PLANS ================= */}
      <section className="relative overflow-hidden bg-ink py-24 text-white">
        <div className="pointer-events-none absolute -top-10 right-[-10%] h-[130%] w-6 rotate-[24deg] bg-brand opacity-90" aria-hidden />
        <div className="pointer-events-none absolute -top-10 right-[-4%] h-[130%] w-2 rotate-[24deg] bg-white/70" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="mb-3 font-display text-sm font-bold tracking-[0.2em] text-brand uppercase">Membership</p>
              <h2 className="display text-5xl md:text-6xl">
                Pick your <span className="text-brand">plan</span>
              </h2>
            </div>
            <Link to="/membership" className="btn self-start border-2 border-white text-white hover:bg-white hover:text-ink md:self-auto">
              Compare all plans <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          {plans.loading ? (
            <SkeletonRows rows={2} />
          ) : (
            <div className="grid gap-5 text-fg md:grid-cols-2 lg:grid-cols-4">
              {(plans.data ?? []).map((p, i) => (
                <Reveal key={p.id} delay={i * 100}>
                  <Tilt className="h-full">
                    <PlanCard
                      plan={p}
                      featured={p.id === best}
                      action={
                        <Link to={`/register?plan=${p.id}`} className={`btn w-full ${p.id === best ? 'btn-primary btn-shine' : 'btn-dark'}`}>
                          Get {p.name} · {money(p.price)}
                        </Link>
                      }
                    />
                  </Tilt>
                </Reveal>
              ))}
            </div>
          )}
          {!!plans.data?.length && (
            <p className="mt-8 text-center text-sm text-white/60">
              From {money(Math.min(...plans.data.map((p) => Number(p.price))))} · plans from {planPeriod(Math.min(...plans.data.map((p) => p.duration)))} to{' '}
              {planPeriod(Math.max(...plans.data.map((p) => p.duration)))} · renewals stack, so you never lose days
            </p>
          )}
        </div>
      </section>

      {/* ================= CLASSES ================= */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-5">
          <Reveal className="lg:col-span-2">
            <p className="eyebrow mb-3">Group classes</p>
            <h2 className="display mb-5 text-5xl md:text-6xl">
              Train <span className="text-brand-deep">together</span>
            </h2>
            <p className="mb-8 text-lg text-muted">HIIT, strength, boxing, yoga and more. See live availability and reserve your spot from your phone.</p>
            {nextClass && (
              <div className="mb-8 rounded-2xl border-2 border-ink p-5">
                <p className="text-xs font-bold tracking-widest text-muted uppercase">Up next</p>
                <p className="display mt-1 text-3xl">{nextClass.name}</p>
                <p className="text-sm text-fg/70">
                  {new Date(nextClass.schedule).toLocaleDateString(undefined, { weekday: 'long' })} · {time(nextClass.schedule)} · with {trainerName(nextClass)}
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper-4">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-1000" style={{ width: `${Math.min(100, (nextClass.bookedCount / nextClass.capacity) * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {nextClass.bookedCount}/{nextClass.capacity} booked
                </p>
              </div>
            )}
            <Link to="/classes" className="btn btn-primary">
              Full schedule <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          <div className="space-y-3 lg:col-span-3">
            {classes.loading && <SkeletonRows rows={4} />}
            {!classes.loading && !(classes.data ?? []).length && <p className="text-muted">New classes are being scheduled — check back soon.</p>}
            {(classes.data ?? []).slice(0, 5).map((c, i) => (
              <Reveal key={c.id} delay={i * 80}>
                <ClassRow
                  c={c}
                  action={<span className="text-right text-sm text-muted">{new Date(c.schedule).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>}
                />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= GALLERY MARQUEE ================= */}
      {photos.length >= 4 && (
        <section className="marquee-pause pb-24" aria-label="Gym photos">
          <Reveal className="mx-auto mb-10 flex max-w-7xl flex-col justify-between gap-4 px-4 sm:px-6 md:flex-row md:items-end lg:px-8">
            <div>
              <p className="eyebrow mb-3">Gallery</p>
              <h2 className="display text-5xl md:text-6xl">
                Inside the <span className="text-brand-deep">gym</span>
              </h2>
            </div>
            <Link to="/gallery" className="btn btn-dark self-start md:self-auto">
              View gallery <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          {[rowA, rowB].map((row, r) => (
            <Ticker key={r} reverse={r === 1} speed={`${row.length * 7}s`} className={r === 0 ? 'mb-4' : ''}>
              {row.map((g) => (
                <Link key={g.id} to="/gallery" className="group relative mr-4 block h-56 w-80 shrink-0 overflow-hidden rounded-2xl bg-paper-3 sm:h-64 sm:w-96" aria-label={g.caption ?? 'View gallery'}>
                  <img src={thumb(g.url)} alt={g.caption ?? ''} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
                  <span className="absolute inset-0 flex items-end bg-linear-to-t from-black/70 via-transparent to-transparent p-4 opacity-0 transition-opacity group-hover:opacity-100">
                    <span>
                      <span className="block font-display text-xs font-bold tracking-widest text-brand uppercase">{g.category}</span>
                      <span className="font-semibold text-white">{g.caption}</span>
                    </span>
                  </span>
                </Link>
              ))}
            </Ticker>
          ))}
        </section>
      )}

      {/* ================= TRAINERS ================= */}
      {!!trainers.data?.length && (
        <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          <Reveal className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="eyebrow mb-3">Coaching team</p>
              <h2 className="display text-5xl md:text-6xl">Meet the coaches</h2>
            </div>
            <Link to="/trainers" className="btn btn-dark self-start md:self-auto">
              All trainers <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {trainers.data.slice(0, 3).map((t, i) => (
              <Reveal key={t.id} delay={i * 110}>
                <Tilt className="h-full" max={5}>
                  <TrainerCard t={t} />
                </Tilt>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* ================= FINAL CTA ================= */}
      <section className="relative -mb-24 overflow-hidden bg-ink py-20 text-white">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 opacity-20 select-none" aria-hidden>
          <Ticker speed="30s">
            {Array.from({ length: 4 }, (_, i) => (
              <span key={i} className="display text-outline-brand pr-12 text-[16vw] leading-none">
                REACH YOUR PEAK
              </span>
            ))}
          </Ticker>
        </div>
        <Reveal className="relative mx-auto max-w-3xl px-4 text-center">
          <Logo variant="mark" on="dark" className="mx-auto mb-6 h-16" />
          <h2 className="display text-5xl md:text-7xl">
            Your first rep <span className="text-brand">starts today.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/70">Create your free account, pick a plan and walk in with your QR pass.</p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/register" className="btn btn-primary btn-lg btn-shine">
              Join PEAKFORM <ArrowRight className="h-5 w-5" />
            </Link>
            <Link to="/contact" className="btn btn-lg border-2 border-white text-white hover:bg-white hover:text-ink">
              Ask a question
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
};

export default Home;
