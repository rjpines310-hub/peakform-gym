import type { ReactNode } from 'react';
import { Award, Check, Clock, Users } from 'lucide-react';
import { Avatar, Badge } from './ui';
import { FadeImage } from './motion';
import { assetUrl } from '../lib/api';
import { lines, money, time } from '../lib/format';
import type { GymClass, Plan, Trainer } from '../lib/types';

export const planPeriod = (days: number) => {
  if (days === 1) return '1 day';
  if (days % 365 === 0) return days === 365 ? '1 year' : `${days / 365} years`;
  if (days % 30 === 0) return days === 30 ? '1 month' : `${days / 30} months`;
  return `${days} days`;
};

/** The plan with the lowest price per day among plans of 30+ days. */
export const bestValueId = (plans: Plan[]) => {
  const long = plans.filter((p) => p.duration >= 30);
  if (long.length < 2) return undefined;
  return long.reduce((a, b) => (Number(a.price) / a.duration <= Number(b.price) / b.duration ? a : b)).id;
};

export function PlanCard({ plan, featured, action, current }: { plan: Plan; featured?: boolean; action?: ReactNode; current?: boolean }) {
  return (
    <div className={`card card-hover relative flex h-full flex-col overflow-hidden p-6 sm:p-7 ${featured ? 'border-brand ring-1 ring-brand' : ''}`}>
      {featured && (
        <div className="absolute top-4 -right-10 rotate-45 bg-brand px-10 py-1 font-display text-xs font-extrabold tracking-wider text-ink uppercase">Best value</div>
      )}
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-2xl font-extrabold uppercase italic">{plan.name}</h3>
        {current && <Badge tone="green">Current</Badge>}
      </div>
      {plan.description && <p className="text-sm text-muted">{plan.description}</p>}
      <div className="my-6 flex items-end gap-2">
        <span className="font-display text-5xl font-extrabold text-brand-deep">{money(plan.price)}</span>
        <span className="mb-1.5 text-sm text-muted">/ {planPeriod(plan.duration)}</span>
      </div>
      <ul className="mb-6 flex-1 space-y-2.5 text-sm">
        {lines(plan.benefits).map((b) => (
          <li key={b} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" /> {b}
          </li>
        ))}
        {lines(plan.restrictions).map((b) => (
          <li key={b} className="flex gap-2 text-muted">
            <span className="mt-0.5 h-4 w-4 shrink-0 text-center">•</span> {b}
          </li>
        ))}
      </ul>
      {action}
    </div>
  );
}

export const trainerName = (c: GymClass) => {
  const t = c.trainer;
  const u = t?.staffProfile?.user ?? t;
  return u?.firstName ? `${u.firstName} ${u.lastName ?? ''}`.trim() : 'Coach';
};

export function SpotsLeft({ c }: { c: GymClass }) {
  const left = c.capacity - c.bookedCount;
  if (left <= 0) return <Badge tone="red">Full{c.waitlistCount ? ` · ${c.waitlistCount} waiting` : ''}</Badge>;
  if (left <= 3) return <Badge tone="amber">{left} spot{left > 1 ? 's' : ''} left</Badge>;
  return <Badge tone="green">{left} spots open</Badge>;
}

export function ClassRow({ c, action }: { c: GymClass; action?: ReactNode }) {
  const pct = Math.min(100, Math.round((c.bookedCount / c.capacity) * 100));
  return (
    <div className="card card-hover flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <div className="flex shrink-0 items-center gap-4 sm:w-32 sm:flex-col sm:items-start sm:gap-0">
        <span className="font-display text-2xl font-extrabold text-brand-deep">{time(c.schedule)}</span>
        <span className="flex items-center gap-1 text-xs text-muted">
          <Clock className="h-3.5 w-3.5" /> {c.duration} min
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold uppercase italic">{c.name}</h3>
          {c.type && <Badge tone="gray">{c.type}</Badge>}
        </div>
        <p className="text-sm text-muted">with {trainerName(c)}</p>
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-paper-4" aria-hidden>
            <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
          <span className="flex items-center gap-1 text-xs text-muted">
            <Users className="h-3.5 w-3.5" /> {c.bookedCount}/{c.capacity}
          </span>
          <SpotsLeft c={c} />
        </div>
      </div>
      {action && <div className="flex shrink-0 gap-2 sm:justify-end">{action}</div>}
    </div>
  );
}

export function TrainerCard({ t, action }: { t: Trainer; action?: ReactNode }) {
  const photo = assetUrl(t.user.avatar);
  return (
    <div className="card card-hover group flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[4/3] overflow-hidden bg-paper-3">
        {photo ? (
          <FadeImage src={photo} alt={`${t.user.firstName} ${t.user.lastName}`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
        ) : (
          <div className="stripe-bg flex h-full items-center justify-center">
            <Avatar user={t.user} size="h-24 w-24 text-3xl" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-brand transition-transform duration-500 group-hover:scale-x-100" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-2xl font-extrabold uppercase italic">
          {t.user.firstName} {t.user.lastName}
        </h3>
        <p className="text-sm font-semibold text-brand-deep">{t.position || 'Trainer'}</p>
        {t.specialties && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {t.specialties.split(',').map((s) => (
              <Badge key={s} tone="gray">
                {s.trim()}
              </Badge>
            ))}
          </div>
        )}
        {t.bio && <p className="mt-3 line-clamp-3 text-sm text-muted">{t.bio}</p>}
        {!!t.experience && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
            <Award className="h-4 w-4 text-brand-deep" /> {t.experience}+ years experience
          </p>
        )}
        {action && <div className="mt-auto pt-4">{action}</div>}
      </div>
    </div>
  );
}

/** Group classes by calendar day, preserving order. */
export const groupByDay = (classes: GymClass[]) => {
  const map = new Map<string, GymClass[]>();
  classes.forEach((c) => {
    const k = new Date(c.schedule).toDateString();
    map.set(k, [...(map.get(k) ?? []), c]);
  });
  return [...map];
};
