import { Link } from 'react-router-dom';
import { CreditCard, QrCode, ShieldCheck } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { Reveal } from '../components/motion';
import { PlanCard, bestValueId } from '../components/cards';
import { EmptyState, ErrorState, SkeletonRows } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../lib/useApi';
import type { Plan } from '../lib/types';

const faqs = [
  { q: 'How do I pay?', a: 'Pay in cash at the front desk, or send via GCash, Maya or bank transfer and enter your reference number. Staff confirm it and your membership activates right away.' },
  { q: 'What happens when I renew early?', a: 'Renewals stack. Your new plan starts the day your current one ends, so you never lose days.' },
  { q: 'How do I get into the gym?', a: 'Open your member dashboard and show your personal QR code at the front desk. It only works while your membership is active.' },
];

const Membership = () => {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<Plan[]>('/public/plans');
  const best = bestValueId(data ?? []);
  const ctaHref = (id: string) => (user?.role === 'MEMBER' ? `/member/membership?plan=${id}` : user ? '/admin/members' : `/register?plan=${id}`);

  return (
    <div>
      <PageHero eyebrow="Membership" title="Membership" highlight="Plans">
        Simple pricing, no hidden fees. Every plan includes full gym access, the member app and QR check-in.
      </PageHero>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        {loading && <SkeletonRows rows={3} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data && !data.length && <EmptyState title="Plans coming soon">Membership plans are being updated. Please contact us for current rates.</EmptyState>}
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {(data ?? []).map((p, i) => (
            <Reveal key={p.id} delay={i * 100}>
              <PlanCard
                plan={p}
                featured={p.id === best}
                action={
                  <Link to={ctaHref(p.id)} className={`btn w-full ${p.id === best ? 'btn-primary btn-shine' : 'btn-dark'}`}>
                    {user?.role === 'MEMBER' ? 'Purchase' : 'Choose plan'}
                  </Link>
                }
              />
            </Reveal>
          ))}
        </div>

        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {[
            { icon: CreditCard, t: 'Flexible payment', d: 'Cash, GCash, Maya or bank transfer.' },
            { icon: ShieldCheck, t: 'Verified by staff', d: 'Every payment is confirmed before activation.' },
            { icon: QrCode, t: 'Instant QR pass', d: 'Check in with your phone from day one.' },
          ].map((x, i) => (
            <Reveal key={x.t} delay={i * 100}>
              <div className="flex items-start gap-4">
                <div className="rounded-lg bg-brand-soft p-3">
                  <x.icon className="h-6 w-6 text-brand-deep" />
                </div>
                <div>
                  <h3 className="text-xl font-bold uppercase italic">{x.t}</h3>
                  <p className="text-sm text-muted">{x.d}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mx-auto mt-20 max-w-3xl">
          <Reveal>
            <h2 className="display mb-6 text-4xl">Common questions</h2>
          </Reveal>
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <Reveal key={f.q} delay={i * 80}>
                <details className="card group p-5 open:border-brand/50">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-display text-lg font-bold uppercase">
                    {f.q}
                    <span className="text-2xl text-brand-deep transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-muted">{f.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Membership;
