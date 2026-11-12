import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarPlus, UserCheck } from 'lucide-react';
import { TrainerCard } from '../../components/cards';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Textarea } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { dateTime, fullName, toLocalInput } from '../../lib/format';
import type { Trainer, TrainingSession } from '../../lib/types';

function BookSession({ trainers, initial, onClose, onDone }: { trainers: Trainer[]; initial?: string; onClose: () => void; onDone: () => void }) {
  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setHours(9, 0, 0, 0);
  const [form, setForm] = useState({ trainerId: initial ?? trainers[0]?.id ?? '', schedule: toLocalInput(tomorrow), duration: '60', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const when = new Date(form.schedule);
    if (!form.trainerId) return setError('Choose a trainer');
    if (isNaN(when.getTime()) || when <= new Date()) return setError('Choose a future date and time');
    if (when.getHours() < 5 || when.getHours() >= 22) return setError('Sessions can be booked between 5:00 AM and 10:00 PM');
    setBusy(true);
    setError('');
    try {
      await api.post('/member/sessions', { ...form, schedule: when.toISOString() });
      toast.success('Session booked! Your trainer has been notified.');
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Book a PT session"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="pt-form" loading={busy}>
            Book session
          </Button>
        </>
      }
    >
      <form id="pt-form" onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Select label="Trainer" value={form.trainerId} onChange={set('trainerId')}>
          {trainers.map((t) => (
            <option key={t.id} value={t.id}>
              {fullName(t.user)} — {t.specialties || t.position || 'Trainer'}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date & time" type="datetime-local" min={toLocalInput(new Date())} value={form.schedule} onChange={set('schedule')} className="col-span-2 sm:col-span-1" />
          <Select label="Duration" value={form.duration} onChange={set('duration')} className="col-span-2 sm:col-span-1">
            {[30, 45, 60, 90].map((d) => (
              <option key={d} value={d}>
                {d} minutes
              </option>
            ))}
          </Select>
        </div>
        <Textarea label="What do you want to work on?" value={form.notes} onChange={set('notes')} placeholder="e.g. Squat technique, fat-loss program…" />
        <p className="text-xs text-muted">We check your trainer's calendar automatically. If the slot is taken you'll be asked to pick another time.</p>
      </form>
    </Modal>
  );
}

export default function TrainingPage() {
  const [params, setParams] = useSearchParams();
  const trainers = useApi<Trainer[]>('/public/trainers');
  const sessions = useApi<TrainingSession[]>('/member/sessions');
  const overview = useApi<{ membership: unknown }>('/member/overview');
  const [booking, setBooking] = useState<string | null>(null);
  const { busy, run } = useAction();
  const hasMembership = !!overview.data?.membership;

  useEffect(() => {
    const t = params.get('trainer');
    if (t && trainers.data && !overview.loading) {
      if (hasMembership) setBooking(t);
      setParams({}, { replace: true });
    }
  }, [params, trainers.data, overview.loading, hasMembership, setParams]);

  const cancel = async (s: TrainingSession) => {
    if (!(await confirmAction({ title: 'Cancel session?', text: `With ${fullName(s.trainer.staffProfile.user)} on ${dateTime(s.schedule)}`, confirmText: 'Cancel session', danger: true }))) return;
    await run(s.id, async () => {
      try {
        await api.post(`/member/sessions/${s.id}/cancel`);
        toast.success('Session cancelled');
        void sessions.reload();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });
  };

  const upcoming = (sessions.data ?? []).filter((s) => s.status === 'SCHEDULED' && new Date(s.schedule) > new Date()).reverse();
  const history = (sessions.data ?? []).filter((s) => !upcoming.includes(s));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Personal Training"
        subtitle="One-on-one coaching tailored to your goals."
        actions={
          <Button onClick={() => setBooking(trainers.data?.[0]?.id ?? '')} disabled={!hasMembership || !trainers.data?.length}>
            <CalendarPlus className="h-4 w-4" /> Book a session
          </Button>
        }
      />
      {!overview.loading && !hasMembership && (
        <div className="flex flex-col gap-3 rounded-xl border border-brand/40 bg-brand-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">An active membership is required to book personal training.</p>
          <Link to="/member/membership" className="btn btn-primary btn-sm">
            Get a membership
          </Link>
        </div>
      )}

      <section>
        <h2 className="mb-3 text-2xl font-extrabold uppercase italic">My sessions</h2>
        {sessions.loading && <SkeletonRows rows={2} />}
        {sessions.error && <ErrorState message={sessions.error} onRetry={sessions.reload} />}
        {sessions.data && !sessions.data.length && (
          <EmptyState icon={UserCheck} title="No sessions yet">
            Book a session with one of our coaches below.
          </EmptyState>
        )}
        {!!upcoming.length && (
          <div className="mb-4 grid gap-3 md:grid-cols-2">
            {upcoming.map((s) => (
              <div key={s.id} className="card flex items-center gap-4 border-brand/30 p-4">
                <Avatar user={s.trainer.staffProfile.user} size="h-12 w-12" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{fullName(s.trainer.staffProfile.user)}</p>
                  <p className="text-sm text-brand-deep">{dateTime(s.schedule)}</p>
                  <p className="text-xs text-muted">
                    {s.duration} min{s.notes ? ` · ${s.notes}` : ''}
                  </p>
                </div>
                <Button variant="dark" size="sm" loading={busy === s.id} onClick={() => cancel(s)}>
                  Cancel
                </Button>
              </div>
            ))}
          </div>
        )}
        {!!history.length && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Trainer</th>
                  <th>Duration</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap">{dateTime(s.schedule)}</td>
                    <td>{fullName(s.trainer.staffProfile.user)}</td>
                    <td>{s.duration} min</td>
                    <td>
                      <Badge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-extrabold uppercase italic">Our coaches</h2>
        {trainers.loading && <SkeletonRows rows={2} />}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(trainers.data ?? []).map((t) => (
            <TrainerCard
              key={t.id}
              t={t}
              action={
                <Button className="w-full" disabled={!hasMembership} onClick={() => setBooking(t.id)}>
                  Book with {t.user.firstName}
                </Button>
              }
            />
          ))}
        </div>
      </section>

      {booking !== null && trainers.data && (
        <BookSession trainers={trainers.data} initial={booking} onClose={() => setBooking(null)} onDone={() => void sessions.reload()} />
      )}
    </div>
  );
}
