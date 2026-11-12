import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, UserPlus, Users } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, Select, SkeletonRows } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, fullName, money } from '../../lib/format';
import type { Membership, MemberProfile, Paged, Plan, UserLite } from '../../lib/types';

type Row = MemberProfile & { user: UserLite & { createdAt: string }; memberships: Membership[] };

export const paymentMethods = [
  ['CASH', 'Cash'],
  ['GCASH', 'GCash'],
  ['MAYA', 'Maya'],
  ['BANK_TRANSFER', 'Bank transfer'],
  ['ONLINE', 'Card / online'],
] as const;

function NewMember({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const plans = useApi<Plan[]>('/admin/plans');
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', dateOfBirth: '', emergencyContact: '', emergencyPhone: '', planId: '', method: 'CASH', reference: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const plan = plans.data?.find((p) => p.id === form.planId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('First and last name are required');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email');
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError('Temporary password needs 8+ characters with a letter and a number');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ id: string }>('/admin/members', form);
      toast.success(plan ? `Member created with ${plan.name} (${money(plan.price)} paid)` : 'Member created');
      onClose();
      navigate(`/admin/members/${data.id}`);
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
      title="New member"
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-member" loading={busy}>
            Create member
          </Button>
        </>
      }
    >
      <form id="new-member" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <Input label="First name *" value={form.firstName} onChange={set('firstName')} />
        <Input label="Last name *" value={form.lastName} onChange={set('lastName')} />
        <Input label="Email *" type="email" value={form.email} onChange={set('email')} />
        <Input label="Phone" value={form.phone} onChange={set('phone')} />
        <Input label="Temporary password *" type="text" value={form.password} onChange={set('password')} hint="Share with the member; they can change it later" autoComplete="off" />
        <Input label="Date of birth" type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
        <Input label="Emergency contact" value={form.emergencyContact} onChange={set('emergencyContact')} />
        <Input label="Emergency phone" value={form.emergencyPhone} onChange={set('emergencyPhone')} />
        <div className="rounded-lg border border-line p-4 sm:col-span-2">
          <p className="mb-3 font-display font-bold uppercase">Membership (optional)</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label="Plan" value={form.planId} onChange={set('planId')}>
              <option value="">No plan yet</option>
              {(plans.data ?? [])
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {money(p.price)}
                  </option>
                ))}
            </Select>
            <Select label="Paid via" value={form.method} onChange={set('method')} disabled={!form.planId}>
              {paymentMethods.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <Input label="Reference #" value={form.reference} onChange={set('reference')} disabled={!form.planId || form.method === 'CASH'} />
          </div>
          {plan && <p className="mt-2 text-xs text-muted">Payment of {money(plan.price)} will be recorded as paid and the membership activated immediately.</p>}
        </div>
      </form>
    </Modal>
  );
}

export default function Members() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [membership, setMembership] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const qs = new URLSearchParams({ page: String(page), search: debounced, status, membership }).toString();
  const { data, loading, error, reload } = useApi<Paged<Row>>(`/admin/members?${qs}`);
  const now = Date.now();

  return (
    <div>
      <PageHeader
        title="Members"
        subtitle={data ? `${data.total} member${data.total === 1 ? '' : 's'}` : undefined}
        actions={
          can('members.manage') && (
            <Button onClick={() => setCreating(true)}>
              <UserPlus className="h-4 w-4" /> New member
            </Button>
          )
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Search by name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search members" />
        </div>
        <select className="input" value={membership} onChange={(e) => (setMembership(e.target.value), setPage(1))} aria-label="Membership filter">
          <option value="">All memberships</option>
          <option value="active">Active membership</option>
          <option value="none">No active membership</option>
        </select>
        <select className="input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Account status filter">
          <option value="">All accounts</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>
      {loading && !data && <SkeletonRows rows={6} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.items.length && (
        <EmptyState icon={Users} title="No members found">
          {debounced || status || membership ? 'Try a different search or filter.' : 'Members who register online or at the front desk appear here.'}
        </EmptyState>
      )}
      {data && !!data.items.length && (
        <div className={`table-wrap transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <table className="table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Phone</th>
                <th>Membership</th>
                <th>Account</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((m) => {
                const current = m.memberships.find((x) => x.status === 'ACTIVE' && new Date(x.startDate).getTime() <= now && new Date(x.endDate).getTime() >= now);
                const pending = m.memberships.find((x) => x.status === 'PENDING');
                return (
                  <tr key={m.id}>
                    <td>
                      <Link to={`/admin/members/${m.id}`} className="flex items-center gap-3 hover:text-brand-deep">
                        <Avatar user={m.user} size="h-9 w-9" />
                        <div className="min-w-0">
                          <p className="font-semibold">{fullName(m.user)}</p>
                          <p className="text-xs text-muted">{m.user.email}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{m.user.phone || '—'}</td>
                    <td>
                      {current ? (
                        <div>
                          <Badge tone="green">{current.membershipPlan.name}</Badge>
                          <p className="mt-1 text-xs text-muted">until {date(current.endDate)}</p>
                        </div>
                      ) : pending ? (
                        <Badge status="PENDING">Payment pending</Badge>
                      ) : (
                        <Badge tone="gray">None</Badge>
                      )}
                    </td>
                    <td>
                      <Badge status={m.user.status} />
                    </td>
                    <td className="whitespace-nowrap text-muted">{date(m.user.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      {creating && <NewMember onClose={() => setCreating(false)} />}
    </div>
  );
}
