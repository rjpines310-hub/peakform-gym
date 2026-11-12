import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, CreditCard, KeyRound, Pencil, ShieldOff, ShieldCheck } from 'lucide-react';
import { Avatar, Badge, Button, ErrorState, Input, Modal, PageLoader, Select, Tabs } from '../../components/ui';
import { confirmAction, promptText } from '../../components/confirm';
import { Goals, ProgressTracker, WorkoutPlans } from '../../components/fitness';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, dateTime, fullName, label, money, time, toDateInput } from '../../lib/format';
import type { Attendance, Booking, Membership, MemberProfile, Payment, Plan, TrainingSession, UserLite } from '../../lib/types';
import { paymentMethods } from './Members';

type Detail = MemberProfile & {
  user: UserLite & { email: string; createdAt: string; status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE' };
  memberships: Membership[];
  payments: Payment[];
  bookings: Booking[];
  attendance: Attendance[];
  sessions: TrainingSession[];
  currentMembership: Membership | null;
};

function SellPlan({ memberId, onClose, onDone }: { memberId: string; onClose: () => void; onDone: () => void }) {
  const plans = useApi<Plan[]>('/admin/plans');
  const [form, setForm] = useState({ planId: '', method: 'CASH', reference: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const plan = plans.data?.find((p) => p.id === form.planId);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.planId) return setError('Choose a plan');
    if (form.method !== 'CASH' && form.reference.trim().length < 4) return setError('Enter the payment reference number');
    setBusy(true);
    try {
      await api.post(`/admin/members/${memberId}/memberships`, form);
      toast.success(`${plan?.name} activated · ${money(plan?.price)} recorded`);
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
      title="Sell / renew plan"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="sell-plan" loading={busy}>
            Record payment & activate
          </Button>
        </>
      }
    >
      <form id="sell-plan" onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Select label="Plan" value={form.planId} onChange={(e) => setForm((f) => ({ ...f, planId: e.target.value }))}>
          <option value="">Choose a plan…</option>
          {(plans.data ?? [])
            .filter((p) => p.isActive)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {money(p.price)} / {p.duration} days
              </option>
            ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Payment method" value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}>
            {paymentMethods.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
          <Input label="Reference #" value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} disabled={form.method === 'CASH'} />
        </div>
        <Input label="Notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional" />
        <p className="text-xs text-muted">If the member already has an active plan, the new one starts when it ends.</p>
      </form>
    </Modal>
  );
}

function EditMember({ m, onClose, onDone }: { m: Detail; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({
    firstName: m.user.firstName,
    lastName: m.user.lastName,
    email: m.user.email,
    phone: m.user.phone ?? '',
    dateOfBirth: toDateInput(m.dateOfBirth),
    gender: m.gender ?? '',
    address: m.address ?? '',
    emergencyContact: m.emergencyContact ?? '',
    emergencyPhone: m.emergencyPhone ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put(`/admin/members/${m.id}`, form);
      toast.success('Member updated');
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit member"
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-member" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-member" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input label="First name" value={form.firstName} onChange={set('firstName')} />
        <Input label="Last name" value={form.lastName} onChange={set('lastName')} />
        <Input label="Email" type="email" value={form.email} onChange={set('email')} />
        <Input label="Phone" value={form.phone} onChange={set('phone')} />
        <Input label="Date of birth" type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
        <Select label="Gender" value={form.gender} onChange={set('gender')}>
          <option value="">Not specified</option>
          <option>Female</option>
          <option>Male</option>
          <option>Non-binary</option>
        </Select>
        <Input label="Address" value={form.address} onChange={set('address')} className="sm:col-span-2" />
        <Input label="Emergency contact" value={form.emergencyContact} onChange={set('emergencyContact')} />
        <Input label="Emergency phone" value={form.emergencyPhone} onChange={set('emergencyPhone')} />
      </form>
    </Modal>
  );
}

export default function MemberDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const { data: m, loading, error, reload } = useApi<Detail>(`/admin/members/${id}`);
  const [tab, setTab] = useState('memberships');
  const [modal, setModal] = useState<'sell' | 'edit' | null>(null);

  if (loading) return <PageLoader />;
  if (error || !m) return <ErrorState message={error ?? 'Member not found'} onRetry={reload} />;

  const setStatus = async (status: 'ACTIVE' | 'SUSPENDED') => {
    const ok = await confirmAction({
      title: status === 'SUSPENDED' ? 'Suspend account?' : 'Reactivate account?',
      text: status === 'SUSPENDED' ? `${fullName(m.user)} won't be able to log in or check in.` : `${fullName(m.user)} will regain access.`,
      confirmText: status === 'SUSPENDED' ? 'Suspend' : 'Reactivate',
      danger: status === 'SUSPENDED',
    });
    if (!ok) return;
    try {
      await api.patch(`/admin/members/${m.id}/status`, { status });
      toast.success(status === 'SUSPENDED' ? 'Account suspended' : 'Account reactivated');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const resetPassword = async () => {
    const pw = await promptText({ title: 'Reset password', text: `Set a new temporary password for ${fullName(m.user)} (8+ chars, letter & number).`, confirmText: 'Reset', minLength: 8 });
    if (!pw) return;
    try {
      await api.post(`/admin/members/${m.id}/reset-password`, { password: pw });
      toast.success('Password reset. Share the new password with the member.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const membershipStatus = async (ms: Membership, status: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED') => {
    const ok = await confirmAction({ title: `${label(status === 'ACTIVE' ? 'Resume' : status === 'SUSPENDED' ? 'Suspend' : 'Cancel')} membership?`, text: ms.membershipPlan.name, danger: status !== 'ACTIVE', confirmText: 'Confirm' });
    if (!ok) return;
    try {
      await api.patch(`/admin/memberships/${ms.id}`, { status });
      toast.success('Membership updated');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const tabs = [
    { value: 'memberships', label: 'Memberships' },
    { value: 'payments', label: 'Payments' },
    { value: 'attendance', label: 'Attendance' },
    { value: 'bookings', label: 'Classes' },
    { value: 'sessions', label: 'PT' },
    ...(can('workouts.manage') ? [{ value: 'workouts', label: 'Workouts' }, { value: 'progress', label: 'Progress' }] : []),
  ];

  return (
    <div>
      <Link to="/admin/members" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Members
      </Link>
      <div className="card mb-6 p-5">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <Avatar user={m.user} size="h-16 w-16 text-xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="display text-4xl">{fullName(m.user)}</h1>
                <Badge status={m.user.status} />
              </div>
              <p className="text-sm text-muted">
                {m.user.email} {m.user.phone && `· ${m.user.phone}`} · joined {date(m.user.createdAt)}
              </p>
              {m.currentMembership ? (
                <p className="mt-1 text-sm text-emerald-700">
                  {m.currentMembership.membershipPlan.name} active until {date(m.currentMembership.endDate)}
                </p>
              ) : (
                <p className="mt-1 text-sm text-red-700">No active membership</p>
              )}
            </div>
          </div>
          {can('members.manage') && (
            <div className="flex flex-wrap gap-2">
              {can('payments.manage') && (
                <Button onClick={() => setModal('sell')}>
                  <CreditCard className="h-4 w-4" /> Sell / renew
                </Button>
              )}
              <Button variant="dark" onClick={() => setModal('edit')}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
              <Button variant="dark" onClick={resetPassword}>
                <KeyRound className="h-4 w-4" /> Reset password
              </Button>
              {m.user.status === 'ACTIVE' ? (
                <Button variant="dark" onClick={() => setStatus('SUSPENDED')}>
                  <ShieldOff className="h-4 w-4" /> Suspend
                </Button>
              ) : (
                <Button variant="dark" onClick={() => setStatus('ACTIVE')}>
                  <ShieldCheck className="h-4 w-4" /> Reactivate
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted uppercase">Date of birth</p>
            <p>{date(m.dateOfBirth)}</p>
          </div>
          <div>
            <p className="text-xs text-muted uppercase">Gender</p>
            <p>{m.gender || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-muted uppercase">Emergency contact</p>
            <p>{m.emergencyContact ? `${m.emergencyContact} ${m.emergencyPhone ?? ''}` : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-muted uppercase">Address</p>
            <p>{m.address || '—'}</p>
          </div>
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={tabs} />

      {tab === 'memberships' && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Period</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!m.memberships.length && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted">
                    No memberships yet.
                  </td>
                </tr>
              )}
              {m.memberships.map((ms) => (
                <tr key={ms.id}>
                  <td className="font-semibold">{ms.membershipPlan.name}</td>
                  <td className="whitespace-nowrap">{ms.status === 'PENDING' ? 'Awaiting payment' : `${date(ms.startDate)} – ${date(ms.endDate)}`}</td>
                  <td>
                    <Badge status={ms.status} />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {can('payments.manage') && ms.status === 'ACTIVE' && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => membershipStatus(ms, 'SUSPENDED')}>
                          Suspend
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => membershipStatus(ms, 'CANCELLED')}>
                          Cancel
                        </Button>
                      </>
                    )}
                    {can('payments.manage') && ms.status === 'SUSPENDED' && new Date(ms.endDate) > new Date() && (
                      <Button variant="ghost" size="sm" onClick={() => membershipStatus(ms, 'ACTIVE')}>
                        Resume
                      </Button>
                    )}
                    {ms.status === 'PENDING' && can('payments.manage') && (
                      <Link to="/admin/payments?status=PENDING" className="btn btn-ghost btn-sm">
                        Verify payment
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payments' && (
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
              {!m.payments.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted">
                    No payments.
                  </td>
                </tr>
              )}
              {m.payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{dateTime(p.paidAt ?? p.createdAt)}</td>
                  <td>{p.membership?.membershipPlan.name}</td>
                  <td className="font-semibold">{money(p.amount)}</td>
                  <td>{label(p.method)}</td>
                  <td className="text-muted">{p.transactionId ?? '—'}</td>
                  <td>
                    <Badge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Method</th>
              </tr>
            </thead>
            <tbody>
              {!m.attendance.length && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-muted">
                    No visits yet.
                  </td>
                </tr>
              )}
              {m.attendance.map((a) => (
                <tr key={a.id}>
                  <td>{dateTime(a.checkInTime)}</td>
                  <td>{a.checkOutTime ? time(a.checkOutTime) : '—'}</td>
                  <td>{a.method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>When</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {!m.bookings.length && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-muted">
                    No class bookings.
                  </td>
                </tr>
              )}
              {m.bookings.map((b) => (
                <tr key={b.id}>
                  <td>{b.class.name}</td>
                  <td>{dateTime(b.class.schedule)}</td>
                  <td>
                    <Badge status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'sessions' && (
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
              {!m.sessions.length && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted">
                    No PT sessions.
                  </td>
                </tr>
              )}
              {m.sessions.map((s) => (
                <tr key={s.id}>
                  <td>{dateTime(s.schedule)}</td>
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

      {tab === 'workouts' && <WorkoutPlans base={`/admin/members/${m.id}`} readOnlyHint={`Plans you create here appear in ${m.user.firstName}'s member dashboard.`} />}
      {tab === 'progress' && (
        <div className="grid gap-8 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <ProgressTracker base={`/admin/members/${m.id}`} />
          </div>
          <Goals base={`/admin/members/${m.id}`} />
        </div>
      )}

      {modal === 'sell' && <SellPlan memberId={m.id} onClose={() => setModal(null)} onDone={reload} />}
      {modal === 'edit' && <EditMember m={m} onClose={() => setModal(null)} onDone={reload} />}
    </div>
  );
}
