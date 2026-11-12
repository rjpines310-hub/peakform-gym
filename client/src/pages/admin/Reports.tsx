import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, DoorOpen, ShoppingCart, TrendingUp, UserPlus } from 'lucide-react';
import { Button, ErrorState, Input, PageHeader, PageLoader, StatCard } from '../../components/ui';
import { chartTooltip } from '../../components/fitness';
import { useApi } from '../../lib/useApi';
import { downloadCsv, label, money, toDateInput } from '../../lib/format';

interface Report {
  totals: { membershipRevenue: number; posRevenue: number; newMembers: number; visits: number; transactions: number };
  byMonth: { month: string; memberships: number; pos: number; newMembers: number; visits: number }[];
  byMethod: { name: string; value: number }[];
  byPlan: { name: string; value: number }[];
  topProducts: { name: string; value: number }[];
  visitsByHour: { hour: string; visits: number }[];
  visitsByWeekday: { day: string; visits: number }[];
  bookings: { name: string; value: number }[];
  sessions: { name: string; value: number }[];
}

const COLORS = ['#eba51e', '#111111', '#a1a1a1', '#f3c461', '#525252', '#d4900f'];
const axis = { stroke: '#6b6b6b', fontSize: 12 };

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="mb-4 text-xl font-extrabold uppercase italic">{title}</h2>
      {children}
    </section>
  );
}

function Donut({ data, money: isMoney }: { data: { name: string; value: number }[]; money?: boolean }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">No data in this period.</p>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
            {data.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip {...chartTooltip} formatter={(v) => (isMoney ? money(Number(v)) : v)} />
          <Legend formatter={(v) => label(String(v))} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Reports() {
  const sixAgo = new Date();
  sixAgo.setMonth(sixAgo.getMonth() - 5, 1);
  const [from, setFrom] = useState(toDateInput(sixAgo));
  const [to, setTo] = useState(toDateInput(new Date()));
  const { data, loading, error, reload } = useApi<Report>(from && to && from <= to ? `/admin/reports?from=${from}&to=${to}` : null);

  const exportCsv = () => {
    if (!data) return;
    downloadCsv(`peakform-report-${from}-to-${to}.csv`, [
      ['Month', 'Membership revenue', 'POS revenue', 'Total revenue', 'New members', 'Visits'],
      ...data.byMonth.map((m) => [m.month, m.memberships, m.pos, m.memberships + m.pos, m.newMembers, m.visits]),
      [],
      ['Revenue by plan'],
      ...data.byPlan.map((p) => [p.name, p.value]),
      [],
      ['Revenue by payment method'],
      ...data.byMethod.map((p) => [p.name, p.value]),
      [],
      ['Top products'],
      ...data.topProducts.map((p) => [p.name, p.value]),
    ]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Revenue, membership growth and attendance trends."
        actions={
          <Button variant="dark" onClick={exportCsv} disabled={!data}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} min={from} max={toDateInput(new Date())} onChange={(e) => setTo(e.target.value)} />
        {from > to && <p className="pb-3 text-sm text-red-700">“From” must be before “To”.</p>}
      </div>
      {loading && <PageLoader />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !loading && (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard icon={TrendingUp} label="Membership revenue" value={money(data.totals.membershipRevenue)} accent />
            <StatCard icon={ShoppingCart} label="POS revenue" value={money(data.totals.posRevenue)} hint={`${data.totals.transactions} sales`} />
            <StatCard icon={UserPlus} label="New members" value={data.totals.newMembers} />
            <StatCard icon={DoorOpen} label="Total visits" value={data.totals.visits} />
          </div>

          <Panel title="Revenue by month">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byMonth}>
                  <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" {...axis} />
                  <YAxis {...axis} tickFormatter={(v) => `₱${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                  <Tooltip {...chartTooltip} formatter={(v) => money(Number(v))} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Legend />
                  <Bar dataKey="memberships" name="Memberships" stackId="a" fill="#eba51e" />
                  <Bar dataKey="pos" name="POS" stackId="a" fill="#111111" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Revenue by plan">
              <Donut data={data.byPlan} money />
            </Panel>
            <Panel title="Payment methods">
              <Donut data={data.byMethod} money />
            </Panel>
            <Panel title="Top products">
              {!data.topProducts.length ? (
                <p className="py-10 text-center text-sm text-muted">No POS sales in this period.</p>
              ) : (
                <ul className="space-y-2">
                  {data.topProducts.map((p, i) => (
                    <li key={p.name}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{p.name}</span>
                        <span className="font-semibold">{money(p.value)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-paper-4">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${(p.value / data.topProducts[0].value) * 100}%`, opacity: 1 - i * 0.08 }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Members & visits by month">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byMonth}>
                    <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" {...axis} />
                    <YAxis {...axis} allowDecimals={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                    <Legend />
                    <Bar dataKey="newMembers" name="New members" fill="#eba51e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="visits" name="Visits" fill="#525252" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Busiest hours">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.visitsByHour}>
                    <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="hour" {...axis} interval={1} />
                    <YAxis {...axis} allowDecimals={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                    <Bar dataKey="visits" name="Visits" fill="#eba51e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Visits by weekday">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.visitsByWeekday}>
                    <XAxis dataKey="day" {...axis} />
                    <YAxis {...axis} allowDecimals={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                    <Bar dataKey="visits" fill="#111111" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Class bookings">
              <Donut data={data.bookings} />
            </Panel>
            <Panel title="PT sessions">
              <Donut data={data.sessions} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
