import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Download, Receipt, Search, Undo2, X } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows } from '../../components/ui';
import { confirmAction, promptText } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { dateTime, downloadCsv, fullName, label, money } from '../../lib/format';
import type { Paged, Payment } from '../../lib/types';
import { paymentMethods } from './Members';

type Row = Payment & { membership: NonNullable<Payment['membership']> & { memberProfile: { id: string; user: { firstName: string; lastName: string; email: string; avatar?: string | null } } } };

export default function Payments() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [method, setMethod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const { busy, run } = useAction();

  useEffect(() => {
    const t = setTimeout(() => (setDebounced(search), setPage(1)), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    if (params.get('status')) setParams({}, { replace: true });
  }, [params, setParams]);

  const qs = new URLSearchParams({ page: String(page), status, method, from, to, search: debounced }).toString();
  const { data, loading, error, reload } = useApi<Paged<Row> & { pendingCount: number }>(`/admin/payments?${qs}`);

  const after = () => {
    void reload();
    window.dispatchEvent(new Event('admin:badges'));
  };

  const verify = async (p: Row) => {
    const ok = await confirmAction({
      title: 'Confirm payment?',
      text: `${money(p.amount)} via ${label(p.method)}${p.transactionId ? ` (ref ${p.transactionId})` : ''} from ${fullName(p.membership.memberProfile.user)}. The ${p.membership.membershipPlan.name} membership will activate.`,
      confirmText: 'Confirm & activate',
    });
    if (!ok) return;
    await run(p.id, async () => {
      try {
        await api.post(`/admin/payments/${p.id}/verify`);
        toast.success('Payment confirmed — membership active');
        after();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });
  };

  const reject = async (p: Row) => {
    const reason = await promptText({ title: 'Reject payment', text: 'The member will see this reason.', placeholder: 'e.g. Reference number not found', confirmText: 'Reject' });
    if (!reason) return;
    await run(p.id, async () => {
      try {
        await api.post(`/admin/payments/${p.id}/reject`, { reason });
        toast.success('Payment rejected');
        after();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });
  };

  const refund = async (p: Row) => {
    const reason = await promptText({ title: 'Refund payment', text: `Refund ${money(p.amount)} and cancel the ${p.membership.membershipPlan.name} membership?`, placeholder: 'Reason for refund', confirmText: 'Refund' });
    if (!reason) return;
    await run(p.id, async () => {
      try {
        await api.post(`/admin/payments/${p.id}/refund`, { reason });
        toast.success('Payment refunded');
        after();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });
  };

  const exportCsv = async () => {
    try {
      // The API pages at 100 rows, so walk every page for a complete export.
      const rows: Row[] = [];
      for (let p = 1; ; p++) {
        const { data: chunk } = await api.get<Paged<Row>>(`/admin/payments?${new URLSearchParams({ status, method, from, to, search: debounced, pageSize: '100', page: String(p) })}`);
        rows.push(...chunk.items);
        if (rows.length >= chunk.total || !chunk.items.length) break;
      }
      downloadCsv(`payments-${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Date', 'Member', 'Email', 'Plan', 'Amount', 'Method', 'Reference', 'Status', 'Notes'],
        ...rows.map((p) => [dateTime(p.paidAt ?? p.createdAt), fullName(p.membership.memberProfile.user), p.membership.memberProfile.user.email, p.membership.membershipPlan.name, Number(p.amount), p.method, p.transactionId, p.status, p.notes]),
      ]);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle={data ? `${data.pendingCount} awaiting verification` : undefined}
        actions={
          <Button variant="dark" onClick={exportCsv} disabled={!data?.total}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'PENDING', 'PAID', 'FAILED', 'REFUNDED'].map((s) => (
          <button key={s} onClick={() => (setStatus(s), setPage(1))} aria-pressed={status === s} className={`btn btn-sm ${status === s ? 'btn-primary' : 'btn-dark'}`}>
            {s ? label(s) : 'All'}
            {s === 'PENDING' && !!data?.pendingCount && <span className="rounded-full bg-paper px-1.5 text-xs text-brand-deep">{data.pendingCount}</span>}
          </button>
        ))}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Member or reference #" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search payments" />
        </div>
        <select className="input" value={method} onChange={(e) => (setMethod(e.target.value), setPage(1))} aria-label="Payment method">
          <option value="">All methods</option>
          {paymentMethods.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => (setFrom(e.target.value), setPage(1))} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => (setTo(e.target.value), setPage(1))} aria-label="To date" />
      </div>

      {loading && !data && <SkeletonRows rows={6} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.items.length && <EmptyState icon={Receipt} title="No payments found">Adjust the filters or wait for new purchases.</EmptyState>}
      {data && !!data.items.length && (
        <div className={`table-wrap ${loading ? 'opacity-60' : ''}`}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Member</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Method / Ref</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id} className={p.status === 'PENDING' ? 'bg-brand/[0.04]' : ''}>
                  <td className="whitespace-nowrap">{dateTime(p.paidAt ?? p.createdAt)}</td>
                  <td>
                    <Link to={`/admin/members/${p.membership.memberProfile.id}`} className="flex items-center gap-2 hover:text-brand-deep">
                      <Avatar user={p.membership.memberProfile.user} size="h-8 w-8" />
                      <span className="whitespace-nowrap">{fullName(p.membership.memberProfile.user)}</span>
                    </Link>
                  </td>
                  <td>{p.membership.membershipPlan.name}</td>
                  <td className="font-semibold">{money(p.amount)}</td>
                  <td>
                    <p>{label(p.method)}</p>
                    {p.transactionId && <p className="text-xs text-muted">{p.transactionId}</p>}
                  </td>
                  <td>
                    <Badge status={p.status} />
                    {p.notes && p.status !== 'PAID' && <p className="mt-1 max-w-48 truncate text-xs text-muted" title={p.notes}>{p.notes}</p>}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {p.status === 'PENDING' && (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" loading={busy === p.id} onClick={() => verify(p)}>
                          <Check className="h-4 w-4" /> Confirm
                        </Button>
                        <Button size="sm" variant="dark" disabled={busy === p.id} onClick={() => reject(p)} aria-label="Reject payment">
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                    {p.status === 'PAID' && can('payments.refund') && (
                      <Button size="sm" variant="ghost" loading={busy === p.id} onClick={() => refund(p)}>
                        <Undo2 className="h-4 w-4" /> Refund
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </div>
  );
}
