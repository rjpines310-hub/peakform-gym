import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CalendarDays, CreditCard, DoorOpen, Mail, QrCode, ShoppingCart, TrendingUp, UserPlus, Users } from 'lucide-react';
import { Avatar, Badge, ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui';
import { Counter } from '../../components/motion';
import { chartTooltip } from '../../components/fitness';
import { SpotsLeft, trainerName } from '../../components/cards';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../lib/useApi';
import { dateTime, fullName, money, relative, time } from '../../lib/format';
import type { Attendance, GymClass, TrainingSession } from '../../lib/types';

interface AdminData {
  role: string;
  stats: { activeMembers: number; totalMembers: number; newMembers: number; checkInsToday: number; inside: number; pendingPayments: number; expiringSoon: number; newMessages: number; revenueMonth: number };
  revenue: { month: string; memberships: number; pos: number }[];
  attendance: { day: string; visits: number }[];
  classesToday: GymClass[];
  lowStock: { id: string; name: string; stock: number; lowStockThreshold: number }[];
  recentCheckIns: Attendance[];
}
interface TrainerData {
  role: 'TRAINER';
  classes: GymClass[];
  sessions: TrainingSession[];
  clients: number;
}

function TrainerOverview({ data }: { data: TrainerData }) {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <PageHeader title={`Coach ${user?.firstName}`} subtitle="Your classes and clients for the week ahead." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard icon={CalendarDays} label="Classes (7 days)" value={<Counter value={data.classes.length} />} accent />
        <StatCard icon={UserPlus} label="Upcoming PT" value={<Counter value={data.sessions.length} />} />
        <StatCard icon={Users} label="Clients coached" value={<Counter value={data.clients} />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex justify-between">
            <h2 className="text-2xl font-extrabold uppercase italic">My classes</h2>
            <Link to="/admin/classes" className="text-sm font-semibold text-brand-deep hover:underline">
              Rosters
            </Link>
          </div>
          {!data.classes.length && <p className="text-sm text-muted">No classes this week.</p>}
          <ul className="space-y-2">
            {data.classes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-paper-3 px-4 py-3">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-muted">{dateTime(c.schedule)}</p>
                </div>
                <SpotsLeft c={c} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5">
          <div className="mb-4 flex justify-between">
            <h2 className="text-2xl font-extrabold uppercase italic">PT sessions</h2>
            <Link to="/admin/sessions" className="text-sm font-semibold text-brand-deep hover:underline">
              Manage
            </Link>
          </div>
          {!data.sessions.length && <p className="text-sm text-muted">No upcoming sessions.</p>}
          <ul className="space-y-2">
            {data.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-lg bg-paper-3 px-4 py-3">
                <Avatar user={s.memberProfile?.user} size="h-9 w-9" />
                <div>
                  <p className="font-semibold">{fullName(s.memberProfile?.user)}</p>
                  <p className="text-xs text-muted">
                    {dateTime(s.schedule)} · {s.duration} min
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default function Overview() {
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi<AdminData | TrainerData>('/admin/dashboard');
  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState message={error ?? 'Could not load dashboard'} onRetry={reload} />;
  if (data.role === 'TRAINER') return <TrainerOverview data={data as TrainerData} />;
  const d = data as AdminData;
  const s = d.stats;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        actions={
          <>
            {can('attendance.manage') && (
              <Link to="/admin/attendance" className="btn btn-primary">
                <QrCode className="h-4 w-4" /> Check-in
              </Link>
            )}
            {can('pos.use') && (
              <Link to="/admin/pos" className="btn btn-dark">
                <ShoppingCart className="h-4 w-4" /> New sale
              </Link>
            )}
          </>
        }
      />

      {(s.pendingPayments > 0 || s.newMessages > 0 || d.lowStock.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {s.pendingPayments > 0 && can('payments.manage') && (
            <Link to="/admin/payments?status=PENDING" className="flex items-center gap-2 rounded-lg border border-brand/40 bg-brand-soft px-3 py-2 text-sm hover:border-brand">
              <CreditCard className="h-4 w-4 text-brand-deep" /> {s.pendingPayments} payment{s.pendingPayments > 1 ? 's' : ''} to verify
            </Link>
          )}
          {s.newMessages > 0 && can('messages.manage') && (
            <Link to="/admin/messages" className="flex items-center gap-2 rounded-lg border border-line bg-paper-2 px-3 py-2 text-sm hover:border-fg/30">
              <Mail className="h-4 w-4 text-brand-deep" /> {s.newMessages} new message{s.newMessages > 1 ? 's' : ''}
            </Link>
          )}
          {d.lowStock.length > 0 && (
            <Link to={can('inventory.manage') ? '/admin/inventory' : '/admin/pos'} className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm hover:border-red-500">
              <AlertTriangle className="h-4 w-4 text-red-700" /> {d.lowStock.length} product{d.lowStock.length > 1 ? 's' : ''} low on stock
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={Users} label="Active members" value={<Counter value={s.activeMembers} />} hint={`${s.totalMembers} registered · ${s.expiringSoon} expiring in 7d`} accent />
        <StatCard icon={TrendingUp} label="Revenue this month" value={<Counter value={Math.round(s.revenueMonth)} prefix="₱" />} hint="Memberships + POS" />
        <StatCard icon={DoorOpen} label="Check-ins today" value={<Counter value={s.checkInsToday} />} hint={`${s.inside} currently in the gym`} />
        <StatCard icon={UserPlus} label="New members" value={<Counter value={s.newMembers} />} hint="This month" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <h2 className="mb-4 text-xl font-extrabold uppercase italic">Revenue · last 6 months</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.revenue} margin={{ top: 5, right: 5, left: 5, bottom: 0 }}>
                <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" stroke="#6b6b6b" fontSize={12} />
                <YAxis stroke="#6b6b6b" fontSize={12} tickFormatter={(v) => `₱${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                <Tooltip {...chartTooltip} formatter={(v) => money(Number(v))} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                <Legend />
                <Bar dataKey="memberships" name="Memberships" stackId="r" fill="#eba51e" radius={[0, 0, 0, 0]} />
                <Bar dataKey="pos" name="POS" stackId="r" fill="#111111" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 text-xl font-extrabold uppercase italic">Recent check-ins</h2>
          {!d.recentCheckIns.length && <p className="text-sm text-muted">No check-ins yet.</p>}
          <ul className="space-y-3">
            {d.recentCheckIns.map((a) => (
              <li key={a.id} className="flex items-center gap-3">
                <Avatar user={a.memberProfile?.user} size="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{fullName(a.memberProfile?.user)}</p>
                  <p className="text-xs text-muted">{relative(a.checkInTime)}</p>
                </div>
                {!a.checkOutTime && <Badge tone="green">In</Badge>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <h2 className="mb-4 text-xl font-extrabold uppercase italic">Visits · last 14 days</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.attendance} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="visits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#eba51e" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#eba51e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" stroke="#6b6b6b" fontSize={11} interval="preserveStartEnd" />
                <YAxis stroke="#6b6b6b" fontSize={12} allowDecimals={false} />
                <Tooltip {...chartTooltip} />
                <Area type="monotone" dataKey="visits" stroke="#eba51e" strokeWidth={2.5} fill="url(#visits)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5">
          <div className="mb-4 flex justify-between">
            <h2 className="text-xl font-extrabold uppercase italic">Today's classes</h2>
            <Link to="/admin/classes" className="text-sm font-semibold text-brand-deep hover:underline">
              All
            </Link>
          </div>
          {!d.classesToday.length && <p className="text-sm text-muted">No classes today.</p>}
          <ul className="space-y-2">
            {d.classesToday.map((c) => (
              <li key={c.id} className="rounded-lg bg-paper-3 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{c.name}</p>
                  <span className="font-display font-bold text-brand-deep">{time(c.schedule)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-muted">
                  <span>{trainerName(c)}</span>
                  <span>
                    {c.bookedCount}/{c.capacity}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
