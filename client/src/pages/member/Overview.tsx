import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, CreditCard, Dumbbell, Flame, QrCode, Target, UserCheck } from 'lucide-react';
import { Badge, ErrorState, PageLoader, StatCard } from '../../components/ui';
import { Counter } from '../../components/motion';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../lib/useApi';
import { date, dateTime, daysLeft, fullName, money, relative } from '../../lib/format';
import type { Attendance, Booking, Goal, Membership, TrainingSession, WorkoutPlan } from '../../lib/types';

interface OverviewData {
  membership: Membership | null;
  pending: Membership | null;
  bookings: Booking[];
  sessions: TrainingSession[];
  visitsThisMonth: number;
  lastVisit: Attendance | null;
  activePlan: WorkoutPlan | null;
  goals: Goal[];
}

export default function Overview() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<OverviewData>('/member/overview');
  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState message={error ?? 'Could not load your dashboard'} onRetry={reload} />;
  const m = data.membership;
  const left = m ? daysLeft(m.endDate) : 0;
  const total = m ? Math.max(1, Math.round((new Date(m.endDate).getTime() - new Date(m.startDate).getTime()) / 86400000)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Member dashboard</p>
        <h1 className="display mt-1 text-4xl sm:text-5xl">
          Let's go, <span className="text-brand-deep">{user?.firstName}</span>
        </h1>
      </div>

      {/* Membership hero card */}
      <div className={`card relative overflow-hidden p-6 ${m ? 'border-brand/50' : ''}`}>
        <div className="stripe-bg absolute inset-0" aria-hidden />
        <div className="absolute top-0 -right-6 hidden h-full w-3 rotate-[24deg] bg-brand sm:block" aria-hidden />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          {m ? (
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <Badge status="ACTIVE">Active</Badge>
                <span className="text-sm text-muted">until {date(m.endDate)}</span>
              </div>
              <h2 className="mt-2 text-4xl font-extrabold uppercase italic">{m.membershipPlan.name} Membership</h2>
              <div className="mt-4 max-w-md">
                <div className="mb-1 flex justify-between text-xs text-muted">
                  <span>{left} days left</span>
                  <span>{total} day plan</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-paper-4">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-1000" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
                </div>
              </div>
              {left <= 7 && <p className="mt-3 text-sm text-brand-deep">Your plan ends soon — renew now and the new plan starts when this one ends.</p>}
            </div>
          ) : (
            <div className="flex-1">
              <Badge tone="red">No active membership</Badge>
              <h2 className="mt-2 text-3xl font-extrabold uppercase italic">Activate a plan to start training</h2>
              {data.pending ? (
                <p className="mt-2 text-muted">
                  Your {data.pending.membershipPlan.name} purchase ({money(data.pending.membershipPlan.price)}) is waiting for payment confirmation by staff.
                </p>
              ) : (
                <p className="mt-2 text-muted">Choose a plan to unlock class booking, personal training and QR check-in.</p>
              )}
            </div>
          )}
          <div className="flex flex-col gap-2 sm:items-end">
            {m && (
              <Link to="/member/check-in" className="btn btn-primary">
                <QrCode className="h-4 w-4" /> Show my QR
              </Link>
            )}
            <Link to="/member/membership" className={`btn ${m ? 'btn-dark' : 'btn-primary btn-shine'}`}>
              <CreditCard className="h-4 w-4" /> {m ? 'Renew / payments' : data.pending ? 'View purchase' : 'Choose a plan'}
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Flame} label="Visits this month" value={<Counter value={data.visitsThisMonth} />} hint={data.lastVisit ? `Last: ${relative(data.lastVisit.checkInTime)}` : 'No visits yet'} accent />
        <StatCard icon={CalendarDays} label="Upcoming classes" value={<Counter value={data.bookings.filter((b) => b.status === 'BOOKED').length} />} hint={`${data.bookings.filter((b) => b.status === 'WAITLISTED').length} waitlisted`} />
        <StatCard icon={UserCheck} label="PT sessions" value={<Counter value={data.sessions.length} />} hint="scheduled" />
        <StatCard icon={Target} label="Active goals" value={<Counter value={data.goals.length} />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-extrabold uppercase italic">Up next</h2>
            <Link to="/member/classes" className="text-sm font-semibold text-brand-deep hover:underline">
              Book classes
            </Link>
          </div>
          {!data.bookings.length && !data.sessions.length ? (
            <p className="py-6 text-center text-sm text-muted">Nothing booked yet. Reserve a class or a PT session to get started.</p>
          ) : (
            <ul className="space-y-2">
              {data.bookings.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 rounded-lg bg-paper-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{b.class.name}</p>
                    <p className="flex items-center gap-1 text-xs text-muted">
                      <Clock className="h-3.5 w-3.5" /> {dateTime(b.class.schedule)}
                    </p>
                  </div>
                  <Badge status={b.status} />
                </li>
              ))}
              {data.sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg bg-paper-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">PT with {fullName(s.trainer.staffProfile.user)}</p>
                    <p className="flex items-center gap-1 text-xs text-muted">
                      <Clock className="h-3.5 w-3.5" /> {dateTime(s.schedule)} · {s.duration} min
                    </p>
                  </div>
                  <Badge tone="blue">PT</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-extrabold uppercase italic">Today's workout</h2>
            <Link to="/member/workouts" className="text-sm font-semibold text-brand-deep hover:underline">
              All plans
            </Link>
          </div>
          {data.activePlan ? (
            <>
              <p className="mb-3 font-display text-xl font-bold text-brand-deep uppercase">{data.activePlan.name}</p>
              <ol className="space-y-1.5 text-sm">
                {data.activePlan.exercises.slice(0, 6).map((x, i) => (
                  <li key={x.id ?? i} className="flex justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0">
                    <span>{x.name}</span>
                    <span className="text-muted">{[x.sets && `${x.sets}×`, x.reps, x.weight].filter(Boolean).join(' ')}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <Dumbbell className="mb-2 h-8 w-8 text-brand-deep" />
              <p className="mb-3 text-sm text-muted">No active workout plan.</p>
              <Link to="/member/workouts" className="btn btn-dark btn-sm">
                Create a plan <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
