import { Link } from 'react-router-dom';
import { ArrowRight, Flame, HeartPulse, Target } from 'lucide-react';
import { Counter, FadeImage, Reveal } from '../components/motion';
import { PageHero } from '../components/PageHero';
import { useSettings } from '../context/SettingsContext';
import { useApi } from '../lib/useApi';
import { lines } from '../lib/format';

const values = [
  { icon: Target, title: 'Results first', text: 'Every program has a purpose. We measure progress and adjust until it works for you.' },
  { icon: HeartPulse, title: 'Train for life', text: 'Strength, mobility and conditioning that carry over to everything outside the gym.' },
  { icon: Flame, title: 'Bring the energy', text: 'Music up, coaches on the floor, and a community that shows up for each other.' },
];

const About = () => {
  const { settings } = useSettings();
  const stats = useApi<{ activeMembers: number; trainers: number; classesThisWeek: number }>('/public/stats');
  const paragraphs = lines(settings.about);
  return (
    <div>
      <PageHero eyebrow="Our story" title="About" highlight="PEAKFORM">
        {settings.tagline}
      </PageHero>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8">
        <Reveal>
          <div className="relative">
            <FadeImage
              src="https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=1200&q=75&auto=format"
              alt="Members training at PEAKFORM"
              className="aspect-[4/3] w-full rounded-2xl object-cover"
              loading="lazy"
            />
            <div className="absolute -bottom-5 -left-5 hidden rounded-xl bg-brand p-5 text-ink shadow-xl sm:block">
              <div className="font-display text-4xl font-extrabold">{stats.data ? <Counter value={stats.data.activeMembers} /> : '—'}</div>
              <div className="text-xs font-bold tracking-widest uppercase">Active members</div>
            </div>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <h2 className="display mb-6 text-5xl">
            More than a gym. <span className="text-brand-deep">A movement.</span>
          </h2>
          <div className="space-y-4 text-lg text-fg/75">
            {paragraphs.length ? paragraphs.map((p) => <p key={p}>{p}</p>) : <p>{settings.gymName} is where people come to get stronger, fitter and more confident.</p>}
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="card p-5">
              <div className="font-display text-4xl font-extrabold text-brand-deep">{stats.data ? <Counter value={stats.data.trainers} /> : '—'}</div>
              <div className="text-sm text-muted">Certified coaches</div>
            </div>
            <div className="card p-5">
              <div className="font-display text-4xl font-extrabold text-brand-deep">{stats.data ? <Counter value={stats.data.classesThisWeek} /> : '—'}</div>
              <div className="text-sm text-muted">Classes this week</div>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="border-y border-line bg-paper-2 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <h2 className="display mb-10 text-5xl">What we stand for</h2>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-3">
            {values.map((v, i) => (
              <Reveal key={v.title} delay={i * 120}>
                <div className="card card-hover h-full p-7">
                  <v.icon className="mb-4 h-9 w-9 text-brand-deep" />
                  <h3 className="mb-2 text-2xl font-extrabold uppercase italic">{v.title}</h3>
                  <p className="text-muted">{v.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-20 text-center sm:px-6 lg:px-8">
        <Reveal>
          <h2 className="display mb-6 text-5xl">Ready to reach your peak?</h2>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/membership" className="btn btn-primary btn-lg btn-shine">
              See plans <ArrowRight className="h-5 w-5" />
            </Link>
            <Link to="/trainers" className="btn btn-outline btn-lg">
              Meet the coaches
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
};

export default About;
