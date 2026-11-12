import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarDays, ListChecks } from 'lucide-react';
import { ClassRow, groupByDay, trainerName } from '../../components/cards';
import { Badge, Button, EmptyState, ErrorState, PageHeader, SkeletonRows, Tabs } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { dateTime, weekday } from '../../lib/format';
import type { Booking, GymClass } from '../../lib/types';

export default function ClassesPage() {
  const classes = useApi<GymClass[]>('/public/classes');
  const bookings = useApi<Booking[]>('/member/bookings');
  const overview = useApi<{ membership: unknown }>('/member/overview');
  const { busy, run } = useAction();
  const [tab, setTab] = useState<'schedule' | 'mine'>('schedule');
  const [type, setType] = useState('All');

  const mine = useMemo(() => {
    const map = new Map<string, Booking>();
    (bookings.data ?? []).filter((b) => ['BOOKED', 'WAITLISTED', 'ATTENDED'].includes(b.status)).forEach((b) => map.set(b.classId, b));
    return map;
  }, [bookings.data]);
  const types = useMemo(() => ['All', ...new Set((classes.data ?? []).map((c) => c.type).filter(Boolean) as string[])], [classes.data]);
  const list = (classes.data ?? []).filter((c) => type === 'All' || c.type === type);
  const hasMembership = !!overview.data?.membership;

  const refresh = () => {
    void classes.reload();
    void bookings.reload();
    window.dispatchEvent(new Event('notifications:changed'));
  };

  const book = (c: GymClass) =>
    run(c.id, async () => {
      try {
        const { data } = await api.post<Booking>(`/member/classes/${c.id}/book`);
        toast.success(data.status === 'WAITLISTED' ? `Class is full — you're on the waitlist for ${c.name}` : `Booked: ${c.name}`);
        refresh();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  const cancel = async (b: Booking) => {
    const ok = await confirmAction({
      title: b.status === 'WAITLISTED' ? 'Leave waitlist?' : 'Cancel booking?',
      text: `${b.class.name} · ${dateTime(b.class.schedule)}`,
      confirmText: b.status === 'WAITLISTED' ? 'Leave waitlist' : 'Cancel booking',
      danger: true,
    });
    if (!ok) return;
    await run(b.id, async () => {
      try {
        await api.post(`/member/bookings/${b.id}/cancel`);
        toast.success('Booking cancelled');
        refresh();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });
  };

  const actionFor = (c: GymClass) => {
    const b = mine.get(c.id);
    if (b?.status === 'ATTENDED') return <Badge status="ATTENDED" />;
    if (b)
      return (
        <div className="flex items-center gap-2">
          <Badge status={b.status} />
          <Button variant="dark" size="sm" loading={busy === b.id} onClick={() => cancel(b)}>
            Cancel
          </Button>
        </div>
      );
    const full = c.bookedCount >= c.capacity;
    return (
      <Button size="sm" variant={full ? 'dark' : 'primary'} loading={busy === c.id} disabled={!hasMembership} onClick={() => book(c)} title={!hasMembership ? 'Requires an active membership' : undefined}>
        {full ? 'Join waitlist' : 'Book'}
      </Button>
    );
  };

  const upcoming = (bookings.data ?? []).filter((b) => new Date(b.class.schedule) >= new Date() && b.status !== 'CANCELLED');
  const past = (bookings.data ?? []).filter((b) => !upcoming.includes(b));

  return (
    <div>
      <PageHeader title="Book Classes" subtitle="Reserve your spot. If a class is full, join the waitlist and we'll book you automatically when a spot opens." />
      {!overview.loading && !hasMembership && (
        <div className="mb-5 flex flex-col gap-3 rounded-xl border border-brand/40 bg-brand-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">You need an active membership to book classes.</p>
          <Link to="/member/membership" className="btn btn-primary btn-sm">
            Get a membership
          </Link>
        </div>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'schedule', label: 'Schedule' },
          { value: 'mine', label: `My bookings${upcoming.length ? ` (${upcoming.length})` : ''}` },
        ]}
      />

      {tab === 'schedule' && (
        <>
          {types.length > 2 && (
            <div className="mb-5 flex flex-wrap gap-2">
              {types.map((t) => (
                <button key={t} onClick={() => setType(t)} aria-pressed={type === t} className={`btn btn-sm ${type === t ? 'btn-primary' : 'btn-dark'}`}>
                  {t}
                </button>
              ))}
            </div>
          )}
          {classes.loading && <SkeletonRows rows={5} />}
          {classes.error && <ErrorState message={classes.error} onRetry={classes.reload} />}
          {classes.data && !list.length && <EmptyState icon={CalendarDays} title="No classes scheduled">Check back soon for new classes.</EmptyState>}
          <div className="space-y-8">
            {groupByDay(list).map(([day, items]) => (
              <div key={day}>
                <h2 className="mb-3 flex items-center gap-3 text-xl font-extrabold uppercase italic">
                  <span className="h-5 w-1.5 bg-brand" /> {weekday(items[0].schedule)}
                </h2>
                <div className="space-y-3">
                  {items.map((c) => (
                    <ClassRow key={c.id} c={c} action={actionFor(c)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'mine' &&
        (bookings.loading ? (
          <SkeletonRows />
        ) : !(bookings.data ?? []).length ? (
          <EmptyState icon={ListChecks} title="No bookings yet" action={<Button onClick={() => setTab('schedule')}>Browse schedule</Button>}>
            Book a class and it'll show up here.
          </EmptyState>
        ) : (
          <div className="space-y-6">
            {[
              ['Upcoming', upcoming],
              ['Past & cancelled', past],
            ].map(([title, rows]) =>
              (rows as Booking[]).length ? (
                <div key={title as string}>
                  <h3 className="mb-3 text-lg font-bold text-muted uppercase">{title as string}</h3>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Class</th>
                          <th>When</th>
                          <th>Coach</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {(rows as Booking[]).map((b) => (
                          <tr key={b.id}>
                            <td className="font-semibold">{b.class.name}</td>
                            <td className="whitespace-nowrap">{dateTime(b.class.schedule)}</td>
                            <td>{trainerName(b.class)}</td>
                            <td>
                              <Badge status={b.status} />
                            </td>
                            <td className="text-right">
                              {['BOOKED', 'WAITLISTED'].includes(b.status) && new Date(b.class.schedule) > new Date() && (
                                <Button variant="dark" size="sm" loading={busy === b.id} onClick={() => cancel(b)}>
                                  Cancel
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null,
            )}
          </div>
        ))}
    </div>
  );
}
