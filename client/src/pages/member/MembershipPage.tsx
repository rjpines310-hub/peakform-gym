import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Banknote, Clock, Receipt, Smartphone } from 'lucide-react';
import { PlanCard, bestValueId, planPeriod } from '../../components/cards';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, SkeletonRows, Tabs } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { useSettings } from '../../context/SettingsContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, dateTime, label, money } from '../../lib/format';
import type { Membership, Payment, PaymentMethod, Plan } from '../../lib/types';

const methods: { value: Exclude<PaymentMethod, 'ONLINE'>; label: string; icon: typeof Banknote }[] = [
  { value: 'CASH', label: 'Cash at front desk', icon: Banknote },
  { value: 'GCASH', label: 'GCash', icon: Smartphone },
  { value: 'MAYA', label: 'Maya', icon: Smartphone },
  { value: 'BANK_TRANSFER', label: 'Bank transfer', icon: Receipt },
];

function PurchaseModal({ plan, renewing, onClose, onDone }: { plan: Plan; renewing: boolean; onClose: () => void; onDone: () => void }) {
  const { settings } = useSettings();
  const [method, setMethod] = useState<(typeof methods)[number]['value']>('CASH');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (method !== 'CASH' && reference.trim().length < 4) return setError('Enter the reference number from your payment receipt');
    setBusy(true);
    setError('');
    try {
      await api.post('/member/memberships/purchase', { planId: plan.id, method, reference: method === 'CASH' ? undefined : reference.trim() });
      toast.success(method === 'CASH' ? 'Purchase recorded. Pay at the front desk to activate.' : 'Payment submitted for verification.');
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
      title={renewing ? 'Renew membership' : 'Purchase membership'}
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="purchase-form" loading={busy}>
            {method === 'CASH' ? 'Reserve & pay at desk' : 'Submit payment'}
          </Button>
        </>
      }
    >
      <form id="purchase-form" onSubmit={submit} className="space-y-5">
        <div className="flex items-center justify-between rounded-lg border border-brand/40 bg-brand-soft px-4 py-3">
          <div>
            <p className="font-display text-xl font-bold uppercase">{plan.name}</p>
            <p className="text-sm text-muted">{planPeriod(plan.duration)}</p>
          </div>
          <p className="font-display text-3xl font-extrabold text-brand-deep">{money(plan.price)}</p>
        </div>
        {renewing && <p className="text-sm text-muted">Renewals stack: this plan will start the day your current membership ends.</p>}
        <fieldset>
          <legend className="label">Payment method</legend>
          <div className="grid grid-cols-2 gap-2">
            {methods.map((m) => (
              <label
                key={m.value}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-3 text-sm transition-colors ${method === m.value ? 'border-brand bg-brand-soft text-fg' : 'border-line text-muted hover:border-fg/30'}`}
              >
                <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
                <m.icon className={`h-4 w-4 ${method === m.value ? 'text-brand-deep' : ''}`} /> {m.label}
              </label>
            ))}
          </div>
        </fieldset>
        {method === 'CASH' ? (
          <p className="rounded-lg bg-paper-3 p-3 text-sm text-fg/80">Your plan will be reserved. Pay {money(plan.price)} at the front desk and staff will activate it immediately.</p>
        ) : (
          <>
            <div className="rounded-lg bg-paper-3 p-3 text-sm text-fg/80">
              Send <strong className="text-brand-deep">{money(plan.price)}</strong> via {label(method)}
              {settings.phone ? (
                <>
                  {' '}to <strong>{settings.phone}</strong> ({settings.gymName})
                </>
              ) : (
                ' to the account posted at the front desk'
              )}
              , then enter the reference number below. Staff will verify it and activate your plan.
            </div>
            <Input label="Reference number *" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. 1234 567 890" autoComplete="off" />
          </>
        )}
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

export default function MembershipPage() {
  const [params, setParams] = useSearchParams();
  const plans = useApi<Plan[]>('/public/plans');
  const memberships = useApi<Membership[]>('/member/memberships');
  const payments = useApi<Payment[]>('/member/payments');
  const [selected, setSelected] = useState<Plan | null>(null);
  const [tab, setTab] = useState<'plans' | 'history' | 'payments'>('plans');

  const now = Date.now();
  const active = (memberships.data ?? []).find((m) => m.status === 'ACTIVE' && new Date(m.startDate).getTime() <= now && new Date(m.endDate).getTime() >= now);
  const queued = (memberships.data ?? []).filter((m) => m.status === 'ACTIVE' && new Date(m.startDate).getTime() > now);
  const pending = (memberships.data ?? []).find((m) => m.status === 'PENDING');
  const best = bestValueId(plans.data ?? []);

  // Deep link from the public pricing page: /member/membership?plan=<id>
  useEffect(() => {
    const id = params.get('plan');
    if (!id || !plans.data || memberships.loading) return;
    const p = plans.data.find((x) => x.id === id);
    if (p && !pending) setSelected(p);
    setParams({}, { replace: true });
  }, [params, plans.data, memberships.loading, pending, setParams]);

  const reload = () => {
    void memberships.reload();
    void payments.reload();
  };

  const cancelPending = async () => {
    if (!pending) return;
    if (!(await confirmAction({ title: 'Cancel purchase?', text: `Your ${pending.membershipPlan.name} purchase will be cancelled.`, confirmText: 'Cancel purchase', danger: true }))) return;
    try {
      await api.post(`/member/memberships/${pending.id}/cancel`);
      toast.success('Purchase cancelled');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader title="Membership" subtitle="Manage your plan, renewals and payment history." />

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <div className={`card p-5 ${active ? 'border-brand/50' : ''}`}>
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">Current membership</p>
          {memberships.loading ? (
            <div className="skeleton mt-3 h-12" />
          ) : active ? (
            <>
              <p className="mt-1 font-display text-3xl font-extrabold uppercase italic">{active.membershipPlan.name}</p>
              <p className="text-sm text-muted">
                {date(active.startDate)} – {date(active.endDate)}
              </p>
              {queued.map((q) => (
                <p key={q.id} className="mt-2 text-sm text-brand-deep">
                  + {q.membershipPlan.name} queued from {date(q.startDate)} to {date(q.endDate)}
                </p>
              ))}
            </>
          ) : (
            <p className="mt-1 text-lg">No active membership. Choose a plan below.</p>
          )}
        </div>
        {pending && (
          <div className="card border-brand/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-brand-deep uppercase">
                  <Clock className="h-3.5 w-3.5" /> Awaiting payment confirmation
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold uppercase italic">{pending.membershipPlan.name}</p>
                <p className="text-sm text-muted">
                  {money(pending.membershipPlan.price)} · {label(pending.payments?.[0]?.method)}
                  {pending.payments?.[0]?.transactionId && ` · Ref ${pending.payments[0].transactionId}`}
                </p>
              </div>
              <Button variant="dark" size="sm" onClick={cancelPending}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'plans', label: active ? 'Renew / upgrade' : 'Choose a plan' },
          { value: 'history', label: 'Membership history' },
          { value: 'payments', label: 'Payment history' },
        ]}
      />

      {tab === 'plans' && (
        <>
          {plans.loading && <SkeletonRows rows={3} />}
          {plans.error && <ErrorState message={plans.error} onRetry={plans.reload} />}
          {pending && <p className="mb-4 text-sm text-muted">You can choose another plan once your pending purchase is confirmed or cancelled.</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {(plans.data ?? []).map((p, i) => (
              <div key={p.id} className="page-enter" style={{ animationDelay: `${i * 70}ms` }}>
                <PlanCard
                  plan={p}
                  featured={p.id === best}
                  current={active?.membershipPlanId === p.id}
                  action={
                    <Button className="w-full" variant={p.id === best ? 'primary' : 'dark'} disabled={!!pending} onClick={() => setSelected(p)}>
                      {active ? 'Renew with this plan' : 'Purchase'}
                    </Button>
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'history' &&
        (memberships.loading ? (
          <SkeletonRows />
        ) : !(memberships.data ?? []).length ? (
          <EmptyState title="No memberships yet">Your purchased plans will appear here.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {memberships.data!.map((m) => (
                  <tr key={m.id}>
                    <td className="font-semibold">{m.membershipPlan.name}</td>
                    <td>{m.status === 'PENDING' ? '—' : date(m.startDate)}</td>
                    <td>{m.status === 'PENDING' ? '—' : date(m.endDate)}</td>
                    <td>
                      <Badge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'payments' &&
        (payments.loading ? (
          <SkeletonRows />
        ) : payments.error ? (
          <ErrorState message={payments.error} onRetry={payments.reload} />
        ) : !(payments.data ?? []).length ? (
          <EmptyState icon={Receipt} title="No payments yet">Payments for your memberships will be listed here.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.data!.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{dateTime(p.paidAt ?? p.createdAt)}</td>
                    <td>{p.membership?.membershipPlan.name}</td>
                    <td className="font-semibold">{money(p.amount)}</td>
                    <td>{label(p.method)}</td>
                    <td className="text-muted">{p.transactionId ?? '—'}</td>
                    <td>
                      <Badge status={p.status} />
                      {p.status === 'FAILED' && p.notes && <p className="mt-1 text-xs text-muted">{p.notes}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {selected && <PurchaseModal plan={selected} renewing={!!active} onClose={() => setSelected(null)} onDone={reload} />}
    </div>
  );
}
