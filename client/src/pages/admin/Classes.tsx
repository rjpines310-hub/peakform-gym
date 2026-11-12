import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { ClassRow, groupByDay } from '../../components/cards';
import MemberPicker, { type PickedMember } from '../../components/MemberPicker';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, PageLoader, Select, SkeletonRows, Textarea } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { date, dateTime, fullName, toLocalInput, weekday } from '../../lib/format';
import type { Booking, GymClass, Trainer } from '../../lib/types';

const startOfWeek = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

function ClassForm({ cls, onClose, onSaved }: { cls?: GymClass; onClose: () => void; onSaved: () => void }) {
  const trainers = useApi<Trainer[]>('/admin/trainers');
  const def = new Date(Date.now() + 86400000);
  def.setHours(18, 0, 0, 0);
  const [form, setForm] = useState({
    name: cls?.name ?? '',
    type: cls?.type ?? '',
    description: cls?.description ?? '',
    trainerId: cls?.trainerId ?? '',
    schedule: toLocalInput(cls?.schedule ?? def),
    duration: String(cls?.duration ?? 60),
    capacity: String(cls?.capacity ?? 15),
    repeatWeeks: '1',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Class name is required');
    if (!form.trainerId) return setError('Choose a trainer');
    const when = new Date(form.schedule);
    if (isNaN(when.getTime())) return setError('Choose a date and time');
    if (!cls && when < new Date()) return setError('Choose a future date and time');
    if (Number(form.capacity) < 1) return setError('Capacity must be at least 1');
    setBusy(true);
    setError('');
    try {
      const body = { ...form, schedule: when.toISOString() };
      if (cls) await api.put(`/admin/classes/${cls.id}`, body);
      else {
        const { data } = await api.post<{ created: number }>('/admin/classes', body);
        toast.success(data.created > 1 ? `${data.created} weekly classes created` : 'Class created');
      }
      if (cls) toast.success('Class updated — booked members were notified of any time change');
      onSaved();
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
      title={cls ? 'Edit class' : 'New class'}
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="class-form" loading={busy}>
            Save class
          </Button>
        </>
      }
    >
      <form id="class-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <Input label="Class name *" value={form.name} onChange={set('name')} placeholder="e.g. HIIT Blast" />
        <Input label="Type" value={form.type} onChange={set('type')} placeholder="HIIT, Yoga, Boxing…" />
        <Select label="Trainer *" value={form.trainerId} onChange={set('trainerId')}>
          <option value="">Choose trainer…</option>
          {(trainers.data ?? [])
            .filter((t) => t.isActive)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {fullName(t.staffProfile?.user)}
              </option>
            ))}
        </Select>
        <Input label="Date & time *" type="datetime-local" value={form.schedule} onChange={set('schedule')} />
        <Input label="Duration (min)" type="number" min="15" max="240" value={form.duration} onChange={set('duration')} />
        <Input label="Capacity" type="number" min="1" value={form.capacity} onChange={set('capacity')} hint={cls ? `${cls.bookedCount} booked — raising capacity auto-books the waitlist` : undefined} />
        {!cls && (
          <Select label="Repeat weekly" value={form.repeatWeeks} onChange={set('repeatWeeks')}>
            {[1, 2, 4, 6, 8, 12].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'Does not repeat' : `For ${n} weeks`}
              </option>
            ))}
          </Select>
        )}
        <Textarea label="Description" value={form.description} onChange={set('description')} rows={3} className="sm:col-span-2" />
      </form>
    </Modal>
  );
}

function Roster({ classId, onClose, onChanged }: { classId: string; onClose: () => void; onChanged: () => void }) {
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi<{ class: GymClass; bookings: Booking[] }>(`/admin/classes/${classId}/roster`);
  const [adding, setAdding] = useState<PickedMember | null>(null);
  const { busy, run } = useAction();

  const mark = (b: Booking, status: 'ATTENDED' | 'NO_SHOW' | 'BOOKED' | 'CANCELLED') =>
    run(b.id, async () => {
      if (status === 'CANCELLED' && !(await confirmAction({ title: 'Remove from class?', text: fullName(b.memberProfile?.user), confirmText: 'Remove', danger: true }))) return;
      try {
        await api.patch(`/admin/bookings/${b.id}`, { status });
        void reload();
        onChanged();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  const add = () =>
    adding &&
    run('add', async () => {
      try {
        const { data: b } = await api.post<Booking>(`/admin/classes/${classId}/bookings`, { memberProfileId: adding.id });
        toast.success(b.status === 'WAITLISTED' ? 'Class full — added to waitlist' : 'Member booked');
        setAdding(null);
        void reload();
        onChanged();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  const past = data ? new Date(data.class.schedule) < new Date() : false;
  const active = (data?.bookings ?? []).filter((b) => b.status !== 'CANCELLED');
  const cancelled = (data?.bookings ?? []).filter((b) => b.status === 'CANCELLED');

  return (
    <Modal open onClose={onClose} title={data ? data.class.name : 'Roster'} size="max-w-2xl">
      {loading && <PageLoader />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {dateTime(data.class.schedule)} · {data.class.duration} min · {active.filter((b) => b.status !== 'WAITLISTED').length}/{data.class.capacity} booked
          </p>
          {can('members.manage') && !past && (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <MemberPicker value={adding} onChange={setAdding} label="Add member" />
              </div>
              <Button onClick={add} disabled={!adding} loading={busy === 'add'}>
                <UserPlus className="h-4 w-4" /> Add
              </Button>
            </div>
          )}
          {!active.length && <p className="py-6 text-center text-muted">No bookings yet.</p>}
          <ul className="space-y-2">
            {active.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-paper-3 px-3 py-2.5">
                <Avatar user={b.memberProfile?.user} size="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{fullName(b.memberProfile?.user)}</p>
                  <p className="text-xs text-muted">Booked {date(b.bookedAt)}</p>
                </div>
                <Badge status={b.status} />
                <div className="flex gap-1">
                  {b.status !== 'WAITLISTED' && (
                    <>
                      <Button size="sm" variant={b.status === 'ATTENDED' ? 'primary' : 'dark'} loading={busy === b.id} onClick={() => mark(b, b.status === 'ATTENDED' ? 'BOOKED' : 'ATTENDED')}>
                        Attended
                      </Button>
                      <Button size="sm" variant={b.status === 'NO_SHOW' ? 'danger' : 'dark'} disabled={busy === b.id} onClick={() => mark(b, b.status === 'NO_SHOW' ? 'BOOKED' : 'NO_SHOW')}>
                        No-show
                      </Button>
                    </>
                  )}
                  {!past && ['BOOKED', 'WAITLISTED'].includes(b.status) && (
                    <button onClick={() => mark(b, 'CANCELLED')} className="rounded-md p-2 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label="Remove booking">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!!cancelled.length && <p className="text-xs text-muted">{cancelled.length} cancelled booking(s)</p>}
        </div>
      )}
    </Modal>
  );
}

export default function Classes() {
  const { can } = useAuth();
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const qs = `from=${week.toISOString()}&to=${addDays(week, 7).toISOString()}`;
  const { data, loading, error, reload } = useApi<GymClass[]>(`/admin/classes?${qs}`);
  const [editing, setEditing] = useState<GymClass | 'new' | null>(null);
  const [roster, setRoster] = useState<string | null>(null);

  const cancelClass = async (c: GymClass) => {
    const ok = await confirmAction({
      title: 'Cancel this class?',
      text: `${c.name} on ${dateTime(c.schedule)}. ${c.bookedCount + c.waitlistCount} booked/waitlisted member(s) will be notified.`,
      confirmText: 'Cancel class',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/classes/${c.id}`);
      toast.success('Class cancelled');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Classes"
        subtitle={can('classes.manage') ? 'Schedule classes, manage capacity and take attendance.' : 'Your class rosters and attendance.'}
        actions={
          can('classes.manage') && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> New class
            </Button>
          )
        }
      />
      <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-paper-2 p-2">
        <Button variant="ghost" size="sm" onClick={() => setWeek((w) => addDays(w, -7))} aria-label="Previous week">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="text-center">
          <p className="font-display text-lg font-bold uppercase">
            {date(week)} – {date(addDays(week, 6))}
          </p>
          {startOfWeek(new Date()).getTime() !== week.getTime() && (
            <button className="text-xs text-brand-deep hover:underline" onClick={() => setWeek(startOfWeek(new Date()))}>
              Back to this week
            </button>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setWeek((w) => addDays(w, 7))} aria-label="Next week">
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {loading && <SkeletonRows rows={5} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && (
        <EmptyState icon={CalendarDays} title="No classes this week" action={can('classes.manage') && <Button onClick={() => setEditing('new')}>Schedule a class</Button>}>
          Use the arrows to browse other weeks.
        </EmptyState>
      )}
      <div className="space-y-8">
        {groupByDay(data ?? []).map(([day, items]) => (
          <div key={day}>
            <h2 className="mb-3 flex items-center gap-3 text-xl font-extrabold uppercase italic">
              <span className="h-5 w-1.5 bg-brand" /> {weekday(items[0].schedule)}
            </h2>
            <div className="space-y-3">
              {items.map((c) => (
                <ClassRow
                  key={c.id}
                  c={c}
                  action={
                    <>
                      <Button size="sm" variant="dark" onClick={() => setRoster(c.id)}>
                        <ClipboardList className="h-4 w-4" /> Roster
                      </Button>
                      {can('classes.manage') && (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {new Date(c.schedule) > new Date() && (
                            <Button size="sm" variant="ghost" onClick={() => cancelClass(c)} aria-label={`Cancel ${c.name}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </>
                      )}
                    </>
                  }
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      {editing && <ClassForm cls={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {roster && <Roster classId={roster} onClose={() => setRoster(null)} onChanged={reload} />}
    </div>
  );
}
