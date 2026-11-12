import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { planPeriod } from '../../components/cards';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Textarea, Toggle } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { label, lines, money } from '../../lib/format';
import type { Plan } from '../../lib/types';

const defaults: Record<Plan['type'], number> = { DAY_PASS: 1, MONTHLY: 30, QUARTERLY: 90, ANNUAL: 365 };

function PlanForm({ plan, onClose, onSaved }: { plan?: Plan; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    price: plan ? String(Number(plan.price)) : '',
    duration: String(plan?.duration ?? 30),
    type: plan?.type ?? ('MONTHLY' as Plan['type']),
    benefits: plan?.benefits ?? '',
    restrictions: plan?.restrictions ?? '',
    isActive: plan?.isActive ?? true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Plan name is required');
    if (form.price === '' || Number(form.price) < 0) return setError('Enter a valid price');
    if (!Number.isInteger(Number(form.duration)) || Number(form.duration) < 1) return setError('Duration must be at least 1 day');
    setBusy(true);
    try {
      if (plan) await api.put(`/admin/plans/${plan.id}`, form);
      else await api.post('/admin/plans', form);
      toast.success(plan ? 'Plan updated' : 'Plan created');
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
      title={plan ? 'Edit plan' : 'New plan'}
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="plan" loading={busy}>
            Save plan
          </Button>
        </>
      }
    >
      <form id="plan" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <Input label="Name *" value={form.name} onChange={set('name')} />
        <Select
          label="Type"
          value={form.type}
          onChange={(e) => {
            const type = e.target.value as Plan['type'];
            setForm((f) => ({ ...f, type, duration: String(defaults[type]) }));
          }}
        >
          {Object.keys(defaults).map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </Select>
        <Input label="Price (₱) *" type="number" min="0" step="0.01" value={form.price} onChange={set('price')} />
        <Input label="Duration (days) *" type="number" min="1" value={form.duration} onChange={set('duration')} hint={Number(form.duration) > 0 ? planPeriod(Number(form.duration)) : undefined} />
        <Textarea label="Short description" value={form.description} onChange={set('description')} rows={2} className="sm:col-span-2" />
        <Textarea label="Benefits (one per line)" value={form.benefits} onChange={set('benefits')} rows={4} />
        <Textarea label="Restrictions (one per line)" value={form.restrictions} onChange={set('restrictions')} rows={4} />
        <div className="sm:col-span-2">
          <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Visible on website and available for purchase" />
        </div>
      </form>
    </Modal>
  );
}

export default function Plans() {
  const { data, loading, error, reload } = useApi<Plan[]>('/admin/plans');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);

  const remove = async (p: Plan) => {
    const used = p._count?.memberships ?? 0;
    const ok = await confirmAction({
      title: used ? 'Hide plan?' : 'Delete plan?',
      text: used ? `${p.name} has ${used} membership record(s), so it will be hidden from sale instead of deleted.` : `${p.name} will be permanently deleted.`,
      confirmText: used ? 'Hide plan' : 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      const { data: r } = await api.delete<{ message?: string }>(`/admin/plans/${p.id}`);
      toast.success(r.message ?? 'Plan deleted');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Membership Plans"
        subtitle="Plans shown on the website and sold at the front desk."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New plan
          </Button>
        }
      />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={Tag} title="No plans yet" action={<Button onClick={() => setEditing('new')}>Create a plan</Button>} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((p) => (
          <div key={p.id} className={`card flex flex-col p-5 ${p.isActive ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-2xl font-extrabold uppercase italic">{p.name}</h3>
                  {!p.isActive && <Badge tone="gray">Hidden</Badge>}
                </div>
                <p className="text-sm text-muted">
                  {label(p.type)} · {planPeriod(p.duration)}
                </p>
              </div>
              <p className="font-display text-3xl font-extrabold text-brand-deep">{money(p.price)}</p>
            </div>
            {p.description && <p className="mt-2 text-sm text-fg/75">{p.description}</p>}
            <ul className="mt-3 flex-1 space-y-1 text-sm text-muted">
              {lines(p.benefits).map((b) => (
                <li key={b}>• {b}</li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs text-muted">{p._count?.memberships ?? 0} memberships sold</span>
              <div className="flex gap-1">
                <Button size="sm" variant="dark" onClick={() => setEditing(p)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {editing && <PlanForm plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}
