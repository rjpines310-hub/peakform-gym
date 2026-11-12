import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { Dumbbell, Flag, GripVertical, LineChart as ChartIcon, Pencil, Plus, Target, Trash2, Trophy } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, SkeletonRows, Textarea, Toggle } from './ui';
import { confirmAction } from './confirm';
import { api, errorMessage } from '../lib/api';
import { useApi } from '../lib/useApi';
import { date, num, toDateInput } from '../lib/format';
import type { Exercise, Goal, ProgressEntry, WorkoutPlan } from '../lib/types';

export const chartTooltip = {
  contentStyle: { background: '#ffffff', border: '1px solid #e4e4e0', borderRadius: 8, color: '#111111', boxShadow: '0 8px 24px -12px rgba(0,0,0,0.25)' },
  labelStyle: { color: '#6b6b6b' },
};

// ---------------- workout plans ----------------

const blankExercise = (): Exercise => ({ name: '', sets: '', reps: '', weight: '', notes: '' });

function PlanEditor({ base, plan, onClose, onSaved }: { base: string; plan?: WorkoutPlan; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [isActive, setActive] = useState(plan?.isActive ?? true);
  const [exercises, setExercises] = useState<Exercise[]>(plan?.exercises.length ? plan.exercises.map((e) => ({ ...e, sets: e.sets ?? '' })) : [blankExercise()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const update = (i: number, k: keyof Exercise, v: string) => setExercises((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const move = (i: number, d: number) =>
    setExercises((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const copy = [...xs];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const filled = exercises.filter((x) => x.name.trim());
    if (!name.trim()) return setError('Give the plan a name');
    if (!filled.length) return setError('Add at least one exercise');
    const badSets = filled.find((x) => x.sets !== '' && x.sets != null && (!Number.isInteger(Number(x.sets)) || Number(x.sets) < 1));
    if (badSets) return setError(`Sets for "${badSets.name}" must be a whole number`);
    setError('');
    setBusy(true);
    try {
      const body = { name, description, isActive, exercises: filled.map(({ id: _id, ...x }) => ({ ...x, sets: x.sets === '' ? undefined : x.sets })) };
      if (plan) await api.put(`${base}/workouts/${plan.id}`, body);
      else await api.post(`${base}/workouts`, body);
      toast.success(plan ? 'Workout plan updated' : 'Workout plan created');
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
      title={plan ? 'Edit workout plan' : 'New workout plan'}
      size="max-w-3xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="plan-form" loading={busy}>
            Save plan
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={save} className="space-y-4">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Input label="Plan name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Upper body strength" />
          <Toggle checked={isActive} onChange={setActive} label="Active plan" />
        </div>
        <Textarea label="Description" value={description ?? ''} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Focus, frequency, rest times…" />
        <div>
          <p className="label">Exercises</p>
          <div className="space-y-2">
            {exercises.map((x, i) => (
              <div key={i} className="grid grid-cols-12 items-start gap-2 rounded-lg border border-line bg-paper-3/50 p-2">
                <div className="col-span-12 flex items-center gap-1 sm:col-span-4">
                  <div className="flex flex-col">
                    <button type="button" onClick={() => move(i, -1)} className="text-muted hover:text-fg disabled:opacity-30" disabled={i === 0} aria-label="Move up">
                      ▲
                    </button>
                    <button type="button" onClick={() => move(i, 1)} className="text-muted hover:text-fg disabled:opacity-30" disabled={i === exercises.length - 1} aria-label="Move down">
                      ▼
                    </button>
                  </div>
                  <GripVertical className="hidden h-4 w-4 text-fg/20 sm:block" aria-hidden />
                  <input className="input" placeholder="Exercise" value={x.name} onChange={(e) => update(i, 'name', e.target.value)} aria-label="Exercise name" />
                </div>
                <input className="input col-span-3 sm:col-span-2" placeholder="Sets" inputMode="numeric" value={String(x.sets ?? '')} onChange={(e) => update(i, 'sets', e.target.value)} aria-label="Sets" />
                <input className="input col-span-4 sm:col-span-2" placeholder="Reps" value={x.reps ?? ''} onChange={(e) => update(i, 'reps', e.target.value)} aria-label="Reps" />
                <input className="input col-span-4 sm:col-span-3" placeholder="Weight" value={x.weight ?? ''} onChange={(e) => update(i, 'weight', e.target.value)} aria-label="Weight" />
                <button
                  type="button"
                  onClick={() => setExercises((xs) => (xs.length > 1 ? xs.filter((_, j) => j !== i) : [blankExercise()]))}
                  className="col-span-1 flex h-11 items-center justify-center rounded-md text-muted hover:bg-red-500/10 hover:text-red-700"
                  aria-label="Remove exercise"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="dark" size="sm" className="mt-3" onClick={() => setExercises((xs) => [...xs, blankExercise()])}>
            <Plus className="h-4 w-4" /> Add exercise
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function WorkoutPlans({ base, readOnlyHint }: { base: string; readOnlyHint?: string }) {
  const { data, loading, error, reload } = useApi<WorkoutPlan[]>(`${base}/workouts`);
  const [editing, setEditing] = useState<WorkoutPlan | 'new' | null>(null);

  const remove = async (p: WorkoutPlan) => {
    if (!(await confirmAction({ title: 'Delete plan?', text: `"${p.name}" and its exercises will be removed.`, confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`${base}/workouts/${p.id}`);
      toast.success('Plan deleted');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{readOnlyHint ?? 'Build routines, track sets and reps, and keep your active plan front and center.'}</p>
        <Button onClick={() => setEditing('new')} className="shrink-0">
          <Plus className="h-4 w-4" /> New plan
        </Button>
      </div>
      {loading && <SkeletonRows rows={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && (
        <EmptyState icon={Dumbbell} title="No workout plans yet" action={<Button onClick={() => setEditing('new')}>Create a plan</Button>}>
          Create your first routine to track exercises, sets, reps and weights.
        </EmptyState>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {(data ?? []).map((p, i) => (
          <div key={p.id} className="card page-enter flex flex-col p-5" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-2xl font-extrabold uppercase italic">{p.name}</h3>
                  {p.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}
                </div>
                {p.description && <p className="text-sm text-muted">{p.description}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                <button onClick={() => setEditing(p)} className="rounded-md p-2 text-muted hover:bg-fg/5 hover:text-fg" aria-label={`Edit ${p.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button onClick={() => remove(p)} className="rounded-md p-2 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label={`Delete ${p.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <ol className="space-y-1.5 text-sm">
              {p.exercises.map((x, j) => (
                <li key={x.id ?? j} className="flex items-baseline justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0">
                  <span>
                    <span className="mr-2 font-display font-bold text-brand-deep">{j + 1}</span>
                    {x.name}
                  </span>
                  <span className="text-right whitespace-nowrap text-muted">
                    {[x.sets && `${x.sets} sets`, x.reps && `${x.reps} reps`, x.weight].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-fg/40">Updated {date(p.updatedAt)}</p>
          </div>
        ))}
      </div>
      {editing && <PlanEditor base={base} plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}

// ---------------- progress ----------------

const metrics = [
  { k: 'weight', label: 'Weight', unit: 'kg' },
  { k: 'bodyFat', label: 'Body fat', unit: '%' },
  { k: 'muscleMass', label: 'Muscle mass', unit: 'kg' },
  { k: 'waist', label: 'Waist', unit: 'cm' },
  { k: 'chest', label: 'Chest', unit: 'cm' },
  { k: 'arms', label: 'Arms', unit: 'cm' },
  { k: 'legs', label: 'Legs', unit: 'cm' },
] as const;
type MetricKey = (typeof metrics)[number]['k'];

function ProgressForm({ base, onClose, onSaved }: { base: string; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({ recordedAt: toDateInput(new Date()) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!metrics.some((m) => form[m.k])) return setError('Enter at least one measurement');
    const bad = metrics.find((m) => form[m.k] && (isNaN(Number(form[m.k])) || Number(form[m.k]) < 0));
    if (bad) return setError(`${bad.label} must be a positive number`);
    setBusy(true);
    try {
      const recordedAt = form.recordedAt === toDateInput(new Date()) ? new Date().toISOString() : new Date(`${form.recordedAt}T12:00`).toISOString();
      await api.post(`${base}/progress`, { ...form, recordedAt });
      toast.success('Progress logged');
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
      title="Log measurements"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="progress-form" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="progress-form" onSubmit={save} className="grid grid-cols-2 gap-3">
        {error && <p className="col-span-2 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Input label="Date" type="date" max={toDateInput(new Date())} value={form.recordedAt} onChange={(e) => setForm((f) => ({ ...f, recordedAt: e.target.value }))} className="col-span-2" />
        {metrics.map((m) => (
          <Input key={m.k} label={`${m.label} (${m.unit})`} type="number" step="0.1" min="0" inputMode="decimal" value={form[m.k] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [m.k]: e.target.value }))} />
        ))}
        <Textarea label="Notes" className="col-span-2" rows={2} value={form.notes ?? ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
      </form>
    </Modal>
  );
}

function GoalForm({ base, goal, onClose, onSaved }: { base: string; goal?: Goal; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    title: goal?.title ?? '',
    targetValue: goal?.targetValue != null ? String(goal.targetValue) : '',
    currentValue: goal?.currentValue != null ? String(goal.currentValue) : '',
    unit: goal?.unit ?? '',
    deadline: toDateInput(goal?.deadline),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError('Describe your goal');
    setBusy(true);
    try {
      if (goal) await api.put(`${base}/goals/${goal.id}`, form);
      else await api.post(`${base}/goals`, form);
      toast.success(goal ? 'Goal updated' : 'Goal added');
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
      title={goal ? 'Edit goal' : 'New goal'}
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="goal-form" loading={busy}>
            Save goal
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={save} className="grid grid-cols-2 gap-3">
        {error && <p className="col-span-2 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Input label="Goal *" placeholder="e.g. Deadlift 140 kg" value={form.title} onChange={set('title')} className="col-span-2" />
        <Input label="Current" type="number" step="0.1" value={form.currentValue} onChange={set('currentValue')} />
        <Input label="Target" type="number" step="0.1" value={form.targetValue} onChange={set('targetValue')} />
        <Input label="Unit" placeholder="kg, reps, min…" value={form.unit} onChange={set('unit')} />
        <Input label="Deadline" type="date" value={form.deadline} onChange={set('deadline')} />
      </form>
    </Modal>
  );
}

const goalPct = (g: Goal) => {
  if (g.status === 'ACHIEVED') return 100;
  if (g.targetValue == null || g.currentValue == null || Number(g.targetValue) === 0) return null;
  return Math.max(0, Math.min(100, Math.round((Number(g.currentValue) / Number(g.targetValue)) * 100)));
};

export function Goals({ base }: { base: string }) {
  const { data, loading, error, reload } = useApi<Goal[]>(`${base}/goals`);
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const setStatus = async (g: Goal, status: Goal['status']) => {
    try {
      await api.put(`${base}/goals/${g.id}`, { status });
      toast.success(status === 'ACHIEVED' ? 'Goal achieved — great work! 🏆' : 'Goal updated');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async (g: Goal) => {
    if (!(await confirmAction({ title: 'Delete goal?', text: g.title, confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`${base}/goals/${g.id}`);
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold uppercase italic">
          <Target className="h-6 w-6 text-brand-deep" /> Goals
        </h2>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" /> Add goal
        </Button>
      </div>
      {loading && <SkeletonRows rows={2} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && (
        <EmptyState icon={Flag} title="Set a goal">
          Goals with a target and deadline keep you accountable.
        </EmptyState>
      )}
      <div className="space-y-3">
        {(data ?? []).map((g) => {
          const pct = goalPct(g);
          return (
            <div key={g.id} className={`card p-4 ${g.status !== 'ACTIVE' ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{g.title}</p>
                  <p className="text-xs text-muted">
                    {g.currentValue != null && `${num(g.currentValue)} → `}
                    {g.targetValue != null && `${num(g.targetValue)} ${g.unit ?? ''}`}
                    {g.deadline && ` · by ${date(g.deadline)}`}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Badge status={g.status} />
                  {g.status === 'ACTIVE' && (
                    <button onClick={() => setStatus(g, 'ACHIEVED')} className="rounded-md p-1.5 text-muted hover:bg-brand-soft hover:text-brand-deep" aria-label="Mark achieved" title="Mark achieved">
                      <Trophy className="h-4 w-4" />
                    </button>
                  )}
                  <button onClick={() => setEditing(g)} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Edit goal">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(g)} className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label="Delete goal">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {pct !== null && (
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper-4" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-(--ease-snap)" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {editing && <GoalForm base={base} goal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}

export function ProgressTracker({ base }: { base: string }) {
  const { data, loading, error, reload } = useApi<ProgressEntry[]>(`${base}/progress`);
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState<MetricKey[]>(['weight', 'bodyFat']);
  const entries = data ?? [];
  const chart = entries.map((e) => ({ date: date(e.recordedAt), ...Object.fromEntries(metrics.map((m) => [m.k, e[m.k] != null ? Number(e[m.k]) : null])) }));
  const latest = entries[entries.length - 1];
  const first = entries[0];

  const remove = async (e: ProgressEntry) => {
    if (!(await confirmAction({ title: 'Delete entry?', text: `Measurements from ${date(e.recordedAt)}`, confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`${base}/progress/${e.id}`);
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const colors: Record<MetricKey, string> = { weight: '#eba51e', bodyFat: '#111111', muscleMass: '#34d399', waist: '#60a5fa', chest: '#f472b6', arms: '#a78bfa', legs: '#fb7185' };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold uppercase italic">
          <ChartIcon className="h-6 w-6 text-brand-deep" /> Measurements
        </h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Log entry
        </Button>
      </div>
      {loading && <SkeletonRows rows={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !entries.length && (
        <EmptyState icon={ChartIcon} title="No measurements yet" action={<Button onClick={() => setAdding(true)}>Log first entry</Button>}>
          Log your weight and measurements regularly to see your progress charted over time.
        </EmptyState>
      )}
      {!!entries.length && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {metrics.slice(0, 4).map((m) => {
              const v = latest?.[m.k];
              const start = entries.find((e) => e[m.k] != null)?.[m.k];
              const delta = v != null && start != null && first !== latest ? Number(v) - Number(start) : null;
              return (
                <div key={m.k} className="card p-4">
                  <p className="text-xs text-muted uppercase">{m.label}</p>
                  <p className="font-display text-2xl font-extrabold">
                    {num(v)} <span className="text-sm text-muted">{v != null ? m.unit : ''}</span>
                  </p>
                  {delta !== null && delta !== 0 && (
                    <p className={`text-xs ${delta < 0 ? 'text-emerald-700' : 'text-brand-deep'}`}>
                      {delta > 0 ? '+' : ''}
                      {num(delta)} since start
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="card mb-4 p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {metrics.map((m) => (
                <button
                  key={m.k}
                  onClick={() => setShown((s) => (s.includes(m.k) ? s.filter((x) => x !== m.k) : [...s, m.k]))}
                  aria-pressed={shown.includes(m.k)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${shown.includes(m.k) ? 'border-transparent text-ink' : 'border-line text-muted hover:text-fg'}`}
                  style={shown.includes(m.k) ? { background: colors[m.k] } : undefined}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid stroke="#e4e4e0" strokeDasharray="3 3" />
                  <XAxis dataKey="date" stroke="#6b6b6b" fontSize={12} />
                  <YAxis stroke="#6b6b6b" fontSize={12} />
                  <Tooltip {...chartTooltip} />
                  <Legend />
                  {shown.map((k) => (
                    <Line key={k} type="monotone" dataKey={k} name={metrics.find((m) => m.k === k)!.label} stroke={colors[k]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  {metrics.map((m) => (
                    <th key={m.k}>{m.label}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...entries].reverse().map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{date(e.recordedAt)}</td>
                    {metrics.map((m) => (
                      <td key={m.k}>{num(e[m.k])}</td>
                    ))}
                    <td>
                      <button onClick={() => remove(e)} className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label="Delete entry">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {adding && <ProgressForm base={base} onClose={() => setAdding(false)} onSaved={reload} />}
    </div>
  );
}
