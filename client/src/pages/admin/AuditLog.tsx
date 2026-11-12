import { useEffect, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { Badge, EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows } from '../../components/ui';
import { useApi } from '../../lib/useApi';
import { dateTime, fullName, label } from '../../lib/format';
import type { Paged } from '../../lib/types';

interface Log {
  id: string;
  action: string;
  details?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  user: { firstName: string; lastName: string; email: string; role: string };
}

export default function AuditLog() {
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => (setAction(search), setPage(1)), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, loading, error, reload } = useApi<Paged<Log>>(`/admin/audit-logs?page=${page}&action=${encodeURIComponent(action)}`);

  return (
    <div>
      <PageHeader title="Audit Log" subtitle="Who did what, and when. Logins, payments, refunds, staff changes and more." />
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
        <input className="input pl-9" placeholder="Filter by action (e.g. payment, login, staff)" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter actions" />
      </div>
      {loading && !data && <SkeletonRows rows={8} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.items.length && <EmptyState icon={ClipboardList} title="No entries" />}
      {data && !!data.items.length && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap">{dateTime(l.createdAt)}</td>
                  <td>
                    <p className="whitespace-nowrap">{fullName(l.user)}</p>
                    <p className="text-xs text-muted">{label(l.user.role)}</p>
                  </td>
                  <td>
                    <Badge tone={l.action.includes('refund') || l.action.includes('reject') ? 'red' : l.action.startsWith('auth') ? 'gray' : 'amber'}>{l.action}</Badge>
                  </td>
                  <td className="max-w-md truncate font-mono text-xs text-muted" title={l.details ?? ''}>
                    {l.details ?? '—'}
                    {l.ipAddress && <span className="ml-2 text-fg/30">{l.ipAddress}</span>}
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
